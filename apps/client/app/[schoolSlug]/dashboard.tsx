import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { apiRequest } from '@/src/api/client';
import { decodeDashboard, type DashboardSummary } from '@/src/api/school';
import { useAuth, type SchoolRole } from '@/src/auth/AuthContext';
import { Brand } from '@/src/ui/Brand';
import { GlassCard } from '@/src/ui/GlassCard';
import { colors } from '@/src/ui/theme';

interface DashboardTile {
  title: string;
  detail: string;
  icon: string;
  route?: string;
  available: boolean;
}

const roleTitles: Record<SchoolRole, string> = {
  OWNER: 'School owner',
  ADMIN: 'School administrator',
  SCHOOL_ADMIN: 'School administrator',
  TEACHER: 'Teacher',
  STUDENT: 'Student',
  PARENT: 'Family',
  STUDENT_MANAGER: 'Student services',
  LIBRARIAN: 'Library',
  FINANCE_MANAGER: 'Finance',
};

function getTiles(role: SchoolRole): DashboardTile[] {
  if (role === 'OWNER' || role === 'ADMIN' || role === 'SCHOOL_ADMIN') {
    return [
      { title: 'Students', detail: 'Profiles & enrolment', icon: '01', route: 'students', available: true },
      { title: 'Attendance', detail: 'Daily school register', icon: '02', route: 'attendance', available: true },
      { title: 'Teaching', detail: 'Classes & rosters', icon: '03', route: 'classes', available: true },
      { title: 'Student fields', detail: 'Required profile information', icon: '04', route: 'student-settings', available: true },
      { title: 'Data center', detail: 'Exports and imports', icon: '05', route: 'upgrade:data', available: true },
      { title: 'Website integration', detail: 'Portal link, widget & domains', icon: '06', route: 'website-integration', available: true },
      { title: 'Fees', detail: 'Invoices and collections', icon: '07', available: false },
      { title: 'Library', detail: 'Catalogue and lending', icon: '08', available: false },
    ];
  }

  if (role === 'TEACHER') {
    return [
      { title: 'My classes', detail: 'Your assigned classes', icon: '01', route: 'classes', available: true },
      { title: 'Attendance', detail: 'Take today’s register', icon: '02', route: 'attendance', available: true },
      { title: 'Results', detail: 'Assessments and grades', icon: '03', available: false },
    ];
  }

  if (role === 'STUDENT') {
    return [
      { title: 'My learning', detail: 'Profile, attendance & progress', icon: '01', route: 'portal', available: true },
      { title: 'Fees', detail: 'Balances and payments', icon: '02', available: false },
      { title: 'Study materials', detail: 'Lessons and downloads', icon: '03', available: false },
    ];
  }

  if (role === 'PARENT') {
    return [
      { title: 'My profile', detail: 'Personal school details', icon: '01', available: false },
      { title: 'Attendance', detail: 'View your record', icon: '02', available: false },
      { title: 'Results', detail: 'Grades and reports', icon: '03', available: false },
      { title: 'Fees', detail: 'Balances and payments', icon: '04', available: false },
      { title: 'Library', detail: 'Loans and due dates', icon: '05', available: false },
    ];
  }

  if (role === 'LIBRARIAN') {
    return [
      { title: 'Library', detail: 'Catalogue and lending', icon: '01', available: false },
      { title: 'Students', detail: 'Search school members', icon: '02', route: 'students', available: true },
    ];
  }

  return [
    { title: 'Students', detail: 'Profiles and enrolment', icon: '01', route: 'students', available: true },
    { title: 'Attendance', detail: 'Attendance records', icon: '02', route: 'attendance', available: true },
    { title: 'Fees', detail: 'Invoices and collections', icon: '03', available: false },
  ];
}

