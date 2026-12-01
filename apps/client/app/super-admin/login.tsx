import { router, Redirect } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSuperAdminAuth } from '@/src/auth/SuperAdminAuthContext';
import { Brand } from '@/src/ui/Brand';
import { GlassCard } from '@/src/ui/GlassCard';
import { colors } from '@/src/ui/theme';

export default function SuperAdminLoginScreen() {
  const { session, ready, storageError, signIn } = useSuperAdminAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function submit() {
    setError('');
    setSubmitting(true);
    try {
      const signedIn = await signIn(email.trim(), password);
      router.replace(
        signedIn.mustChangePassword
          ? '/super-admin/change-password'
          : '/super-admin',
      );
    } catch (signInError) {
      setError(
        signInError instanceof Error
          ? signInError.message
          : 'Unable to sign in. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (!ready) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={colors.dark} />
      </View>
    );
  }
  if (session) {
    return (
      <Redirect
        href={
          session.mustChangePassword
            ? '/super-admin/change-password'
            : '/super-admin'
        }
      />
    );
  }

  return (
    <ScrollView
      contentContainerStyle={styles.scrollContent}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.page}>
        <View style={styles.header}>
          <Brand compact />
          <Pressable onPress={() => router.replace('/')}>
            <Text style={styles.back}>School sign-in</Text>
          </Pressable>
        </View>
        <View style={styles.center}>
          <GlassCard style={styles.card}>
            <Text style={styles.eyebrow}>EDUX PLATFORM</Text>
            <Text style={styles.title}>Super Admin</Text>
            <Text style={styles.description}>
              Global platform controls. This account is separate from school
              memberships.
            </Text>
            {storageError ? (
              <Text accessibilityRole="alert" style={styles.error}>
                {storageError}
              </Text>
            ) : null}
            {error ? (
              <Text accessibilityRole="alert" style={styles.error}>
                {error}
              </Text>
            ) : null}
            <Text style={styles.label}>Email address</Text>
            <TextInput
              autoCapitalize="none"
              autoComplete="email"
              autoCorrect={false}
              keyboardType="email-address"
              onChangeText={setEmail}
              onSubmitEditing={() => void submit()}
              placeholder="admin@example.com"
              placeholderTextColor={colors.subtle}
              style={styles.input}
              value={email}
            />
            <Text style={styles.label}>Password</Text>
            <TextInput
              autoCapitalize="none"
              autoComplete="current-password"
              onChangeText={setPassword}
              onSubmitEditing={() => void submit()}
              placeholder="Enter your password"
              placeholderTextColor={colors.subtle}
              secureTextEntry
              style={styles.input}
              value={password}
            />
            <Pressable
              accessibilityRole="button"
              disabled={submitting || !email || !password}
              onPress={() => void submit()}
              style={[
                styles.button,
                (submitting || !email || !password) && styles.buttonDisabled,
              ]}
            >
              {submitting ? (
                <ActivityIndicator color={colors.surface} />
              ) : (
                <Text style={styles.buttonText}>Sign in to platform</Text>
              )}
            </Pressable>
            <Text style={styles.note}>
              Password changes are required on the initial sign-in.
            </Text>
          </GlassCard>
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
    flex: 1,
    maxWidth: 1080,
    paddingHorizontal: 28,
    width: '100%',
  },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    minHeight: 82,
  },
  back: { color: colors.muted, fontSize: 13, padding: 8 },
  center: { alignItems: 'center', flex: 1, justifyContent: 'center' },
  card: { maxWidth: 460, padding: 32, width: '100%' },
  eyebrow: {
    color: colors.muted,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.5,
  },
  title: {
    color: colors.ink,
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: -0.8,
    marginTop: 10,
  },
  description: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 20,
    marginBottom: 20,
    marginTop: 10,
  },
  label: {
    color: colors.ink,
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 7,
    marginTop: 14,
  },
  input: {
    backgroundColor: colors.surfaceMuted,
    borderColor: colors.line,
    borderRadius: 13,
    borderWidth: 1,
    color: colors.ink,
    fontSize: 14,
    minHeight: 50,
    paddingHorizontal: 14,
  },
  error: {
    backgroundColor: colors.dangerSoft,
    borderRadius: 12,
    color: colors.danger,
    fontSize: 12,
    lineHeight: 18,
    padding: 12,
  },
  button: {
    alignItems: 'center',
    backgroundColor: colors.dark,
    borderRadius: 13,
    justifyContent: 'center',
    marginTop: 22,
    minHeight: 50,
  },
  buttonDisabled: { opacity: 0.55 },
  buttonText: { color: colors.surface, fontSize: 14, fontWeight: '600' },
  note: {
    color: colors.subtle,
    fontSize: 11,
    lineHeight: 17,
    marginTop: 18,
    textAlign: 'center',
  },
});
