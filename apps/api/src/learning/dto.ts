import { Type } from 'class-transformer';
import {
  ArrayMaxSize, ArrayMinSize, Equals, IsArray, IsBoolean, IsIn, IsInt, IsObject, IsOptional, IsString, IsUrl, IsUUID,
  Length, Matches, Max, MaxLength, Min, IsDateString,
} from 'class-validator';

const PHONE = /^0[789][0-9]{9}$/;

export class AssistRequestDto {
  @IsUUID() clientRequestId: string;
  @IsUUID() serviceId: string;
  @IsString() @Length(3, 120) fullName: string;
  @IsOptional() @IsString() @MaxLength(40) examNumber?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1980) @Max(2100) examYear?: number;
  @IsOptional() @IsString() @MaxLength(1000) note?: string;
  @Equals(true, { message: 'Consent is required so our staff can handle your details.' }) consent: boolean;
}
export class AssistServiceDto {
  @IsString() @Length(3, 80) title: string;
  @IsString() @Length(5, 400) description: string;
  @IsInt() @Min(0) @Max(1_000_000) priceNaira: number;
  @IsBoolean() active: boolean;
}
export class AssistUpdateDto {
  @IsIn(['IN_PROGRESS', 'COMPLETED', 'REJECTED']) status: 'IN_PROGRESS' | 'COMPLETED' | 'REJECTED';
  @IsOptional() @IsString() @MaxLength(4000) response?: string;
}

export class TeacherProfileDto {
  @IsString() @Length(5, 100) headline: string;
  @IsString() @Length(20, 1500) bio: string;
  @IsString() @Length(3, 500) qualifications: string;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(12) @IsString({ each: true }) @Length(2, 50, { each: true }) subjects: string[];
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(7) @IsIn(['PRIMARY', 'JSS', 'SSS', 'TERTIARY', 'JAMB', 'OTHER'], { each: true }) levels: string[];
  @IsIn(['ISLAMIC', 'WESTERN', 'BOTH', 'VOCATIONAL']) teacherType: 'ISLAMIC' | 'WESTERN' | 'BOTH' | 'VOCATIONAL';
  @IsOptional() @IsIn(['SCIENCE', 'ART', 'COMMERCIAL', 'SOCIAL_SCIENCE', 'TECHNICAL', 'VOCATIONAL', 'GENERAL', 'ISLAMIC']) teachingTrack?: string;
  @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) @Length(2, 80, { each: true }) islamicSubjects: string[];
  @IsOptional() @IsInt() @Min(0) @Max(60) yearsExperience?: number;
  @IsOptional() @IsString() @MaxLength(160) institution?: string;
  @IsArray() @ArrayMaxSize(8) @IsString({ each: true }) @Length(2, 40, { each: true }) teachingLanguages: string[];
  @IsOptional() @Matches(PHONE, { message: 'Enter a Nigerian WhatsApp number such as 08012345678.' }) whatsapp?: string;
  @IsArray() @ArrayMaxSize(7) @IsIn(['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'], { each: true }) availableDays: string[];
  @IsOptional() @IsObject() availability?: Record<string, unknown>;
  @IsString() @Length(2, 40) state: string;
  @IsString() @Length(2, 60) town: string;
  @IsIn(['ONLINE', 'PHYSICAL', 'BOTH']) mode: 'ONLINE' | 'PHYSICAL' | 'BOTH';
  @IsInt() @Min(500) @Max(500_000) feeNaira: number;
  @Matches(PHONE, { message: 'Enter a Nigerian phone number such as 08012345678.' }) phone: string;
}
export class LessonRequestDto {
  @IsUUID() teacherId: string;
  @IsString() @Length(2, 50) subject: string;
  @IsString() @Length(10, 1000) message: string;
  @IsInt() @Min(1) @Max(30) lessons: number;
  @IsIn(['ONLINE', 'PHYSICAL']) mode: 'ONLINE' | 'PHYSICAL';
  @IsBoolean() under18: boolean;
  @Matches(PHONE, { message: 'Enter a Nigerian phone number such as 08012345678.' }) contactPhone: string;
  // Required when the student is under 18: the parent or guardian who is arranging the lesson.
  @IsOptional() @IsString() @Length(3, 120) guardianName?: string;
  @IsOptional() @IsBoolean() guardianConsent?: boolean;
}
export class TeacherReviewDto {
  @IsIn(['APPROVED', 'REJECTED', 'SUSPENDED']) status: 'APPROVED' | 'REJECTED' | 'SUSPENDED';
  @IsOptional() @IsString() @MaxLength(500) note?: string;
}
export class TeacherAssessmentDto {
  @IsString() @Length(2, 50) subject: string;
  @IsString() @IsIn(['PRIMARY', 'JSS', 'SSS', 'TERTIARY', 'JAMB', 'OTHER']) level: string;
  @IsString() @Length(3, 120) topic: string;
  @IsString() @Length(20, 1500) learningGoals: string;
  @IsString() @Length(80, 4000) lessonPlan: string;
  @IsString() @Length(30, 2000) evaluationPlan: string;
  @IsString() @Length(30, 1500) inclusionPlan: string;
}
export class LessonActionDto {
  @IsIn(['ACCEPT', 'DECLINE', 'CANCEL', 'PAY', 'CONFIRM', 'REFUND', 'DISPUTE'])
  action: 'ACCEPT' | 'DECLINE' | 'CANCEL' | 'PAY' | 'CONFIRM' | 'REFUND' | 'DISPUTE';
  @IsOptional() @IsString() @MaxLength(1000) reason?: string;
}
export class ResolveDisputeDto {
  @IsIn(['RELEASE', 'REFUND']) outcome: 'RELEASE' | 'REFUND';
}

