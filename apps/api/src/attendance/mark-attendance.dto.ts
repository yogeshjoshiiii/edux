import { IsEnum, IsString, MaxLength, Matches } from 'class-validator';
import { AttendanceStatus } from '@prisma/client';

export class MarkAttendanceDto {
  @IsString()
  @MaxLength(30)
  studentId!: string;

  @IsString()
  @MaxLength(30)
  classroomId!: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  attendanceDate!: string;

  @IsEnum(AttendanceStatus)
  status!: AttendanceStatus;
}
