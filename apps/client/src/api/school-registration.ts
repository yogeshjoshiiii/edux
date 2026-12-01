import { getApiBaseUrl } from '@/src/auth/AuthContext';
import { apiRequest, decodeObject } from './client';

export class SchoolRegistrationRequestError extends Error {
  constructor(
    message: string,
    readonly registrationId?: string,
  ) {
    super(message);
    this.name = 'SchoolRegistrationRequestError';
  }
}

export interface RegistrationPlan {
  code: string;
  name: string;
  pricePaisa: number;
  currency: string;
  billingMonths: number;
}

export interface SchoolRegistrationInput {
  schoolName: string;
  schoolType: string;
  officialWebsite?: string;
  schoolEmail: string;
  contactNumber: string;
  address: string;
  country: string;
  provinceState: string;
  city: string;
  administratorName: string;
  administratorEmail: string;
  administratorPhone: string;
  requestedPlanCode: string;
  additionalInformation: string;
}

export interface RegistrationStatus {
  registrationId: string;
  status: string;
  emailVerified: boolean;
  submittedAt: string;
  schoolSlug: string | null;
}

export interface SchoolDomain {
  id: string;
  domain: string;
  verificationValue: string;
  status: string;
  verifiedAt: string | null;
  approvedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
  dnsRecord: { type: 'TXT'; name: string; value: string };
}

export interface SchoolIntegrationSettings {
  school: { id: string; name: string; slug: string };
  publicIdentifier: string;
  widgetEnabled: boolean;
  lastConnectedAt: string | null;
  accentColor: string | null;
  logoUrl: string | null;
  portalUrl: string;
  widgetScriptUrl: string;
  widgetSnippet: string;
  domains: SchoolDomain[];
  customDomainEnabled: boolean;
  integrationEnabled: boolean;
}

async function publicRequest(
  path: string,
  init: RequestInit = {},
): Promise<Record<string, unknown> | unknown[]> {
  const apiUrl = getApiBaseUrl();
  let response: Response;
  try {
    response = await fetch(`${apiUrl}${path}`, {
      ...init,
      headers: {
        Accept: 'application/json',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...init.headers,
      },
    });
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error(
        `Cannot reach the EDUX API at ${apiUrl}. Make sure apps/api is running and the URL is correct.`,
      );
    }
    throw error;
  }
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new Error('The server returned an unreadable response.');
  }
  if (!response.ok) {
    const responseMessage =
      typeof body === 'object' && body !== null && 'message' in body
        ? body.message
        : undefined;
    const message =
      typeof responseMessage === 'string'
        ? responseMessage
        : Array.isArray(responseMessage) &&
            responseMessage.every((item) => typeof item === 'string')
          ? responseMessage.join(' ')
          : 'The request could not be completed.';
    if (response.status >= 500 && message === 'Internal server error') {
      throw new SchoolRegistrationRequestError(
        'EDUX could not complete this request. Please try again later; if it continues, contact platform support and share the time of the error.',
      );
    }
    const registrationId =
      typeof body === 'object' &&
      body !== null &&
      'registrationId' in body &&
      typeof body.registrationId === 'string'
        ? body.registrationId
        : undefined;
    throw new SchoolRegistrationRequestError(message, registrationId);
  }
  if (typeof body !== 'object' || body === null) {
    throw new Error('The server returned an invalid response.');
  }
  return body as Record<string, unknown> | unknown[];
}

export async function loadRegistrationPlans(): Promise<RegistrationPlan[]> {
  const response = await publicRequest('/school-registrations/plans');
  if (!Array.isArray(response)) {
    throw new Error('The server returned invalid subscription packages.');
  }
  return response.map((item) => {
    const plan = decodeObject(item);
    if (
      typeof plan.code !== 'string' ||
      typeof plan.name !== 'string' ||
      typeof plan.pricePaisa !== 'number' ||
      typeof plan.currency !== 'string' ||
      typeof plan.billingMonths !== 'number'
    ) {
      throw new Error('The server returned invalid subscription package data.');
    }
    return {
      code: plan.code,
      name: plan.name,
      pricePaisa: plan.pricePaisa,
      currency: plan.currency,
      billingMonths: plan.billingMonths,
    };
  });
}

export async function submitSchoolRegistration(
  input: SchoolRegistrationInput,
) {
  const response = decodeObject(
    await publicRequest('/school-registrations', {
      method: 'POST',
      body: JSON.stringify({
        ...input,
        officialWebsite: input.officialWebsite?.trim() || undefined,
      }),
    }),
  );
  if (
    typeof response.registrationId !== 'string' ||
    response.status !== 'PENDING' ||
    response.verificationEmailSent !== true
  ) {
    throw new Error('The server returned an invalid registration response.');
  }
  return { registrationId: response.registrationId };
}

export async function loadRegistrationStatus(
  registrationId: string,
): Promise<RegistrationStatus> {
  const result = decodeObject(
    await publicRequest(
      `/school-registrations/${encodeURIComponent(registrationId)}/status`,
    ),
  );
  if (
    typeof result.registrationId !== 'string' ||
    typeof result.status !== 'string' ||
    typeof result.emailVerified !== 'boolean' ||
    typeof result.submittedAt !== 'string' ||
    (result.schoolSlug !== null && typeof result.schoolSlug !== 'string')
  ) {
    throw new Error('The server returned an invalid registration status.');
  }
  return {
    registrationId: result.registrationId,
    status: result.status,
    emailVerified: result.emailVerified,
    submittedAt: result.submittedAt,
    schoolSlug: result.schoolSlug,
  };
}

export async function verifySchoolRegistration(token: string) {
  return decodeObject(
    await publicRequest('/school-registrations/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token }),
    }),
  );
}

