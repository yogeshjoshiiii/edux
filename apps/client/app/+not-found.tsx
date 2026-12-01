import { Link } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { Brand } from '@/src/ui/Brand';
import { colors } from '@/src/ui/theme';

export default function NotFoundScreen() {
  return (
    <View style={styles.page}>
      <Brand />
      <Text style={styles.code}>404</Text>
      <Text style={styles.title}>This page isn’t here.</Text>
      <Text style={styles.description}>
        The link may be incorrect, or this school workspace is not available.
      </Text>
      <Link href="/" style={styles.link}>
        Return to EDUX
      </Link>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    alignItems: 'flex-start',
    backgroundColor: colors.canvas,
    flex: 1,
    justifyContent: 'center',
    padding: 32,
  },
  code: {
    color: colors.subtle,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 2,
    marginTop: 64,
  },
  title: {
    color: colors.ink,
    fontSize: 30,
    fontWeight: '700',
    marginTop: 10,
  },
  description: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 22,
    marginTop: 12,
    maxWidth: 420,
  },
  link: {
    color: colors.ink,
    fontSize: 14,
    fontWeight: '600',
    marginTop: 24,
  },
});
