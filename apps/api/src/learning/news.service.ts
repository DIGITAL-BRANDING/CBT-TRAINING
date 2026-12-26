import { createHash, randomUUID } from 'node:crypto';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { EducationNewsStatus, NewsCategory, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { EducationNewsDraftDto, EducationNewsEditDto, EducationNewsIntakeDto } from './dto';
import { prepareNewsDraft } from './news-ingestion';
import { NotificationsService } from '../notifications/notifications.service';

const categories = Object.values(NewsCategory);
const statuses = Object.values(EducationNewsStatus);
const hash = (value: string) => createHash('sha256').update(value).digest('hex');
const slugText = (value: string) => value.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 100) || 'education-update';

function checkedSourceUrl(value?: string | null) {
  if (!value?.trim()) return null;
  let url: URL;
  try { url = new URL(value.trim()); } catch { throw new BadRequestException('Enter a valid source URL.'); }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password
    || [...url.searchParams.keys()].some(key => /token|api[_-]?key|secret|password|auth|signature/i.test(key))) {
    throw new BadRequestException('Source links must be public HTTP(S) URLs without credentials or secret query parameters.');
  }
  return url.toString();
}

@Injectable()
export class NewsService {
  constructor(private readonly db: PrismaService, private readonly notifications: NotificationsService) {}

