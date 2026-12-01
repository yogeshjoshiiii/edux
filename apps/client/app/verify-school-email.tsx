import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { verifySchoolRegistration } from '@/src/api/school-registration';
import { Brand } from '@/src/ui/Brand';
import { GlassCard } from '@/src/ui/GlassCard';
import { colors } from '@/src/ui/theme';

export default function VerifySchoolEmailScreen() {
  const params = useLocalSearchParams<{ token?: string }>();
  const token = Array.isArray(params.token) ? params.token[0] : params.token;
  const [loading, setLoading] = useState(Boolean(token));
  const [registrationId, setRegistrationId] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const visibleError =
    error || (!token ? 'The email verification link is missing its token.' : '');

  useEffect(() => {
    let active = true;
    if (!token) return;

    verifySchoolRegistration(token)
      .then((result) => {
        if (!active) return;
        const status =
          typeof result.status === 'string' ? result.status : 'PENDING';
        if (typeof result.registrationId === 'string') {
          setRegistrationId(result.registrationId);
        }
        setMessage(
          status === 'APPROVED'
            ? 'Your email is verified and the school was automatically approved. Check your email for owner account setup instructions.'
            : 'Your email is verified. The school registration is awaiting Super Admin review.',
        );
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : 'Unable to verify this email address.',
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [token]);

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
          <Text style={styles.eyebrow}>EMAIL VERIFICATION</Text>
          <Text style={styles.title}>Confirming your address</Text>
          {loading ? (
            <ActivityIndicator color={colors.dark} style={styles.loader} />
          ) : null}
          {message ? <Text style={styles.message}>{message}</Text> : null}
          {visibleError ? <Text accessibilityRole="alert" style={styles.error}>{visibleError}</Text> : null}
          <Pressable
            onPress={() =>
              registrationId
                ? router.replace({
                    pathname: '/school-registration-status',
                    params: { registrationId },
                  })
                : router.replace('/register-school')
            }
            style={styles.button}
          >
            <Text style={styles.buttonText}>Check registration status</Text>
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
  title: { color: colors.ink, fontSize: 25, fontWeight: '700', marginTop: 9 },
  loader: { marginVertical: 22 },
  message: { color: colors.muted, fontSize: 13, lineHeight: 21, marginTop: 18 },
  error: { color: colors.danger, fontSize: 12, lineHeight: 18, marginTop: 16 },
  button: {
    alignItems: 'center',
    backgroundColor: colors.dark,
    borderRadius: 12,
    marginTop: 22,
    padding: 14,
  },
  buttonText: { color: colors.surface, fontSize: 13, fontWeight: '700' },
  link: { color: colors.dark, fontSize: 12, fontWeight: '600' },
});
