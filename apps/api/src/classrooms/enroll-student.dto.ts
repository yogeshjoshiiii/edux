import { IsString, MaxLength } from 'class-validator';

export class EnrollStudentDto {
  @IsString()
  @MaxLength(30)
  studentId!: string;
}
