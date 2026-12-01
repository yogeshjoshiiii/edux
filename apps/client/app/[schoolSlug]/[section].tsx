import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import { apiRequest, decodeObject } from "@/src/api/client";
import {
  decodeClassroomRoster,
  decodeClassrooms,
  decodeStudents,
  type AttendanceStatus,
  type ClassroomRoster,
  type ClassroomSummary,
  type StudentSummary,
} from "@/src/api/school";
import { getApiBaseUrl, useAuth } from "@/src/auth/AuthContext";
import { Brand } from "@/src/ui/Brand";
import { AuthenticatedImage } from "@/src/ui/AuthenticatedImage";
import { GlassCard } from "@/src/ui/GlassCard";
import { colors } from "@/src/ui/theme";

const statuses: Array<{ value: AttendanceStatus; label: string }> = [
  { value: "PRESENT", label: "Here" },
  { value: "ABSENT", label: "Absent" },
  { value: "LATE", label: "Late" },
  { value: "EXCUSED", label: "Excused" },
];

const studentFieldLabels: Record<string, string> = {
  dateOfBirth: "Date of birth",
  gradeLevel: "Grade level",
  address: "Home address",
  guardianName: "Guardian name",
  guardianEmail: "Guardian email",
  guardianPhone: "Guardian phone",
};

