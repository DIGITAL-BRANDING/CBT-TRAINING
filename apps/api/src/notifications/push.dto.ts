import { Type } from 'class-transformer';
import { IsDefined, IsString, IsUrl, MaxLength, MinLength, ValidateNested } from 'class-validator';

class PushKeysDto {
  @IsString() @MinLength(16) @MaxLength(256) p256dh: string;
  @IsString() @MinLength(8) @MaxLength(256) auth: string;
}

export class PushEndpointDto {
  @IsUrl({ protocols: ['https'], require_protocol: true }) @MaxLength(2048) endpoint: string;
}

export class PushSubscriptionDto extends PushEndpointDto {
  @IsDefined() @ValidateNested() @Type(() => PushKeysDto) keys: PushKeysDto;
}