  list(category?: string, search?: string, pageValue?: string, limitValue?: string) {
    if (category && !categories.includes(category as NewsCategory)) throw new BadRequestException('Choose a valid news category.');
    const page = pageValue === undefined ? 1 : Number(pageValue);
    const limit = limitValue === undefined ? 100 : Number(limitValue);
    if (!Number.isInteger(page) || page < 1 || page > 100_000) throw new BadRequestException('Choose a valid news page.');
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new BadRequestException('News page size must be from 1 to 100.');
    const term = search?.trim().slice(0, 100);
    const now = new Date();
    return this.db.educationNews.findMany({
      where: {
        status: EducationNewsStatus.PUBLISHED,
        isVerified: true,
        AND: [
          { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
          ...(term ? [{ OR: [{ title: { contains: term, mode: 'insensitive' as const } }, { summary: { contains: term, mode: 'insensitive' as const } }, { sourceName: { contains: term, mode: 'insensitive' as const } }] }] : []),
        ],
        ...(category ? { category: category as NewsCategory } : {}),
      },
      orderBy: { publishedAt: 'desc' }, skip: (page - 1) * limit, take: limit,
      select: { id: true, slug: true, title: true, category: true, summary: true, sourceName: true, sourceUrl: true, publishedAt: true, expiresAt: true },
    });
  }

  adminList(filters: { status?: string; category?: string; search?: string } = {}) {
    if (filters.status && !statuses.includes(filters.status as EducationNewsStatus)) throw new BadRequestException('Choose a valid news status.');
    if (filters.category && !categories.includes(filters.category as NewsCategory)) throw new BadRequestException('Choose a valid news category.');
    const term = filters.search?.trim().slice(0, 100);
    return this.db.educationNews.findMany({
      where: {
        ...(filters.status ? { status: filters.status as EducationNewsStatus } : {}),
        ...(filters.category ? { category: filters.category as NewsCategory } : {}),
        ...(term ? { OR: [{ title: { contains: term, mode: 'insensitive' as const } }, { summary: { contains: term, mode: 'insensitive' as const } }, { sourceName: { contains: term, mode: 'insensitive' as const } }] } : {}),
      }, orderBy: [{ status: 'asc' }, { createdAt: 'desc' }], take: 200,
    });
  }

  async createDraft(actorId: string, dto: EducationNewsDraftDto) {
    const id = randomUUID();
    const data = this.draftData(id, dto);
    const created = await this.db.educationNews.create({ data: { id, ...data } });
    await this.audit(actorId, 'NEWS_DRAFT_CREATED', created.id, { category: created.category, status: created.status });
    return created;
  }

  async intake(dto: EducationNewsIntakeDto) {
    const source = { name: dto.sourceName, url: dto.sourceUrl, category: dto.category as NewsCategory, expiresInDays: 30 };
    const draft = prepareNewsDraft(source, { title: dto.title, guid: dto.externalGuid, url: dto.sourceUrl });
    const summary = dto.summary.trim().slice(0, 300);
    const data = { ...draft, ...(dto.expiresAt ? { expiresAt: new Date(dto.expiresAt) } : {}), summary, contentHash: hash(`${draft.sourceName}|${draft.category}|${draft.title}|${summary}|${draft.sourceUrl}`) };
    try { return { duplicate: false, item: await this.db.educationNews.create({ data }) }; }
    catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002' && data.externalGuid) {
        const existing = await this.db.educationNews.findUnique({ where: { externalGuid: data.externalGuid } });
        if (existing) return { duplicate: true, item: existing };
      }
      throw error;
    }
  }

  async editDraft(id: string, actorId: string, dto: EducationNewsEditDto) {
    const existing = await this.find(id);
    if (existing.status !== EducationNewsStatus.DRAFT) throw new ConflictException('Only draft news can be edited.');
    const title = dto.title?.trim() || existing.title;
    const category = (dto.category || existing.category) as NewsCategory;
    const summary = dto.summary?.trim() || existing.summary;
    const sourceName = dto.sourceName === undefined ? existing.sourceName : dto.sourceName?.trim() || null;
    const sourceUrl = dto.sourceUrl === undefined ? existing.sourceUrl : checkedSourceUrl(dto.sourceUrl);
    const expiresAt = dto.expiresAt === undefined ? existing.expiresAt : dto.expiresAt === null ? null : new Date(dto.expiresAt);
    if (expiresAt && Number.isNaN(expiresAt.getTime())) throw new BadRequestException('Enter a valid expiry date.');
    const result = await this.db.educationNews.updateMany({ where: { id, status: EducationNewsStatus.DRAFT }, data: {
      title, slug: `${slugText(title)}-${hash(id).slice(0, 10)}`, category, summary, sourceName, sourceUrl, expiresAt,
      contentHash: hash(`${sourceName || ''}|${category}|${title}|${summary}|${sourceUrl || ''}`),
    } });
    if (!result.count) throw new ConflictException('This news item changed while you were editing it. Refresh the queue.');
    await this.audit(actorId, 'NEWS_DRAFT_UPDATED', id, { category, status: EducationNewsStatus.DRAFT });
    return this.find(id);
  }

  async publish(id: string, actorId: string) {
    const existing = await this.find(id);
    if (existing.status !== EducationNewsStatus.DRAFT) throw new ConflictException('Only draft news can be published.');
    const now = new Date();
    // Older RSS items were previously expired from their feed publication date. Repair those
    // imported drafts when an editor approves them, while keeping ordinary expired drafts gated.
    const expiryWasBeforeImport = !!existing.externalGuid && !!existing.expiresAt && existing.expiresAt <= existing.createdAt;
    if (existing.expiresAt && existing.expiresAt <= now && !expiryWasBeforeImport) {
      throw new BadRequestException('This draft is expired. Extend its expiry before publishing.');
    }
    const repairedExpiry = expiryWasBeforeImport ? new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000) : existing.expiresAt;
    const published = await this.db.$transaction(async tx => {
      const result = await tx.educationNews.updateMany({ where: { id, status: EducationNewsStatus.DRAFT }, data: {
        status: EducationNewsStatus.PUBLISHED, isVerified: true, publishedAt: now, expiresAt: repairedExpiry,
      } });
      if (!result.count) throw new ConflictException('This news item changed before it could be published. Refresh the queue.');
      const item = await tx.educationNews.findUniqueOrThrow({ where: { id } });
      await this.notifications.publishOnce(tx, {
        title: 'New education news', message: `${item.title} — ${item.summary}`, kind: 'NEWS', href: '#/news',
      }, `news:${item.id}`, actorId, repairedExpiry);
      return item;
    });
    await this.audit(actorId, 'NEWS_PUBLISHED', id, { category: published.category, status: published.status, ...(expiryWasBeforeImport ? { expiryRepaired: 'true' } : {}) });
    return published;
  }

  async archive(id: string, actorId: string) {
    const result = await this.db.educationNews.updateMany({ where: { id, status: EducationNewsStatus.PUBLISHED }, data: { status: EducationNewsStatus.ARCHIVED } });
    if (!result.count) throw new ConflictException('Only published news can be archived.');
    const archived = await this.find(id);
    await this.audit(actorId, 'NEWS_ARCHIVED', id, { category: archived.category, status: archived.status });
    return archived;
  }

  async reject(id: string, actorId: string) {
    const result = await this.db.educationNews.updateMany({ where: { id, status: EducationNewsStatus.DRAFT }, data: { status: EducationNewsStatus.REJECTED, isVerified: false } });
    if (!result.count) throw new ConflictException('Only draft news can be rejected.');
    const rejected = await this.find(id);
    await this.audit(actorId, 'NEWS_REJECTED', id, { category: rejected.category, status: rejected.status });
    return rejected;
  }

  private draftData(id: string, dto: EducationNewsDraftDto) {
    const title = dto.title.trim();
    const summary = dto.summary.trim();
    const category = dto.category as NewsCategory;
    const sourceName = dto.sourceName?.trim() || null;
    const sourceUrl = checkedSourceUrl(dto.sourceUrl);
    const expiresAt = dto.expiresAt ? new Date(dto.expiresAt) : null;
    if (expiresAt && Number.isNaN(expiresAt.getTime())) throw new BadRequestException('Enter a valid expiry date.');
    return {
      title, slug: `${slugText(title)}-${hash(id).slice(0, 10)}`, category, summary, sourceName, sourceUrl,
      externalGuid: null, contentHash: hash(`${sourceName || ''}|${category}|${title}|${summary}|${sourceUrl || ''}`),
      status: EducationNewsStatus.DRAFT, isVerified: false, publishedAt: null, expiresAt,
    };
  }

  private async find(id: string) {
    const item = await this.db.educationNews.findUnique({ where: { id } });
    if (!item) throw new NotFoundException('News item not found.');
    return item;
  }

  private async audit(actorId: string, action: string, entityId: string, metadata: Record<string, string>) {
    try { await this.db.auditEvent.create({ data: { actorId, action, entityType: 'EducationNews', entityId, metadata } }); }
    catch { /* The editorial action must not be undone if the audit table is unavailable. */ }
  }
}
