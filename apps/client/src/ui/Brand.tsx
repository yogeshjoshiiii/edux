import { StyleSheet, Text, View } from 'react-native';
import { colors } from './theme';

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <View style={styles.row}>
      <View style={styles.mark}>
        <Text style={styles.markText}>E</Text>
      </View>
      <View>
        <Text style={[styles.wordmark, compact && styles.compactWordmark]}>
          EDUX
        </Text>
        {!compact && (
          <Text style={styles.tagline}>Education, simply connected.</Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
  },
  mark: {
    alignItems: 'center',
    backgroundColor: colors.dark,
    borderRadius: 14,
    height: 42,
    justifyContent: 'center',
    width: 42,
  },
  markText: {
    color: colors.surface,
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -1,
  },
  wordmark: {
    color: colors.ink,
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: 2.4,
  },
  compactWordmark: {
    fontSize: 16,
  },
  tagline: {
    color: colors.muted,
    fontSize: 11,
    marginTop: 2,
  },
});
