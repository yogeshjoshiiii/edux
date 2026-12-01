import * as SecureStore from 'expo-secure-store';
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react';
import { Platform } from 'react-native';

const sessionKey = 'edux.session';
const apiBaseUrl = (
  process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000/api/v1'
).replace(/\/+$/, '');

export type SchoolRole =
  | 'OWNER'
  | 'ADMIN'
  | 'SCHOOL_ADMIN'
  | 'TEACHER'
  | 'STUDENT'
  | 'PARENT'
  | 'STUDENT_MANAGER'
  | 'LIBRARIAN'
  | 'FINANCE_MANAGER';

export interface AuthSession {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  user: {
    id: string;
    displayName: string;
    role: SchoolRole;
    permissions: string[];
  };
  school: {
    id: string;
    name: string;
    slug: string;
  };
}

interface AuthContextValue {
  session: AuthSession | null;
  ready: boolean;
  storageError: string | null;
  signIn: (
    schoolSlug: string,
    email: string,
    password: string,
  ) => Promise<AuthSession>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function isAuthSession(value: unknown): value is AuthSession {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const record = value as Record<string, unknown>;
  const user = record.user as Record<string, unknown> | undefined;
  const school = record.school as Record<string, unknown> | undefined;

  return (
    typeof record.accessToken === 'string' &&
    record.tokenType === 'Bearer' &&
    typeof record.expiresIn === 'number' &&
    typeof user?.id === 'string' &&
    typeof user.displayName === 'string' &&
    typeof user.role === 'string' &&
    Array.isArray(user.permissions) &&
    typeof school?.id === 'string' &&
    typeof school.name === 'string' &&
    typeof school.slug === 'string'
  );
}

async function loadStoredSession(): Promise<AuthSession | null> {
  const stored =
    Platform.OS === 'web'
      ? globalThis.sessionStorage?.getItem(sessionKey)
      : await SecureStore.getItemAsync(sessionKey);

  if (!stored) {
    return null;
  }

  const value: unknown = JSON.parse(stored);
  if (!isAuthSession(value)) {
    throw new Error('Saved sign-in data is invalid. Sign in again.');
  }

  return value;
}

async function saveStoredSession(session: AuthSession): Promise<void> {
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

async function clearStoredSession(): Promise<void> {
  if (Platform.OS === 'web') {
    globalThis.sessionStorage?.removeItem(sessionKey);
    return;
  }

  await SecureStore.deleteItemAsync(sessionKey);
}

export function AuthProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    loadStoredSession()
      .then((storedSession) => {
        if (active) {
          setSession(storedSession);
          setReady(true);
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setStorageError(
            error instanceof Error
              ? error.message
              : 'Unable to load saved sign-in data.',
          );
          setReady(true);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  async function signIn(
    schoolSlug: string,
    email: string,
    password: string,
  ): Promise<AuthSession> {
    const response = await fetch(
      `${apiBaseUrl}/auth/schools/${encodeURIComponent(schoolSlug)}/login`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      },
    );
    const body: unknown = await response.json();

    if (!response.ok) {
      const message =
        typeof body === 'object' &&
        body !== null &&
        'message' in body &&
        typeof body.message === 'string'
          ? body.message
          : 'Sign-in failed. Check your details and try again.';
      throw new Error(message);
    }

    if (!isAuthSession(body)) {
      throw new Error('The server returned an invalid sign-in response.');
    }

    await saveStoredSession(body);
    setStorageError(null);
    setSession(body);
    return body;
  }

  async function signOut(): Promise<void> {
    await clearStoredSession();
    setSession(null);
  }

  const value = useMemo(
    () => ({ session, ready, storageError, signIn, signOut }),
    [session, ready, storageError],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider.');
  }

  return context;
}

export function getApiBaseUrl(): string {
  return apiBaseUrl;
}
