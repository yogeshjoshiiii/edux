import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { apiRequest, decodeObject } from '@/src/api/client';
import {
  addSchoolDomain,
  loadSchoolIntegration,
  revokeSchoolDomain,
  updateSchoolIntegration,
  verifySchoolDomain,
  type SchoolIntegrationSettings,
} from '@/src/api/school-registration';
import { useAuth } from '@/src/auth/AuthContext';
import { Brand } from '@/src/ui/Brand';
import { GlassCard } from '@/src/ui/GlassCard';
import { colors } from '@/src/ui/theme';

export default function WebsiteIntegrationScreen() {
  const params = useLocalSearchParams<{ schoolSlug: string }>();
  const schoolSlug = Array.isArray(params.schoolSlug)
    ? params.schoolSlug[0]
    : params.schoolSlug;
  const { session, ready } = useAuth();
  const [settings, setSettings] = useState<SchoolIntegrationSettings | null>(null);
  const [domainInput, setDomainInput] = useState('');
  const [accentColor, setAccentColor] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const requestSettings = useCallback(() => {
    if (!session || session.school.slug !== schoolSlug) {
      return Promise.resolve(null);
    }
    return loadSchoolIntegration(schoolSlug, session.accessToken);
  }, [schoolSlug, session]);

  const refresh = useCallback(async () => {
    try {
      const result = await requestSettings();
      if (!result) return;
      setSettings(result);
      setAccentColor(result.accentColor ?? '');
      setLogoUrl(result.logoUrl ?? '');
      setError('');
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Unable to load website integration settings.',
      );
    } finally {
      setLoading(false);
    }
  }, [requestSettings]);

  useEffect(() => {
    let active = true;
    requestSettings()
      .then((result) => {
        if (!active || !result) return;
        setSettings(result);
        setAccentColor(result.accentColor ?? '');
        setLogoUrl(result.logoUrl ?? '');
        setError('');
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : 'Unable to load website integration settings.',
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [requestSettings]);

  async function saveSettings(widgetEnabled?: boolean) {
    if (!session) return;
    setError('');
    setNotice('');
    setSaving(true);
    try {
      await updateSchoolIntegration(schoolSlug, session.accessToken, {
        widgetEnabled,
        ...(accentColor ? { accentColor } : {}),
        ...(logoUrl ? { logoUrl } : {}),
      });
      setNotice('Website integration settings saved.');
      await refresh();
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Unable to save website integration settings.',
      );
    } finally {
      setSaving(false);
    }
  }

  async function copyText(value: string) {
    setError('');
    setNotice('');
    try {
      if (Platform.OS === 'web') {
        if (typeof navigator !== 'undefined' && navigator.clipboard) {
          await navigator.clipboard.writeText(value);
        } else if (typeof document !== 'undefined') {
          const field = document.createElement('textarea');
          field.value = value;
          field.style.position = 'fixed';
          field.style.opacity = '0';
          document.body.appendChild(field);
          field.select();
          const copied = document.execCommand('copy');
          field.remove();
          if (!copied) throw new Error('Clipboard access is unavailable in this browser.');
        } else {
          throw new Error('Clipboard access is unavailable in this browser.');
        }
        setNotice('Copied to clipboard.');
      } else {
        await Share.share({ message: value });
        setNotice('Integration details opened in the share sheet.');
      }
    } catch (copyError) {
      setError(
        copyError instanceof Error
          ? copyError.message
          : 'Unable to copy the integration details.',
      );
    }
  }

  async function testConnection() {
    if (!session || !settings) return;
    setError('');
    setNotice('');
    try {
      await apiRequest(
        `/integration/schools/${encodeURIComponent(settings.publicIdentifier)}`,
        session.accessToken,
        decodeObject,
      );
      setNotice('The public widget configuration endpoint is reachable.');
      await refresh();
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'The widget connection test failed.',
      );
    }
  }

  async function addDomain() {
    if (!session || !domainInput.trim()) return;
    setError('');
    setNotice('');
    setSaving(true);
    try {
      await addSchoolDomain(schoolSlug, session.accessToken, domainInput.trim());
      setDomainInput('');
      setNotice('Domain added. Publish the DNS TXT record shown below, then verify it.');
      await refresh();
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Unable to add this domain.',
      );
    } finally {
      setSaving(false);
    }
  }

  async function verifyDomain(domainId: string) {
    if (!session) return;
    setError('');
    setNotice('');
    setSaving(true);
    try {
      await verifySchoolDomain(schoolSlug, session.accessToken, domainId);
      setNotice('DNS ownership verified. The domain is awaiting Super Admin approval.');
      await refresh();
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Unable to verify this domain.',
      );
    } finally {
      setSaving(false);
    }
  }

  async function removeDomain(domainId: string) {
    if (!session) return;
    setError('');
    setNotice('');
    setSaving(true);
    try {
      await revokeSchoolDomain(schoolSlug, session.accessToken, domainId);
      setNotice('The domain was revoked.');
      await refresh();
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Unable to revoke this domain.',
      );
    } finally {
      setSaving(false);
    }
  }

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
  if (!['OWNER', 'ADMIN', 'SCHOOL_ADMIN'].includes(session.user.role)) {
    return <Redirect href={{ pathname: '/[schoolSlug]/dashboard', params: { schoolSlug } }} />;
  }

  return (
    <ScrollView contentContainerStyle={styles.scrollContent}>
      <View style={styles.page}>
        <View style={styles.header}>
          <Brand compact />
          <Pressable
            onPress={() =>
              router.replace({
                pathname: '/[schoolSlug]/dashboard',
                params: { schoolSlug },
              })
            }
          >
            <Text style={styles.link}>School dashboard</Text>
          </Pressable>
        </View>
        <View style={styles.heading}>
          <Text style={styles.eyebrow}>SCHOOL SETTINGS</Text>
          <Text style={styles.title}>Website integration</Text>
          <Text style={styles.subtitle}>
            Connect your existing website to {session.school.name}. Passwords
            are entered only on the EDUX sign-in page.
          </Text>
        </View>

        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        {notice ? <Text style={styles.notice}>{notice}</Text> : null}
        {loading || !settings ? (
          <ActivityIndicator color={colors.dark} style={styles.loader} />
        ) : (
          <>
            <GlassCard style={styles.card}>
              <Text style={styles.cardTitle}>Hosted school sign-in</Text>
              <Text selectable style={styles.code}>{settings.portalUrl}/login</Text>
              <ActionButton
                label={Platform.OS === 'web' ? 'Copy login link' : 'Share login link'}
                onPress={() => void copyText(`${settings.portalUrl}/login`)}
              />
              <Text style={styles.detail}>
                Public school identifier: {settings.publicIdentifier}
              </Text>
              <Text style={styles.detail}>
                Integration: {settings.integrationEnabled ? 'available' : 'not included in this package'} · widget{' '}
                {settings.widgetEnabled ? 'enabled' : 'disabled'}
              </Text>
              <Text style={styles.detail}>
                Last successful connection:{' '}
                {settings.lastConnectedAt
                  ? new Date(settings.lastConnectedAt).toLocaleString()
                  : 'not recorded yet'}
              </Text>
              <ActionButton label="Test widget connection" onPress={() => void testConnection()} />
            </GlassCard>

            <GlassCard style={styles.card}>
              <Text style={styles.cardTitle}>Embed sign-in on your website</Text>
              <Text style={styles.detail}>
                The widget displays school branding and hosted login links. It
                does not collect passwords or contain private credentials.
              </Text>
              <Text selectable style={styles.code}>{settings.widgetSnippet}</Text>
              <ActionButton
                label={Platform.OS === 'web' ? 'Copy widget code' : 'Share widget code'}
                onPress={() => void copyText(settings.widgetSnippet)}
              />
              <Text style={styles.label}>Accent color</Text>
              <TextInput
                autoCapitalize="none"
                onChangeText={setAccentColor}
                placeholder="#1f2937"
                style={styles.input}
                value={accentColor}
              />
              <Text style={styles.label}>School logo URL (HTTPS)</Text>
              <TextInput
                autoCapitalize="none"
                keyboardType="url"
                onChangeText={setLogoUrl}
                placeholder="https://school.edu/logo.png"
                style={styles.input}
                value={logoUrl}
              />
              <Pressable
                disabled={saving}
                onPress={() => void saveSettings(!settings.widgetEnabled)}
                style={[styles.secondaryButton, saving && styles.disabled]}
              >
                <Text style={styles.secondaryText}>
                  {settings.widgetEnabled ? 'Disable widget' : 'Enable widget'}
                </Text>
              </Pressable>
              <ActionButton
                label={saving ? 'Saving…' : 'Save branding'}
                disabled={saving}
                onPress={() => void saveSettings()}
              />
              <Text style={styles.instructions}>
                WordPress: add a Custom HTML block and paste the snippet.
                Other sites: paste it before the closing body tag. Only use
                HTTPS website pages.
              </Text>
            </GlassCard>

            <GlassCard style={styles.card}>
              <Text style={styles.cardTitle}>Custom domain verification</Text>
              <Text style={styles.detail}>
                {settings.customDomainEnabled
                  ? 'Add your domain, publish the displayed DNS TXT record, verify ownership, then wait for Super Admin approval.'
                  : settings.integrationEnabled
                    ? 'Verify your website domain to allow the embedded widget. Custom-domain sign-in routing requires the corresponding subscription entitlement.'
                    : 'Domain verification is not included in the current package.'}
              </Text>
              {settings.customDomainEnabled || settings.integrationEnabled ? (
                <>
                  <TextInput
                    autoCapitalize="none"
                    onChangeText={setDomainInput}
                    placeholder="school.edu"
                    style={styles.input}
                    value={domainInput}
                  />
                  <ActionButton
                    label={saving ? 'Working…' : 'Add domain'}
                    disabled={saving || !domainInput.trim()}
                    onPress={() => void addDomain()}
                  />
                </>
              ) : null}
              {settings.domains.map((domain) => (
                <View key={domain.id} style={styles.domain}>
                  <Text style={styles.domainName}>{domain.domain}</Text>
                  <Text style={styles.detail}>Status: {domain.status.replaceAll('_', ' ')}</Text>
                  {domain.status === 'PENDING_VERIFICATION' ? (
                    <>
                      <Text selectable style={styles.code}>
                        TXT {domain.dnsRecord.name}{'\n'}{domain.dnsRecord.value}
                      </Text>
                      <ActionButton
                        label="Check DNS verification"
                        disabled={saving}
                        onPress={() => void verifyDomain(domain.id)}
                      />
                    </>
                  ) : null}
                  {domain.status === 'PENDING_APPROVAL' ? (
                    <Text style={styles.detail}>DNS verified; awaiting platform approval.</Text>
                  ) : null}
                  {domain.status === 'ACTIVE' ? (
                    <ActionButton
                      label="Revoke domain"
                      disabled={saving}
                      onPress={() => void removeDomain(domain.id)}
                    />
                  ) : null}
                </View>
              ))}
            </GlassCard>
          </>
        )}
      </View>
    </ScrollView>
  );
}

