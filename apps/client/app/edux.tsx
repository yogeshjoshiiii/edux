import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { resolveSchoolDomain } from '@/src/api/school-registration';
import { Brand } from '@/src/ui/Brand';
import { GlassCard } from '@/src/ui/GlassCard';
import { colors } from '@/src/ui/theme';

export default function VerifiedDomainPortalScreen() {
  const [error, setError] = useState('');
  const unsupportedPlatform =
    Platform.OS !== 'web' || typeof window === 'undefined';
  const visibleError =
    error ||
    (unsupportedPlatform
      ? 'The /edux path requires a school website configured with the documented HTTPS reverse proxy.'
      : '');

  useEffect(() => {
    let active = true;
    if (unsupportedPlatform) return;

    resolveSchoolDomain(window.location.hostname)
      .then(({ schoolSlug, schoolName }) => {
        if (active) {
          router.replace({
            pathname: '/[schoolSlug]/login',
            params: { schoolSlug, schoolName },
          });
        }
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : 'This domain is not verified for an EDUX school.',
          );
        }
      });

    return () => {
      active = false;
    };
  }, [unsupportedPlatform]);

  return (
    <ScrollView contentContainerStyle={styles.scrollContent}>
      <View style={styles.page}>
        <View style={styles.header}>
          <Brand compact />
        </View>
        <GlassCard style={styles.card}>
          <Text style={styles.eyebrow}>VERIFIED SCHOOL PORTAL</Text>
          <Text style={styles.title}>Connecting securely</Text>
          {!unsupportedPlatform && !error ? (
            <View style={styles.loading}>
              <ActivityIndicator color={colors.dark} />
              <Text style={styles.detail}>Resolving this verified school domain…</Text>
            </View>
          ) : null}
          {visibleError ? <Text accessibilityRole="alert" style={styles.error}>{visibleError}</Text> : null}
          {visibleError ? (
            <Pressable onPress={() => router.replace('/')} style={styles.button}>
              <Text style={styles.buttonText}>Open EDUX school selector</Text>
            </Pressable>
          ) : null}
        </GlassCard>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContent: { backgroundColor: colors.canvas, flexGrow: 1 },
  page: { alignSelf: 'center', maxWidth: 700, paddingHorizontal: 22, width: '100%' },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    minHeight: 78,
  },
  card: { padding: 28 },
  eyebrow: { color: colors.muted, fontSize: 10, fontWeight: '700', letterSpacing: 1.4 },
  title: { color: colors.ink, fontSize: 26, fontWeight: '700', marginTop: 9 },
  loading: { alignItems: 'center', flexDirection: 'row', gap: 12, marginTop: 22 },
  detail: { color: colors.muted, flex: 1, fontSize: 12, lineHeight: 18 },
  error: {
    backgroundColor: colors.dangerSoft,
    borderRadius: 12,
    color: colors.danger,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 18,
    padding: 12,
  },
  button: {
    alignItems: 'center',
    backgroundColor: colors.dark,
    borderRadius: 12,
    marginTop: 18,
    padding: 14,
  },
  buttonText: { color: colors.surface, fontSize: 12, fontWeight: '700' },
});
