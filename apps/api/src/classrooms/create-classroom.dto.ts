import { IsString, MaxLength, Matches } from 'class-validator';

export class CreateClassroomDto {
  @IsString()
  @MaxLength(100)
  name!: string;

  @IsString()
  @MaxLength(32)
  gradeLevel!: string;

  @Matches(/^\d{4}(-\d{4})?$/)
  academicYear!: string;
}
