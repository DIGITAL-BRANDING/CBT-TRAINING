import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { LessonRequest, LessonStatus, Prisma, TeacherProfile, TeacherStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { commissionKobo } from '../pricing/pricing';
import { PricingService } from '../pricing/pricing.service';
import { LessonActionDto, LessonRequestDto, TeacherAssessmentDto, TeacherProfileDto, TeacherReviewDto } from './dto';
import { DOCUMENT_TYPES, removeFile, sendFile, storeFile, Upload } from './files';
import { capture, credit, debit, refund } from './money';

const paymentRef = (id: string) => 'KCB-LESSON-' + id;
const earningRef = (id: string) => 'KCB-EARN-' + id;
// Phone numbers are only shared once the lesson has been paid for.
const CONTACT_VISIBLE: LessonStatus[] = ['PAID', 'COMPLETED', 'DISPUTED'];

type Listed = TeacherProfile & { user: { name: string } };

@Injectable()
export class TeachersService {
  constructor(private readonly db: PrismaService, private readonly pricing: PricingService) {}

  private card(t: Listed) {
    return { id: t.id, name: t.user.name, headline: t.headline, bio: t.bio, qualifications: t.qualifications, subjects: t.subjects,
      levels: t.levels, teacherType: t.teacherType, teachingTrack: t.teachingTrack, islamicSubjects: t.islamicSubjects,
      yearsExperience: t.yearsExperience, institution: t.institution, teachingLanguages: t.teachingLanguages,
      availableDays: t.availableDays, availability: t.availability, state: t.state, town: t.town, mode: t.mode, feeKobo: t.feeKobo };
  }

  async list(filter: { subject?: string; state?: string }) {
    const teachers = await this.db.teacherProfile.findMany({
      where: { status: 'APPROVED', ...(filter.state ? { state: { equals: filter.state, mode: 'insensitive' } } : {}) },
      include: { user: { select: { name: true } } }, orderBy: { createdAt: 'asc' }, take: 200,
    });
    const wanted = filter.subject?.trim().toLowerCase();
    return teachers.filter(t => !wanted || t.subjects.some(s => s.toLowerCase().includes(wanted))).map(t => this.card(t));
  }

  async mine(userId: string) {
    const profile = await this.db.teacherProfile.findUnique({ where: { userId } });
    return { profile };
  }

  async assessmentHistory(userId: string) {
    const profile = await this.db.teacherProfile.findUnique({ where: { userId }, select: { id: true } });
    if (!profile) return [];
    return this.db.teacherAssessment.findMany({ where: { profileId: profile.id }, orderBy: { createdAt: 'desc' }, take: 10 });
  }

  async submitAssessment(userId: string, dto: TeacherAssessmentDto) {
    const profile = await this.db.teacherProfile.findUnique({ where: { userId } });
    if (!profile) throw new BadRequestException('Complete your teacher profile before submitting a teaching assessment.');
    const subject = profile.subjects.find(item => item.trim().toLowerCase() === dto.subject.trim().toLowerCase());
    if (!subject) throw new BadRequestException('Choose a subject or course from your teacher profile.');
    const level = profile.levels.find(item => item === dto.level);
    if (!level) throw new BadRequestException('Choose a teaching level from your teacher profile.');
    const pending = await this.db.teacherAssessment.count({ where: { profileId: profile.id, status: 'PENDING' } });
    if (pending) throw new ConflictException('Your current teaching assessment is waiting for staff review.');
    return this.db.teacherAssessment.create({ data: {
      profileId: profile.id, subject, level, topic: dto.topic.trim(), learningGoals: dto.learningGoals.trim(),
      lessonPlan: dto.lessonPlan.trim(), evaluationPlan: dto.evaluationPlan.trim(), inclusionPlan: dto.inclusionPlan.trim(),
    } });
  }

  /** Any change to a public profile goes back to an administrator before students see it. */
  async save(userId: string, dto: TeacherProfileDto) {
    const existing = await this.db.teacherProfile.findUnique({ where: { userId } });
    const { feeNaira, availability, ...fields } = dto;
    const data = { ...fields, subjects: dto.subjects.map(s => s.trim()).filter(Boolean), feeKobo: feeNaira * 100,
      ...(availability ? { availability: availability as Prisma.InputJsonValue } : {}) };
    const status: TeacherStatus = existing?.status === 'SUSPENDED' ? 'SUSPENDED' : 'PENDING';
    return this.db.teacherProfile.upsert({ where: { userId },
      create: { userId, ...data } as Prisma.TeacherProfileUncheckedCreateInput,
      update: { ...data, status } as Prisma.TeacherProfileUncheckedUpdateInput });
  }

  async uploadDocument(userId: string, file?: Upload) {
    const profile = await this.db.teacherProfile.findUnique({ where: { userId } });
    if (!profile) throw new BadRequestException('Save your teacher profile first.');
    const documentId = await storeFile(this.db, userId, file, DOCUMENT_TYPES);
    await this.db.teacherProfile.update({ where: { userId }, data: { documentId, status: profile.status === 'SUSPENDED' ? 'SUSPENDED' : 'PENDING' } });
    await removeFile(this.db, profile.documentId);
    return { uploaded: true };
  }

  adminList() {
    return this.db.teacherProfile.findMany({ include: { user: { select: { name: true, email: true, phone: true } } }, orderBy: [{ status: 'asc' }, { createdAt: 'desc' }], take: 200 });
  }

  async document(id: string) {
    const profile = await this.db.teacherProfile.findUnique({ where: { id } });
    if (!profile) throw new NotFoundException('Teacher not found.');
    return sendFile(this.db, profile.documentId);
  }

  async review(id: string, dto: TeacherReviewDto) {
    const profile = await this.db.teacherProfile.findUnique({ where: { id } });
    if (!profile) throw new NotFoundException('Teacher not found.');
    if (dto.status === 'APPROVED' && !profile.documentId) throw new BadRequestException('The teacher must upload an ID or certificate before approval.');
    return this.db.teacherProfile.update({ where: { id }, data: { status: dto.status, adminNote: dto.note?.trim() || null } });
  }

  async request(studentId: string, dto: LessonRequestDto) {
    const teacher = await this.db.teacherProfile.findFirst({ where: { id: dto.teacherId, status: 'APPROVED' } });
    if (!teacher) throw new NotFoundException('This teacher is not available.');
    if (teacher.userId === studentId) throw new BadRequestException('You cannot book yourself.');
    if (dto.under18 && (!dto.guardianName?.trim() || !dto.guardianConsent)) {
      throw new BadRequestException('Students under 18 need a parent or guardian’s name, phone number and consent.');
    }
    if (teacher.mode !== 'BOTH' && teacher.mode !== dto.mode) throw new BadRequestException('This teacher does not offer that lesson type.');
    const open = await this.db.lessonRequest.count({ where: { studentId, teacherId: teacher.id, status: { in: ['REQUESTED', 'ACCEPTED'] } } });
    if (open) throw new ConflictException('You already have an open request with this teacher.');
    const student = await this.db.user.findUniqueOrThrow({ where: { id: studentId }, select: { name: true } });
    const created = await this.db.lessonRequest.create({ data: {
      studentId, teacherId: teacher.id, subject: dto.subject.trim(), message: dto.message.trim(), lessons: dto.lessons, mode: dto.mode,
      totalKobo: teacher.feeKobo * dto.lessons, under18: dto.under18, contactPhone: dto.contactPhone,
      contactName: dto.under18 ? dto.guardianName!.trim() : student.name,
    } });
    return { id: created.id, status: created.status };
  }

  private view(r: LessonRequest & { teacher: Listed; student: { name: string } }, as: 'student' | 'teacher' | 'admin') {
    const open = as === 'admin' || CONTACT_VISIBLE.includes(r.status);
    return { id: r.id, subject: r.subject, message: r.message, lessons: r.lessons, mode: r.mode, totalKobo: r.totalKobo, commissionKobo: r.commissionKobo,
      status: r.status, under18: r.under18, disputeReason: r.disputeReason, createdAt: r.createdAt,
      teacherName: r.teacher.user.name, studentName: r.student.name,
      teacherPhone: open ? r.teacher.phone : null,
      contactName: open || as === 'student' ? r.contactName : null,
      contactPhone: open || as === 'student' ? r.contactPhone : null };
  }

  private include = { teacher: { include: { user: { select: { name: true } } } }, student: { select: { name: true } } } as const;

  async requests(userId: string) {
    const [asStudent, asTeacher] = await Promise.all([
      this.db.lessonRequest.findMany({ where: { studentId: userId }, include: this.include, orderBy: { createdAt: 'desc' }, take: 50 }),
      this.db.lessonRequest.findMany({ where: { teacher: { userId } }, include: this.include, orderBy: { createdAt: 'desc' }, take: 50 }),
    ]);
    return { asStudent: asStudent.map(r => this.view(r, 'student')), asTeacher: asTeacher.map(r => this.view(r, 'teacher')) };
  }

  async adminRequests() {
    const rows = await this.db.lessonRequest.findMany({ include: this.include, orderBy: { updatedAt: 'desc' }, take: 100 });
    return rows.map(r => this.view(r, 'admin'));
  }

  private async move(tx: Prisma.TransactionClient, id: string, from: LessonStatus[], data: Prisma.LessonRequestUpdateManyMutationInput) {
    const changed = await tx.lessonRequest.updateMany({ where: { id, status: { in: from } }, data });
    if (!changed.count) throw new ConflictException('This lesson has already changed. Refresh and try again.');
  }

  private async release(tx: Prisma.TransactionClient, id: string, from: LessonStatus[]) {
    await this.move(tx, id, from, { status: 'COMPLETED' });
    const r = await tx.lessonRequest.findUniqueOrThrow({ where: { id }, include: { teacher: true } });
    await capture(tx, paymentRef(id));
    await credit(tx, r.teacher.userId, r.totalKobo - r.commissionKobo, earningRef(id), 'Lesson earnings: ' + r.subject);
  }

  async act(id: string, userId: string, dto: LessonActionDto) {
    const lesson = await this.db.lessonRequest.findUnique({ where: { id }, include: { teacher: true } });
    const isStudent = lesson?.studentId === userId;
    const isTeacher = lesson?.teacher.userId === userId;
    if (!lesson || (!isStudent && !isTeacher)) throw new NotFoundException('Lesson not found.');
    const only = (allowed: boolean) => { if (!allowed) throw new ForbiddenException('You cannot do that on this lesson.'); };
    const pricing = dto.action === 'PAY' ? await this.pricing.get() : null;
    await this.db.$transaction(async tx => {
      switch (dto.action) {
        case 'ACCEPT':
          only(isTeacher && lesson.teacher.status === 'APPROVED');
          return this.move(tx, id, ['REQUESTED'], { status: 'ACCEPTED' });
        case 'DECLINE':
          only(isTeacher);
          return this.move(tx, id, ['REQUESTED'], { status: 'DECLINED' });
        case 'CANCEL':
          only(isStudent);
          return this.move(tx, id, ['REQUESTED', 'ACCEPTED'], { status: 'CANCELLED' });
        case 'PAY':
          only(isStudent);
          if (lesson.teacher.status !== 'APPROVED') throw new ConflictException('This teacher is not currently available.');
          await this.move(tx, id, ['ACCEPTED'], { status: 'PAID', commissionKobo: commissionKobo(lesson.totalKobo, pricing!) });
          return debit(tx, userId, lesson.totalKobo, paymentRef(id), 'Lesson payment: ' + lesson.subject, 'PROCESSING');
        case 'CONFIRM':
          only(isStudent);
          return this.release(tx, id, ['PAID']);
        case 'REFUND':
          only(isTeacher);
          await this.move(tx, id, ['PAID', 'DISPUTED'], { status: 'REFUNDED' });
          return refund(tx, paymentRef(id));
        case 'DISPUTE':
          if (!dto.reason?.trim()) throw new BadRequestException('Explain the problem so we can help.');
          return this.move(tx, id, ['PAID'], { status: 'DISPUTED', disputeReason: dto.reason.trim() });
      }
    });
    return this.requests(userId);
  }

  async resolve(id: string, outcome: 'RELEASE' | 'REFUND') {
    await this.db.$transaction(async tx => {
      if (outcome === 'RELEASE') return this.release(tx, id, ['PAID', 'DISPUTED']);
      await this.move(tx, id, ['PAID', 'DISPUTED'], { status: 'REFUNDED' });
      return refund(tx, paymentRef(id));
    });
    return this.adminRequests();
  }
}
