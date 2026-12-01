import { Redirect, router } from 'expo-router';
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
import { apiRequest, decodeObject } from '@/src/api/client';
import {
  loadSuperAdminDashboard,
  loadSuperAdminRows,
  nestedRow,
  rowCount,
  rowString,
  type SuperAdminDashboard,
  type SuperAdminDataSection,
  type SuperAdminRow,
} from '@/src/api/super-admin';
import { useSuperAdminAuth } from '@/src/auth/SuperAdminAuthContext';
import { Brand } from '@/src/ui/Brand';
import { GlassCard } from '@/src/ui/GlassCard';
import { colors } from '@/src/ui/theme';

type Section = 'overview' | SuperAdminDataSection;

type PlanEdit = {
  name: string;
  pricePaisa: string;
  currency: string;
  billingMonths: string;
  maxStudents: string;
  maxTeachers: string;
  maxStaff: string;
  storageLimitMb: string;
  features: string;
};

type EmailConfigurationStatus = {
  configured: boolean;
  sender: string | null;
  linksConfigured: boolean;
};

const emptyPlanDraft: PlanEdit & { code: string } = {
  code: '',
  name: '',
  pricePaisa: '0',
  currency: 'NPR',
  billingMonths: '1',
  maxStudents: '500',
  maxTeachers: '50',
  maxStaff: '20',
  storageLimitMb: '10240',
  features: 'students, classrooms, attendance, data',
};

const sections: { id: Section; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'registrations', label: 'School requests' },
  { id: 'schools', label: 'Schools' },
  { id: 'domains', label: 'School domains' },
  { id: 'users', label: 'Users' },
  { id: 'plans', label: 'Packages' },
  { id: 'subscriptions', label: 'Subscriptions' },
  { id: 'payments', label: 'Payments' },
  { id: 'settings', label: 'Platform settings' },
  { id: 'audit', label: 'Audit logs' },
  { id: 'health', label: 'System health' },
];

const sectionGuidance: Record<Section, string> = {
  overview: 'A quick snapshot of school adoption, users, subscriptions, and payments.',
  registrations: 'Review school applications. Approve only after the administrator email is verified.',
  schools: 'Find schools and suspend or restore access without deleting their data.',
  domains: 'Approve domains only after the school has completed DNS ownership verification.',
  users: 'Review platform accounts and school memberships. Super Admin access is shown explicitly.',
  plans: 'Create packages, control which ones appear on registration, and configure their limits.',
  subscriptions: 'Review school subscription status and adjust access when required.',
  payments: 'Review recorded payments. Payment records are read-only in this dashboard.',
  settings: 'Configure platform behavior. Auto-approval applies only after the administrator verifies email.',
  audit: 'Review recent platform actions and the account that performed each action.',
  health: 'Check API and database connectivity from the running backend.',
};

