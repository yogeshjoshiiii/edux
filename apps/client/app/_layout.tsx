import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { AuthProvider } from '@/src/auth/AuthContext';
import { SuperAdminAuthProvider } from '@/src/auth/SuperAdminAuthContext';
import { colors } from '@/src/ui/theme';

export default function RootLayout() {
  return (
    <AuthProvider>
      <SuperAdminAuthProvider>
        <StatusBar style="dark" />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.canvas },
            animation: 'fade',
          }}
        />
      </SuperAdminAuthProvider>
    </AuthProvider>
  );
}
