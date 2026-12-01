import * as SecureStore from 'expo-secure-store';
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type PropsWithChildren,
} from 'react';
import { Platform } from 'react-native';
import { apiRequest, decodeObject } from '@/src/api/client';
import { getApiBaseUrl } from '@/src/auth/AuthContext';

const sessionKey = 'edux.super-admin.session';

export interface SuperAdminSession {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  mustChangePassword: boolean;
  user: {
    id: string;
    email: string;
    displayName: string;
    role: 'SUPER_ADMIN';
  };
}

interface SuperAdminAuthContextValue {
  session: SuperAdminSession | null;
  ready: boolean;
  storageError: string | null;
  signIn: (email: string, password: string) => Promise<SuperAdminSession>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const SuperAdminAuthContext =
  createContext<SuperAdminAuthContextValue | null>(null);

function isSession(value: unknown): value is SuperAdminSession {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const record = value as Record<string, unknown>;
  const user = record.user as Record<string, unknown> | undefined;
  return (
    typeof record.accessToken === 'string' &&
    record.tokenType === 'Bearer' &&
    typeof record.expiresIn === 'number' &&
    typeof record.mustChangePassword === 'boolean' &&
    typeof user?.id === 'string' &&
    typeof user.email === 'string' &&
    typeof user.displayName === 'string' &&
    user.role === 'SUPER_ADMIN'
  );
}

async function readSession(): Promise<SuperAdminSession | null> {
  const stored =
    Platform.OS === 'web'
      ? globalThis.sessionStorage?.getItem(sessionKey)
      : await SecureStore.getItemAsync(sessionKey);
  if (!stored) {
    return null;
  }
  const parsed: unknown = JSON.parse(stored);
  if (!isSession(parsed)) {
    throw new Error('Saved Super Admin session is invalid. Sign in again.');
  }
  return parsed;
}

async function saveSession(session: SuperAdminSession): Promise<void> {
  const value = JSON.stringify(session);
  if (Platform.OS === 'web') {
    if (!globalThis.sessionStorage) {
      throw new Error('Secure browser session storage is unavailable.');
    }
    globalThis.sessionStorage.setItem(sessionKey, value);
    return;
  }
  await SecureStore.setItemAsync(sessionKey, value);
}

async function clearSession(): Promise<void> {
  if (Platform.OS === 'web') {
    globalThis.sessionStorage?.removeItem(sessionKey);
    return;
  }
  await SecureStore.deleteItemAsync(sessionKey);
}

export function SuperAdminAuthProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState<SuperAdminSession | null>(null);
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    readSession()
      .then((stored) => {
        if (active) {
          setSession(stored);
          setReady(true);
        }
      })
      .catch(() => {
        if (active) {
          setSession(null);
          setStorageError('Unable to read the saved Super Admin session.');
          setReady(true);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  async function signIn(email: string, password: string) {
    const response = await fetch(
      `${getApiBaseUrl()}/super-admin/auth/login`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      },
    );
    const body: unknown = await response.json();
    if (!response.ok) {
      const message = decodeError(body, 'Super Admin sign-in failed.');
      throw new Error(message);
    }
    if (!isSession(body)) {
      throw new Error('The server returned an invalid Super Admin session.');
    }
    await saveSession(body);
    setStorageError(null);
    setSession(body);
    return body;
  }

  async function changePassword(
    currentPassword: string,
    newPassword: string,
  ): Promise<void> {
    if (!session) {
      throw new Error('Sign in before changing your password.');
    }
    await apiRequest(
      '/super-admin/auth/change-password',
      session.accessToken,
      decodeObject,
      {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      },
    );
    const updated = { ...session, mustChangePassword: false };
    await saveSession(updated);
    setSession(updated);
  }

  async function signOut(): Promise<void> {
    let failure: Error | null = null;
    if (session) {
      try {
        await apiRequest(
          '/super-admin/auth/logout',
          session.accessToken,
          decodeObject,
          { method: 'POST' },
        );
      } catch (error) {
        failure =
          error instanceof Error
            ? error
            : new Error('Unable to revoke the Super Admin session.');
      }
    }
    await clearSession();
    setSession(null);
    if (failure) {
      throw failure;
    }
  }

  const value = { session, ready, storageError, signIn, changePassword, signOut };
  return (
    <SuperAdminAuthContext.Provider value={value}>
      {children}
    </SuperAdminAuthContext.Provider>
  );
}

export function useSuperAdminAuth(): SuperAdminAuthContextValue {
  const context = useContext(SuperAdminAuthContext);
  if (!context) {
    throw new Error(
      'useSuperAdminAuth must be used inside SuperAdminAuthProvider.',
    );
  }
  return context;
}

function decodeError(value: unknown, fallback: string): string {
  if (
    typeof value === 'object' &&
    value !== null &&
    'message' in value &&
    typeof value.message === 'string'
  ) {
    return value.message;
  }
  return fallback;
}
