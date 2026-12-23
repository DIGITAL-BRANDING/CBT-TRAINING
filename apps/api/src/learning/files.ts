import { BadRequestException, NotFoundException, StreamableFile } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export type Upload = { originalname: string; buffer: Buffer; size: number };
export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const DOCUMENT_TYPES = ['application/pdf', ...IMAGE_TYPES];

/** Decides the type from the file's own bytes; the name and browser-supplied type are not trusted. */
export function sniffMime(data: Buffer): string | null {
  if (data.subarray(0, 5).toString('latin1') === '%PDF-') return 'application/pdf';
  if (data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return 'image/jpeg';
  if (data.subarray(0, 4).toString('latin1') === 'RIFF' && data.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  return null;
}

export async function storeFile(db: PrismaService, ownerId: string, file: Upload | undefined, allowed: string[]) {
  if (!file?.buffer?.length) throw new BadRequestException('Choose a file to upload.');
  if (file.size > MAX_UPLOAD_BYTES) throw new BadRequestException('Files must be 15 MB or smaller.');
  const mime = sniffMime(file.buffer);
  if (!mime || !allowed.includes(mime)) throw new BadRequestException('This file type is not accepted here.');
  const name = file.originalname.replace(/[^\p{L}\p{N}. _-]/gu, '').slice(-120) || 'file';
  const saved = await db.fileAsset.create({ data: { ownerId, name, mime, size: file.size, data: file.buffer }, select: { id: true } });
  return saved.id;
}

export async function removeFile(db: PrismaService, id: string | null | undefined) {
  if (id) await db.fileAsset.deleteMany({ where: { id } });
}

/** Callers must check permission before calling this. */
export async function sendFile(db: PrismaService, id: string | null | undefined) {
  const file = id ? await db.fileAsset.findUnique({ where: { id } }) : null;
  if (!file) throw new NotFoundException('File not found.');
  return new StreamableFile(Buffer.from(file.data), {
    type: file.mime,
    length: file.size,
    disposition: "attachment; filename*=UTF-8''" + encodeURIComponent(file.name),
  });
}
