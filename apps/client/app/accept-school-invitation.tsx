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
import { acceptSchoolOwnerInvitation } from '@/src/api/school-registration';
import { Brand } from '@/src/ui/Brand';
import { GlassCard } from '@/src/ui/GlassCard';
import { colors } from '@/src/ui/theme';

export default function AcceptSchoolInvitationScreen() {
  const params = useLocalSearchParams<{ token?: string }>();
  const token = Array.isArray(params.token) ? params.token[0] : params.token;
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function activate() {
    setError('');
    if (!token) {
      setError('The invitation link is missing its token.');
      return;
    }
    if (password !== confirmPassword) {
      setError('The passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const result = await acceptSchoolOwnerInvitation(token, password);
      if (typeof result.schoolSlug !== 'string') {
        throw new Error('The server did not return the school sign-in link.');
      }
      router.replace({
        pathname: '/[schoolSlug]/login',
        params: { schoolSlug: result.schoolSlug },
      });
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Unable to activate the owner account.',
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
        <View style={styles.header}>
          <Brand compact />
          <Pressable onPress={() => router.replace('/')}>
            <Text style={styles.link}>EDUX home</Text>
          </Pressable>
        </View>
        <GlassCard style={styles.card}>
          <Text style={styles.eyebrow}>SCHOOL OWNER SETUP</Text>
          <Text style={styles.title}>Create your password</Text>
          <Text style={styles.description}>
            Choose a strong password to activate the owner account for your approved school.
          </Text>
          <Text style={styles.label}>New password</Text>
          <TextInput
            autoCapitalize="none"
            autoComplete="new-password"
            onChangeText={setPassword}
            placeholder="At least 12 characters"
            secureTextEntry
            style={styles.input}
            value={password}
          />
          <Text style={styles.label}>Confirm password</Text>
          <TextInput
            autoCapitalize="none"
            autoComplete="new-password"
            onChangeText={setConfirmPassword}
            onSubmitEditing={() => void activate()}
            placeholder="Re-enter your password"
            secureTextEntry
            style={styles.input}
            value={confirmPassword}
          />
          {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
          <Pressable
            accessibilityRole="button"
            disabled={submitting || !password || !confirmPassword}
            onPress={() => void activate()}
            style={[
              styles.button,
              (submitting || !password || !confirmPassword) && styles.disabled,
            ]}
          >
            {submitting ? (
              <ActivityIndicator color={colors.surface} />
            ) : (
              <Text style={styles.buttonText}>Activate owner account</Text>
            )}
          </Pressable>
        </GlassCard>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    backgroundColor: colors.canvas,
    flexGrow: 1,
  },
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
  title: { color: colors.ink, fontSize: 26, fontWeight: '700', marginTop: 9 },
  description: { color: colors.muted, fontSize: 13, lineHeight: 20, marginTop: 9 },
  label: { color: colors.ink, fontSize: 12, fontWeight: '600', marginBottom: 7, marginTop: 18 },
  input: {
    backgroundColor: colors.surfaceMuted,
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    color: colors.ink,
    minHeight: 48,
    paddingHorizontal: 13,
  },
  error: { color: colors.danger, fontSize: 12, lineHeight: 18, marginTop: 14 },
  button: {
    alignItems: 'center',
    backgroundColor: colors.dark,
    borderRadius: 12,
    justifyContent: 'center',
    marginTop: 22,
    minHeight: 50,
  },
  buttonText: { color: colors.surface, fontSize: 13, fontWeight: '700' },
  disabled: { opacity: 0.55 },
  link: { color: colors.dark, fontSize: 12, fontWeight: '600' },
});