export default function SchoolSectionScreen() {
  const { schoolSlug, section } = useLocalSearchParams<{
    schoolSlug: string;
    section: string;
  }>();
  const { session, ready } = useAuth();
  const [students, setStudents] = useState<StudentSummary[]>([]);
  const [editingStudent, setEditingStudent] = useState<StudentSummary | null>(
    null,
  );
  const [classrooms, setClassrooms] = useState<ClassroomSummary[]>([]);
  const [roster, setRoster] = useState<ClassroomRoster | null>(null);
  const [studentNumber, setStudentNumber] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [gradeLevel, setGradeLevel] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [address, setAddress] = useState("");
  const [guardianName, setGuardianName] = useState("");
  const [guardianEmail, setGuardianEmail] = useState("");
  const [guardianPhone, setGuardianPhone] = useState("");
  const [editedFields, setEditedFields] = useState<Set<string>>(
    () => new Set(),
  );
  const [photoAsset, setPhotoAsset] =
    useState<ImagePicker.ImagePickerAsset | null>(null);
  const [requiredFields, setRequiredFields] = useState<string[]>([]);
  const [className, setClassName] = useState("");
  const [academicYear, setAcademicYear] = useState(
    `${new Date().getFullYear()}-${new Date().getFullYear() + 1}`,
  );
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const title = useMemo(() => {
    if (section === "students") return "Student directory";
    if (section === "classes") return "Classes & rosters";
    return "Daily attendance";
  }, [section]);

  const loadSection = useCallback(async () => {
    if (!session) return;
    setLoading(true);
    setError("");
    try {
      if (section === "students") {
        const [result, policy] = await Promise.all([
          apiRequest(
            `/schools/${encodeURIComponent(schoolSlug)}/students`,
            session.accessToken,
            decodeStudents,
          ),
          apiRequest(
            `/schools/${encodeURIComponent(schoolSlug)}/students/field-policy`,
            session.accessToken,
            (value) => {
              if (
                !Array.isArray(value) ||
                !value.every((item) => typeof item === "string")
              ) {
                throw new Error(
                  "The student field policy response is invalid.",
                );
              }
              return value;
            },
          ),
        ]);
        setStudents(result);
        setRequiredFields(policy);
      } else {
        const result = await apiRequest(
          `/schools/${encodeURIComponent(schoolSlug)}/classrooms`,
          session.accessToken,
          decodeClassrooms,
        );
        setClassrooms(result);
      }
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to load this section.",
      );
    } finally {
      setLoading(false);
    }
  }, [schoolSlug, section, session]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadSection();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadSection]);

  if (!ready) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={colors.dark} />
      </View>
    );
  }

  if (!session || session.school.slug !== schoolSlug) {
    return (
      <Redirect
        href={{ pathname: "/[schoolSlug]/login", params: { schoolSlug } }}
      />
    );
  }

  if (
    section !== "students" &&
    section !== "classes" &&
    section !== "attendance"
  ) {
    return <Redirect href="/[schoolSlug]/dashboard" />;
  }

  async function createStudent() {
    if (
      !session ||
      !studentNumber.trim() ||
      !firstName.trim() ||
      !lastName.trim()
    ) {
      setError("Student ID, first name and last name are required.");
      return;
    }
    const values: Record<string, string> = {
      dateOfBirth,
      gradeLevel,
      address,
      guardianName,
      guardianEmail,
      guardianPhone,
    };
    const missingField = requiredFields.find((field) => !values[field]?.trim());
    if (missingField) {
      if (
        (missingField === "dateOfBirth" || missingField === "address") &&
        !canWritePersonal
      ) {
        setError(
          "A required personal field needs extra access. Ask a school administrator to update the required fields or your permissions.",
        );
        return;
      }
      if (
        ["guardianName", "guardianEmail", "guardianPhone"].includes(
          missingField,
        ) &&
        !canWriteContacts
      ) {
        setError(
          "A required guardian field needs extra access. Ask a school administrator to update the required fields or your permissions.",
        );
        return;
      }
      setError(
        `${studentFieldLabels[missingField] ?? missingField} is required.`,
      );
      return;
    }

    setSaving(true);
    setError("");
    setNotice("");
    let savedStudentId = editingStudent?.id ?? "";
    const optionalValue = (value: string): string | null | undefined => {
      const trimmed = value.trim();
      return trimmed || (editingStudent ? null : undefined);
    };
    const payload: Record<string, string | null | undefined> = {
      studentNumber: studentNumber.trim(),
      firstName: firstName.trim(),
      lastName: lastName.trim(),
    };
    if (!editingStudent || editedFields.has("gradeLevel")) {
      payload.gradeLevel = optionalValue(gradeLevel);
    }
    if (canWritePersonal) {
      if (!editingStudent || editedFields.has("dateOfBirth")) {
        payload.dateOfBirth = optionalValue(dateOfBirth);
      }
      if (!editingStudent || editedFields.has("address")) {
        payload.address = optionalValue(address);
      }
    }
    if (canWriteContacts) {
      if (!editingStudent || editedFields.has("guardianName")) {
        payload.guardianName = optionalValue(guardianName);
      }
      if (!editingStudent || editedFields.has("guardianEmail")) {
        payload.guardianEmail = optionalValue(guardianEmail);
      }
      if (!editingStudent || editedFields.has("guardianPhone")) {
        payload.guardianPhone = optionalValue(guardianPhone);
      }
    }
    try {
      const created = await apiRequest(
        `/schools/${encodeURIComponent(schoolSlug)}/students${
          editingStudent ? `/${encodeURIComponent(editingStudent.id)}` : ""
        }`,
        session.accessToken,
        decodeObject,
        {
          method: editingStudent ? "PATCH" : "POST",
          body: JSON.stringify(payload),
        },
      );
      if (typeof created.id !== "string") {
        throw new Error("The student was saved but the response was invalid.");
      }
      savedStudentId = created.id;

      const selectedPhoto = photoAsset;
      if (selectedPhoto) {
        try {
          const photoBlob: Blob =
            selectedPhoto.file ??
            (await fetch(selectedPhoto.uri).then((response) =>
              response.blob(),
            ));
          const form = new FormData();
          form.append(
            "photo",
            photoBlob,
            selectedPhoto.fileName ?? "student-photo",
          );
          await apiRequest(
            `/schools/${encodeURIComponent(schoolSlug)}/students/${encodeURIComponent(savedStudentId)}/photo`,
            session.accessToken,
            decodeObject,
            { method: "POST", body: form },
          );
        } catch (photoError) {
          await loadSection();
          throw new Error(
            `The student profile was saved, but the photo could not be uploaded: ${
              photoError instanceof Error
                ? photoError.message
                : "unknown upload error"
            }`,
          );
        }
      }

      setStudentNumber("");
      setFirstName("");
      setLastName("");
      setEditingStudent(null);
      setDateOfBirth("");
      setGradeLevel("");
      setAddress("");
      setGuardianName("");
      setGuardianEmail("");
      setGuardianPhone("");
      setEditedFields(new Set());
      setPhotoAsset(null);
      setNotice(
        editingStudent ? "Student profile updated." : "Student profile added.",
      );
      await loadSection();
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : savedStudentId
            ? "The student was saved, but an additional step failed."
            : "Unable to add this student.",
      );
    } finally {
      setSaving(false);
    }
  }

  function editStudent(student: StudentSummary) {
    setEditingStudent(student);
    setEditedFields(new Set());
    setStudentNumber(student.studentNumber);
    setFirstName(student.firstName);
    setLastName(student.lastName);
    setDateOfBirth(student.dateOfBirth?.slice(0, 10) ?? "");
    setGradeLevel(student.gradeLevel ?? "");
    setAddress(student.address ?? "");
    setGuardianName(student.guardianName ?? "");
    setGuardianEmail(student.guardianEmail ?? "");
    setGuardianPhone(student.guardianPhone ?? "");
    setPhotoAsset(null);
    setError("");
    setNotice("");
  }

  function markFieldEdited(field: string) {
    setEditedFields((current) => new Set(current).add(field));
  }

  function cancelEdit() {
    setEditingStudent(null);
    setEditedFields(new Set());
    setStudentNumber("");
    setFirstName("");
    setLastName("");
    setDateOfBirth("");
    setGradeLevel("");
    setAddress("");
    setGuardianName("");
    setGuardianEmail("");
    setGuardianPhone("");
    setPhotoAsset(null);
  }

  async function chooseStudentPhoto() {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });
      if (!result.canceled) {
        setPhotoAsset(result.assets[0]);
      }
    } catch (pickerError) {
      setError(
        pickerError instanceof Error
          ? pickerError.message
          : "Unable to select a student photo.",
      );
    }
  }

  async function exportStudents() {
    if (!session) return;
    if (Platform.OS !== "web") {
      setError("Student CSV download is currently available in the web app.");
      return;
    }

    setError("");
    setNotice("");
    try {
      const response = await fetch(
        `${getApiBaseUrl()}/schools/${encodeURIComponent(schoolSlug)}/students/export.csv`,
        { headers: { Authorization: `Bearer ${session.accessToken}` } },
      );
      if (!response.ok) {
        const body: unknown = await response.json();
        const errorBody = decodeObject(body);
        throw new Error(
          typeof errorBody.message === "string"
            ? errorBody.message
            : "The student export could not be downloaded.",
        );
      }

      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = "edux-students.csv";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice("Student data downloaded as a CSV spreadsheet.");
    } catch (exportError) {
      setError(
        exportError instanceof Error
          ? exportError.message
          : "The student export could not be downloaded.",
      );
    }
  }

  async function createClassroom() {
    if (!session || !className.trim() || !gradeLevel.trim()) {
      setError("Class name and grade level are required.");
      return;
    }

    setSaving(true);
    setError("");
    setNotice("");
    try {
      await apiRequest(
        `/schools/${encodeURIComponent(schoolSlug)}/classrooms`,
        session.accessToken,
        (value) => value,
        {
          method: "POST",
          body: JSON.stringify({
            name: className.trim(),
            gradeLevel: gradeLevel.trim(),
            academicYear: academicYear.trim(),
          }),
        },
      );
      setClassName("");
      setGradeLevel("");
      setNotice("Class created.");
      await loadSection();
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to create this class.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function openRoster(classroomId: string) {
    if (!session) return;
    setError("");
    setNotice("");
    setLoading(true);
    try {
      const result = await apiRequest(
        `/schools/${encodeURIComponent(schoolSlug)}/classrooms/${encodeURIComponent(classroomId)}/roster`,
        session.accessToken,
        decodeClassroomRoster,
      );
      setRoster(result);
      if (
        section === "classes" &&
        (session.user.permissions.includes("*") ||
          session.user.permissions.includes("students:write"))
      ) {
        await loadStudentsIfNeeded();
      }
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to load this class roster.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function enrollStudent(studentId: string) {
    if (!session || !roster) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await apiRequest(
        `/schools/${encodeURIComponent(schoolSlug)}/classrooms/${encodeURIComponent(roster.classroom.id)}/enrollments`,
        session.accessToken,
        (value) => value,
        { method: "POST", body: JSON.stringify({ studentId }) },
      );
      await openRoster(roster.classroom.id);
      setNotice("Student enrolled in this class.");
      await loadStudentsIfNeeded();
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to enrol this student.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function loadStudentsIfNeeded() {
    if (!session) return;
    const result = await apiRequest(
      `/schools/${encodeURIComponent(schoolSlug)}/students`,
      session.accessToken,
      decodeStudents,
    );
    setStudents(result);
  }

  async function markAttendance(studentId: string, status: AttendanceStatus) {
    if (!session || !roster) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await apiRequest(
        `/schools/${encodeURIComponent(schoolSlug)}/attendance`,
        session.accessToken,
        (value) => value,
        {
          method: "POST",
          body: JSON.stringify({
            studentId,
            classroomId: roster.classroom.id,
            attendanceDate: roster.attendanceDate,
            status,
          }),
        },
      );
      setRoster((current) =>
        current
          ? {
              ...current,
              roster: current.roster.map((student) =>
                student.id === studentId
                  ? { ...student, attendanceStatus: status }
                  : student,
              ),
            }
          : current,
      );
      setNotice("Attendance saved.");
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to save attendance.",
      );
    } finally {
      setSaving(false);
    }
  }

  const enrolledIds = new Set(
    roster?.roster.map((student) => student.id) ?? [],
  );
  const canManageStudents =
    session.user.permissions.includes("*") ||
    session.user.permissions.includes("students:write");
  const canWritePersonal =
    session.user.permissions.includes("*") ||
    session.user.permissions.includes("students:write:personal");
  const canWriteContacts =
    session.user.permissions.includes("*") ||
    session.user.permissions.includes("students:write:contact");
  const canWritePhoto =
    session.user.permissions.includes("*") ||
    session.user.permissions.includes("students:write:photo");
  const canManageClasses =
    session.user.permissions.includes("*") ||
    session.user.permissions.includes("classes:write");
  const canMarkAttendance =
    session.user.permissions.includes("*") ||
    session.user.permissions.includes("attendance:write");
  const canExportStudents =
    session.user.permissions.includes("*") ||
    session.user.permissions.includes("students:export");
  const showStudentForm = section === "students" && canManageStudents;
  const showClassForm = section === "classes" && canManageClasses;
  const inRoster = roster !== null;

  return (
    <ScrollView contentContainerStyle={styles.scrollContent}>
      <View style={styles.page}>
        <View style={styles.header}>
          <Brand compact />
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              router.replace({
                pathname: "/[schoolSlug]/dashboard",
                params: { schoolSlug },
              })
            }
            style={styles.backButton}
          >
            <Text style={styles.backText}>Dashboard</Text>
          </Pressable>
        </View>

        <View style={styles.heading}>
          <Text style={styles.schoolName}>{session.school.name}</Text>
          <Text style={styles.title}>
            {inRoster ? roster.classroom.name : title}
          </Text>
          <Text style={styles.subtitle}>
            {inRoster
              ? `${roster.classroom.gradeLevel} · ${roster.classroom.academicYear}`
              : "School records, kept clear and up to date."}
          </Text>
        </View>
        {section === "students" && canExportStudents ? (
          <Pressable
            accessibilityRole="button"
            disabled={saving}
            onPress={() => void exportStudents()}
            style={styles.exportButton}
          >
            <Text style={styles.exportButtonText}>Download spreadsheet</Text>
          </Pressable>
        ) : null}

        {error ? (
          <View accessibilityRole="alert" style={styles.errorBanner}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}
        {notice ? (
          <View accessibilityRole="status" style={styles.noticeBanner}>
            <Text style={styles.noticeText}>{notice}</Text>
          </View>
        ) : null}

        {showStudentForm ? (
          <GlassCard style={styles.formCard}>
            <Text style={styles.cardTitle}>
              {editingStudent ? "Edit student profile" : "Add a student"}
            </Text>
            <Text style={styles.formHint}>
              Add only information your school needs to manage learning and
              care.
            </Text>
            <View style={styles.formGrid}>
              <Field
                label="Student ID"
                value={studentNumber}
                onChangeText={setStudentNumber}
                placeholder="e.g. 2026-001"
                required
              />
              <Field
                label="First name"
                value={firstName}
                onChangeText={setFirstName}
                placeholder="First name"
                required
              />
              <Field
                label="Last name"
                value={lastName}
                onChangeText={setLastName}
                placeholder="Last name"
                required
              />
              <Field
                label="Grade level"
                value={gradeLevel}
                onChangeText={(value) => {
                  setGradeLevel(value);
                  markFieldEdited("gradeLevel");
                }}
                placeholder="e.g. Grade 8"
                required={requiredFields.includes("gradeLevel")}
              />
              {canWritePersonal ? (
                <>
                  <Field
                    label="Date of birth"
                    value={dateOfBirth}
                    onChangeText={(value) => {
                      setDateOfBirth(value);
                      markFieldEdited("dateOfBirth");
                    }}
                    placeholder="YYYY-MM-DD"
                    required={requiredFields.includes("dateOfBirth")}
                  />
                  <Field
                    label="Home address"
                    value={address}
                    onChangeText={(value) => {
                      setAddress(value);
                      markFieldEdited("address");
                    }}
                    placeholder="Optional"
                    required={requiredFields.includes("address")}
                  />
                </>
              ) : null}
              {canWriteContacts ? (
                <>
                  <Field
                    label="Guardian name"
                    value={guardianName}
                    onChangeText={(value) => {
                      setGuardianName(value);
                      markFieldEdited("guardianName");
                    }}
                    placeholder="Optional"
                    required={requiredFields.includes("guardianName")}
                  />
                  <Field
                    label="Guardian email"
                    value={guardianEmail}
                    onChangeText={(value) => {
                      setGuardianEmail(value);
                      markFieldEdited("guardianEmail");
                    }}
                    placeholder="Optional"
                    keyboardType="email-address"
                    required={requiredFields.includes("guardianEmail")}
                  />
                  <Field
                    label="Guardian phone"
                    value={guardianPhone}
                    onChangeText={(value) => {
                      setGuardianPhone(value);
                      markFieldEdited("guardianPhone");
                    }}
                    placeholder="Optional"
                    keyboardType="phone-pad"
                    required={requiredFields.includes("guardianPhone")}
                  />
                </>
              ) : null}
            </View>
            {canWritePhoto ? (
              <View style={styles.photoRow}>
                {photoAsset ? (
                  <Image
                    accessibilityLabel="Selected student photo"
                    source={{ uri: photoAsset.uri }}
                    style={styles.photoPreview}
                  />
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  disabled={saving}
                  onPress={() => void chooseStudentPhoto()}
                  style={styles.photoButton}
                >
                  <Text style={styles.photoButtonText}>
                    {photoAsset ? "Change photo" : "Add student photo"}
                  </Text>
                </Pressable>
                <Text style={styles.formHint}>
                  JPEG, PNG or WebP · up to 5 MB
                </Text>
              </View>
            ) : null}
            <PrimaryButton
              title={
                saving
                  ? "Saving…"
                  : editingStudent
                    ? "Save changes"
                    : "Add student"
              }
              onPress={() => void createStudent()}
              disabled={saving}
            />
            {editingStudent ? (
              <Pressable
                accessibilityRole="button"
                disabled={saving}
                onPress={cancelEdit}
                style={styles.cancelButton}
              >
                <Text style={styles.cancelText}>Cancel edit</Text>
              </Pressable>
            ) : null}
          </GlassCard>
        ) : null}

        {showClassForm ? (
          <GlassCard style={styles.formCard}>
            <Text style={styles.cardTitle}>Create a class</Text>
            <View style={styles.formGrid}>
              <Field
                label="Class name"
                value={className}
                onChangeText={setClassName}
                placeholder="e.g. 8 Blue"
              />
              <Field
                label="Grade level"
                value={gradeLevel}
                onChangeText={setGradeLevel}
                placeholder="e.g. Grade 8"
              />
              <Field
                label="Academic year"
                value={academicYear}
                onChangeText={setAcademicYear}
                placeholder="2026-2027"
              />
            </View>
            <PrimaryButton
              title={saving ? "Saving…" : "Create class"}
              onPress={() => void createClassroom()}
              disabled={saving}
            />
          </GlassCard>
        ) : null}

        {loading ? (
          <ActivityIndicator color={colors.dark} style={styles.loader} />
        ) : null}

        {section === "students" && !loading
          ? students.map((student) => (
              <Pressable
                key={student.id}
                accessibilityRole={canManageStudents ? "button" : undefined}
                disabled={!canManageStudents}
                onPress={() => editStudent(student)}
              >
                <GlassCard key={student.id} style={styles.rowCard}>
                  {student.photoAvailable ? (
                    <AuthenticatedImage
                      accessibilityLabel={`Photo of ${student.firstName} ${student.lastName}`}
                      uri={`${getApiBaseUrl()}/schools/${encodeURIComponent(schoolSlug)}/students/${encodeURIComponent(student.id)}/photo`}
                      accessToken={session.accessToken}
                      style={styles.studentPhoto}
                      fallback={
                        <View style={styles.photoFallback}>
                          <Text style={styles.photoFallbackText}>
                            {student.firstName.slice(0, 1).toUpperCase()}
                          </Text>
                        </View>
                      }
                    />
                  ) : null}
                  <View style={styles.rowMain}>
                    <Text style={styles.rowTitle}>
                      {student.firstName} {student.lastName}
                    </Text>
                    <Text style={styles.rowDetail}>
                      {student.studentNumber} ·{" "}
                      {student.gradeLevel ?? "Grade not set"}
                    </Text>
                  </View>
                  <Text style={styles.statusPill}>Active</Text>
                </GlassCard>
              </Pressable>
            ))
          : null}

        {(section === "classes" || section === "attendance") &&
        !inRoster &&
        !loading
          ? classrooms.map((classroom) => (
              <Pressable
                key={classroom.id}
                accessibilityRole="button"
                onPress={() => void openRoster(classroom.id)}
              >
                <GlassCard style={styles.rowCard}>
                  <View style={styles.rowMain}>
                    <Text style={styles.rowTitle}>{classroom.name}</Text>
                    <Text style={styles.rowDetail}>
                      {classroom.gradeLevel} · {classroom.academicYear} ·{" "}
                      {classroom.studentCount} students
                    </Text>
                  </View>
                  <Text style={styles.rowArrow}>›</Text>
                </GlassCard>
              </Pressable>
            ))
          : null}

        {inRoster ? (
          <View>
            <View style={styles.rosterHeader}>
              <Text style={styles.rosterCount}>
                {roster.roster.length} enrolled students
              </Text>
              {section === "attendance" ? (
                <Text style={styles.rosterDate}>
                  {new Intl.DateTimeFormat("en", {
                    dateStyle: "medium",
                    timeZone: "UTC",
                  }).format(new Date(`${roster.attendanceDate}T00:00:00Z`))}
                </Text>
              ) : null}
              <Pressable
                accessibilityRole="button"
                onPress={() => setRoster(null)}
                style={styles.backButton}
              >
                <Text style={styles.backText}>All classes</Text>
              </Pressable>
            </View>
            {roster.roster.map((student) => (
              <GlassCard key={student.id} style={styles.rosterCard}>
                <View style={styles.rosterStudent}>
                  <Text style={styles.rowTitle}>
                    {student.firstName} {student.lastName}
                  </Text>
                  <Text style={styles.rowDetail}>{student.studentNumber}</Text>
                </View>
                {section === "attendance" && canMarkAttendance ? (
                  <View style={styles.statusActions}>
                    {statuses.map((status) => (
                      <Pressable
                        key={status.value}
                        accessibilityRole="button"
                        accessibilityState={{
                          selected: student.attendanceStatus === status.value,
                          disabled: saving,
                        }}
                        disabled={saving}
                        onPress={() =>
                          void markAttendance(student.id, status.value)
                        }
                        style={[
                          styles.statusButton,
                          student.attendanceStatus === status.value &&
                            styles.statusButtonSelected,
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusButtonText,
                            student.attendanceStatus === status.value &&
                              styles.statusButtonTextSelected,
                          ]}
                        >
                          {status.label}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
              </GlassCard>
            ))}
            {section === "classes" && canManageStudents ? (
              <GlassCard style={styles.formCard}>
                <Text style={styles.cardTitle}>Enrol a student</Text>
                {students.length === 0 ? (
                  <Text style={styles.formHint}>
                    Add student profiles first, then enrol them in a class.
                  </Text>
                ) : (
                  students
                    .filter((student) => !enrolledIds.has(student.id))
                    .map((student) => (
                      <View key={student.id} style={styles.enrollRow}>
                        <View style={styles.rowMain}>
                          <Text style={styles.rowTitle}>
                            {student.firstName} {student.lastName}
                          </Text>
                          <Text style={styles.rowDetail}>
                            {student.studentNumber}
                          </Text>
                        </View>
                        <Pressable
                          accessibilityRole="button"
                          disabled={saving}
                          onPress={() => void enrollStudent(student.id)}
                          style={styles.enrollButton}
                        >
                          <Text style={styles.enrollText}>Add</Text>
                        </Pressable>
                      </View>
                    ))
                )}
              </GlassCard>
            ) : null}
          </View>
        ) : null}

        {!loading &&
        !error &&
        (section === "students"
          ? students.length === 0
          : classrooms.length === 0) ? (
          <GlassCard style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>Nothing here yet</Text>
            <Text style={styles.formHint}>
              {section === "students"
                ? "Add your first student profile to get started."
                : "Create classes for your school year to begin."}
            </Text>
          </GlassCard>
        ) : null}
      </View>
    </ScrollView>
  );
}

interface FieldProps {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  keyboardType?: "default" | "email-address" | "phone-pad";
  required?: boolean;
}

function Field({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType = "default",
  required = false,
}: FieldProps) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>
        {label}
        {required ? " *" : ""}
      </Text>
      <TextInput
        autoCapitalize={keyboardType === "email-address" ? "none" : "words"}
        autoCorrect={false}
        keyboardType={keyboardType}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.subtle}
        style={styles.input}
        value={value}
      />
    </View>
  );
}

interface PrimaryButtonProps {
  title: string;
  onPress: () => void;
  disabled?: boolean;
}

function PrimaryButton({ title, onPress, disabled }: PrimaryButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={[styles.primaryButton, disabled && styles.buttonDisabled]}
    >
      <Text style={styles.primaryButtonText}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  centered: {
    alignItems: "center",
    backgroundColor: colors.canvas,
    flex: 1,
    justifyContent: "center",
  },
  scrollContent: {
    backgroundColor: colors.canvas,
    flexGrow: 1,
    paddingBottom: 40,
  },
  page: {
    alignSelf: "center",
    maxWidth: 1050,
    paddingHorizontal: 24,
    width: "100%",
  },
  header: {
    alignItems: "center",
    borderBottomColor: colors.line,
    borderBottomWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    minHeight: 72,
  },
  backButton: {
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  backText: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: "600",
  },
  heading: {
    paddingBottom: 24,
    paddingTop: 32,
  },
  schoolName: {
    color: colors.muted,
    fontSize: 12,
  },
  title: {
    color: colors.ink,
    fontSize: 30,
    fontWeight: "700",
    letterSpacing: -1,
    marginTop: 5,
  },
  subtitle: {
    color: colors.muted,
    fontSize: 13,
    marginTop: 6,
  },
  exportButton: {
    alignSelf: "flex-start",
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: 11,
    borderWidth: 1,
    marginBottom: 16,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  exportButtonText: {
    color: colors.dark,
    fontSize: 11,
    fontWeight: "600",
  },
  errorBanner: {
    backgroundColor: colors.dangerSoft,
    borderRadius: 14,
    marginBottom: 16,
    padding: 14,
  },
  errorText: {
    color: colors.danger,
    fontSize: 12,
  },
  noticeBanner: {
    backgroundColor: colors.successSoft,
    borderRadius: 14,
    marginBottom: 16,
    padding: 14,
  },
  noticeText: {
    color: colors.success,
    fontSize: 12,
  },
  formCard: {
    marginBottom: 16,
    padding: 20,
  },
  cardTitle: {
    color: colors.ink,
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 8,
  },
  formHint: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 18,
  },
  formGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    marginTop: 15,
  },
  field: {
    flexGrow: 1,
    minWidth: 190,
  },
  fieldLabel: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: "600",
    marginBottom: 6,
  },
  input: {
    backgroundColor: colors.surfaceMuted,
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    color: colors.ink,
    fontSize: 13,
    minHeight: 44,
    paddingHorizontal: 12,
  },
  photoRow: {
    alignItems: "center",
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    marginTop: 16,
  },
  photoPreview: {
    backgroundColor: colors.surfaceMuted,
    borderColor: colors.line,
    borderRadius: 28,
    borderWidth: 1,
    height: 56,
    width: 56,
  },
  photoButton: {
    borderColor: colors.line,
    borderRadius: 11,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 9,
  },
  photoButtonText: {
    color: colors.ink,
    fontSize: 11,
    fontWeight: "600",
  },
  cancelButton: {
    alignSelf: "flex-start",
    marginTop: 12,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  cancelText: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: "600",
  },
  primaryButton: {
    alignItems: "center",
    alignSelf: "flex-start",
    backgroundColor: colors.dark,
    borderRadius: 12,
    marginTop: 16,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  primaryButtonText: {
    color: colors.surface,
    fontSize: 12,
    fontWeight: "700",
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  loader: {
    marginVertical: 30,
  },
  rowCard: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 10,
    minHeight: 76,
    paddingHorizontal: 18,
    paddingVertical: 14,
  },
  rowMain: {
    flex: 1,
  },
  studentPhoto: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: 24,
    height: 48,
    marginRight: 13,
    width: 48,
  },
  photoFallback: {
    alignItems: "center",
    backgroundColor: colors.surfaceMuted,
    borderColor: colors.line,
    borderRadius: 24,
    borderWidth: 1,
    height: 48,
    justifyContent: "center",
    marginRight: 13,
    width: 48,
  },
  photoFallbackText: {
    color: colors.dark,
    fontSize: 16,
    fontWeight: "700",
  },
  rowTitle: {
    color: colors.ink,
    fontSize: 14,
    fontWeight: "600",
  },
  rowDetail: {
    color: colors.muted,
    fontSize: 11,
    marginTop: 5,
  },
  statusPill: {
    backgroundColor: colors.successSoft,
    borderRadius: 20,
    color: colors.success,
    fontSize: 10,
    fontWeight: "600",
    overflow: "hidden",
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  rowArrow: {
    color: colors.subtle,
    fontSize: 22,
    paddingHorizontal: 8,
  },
  rosterHeader: {
    alignItems: "center",
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  rosterCount: {
    color: colors.ink,
    fontSize: 13,
    fontWeight: "600",
  },
  rosterDate: {
    color: colors.muted,
    fontSize: 12,
  },
  rosterCard: {
    alignItems: "center",
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    justifyContent: "space-between",
    marginBottom: 9,
    minHeight: 72,
    padding: 14,
  },
  rosterStudent: {
    flex: 1,
    minWidth: 140,
  },
  statusActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 5,
  },
  statusButton: {
    borderColor: colors.line,
    borderRadius: 9,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 7,
  },
  statusButtonSelected: {
    backgroundColor: colors.dark,
    borderColor: colors.dark,
  },
  statusButtonText: {
    color: colors.muted,
    fontSize: 10,
    fontWeight: "600",
  },
  statusButtonTextSelected: {
    color: colors.surface,
  },
  enrollRow: {
    alignItems: "center",
    borderTopColor: colors.line,
    borderTopWidth: 1,
    flexDirection: "row",
    marginTop: 10,
    paddingTop: 12,
  },
  enrollButton: {
    backgroundColor: colors.surfaceMuted,
    borderColor: colors.line,
    borderRadius: 9,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  enrollText: {
    color: colors.ink,
    fontSize: 11,
    fontWeight: "600",
  },
  emptyCard: {
    marginTop: 12,
    padding: 22,
  },
  emptyTitle: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: "600",
    marginBottom: 6,
  },
});
