import { decodeObject } from './client';

export interface DashboardSummary {
  students: number;
  teachers: number;
  classrooms: number;
  attendanceToday: number;
  overdueInvoices: number;
  activeLibraryLoans: number;
}

export function decodeDashboard(value: unknown): DashboardSummary {
  const result = decodeObject(value);
  const students = result.students;
  const teachers = result.teachers;
  const classrooms = result.classrooms;
  const attendanceToday = result.attendanceToday;
  const overdueInvoices = result.overdueInvoices;
  const activeLibraryLoans = result.activeLibraryLoans;

  if (
    typeof students !== 'number' ||
    typeof teachers !== 'number' ||
    typeof classrooms !== 'number' ||
    typeof attendanceToday !== 'number' ||
    typeof overdueInvoices !== 'number' ||
    typeof activeLibraryLoans !== 'number'
  ) {
    throw new Error('The dashboard response is incomplete.');
  }

  return {
    students,
    teachers,
    classrooms,
    attendanceToday,
    overdueInvoices,
    activeLibraryLoans,
  };
}

export interface StudentSummary {
  id: string;
  studentNumber: string;
  firstName: string;
  lastName: string;
  gradeLevel: string | null;
  status: string;
  photoAvailable?: boolean;
  dateOfBirth?: string | null;
  address?: string | null;
  guardianName?: string | null;
  guardianEmail?: string | null;
  guardianPhone?: string | null;
}

export function decodeStudents(value: unknown): StudentSummary[] {
  if (!Array.isArray(value)) {
    throw new Error('The student list response is invalid.');
  }

  return value.map((item) => {
    const student = decodeObject(item);
    if (
      typeof student.id !== 'string' ||
      typeof student.studentNumber !== 'string' ||
      typeof student.firstName !== 'string' ||
      typeof student.lastName !== 'string' ||
      (student.gradeLevel !== null && typeof student.gradeLevel !== 'string') ||
      typeof student.status !== 'string' ||
      (student.photoAvailable !== undefined &&
        typeof student.photoAvailable !== 'boolean')
    ) {
      throw new Error('The student list response is invalid.');
    }

    return {
      id: student.id,
      studentNumber: student.studentNumber,
      firstName: student.firstName,
      lastName: student.lastName,
      gradeLevel: student.gradeLevel,
      status: student.status,
      photoAvailable: student.photoAvailable === true,
      ...(typeof student.dateOfBirth === 'string' ||
      student.dateOfBirth === null
        ? { dateOfBirth: student.dateOfBirth }
        : {}),
      ...(typeof student.address === 'string' || student.address === null
        ? { address: student.address }
        : {}),
      ...(typeof student.guardianName === 'string' ||
      student.guardianName === null
        ? { guardianName: student.guardianName }
        : {}),
      ...(typeof student.guardianEmail === 'string' ||
      student.guardianEmail === null
        ? { guardianEmail: student.guardianEmail }
        : {}),
      ...(typeof student.guardianPhone === 'string' ||
      student.guardianPhone === null
        ? { guardianPhone: student.guardianPhone }
        : {}),
    };
  });
}

export interface ClassroomSummary {
  id: string;
  name: string;
  gradeLevel: string;
  academicYear: string;
  studentCount: number;
}

export function decodeClassrooms(value: unknown): ClassroomSummary[] {
  if (!Array.isArray(value)) {
    throw new Error('The class list response is invalid.');
  }

  return value.map((item) => {
    const classroom = decodeObject(item);
    const count = decodeObject(classroom._count);
    if (
      typeof classroom.id !== 'string' ||
      typeof classroom.name !== 'string' ||
      typeof classroom.gradeLevel !== 'string' ||
      typeof classroom.academicYear !== 'string' ||
      typeof count.enrollments !== 'number'
    ) {
      throw new Error('The class list response is invalid.');
    }

    return {
      id: classroom.id,
      name: classroom.name,
      gradeLevel: classroom.gradeLevel,
      academicYear: classroom.academicYear,
      studentCount: count.enrollments,
    };
  });
}

export type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED';

function isAttendanceStatus(value: unknown): value is AttendanceStatus {
  return (
    value === 'PRESENT' ||
    value === 'ABSENT' ||
    value === 'LATE' ||
    value === 'EXCUSED'
  );
}

export interface ClassroomRoster {
  classroom: Omit<ClassroomSummary, 'studentCount'>;
  attendanceDate: string;
  roster: Array<StudentSummary & { attendanceStatus: AttendanceStatus | null }>;
}

export interface StudentPortalData {
  profile: {
    id: string;
    studentNumber: string;
    firstName: string;
    lastName: string;
    dateOfBirth: string | null;
    gradeLevel: string | null;
    address: string | null;
    guardianName: string | null;
    guardianEmail: string | null;
    guardianPhone: string | null;
    photoAvailable: boolean;
  };
  classes: Array<{ name: string }>;
  teachers: Array<{
    classroomName: string;
    subject: string | null;
    name: string;
    jobTitle: string | null;
    qualification: string | null;
  }>;
  attendance: Array<{ date: string; status: AttendanceStatus }>;
  grades: Array<{
    subject: string;
    assessmentName: string;
    score: number;
    maximumScore: number;
    publishedAt: string | null;
  }>;
}

