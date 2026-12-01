import {
  ArrayMaxSize,
  IsEmail,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import {
  AccountStatus,
  SchoolStatus,
  SubscriptionStatus,
} from '@prisma/client';

export class SuperAdminLoginDto {
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsString()
  @MinLength(12)
  @MaxLength(128)
  password!: string;
}

export class ChangeSuperAdminPasswordDto {
  @IsString()
  @MinLength(12)
  @MaxLength(128)
  currentPassword!: string;

  @IsString()
  @MinLength(12)
  @MaxLength(128)
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z\d]).+$/, {
    message:
      'The new password must include upper and lowercase letters, a number, and a symbol.',
  })
  newPassword!: string;
}

export class UpdateSchoolStatusDto {
  @IsEnum(SchoolStatus)
  status!: SchoolStatus;
}

export class UpdateUserStatusDto {
  @IsEnum(AccountStatus)
  status!: AccountStatus;
}

export class UpdateSubscriptionStatusDto {
  @IsEnum(SubscriptionStatus)
  status!: SubscriptionStatus;
}

export class TestEmailDto {
  @IsEmail()
  @MaxLength(254)
  recipient!: string;
}

export class UpdateSubscriptionPlanDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(2_000_000_000)
  pricePaisa?: number;

  @IsOptional()
  @IsString()
  @Matches(/^[A-Z]{3}$/)
  currency?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(36)
  billingMonths?: number;

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1_000_000)
  maxStudents?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100_000)
  maxTeachers?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100_000)
  maxStaff?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10_000_000)
  storageLimitMb?: number;

  @IsOptional()
  @IsBoolean()
  customDomainEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  integrationEnabled?: boolean;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(40)
  @IsString({ each: true })
  @MaxLength(40, { each: true })
  @Matches(/^[a-z][a-z0-9._-]{1,39}$/i, { each: true })
  features?: string[];
}

export class CreateSubscriptionPlanDto {
  @IsString()
  @Matches(/^[A-Z0-9_-]{2,32}$/)
  code!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name!: string;

  @IsInt()
  @Min(0)
  @Max(2_000_000_000)
  pricePaisa!: number;

  @IsString()
  @Matches(/^[A-Z]{3}$/)
  currency!: string;

  @IsInt()
  @Min(1)
  @Max(36)
  billingMonths!: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1_000_000)
  maxStudents?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100_000)
  maxTeachers?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100_000)
  maxStaff?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10_000_000)
  storageLimitMb?: number;

  @IsOptional()
  @IsBoolean()
  customDomainEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  integrationEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(40)
  @IsString({ each: true })
  @MaxLength(40, { each: true })
  @Matches(/^[a-z][a-z0-9._-]{1,39}$/i, { each: true })
  features?: string[];
}

export class UpdatePlatformSettingDto {
  @IsString()
  @Matches(/^(?!.*(?:secret|password|token|credential|private))[a-z][a-z0-9._-]{1,79}$/i, {
    message: 'Use a non-secret setting key between 2 and 80 characters.',
  })
  key!: string;

  @IsString()
  @MaxLength(4000)
  value!: string;
}