export default function SuperAdminDashboardScreen() {
  const { session, ready, signOut } = useSuperAdminAuth();
  const [section, setSection] = useState<Section>('overview');
  const [dashboard, setDashboard] = useState<SuperAdminDashboard | null>(null);
  const [rows, setRows] = useState<SuperAdminRow[]>([]);
  const [health, setHealth] = useState<SuperAdminRow | null>(null);
  const [emailConfiguration, setEmailConfiguration] =
    useState<EmailConfigurationStatus | null>(null);
  const [emailRecipient, setEmailRecipient] = useState('');
  const [emailActionLoading, setEmailActionLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [queryInput, setQueryInput] = useState('');
  const [query, setQuery] = useState('');
  const [settingKey, setSettingKey] = useState('');
  const [settingValue, setSettingValue] = useState('');
  const [rejectionReasons, setRejectionReasons] = useState<Record<string, string>>({});
  const [planEdits, setPlanEdits] = useState<
    Record<string, PlanEdit>
  >({});
  const [planDraft, setPlanDraft] = useState(emptyPlanDraft);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (!session || session.mustChangePassword) {
      return;
    }

    let active = true;

    const request =
      section === 'overview'
        ? loadSuperAdminDashboard(session.accessToken).then((result) => {
            if (active) setDashboard(result);
          })
        : section === 'health'
          ? apiRequest(
              '/super-admin/health',
              session.accessToken,
              decodeObject,
            ).then((result) => {
              if (active) setHealth(result);
            })
          : section === 'settings'
            ? Promise.all([
                loadSuperAdminRows(section, session.accessToken, query),
                apiRequest(
                  '/super-admin/email/status',
                  session.accessToken,
                  decodeObject,
                ),
              ]).then(([settings, emailStatus]) => {
                if (active) {
                  setRows(settings);
                  setEmailConfiguration({
                    configured: emailStatus.configured === true,
                    sender:
                      typeof emailStatus.sender === 'string'
                        ? emailStatus.sender
                        : null,
                    linksConfigured: emailStatus.linksConfigured === true,
                  });
                }
              })
          : loadSuperAdminRows(
              section,
              session.accessToken,
              query,
            ).then((result) => {
              if (active) setRows(result);
            });

    request
      .catch((requestError: unknown) => {
        if (active) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : 'Unable to load platform data.',
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [section, query, refreshKey, session]);

  async function update(
    path: string,
    status: string,
    successText: string,
  ): Promise<void> {
    if (!session) return;
    setError('');
    setNotice('');
    setLoading(true);
    try {
      const result = await apiRequest(path, session.accessToken, decodeObject, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setNotice(
        rowString(result, 'emailNotificationStatus') === 'FAILED'
          ? `${successText} The subscription email notification failed; check SMTP settings and retry.`
          : successText,
      );
      setRefreshKey((current) => current + 1);
    } catch (requestError) {
      setLoading(false);
      setError(
        requestError instanceof Error ? requestError.message : successText,
      );
    }
  }

  async function saveSetting(): Promise<void> {
    if (!session) return;
    setError('');
    setNotice('');
    setLoading(true);
    try {
      await apiRequest('/super-admin/settings', session.accessToken, decodeObject, {
        method: 'PUT',
        body: JSON.stringify({ key: settingKey.trim(), value: settingValue }),
      });
      setSettingKey('');
      setSettingValue('');
      setNotice('Platform setting saved.');
      setRefreshKey((current) => current + 1);
    } catch (requestError) {
      setLoading(false);
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Unable to save the platform setting.',
      );
    }
  }

  async function verifyEmailConnection(): Promise<void> {
    if (!session) return;
    setError('');
    setNotice('');
    setEmailActionLoading(true);
    try {
      await apiRequest(
        '/super-admin/email/verify',
        session.accessToken,
        decodeObject,
        { method: 'POST' },
      );
      setNotice('SMTP connection verified successfully.');
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'SMTP connection verification failed.',
      );
    } finally {
      setEmailActionLoading(false);
    }
  }

  async function sendTestEmail(): Promise<void> {
    if (!session || !emailRecipient.trim()) return;
    setError('');
    setNotice('');
    setEmailActionLoading(true);
    try {
      await apiRequest(
        '/super-admin/email/test',
        session.accessToken,
        decodeObject,
        {
          method: 'POST',
          body: JSON.stringify({ recipient: emailRecipient.trim() }),
        },
      );
      setNotice(`Test email sent to ${emailRecipient.trim()}.`);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Test email delivery failed.',
      );
    } finally {
      setEmailActionLoading(false);
    }
  }

  async function setAutoApproval(enabled: boolean): Promise<void> {
    if (!session) return;
    setError('');
    setNotice('');
    setLoading(true);
    try {
      await apiRequest('/super-admin/settings', session.accessToken, decodeObject, {
        method: 'PUT',
        body: JSON.stringify({
          key: 'schools.autoApproval.enabled',
          value: String(enabled),
        }),
      });
      setNotice(
        enabled
          ? 'Automatic approval enabled. Verified registrations will be provisioned without manual review.'
          : 'Automatic approval disabled. New verified registrations will wait for review.',
      );
      setRefreshKey((current) => current + 1);
    } catch (requestError) {
      setLoading(false);
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Unable to update the registration approval setting.',
      );
    }
  }

  async function registrationAction(
    registrationId: string,
    action: 'approve' | 'reject',
  ): Promise<void> {
    if (!session) return;
    const reason = rejectionReasons[registrationId]?.trim() ?? '';
    setError('');
    setNotice('');
    setLoading(true);
    try {
      await apiRequest(
        `/super-admin/school-registrations/${encodeURIComponent(registrationId)}/${action}`,
        session.accessToken,
        decodeObject,
        {
          method: 'POST',
          body: JSON.stringify(action === 'reject' ? { reason } : {}),
        },
      );
      setRejectionReasons((current) => {
        const next = { ...current };
        delete next[registrationId];
        return next;
      });
      setNotice(
        action === 'approve'
          ? 'School approved and provisioned. The owner invitation was sent if a new account was created.'
          : 'School registration rejected.',
      );
      setRefreshKey((current) => current + 1);
    } catch (requestError) {
      setLoading(false);
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Unable to process the school registration.',
      );
    }
  }

  async function domainAction(
    domainId: string,
    action: 'approve' | 'revoke',
  ): Promise<void> {
    if (!session) return;
    setError('');
    setNotice('');
    setLoading(true);
    try {
      await apiRequest(
        `/super-admin/school-domains/${encodeURIComponent(domainId)}/${action}`,
        session.accessToken,
        decodeObject,
        { method: 'PATCH' },
      );
      setNotice(
        action === 'approve'
          ? 'Verified domain approved.'
          : 'School domain revoked.',
      );
      setRefreshKey((current) => current + 1);
    } catch (requestError) {
      setLoading(false);
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Unable to update the school domain.',
      );
    }
  }

  async function savePlan(planId: string): Promise<void> {
    if (!session) return;
    const edit = planEdits[planId];
    if (!edit) return;
    const values = {
      pricePaisa: Number(edit.pricePaisa),
      billingMonths: Number(edit.billingMonths),
      maxStudents: Number(edit.maxStudents),
      maxTeachers: Number(edit.maxTeachers),
      maxStaff: Number(edit.maxStaff),
      storageLimitMb: Number(edit.storageLimitMb),
    };
    if (
      !edit.name.trim() ||
      !/^[A-Z]{3}$/.test(edit.currency.trim().toUpperCase()) ||
      !Number.isInteger(values.pricePaisa) ||
      values.pricePaisa < 0 ||
      !Number.isInteger(values.billingMonths) ||
      values.billingMonths < 1 ||
      values.billingMonths > 36 ||
      [values.maxStudents, values.maxTeachers, values.maxStaff, values.storageLimitMb]
        .some((value) => !Number.isInteger(value) || value < 1)
    ) {
      setError('Check the package name, currency, billing period, price, and limits.');
      return;
    }

    setError('');
    setNotice('');
    setLoading(true);
    try {
      await apiRequest(
        `/super-admin/subscription-plans/${encodeURIComponent(planId)}`,
        session.accessToken,
        decodeObject,
        {
          method: 'PATCH',
          body: JSON.stringify({
            name: edit.name.trim(),
            currency: edit.currency.trim().toUpperCase(),
            ...values,
            features: edit.features
              .split(',')
              .map((feature) => feature.trim())
              .filter(Boolean),
          }),
        },
      );
      setNotice('Package settings saved.');
      setRefreshKey((current) => current + 1);
    } catch (requestError) {
      setLoading(false);
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Unable to update the subscription package.',
      );
    }
  }

  async function createPlan(): Promise<void> {
    if (!session) return;
    const values = {
      pricePaisa: Number(planDraft.pricePaisa),
      billingMonths: Number(planDraft.billingMonths),
      maxStudents: Number(planDraft.maxStudents),
      maxTeachers: Number(planDraft.maxTeachers),
      maxStaff: Number(planDraft.maxStaff),
      storageLimitMb: Number(planDraft.storageLimitMb),
    };
    if (
      !/^[A-Z0-9_-]{2,32}$/.test(planDraft.code.trim().toUpperCase()) ||
      planDraft.name.trim().length < 2 ||
      !/^[A-Z]{3}$/.test(planDraft.currency.trim().toUpperCase()) ||
      !Number.isInteger(values.pricePaisa) ||
      values.pricePaisa < 0 ||
      !Number.isInteger(values.billingMonths) ||
      values.billingMonths < 1 ||
      values.billingMonths > 36 ||
      [values.maxStudents, values.maxTeachers, values.maxStaff, values.storageLimitMb]
        .some((value) => !Number.isInteger(value) || value < 1)
    ) {
      setError(
        'Enter a unique code, name, valid currency, price, billing period, and positive limits.',
      );
      return;
    }

    setError('');
    setNotice('');
    setLoading(true);
    try {
      await apiRequest(
        '/super-admin/subscription-plans',
        session.accessToken,
        decodeObject,
        {
          method: 'POST',
          body: JSON.stringify({
            ...values,
            code: planDraft.code.trim().toUpperCase(),
            name: planDraft.name.trim(),
            currency: planDraft.currency.trim().toUpperCase(),
            features: planDraft.features
              .split(',')
              .map((feature) => feature.trim())
              .filter(Boolean),
          }),
        },
      );
      setPlanDraft(emptyPlanDraft);
      setNotice(
        'Package created as inactive. Review it, then activate it for school registration.',
      );
      setRefreshKey((current) => current + 1);
    } catch (requestError) {
      setLoading(false);
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Unable to create the subscription package.',
      );
    }
  }

  async function togglePlanFeature(
    planId: string,
    field: 'customDomainEnabled' | 'integrationEnabled',
    enabled: boolean,
  ): Promise<void> {
    if (!session) return;
    setError('');
    setLoading(true);
    try {
      await apiRequest(
        `/super-admin/subscription-plans/${encodeURIComponent(planId)}`,
        session.accessToken,
        decodeObject,
        {
          method: 'PATCH',
          body: JSON.stringify({ [field]: !enabled }),
        },
      );
      setNotice('Package settings saved.');
      setRefreshKey((current) => current + 1);
    } catch (requestError) {
      setLoading(false);
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Unable to update the package feature.',
      );
    }
  }

  function applySearch(): void {
    const nextQuery = queryInput.trim();
    setError('');
    setLoading(true);
    if (nextQuery === query) {
      setRefreshKey((current) => current + 1);
    } else {
      setQuery(nextQuery);
    }
  }

  async function handleSignOut(): Promise<void> {
    try {
      await signOut();
      router.replace('/');
    } catch (signOutError) {
      setError(
        signOutError instanceof Error
          ? `Signed out locally, but server revocation failed: ${signOutError.message}`
          : 'Signed out locally, but server revocation failed.',
      );
      router.replace('/');
    }
  }

  if (!ready) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={colors.dark} />
      </View>
    );
  }
  if (!session) return <Redirect href="/super-admin/login" />;
  if (session.mustChangePassword) {
    return <Redirect href="/super-admin/change-password" />;
  }

  return (
    <ScrollView contentContainerStyle={styles.scrollContent}>
      <View style={styles.page}>
        <View style={styles.header}>
          <Brand compact />
          <View style={styles.headerRight}>
            <Text style={styles.accountName}>{session.user.displayName}</Text>
            <Pressable onPress={() => void handleSignOut()} style={styles.signOut}>
              <Text style={styles.signOutText}>Sign out</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.welcome}>
          <Text style={styles.eyebrow}>GLOBAL ADMINISTRATION</Text>
          <Text style={styles.title}>Platform dashboard</Text>
          <Text style={styles.subtitle}>
            Manage schools and platform operations across EDUX.
          </Text>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabs}
        >
          {sections.map((item) => (
            <Pressable
              key={item.id}
              onPress={() => {
                setError('');
                setLoading(true);
                setSection(item.id);
              }}
              style={[styles.tab, section === item.id && styles.tabActive]}
            >
              <Text
                style={[
                  styles.tabText,
                  section === item.id && styles.tabTextActive,
                ]}
              >
                {item.label}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        <View style={styles.sectionIntro}>
          <Text style={styles.sectionSummary}>{sectionGuidance[section]}</Text>
          <Pressable
            accessibilityRole="button"
            disabled={loading}
            onPress={() => {
              setError('');
              setNotice('');
              setLoading(true);
              setRefreshKey((current) => current + 1);
            }}
            style={styles.refreshButton}
          >
            <Text style={styles.refreshText}>{loading ? 'Loading…' : 'Refresh'}</Text>
          </Pressable>
        </View>

        {error ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        ) : null}
        {notice ? <Text style={styles.notice}>{notice}</Text> : null}
        {loading ? (
          <View style={styles.loading}>
            <ActivityIndicator color={colors.dark} />
          </View>
        ) : (
          <>
            {section === 'overview' ? renderOverview(dashboard) : null}
            {section === 'registrations' ? rows.map(renderRegistration) : null}
            {section === 'schools' ? (
              <>
                {renderSearch()}
                {rows.map(renderSchool)}
              </>
            ) : null}
            {section === 'domains' ? rows.map(renderDomain) : null}
            {section === 'plans' ? (
              <>
                {renderCreatePlan()}
                {rows.map(renderPlan)}
              </>
            ) : null}
            {section === 'users' ? (
              <>
                {renderSearch()}
                {rows.map(renderUser)}
              </>
            ) : null}
            {section === 'subscriptions' ? rows.map(renderSubscription) : null}
            {section === 'payments' ? rows.map(renderPayment) : null}
            {section === 'settings' ? (
              <>
                {renderEmailSettings()}
                {renderAutoApprovalSetting()}
                <GlassCard style={styles.formCard}>
                  <Text style={styles.cardTitle}>Add or update a setting</Text>
                  <Text style={styles.hint}>
                    Use a supported non-secret key. Sensitive keys are rejected by the API.
                  </Text>
                  <TextInput
                    autoCapitalize="none"
                    onChangeText={setSettingKey}
                    placeholder="setting.key"
                    style={styles.input}
                    value={settingKey}
                  />
                  <TextInput
                    onChangeText={setSettingValue}
                    placeholder="Setting value"
                    style={styles.input}
                    value={settingValue}
                  />
                  <ActionButton
                    label="Save setting"
                    onPress={() => void saveSetting()}
                    disabled={!settingKey.trim() || !settingValue}
                  />
                </GlassCard>
                {rows.map(renderSetting)}
              </>
            ) : null}
            {section === 'audit' ? rows.map(renderAudit) : null}
            {section === 'health' ? renderHealth(health) : null}
            {section !== 'overview' &&
            section !== 'health' &&
            section !== 'settings' &&
            rows.length === 0 ? (
              <Text style={styles.empty}>No records found.</Text>
            ) : null}
          </>
        )}
        <Text style={styles.footer}>EDUX platform administration</Text>
      </View>
    </ScrollView>
  );

  function renderSearch() {
    return (
      <View style={styles.searchRow}>
        <TextInput
          onChangeText={setQueryInput}
          onSubmitEditing={applySearch}
          placeholder="Search by name, email or slug"
          style={[styles.input, styles.searchInput]}
          value={queryInput}
        />
        <ActionButton
          label="Search"
          onPress={applySearch}
        />
      </View>
    );
  }

  function renderOverview(data: SuperAdminDashboard | null) {
    if (!data) return <Text style={styles.empty}>No dashboard data.</Text>;
    const metrics = [
      { label: 'Schools', value: `${data.schools.active} active / ${data.schools.total} total` },
      { label: 'Users', value: `${data.users.active} active / ${data.users.total} total` },
      { label: 'Successful payments', value: `${data.payments.succeededCount}` },
      {
        label: 'Payment volume',
        value: formatMoney(data.payments.succeededAmountPaisa),
      },
      { label: 'Pending payments', value: `${data.payments.pendingCount}` },
    ];
    return (
      <>
        <View style={styles.metrics}>
          {metrics.map((metric) => (
            <GlassCard key={metric.label} style={styles.metric}>
              <Text style={styles.metricLabel}>{metric.label}</Text>
              <Text style={styles.metricValue}>{metric.value}</Text>
            </GlassCard>
          ))}
        </View>
        <GlassCard style={styles.card}>
          <Text style={styles.cardTitle}>Subscriptions by status</Text>
          {data.subscriptions.length ? (
            data.subscriptions.map((item) => (
              <Text key={item.status} style={styles.detail}>
                {item.status.replaceAll('_', ' ')} · {item.count}
              </Text>
            ))
          ) : (
            <Text style={styles.detail}>No subscriptions recorded.</Text>
          )}
        </GlassCard>
        <GlassCard style={styles.card}>
          <Text style={styles.cardTitle}>Common tasks</Text>
          <Text style={styles.detail}>
            Start with pending school requests, then make sure at least one package is active so new schools can register.
          </Text>
          <View style={styles.quickActions}>
            <ActionButton
              label="Review school requests"
              onPress={() => setSection('registrations')}
            />
            <ActionButton
              label="Manage packages"
              onPress={() => setSection('plans')}
            />
            <ActionButton
              label="Open platform settings"
              onPress={() => setSection('settings')}
            />
          </View>
        </GlassCard>
      </>
    );
  }

  function renderCreatePlan() {
    const fields: { key: keyof typeof planDraft; label: string; keyboard?: 'default' | 'number-pad' }[] = [
      { key: 'code', label: 'Unique code (e.g. BASIC)' },
      { key: 'name', label: 'Package name' },
      { key: 'pricePaisa', label: 'Price in paisa' , keyboard: 'number-pad' },
      { key: 'currency', label: 'Currency code', keyboard: 'default' },
      { key: 'billingMonths', label: 'Billing period (months)', keyboard: 'number-pad' },
    ];
    return (
      <GlassCard style={styles.formCard}>
        <Text style={styles.cardTitle}>Create a subscription package</Text>
        <Text style={styles.hint}>
          New packages start inactive. Add the package, review its limits, then activate it for registration.
        </Text>
        {fields.map((field) => (
          <View key={field.key}>
            <Text style={styles.fieldLabel}>{field.label}</Text>
            <TextInput
              autoCapitalize={field.key === 'currency' || field.key === 'code' ? 'characters' : 'sentences'}
              keyboardType={field.keyboard ?? 'default'}
              onChangeText={(value) =>
                setPlanDraft((current) => ({ ...current, [field.key]: value }))
              }
              placeholder={field.label}
              style={styles.input}
              value={planDraft[field.key]}
            />
          </View>
        ))}
        <ActionButton
          label="Create inactive package"
          disabled={!planDraft.code.trim() || !planDraft.name.trim()}
          onPress={() => void createPlan()}
        />
      </GlassCard>
    );
  }

  function renderAutoApprovalSetting() {
    const setting = rows.find(
      (row) => rowString(row, 'key') === 'schools.autoApproval.enabled',
    );
    const enabled = rowString(setting ?? {}, 'value').toLowerCase() === 'true';
    return (
      <GlassCard style={styles.formCard}>
        <Text style={styles.cardTitle}>School registration approval</Text>
        <Text style={styles.hint}>
          Email verification is always required. When automatic approval is off, a Super Admin reviews each verified school request.
        </Text>
        <View style={styles.settingStatus}>
          <Text style={styles.settingStatusLabel}>Automatic approval</Text>
          <Text style={styles.settingStatusValue}>{enabled ? 'On' : 'Off'}</Text>
        </View>
        <ActionButton
          label={enabled ? 'Turn off automatic approval' : 'Turn on automatic approval'}
          onPress={() => void setAutoApproval(!enabled)}
        />
      </GlassCard>
    );
  }

  function renderEmailSettings() {
    return (
      <GlassCard style={styles.formCard}>
        <Text style={styles.cardTitle}>Email delivery</Text>
        <Text style={styles.hint}>
          SMTP credentials stay on the API server and are never shown here. Set
          them in the API environment, then use these checks to verify delivery.
        </Text>
        <View style={styles.settingStatus}>
          <Text style={styles.settingStatusLabel}>SMTP configuration</Text>
          <Text style={styles.settingStatusValue}>
            {emailConfiguration?.configured ? 'Configured' : 'Not configured'}
          </Text>
        </View>
        {emailConfiguration?.sender ? (
          <Text style={styles.detail}>Sender: {emailConfiguration.sender}</Text>
        ) : null}
        <Text style={styles.detail}>
          Email links: {emailConfiguration?.linksConfigured ? 'Configured' : 'Missing'}
        </Text>
        <ActionButton
          label={emailActionLoading ? 'Checking…' : 'Verify SMTP connection'}
          onPress={() => void verifyEmailConnection()}
          disabled={emailActionLoading || !emailConfiguration?.configured}
        />
        <TextInput
          autoCapitalize="none"
          keyboardType="email-address"
          onChangeText={setEmailRecipient}
          placeholder="Test recipient email"
          style={styles.input}
          value={emailRecipient}
        />
        <ActionButton
          label={emailActionLoading ? 'Sending…' : 'Send test email'}
          onPress={() => void sendTestEmail()}
          disabled={
            emailActionLoading ||
            !emailConfiguration?.configured ||
            !emailRecipient.trim()
          }
        />
      </GlassCard>
    );
  }

  function renderSchool(row: SuperAdminRow) {
    const count = nestedRow(row, '_count');
    const subscription = nestedRow(row, 'subscription');
    const status = rowString(row, 'status');
    const schoolId = rowString(row, 'id');
    return (
      <GlassCard key={schoolId} style={styles.card}>
        <Text style={styles.cardTitle}>{rowString(row, 'name')}</Text>
        <Text style={styles.detail}>{rowString(row, 'slug')}</Text>
        <Text style={styles.detail}>
          {status} · {rowCount(count ?? {}, 'memberships')} members ·{' '}
          {rowCount(count ?? {}, 'students')} students
        </Text>
        <Text style={styles.detail}>
          Subscription: {rowString(subscription ?? {}, 'status') || 'none'}
        </Text>
        <ActionButton
          label={status === 'ACTIVE' ? 'Suspend school' : 'Activate school'}
          onPress={() =>
            void update(
              `/super-admin/schools/${encodeURIComponent(schoolId)}/status`,
              status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE',
              'Unable to update school status.',
            )
          }
        />
      </GlassCard>
    );
  }

  function renderRegistration(row: SuperAdminRow) {
    const id = rowString(row, 'id');
    const status = rowString(row, 'status');
    const verified = Boolean(rowString(row, 'emailVerifiedAt'));
    return (
      <GlassCard key={id} style={styles.card}>
        <Text style={styles.cardTitle}>{rowString(row, 'schoolName')}</Text>
        <Text style={styles.detail}>
          {rowString(row, 'schoolType')} · {rowString(row, 'requestedPlanCode')}
        </Text>
        <Text style={styles.detail}>
          {rowString(row, 'administratorName')} · {rowString(row, 'administratorEmail')}
        </Text>
        <Text style={styles.detail}>
          {rowString(row, 'schoolEmail')} · {rowString(row, 'contactNumber')}
        </Text>
        <Text style={styles.detail}>
          {rowString(row, 'city')}, {rowString(row, 'provinceState')}, {rowString(row, 'country')}
        </Text>
        {rowString(row, 'officialWebsite') ? (
          <Text style={styles.detail}>{rowString(row, 'officialWebsite')}</Text>
        ) : null}
        <Text style={styles.detail}>
          {status} · email {verified ? 'verified' : 'not verified'}
        </Text>
        {status === 'PENDING' ? (
          <>
            <ActionButton
              label={verified ? 'Approve and provision school' : 'Await email verification'}
              disabled={!verified}
              onPress={() => void registrationAction(id, 'approve')}
            />
            <TextInput
              onChangeText={(value) =>
                setRejectionReasons((current) => ({ ...current, [id]: value }))
              }
              placeholder="Reason required to reject"
              style={styles.input}
              value={rejectionReasons[id] ?? ''}
            />
            <ActionButton
              label="Reject registration"
              disabled={!rejectionReasons[id]?.trim()}
              onPress={() => void registrationAction(id, 'reject')}
            />
          </>
        ) : null}
        {status === 'APPROVED' && rowString(row, 'administratorUserId') ? (
          <ActionButton
            label="Resend owner invitation"
            onPress={() => {
              if (!session) return;
              setLoading(true);
              void apiRequest(
                `/super-admin/school-registrations/${encodeURIComponent(id)}/resend-invitation`,
                session.accessToken,
                decodeObject,
                { method: 'POST', body: JSON.stringify({}) },
              )
                .then(() => setRefreshKey((current) => current + 1))
                .catch((requestError: unknown) => {
                  setLoading(false);
                  setError(
                    requestError instanceof Error
                      ? requestError.message
                      : 'Unable to resend the owner invitation.',
                  );
                });
            }}
          />
        ) : null}
        {rowString(row, 'rejectionReason') ? (
          <Text style={styles.detail}>Reason: {rowString(row, 'rejectionReason')}</Text>
        ) : null}
      </GlassCard>
    );
  }

  function renderDomain(row: SuperAdminRow) {
    const id = rowString(row, 'id');
    const school = nestedRow(row, 'school');
    const status = rowString(row, 'status');
    return (
      <GlassCard key={id} style={styles.card}>
        <Text style={styles.cardTitle}>{rowString(row, 'domain')}</Text>
        <Text style={styles.detail}>
          {rowString(school ?? {}, 'name')} · {status}
        </Text>
        {status === 'PENDING_APPROVAL' ? (
          <ActionButton
            label="Approve verified domain"
            onPress={() => void domainAction(id, 'approve')}
          />
        ) : null}
        {status === 'ACTIVE' ? (
          <ActionButton
            label="Revoke domain"
            onPress={() => void domainAction(id, 'revoke')}
          />
        ) : null}
      </GlassCard>
    );
  }

  function renderPlan(row: SuperAdminRow) {
    const id = rowString(row, 'id');
    const active = row.active === true;
    const currentFeatures = Array.isArray(row.features)
      ? row.features.filter((item): item is string => typeof item === 'string').join(', ')
      : 'students, classrooms, attendance, data';
    const edit = planEdits[id] ?? {
      name: rowString(row, 'name'),
      pricePaisa: rowString(row, 'pricePaisa'),
      currency: rowString(row, 'currency') || 'NPR',
      billingMonths: rowString(row, 'billingMonths') || '1',
      maxStudents: rowString(row, 'maxStudents'),
      maxTeachers: rowString(row, 'maxTeachers'),
      maxStaff: rowString(row, 'maxStaff'),
      storageLimitMb: rowString(row, 'storageLimitMb'),
      features: currentFeatures,
    };
    const setEdit = (
      field: keyof typeof edit,
      value: string,
    ) => setPlanEdits((current) => ({
      ...current,
      [id]: { ...edit, [field]: value },
    }));
    return (
      <GlassCard key={id} style={styles.card}>
        <Text style={styles.cardTitle}>{edit.name}</Text>
        <Text style={styles.detail}>
          {rowString(row, 'code')} · {active ? 'Active' : 'Inactive'} ·{' '}
          {formatMoney(Number(edit.pricePaisa) || 0, edit.currency)} / {edit.billingMonths} month(s)
        </Text>
        {([
          ['name', 'Package name', 'default'],
          ['pricePaisa', 'Price in paisa', 'number-pad'],
          ['currency', 'Currency code', 'default'],
          ['billingMonths', 'Billing period (months)', 'number-pad'],
          ['maxStudents', 'Maximum students'],
          ['maxTeachers', 'Maximum teachers'],
          ['maxStaff', 'Maximum staff'],
          ['storageLimitMb', 'Storage limit (MB)'],
        ] as const).map(([field, label, keyboard = 'number-pad']) => (
          <View key={field}>
            <Text style={styles.fieldLabel}>{label}</Text>
            <TextInput
              autoCapitalize={field === 'currency' ? 'characters' : 'none'}
              keyboardType={keyboard}
              onChangeText={(value) => setEdit(field, value)}
              style={styles.input}
              value={edit[field]}
            />
          </View>
        ))}
        <Text style={styles.hint}>Included modules (comma-separated identifiers)</Text>
        <TextInput
          autoCapitalize="none"
          onChangeText={(value) => setEdit('features', value)}
          placeholder="students, classrooms, attendance, data"
          style={styles.input}
          value={edit.features}
        />
        <ActionButton label="Save package limits and modules" onPress={() => void savePlan(id)} />
        <ActionButton
          label={active ? 'Hide from school registration' : 'Make available on registration'}
          onPress={() => {
            if (!session) return;
            setError('');
            setNotice('');
            setLoading(true);
            void apiRequest(
              `/super-admin/subscription-plans/${encodeURIComponent(id)}`,
              session.accessToken,
              decodeObject,
              { method: 'PATCH', body: JSON.stringify({ active: !active }) },
            )
              .then(() => {
                setNotice(active ? 'Package is now hidden from registration.' : 'Package is now available for registration.');
                setRefreshKey((current) => current + 1);
              })
              .catch((requestError: unknown) => {
                setLoading(false);
                setError(
                  requestError instanceof Error
                    ? requestError.message
                    : 'Unable to change package availability.',
                );
              });
          }}
        />
        <ActionButton
          label={`Custom domains: ${row.customDomainEnabled === true ? 'enabled' : 'disabled'}`}
          onPress={() =>
            void togglePlanFeature(
              id,
              'customDomainEnabled',
              row.customDomainEnabled === true,
            )
          }
        />
        <ActionButton
          label={`Website integration: ${row.integrationEnabled === true ? 'enabled' : 'disabled'}`}
          onPress={() =>
            void togglePlanFeature(
              id,
              'integrationEnabled',
              row.integrationEnabled === true,
            )
          }
        />
      </GlassCard>
    );
  }

  function renderUser(row: SuperAdminRow) {
    const userId = rowString(row, 'id');
    const status = rowString(row, 'status');
    const memberships = Array.isArray(row.memberships) ? row.memberships : [];
    const schoolNames = memberships
      .map((membership) => {
        const record = nestedRow({ membership }, 'membership');
        const school = record ? nestedRow(record, 'school') : null;
        return school ? rowString(school, 'name') : '';
      })
      .filter(Boolean)
      .join(', ');
    return (
      <GlassCard key={userId} style={styles.card}>
        <Text style={styles.cardTitle}>{rowString(row, 'displayName')}</Text>
        <Text style={styles.detail}>{rowString(row, 'email')}</Text>
        <Text style={styles.detail}>
          {rowString(row, 'globalRole') || 'School user'} · {status}
          {row.mustChangePassword === true ? ' · password change required' : ''}
        </Text>
        <Text style={styles.detail}>{schoolNames || 'No school membership'}</Text>
        <ActionButton
          label={status === 'ACTIVE' ? 'Suspend account' : 'Activate account'}
          disabled={userId === session?.user.id}
          onPress={() =>
            void update(
              `/super-admin/users/${encodeURIComponent(userId)}/status`,
              status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE',
              'Unable to update user status.',
            )
          }
        />
      </GlassCard>
    );
  }

  function renderSubscription(row: SuperAdminRow) {
    const school = nestedRow(row, 'school');
    const plan = nestedRow(row, 'plan');
    const status = rowString(row, 'status');
    const id = rowString(row, 'id');
    return (
      <GlassCard key={id} style={styles.card}>
        <Text style={styles.cardTitle}>
          {rowString(school ?? {}, 'name') || 'School subscription'}
        </Text>
        <Text style={styles.detail}>
          {rowString(plan ?? {}, 'name')} · {status}
        </Text>
        <Text style={styles.detail}>
          Period ends {formatDate(row.currentPeriodEnd)}
        </Text>
        <ActionButton
          label={status === 'ACTIVE' ? 'Suspend subscription' : 'Activate subscription'}
          onPress={() =>
            void update(
              `/super-admin/subscriptions/${encodeURIComponent(id)}/status`,
              status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE',
              'Unable to update subscription status.',
            )
          }
        />
      </GlassCard>
    );
  }

  function renderPayment(row: SuperAdminRow) {
    const school = nestedRow(row, 'school');
    const invoice = nestedRow(row, 'invoice');
    return (
      <GlassCard key={rowString(row, 'id')} style={styles.card}>
        <Text style={styles.cardTitle}>
          {formatMoney(rowCount(row, 'amountPaisa'))} · {rowString(row, 'status')}
        </Text>
        <Text style={styles.detail}>
          {rowString(school ?? {}, 'name')} · {rowString(row, 'provider')}
        </Text>
        <Text style={styles.detail}>
          Invoice {rowString(invoice ?? {}, 'invoiceCode') || '—'} ·{' '}
          {formatDate(row.createdAt)}
        </Text>
      </GlassCard>
    );
  }

  function renderSetting(row: SuperAdminRow) {
    return (
      <GlassCard key={rowString(row, 'key')} style={styles.card}>
        <Text style={styles.cardTitle}>{rowString(row, 'key')}</Text>
        <Text selectable style={styles.detail}>
          {rowString(row, 'value')}
        </Text>
        <Text style={styles.hint}>Updated {formatDate(row.updatedAt)}</Text>
      </GlassCard>
    );
  }

  function renderAudit(row: SuperAdminRow) {
    const actor = nestedRow(row, 'actor');
    return (
      <GlassCard key={rowString(row, 'id')} style={styles.card}>
        <Text style={styles.cardTitle}>{rowString(row, 'action')}</Text>
        <Text style={styles.detail}>
          {rowString(row, 'entityType')} · {rowString(row, 'entityId') || '—'}
        </Text>
        <Text style={styles.detail}>
          {rowString(actor ?? {}, 'email') || 'System'} · {formatDate(row.createdAt)}
        </Text>
      </GlassCard>
    );
  }

  function renderHealth(data: SuperAdminRow | null) {
    if (!data) return <Text style={styles.empty}>No health data.</Text>;
    return (
      <GlassCard style={styles.card}>
        <Text style={styles.cardTitle}>
          System {rowString(data, 'status').toUpperCase()}
        </Text>
        <Text style={styles.detail}>Database: {rowString(data, 'database')}</Text>
        <Text style={styles.detail}>
          API uptime: {rowString(data, 'uptimeSeconds')} seconds
        </Text>
        <Text style={styles.detail}>Node: {rowString(data, 'nodeVersion')}</Text>
        <Text style={styles.detail}>Checked: {formatDate(data.checkedAt)}</Text>
      </GlassCard>
    );
  }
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

function formatMoney(amountPaisa: number, currency = 'NPR'): string {
  const currencyCode = /^[A-Z]{3}$/.test(currency.toUpperCase())
    ? currency.toUpperCase()
    : 'NPR';
  try {
    return new Intl.NumberFormat('en-NP', {
      style: 'currency',
      currency: currencyCode,
      maximumFractionDigits: 2,
    }).format(amountPaisa / 100);
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    return `${currencyCode} ${(amountPaisa / 100).toFixed(2)}`;
  }
}

function formatDate(value: unknown): string {
  if (typeof value !== 'string' || !value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString();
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
    maxWidth: 1240,
    paddingHorizontal: 26,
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
  headerRight: { alignItems: 'center', flexDirection: 'row', gap: 14 },
  accountName: { color: colors.muted, fontSize: 12 },
  signOut: {
    borderColor: colors.line,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  signOutText: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  welcome: { paddingBottom: 24, paddingTop: 32 },
  eyebrow: {
    color: colors.muted,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.4,
  },
  title: {
    color: colors.ink,
    fontSize: 30,
    fontWeight: '700',
    letterSpacing: -1,
    marginTop: 7,
  },
  subtitle: { color: colors.muted, fontSize: 13, marginTop: 6 },
  tabs: { gap: 8, paddingBottom: 20 },
  sectionIntro: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionSummary: { color: colors.muted, flex: 1, fontSize: 12, lineHeight: 18 },
  refreshButton: {
    borderColor: colors.line,
    borderRadius: 9,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  refreshText: { color: colors.dark, fontSize: 11, fontWeight: '600' },
  tab: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: 11,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  tabActive: { backgroundColor: colors.dark, borderColor: colors.dark },
  tabText: { color: colors.muted, fontSize: 11, fontWeight: '600' },
  tabTextActive: { color: colors.surface },
  error: {
    backgroundColor: colors.dangerSoft,
    borderRadius: 12,
    color: colors.danger,
    fontSize: 12,
    lineHeight: 18,
    marginBottom: 15,
    padding: 12,
  },
  notice: {
    backgroundColor: colors.surfaceMuted,
    borderColor: colors.line,
    borderRadius: 11,
    borderWidth: 1,
    color: colors.ink,
    fontSize: 12,
    lineHeight: 18,
    marginBottom: 14,
    padding: 12,
  },
  loading: { alignItems: 'center', minHeight: 180, justifyContent: 'center' },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 14 },
  quickActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  metric: { flexGrow: 1, minWidth: 190, padding: 18 },
  metricLabel: { color: colors.muted, fontSize: 11 },
  metricValue: {
    color: colors.ink,
    fontSize: 20,
    fontWeight: '700',
    marginTop: 12,
  },
  card: { marginBottom: 12, padding: 18 },
  cardTitle: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  detail: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 6 },
  hint: { color: colors.subtle, fontSize: 11, marginTop: 7 },
  fieldLabel: { color: colors.ink, fontSize: 11, fontWeight: '600', marginTop: 9 },
  settingStatus: {
    alignItems: 'center',
    borderTopColor: colors.line,
    borderTopWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 14,
    paddingTop: 12,
  },
  settingStatusLabel: { color: colors.muted, fontSize: 12 },
  settingStatusValue: { color: colors.ink, fontSize: 12, fontWeight: '700' },
  actionButton: {
    alignSelf: 'flex-start',
    backgroundColor: colors.dark,
    borderRadius: 9,
    marginTop: 13,
    paddingHorizontal: 13,
    paddingVertical: 9,
  },
  actionText: { color: colors.surface, fontSize: 11, fontWeight: '600' },
  disabled: { opacity: 0.45 },
  searchRow: { alignItems: 'center', flexDirection: 'row', gap: 10, marginBottom: 13 },
  searchInput: { flex: 1 },
  input: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: 11,
    borderWidth: 1,
    color: colors.ink,
    fontSize: 13,
    marginTop: 10,
    minHeight: 45,
    paddingHorizontal: 13,
  },
  formCard: { marginBottom: 14, padding: 18 },
  empty: { color: colors.muted, fontSize: 13, paddingVertical: 24 },
  footer: {
    borderTopColor: colors.line,
    borderTopWidth: 1,
    color: colors.subtle,
    fontSize: 10,
    marginTop: 28,
    paddingBottom: 22,
    paddingTop: 15,
  },
});
