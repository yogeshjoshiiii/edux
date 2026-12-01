import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { apiRequest } from "@/src/api/client";
import {
  decodeStudentPortal,
  type AttendanceStatus,
  type StudentPortalData,
} from "@/src/api/school";
import { getApiBaseUrl, useAuth } from "@/src/auth/AuthContext";
import { Brand } from "@/src/ui/Brand";
import { AuthenticatedImage } from "@/src/ui/AuthenticatedImage";
import { GlassCard } from "@/src/ui/GlassCard";
import { colors } from "@/src/ui/theme";

const attendanceLabels: Record<AttendanceStatus, string> = {
  PRESENT: "Present",
  ABSENT: "Absent",
  LATE: "Late",
  EXCUSED: "Excused",
};

const attendanceColors: Record<AttendanceStatus, string> = {
  PRESENT: colors.success,
  ABSENT: colors.danger,
  LATE: colors.warning,
  EXCUSED: colors.muted,
};

export default function StudentPortalScreen() {
  const { schoolSlug } = useLocalSearchParams<{ schoolSlug: string }>();
  const { session, ready } = useAuth();
  const [portal, setPortal] = useState<StudentPortalData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!session || session.school.slug !== schoolSlug) return;
    let active = true;
    apiRequest(
      `/schools/${encodeURIComponent(schoolSlug)}/students/me/portal`,
      session.accessToken,
      decodeStudentPortal,
    )
      .then((result) => {
        if (active) {
          setPortal(result);
          setError("");
        }
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : "Unable to load your school progress.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [schoolSlug, session]);

  const attendanceTotals = useMemo(() => {
    const totals: Record<AttendanceStatus, number> = {
      PRESENT: 0,
      ABSENT: 0,
      LATE: 0,
      EXCUSED: 0,
    };
    for (const record of portal?.attendance ?? []) {
      totals[record.status] += 1;
    }

    const total = Object.values(totals).reduce((sum, count) => sum + count, 0);
    return { totals, total };
  }, [portal]);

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
    !session.user.permissions.includes("*") &&
    !session.user.permissions.includes("profile:self:read")
  ) {
    return <Redirect href="/[schoolSlug]/dashboard" />;
  }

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
          <Text style={styles.title}>My learning</Text>
          <Text style={styles.subtitle}>
            Your profile and school progress, in one place.
          </Text>
        </View>

        {error ? (
          <View accessibilityRole="alert" style={styles.errorBanner}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}
        {loading ? (
          <ActivityIndicator color={colors.dark} style={styles.loader} />
        ) : null}

        {portal ? (
          <>
            <GlassCard style={styles.profileCard}>
              {portal.profile.photoAvailable ? (
                <AuthenticatedImage
                  accessibilityLabel="Your school profile photo"
                  uri={`${getApiBaseUrl()}/schools/${encodeURIComponent(schoolSlug)}/students/me/photo`}
                  accessToken={session.accessToken}
                  style={styles.photo}
                  fallback={
                    <View style={styles.photoPlaceholder}>
                      <Text style={styles.photoInitial}>
                        {portal.profile.firstName.slice(0, 1).toUpperCase()}
                      </Text>
                    </View>
                  }
                />
              ) : (
                <View style={styles.photoPlaceholder}>
                  <Text style={styles.photoInitial}>
                    {portal.profile.firstName.slice(0, 1).toUpperCase()}
                  </Text>
                </View>
              )}
              <View style={styles.profileDetails}>
                <Text style={styles.profileName}>
                  {portal.profile.firstName} {portal.profile.lastName}
                </Text>
                <Text style={styles.profileMeta}>
                  {portal.profile.studentNumber}
                  {portal.profile.gradeLevel
                    ? ` · ${portal.profile.gradeLevel}`
                    : ""}
                </Text>
                <Text style={styles.readOnlyNote}>
                  Profile details are managed by your school.
                </Text>
              </View>
            </GlassCard>

            <View style={styles.cardsRow}>
              <GlassCard style={styles.metricCard}>
                <Text style={styles.metricLabel}>Attendance records</Text>
                <Text style={styles.metricValue}>{attendanceTotals.total}</Text>
                <Text style={styles.metricNote}>Last 30 days</Text>
              </GlassCard>
              <GlassCard style={styles.metricCard}>
                <Text style={styles.metricLabel}>Published results</Text>
                <Text style={styles.metricValue}>{portal.grades.length}</Text>
                <Text style={styles.metricNote}>Visible to you</Text>
              </GlassCard>
              <GlassCard style={styles.metricCard}>
                <Text style={styles.metricLabel}>My classes</Text>
                <Text style={styles.metricValue}>{portal.classes.length}</Text>
                <Text style={styles.metricNote}>Current enrolments</Text>
              </GlassCard>
            </View>

            <View style={styles.contentGrid}>
              <GlassCard style={styles.contentCard}>
                <Text style={styles.cardTitle}>Attendance · last 30 days</Text>
                {attendanceTotals.total === 0 ? (
                  <Text style={styles.emptyText}>
                    Attendance records will appear here when your teachers mark
                    the class register.
                  </Text>
                ) : (
                  (Object.keys(attendanceLabels) as AttendanceStatus[]).map(
                    (status) => {
                      const count = attendanceTotals.totals[status];
                      const percentage = Math.round(
                        (count / attendanceTotals.total) * 100,
                      );
                      return (
                        <View key={status} style={styles.chartRow}>
                          <View style={styles.chartLabel}>
                            <Text style={styles.chartText}>
                              {attendanceLabels[status]}
                            </Text>
                            <Text style={styles.chartCount}>
                              {count} · {percentage}%
                            </Text>
                          </View>
                          <View
                            accessibilityLabel={`${attendanceLabels[status]} ${percentage}%`}
                            style={styles.barTrack}
                          >
                            <View
                              style={[
                                styles.bar,
                                {
                                  backgroundColor: attendanceColors[status],
                                  width: `${percentage}%`,
                                },
                              ]}
                            />
                          </View>
                        </View>
                      );
                    },
                  )
                )}
              </GlassCard>

              <GlassCard style={styles.contentCard}>
                <Text style={styles.cardTitle}>My teachers</Text>
                {portal.teachers.length === 0 ? (
                  <Text style={styles.emptyText}>
                    Your class teachers will appear here once they are assigned.
                  </Text>
                ) : (
                  portal.teachers.map((teacher, index) => (
                    <View
                      key={`${teacher.classroomName}-${teacher.name}-${teacher.subject}-${index}`}
                      style={styles.listRow}
                    >
                      <View style={styles.teacherMark}>
                        <Text style={styles.teacherInitial}>
                          {teacher.name.slice(0, 1).toUpperCase()}
                        </Text>
                      </View>
                      <View style={styles.listCopy}>
                        <Text style={styles.listTitle}>{teacher.name}</Text>
                        <Text style={styles.listDetail}>
                          {[teacher.subject, teacher.classroomName]
                            .filter(Boolean)
                            .join(" · ")}
                        </Text>
                        <Text style={styles.listDetail}>
                          {[teacher.jobTitle, teacher.qualification]
                            .filter(Boolean)
                            .join(" · ") || "Qualification not provided"}
                        </Text>
                      </View>
                    </View>
                  ))
                )}
              </GlassCard>

              <GlassCard style={styles.contentCard}>
                <Text style={styles.cardTitle}>Recent results</Text>
                {portal.grades.length === 0 ? (
                  <Text style={styles.emptyText}>
                    Published results from your teachers will show here.
                  </Text>
                ) : (
                  portal.grades.map((grade, index) => {
                    const percentage =
                      grade.maximumScore > 0
                        ? Math.round((grade.score / grade.maximumScore) * 100)
                        : 0;
                    return (
                      <View
                        key={`${grade.subject}-${grade.assessmentName}-${index}`}
                        style={styles.gradeRow}
                      >
                        <View style={styles.listCopy}>
                          <Text style={styles.listTitle}>{grade.subject}</Text>
                          <Text style={styles.listDetail}>
                            {grade.assessmentName}
                          </Text>
                        </View>
                        <Text style={styles.gradeScore}>
                          {grade.score}/{grade.maximumScore} · {percentage}%
                        </Text>
                      </View>
                    );
                  })
                )}
              </GlassCard>

              <GlassCard style={styles.contentCard}>
                <Text style={styles.cardTitle}>My school details</Text>
                <ProfileDetail
                  label="Date of birth"
                  value={portal.profile.dateOfBirth?.slice(0, 10) ?? null}
                />
                <ProfileDetail label="Address" value={portal.profile.address} />
                <ProfileDetail
                  label="Guardian"
                  value={portal.profile.guardianName}
                />
                <ProfileDetail
                  label="Guardian email"
                  value={portal.profile.guardianEmail}
                />
                <ProfileDetail
                  label="Guardian phone"
                  value={portal.profile.guardianPhone}
                />
              </GlassCard>
            </View>
          </>
        ) : null}
      </View>
    </ScrollView>
  );
}

