import { IsOptional, IsString, MaxLength } from 'class-validator';

export class AssignTeacherDto {
  @IsString()
  @MaxLength(30)
  teacherId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  subject?: string;
}
