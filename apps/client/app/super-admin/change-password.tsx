import { Redirect, router } from 'expo-router';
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

export default function SuperAdminChangePasswordScreen() {
  const { session, ready, changePassword } = useSuperAdminAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function submit() {
    setError('');
    if (newPassword !== confirmation) {
      setError('The new passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      await changePassword(currentPassword, newPassword);
      router.replace('/super-admin');
    } catch (changeError) {
      setError(
        changeError instanceof Error
          ? changeError.message
          : 'Unable to change the password.',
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
  if (!session) {
    return <Redirect href="/super-admin/login" />;
  }
  if (!session.mustChangePassword) {
    return <Redirect href="/super-admin" />;
  }

  return (
    <ScrollView contentContainerStyle={styles.scrollContent}>
      <View style={styles.page}>
        <View style={styles.header}>
          <Brand compact />
          <Text style={styles.account}>{session.user.email}</Text>
        </View>
        <View style={styles.center}>
          <GlassCard style={styles.card}>
            <Text style={styles.eyebrow}>REQUIRED SECURITY STEP</Text>
            <Text style={styles.title}>Choose a new password</Text>
            <Text style={styles.description}>
              This temporary password can only be used to change your
              credentials. Use at least 12 characters with uppercase and
              lowercase letters, a number, and a symbol.
            </Text>
            {error ? (
              <Text accessibilityRole="alert" style={styles.error}>
                {error}
              </Text>
            ) : null}
            <Text style={styles.label}>Temporary password</Text>
            <TextInput
              autoCapitalize="none"
              onChangeText={setCurrentPassword}
              secureTextEntry
              style={styles.input}
              value={currentPassword}
            />
            <Text style={styles.label}>New password</Text>
            <TextInput
              autoCapitalize="none"
              onChangeText={setNewPassword}
              secureTextEntry
              style={styles.input}
              value={newPassword}
            />
            <Text style={styles.label}>Confirm new password</Text>
            <TextInput
              autoCapitalize="none"
              onChangeText={setConfirmation}
              onSubmitEditing={() => void submit()}
              secureTextEntry
              style={styles.input}
              value={confirmation}
            />
            <Pressable
              accessibilityRole="button"
              disabled={
                submitting ||
                !currentPassword ||
                !newPassword ||
                !confirmation
              }
              onPress={() => void submit()}
              style={[
                styles.button,
                (submitting || !currentPassword || !newPassword || !confirmation) &&
                  styles.buttonDisabled,
              ]}
            >
              {submitting ? (
                <ActivityIndicator color={colors.surface} />
              ) : (
                <Text style={styles.buttonText}>Save new password</Text>
              )}
            </Pressable>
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
  scrollContent: { backgroundColor: colors.canvas, flexGrow: 1, minHeight: '100%' },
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
  account: { color: colors.muted, fontSize: 12 },
  center: { alignItems: 'center', flex: 1, justifyContent: 'center' },
  card: { maxWidth: 500, padding: 32, width: '100%' },
  eyebrow: {
    color: colors.muted,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.5,
  },
  title: {
    color: colors.ink,
    fontSize: 27,
    fontWeight: '700',
    letterSpacing: -0.7,
    marginTop: 10,
  },
  description: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 20,
    marginBottom: 18,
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
});
