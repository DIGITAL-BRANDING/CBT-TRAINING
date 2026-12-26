import { IsIn, IsOptional, IsString, Length, Matches, MaxLength } from 'class-validator';

export class PublishNotificationDto {
  @IsString() @Length(4, 100) title: string;
  @IsString() @Length(8, 400) message: string;
  @IsIn(['NEWS', 'UPDATE', 'BOOK', 'QUESTIONS', 'SERVICE']) kind: 'NEWS' | 'UPDATE' | 'BOOK' | 'QUESTIONS' | 'SERVICE';
  @IsOptional() @IsString() @MaxLength(120)
  @Matches(/^#\/[a-z0-9/_-]*(?:\?[a-z0-9=&_-]*)?$/i, { message: 'Choose an internal Kindness One page link, for example #/news.' })
  href?: string;
}