export class BookDto {
  @IsString() @Length(2, 160) title: string;
  @IsString() @Length(2, 120) author: string;
  @IsString() @Length(5, 2000) description: string;
  @IsIn(['NOVEL', 'TEXTBOOK', 'STUDY_GUIDE', 'OTHER']) category: 'NOVEL' | 'TEXTBOOK' | 'STUDY_GUIDE' | 'OTHER';
  @IsInt() @Min(0) @Max(1_000_000) priceNaira: number;
  @IsOptional() @IsString() @MaxLength(1_500_000) content?: string;
  @IsBoolean() published: boolean;
}

export class NewsDto {
  @IsString() @Length(5, 160) title: string;
  @IsIn(['JAMB', 'WAEC', 'NECO', 'ADMISSION', 'SCHOLARSHIP', 'GENERAL']) category: 'JAMB' | 'WAEC' | 'NECO' | 'ADMISSION' | 'SCHOLARSHIP' | 'GENERAL';
  @IsString() @Length(10, 300) summary: string;
  @IsString() @Length(10, 20000) body: string;
  @IsOptional() @IsString() @MaxLength(100) sourceName?: string;
  @IsOptional() @IsUrl({ protocols: ['http', 'https'], require_protocol: true }) @MaxLength(500) sourceUrl?: string;
  @IsBoolean() published: boolean;
}

const NEWS_CATEGORIES = ['JAMB', 'WAEC', 'NECO', 'ADMISSION', 'SCHOLARSHIP', 'GENERAL'] as const;

export class EducationNewsDraftDto {
  @IsString() @Length(5, 160) title: string;
  @IsIn(NEWS_CATEGORIES) category: typeof NEWS_CATEGORIES[number];
  @IsString() @Length(10, 300) summary: string;
  @IsOptional() @IsString() @MaxLength(100) sourceName?: string;
  @IsOptional() @IsUrl({ protocols: ['http', 'https'], require_protocol: true }) @MaxLength(500) sourceUrl?: string;
  @IsOptional() @IsDateString() expiresAt?: string;
}

export class EducationNewsEditDto {
  @IsOptional() @IsString() @Length(5, 160) title?: string;
  @IsOptional() @IsIn(NEWS_CATEGORIES) category?: typeof NEWS_CATEGORIES[number];
  @IsOptional() @IsString() @Length(10, 300) summary?: string;
  @IsOptional() @IsString() @MaxLength(100) sourceName?: string | null;
  @IsOptional() @IsUrl({ protocols: ['http', 'https'], require_protocol: true }) @MaxLength(500) sourceUrl?: string | null;
  @IsOptional() @IsDateString() expiresAt?: string | null;
}

export class EducationNewsIntakeDto extends EducationNewsDraftDto {
  @IsString() @Length(2, 100) override sourceName: string;
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true }) @MaxLength(500) override sourceUrl: string;
  @IsOptional() @IsString() @MaxLength(500) externalGuid?: string;
}