function ActionButton({
  label,
  onPress,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={[styles.actionButton, disabled && styles.disabled]}
    >
      <Text style={styles.actionText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  centered: {
    alignItems: 'center',
    backgroundColor: colors.canvas,
    flex: 1,
    justifyContent: 'center',
  },
  scrollContent: { backgroundColor: colors.canvas, flexGrow: 1, paddingBottom: 40 },
  page: { alignSelf: 'center', maxWidth: 1000, paddingHorizontal: 22, width: '100%' },
  header: {
    alignItems: 'center',
    borderBottomColor: colors.line,
    borderBottomWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    minHeight: 76,
  },
  heading: { paddingBottom: 20, paddingTop: 32 },
  eyebrow: { color: colors.muted, fontSize: 10, fontWeight: '700', letterSpacing: 1.4 },
  title: { color: colors.ink, fontSize: 30, fontWeight: '700', marginTop: 8 },
  subtitle: { color: colors.muted, fontSize: 13, lineHeight: 20, marginTop: 8 },
  card: { marginBottom: 14, padding: 22 },
  cardTitle: { color: colors.ink, fontSize: 17, fontWeight: '700' },
  detail: { color: colors.muted, fontSize: 12, lineHeight: 19, marginTop: 9 },
  code: {
    backgroundColor: colors.surfaceMuted,
    borderColor: colors.line,
    borderRadius: 10,
    borderWidth: 1,
    color: colors.ink,
    fontFamily: Platform.OS === 'web' ? 'monospace' : undefined,
    fontSize: 11,
    lineHeight: 18,
    marginTop: 12,
    padding: 12,
  },
  loader: { marginTop: 30 },
  actionButton: {
    alignItems: 'center',
    backgroundColor: colors.dark,
    borderRadius: 11,
    justifyContent: 'center',
    marginTop: 12,
    minHeight: 44,
    paddingHorizontal: 12,
  },
  actionText: { color: colors.surface, fontSize: 12, fontWeight: '700' },
  label: { color: colors.ink, fontSize: 12, fontWeight: '600', marginBottom: 7, marginTop: 16 },
  input: {
    backgroundColor: colors.surfaceMuted,
    borderColor: colors.line,
    borderRadius: 11,
    borderWidth: 1,
    color: colors.ink,
    minHeight: 46,
    paddingHorizontal: 12,
  },
  secondaryButton: {
    alignItems: 'center',
    borderColor: colors.line,
    borderRadius: 11,
    borderWidth: 1,
    marginTop: 12,
    minHeight: 44,
    justifyContent: 'center',
  },
  secondaryText: { color: colors.dark, fontSize: 12, fontWeight: '600' },
  domain: { borderTopColor: colors.line, borderTopWidth: 1, marginTop: 16, paddingTop: 14 },
  domainName: { color: colors.ink, fontSize: 14, fontWeight: '700' },
  instructions: { color: colors.subtle, fontSize: 11, lineHeight: 17, marginTop: 14 },
  link: { color: colors.dark, fontSize: 12, fontWeight: '600', padding: 8 },
  notice: { color: colors.dark, fontSize: 12, marginBottom: 12 },
  error: {
    backgroundColor: colors.dangerSoft,
    borderRadius: 12,
    color: colors.danger,
    fontSize: 12,
    lineHeight: 18,
    marginBottom: 12,
    padding: 12,
  },
  disabled: { opacity: 0.55 },
});
