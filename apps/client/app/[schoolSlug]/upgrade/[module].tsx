import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { apiRequest, decodeObject } from '@/src/api/client';
import { useAuth, getApiBaseUrl } from '@/src/auth/AuthContext';
import { Brand } from '@/src/ui/Brand';
import { GlassCard } from '@/src/ui/GlassCard';
import { colors } from '@/src/ui/theme';

const titles: Record<string, string> = {
  data: 'Data Management Center',
  reception: 'Reception Desk',
  operations: 'School Operations',
  academics: 'Academic Management',
  automation: 'Automation Center',
  communications: 'Communication Center',
};

export default function UpgradeModuleScreen() {
  const { schoolSlug, module } = useLocalSearchParams<{ schoolSlug: string; module: string }>();
  const { session, ready } = useAuth();
  const [items, setItems] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [fieldA, setFieldA] = useState('');
  const [fieldB, setFieldB] = useState('');

  const endpoint = module === 'data'
    ? 'data/imports'
    : module === 'reception'
      ? 'reception/visitors'
      : module === 'operations'
        ? 'operations/tickets'
        : module === 'academics'
          ? 'academics/examinations'
          : module === 'automation'
            ? 'automation'
            : 'communications';

  const load = useCallback(async () => {
    if (!session) return;
    setLoading(true);
    setError('');
    try {
      const result = await apiRequest(
        `/schools/${encodeURIComponent(schoolSlug)}/${endpoint}`,
        session.accessToken,
        (value) => {
          if (!Array.isArray(value)) throw new Error('The server returned invalid records.');
          return value.filter((item): item is Record<string, unknown> =>
            typeof item === 'object' && item !== null && !Array.isArray(item),
          );
        },
      );
      setItems(result);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to load this module.');
    } finally {
      setLoading(false);
    }
  }, [endpoint, schoolSlug, session]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(timer);
  }, [load]);

  if (!ready) return <View style={styles.centered}><ActivityIndicator color={colors.dark} /></View>;
  if (!session || session.school.slug !== schoolSlug) {
    return <Redirect href={{ pathname: '/[schoolSlug]/login', params: { schoolSlug } }} />;
  }
  if (!titles[module]) {
    return <Redirect href={{ pathname: '/[schoolSlug]/dashboard', params: { schoolSlug } }} />;
  }

  async function exportXlsx() {
    if (!session) return;
    if (Platform.OS !== 'web') {
      setError('Excel download is available in the web app.');
      return;
    }
    const response = await fetch(
      `${getApiBaseUrl()}/schools/${encodeURIComponent(schoolSlug)}/data/exports/students.xlsx`,
      { headers: { Authorization: `Bearer ${session.accessToken}` } },
    );
    if (!response.ok) throw new Error('The Excel export could not be created.');
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement('a');
    link.href = url;
    link.download = 'edux-students.xlsx';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNotice('Excel workbook downloaded.');
  }

  async function createItem() {
    if (!session) return;
    setSaving(true);
    setError('');
    setNotice('');
    let path = '';
    let payload: Record<string, unknown> = {};
    if (module === 'reception') {
      if (!fieldA.trim() || !fieldB.trim()) {
        setSaving(false);
        setError('Visitor name and purpose are required.');
        return;
      }
      path = `reception/visitors`;
      payload = { name: fieldA.trim(), purpose: fieldB.trim() };
    } else if (module === 'operations') {
      if (!fieldA.trim() || !fieldB.trim()) {
        setSaving(false);
        setError('Ticket subject and description are required.');
        return;
      }
      path = 'operations/tickets';
      payload = { category: 'GENERAL', subject: fieldA.trim(), description: fieldB.trim() };
    } else if (module === 'academics') {
      if (!fieldA.trim() || !fieldB.trim()) {
        setSaving(false);
        setError('Examination name and academic year are required.');
        return;
      }
      path = 'academics/examinations';
      payload = { name: fieldA.trim(), academicYear: fieldB.trim(), examType: 'EXAM', weightPercent: 100 };
    } else if (module === 'automation') {
      if (!fieldA.trim() || !fieldB.trim()) {
        setSaving(false);
        setError('Automation name and trigger are required.');
        return;
      }
      path = 'automation';
      payload = { name: fieldA.trim(), triggerType: fieldB.trim(), actionType: 'NOTIFY', status: 'DISABLED' };
    } else {
      setSaving(false);
      setError('Use the existing student tools for data imports and Excel exports.');
      return;
    }
    try {
      await apiRequest(
        `/schools/${encodeURIComponent(schoolSlug)}/${path}`,
        session.accessToken,
        decodeObject,
        { method: 'POST', body: JSON.stringify(payload) },
      );
      setFieldA('');
      setFieldB('');
      setNotice('Record created.');
      await load();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to save the record.');
    } finally {
      setSaving(false);
    }
  }

  const itemTitle = (item: Record<string, unknown>) =>
    String(item.name ?? item.subject ?? item.title ?? item.fileName ?? item.recipient ?? 'Record');
  const itemDetail = (item: Record<string, unknown>) =>
    String(item.purpose ?? item.description ?? item.academicYear ?? item.status ?? item.channel ?? item.createdAt ?? '');

  return (
    <ScrollView contentContainerStyle={styles.scrollContent}>
      <View style={styles.page}>
        <View style={styles.header}>
          <Brand compact />
          <Pressable onPress={() => router.replace({ pathname: '/[schoolSlug]/dashboard', params: { schoolSlug } })} style={styles.backButton}>
            <Text style={styles.backText}>Dashboard</Text>
          </Pressable>
        </View>
        <View style={styles.heading}>
          <Text style={styles.schoolName}>{session.school.name}</Text>
          <Text style={styles.title}>{titles[module]}</Text>
        </View>
        {error ? <View style={styles.banner}><Text style={styles.errorText}>{error}</Text></View> : null}
        {notice ? <View style={styles.notice}><Text style={styles.noticeText}>{notice}</Text></View> : null}

        {module === 'data' ? (
          <GlassCard style={styles.card}>
            <Text style={styles.cardTitle}>Student workbook</Text>
            <Text style={styles.copy}>Download a genuine, permission-filtered .xlsx workbook with filters and frozen headings.</Text>
            <Pressable onPress={() => void exportXlsx().catch((e) => setError(e instanceof Error ? e.message : 'Export failed.'))} style={styles.primaryButton}>
              <Text style={styles.primaryText}>Download Excel</Text>
            </Pressable>
          </GlassCard>
        ) : null}

        {module !== 'data' && module !== 'communications' ? (
          <GlassCard style={styles.card}>
            <Text style={styles.cardTitle}>Create record</Text>
            <TextInput value={fieldA} onChangeText={setFieldA} placeholder={module === 'reception' ? 'Visitor name' : module === 'operations' ? 'Ticket subject' : 'Name'} style={styles.input} />
            <TextInput value={fieldB} onChangeText={setFieldB} placeholder={module === 'reception' ? 'Purpose' : module === 'operations' ? 'Description' : module === 'academics' ? 'Academic year' : 'Trigger'} style={styles.input} />
            <Pressable disabled={saving} onPress={() => void createItem()} style={styles.primaryButton}>
              <Text style={styles.primaryText}>{saving ? 'Saving...' : 'Save record'}</Text>
            </Pressable>
          </GlassCard>
        ) : null}

        <GlassCard style={styles.card}>
          <Text style={styles.cardTitle}>{module === 'data' ? 'Import history' : 'Recent records'}</Text>
          {loading ? <ActivityIndicator color={colors.dark} /> : items.length === 0 ? (
            <Text style={styles.copy}>No records yet.</Text>
          ) : items.map((item, index) => (
            <View key={String(item.id ?? index)} style={styles.row}>
              <Text style={styles.rowTitle}>{itemTitle(item)}</Text>
              <Text style={styles.rowDetail}>{itemDetail(item)}</Text>
            </View>
          ))}
        </GlassCard>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  centered: { alignItems: 'center', flex: 1, justifyContent: 'center', backgroundColor: colors.canvas },
  scrollContent: { backgroundColor: colors.canvas, flexGrow: 1, paddingBottom: 40 },
  page: { alignSelf: 'center', maxWidth: 1000, paddingHorizontal: 24, width: '100%' },
  header: { alignItems: 'center', borderBottomColor: colors.line, borderBottomWidth: 1, flexDirection: 'row', justifyContent: 'space-between', minHeight: 72 },
  backButton: { borderColor: colors.line, borderRadius: 12, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 9 },
  backText: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  heading: { paddingBottom: 24, paddingTop: 32 },
  schoolName: { color: colors.muted, fontSize: 12 },
  title: { color: colors.ink, fontSize: 30, fontWeight: '700', letterSpacing: -1, marginTop: 5 },
  card: { marginBottom: 14, padding: 18 },
  cardTitle: { color: colors.ink, fontSize: 16, fontWeight: '700', marginBottom: 10 },
  copy: { color: colors.muted, fontSize: 12, lineHeight: 18, marginBottom: 12 },
  input: { borderColor: colors.line, borderRadius: 12, borderWidth: 1, color: colors.ink, marginBottom: 10, paddingHorizontal: 12, paddingVertical: 11 },
  primaryButton: { alignSelf: 'flex-start', backgroundColor: colors.dark, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11 },
  primaryText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  banner: { backgroundColor: colors.dangerSoft, borderRadius: 12, marginBottom: 12, padding: 12 },
  errorText: { color: colors.danger, fontSize: 12 },
  notice: { backgroundColor: colors.successSoft, borderRadius: 12, marginBottom: 12, padding: 12 },
  noticeText: { color: colors.success, fontSize: 12 },
  row: { borderTopColor: colors.line, borderTopWidth: 1, paddingVertical: 12 },
  rowTitle: { color: colors.ink, fontSize: 13, fontWeight: '700' },
  rowDetail: { color: colors.muted, fontSize: 11, marginTop: 4 },
});
