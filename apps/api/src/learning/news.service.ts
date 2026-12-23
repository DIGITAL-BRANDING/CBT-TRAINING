import { Injectable, NotFoundException } from '@nestjs/common';
import { NewsCategory } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NewsDto } from './dto';

@Injectable()
export class NewsService {
  constructor(private readonly db: PrismaService) {}

  list(category?: string) {
    const valid = category && Object.values(NewsCategory).includes(category as NewsCategory) ? (category as NewsCategory) : undefined;
    return this.db.newsPost.findMany({
      where: { published: true, ...(valid ? { category: valid } : {}) },
      orderBy: { publishedAt: 'desc' }, take: 50,
      select: { id: true, title: true, category: true, summary: true, body: true, sourceName: true, sourceUrl: true, publishedAt: true },
    });
  }

  adminList() {
    return this.db.newsPost.findMany({ orderBy: { createdAt: 'desc' }, take: 100 });
  }

  async save(dto: NewsDto, id?: string) {
    const existing = id ? await this.db.newsPost.findUnique({ where: { id } }) : null;
    if (id && !existing) throw new NotFoundException('Post not found.');
    const data = { title: dto.title.trim(), category: dto.category, summary: dto.summary.trim(), body: dto.body.trim(),
      sourceName: dto.sourceName?.trim() || null, sourceUrl: dto.sourceUrl || null, published: dto.published,
      publishedAt: dto.published ? existing?.publishedAt || new Date() : null };
    return id ? this.db.newsPost.update({ where: { id }, data }) : this.db.newsPost.create({ data });
  }

  async remove(id: string) {
    await this.db.newsPost.deleteMany({ where: { id } });
    return { deleted: true };
  }
}