export function decodeStudentPortal(value: unknown): StudentPortalData {
  const result = decodeObject(value);
  const profile = decodeObject(result.profile);
  if (
    typeof profile.id !== 'string' ||
    typeof profile.studentNumber !== 'string' ||
    typeof profile.firstName !== 'string' ||
    typeof profile.lastName !== 'string' ||
    (profile.dateOfBirth !== null && typeof profile.dateOfBirth !== 'string') ||
    (profile.gradeLevel !== null && typeof profile.gradeLevel !== 'string') ||
    (profile.address !== null && typeof profile.address !== 'string') ||
    (profile.guardianName !== null && typeof profile.guardianName !== 'string') ||
    (profile.guardianEmail !== null && typeof profile.guardianEmail !== 'string') ||
    (profile.guardianPhone !== null && typeof profile.guardianPhone !== 'string') ||
    typeof profile.photoAvailable !== 'boolean' ||
    !Array.isArray(result.classes) ||
    !Array.isArray(result.teachers) ||
    !Array.isArray(result.attendance) ||
    !Array.isArray(result.grades)
  ) {
    throw new Error('The student portal response is invalid.');
  }

  const classes = result.classes.map((item) => {
    const classroom = decodeObject(item);
    if (typeof classroom.name !== 'string') {
      throw new Error('The student portal class list is invalid.');
    }

    return { name: classroom.name };
  });
  const teachers = result.teachers.map((item) => {
    const teacher = decodeObject(item);
    if (
      typeof teacher.classroomName !== 'string' ||
      (teacher.subject !== null && typeof teacher.subject !== 'string') ||
      typeof teacher.name !== 'string' ||
      (teacher.jobTitle !== null && typeof teacher.jobTitle !== 'string') ||
      (teacher.qualification !== null &&
        typeof teacher.qualification !== 'string')
    ) {
      throw new Error('The student portal teacher list is invalid.');
    }

    return {
      classroomName: teacher.classroomName,
      subject: teacher.subject,
      name: teacher.name,
      jobTitle: teacher.jobTitle,
      qualification: teacher.qualification,
    };
  });
  const attendance = result.attendance.map((item) => {
    const record = decodeObject(item);
    if (
      typeof record.date !== 'string' ||
      !isAttendanceStatus(record.status)
    ) {
      throw new Error('The student portal attendance data is invalid.');
    }

    return { date: record.date, status: record.status };
  });
  const grades = result.grades.map((item) => {
    const grade = decodeObject(item);
    if (
      typeof grade.subject !== 'string' ||
      typeof grade.assessmentName !== 'string' ||
      typeof grade.score !== 'number' ||
      typeof grade.maximumScore !== 'number' ||
      (grade.publishedAt !== null && typeof grade.publishedAt !== 'string')
    ) {
      throw new Error('The student portal grade data is invalid.');
    }

    return {
      subject: grade.subject,
      assessmentName: grade.assessmentName,
      score: grade.score,
      maximumScore: grade.maximumScore,
      publishedAt: grade.publishedAt,
    };
  });

  return {
    profile: {
      id: profile.id,
      studentNumber: profile.studentNumber,
      firstName: profile.firstName,
      lastName: profile.lastName,
      dateOfBirth: profile.dateOfBirth,
      gradeLevel: profile.gradeLevel,
      address: profile.address,
      guardianName: profile.guardianName,
      guardianEmail: profile.guardianEmail,
      guardianPhone: profile.guardianPhone,
      photoAvailable: profile.photoAvailable,
    },
    classes,
    teachers,
    attendance,
    grades,
  };
}

export function decodeClassroomRoster(value: unknown): ClassroomRoster {
  const result = decodeObject(value);
  const classroom = decodeObject(result.classroom);
  if (
    typeof classroom.id !== 'string' ||
    typeof classroom.name !== 'string' ||
    typeof classroom.gradeLevel !== 'string' ||
    typeof classroom.academicYear !== 'string' ||
    typeof result.attendanceDate !== 'string' ||
    !Array.isArray(result.roster)
  ) {
    throw new Error('The class roster response is invalid.');
  }

  const roster = result.roster.map((item) => {
    const student = decodeObject(item);
    const attendanceStatus = student.attendanceStatus;
    if (
      typeof student.id !== 'string' ||
      typeof student.studentNumber !== 'string' ||
      typeof student.firstName !== 'string' ||
      typeof student.lastName !== 'string' ||
      (student.gradeLevel !== null && typeof student.gradeLevel !== 'string') ||
      (attendanceStatus !== null && !isAttendanceStatus(attendanceStatus))
    ) {
      throw new Error('The class roster response is invalid.');
    }

    return {
      id: student.id,
      studentNumber: student.studentNumber,
      firstName: student.firstName,
      lastName: student.lastName,
      gradeLevel: student.gradeLevel,
      status: 'ACTIVE',
      attendanceStatus,
    };
  });

  return {
    classroom: {
      id: classroom.id,
      name: classroom.name,
      gradeLevel: classroom.gradeLevel,
      academicYear: classroom.academicYear,
    },
    attendanceDate: result.attendanceDate,
    roster,
  };
}