export default function SchoolDashboardScreen() {
  const { schoolSlug } = useLocalSearchParams<{ schoolSlug: string }>();
  const { session, ready, signOut } = useAuth();
  const { width } = useWindowDimensions();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const wide = width >= 980;
  const tiles = useMemo(
    () => (session ? getTiles(session.user.role) : []),
    [session],
  );

  useEffect(() => {
    if (!session || session.school.slug !== schoolSlug) {
      return;
    }

    let active = true;
    apiRequest(
      `/schools/${encodeURIComponent(schoolSlug)}/dashboard`,
      session.accessToken,
      decodeDashboard,
    )
      .then((result) => {
        if (active) {
          setSummary(result);
          setError('');
        }
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : 'Unable to load your school dashboard.',
          );
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [schoolSlug, session]);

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
        href={{ pathname: '/[schoolSlug]/login', params: { schoolSlug } }}
      />
    );
  }

  function openTile(tile: DashboardTile) {
    if (!tile.available || !tile.route) {
      return;
    }

    if (tile.route.startsWith('upgrade:')) {
      router.push(
        `/${schoolSlug}/upgrade/${tile.route.slice('upgrade:'.length)}`,
      );
      return;
    }

    if (tile.route === 'portal') {
      router.push({
        pathname: '/[schoolSlug]/[section]',
        params: { schoolSlug, section: 'portal' },
      });
      return;
    }

    if (tile.route === 'student-settings') {
      router.push({
        pathname: '/[schoolSlug]/[section]',
        params: { schoolSlug, section: 'student-settings' },
      });
      return;
    }

    if (tile.route === 'website-integration') {
      router.push({
        pathname: '/[schoolSlug]/website-integration',
        params: { schoolSlug },
      });
      return;
    }

    router.push({
      pathname: '/[schoolSlug]/[section]',
      params: { schoolSlug, section: tile.route },
    });
  }

  const metrics = summary
    ? [
        { label: 'Students', value: summary.students, note: 'Active profiles' },
        { label: 'Teaching team', value: summary.teachers, note: 'Active staff' },
        { label: 'Classes', value: summary.classrooms, note: 'School groups' },
        { label: 'Attendance today', value: summary.attendanceToday, note: 'Register entries' },
      ]
    : [];

  return (
    <ScrollView contentContainerStyle={styles.scrollContent}>
      <View style={styles.page}>
        <View style={styles.header}>
          <Brand compact />
          <Pressable
            accessibilityRole="button"
            onPress={() => void signOut().then(() => router.replace('/'))}
            style={styles.signOutButton}
          >
            <Text style={styles.signOutText}>Sign out</Text>
          </Pressable>
        </View>

        <Animated.View entering={FadeInDown.duration(420)} style={styles.welcome}>
          <View>
            <Text style={styles.eyebrow}>{roleTitles[session.user.role]}</Text>
            <Text style={styles.schoolTitle}>{session.school.name}</Text>
            <Text style={styles.welcomeCopy}>
              Good to see you, {session.user.displayName.split(' ')[0]}.
            </Text>
          </View>
          <View style={styles.datePill}>
            <Text style={styles.datePillText}>
              {new Intl.DateTimeFormat('en', {
                weekday: 'short',
                day: 'numeric',
                month: 'short',
              }).format(new Date())}
            </Text>
          </View>
        </Animated.View>

        {(session.user.role === 'OWNER' ||
          session.user.role === 'ADMIN' ||
          session.user.role === 'SCHOOL_ADMIN') && (
          <View style={[styles.metrics, wide && styles.metricsWide]}>
            {metrics.map((metric, index) => (
              <Animated.View
                key={metric.label}
                entering={FadeInDown.duration(420).delay(70 + index * 55)}
                style={styles.metricWrap}
              >
                <GlassCard style={styles.metricCard}>
                  <Text style={styles.metricLabel}>{metric.label}</Text>
                  <Text style={styles.metricValue}>
                    {loading ? '—' : metric.value.toLocaleString()}
                  </Text>
                  <Text style={styles.metricNote}>{metric.note}</Text>
                </GlassCard>
              </Animated.View>
            ))}
          </View>
        )}

        {error ? (
          <View accessibilityRole="alert" style={styles.errorBanner}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        <View style={styles.sectionHeading}>
          <View>
            <Text style={styles.sectionTitle}>Your workspace</Text>
            <Text style={styles.sectionSubtitle}>
              The tools available for your role.
            </Text>
          </View>
          {loading ? <ActivityIndicator color={colors.muted} /> : null}
        </View>

        <View style={[styles.tiles, wide && styles.tilesWide]}>
          {tiles.map((tile, index) => (
            <Animated.View
              key={tile.title}
              entering={FadeInDown.duration(430).delay(130 + index * 55)}
              style={[styles.tileWrap, wide && styles.tileWrapWide]}
            >
              <Pressable
                accessibilityRole={tile.available ? 'button' : undefined}
                accessibilityState={{ disabled: !tile.available }}
                disabled={!tile.available}
                onPress={() => openTile(tile)}
                style={({ pressed }) => [
                  styles.tilePressable,
                  pressed && styles.tilePressed,
                  !tile.available && styles.tileUnavailable,
                ]}
              >
                <GlassCard style={styles.tile}>
                  <View style={styles.tileTop}>
                    <View style={styles.tileIcon}>
                      <Text style={styles.tileIconText}>{tile.icon}</Text>
                    </View>
                    <Text style={styles.tileArrow}>
                      {tile.available ? '↗' : '···'}
                    </Text>
                  </View>
                  <Text style={styles.tileTitle}>{tile.title}</Text>
                  <Text style={styles.tileDetail}>{tile.detail}</Text>
                  {!tile.available ? (
                    <Text style={styles.tileBadge}>In rollout</Text>
                  ) : null}
                </GlassCard>
              </Pressable>
            </Animated.View>
          ))}
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerText}>EDUX · A calmer school day.</Text>
          <Text style={styles.footerText}>School workspace · {schoolSlug}</Text>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  centered: {
    alignItems: 'center',
    backgroundColor: colors.canvas,
    flex: 1,
    justifyContent: 'center',
  },
  scrollContent: {
    backgroundColor: colors.canvas,
    flexGrow: 1,
    minHeight: '100%',
  },
  page: {
    alignSelf: 'center',
    maxWidth: 1240,
    paddingHorizontal: 28,
    width: '100%',
  },
  header: {
    alignItems: 'center',
    borderBottomColor: colors.line,
    borderBottomWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    minHeight: 76,
  },
  signOutButton: {
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 15,
    paddingVertical: 9,
  },
  signOutText: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '600',
  },
  welcome: {
    alignItems: 'flex-end',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingBottom: 28,
    paddingTop: 38,
  },
  eyebrow: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.4,
    textTransform: 'uppercase',
  },
  schoolTitle: {
    color: colors.ink,
    fontSize: 30,
    fontWeight: '700',
    letterSpacing: -1,
    marginTop: 8,
  },
  welcomeCopy: {
    color: colors.muted,
    fontSize: 14,
    marginTop: 7,
  },
  datePill: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: 30,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  datePillText: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: '600',
  },
  metrics: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 42,
  },
  metricsWide: {
    gap: 16,
    flexWrap: 'nowrap',
  },
  metricWrap: {
    flex: 1,
    minWidth: 145,
  },
  metricCard: {
    minHeight: 128,
    padding: 18,
  },
  metricLabel: {
    color: colors.muted,
    fontSize: 12,
  },
  metricValue: {
    color: colors.ink,
    fontSize: 30,
    fontWeight: '700',
    letterSpacing: -1,
    marginTop: 12,
  },
  metricNote: {
    color: colors.subtle,
    fontSize: 10,
    marginTop: 2,
  },
  errorBanner: {
    backgroundColor: colors.warningSoft,
    borderRadius: 14,
    marginBottom: 26,
    padding: 14,
  },
  errorText: {
    color: colors.warning,
    fontSize: 12,
    lineHeight: 18,
  },
  sectionHeading: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 17,
  },
  sectionTitle: {
    color: colors.ink,
    fontSize: 19,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  sectionSubtitle: {
    color: colors.muted,
    fontSize: 12,
    marginTop: 4,
  },
  tiles: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
    paddingBottom: 48,
  },
  tilesWide: {
    gap: 18,
  },
  tileWrap: {
    width: '47%',
  },
  tileWrapWide: {
    width: '31.5%',
  },
  tilePressable: {
    flex: 1,
  },
  tilePressed: {
    opacity: 0.88,
    transform: [{ scale: 0.985 }],
  },
  tileUnavailable: {
    opacity: 0.72,
  },
  tile: {
    flex: 1,
    minHeight: 174,
    padding: 18,
  },
  tileTop: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  tileIcon: {
    alignItems: 'center',
    backgroundColor: colors.surfaceMuted,
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    height: 38,
    justifyContent: 'center',
    width: 38,
  },
  tileIconText: {
    color: colors.dark,
    fontSize: 11,
    fontWeight: '700',
  },
  tileArrow: {
    color: colors.subtle,
    fontSize: 20,
  },
  tileTitle: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: '600',
    marginTop: 19,
  },
  tileDetail: {
    color: colors.muted,
    fontSize: 11,
    marginTop: 5,
  },
  tileBadge: {
    alignSelf: 'flex-start',
    backgroundColor: colors.surfaceMuted,
    borderRadius: 8,
    color: colors.muted,
    fontSize: 9,
    fontWeight: '600',
    marginTop: 14,
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  footer: {
    alignItems: 'center',
    borderTopColor: colors.line,
    borderTopWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingBottom: 22,
    paddingTop: 16,
  },
  footerText: {
    color: colors.subtle,
    fontSize: 10,
  },
});
