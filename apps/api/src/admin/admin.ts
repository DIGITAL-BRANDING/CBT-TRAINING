import { INestApplication, Logger } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { readFile, unlink } from 'node:fs/promises';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { AssistService } from '../learning/assist.service';
import { NewsService } from '../learning/news.service';
import { LibraryService } from '../learning/library.service';
import { sendFile } from '../learning/files';
import { TeachersService } from '../learning/teachers.service';
import { PricingDto } from '../pricing/pricing.dto';
import { PricingService } from '../pricing/pricing.service';
import { PrismaService } from '../prisma/prisma.service';
import { registerComponents } from './components';
import { esm } from './esm';
import { buildResources } from './resources';
import { safeResource } from './safe-resource';
import { createSessionStore } from './session-store';
import { dashboardStats, operationalReports } from './stats';
import { AlocService } from '../aloc/aloc.service';
import { ImportService } from '../import/import.service';
import { TEMPLATE_CSV } from '../import/import.template';
import { PERMISSIONS } from '../common/permissions';
import { NotificationsService } from '../notifications/notifications.service';
import { PublishNotificationDto } from '../notifications/notification.dto';
import { PushService } from '../notifications/push.service';

export const ADMIN_PATH = '/admin';

/**
 * Mounts AdminJS at /admin. It stays off unless ADMIN_SESSION_SECRET is set.
 * Must run before Nest's body parsers are added: AdminJS reads request bodies itself.
 */
