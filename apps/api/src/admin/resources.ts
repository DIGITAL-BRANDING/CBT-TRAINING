import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { AssistService } from '../learning/assist.service';
import { EducationNewsEditDto } from '../learning/dto';
import { NewsService } from '../learning/news.service';
import { LibraryService } from '../learning/library.service';
import { TeachersService } from '../learning/teachers.service';
import { onlyWritable, WRITABLE } from './safe-resource';

export type PanelDeps = { db: any; teachers: TeachersService; assist: AssistService; news: NewsService; library: LibraryService; getModelByName: (name: string) => unknown; ValidationError: any; nairaComponent: string };

const isAdmin = ({ currentAdmin }: any) => currentAdmin?.role === 'ADMIN';
const isStaff = ({ currentAdmin }: any) => currentAdmin?.role === 'ADMIN' || currentAdmin?.role === 'EDITOR';
const never = { isAccessible: false, isVisible: false };
const HIDDEN = ['passwordHash', 'providerData', 'content', 'katpayAccounts', 'snapshot'];

export function buildResources({ db, teachers, assist, news, library, getModelByName, ValidationError, nairaComponent }: PanelDeps) {
  const fail = (field: string, message: string) => { throw new ValidationError({ [field]: { message } }, { message }); };

  const money = (...names: string[]) => Object.fromEntries(names.map(name => [name,
    { components: { list: nairaComponent, show: nairaComponent }, isVisible: { list: true, show: true, edit: false, filter: false } }]));
  // The Prisma adapter does not report list columns as arrays, so say so here.
  const list = { isArray: true };

  /** A resource is read-only unless it has writable fields; nothing is created or deleted unless stated. */
  function resource(model: string, group: string, view: (context: any) => boolean, options: any = {}) {
    const writable = !!WRITABLE[model];
    const { actions = {}, properties = {}, ...rest } = options;
    return {
      resource: { model: getModelByName(model), client: db },
      options: {
        navigation: { name: group },
        properties: { ...Object.fromEntries(HIDDEN.map(name => [name, { isVisible: false }])), ...properties },
        ...rest,
        actions: {
          list: { isAccessible: view }, show: { isAccessible: view }, search: { isAccessible: view },
          edit: writable ? { isAccessible: view } : never,
          new: never, delete: never, bulkDelete: never,
          ...actions,
        },
      },
    };
  }

  /** A button on one record that runs the same service the rest of the app uses, so money rules still apply. */
  const button = (isVisible: (record: any) => boolean, guard: string, run: (id: string, admin: any) => Promise<unknown>, access = isAdmin) => ({
    actionType: 'record', component: false, guard,
    isAccessible: access,
    isVisible: (context: any) => access(context) && isVisible(context.record?.params || {}),
    handler: async (_request: unknown, _response: unknown, context: any) => {
      const { record, currentAdmin, resource: target } = context;
      let notice = { message: 'Done.', type: 'success' };
      try {
        if (!isVisible(record.params)) throw new Error('This record has already changed. Refresh the page.');
        await run(record.id(), currentAdmin);
      } catch (error) {
        notice = { message: (error as Error).message, type: 'error' };
      }
      const fresh = await target.findOne(record.id());
      return { record: fresh.toJSON(currentAdmin), notice };
    },
  });

  const checkBook = async (request: any, context: any) => {
    if (request.method !== 'post') return request;
    const price = request.payload?.priceKobo;
    if (price !== undefined && !(Number.isInteger(Number(price)) && Number(price) >= 0 && Number(price) <= 100_000_000)) fail('priceKobo', 'Enter the price in kobo as a whole number.');
    if (String(request.payload?.published) === 'true') {
      const book = await db.book.findUnique({ where: { id: context.record.id() }, select: { content: true, fileId: true } });
      if (!book?.content && !book?.fileId) fail('published', 'Add the book text or upload its PDF on the Board page first.');
      if (String(context.record.params.published) !== 'true') fail('published', 'Use the Publish action after reviewing the book to notify students.');
    }
    return request;
  };

  const checkTeacherAssessment = (request: any, context: any) => {
    if (request.method !== 'post') return request;
    const current = context.record?.params || {};
    const status = String(request.payload?.status ?? current.status ?? 'PENDING');
    if (!['PENDING', 'APPROVED', 'REVISION_REQUIRED'].includes(status)) fail('status', 'Choose a valid teacher assessment status.');
    const adminNote = request.payload?.adminNote ?? current.adminNote ?? '';
    if (status === 'REVISION_REQUIRED' && !String(adminNote).trim()) fail('adminNote', 'Add feedback explaining what the teacher should revise.');
    return { ...request, payload: onlyWritable('TeacherAssessment', request.payload || {}) };
  };

  const checkPrice = (request: any) => {
    const price = request.payload?.priceKobo;
    if (request.method === 'post' && price !== undefined && !(Number.isInteger(Number(price)) && Number(price) >= 0 && Number(price) <= 100_000_000)) fail('priceKobo', 'Enter the price in kobo as a whole number.');
    return request;
  };

  const checkUser = (request: any, context: any) => {
    if (request.method === 'post' && context.record?.id() === context.currentAdmin.id && request.payload?.role !== 'ADMIN') fail('role', 'You cannot remove your own administrator role.');
    return request;
  };

  const editNewsDraft = async (request: any, _response: unknown, context: any) => {
    const { record, currentAdmin, resource: target } = context;
    if (request.method !== 'post') return { record: record.toJSON(currentAdmin) };
    try {
      const raw = request.payload || {};
      const payload = Object.fromEntries(['title', 'category', 'summary', 'sourceName', 'sourceUrl', 'expiresAt']
        .filter(key => Object.prototype.hasOwnProperty.call(raw, key))
        .map(key => [key, raw[key] === '' && ['sourceName', 'sourceUrl', 'expiresAt'].includes(key) ? null : raw[key]]));
      const dto = plainToInstance(EducationNewsEditDto, payload);
      const problems = await validate(dto, { whitelist: true });
      if (problems.length) {
        const message = problems.flatMap(problem => Object.values(problem.constraints || {})).join('. ') || 'Review the content fields and try again.';
        return { record: record.toJSON(currentAdmin), notice: { message, type: 'error' } };
      }
      await news.editDraft(record.id(), currentAdmin.id, dto);
      const fresh = await target.findOne(record.id());
      return { record: fresh.toJSON(currentAdmin), notice: { message: 'News draft saved for review.', type: 'success' } };
    } catch (error) {
      return { record: record.toJSON(currentAdmin), notice: { message: (error as Error).message || 'The draft could not be saved.', type: 'error' } };
    }
  };

  const lessonOpen = (r: any) => r.status === 'PAID' || r.status === 'DISPUTED';
  const assistOpen = (r: any) => r.status === 'SUBMITTED' || r.status === 'IN_PROGRESS';
  const price = { priceKobo: { components: { list: nairaComponent, show: nairaComponent }, description: 'Enter in kobo: ₦500 is 50000.' } };

  return [
    resource('User', 'Accounts', isAdmin, { listProperties: ['name', 'email', 'phone', 'role', 'createdAt'],
      actions: { edit: { isAccessible: isAdmin, before: [checkUser] } } }),
    resource('TeacherProfile', 'Accounts', isAdmin, {
      listProperties: ['headline', 'user', 'state', 'status', 'createdAt'],
      properties: { subjects: list, levels: list, ...money('feeKobo') },
      actions: {
        document: { actionType: 'record', component: false, isAccessible: isAdmin,
          isVisible: ({ record }: any) => !!record?.params.documentId,
          handler: async (_q: unknown, _r: unknown, { record, currentAdmin, h }: any) => ({
            record: record.toJSON(currentAdmin), redirectUrl: h.urlBuilder.rootUrl.replace(/\/$/, '') + '/teacher-document/' + record.id() }) },
        approve: button(r => r.status !== 'APPROVED', 'Have you checked this teacher’s ID or certificate?', id => teachers.review(id, { status: 'APPROVED' })),
        reject: button(r => r.status === 'PENDING', 'Reject this application?', id => teachers.review(id, { status: 'REJECTED' })),
        suspend: button(r => r.status === 'APPROVED', 'Suspend this teacher?', id => teachers.review(id, { status: 'SUSPENDED' })),
      },
    }),
    resource('TeacherAssessment', 'Teaching review', isAdmin, {
      listProperties: ['profile', 'subject', 'level', 'topic', 'status', 'createdAt'],
      properties: {
        learningGoals: { type: 'textarea', isVisible: { list: false, show: true, edit: false, filter: false } },
        lessonPlan: { type: 'textarea', isVisible: { list: false, show: true, edit: false, filter: false } },
        evaluationPlan: { type: 'textarea', isVisible: { list: false, show: true, edit: false, filter: false } },
        inclusionPlan: { type: 'textarea', isVisible: { list: false, show: true, edit: false, filter: false } },
        adminNote: { type: 'textarea' },
      },
      actions: { edit: { isAccessible: isAdmin, before: [checkTeacherAssessment] } },
    }),

    resource('AssistRequest', 'Student services', isStaff, {
      listProperties: ['user', 'service', 'status', 'priceKobo', 'createdAt'],
      properties: money('priceKobo'),
      actions: {
        start: button(r => r.status === 'SUBMITTED', 'Start work on this request?', (id, admin) => assist.update(id, admin.id, { status: 'IN_PROGRESS' }), isStaff),
        complete: button(assistOpen, 'Mark completed? Attach any document on the Board page first.', (id, admin) => assist.update(id, admin.id, { status: 'COMPLETED' }), isStaff),
        reject: button(assistOpen, 'Reject this request and refund the student?', (id, admin) => assist.update(id, admin.id, { status: 'REJECTED', response: 'We could not complete this request. Your payment has been returned to your wallet.' }), isStaff),
      },
    }),
    resource('AssistService', 'Student services', isStaff, { properties: price,
      actions: { edit: { isAccessible: isAdmin, before: [checkPrice] } } }),
    resource('ServiceOrder', 'Student services', isStaff, {
      listProperties: ['user', 'kind', 'status', 'paidAmountKobo', 'providerStatus', 'providerReference', 'createdAt'],
      properties: money('paidAmountKobo'),
    }),
    resource('Provider', 'Providers & commerce', isAdmin, { listProperties: ['code', 'name', 'baseUrl', 'active', 'createdAt'] }),
    resource('CommerceProduct', 'Providers & commerce', isAdmin, { listProperties: ['code', 'name', 'kind', 'active', 'createdAt'] }),
    resource('ProviderProduct', 'Providers & commerce', isAdmin, { listProperties: ['provider', 'product', 'externalCode', 'supplierPriceKobo', 'active', 'createdAt'], properties: money('supplierPriceKobo') }),
    resource('ProviderTransaction', 'Providers & commerce', isAdmin, {
      listProperties: ['provider', 'product', 'serviceOrder', 'idempotencyKey', 'externalReference', 'status', 'providerStatus', 'createdAt', 'updatedAt'],
      sort: { sortBy: 'createdAt', direction: 'desc' },
    }),
    resource('ProviderWebhookEvent', 'Providers & commerce', isAdmin, {
      listProperties: ['provider', 'eventId', 'eventType', 'status', 'receivedAt', 'processedAt'],
      sort: { sortBy: 'receivedAt', direction: 'desc' },
    }),
    resource('LessonRequest', 'Student services', isAdmin, {
      listProperties: ['subject', 'student', 'teacher', 'status', 'totalKobo'],
      properties: money('totalKobo', 'commissionKobo'),
      actions: {
        release: button(lessonOpen, 'Pay the teacher for this lesson?', id => teachers.resolve(id, 'RELEASE')),
        refund: button(lessonOpen, 'Refund the student for this lesson?', id => teachers.resolve(id, 'REFUND')),
      },
    }),

    resource('EducationNews', 'Content', isStaff, {
      listProperties: ['title', 'category', 'status', 'isVerified', 'sourceName', 'publishedAt', 'expiresAt'],
      sort: { sortBy: 'createdAt', direction: 'desc' },
      properties: {
        title: { isVisible: { list: true, show: true, edit: true, filter: true } },
        category: { isVisible: { list: true, show: true, edit: true, filter: true } },
        summary: { type: 'textarea', isVisible: { list: false, show: true, edit: true, filter: false } },
        sourceName: { isVisible: { list: true, show: true, edit: true, filter: true } },
        sourceUrl: { isVisible: { list: false, show: true, edit: true, filter: false } },
        expiresAt: { isVisible: { list: true, show: true, edit: true, filter: true } },
        status: { isVisible: { list: true, show: true, edit: false, filter: true } },
        isVerified: { isVisible: { list: true, show: true, edit: false, filter: true } },
        publishedAt: { isVisible: { list: true, show: true, edit: false, filter: true } },
        slug: { isVisible: { list: false, show: true, edit: false, filter: false } },
        contentHash: { isVisible: false }, externalGuid: { isVisible: false },
      },
      actions: {
        edit: { isAccessible: isStaff, isVisible: ({ record }: any) => record?.params.status === 'DRAFT', handler: editNewsDraft },
        publish: button(r => r.status === 'DRAFT', 'Publish this reviewed education news item?', (id, admin) => news.publish(id, admin.id), isStaff),
        reject: button(r => r.status === 'DRAFT', 'Reject this draft? It will remain in the review history.', (id, admin) => news.reject(id, admin.id), isStaff),
        archive: button(r => r.status === 'PUBLISHED', 'Archive this published news item?', (id, admin) => news.archive(id, admin.id), isStaff),
      },
    }),
    resource('Book', 'Content', isStaff, { properties: { ...price, description: { type: 'textarea' } },
      listProperties: ['title', 'author', 'category', 'priceKobo', 'published'],
      actions: {
        edit: { isAccessible: isStaff, before: [checkBook] },
        publish: button(r => !r.published, 'Publish this reviewed learning resource?', async (id, admin) => {
          const book = await library.detail(id);
          await library.save({ title: book.title, author: book.author, description: book.description, category: book.category,
            priceNaira: Math.round(book.priceKobo / 100), content: book.content || undefined, published: true }, id, admin.id);
        }, isStaff),
      } }),
    resource('Question', 'Content', isStaff, { listProperties: ['stem', 'subject', 'year', 'status'], properties: { stem: { type: 'textarea', isTitle: true }, explanation: { type: 'textarea' } } }),
    resource('Option', 'Content', isStaff, { listProperties: ['question', 'label', 'text', 'isCorrect'] }),
    resource('Subject', 'Content', isStaff),
    resource('Topic', 'Content', isStaff),
    resource('ExamBody', 'Content', isStaff),
    resource('ExamSession', 'CBT & reports', isAdmin, {
      listProperties: ['user', 'examBody', 'mode', 'status', 'score', 'totalQuestions', 'startedAt', 'submittedAt'],
      sort: { sortBy: 'startedAt', direction: 'desc' },
    }),

    resource('Permission', 'Security', isAdmin, { listProperties: ['code', 'description', 'createdAt'] }),
    resource('RolePermission', 'Security', isAdmin, { listProperties: ['role', 'permissionCode', 'createdAt'] }),
    resource('AuditEvent', 'Security', isAdmin, { listProperties: ['action', 'entityType', 'entityId', 'actor', 'createdAt'], sort: { sortBy: 'createdAt', direction: 'desc' } }),
    resource('RefreshSession', 'Security', isAdmin, { listProperties: ['user', 'expiresAt', 'revokedAt', 'lastUsedAt', 'userAgent', 'createdAt'], sort: { sortBy: 'createdAt', direction: 'desc' } }),
    resource('ContactVerification', 'Security', isAdmin, { listProperties: ['user', 'channel', 'destination', 'expiresAt', 'verifiedAt', 'createdAt'], sort: { sortBy: 'createdAt', direction: 'desc' } }),

    resource('Wallet', 'Money (view only)', isAdmin, { listProperties: ['user', 'balanceKobo', 'updatedAt'], properties: money('balanceKobo') }),
    resource('WalletTransaction', 'Money (view only)', isAdmin, { listProperties: ['wallet', 'description', 'reference', 'providerReference', 'kind', 'status', 'amountKobo', 'createdAt'], properties: money('amountKobo'), sort: { sortBy: 'createdAt', direction: 'desc' } }),
    resource('LedgerAccount', 'Money (view only)', isAdmin, {
      listProperties: ['code', 'name', 'type', 'wallet', 'createdAt'],
      sort: { sortBy: 'createdAt', direction: 'desc' },
    }),
    resource('LedgerTransaction', 'Money (view only)', isAdmin, {
      listProperties: ['reference', 'description', 'status', 'walletTransaction', 'createdAt'],
      sort: { sortBy: 'createdAt', direction: 'desc' },
    }),
    resource('LedgerEntry', 'Money (view only)', isAdmin, {
      listProperties: ['transaction', 'account', 'side', 'amountKobo', 'createdAt'],
      properties: money('amountKobo'),
      sort: { sortBy: 'createdAt', direction: 'desc' },
    }),
    resource('BookPurchase', 'Money (view only)', isAdmin, { properties: money('paidKobo') }),
  ];
}
