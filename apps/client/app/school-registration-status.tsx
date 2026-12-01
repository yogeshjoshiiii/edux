import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  loadRegistrationStatus,
  resendSchoolVerification,
  type RegistrationStatus,
} from '@/src/api/school-registration';
import { Brand } from '@/src/ui/Brand';
import { GlassCard } from '@/src/ui/GlassCard';
import { colors } from '@/src/ui/theme';

export default function SchoolRegistrationStatusScreen() {
  const params = useLocalSearchParams<{
    registrationId?: string;
    administratorEmail?: string;
    emailDeliveryFailed?: string;
  }>();
  const registrationId = Array.isArray(params.registrationId)
    ? params.registrationId[0]
    : params.registrationId;
  const administratorEmail = Array.isArray(params.administratorEmail)
    ? params.administratorEmail[0]
    : params.administratorEmail;
  const emailDeliveryFailed = params.emailDeliveryFailed === 'true';
  const [status, setStatus] = useState<RegistrationStatus | null>(null);
  const [email, setEmail] = useState(administratorEmail ?? '');
  const [loading, setLoading] = useState(Boolean(registrationId));
  const [resending, setResending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const visibleError =
    error || (!registrationId ? 'The registration reference is missing.' : '');

  useEffect(() => {
    if (!registrationId) return;
    let active = true;
    loadRegistrationStatus(registrationId)
      .then((result) => {
        if (!active) return;
        setStatus(result);
        setError('');
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : 'Unable to load registration status.',
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [registrationId]);

  async function refresh() {
    if (!registrationId) return;
    setLoading(true);
    try {
      const result = await loadRegistrationStatus(registrationId);
      setStatus(result);
      setError('');
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Unable to load registration status.',
      );
    } finally {
      setLoading(false);
    }
  }

  async function resend() {
    if (!registrationId) return;
    setError('');
    setNotice('');
    setResending(true);
    try {
      await resendSchoolVerification(registrationId, email.trim());
      setNotice('A new verification email was sent.');
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Unable to resend the verification email.',
      );
    } finally {
      setResending(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.scrollContent}>
      <View style={styles.page}>
        <View style={styles.header}>
          <Brand compact />
          <Pressable onPress={() => router.replace('/')}>
            <Text style={styles.link}>EDUX home</Text>
          </Pressable>
        </View>
        <GlassCard style={styles.card}>
          <Text style={styles.eyebrow}>SCHOOL ONBOARDING</Text>
          <Text style={styles.title}>Registration status</Text>
          <Text style={styles.detail}>Reference: {registrationId || 'Unavailable'}</Text>
          {loading ? (
            <ActivityIndicator color={colors.dark} style={styles.loader} />
          ) : status ? (
            <>
              <View style={styles.statusPill}>
                <Text style={styles.statusText}>
                  {status.status.replaceAll('_', ' ')}
                </Text>
              </View>
              <Text style={styles.body}>
                Administrator email: {status.emailVerified ? 'verified' : 'not verified'}
              </Text>
              <Text style={styles.body}>
                Submitted {new Date(status.submittedAt).toLocaleString()}
              </Text>
              {status.status === 'PENDING' ? (
                <Text style={styles.body}>
                  EDUX will review the request after email verification. Your
                  school remains inactive until approval.
                </Text>
              ) : null}
              {emailDeliveryFailed ? (
                <Text style={styles.deliveryWarning}>
                  Your registration was saved, but an onboarding email could not
                  be confirmed as delivered. You can resend verification below.
                </Text>
              ) : null}
              {status.schoolSlug ? (
                <Pressable
                  onPress={() =>
                    router.push({
                      pathname: '/[schoolSlug]/login',
                      params: { schoolSlug: status.schoolSlug! },
                    })
                  }
                  style={styles.primaryButton}
                >
                  <Text style={styles.primaryText}>Open school sign-in</Text>
                </Pressable>
              ) : null}
              {!status.emailVerified && status.status === 'PENDING' ? (
                <>
                  <Text style={styles.label}>Administrator email</Text>
                  <TextInput
                    autoCapitalize="none"
                    autoComplete="email"
                    keyboardType="email-address"
                    onChangeText={setEmail}
                    placeholder="admin@school.edu"
                    style={styles.input}
                    value={email}
                  />
                  <Pressable
                    disabled={!email.trim() || resending}
                    onPress={() => void resend()}
                    style={[styles.secondaryButton, (!email.trim() || resending) && styles.disabled]}
                  >
                    {resending ? (
                      <ActivityIndicator color={colors.dark} />
                    ) : (
                      <Text style={styles.secondaryText}>Resend verification email</Text>
                    )}
                  </Pressable>
                </>
              ) : null}
            </>
          ) : null}
          {visibleError ? <Text accessibilityRole="alert" style={styles.error}>{visibleError}</Text> : null}
          {notice ? <Text style={styles.notice}>{notice}</Text> : null}
          <Pressable onPress={() => void refresh()} style={styles.refreshButton}>
            <Text style={styles.link}>Refresh status</Text>
          </Pressable>
        </GlassCard>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContent: { backgroundColor: colors.canvas, flexGrow: 1 },
  page: {
    alignSelf: 'center',
    maxWidth: 700,
    paddingHorizontal: 22,
    width: '100%',
  },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    minHeight: 78,
  },
  card: { padding: 28 },
  eyebrow: { color: colors.muted, fontSize: 10, fontWeight: '700', letterSpacing: 1.4 },
  title: { color: colors.ink, fontSize: 28, fontWeight: '700', marginTop: 9 },
  detail: { color: colors.subtle, fontSize: 11, marginTop: 12 },
  body: { color: colors.muted, fontSize: 13, lineHeight: 20, marginTop: 12 },
  deliveryWarning: {
    backgroundColor: colors.dangerSoft,
    borderRadius: 10,
    color: colors.danger,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 14,
    padding: 12,
  },
  statusPill: {
    alignSelf: 'flex-start',
    backgroundColor: colors.surfaceMuted,
    borderRadius: 20,
    marginTop: 18,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  statusText: { color: colors.dark, fontSize: 11, fontWeight: '700' },
  loader: { marginVertical: 22 },
  label: { color: colors.ink, fontSize: 12, fontWeight: '600', marginBottom: 7, marginTop: 20 },
  input: {
    backgroundColor: colors.surfaceMuted,
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    color: colors.ink,
    minHeight: 48,
    paddingHorizontal: 13,
  },
  primaryButton: {
    alignItems: 'center',
    backgroundColor: colors.dark,
    borderRadius: 12,
    marginTop: 20,
    padding: 14,
  },
  primaryText: { color: colors.surface, fontSize: 13, fontWeight: '700' },
  secondaryButton: {
    alignItems: 'center',
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    marginTop: 12,
    minHeight: 46,
    justifyContent: 'center',
  },
  secondaryText: { color: colors.dark, fontSize: 12, fontWeight: '600' },
  refreshButton: { alignSelf: 'center', marginTop: 18, padding: 8 },
  link: { color: colors.dark, fontSize: 12, fontWeight: '600' },
  disabled: { opacity: 0.55 },
  error: { color: colors.danger, fontSize: 12, marginTop: 14 },
  notice: { color: colors.dark, fontSize: 12, marginTop: 14 },
});
