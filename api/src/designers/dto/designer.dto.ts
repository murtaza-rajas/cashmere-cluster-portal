import {
  ArrayMaxSize,
  Equals,
  IsBoolean,
  IsArray,
  IsEmail,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { DesignerStatus } from '@prisma/client';

export const PUBLIC_PROFILE_FIELDS = [
  'photo',
  'studioName',
  'bio',
  'country',
  'website',
  'instagram',
  'designFocus',
] as const;
export type PublicProfileField = (typeof PUBLIC_PROFILE_FIELDS)[number];

// Staff inviting a designer by email (how the first test designers are made).
export class InviteDesignerDto {
  @IsEmail()
  @MaxLength(254)
  email: string;

  @IsString()
  @Matches(/\S/, { message: 'Please enter a name' })
  @MaxLength(120)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  studioName?: string;
}

export class UpdateDesignerDto {
  @IsOptional()
  @IsString()
  @Matches(/\S/, { message: 'Please enter a name' })
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  studioName?: string;

  @IsOptional()
  @IsEnum(DesignerStatus)
  status?: DesignerStatus;
}

// A designer editing their own profile.
export class UpdateDesignerProfileDto {
  @IsOptional()
  @IsString()
  @Matches(/\S/, { message: 'Please enter your name' })
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  studioName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(3000)
  bio?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  country?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  website?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  instagram?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  designFocus?: string;

  // Which details the designer wants on their public profile (name is
  // always shown, email never).
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(PUBLIC_PROFILE_FIELDS.length)
  @IsIn(PUBLIC_PROFILE_FIELDS, { each: true })
  publicFields?: PublicProfileField[];
}

// Level 1: a designer applying through the public form. Same fields as the
// profile; name, email and consent are required.
export class ApplyDesignerDto extends UpdateDesignerProfileDto {
  @IsEmail()
  @MaxLength(254)
  email: string;

  @IsString()
  @Matches(/\S/, { message: 'Please enter your name' })
  @MaxLength(120)
  declare name: string;

  @IsBoolean()
  @Equals(true, { message: 'Please accept the privacy policy' })
  acceptPrivacy: boolean;
}

// A designer creating or editing one of their designs.
export class DesignerDesignDto {
  @IsString()
  @Matches(/\S/, { message: 'Please give the design a title' })
  @MaxLength(160)
  title: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(12)
  @IsString({ each: true })
  @MaxLength(40, { each: true })
  tags?: string[];
}

// DCC Admin's decision on a submitted public profile.
export class ReviewDesignerProfileDto {
  @IsIn(['APPROVE', 'REQUEST_CHANGES'])
  decision: 'APPROVE' | 'REQUEST_CHANGES';

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;
}
