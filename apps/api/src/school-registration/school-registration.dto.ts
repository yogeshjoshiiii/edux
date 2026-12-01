import {
  IsEmail,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

const schoolTypes = [
  'SCHOOL',
  'COLLEGE',
  'UNIVERSITY',
  'OTHER',
] as const;

export class CreateSchoolRegistrationDto {
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  schoolName!: string;

  @IsIn(schoolTypes)
  schoolType!: (typeof schoolTypes)[number];

  @IsOptional()
  @IsString()
  @MaxLength(255)
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  officialWebsite?: string;

  @IsEmail()
  @MaxLength(254)
  schoolEmail!: string;

  @IsString()
  @MinLength(6)
  @MaxLength(32)
  @Matches(/^[+()\d.\-\s]+$/)
  contactNumber!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(500)
  address!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(64)
  country!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  provinceState!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  city!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  administratorName!: string;

  @IsEmail()
  @MaxLength(254)
  administratorEmail!: string;

  @IsString()
  @MinLength(6)
  @MaxLength(32)
  @Matches(/^[+()\d.\-\s]+$/)
  administratorPhone!: string;

  @IsString()
  @Matches(/^[A-Z0-9_-]{2,32}$/)
  requestedPlanCode!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  additionalInformation?: string;
}

export class VerifySchoolRegistrationDto {
  @IsString()
  @MinLength(32)
  @MaxLength(128)
  token!: string;
}

export class ResendSchoolVerificationDto {
  @IsString()
  @MinLength(20)
  @MaxLength(30)
  registrationId!: string;

  @IsEmail()
  @MaxLength(254)
  administratorEmail!: string;
}

export class ApproveSchoolRegistrationDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class RejectSchoolRegistrationDto {
  @IsString()
  @MinLength(5)
  @MaxLength(500)
  reason!: string;
}

export class AcceptSchoolOwnerInvitationDto {
  @IsString()
  @MinLength(32)
  @MaxLength(128)
  token!: string;

  @IsString()
  @MinLength(12)
  @MaxLength(128)
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z\d]).+$/, {
    message:
      'The password must include upper and lowercase letters, a number, and a symbol.',
  })
  password!: string;
}

export class AddSchoolDomainDto {
  @IsString()
  @MinLength(4)
  @MaxLength(253)
  domain!: string;
}

export class UpdateSchoolIntegrationDto {
  @IsOptional()
  @IsBoolean()
  widgetEnabled?: boolean;

  @IsOptional()
  @IsString()
  @Matches(/^#[\da-f]{6}$/i)
  accentColor?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  @Matches(/^https:\/\//i, {
    message: 'logoUrl must use HTTPS.',
  })
  logoUrl?: string;
}