function ProfileDetail({
  label,
  value,
}: {
  label: string;
  value: string | null;
}) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value || "Not provided"}</Text>
    </View>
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
    maxWidth: 1120,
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
  profileCard: {
    alignItems: "center",
    flexDirection: "row",
    gap: 18,
    marginBottom: 16,
    padding: 20,
  },
  photo: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: 34,
    height: 68,
    width: 68,
  },
  photoPlaceholder: {
    alignItems: "center",
    backgroundColor: colors.surfaceMuted,
    borderColor: colors.line,
    borderRadius: 34,
    borderWidth: 1,
    height: 68,
    justifyContent: "center",
    width: 68,
  },
  photoInitial: {
    color: colors.dark,
    fontSize: 24,
    fontWeight: "700",
  },
  profileDetails: {
    flex: 1,
  },
  profileName: {
    color: colors.ink,
    fontSize: 19,
    fontWeight: "700",
  },
  profileMeta: {
    color: colors.muted,
    fontSize: 12,
    marginTop: 4,
  },
  readOnlyNote: {
    color: colors.subtle,
    fontSize: 10,
    marginTop: 8,
  },
  cardsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    marginBottom: 16,
  },
  metricCard: {
    flex: 1,
    minWidth: 150,
    padding: 17,
  },
  metricLabel: {
    color: colors.muted,
    fontSize: 11,
  },
  metricValue: {
    color: colors.ink,
    fontSize: 26,
    fontWeight: "700",
    marginTop: 9,
  },
  metricNote: {
    color: colors.subtle,
    fontSize: 10,
    marginTop: 3,
  },
  contentGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 14,
  },
  contentCard: {
    flexGrow: 1,
    minWidth: 300,
    padding: 19,
    width: "48%",
  },
  cardTitle: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: "700",
    marginBottom: 13,
  },
  emptyText: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 18,
  },
  chartRow: {
    marginBottom: 13,
  },
  chartLabel: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  chartText: {
    color: colors.muted,
    fontSize: 11,
  },
  chartCount: {
    color: colors.ink,
    fontSize: 10,
    fontWeight: "600",
  },
  barTrack: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: 5,
    height: 8,
    overflow: "hidden",
  },
  bar: {
    borderRadius: 5,
    height: 8,
  },
  listRow: {
    alignItems: "center",
    borderTopColor: colors.line,
    borderTopWidth: 1,
    flexDirection: "row",
    gap: 11,
    paddingVertical: 12,
  },
  teacherMark: {
    alignItems: "center",
    backgroundColor: colors.surfaceMuted,
    borderColor: colors.line,
    borderRadius: 20,
    borderWidth: 1,
    height: 40,
    justifyContent: "center",
    width: 40,
  },
  teacherInitial: {
    color: colors.dark,
    fontSize: 14,
    fontWeight: "700",
  },
  listCopy: {
    flex: 1,
  },
  listTitle: {
    color: colors.ink,
    fontSize: 12,
    fontWeight: "600",
  },
  listDetail: {
    color: colors.muted,
    fontSize: 10,
    marginTop: 4,
  },
  gradeRow: {
    alignItems: "center",
    borderTopColor: colors.line,
    borderTopWidth: 1,
    flexDirection: "row",
    gap: 10,
    justifyContent: "space-between",
    paddingVertical: 12,
  },
  gradeScore: {
    color: colors.dark,
    fontSize: 11,
    fontWeight: "700",
  },
  detailRow: {
    borderTopColor: colors.line,
    borderTopWidth: 1,
    paddingVertical: 10,
  },
  detailLabel: {
    color: colors.subtle,
    fontSize: 10,
  },
  detailValue: {
    color: colors.ink,
    fontSize: 12,
    marginTop: 4,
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
  loader: {
    marginVertical: 30,
  },
});
