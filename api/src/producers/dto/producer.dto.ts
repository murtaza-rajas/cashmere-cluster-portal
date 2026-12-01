import {
  Equals,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { ProducerStatus } from '@prisma/client';

// Staff adding a producer (factory) by email.
export class InviteProducerDto {
  @IsEmail()
  @MaxLength(254)
  email: string;

  @IsString()
  @Matches(/\S/, { message: 'Please enter the company name' })
  @MaxLength(160)
  companyName: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  contactName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  country?: string;
}

export class UpdateProducerDto {
  @IsOptional()
  @IsEnum(ProducerStatus)
  status?: ProducerStatus;
}

// A producer editing their own factory profile.
export class UpdateProducerProfileDto {
  @IsOptional()
  @IsString()
  @Matches(/\S/, { message: 'Please enter the company name' })
  @MaxLength(160)
  companyName?: string;

  @IsOptional() @IsString() @MaxLength(120) contactName?: string;
  @IsOptional() @IsString() @MaxLength(80) country?: string;
  @IsOptional() @IsString() @MaxLength(80) city?: string;
  @IsOptional() @IsString() @MaxLength(300) website?: string;
  @IsOptional() @IsString() @MaxLength(3000) about?: string;
  @IsOptional() @IsString() @MaxLength(500) products?: string;
  @IsOptional() @IsString() @MaxLength(500) materials?: string;
  @IsOptional() @IsString() @MaxLength(120) minimumOrder?: string;
  @IsOptional() @IsString() @MaxLength(120) leadTime?: string;
  @IsOptional() @IsString() @MaxLength(120) monthlyCapacity?: string;
  @IsOptional() @IsString() @MaxLength(300) certifications?: string;
}

// Level 1: a factory applying through the public form. Same fields as the
// profile; the company name, email and consent are required.
export class ApplyProducerDto extends UpdateProducerProfileDto {
  @IsEmail()
  @MaxLength(254)
  email: string;

  @IsString()
  @Matches(/\S/, { message: 'Please enter the company name' })
  @MaxLength(160)
  declare companyName: string;

  @IsBoolean()
  @Equals(true, { message: 'Please accept the privacy policy' })
  acceptPrivacy: boolean;
}
