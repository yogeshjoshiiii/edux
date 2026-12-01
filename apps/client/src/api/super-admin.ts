import { apiRequest, decodeObject } from '@/src/api/client';

export interface SuperAdminDashboard {
  schools: { total: number; active: number };
  users: { total: number; active: number };
  subscriptions: { status: string; count: number }[];
  payments: {
    succeededCount: number;
    succeededAmountPaisa: number;
    pendingCount: number;
  };
}

export type SuperAdminRow = Record<string, unknown>;

const sectionPaths = {
  schools: '/super-admin/schools',
  registrations: '/super-admin/school-registrations',
  domains: '/super-admin/school-domains',
  users: '/super-admin/users',
  plans: '/super-admin/subscription-plans',
  subscriptions: '/super-admin/subscriptions',
  payments: '/super-admin/payments',
  settings: '/super-admin/settings',
  audit: '/super-admin/audit',
  health: '/super-admin/health',
} as const;

export type SuperAdminDataSection = keyof typeof sectionPaths;

export async function loadSuperAdminDashboard(
  token: string,
): Promise<SuperAdminDashboard> {
  return apiRequest('/super-admin/dashboard', token, decodeDashboard);
}

export async function loadSuperAdminRows(
  section: SuperAdminDataSection,
  token: string,
  query = '',
): Promise<SuperAdminRow[]> {
  const search = ['schools', 'users'].includes(section) && query.trim()
    ? `?q=${encodeURIComponent(query.trim())}`
    : '';
  return apiRequest(
    `${sectionPaths[section]}${search}`,
    token,
    decodeRows,
  );
}

export function decodeDashboard(value: unknown): SuperAdminDashboard {
  const record = decodeObject(value);
  const schools = decodeObject(record.schools);
  const users = decodeObject(record.users);
  const payments = decodeObject(record.payments);
  if (
    typeof schools.total !== 'number' ||
    typeof schools.active !== 'number' ||
    typeof users.total !== 'number' ||
    typeof users.active !== 'number' ||
    typeof payments.succeededCount !== 'number' ||
    typeof payments.succeededAmountPaisa !== 'number' ||
    typeof payments.pendingCount !== 'number' ||
    !Array.isArray(record.subscriptions)
  ) {
    throw new Error('The server returned invalid platform dashboard data.');
  }
  const subscriptions = record.subscriptions.map((item) => {
    const subscription = decodeObject(item);
    if (
      typeof subscription.status !== 'string' ||
      typeof subscription.count !== 'number'
    ) {
      throw new Error('The server returned invalid subscription summary data.');
    }
    return { status: subscription.status, count: subscription.count };
  });
  return {
    schools: { total: schools.total, active: schools.active },
    users: { total: users.total, active: users.active },
    subscriptions,
    payments: {
      succeededCount: payments.succeededCount,
      succeededAmountPaisa: payments.succeededAmountPaisa,
      pendingCount: payments.pendingCount,
    },
  };
}

function decodeRows(value: unknown): SuperAdminRow[] {
  if (!Array.isArray(value)) {
    throw new Error('The server returned invalid platform data.');
  }
  return value.map(decodeObject);
}

export function rowString(row: SuperAdminRow, key: string): string {
  const value = row[key];
  if (typeof value === 'string') {
    return value;
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  return '';
}

export function nestedRow(
  row: SuperAdminRow,
  key: string,
): SuperAdminRow | null {
  const value = row[key];
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return null;
  }
  return value as SuperAdminRow;
}

export function rowCount(row: SuperAdminRow, key: string): number {
  const value = row[key];
  return typeof value === 'number' ? value : 0;
}
