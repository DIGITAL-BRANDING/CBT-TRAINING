import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { randomUUID } from 'crypto';
import { AuthUser } from '../common/auth.decorators';
import { PrismaService } from '../prisma/prisma.service';
import { AssistRequestDto, AssistServiceDto, AssistUpdateDto } from './dto';
import { DOCUMENT_TYPES, removeFile, sendFile, storeFile, Upload } from './files';
import { capture, debit, refund } from './money';

const paymentRef = (id: string) => 'KCB-HELP-' + id;
const withService = { service: { select: { title: true, code: true } } } as const;

/** Paid help with student tasks (result checking, applications). Staff do the work; money is held until they finish. */
@Injectable()
export class AssistService {
  constructor(private readonly db: PrismaService) {}

  services(all = false) {
    return this.db.assistService.findMany({ where: all ? {} : { active: true }, orderBy: [{ sort: 'asc' }, { title: 'asc' }] });
  }

  async saveService(dto: AssistServiceDto, id?: string) {
    const data = { title: dto.title.trim(), description: dto.description.trim(), priceKobo: dto.priceNaira * 100, active: dto.active };
    if (id) return this.db.assistService.update({ where: { id }, data });
    return this.db.assistService.create({ data: { ...data, code: 'custom-' + randomUUID().slice(0, 8), sort: 100 } });
  }

  async create(userId: string, dto: AssistRequestDto) {
    const key = { userId_clientRequestId: { userId, clientRequestId: dto.clientRequestId } };
    const existing = await this.db.assistRequest.findUnique({ where: key, include: withService });
    if (existing) return existing;
    const service = await this.db.assistService.findUnique({ where: { id: dto.serviceId } });
    if (!service?.active) throw new BadRequestException('This service is not available.');
    const id = randomUUID();
    const details = { fullName: dto.fullName.trim(), examNumber: dto.examNumber?.trim() || null, examYear: dto.examYear ?? null, note: dto.note?.trim() || null };
    try {
      await this.db.$transaction(async tx => {
        await tx.assistRequest.create({ data: { id, userId, serviceId: service.id, clientRequestId: dto.clientRequestId, priceKobo: service.priceKobo, details } });
        if (service.priceKobo > 0) await debit(tx, userId, service.priceKobo, paymentRef(id), service.title, 'PROCESSING');
      });
    } catch (error) {
      // A double tap: the first request won, so return it without charging again.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const winner = await this.db.assistRequest.findUnique({ where: key, include: withService });
        if (winner) return winner;
      }
      throw error;
    }
    return this.db.assistRequest.findUniqueOrThrow({ where: { id }, include: withService });
  }

  mine(userId: string) {
    return this.db.assistRequest.findMany({ where: { userId }, include: withService, orderBy: { createdAt: 'desc' }, take: 50 });
  }

  all() {
    return this.db.assistRequest.findMany({
      include: { ...withService, user: { select: { name: true, email: true, phone: true } } },
      orderBy: { createdAt: 'desc' }, take: 100,
    });
  }

  async update(id: string, staffId: string, dto: AssistUpdateDto) {
    const response = dto.response?.trim();
    if (dto.status === 'REJECTED' && !response) throw new BadRequestException('Tell the student why the request was rejected.');
    await this.db.$transaction(async tx => {
      // A finished request is final: it can never be refunded after completion or paid out after refund.
      const changed = await tx.assistRequest.updateMany({
        where: { id, status: { in: ['SUBMITTED', 'IN_PROGRESS'] } },
        data: { status: dto.status, handledById: staffId, ...(response ? { response } : {}) },
      });
      if (!changed.count) throw new ConflictException('This request is already closed.');
      if (dto.status === 'COMPLETED') await capture(tx, paymentRef(id));
      if (dto.status === 'REJECTED') await refund(tx, paymentRef(id));
    });
    return this.db.assistRequest.findUniqueOrThrow({ where: { id }, include: withService });
  }

  async attach(id: string, staffId: string, file?: Upload) {
    const request = await this.db.assistRequest.findUnique({ where: { id } });
    if (!request) throw new NotFoundException('Request not found.');
    if (request.status === 'REJECTED') throw new ConflictException('This request was rejected.');
    const fileId = await storeFile(this.db, staffId, file, DOCUMENT_TYPES);
    await this.db.assistRequest.update({ where: { id }, data: { responseFileId: fileId } });
    await removeFile(this.db, request.responseFileId);
    return { attached: true };
  }

  async download(id: string, user: AuthUser) {
    const request = await this.db.assistRequest.findUnique({ where: { id } });
    if (!request) throw new NotFoundException('Request not found.');
    if (request.userId !== user.id && user.role === Role.STUDENT) throw new ForbiddenException();
    return sendFile(this.db, request.responseFileId);
  }
}
