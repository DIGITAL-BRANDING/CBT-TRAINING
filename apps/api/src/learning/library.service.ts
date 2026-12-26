import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Book, Prisma, Role } from '@prisma/client';
import { AuthUser } from '../common/auth.decorators';
import { PrismaService } from '../prisma/prisma.service';
import { BookDto } from './dto';
import { IMAGE_TYPES, removeFile, sendFile, storeFile, Upload } from './files';
import { debit } from './money';
import { NotificationsService } from '../notifications/notifications.service';

const summary = { id: true, title: true, author: true, description: true, category: true, priceKobo: true, coverId: true, fileId: true, published: true } as const;
type Summary = Pick<Book, keyof typeof summary>;
const card = ({ coverId, fileId, ...book }: Summary) => ({ ...book, coverVersion: coverId, hasFile: !!fileId });

@Injectable()
export class LibraryService {
  constructor(private readonly db: PrismaService, private readonly notifications: NotificationsService) {}

  async list(includeDrafts = false) {
    const books = await this.db.book.findMany({ where: includeDrafts ? {} : { published: true }, select: summary, orderBy: { createdAt: 'desc' }, take: 300 });
    return books.map(card);
  }

  async mine(userId: string) {
    const rows = await this.db.bookPurchase.findMany({ where: { userId }, include: { book: { select: summary } }, orderBy: { createdAt: 'desc' } });
    return rows.map(r => card(r.book));
  }

  private async find(id: string) {
    const book = await this.db.book.findUnique({ where: { id } });
    if (!book) throw new NotFoundException('Book not found.');
    return book;
  }

  /** Staff, buyers, and anyone signed in for a free published book. */
  private async allowed(book: Book, user: AuthUser) {
    if (user.role !== Role.STUDENT) return;
    if (book.published && book.priceKobo === 0) return;
    const bought = await this.db.bookPurchase.findUnique({ where: { userId_bookId: { userId: user.id, bookId: book.id } } });
    if (!bought) throw new ForbiddenException('Buy this book to read it.');
  }

  async read(id: string, user: AuthUser) {
    const book = await this.find(id);
    await this.allowed(book, user);
    return { id: book.id, title: book.title, author: book.author, content: book.content, hasFile: !!book.fileId };
  }

  async download(id: string, user: AuthUser) {
    const book = await this.find(id);
    await this.allowed(book, user);
    return sendFile(this.db, book.fileId);
  }

  async cover(id: string) {
    const book = await this.find(id);
    return sendFile(this.db, book.coverId);
  }

  async buy(id: string, userId: string) {
    const book = await this.find(id);
    if (!book.published) throw new NotFoundException('Book not found.');
    if (book.priceKobo === 0) return { owned: true };
    const where = { userId_bookId: { userId, bookId: id } };
    if (await this.db.bookPurchase.findUnique({ where })) return { owned: true };
    try {
      await this.db.$transaction(async tx => {
        await tx.bookPurchase.create({ data: { userId, bookId: id, paidKobo: book.priceKobo } });
        await debit(tx, userId, book.priceKobo, 'KCB-BOOK-' + userId + '-' + id, 'Book: ' + book.title, 'COMPLETED');
      });
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')) throw error;
      if (!(await this.db.bookPurchase.findUnique({ where }))) throw new ConflictException('The purchase is still processing. Try again.');
    }
    return { owned: true };
  }

  async detail(id: string) {
    const book = await this.find(id);
    return { ...card(book), content: book.content };
  }

  async save(dto: BookDto, id?: string, staffId?: string) {
    const existing = id ? await this.find(id) : null;
    const content = dto.content === undefined ? existing?.content : dto.content.trim() || null;
    if (dto.published && !content && !existing?.fileId) throw new BadRequestException('Add the book text or upload its PDF before publishing.');
    const data = { title: dto.title.trim(), author: dto.author.trim(), description: dto.description.trim(), category: dto.category,
      priceKobo: dto.priceNaira * 100, content, published: dto.published };
    const book = await this.db.$transaction(async tx => {
      const saved = id ? await tx.book.update({ where: { id }, data }) : await tx.book.create({ data });
      if (dto.published && !existing?.published) {
        await this.notifications.publishOnce(tx, {
          title: 'New learning resource', message: `${saved.title} is now available in the library.`, kind: 'BOOK', href: '#/library',
        }, `book:${saved.id}`, staffId);
      }
      return saved;
    });
    return card(book);
  }

  async upload(id: string, staffId: string, kind: 'file' | 'cover', file?: Upload) {
    const book = await this.find(id);
    const stored = await storeFile(this.db, staffId, file, kind === 'file' ? ['application/pdf'] : IMAGE_TYPES);
    await this.db.book.update({ where: { id }, data: kind === 'file' ? { fileId: stored } : { coverId: stored } });
    await removeFile(this.db, kind === 'file' ? book.fileId : book.coverId);
    return { uploaded: true };
  }
}
