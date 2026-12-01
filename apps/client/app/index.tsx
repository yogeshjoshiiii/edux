import { router } from 'expo-router';
import { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, { FadeInDown, FadeIn } from 'react-native-reanimated';
import { Brand } from '@/src/ui/Brand';
import { GlassCard } from '@/src/ui/GlassCard';
import { colors } from '@/src/ui/theme';

const features = [
  { title: 'School operations', detail: 'People, classes and permissions' },
  { title: 'Teaching & learning', detail: 'Timetables, attendance and results' },
  { title: 'Family services', detail: 'Fees, notices and library access' },
];

export default function WelcomeScreen() {
  const { width } = useWindowDimensions();
  const [schoolSlug, setSchoolSlug] = useState('');
  const [error, setError] = useState('');
  const wide = width >= 900;

  function continueToSchool() {
    const slug = schoolSlug.trim().toLowerCase();
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      setError('Enter your school link, for example asian-academy.');
      return;
    }

    setError('');
    router.push({ pathname: '/[schoolSlug]/login', params: { schoolSlug: slug } });
  }

  return (
    <ScrollView
      contentContainerStyle={styles.scrollContent}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.backdropCircle} />
      <View style={styles.page}>
        <Animated.View entering={FadeIn.duration(450)} style={styles.topbar}>
          <Brand />
          <Text style={styles.topbarNote}>A calmer way to run school</Text>
          <View style={styles.topbarActions}>
            <Pressable onPress={() => router.push('/register-school')}>
              <Text style={styles.topbarAdmin}>Register a school</Text>
            </Pressable>
          </View>
        </Animated.View>

        <View style={[styles.hero, wide && styles.heroWide]}>
          <Animated.View
            entering={FadeInDown.duration(550).delay(60)}
            style={[styles.heroCopy, wide && styles.heroCopyWide]}
          >
            <View style={styles.eyebrow}>
              <View style={styles.eyebrowDot} />
              <Text style={styles.eyebrowText}>ONE CONNECTED SCHOOL</Text>
            </View>
            <Text style={styles.title}>
              The whole school,{'\n'}
              <Text style={styles.titleMuted}>in sync.</Text>
            </Text>
            <Text style={styles.subtitle}>
              A thoughtful home for school operations, teaching, student life,
              and the people who make it all work.
            </Text>

            <View style={styles.featureList}>
              {features.map((feature, index) => (
                <Animated.View
                  key={feature.title}
                  entering={FadeInDown.duration(430).delay(170 + index * 75)}
                  style={styles.feature}
                >
                  <View style={styles.featureMark}>
                    <Text style={styles.featureMarkText}>✓</Text>
                  </View>
                  <View style={styles.featureCopy}>
                    <Text style={styles.featureTitle}>{feature.title}</Text>
                    <Text style={styles.featureDetail}>{feature.detail}</Text>
                  </View>
                </Animated.View>
              ))}
            </View>
          </Animated.View>

          <Animated.View
            entering={FadeInDown.duration(550).delay(180)}
            style={[styles.signInColumn, wide && styles.signInColumnWide]}
          >
            <GlassCard style={styles.signInCard}>
              <Text style={styles.cardEyebrow}>YOUR SCHOOL SPACE</Text>
              <Text style={styles.cardTitle}>Welcome to EDUX</Text>
              <Text style={styles.cardDescription}>
                Enter the school link provided by your school.
              </Text>

              <Text style={styles.inputLabel}>School name</Text>
              <View style={styles.schoolField}>
                <Text style={styles.fieldPrefix}>edux.com/</Text>
                <TextInput
                  autoCapitalize="none"
                  autoCorrect={false}
                  onChangeText={(value) => {
                    setSchoolSlug(value);
                    setError('');
                  }}
                  onSubmitEditing={continueToSchool}
                  placeholder="your-school"
                  placeholderTextColor={colors.subtle}
                  returnKeyType="go"
                  style={styles.schoolInput}
                  value={schoolSlug}
                  accessibilityLabel="School link"
                />
              </View>
              {error ? <Text style={styles.errorText}>{error}</Text> : null}

              <Pressable
                accessibilityRole="button"
                onPress={continueToSchool}
                style={({ pressed }) => [
                  styles.primaryButton,
                  pressed && styles.buttonPressed,
                ]}
              >
                <Text style={styles.primaryButtonText}>Continue</Text>
                <Text style={styles.buttonArrow}>→</Text>
              </Pressable>

              <Text style={styles.signInFootnote}>
                Your role and access are set by your school.
              </Text>
            </GlassCard>
            <Text style={styles.privacyNote}>
              Private school spaces · Secure sign-in · One connected experience
            </Text>
          </Animated.View>
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerText}>EDUX · School life, simplified.</Text>
          <Text style={styles.footerText}>Built for people, not paperwork.</Text>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    backgroundColor: colors.canvas,
    flexGrow: 1,
    minHeight: '100%',
    overflow: 'hidden',
  },
  backdropCircle: {
    backgroundColor: 'rgba(255,255,255,0.72)',
    borderRadius: 300,
    height: 560,
    position: 'absolute',
    right: -210,
    top: -220,
    width: 560,
  },
  page: {
    alignSelf: 'center',
    flex: 1,
    maxWidth: 1240,
    paddingHorizontal: 32,
    width: '100%',
  },
  topbar: {
    alignItems: 'center',
    borderBottomColor: 'rgba(30,34,40,0.06)',
    borderBottomWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    minHeight: 88,
  },
  topbarNote: {
    color: colors.muted,
    fontSize: 13,
  },
  topbarAdmin: {
    color: colors.dark,
    fontSize: 12,
    fontWeight: '600',
    paddingVertical: 10,
  },
  topbarActions: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 20,
  },
  hero: {
    flex: 1,
    gap: 44,
    justifyContent: 'center',
    paddingBottom: 52,
    paddingTop: 64,
  },
  heroWide: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 72,
    paddingBottom: 88,
    paddingTop: 78,
  },
  heroCopy: {
    maxWidth: 620,
  },
  heroCopyWide: {
    flex: 1,
  },
  eyebrow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 9,
    marginBottom: 24,
  },
  eyebrowDot: {
    backgroundColor: colors.dark,
    borderRadius: 5,
    height: 8,
    width: 8,
  },
  eyebrowText: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.8,
  },
  title: {
    color: colors.ink,
    fontSize: 56,
    fontWeight: '700',
    letterSpacing: -2.8,
    lineHeight: 62,
  },
  titleMuted: {
    color: '#81858D',
  },
  subtitle: {
    color: colors.muted,
    fontSize: 17,
    lineHeight: 27,
    marginTop: 22,
    maxWidth: 520,
  },
  featureList: {
    gap: 21,
    marginTop: 38,
  },
  feature: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 14,
  },
  featureMark: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    height: 34,
    justifyContent: 'center',
    width: 34,
  },
  featureMarkText: {
    color: colors.dark,
    fontSize: 14,
    fontWeight: '700',
  },
  featureCopy: {
    gap: 3,
  },
  featureTitle: {
    color: colors.ink,
    fontSize: 14,
    fontWeight: '600',
  },
  featureDetail: {
    color: colors.muted,
    fontSize: 12,
  },
  signInColumn: {
    alignSelf: 'stretch',
    maxWidth: 460,
    width: '100%',
  },
  signInColumnWide: {
    flex: 0.82,
    maxWidth: 460,
  },
  signInCard: {
    padding: 30,
  },
  cardEyebrow: {
    color: colors.muted,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.5,
  },
  cardTitle: {
    color: colors.ink,
    fontSize: 26,
    fontWeight: '700',
    letterSpacing: -0.8,
    marginTop: 11,
  },
  cardDescription: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 21,
    marginBottom: 28,
    marginTop: 8,
  },
  inputLabel: {
    color: colors.ink,
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 8,
  },
  schoolField: {
    alignItems: 'center',
    backgroundColor: colors.surfaceMuted,
    borderColor: colors.line,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    minHeight: 52,
    paddingHorizontal: 14,
  },
  fieldPrefix: {
    color: colors.muted,
    fontSize: 14,
  },
  schoolInput: {
    color: colors.ink,
    flex: 1,
    fontSize: 14,
    minWidth: 40,
    paddingVertical: 13,
  },
  errorText: {
    color: colors.danger,
    fontSize: 12,
    marginTop: 8,
  },
  primaryButton: {
    alignItems: 'center',
    backgroundColor: colors.dark,
    borderRadius: 14,
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 18,
    minHeight: 52,
    paddingHorizontal: 18,
  },
  buttonPressed: {
    opacity: 0.86,
    transform: [{ scale: 0.99 }],
  },
  primaryButtonText: {
    color: colors.surface,
    fontSize: 14,
    fontWeight: '600',
  },
  buttonArrow: {
    color: colors.surface,
    fontSize: 19,
    marginLeft: 10,
  },
  signInFootnote: {
    color: colors.subtle,
    fontSize: 11,
    marginTop: 18,
    textAlign: 'center',
  },
  privacyNote: {
    color: colors.muted,
    fontSize: 11,
    lineHeight: 18,
    marginTop: 18,
    textAlign: 'center',
  },
  footer: {
    alignItems: 'center',
    borderTopColor: 'rgba(30,34,40,0.06)',
    borderTopWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingBottom: 24,
    paddingTop: 18,
  },
  footerText: {
    color: colors.subtle,
    fontSize: 11,
  },
});
