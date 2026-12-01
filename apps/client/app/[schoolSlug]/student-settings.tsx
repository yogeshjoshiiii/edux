import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { apiRequest, decodeObject } from '@/src/api/client';
import { useAuth } from '@/src/auth/AuthContext';
import { Brand } from '@/src/ui/Brand';
import { GlassCard } from '@/src/ui/GlassCard';
import { colors } from '@/src/ui/theme';

const fields = [
  { key: 'dateOfBirth', label: 'Date of birth', note: 'Student birth date' },
  { key: 'gradeLevel', label: 'Grade level', note: 'Current school year' },
  { key: 'address', label: 'Home address', note: 'Student residence' },
  { key: 'guardianName', label: 'Guardian name', note: 'Parent or guardian' },
  { key: 'guardianEmail', label: 'Guardian email', note: 'Used for school contact' },
  { key: 'guardianPhone', label: 'Guardian phone', note: 'Used for school contact' },
] as const;

export default function StudentSettingsScreen() {
  const { schoolSlug } = useLocalSearchParams<{ schoolSlug: string }>();
  const { session, ready } = useAuth();
  const [requiredFields, setRequiredFields] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!session || session.school.slug !== schoolSlug) return;
    let active = true;
    apiRequest(
      `/schools/${encodeURIComponent(schoolSlug)}/students/field-policy`,
      session.accessToken,
      (value) => {
        if (
          !Array.isArray(value) ||
          !value.every(
            (item) =>
              typeof item === 'string' &&
              fields.some((field) => field.key === item),
          )
        ) {
          throw new Error('The student field policy response is invalid.');
        }
        return value;
      },
    )
      .then((result) => {
        if (active) {
          setRequiredFields(result);
          setError('');
        }
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : 'Unable to load student field settings.',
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

  const canManageFields =
    session.user.permissions.includes('*') ||
    session.user.permissions.includes('students:fields:manage');
  if (!canManageFields) {
    return <Redirect href="/[schoolSlug]/dashboard" />;
  }

  function toggleField(key: string) {
    setNotice('');
    setRequiredFields((current) =>
      current.includes(key)
        ? current.filter((field) => field !== key)
        : [...current, key],
    );
  }

  async function savePolicy() {
    if (!session) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await apiRequest(
        `/schools/${encodeURIComponent(schoolSlug)}/students/field-policy`,
        session.accessToken,
        decodeObject,
        {
          method: 'PUT',
          body: JSON.stringify({ requiredFields }),
        },
      );
      setNotice('Student form requirements saved.');
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Unable to save student field settings.',
      );
    } finally {
      setSaving(false);
    }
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
                pathname: '/[schoolSlug]/dashboard',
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
          <Text style={styles.title}>Student profile fields</Text>
          <Text style={styles.subtitle}>
            Choose which optional student details the school must collect.
          </Text>
        </View>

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

        <GlassCard style={styles.card}>
          <Text style={styles.cardTitle}>Student information</Text>
          <Text style={styles.cardCopy}>
            Student ID, first name and last name are always required. Keep other
            fields optional unless your school needs them. These settings are
            enforced by the API, not only by this form.
          </Text>
          {loading ? (
            <ActivityIndicator color={colors.dark} style={styles.loader} />
          ) : (
            fields.map((field) => (
              <View key={field.key} style={styles.fieldRow}>
                <View style={styles.fieldCopy}>
                  <Text style={styles.fieldTitle}>{field.label}</Text>
                  <Text style={styles.fieldNote}>{field.note}</Text>
                </View>
                <View style={styles.switchGroup}>
                  <Text style={styles.switchLabel}>
                    {requiredFields.includes(field.key) ? 'Required' : 'Optional'}
                  </Text>
                  <Switch
                    accessibilityLabel={`${field.label} required`}
                    disabled={saving}
                    onValueChange={() => toggleField(field.key)}
                    value={requiredFields.includes(field.key)}
                    trackColor={{
                      false: colors.line,
                      true: colors.darkMuted,
                    }}
                    thumbColor={colors.surface}
                  />
                </View>
              </View>
            ))
          )}
          <Pressable
            accessibilityRole="button"
            disabled={saving || loading}
            onPress={() => void savePolicy()}
            style={[
              styles.saveButton,
              (saving || loading) && styles.buttonDisabled,
            ]}
          >
            <Text style={styles.saveButtonText}>
              {saving ? 'Saving…' : 'Save requirements'}
            </Text>
          </Pressable>
        </GlassCard>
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
    paddingBottom: 40,
  },
  page: {
    alignSelf: 'center',
    maxWidth: 900,
    paddingHorizontal: 24,
    width: '100%',
  },
  header: {
    alignItems: 'center',
    borderBottomColor: colors.line,
    borderBottomWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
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
    fontWeight: '600',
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
    fontWeight: '700',
    letterSpacing: -1,
    marginTop: 5,
  },
  subtitle: {
    color: colors.muted,
    fontSize: 13,
    marginTop: 6,
  },
  card: {
    padding: 22,
  },
  cardTitle: {
    color: colors.ink,
    fontSize: 16,
    fontWeight: '700',
  },
  cardCopy: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 8,
  },
  fieldRow: {
    alignItems: 'center',
    borderBottomColor: colors.line,
    borderBottomWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    minHeight: 70,
    paddingVertical: 10,
  },
  fieldCopy: {
    flex: 1,
    paddingRight: 12,
  },
  fieldTitle: {
    color: colors.ink,
    fontSize: 13,
    fontWeight: '600',
  },
  fieldNote: {
    color: colors.muted,
    fontSize: 11,
    marginTop: 4,
  },
  switchGroup: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  switchLabel: {
    color: colors.muted,
    fontSize: 10,
    minWidth: 52,
    textAlign: 'right',
  },
  saveButton: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: colors.dark,
    borderRadius: 12,
    marginTop: 18,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  saveButtonText: {
    color: colors.surface,
    fontSize: 12,
    fontWeight: '700',
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  loader: {
    marginVertical: 24,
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
});
