import { ArrayUnique, IsArray, IsIn, IsString } from 'class-validator';

export const optionalStudentFieldKeys = [
  'dateOfBirth',
  'gradeLevel',
  'address',
  'guardianName',
  'guardianEmail',
  'guardianPhone',
] as const;

export type OptionalStudentFieldKey =
  (typeof optionalStudentFieldKeys)[number];

export class StudentFieldPolicyDto {
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  @IsIn(optionalStudentFieldKeys, { each: true })
  requiredFields!: OptionalStudentFieldKey[];
}