export async function mountAdminPanel(app: INestApplication) {
  const logger = new Logger('AdminPanel');
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (!secret) return logger.log('Disabled. Set ADMIN_SESSION_SECRET to enable /admin.');
  if (secret.length < 32) return logger.error('Disabled: ADMIN_SESSION_SECRET must be at least 32 characters.');

  const [{ default: AdminJS, ComponentLoader, ValidationError }, { default: express }, prismaAdapter, { default: session }] =
    await Promise.all([esm('adminjs'), esm('@adminjs/express'), esm('@adminjs/prisma'), esm('express-session')]);
  AdminJS.registerAdapter({ Database: prismaAdapter.Database, Resource: safeResource(prismaAdapter.Resource) });

  const db = app.get(PrismaService);
  const pricing = app.get(PricingService, { strict: false });
  const notifications = app.get(NotificationsService, { strict: false });
  const push = app.get(PushService, { strict: false });
  const componentLoader = new ComponentLoader();
  const components = registerComponents(componentLoader);

  const admin = new AdminJS({
    rootPath: ADMIN_PATH,
    loginPath: ADMIN_PATH + '/login',
    logoutPath: ADMIN_PATH + '/logout',
    componentLoader,
    branding: { companyName: 'Kindness One', logo: false, withMadeWithLove: false },
    locale: {
      language: 'en',
      translations: { en: {
        components: { Login: { welcomeHeader: 'Kindness One', welcomeMessage: 'Staff sign in. Manage students, teachers, content and services.' } },
        pages: { 'profit-pricing': 'Service pricing', reports: 'Operational reports', 'aloc-import': 'ALOC question import', 'question-import': 'Question file import', 'system-updates': 'System updates' },
        properties: { priceKobo: 'Price', feeKobo: 'Fee per lesson', totalKobo: 'Total', commissionKobo: 'Commission', balanceKobo: 'Balance', amountKobo: 'Amount', paidKobo: 'Paid' },
      } },
    },
    dashboard: {
      component: components.Dashboard,
      handler: async (_request: unknown, _response: unknown, context: any) => dashboardStats(db, context.currentAdmin.role),
    },
    pages: {
      'profit-pricing': {
        component: components.Pricing,
        icon: 'DollarSign',
        handler: async (request: any, _response: unknown, context: any) => {
          if (context.currentAdmin?.role !== 'ADMIN') return { error: 'Only administrators can change prices.' };
          if (request.method !== 'post') {
            const [currentPricing, servicePrices] = await Promise.all([pricing.get(), pricing.getServicePrices()]);
            return { pricing: currentPricing, jambPrices: servicePrices.jamb, identityPrices: servicePrices.identity };
          }
          const payload = request.payload || {};
          const dto = plainToInstance(PricingDto, Object.fromEntries(Object.entries(payload.pricing || {}).map(([k, v]) => [k, v === '' ? NaN : Number(v)])));
          const problems = await validate(dto, { whitelist: true });
          if (problems.length) return { error: 'Check the values: ' + problems.map(p => Object.values(p.constraints || {})[0]).join('. ') };
          const result = await pricing.saveAll(dto, payload.jambPrices, payload.identityPrices);
          return { ...result, jambPrices: result.servicePrices.jamb, identityPrices: result.servicePrices.identity, saved: true };
        },
      },
      reports: {
        component: components.Reports,
        icon: 'BarChart2',
        handler: async (_request: unknown, _response: unknown, context: any) => operationalReports(db, context.currentAdmin.role),
      },
      'system-updates': {
        component: components.Updates,
        icon: 'Bell',
        handler: async (request: any, _response: unknown, context: any) => {
          const role = context.currentAdmin?.role;
          if (role !== 'ADMIN' && role !== 'EDITOR') return { error: 'Staff access is required.' };
          if (request.method !== 'post') return { items: await notifications.listRecent(), push: await push.summary() };
          const payload = request.payload || {};
          if (payload.mode === 'retry-push') {
            const result = await push.retryFailed();
            return { items: await notifications.listRecent(), push: await push.summary(), ...result };
          }
          const dto = plainToInstance(PublishNotificationDto, payload);
          const problems = await validate(dto, { whitelist: true });
          if (problems.length) return { error: problems.flatMap(problem => Object.values(problem.constraints || {})).join('. ') || 'Check the announcement and try again.' };
          try {
            await notifications.publish(dto, context.currentAdmin.id);
            return { items: await notifications.listRecent(), push: await push.summary(), saved: true };
          } catch (error) {
            const reason = error instanceof Error ? error.message : 'Unknown publication error';
            logger.error(`System update publication failed for staff ${context.currentAdmin.id}: ${reason}`);
            return { error: 'The update could not be saved. Check the API Railway logs and try again.' };
          }
        },
      },
      'aloc-import': {
        component: components.Aloc,
        icon: 'CloudDownload',
        handler: async (request: any, _response: unknown, context: any) => {
          const aloc = app.get(AlocService, { strict: false });
          if (context.currentAdmin?.role !== 'ADMIN' && context.currentAdmin?.role !== 'EDITOR') return { error: 'Staff access is required.' };
          if (request.method !== 'post') return { configured: aloc.configured };
          const payload = request.payload || {};
          const dto = {
            subject: payload.subject || undefined, examType: payload.examType || undefined,
            year: payload.year ? Number(payload.year) : undefined, limit: payload.limit ? Number(payload.limit) : 15,
            cursor: payload.cursor || undefined, contentSource: 'historical',
            commit: payload.mode === 'import', publish: payload.publish === true || payload.publish === 'true', strict: true,
          } as any;
          return payload.mode === 'import' ? aloc.importPage(context.currentAdmin.id, dto) : aloc.preview(dto);
        },
      },
      'question-import': {
        component: components.QuestionImport,
        icon: 'Upload',
        handler: async (request: any, _response: unknown, context: any) => {
          const role = context.currentAdmin?.role;
          if (role !== 'ADMIN' && role !== 'EDITOR') return { error: 'Staff access is required.' };
          if (role !== 'ADMIN' && await db.rolePermission.count({ where: { role, permissionCode: PERMISSIONS.QUESTIONS_IMPORT } }) === 0) {
            return { error: 'Your staff account does not have permission to import questions.' };
          }
          const importer = app.get(ImportService, { strict: false });
          if (request.method !== 'post') {
            const batches = await db.importBatch.findMany({ orderBy: { createdAt: 'desc' }, take: 8, include: { user: { select: { name: true } } } });
            return { batches };
          }
          const payload = request.payload || {};
          if (payload.mode === 'template') return { template: TEMPLATE_CSV };
          if (!['preview', 'import'].includes(payload.mode)) return { error: 'Choose preview or import.' };
          const uploaded = Array.isArray(payload.file) ? payload.file[0] : payload.file;
          const filename = uploaded?.originalFilename || uploaded?.name || uploaded?.filename;
          const filepath = uploaded?.filepath || uploaded?.path;
          const size = Number(uploaded?.size || 0);
          if (typeof filename !== 'string' || !/\.(csv|xlsx)$/i.test(filename)) return { error: 'Choose a .csv or .xlsx question file.' };
          if (typeof filepath !== 'string' || !filepath) return { error: 'The uploaded file could not be read. Choose it again and retry.' };
          if (!size || size > 10 * 1024 * 1024) return { error: 'Choose a non-empty file that is 10 MB or smaller.' };
          let buffer: Buffer;
          try {
            buffer = await readFile(filepath);
          } finally {
            await unlink(filepath).catch(() => undefined);
          }
          if (!buffer.length || buffer.length > 10 * 1024 * 1024) return { error: 'Choose a non-empty file that is 10 MB or smaller.' };
          return importer.importQuestions({ originalname: filename, buffer }, context.currentAdmin.id, {
            commit: payload.mode === 'import', publish: payload.mode === 'import' && (payload.publish === true || payload.publish === 'true'),
            strict: payload.strict !== false && payload.strict !== 'false',
          });
        },
      },
    },
    resources: buildResources({
      db, getModelByName: prismaAdapter.getModelByName, ValidationError, nairaComponent: components.Naira,
      teachers: app.get(TeachersService, { strict: false }),
      assist: app.get(AssistService, { strict: false }),
      news: app.get(NewsService, { strict: false }),
      library: app.get(LibraryService, { strict: false }),
    }),
  });

  /** The account is re-read on every request, so demoting someone takes effect immediately. */
  const staff = async (id?: string) => {
    const user = id ? await db.user.findUnique({ where: { id }, select: { id: true, name: true, email: true, role: true } }) : null;
    return user && (user.role === 'ADMIN' || user.role === 'EDITOR') ? user : null;
  };

  const isProd = process.env.NODE_ENV === 'production';
  const router = express.buildAuthenticatedRouter(
    admin,
    {
      cookieName: 'kindness-admin',
      cookiePassword: secret,
      maxRetries: { count: 10, duration: 300 },
      authenticate: async (email: string, password: string) => {
        const user = await db.user.findUnique({ where: { email: String(email || '').trim().toLowerCase() } });
        if (!user || !['ADMIN', 'EDITOR'].includes(user.role) || !(await bcrypt.compare(String(password || ''), user.passwordHash))) return null;
        return { id: user.id, email: user.email, title: user.name, role: user.role };
      },
    },
    null,
    {
      store: createSessionStore(session, db),
      resave: false,
      saveUninitialized: false,
      // "strict" stops other websites from making the browser act on the panel.
      cookie: { httpOnly: true, sameSite: 'strict', secure: isProd, maxAge: 8 * 3600 * 1000 },
    },
    { maxFileSize: 10 * 1024 * 1024, multiples: false },
  );

  router.get('/teacher-document/:id', async (req: any, res: any) => {
    try {
      if ((await staff(req.session?.adminUser?.id))?.role !== 'ADMIN') return res.status(403).send('Forbidden');
      const file = await sendFile(db, (await db.teacherProfile.findUnique({ where: { id: String(req.params.id) } }))?.documentId);
      const headers = file.getHeaders();
      res.set({ 'Content-Type': headers.type, 'Content-Disposition': headers.disposition as string });
      file.getStream().pipe(res);
    } catch {
      res.status(404).send('File not found.');
    }
  });

  const server = app.getHttpAdapter().getInstance();
  // Insert the role re-check right after the session is loaded, before any panel route.
  const sessionLayer = router.stack.findIndex((layer: any) => layer.name === 'session');
  router.use(async (req: any, res: any, next: (error?: unknown) => void) => {
    try {
      const current = req.session?.adminUser;
      if (current) {
        const user = await staff(current.id);
        if (!user) return req.session.destroy(() => res.redirect(302, ADMIN_PATH + '/login'));
        current.role = user.role;
      }
      next();
    } catch (error) { next(error); }
  });
  router.stack.splice(sessionLayer + 1, 0, router.stack.pop());
  // AdminJS parses its own multipart form bodies; a body parser here sets req._body
  // and makes @adminjs/express reject every panel request.
  server.use(ADMIN_PATH, router);
  logger.log('Admin panel available at ' + ADMIN_PATH);
}