export async function resendSchoolVerification(
  registrationId: string,
  administratorEmail: string,
) {
  return decodeObject(
    await publicRequest('/school-registrations/resend-verification', {
      method: 'POST',
      body: JSON.stringify({ registrationId, administratorEmail }),
    }),
  );
}

export async function acceptSchoolOwnerInvitation(
  token: string,
  password: string,
) {
  return decodeObject(
    await publicRequest('/auth/schools/invitations/accept', {
      method: 'POST',
      body: JSON.stringify({ token, password }),
    }),
  );
}

export async function resolveSchoolDomain(host: string) {
  const result = decodeObject(
    await publicRequest(
      `/integration/resolve-domain?host=${encodeURIComponent(host)}`,
    ),
  );
  if (
    typeof result.schoolSlug !== 'string' ||
    typeof result.schoolName !== 'string'
  ) {
    throw new Error('The server returned an invalid domain resolution.');
  }
  return { schoolSlug: result.schoolSlug, schoolName: result.schoolName };
}

export function loadSchoolIntegration(
  schoolSlug: string,
  token: string,
): Promise<SchoolIntegrationSettings> {
  return apiRequest(
    `/schools/${encodeURIComponent(schoolSlug)}/website-integration`,
    token,
    decodeIntegration,
  );
}

export function updateSchoolIntegration(
  schoolSlug: string,
  token: string,
  input: {
    widgetEnabled?: boolean;
    accentColor?: string;
    logoUrl?: string;
  },
) {
  return apiRequest(
    `/schools/${encodeURIComponent(schoolSlug)}/website-integration`,
    token,
    decodeObject,
    { method: 'PATCH', body: JSON.stringify(input) },
  );
}

export function addSchoolDomain(
  schoolSlug: string,
  token: string,
  domain: string,
) {
  return apiRequest(
    `/schools/${encodeURIComponent(schoolSlug)}/website-integration/domains`,
    token,
    decodeObject,
    { method: 'POST', body: JSON.stringify({ domain }) },
  );
}

export function verifySchoolDomain(
  schoolSlug: string,
  token: string,
  domainId: string,
) {
  return apiRequest(
    `/schools/${encodeURIComponent(schoolSlug)}/website-integration/domains/${encodeURIComponent(domainId)}/verify`,
    token,
    decodeObject,
    { method: 'POST', body: JSON.stringify({}) },
  );
}

export function revokeSchoolDomain(
  schoolSlug: string,
  token: string,
  domainId: string,
) {
  return apiRequest(
    `/schools/${encodeURIComponent(schoolSlug)}/website-integration/domains/${encodeURIComponent(domainId)}`,
    token,
    decodeObject,
    { method: 'DELETE' },
  );
}

function decodeIntegration(value: unknown): SchoolIntegrationSettings {
  const result = decodeObject(value);
  const school = decodeObject(result.school);
  if (
    typeof school.id !== 'string' ||
    typeof school.name !== 'string' ||
    typeof school.slug !== 'string' ||
    typeof result.publicIdentifier !== 'string' ||
    typeof result.widgetEnabled !== 'boolean' ||
    (result.lastConnectedAt !== null &&
      typeof result.lastConnectedAt !== 'string') ||
    typeof result.portalUrl !== 'string' ||
    typeof result.widgetScriptUrl !== 'string' ||
    typeof result.widgetSnippet !== 'string' ||
    !Array.isArray(result.domains) ||
    typeof result.customDomainEnabled !== 'boolean' ||
    typeof result.integrationEnabled !== 'boolean'
  ) {
    throw new Error('The server returned invalid website integration settings.');
  }
  return {
    school: { id: school.id, name: school.name, slug: school.slug },
    publicIdentifier: result.publicIdentifier,
    widgetEnabled: result.widgetEnabled,
    lastConnectedAt: result.lastConnectedAt,
    accentColor:
      typeof result.accentColor === 'string' ? result.accentColor : null,
    logoUrl: typeof result.logoUrl === 'string' ? result.logoUrl : null,
    portalUrl: result.portalUrl,
    widgetScriptUrl: result.widgetScriptUrl,
    widgetSnippet: result.widgetSnippet,
    domains: result.domains.map(decodeSchoolDomain),
    customDomainEnabled: result.customDomainEnabled,
    integrationEnabled: result.integrationEnabled,
  };
}

function decodeSchoolDomain(value: unknown): SchoolDomain {
  const record = decodeObject(value);
  const dnsRecord = decodeObject(record.dnsRecord);
  if (
    typeof record.id !== 'string' ||
    typeof record.domain !== 'string' ||
    typeof record.verificationValue !== 'string' ||
    typeof record.status !== 'string' ||
    typeof record.createdAt !== 'string' ||
    (record.verifiedAt !== null && typeof record.verifiedAt !== 'string') ||
    (record.approvedAt !== null && typeof record.approvedAt !== 'string') ||
    (record.revokedAt !== null && typeof record.revokedAt !== 'string') ||
    dnsRecord.type !== 'TXT' ||
    typeof dnsRecord.name !== 'string' ||
    typeof dnsRecord.value !== 'string'
  ) {
    throw new Error('The server returned invalid domain settings.');
  }
  return {
    id: record.id,
    domain: record.domain,
    verificationValue: record.verificationValue,
    status: record.status,
    verifiedAt: record.verifiedAt,
    approvedAt: record.approvedAt,
    revokedAt: record.revokedAt,
    createdAt: record.createdAt,
    dnsRecord: {
      type: 'TXT',
      name: dnsRecord.name,
      value: dnsRecord.value,
    },
  };
}
