import { router, useLocalSearchParams } from 'expo-router';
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
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useAuth } from '@/src/auth/AuthContext';
import { Brand } from '@/src/ui/Brand';
import { GlassCard } from '@/src/ui/GlassCard';
import { colors } from '@/src/ui/theme';

export default function SchoolLoginScreen() {
  const params = useLocalSearchParams<{
    schoolSlug: string;
    schoolName?: string;
    entry?: string;
  }>();
  const schoolSlug = Array.isArray(params.schoolSlug)
    ? params.schoolSlug[0]
    : params.schoolSlug;
  const schoolName = Array.isArray(params.schoolName)
    ? params.schoolName[0]
    : params.schoolName;
  const entry = Array.isArray(params.entry) ? params.entry[0] : params.entry;
  const entryTitle =
    entry === 'student'
      ? 'Student login'
      : entry === 'teacher'
        ? 'Teacher login'
        : entry === 'admin'
          ? 'School admin login'
          : 'School account';
  const { signIn, storageError } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSignIn() {
    setError('');
    setSubmitting(true);

    try {
      const session = await signIn(schoolSlug, email.trim(), password);
      router.replace({
        pathname: '/[schoolSlug]/dashboard',
        params: { schoolSlug: session.school.slug },
      });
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

  return (
    <ScrollView
      contentContainerStyle={styles.scrollContent}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.page}>
        <View style={styles.topbar}>
          <Brand compact />
          <Pressable onPress={() => router.replace('/')}>
            <Text style={styles.backLink}>Change school</Text>
          </Pressable>
        </View>

        <Animated.View entering={FadeInDown.duration(480)} style={styles.content}>
          <GlassCard style={styles.card}>
            <View style={styles.schoolMark}>
              <Text style={styles.schoolMarkText}>
                {schoolSlug.slice(0, 1).toUpperCase()}
              </Text>
            </View>
            <Text style={styles.eyebrow}>{entryTitle.toUpperCase()}</Text>
            <Text style={styles.title}>Sign in to your school</Text>
            <Text style={styles.schoolName}>
              {schoolName || schoolSlug.replaceAll('-', ' ')}
            </Text>
            <Text style={styles.description}>
              Use the account details provided by your school administrator.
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
              placeholder="name@school.edu.np"
              placeholderTextColor={colors.subtle}
              returnKeyType="next"
              style={styles.input}
              value={email}
            />

            <Text style={styles.label}>Password</Text>
            <TextInput
              autoCapitalize="none"
              autoComplete="current-password"
              onChangeText={setPassword}
              onSubmitEditing={() => void handleSignIn()}
              placeholder="Enter your password"
              placeholderTextColor={colors.subtle}
              returnKeyType="go"
              secureTextEntry
              style={styles.input}
              value={password}
            />

            <Pressable
              accessibilityRole="button"
              disabled={submitting || !email || !password}
              onPress={() => void handleSignIn()}
              style={({ pressed }) => [
                styles.primaryButton,
                pressed && styles.buttonPressed,
                (submitting || !email || !password) && styles.buttonDisabled,
              ]}
            >
              {submitting ? (
                <ActivityIndicator color={colors.surface} />
              ) : (
                <Text style={styles.primaryButtonText}>Sign in securely</Text>
              )}
            </Pressable>

            <Text style={styles.footnote}>
              Your school assigns your role and permissions. If you cannot
              sign in, contact your school administrator.
            </Text>
          </GlassCard>
        </Animated.View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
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
  topbar: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    minHeight: 82,
  },
  backLink: {
    color: colors.muted,
    fontSize: 13,
    padding: 8,
  },
  content: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
    paddingBottom: 48,
    paddingTop: 32,
  },
  card: {
    maxWidth: 460,
    padding: 32,
    width: '100%',
  },
  schoolMark: {
    alignItems: 'center',
    backgroundColor: colors.surfaceMuted,
    borderColor: colors.line,
    borderRadius: 17,
    borderWidth: 1,
    height: 54,
    justifyContent: 'center',
    marginBottom: 22,
    width: 54,
  },
  schoolMarkText: {
    color: colors.dark,
    fontSize: 23,
    fontWeight: '700',
  },
  eyebrow: {
    color: colors.muted,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.5,
  },
  title: {
    color: colors.ink,
    fontSize: 26,
    fontWeight: '700',
    letterSpacing: -0.8,
    marginTop: 10,
  },
  schoolName: {
    color: colors.muted,
    fontSize: 13,
    marginTop: 4,
    textTransform: 'capitalize',
  },
  description: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 20,
    marginBottom: 24,
    marginTop: 15,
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
    marginBottom: 12,
    padding: 12,
  },
  primaryButton: {
    alignItems: 'center',
    backgroundColor: colors.dark,
    borderRadius: 13,
    justifyContent: 'center',
    marginTop: 22,
    minHeight: 50,
  },
  buttonPressed: {
    opacity: 0.86,
    transform: [{ scale: 0.99 }],
  },
  buttonDisabled: {
    opacity: 0.55,
  },
  primaryButtonText: {
    color: colors.surface,
    fontSize: 14,
    fontWeight: '600',
  },
  footnote: {
    color: colors.subtle,
    fontSize: 11,
    lineHeight: 17,
    marginTop: 20,
    textAlign: 'center',
  },
});
