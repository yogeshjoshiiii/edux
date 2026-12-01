import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import {
  loadRegistrationPlans,
  SchoolRegistrationRequestError,
  submitSchoolRegistration,
  type RegistrationPlan,
  type SchoolRegistrationInput,
} from '@/src/api/school-registration';
import { Brand } from '@/src/ui/Brand';
import { GlassCard } from '@/src/ui/GlassCard';
import { colors } from '@/src/ui/theme';

const initialForm: SchoolRegistrationInput = {
  schoolName: '',
  schoolType: 'SCHOOL',
  officialWebsite: '',
  schoolEmail: '',
  contactNumber: '',
  address: '',
  country: 'Nepal',
  provinceState: '',
  city: '',
  administratorName: '',
  administratorEmail: '',
  administratorPhone: '',
  requestedPlanCode: '',
  additionalInformation: '',
};

const fieldGroups: {
  title: string;
  description: string;
  fields: {
  key: keyof SchoolRegistrationInput;
  label: string;
  keyboard?: 'default' | 'email-address' | 'phone-pad' | 'url';
  multiline?: boolean;
  }[];
}[] = [
  {
    title: 'About your school',
    description: 'Tell us how to identify and contact your institution.',
    fields: [
      { key: 'schoolName', label: 'School or college name' },
      { key: 'officialWebsite', label: 'Official website (optional)', keyboard: 'url' },
      { key: 'schoolEmail', label: 'Official school email', keyboard: 'email-address' },
      { key: 'contactNumber', label: 'School contact number', keyboard: 'phone-pad' },
    ],
  },
  {
    title: 'School location',
    description: 'Add the address that should appear in your school profile.',
    fields: [
      { key: 'address', label: 'Street address', multiline: true },
      { key: 'country', label: 'Country' },
      { key: 'provinceState', label: 'Province or state' },
      { key: 'city', label: 'City' },
    ],
  },
  {
    title: 'School administrator',
    description: 'We will send verification and account setup instructions to this person.',
    fields: [
      { key: 'administratorName', label: 'Administrator full name' },
      { key: 'administratorEmail', label: 'Administrator email', keyboard: 'email-address' },
      { key: 'administratorPhone', label: 'Administrator phone', keyboard: 'phone-pad' },
      { key: 'additionalInformation', label: 'Additional information (optional)', multiline: true },
    ],
  },
];

const fieldLimits: Partial<
  Record<keyof SchoolRegistrationInput, { min: number; max: number }>
> = {
  schoolName: { min: 2, max: 160 },
  officialWebsite: { min: 1, max: 255 },
  schoolEmail: { min: 1, max: 254 },
  contactNumber: { min: 6, max: 32 },
  address: { min: 3, max: 500 },
  country: { min: 2, max: 64 },
  provinceState: { min: 2, max: 120 },
  city: { min: 2, max: 120 },
  administratorName: { min: 2, max: 160 },
  administratorEmail: { min: 1, max: 254 },
  administratorPhone: { min: 6, max: 32 },
  additionalInformation: { min: 0, max: 2000 },
};

export default function RegisterSchoolScreen() {
  const { width } = useWindowDimensions();
  const [form, setForm] = useState(initialForm);
  const [plans, setPlans] = useState<RegistrationPlan[]>([]);
  const [loadingPlans, setLoadingPlans] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<keyof SchoolRegistrationInput, string>>
  >({});
  const [step, setStep] = useState(0);

  useEffect(() => {
    let active = true;
    loadRegistrationPlans()
      .then((result) => {
        if (active) {
          setPlans(result);
          setForm((current) => ({
            ...current,
            requestedPlanCode: current.requestedPlanCode || result[0]?.code || '',
          }));
        }
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : 'Unable to load subscription packages.',
          );
        }
      })
      .finally(() => {
        if (active) setLoadingPlans(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function submit() {
    if (!validateStep(2)) return;
    if (!plans.some((plan) => plan.code === form.requestedPlanCode)) {
      setError('Choose an active package before submitting your school request.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const result = await submitSchoolRegistration({
        ...form,
        schoolName: form.schoolName.trim(),
        officialWebsite: form.officialWebsite?.trim() ?? '',
        schoolEmail: form.schoolEmail.trim(),
        contactNumber: form.contactNumber.trim(),
        address: form.address.trim(),
        country: form.country.trim(),
        provinceState: form.provinceState.trim(),
        city: form.city.trim(),
        administratorName: form.administratorName.trim(),
        administratorEmail: form.administratorEmail.trim(),
        administratorPhone: form.administratorPhone.trim(),
        additionalInformation: form.additionalInformation.trim(),
      });
      router.replace({
        pathname: '/school-registration-status',
        params: { registrationId: result.registrationId },
      });
    } catch (requestError) {
      if (
        requestError instanceof SchoolRegistrationRequestError &&
        requestError.registrationId
      ) {
        router.replace({
          pathname: '/school-registration-status',
          params: {
            registrationId: requestError.registrationId,
            administratorEmail: form.administratorEmail.trim(),
            emailDeliveryFailed: 'true',
          },
        });
        return;
      }
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Unable to submit your school registration.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  function updateField(key: keyof SchoolRegistrationInput, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
    setFieldErrors((current) => ({ ...current, [key]: undefined }));
    setError('');
  }

  function validateStep(stepIndex: number): boolean {
    const requiredFields: Partial<Record<keyof SchoolRegistrationInput, string>> = {
      schoolName: 'School name',
      schoolEmail: 'School email',
      contactNumber: 'School contact number',
      address: 'Street address',
      country: 'Country',
      provinceState: 'Province or state',
      city: 'City',
      administratorName: 'Administrator name',
      administratorEmail: 'Administrator email',
      administratorPhone: 'Administrator phone',
    };
    const nextErrors: Partial<Record<keyof SchoolRegistrationInput, string>> = {};
    for (const field of fieldGroups[stepIndex].fields) {
      const value = String(form[field.key] ?? '').trim();
      const label = requiredFields[field.key];
      const limits = fieldLimits[field.key];
      if (label && !value) {
        nextErrors[field.key] = `${label} is required.`;
      } else if (value && limits && value.length < limits.min) {
        nextErrors[field.key] = `Enter at least ${limits.min} characters.`;
      } else if (value && limits && value.length > limits.max) {
        nextErrors[field.key] = `Use no more than ${limits.max} characters.`;
      } else if (
        ['schoolEmail', 'administratorEmail'].includes(field.key) &&
        value &&
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
      ) {
        nextErrors[field.key] = 'Enter a valid email address.';
      } else if (
        ['contactNumber', 'administratorPhone'].includes(field.key) &&
        value &&
        (!/^[+()\d.\-\s]+$/.test(value) ||
          value.replace(/\D/g, '').length < 6)
      ) {
        nextErrors[field.key] =
          'Enter at least 6 digits, using only spaces and + ( ) . - as separators.';
      } else if (field.key === 'officialWebsite' && value) {
        try {
          const website = new URL(value);
          if (!['http:', 'https:'].includes(website.protocol)) {
            nextErrors[field.key] = 'Use a website address starting with http:// or https://.';
          }
        } catch {
          nextErrors[field.key] = 'Enter a valid website address, including https://.';
        }
      }
    }
    setFieldErrors((current) => ({ ...current, ...nextErrors }));
    return Object.keys(nextErrors).length === 0;
  }

  function continueToNextStep(): void {
    if (validateStep(step)) {
      setError('');
      setStep((current) => Math.min(current + 1, fieldGroups.length - 1));
    }
  }

  return (
    <ScrollView
      contentContainerStyle={styles.scrollContent}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.page}>
        <View style={styles.header}>
          <Brand compact />
          <Pressable onPress={() => router.replace('/')}>
            <Text style={styles.back}>Back to EDUX</Text>
          </Pressable>
        </View>

        <Animated.View entering={FadeIn.duration(450)}>
        <GlassCard style={styles.card}>
          <Text style={styles.eyebrow}>JOIN THE EDUX PLATFORM</Text>
          <Text style={styles.title}>Register your school</Text>
          <Text style={styles.description}>
            A quick three-step setup. We verify the administrator email before
            platform review and school activation.
          </Text>

          <View style={styles.progressRow}>
            {fieldGroups.map((group, index) => (
              <Pressable
                key={group.title}
                accessibilityRole="button"
                disabled={index > step}
                onPress={() => setStep(index)}
                style={styles.progressItem}
              >
                <View style={[styles.progressNumber, index <= step && styles.progressNumberActive]}>
                  <Text style={[styles.progressNumberText, index <= step && styles.progressNumberTextActive]}>
                    {index < step ? '✓' : index + 1}
                  </Text>
                </View>
                <Text style={[styles.progressLabel, index === step && styles.progressLabelActive]}>
                  {group.title}
                </Text>
              </Pressable>
            ))}
          </View>

          <Animated.View key={step} entering={FadeInDown.duration(320)}>
            <Text style={styles.stepTitle}>{fieldGroups[step].title}</Text>
            <Text style={styles.stepDescription}>{fieldGroups[step].description}</Text>

            {step === 0 ? (
              <>
                <Text style={styles.label}>Type of institution</Text>
                <View style={styles.typeRow}>
                  {(['SCHOOL', 'COLLEGE', 'UNIVERSITY', 'OTHER'] as const).map((type) => (
                    <Pressable
                      key={type}
                      accessibilityRole="button"
                      onPress={() => updateField('schoolType', type)}
                      style={[
                        styles.typeButton,
                        form.schoolType === type && styles.typeButtonActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.typeButtonText,
                          form.schoolType === type && styles.typeButtonTextActive,
                        ]}
                      >
                        {type === 'OTHER' ? 'Other' : type.toLowerCase()}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </>
            ) : null}

            {fieldGroups[step].fields.map((field) => (
              <View key={field.key}>
                <Text style={styles.label}>{field.label}</Text>
                <TextInput
                  accessibilityLabel={field.label}
                  autoCapitalize={field.keyboard === 'email-address' || field.keyboard === 'url' ? 'none' : 'sentences'}
                  autoComplete={
                    field.keyboard === 'email-address'
                      ? 'email'
                      : field.keyboard === 'phone-pad'
                        ? 'tel'
                        : 'off'
                  }
                  autoCorrect={field.keyboard !== 'email-address' && field.keyboard !== 'url'}
                  keyboardType={field.keyboard ?? 'default'}
                  maxLength={fieldLimits[field.key]?.max}
                  multiline={field.multiline}
                  onChangeText={(value) => updateField(field.key, value)}
                  placeholder={field.label}
                  placeholderTextColor={colors.subtle}
                  style={[
                    styles.input,
                    field.multiline && styles.multiline,
                    fieldErrors[field.key] && styles.inputInvalid,
                  ]}
                  value={String(form[field.key] ?? '')}
                />
                {fieldErrors[field.key] ? (
                  <Text accessibilityRole="alert" style={styles.fieldError}>
                    {fieldErrors[field.key]}
                  </Text>
                ) : null}
              </View>
            ))}

            {step === 2 ? (
              <>
                <Text style={styles.label}>Choose a subscription package</Text>
                <Text style={styles.stepDescription}>
                  Your school starts with a trial. The platform team can adjust package limits later.
                </Text>
                {loadingPlans ? (
                  <ActivityIndicator color={colors.dark} style={styles.planLoader} />
                ) : plans.length ? (
                  <View style={[styles.plans, width >= 720 && styles.plansWide]}>
                    {plans.map((plan) => (
                <Pressable
                  key={plan.code}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: form.requestedPlanCode === plan.code }}
                  onPress={() => updateField('requestedPlanCode', plan.code)}
                  style={[
                    styles.planCard,
                    form.requestedPlanCode === plan.code && styles.planCardActive,
                  ]}
                >
                  <Text style={styles.planName}>{plan.name}</Text>
                  <Text style={styles.planPrice}>
                    {new Intl.NumberFormat('en', {
                      style: 'currency',
                      currency: plan.currency,
                    }).format(plan.pricePaisa / 100)}
                    {' / '}
                    {plan.billingMonths} month{plan.billingMonths === 1 ? '' : 's'}
                  </Text>
                  <Text style={styles.planHint}>Selected plans are reviewed before activation.</Text>
                </Pressable>
              ))}
                  </View>
                ) : (
                  <View style={styles.emptyPlans}>
                    <Text style={styles.planError}>School registration is temporarily unavailable.</Text>
                    <Text style={styles.planHelp}>
                      There are no active packages right now. Please try again later or contact EDUX support.
                    </Text>
                  </View>
                )}
              </>
            ) : null}
          </Animated.View>

          {error ? (
            <Text accessibilityRole="alert" style={styles.error}>
              {error}
            </Text>
          ) : null}
          <View style={styles.navigationRow}>
            {step > 0 ? (
              <Pressable
                accessibilityRole="button"
                disabled={submitting}
                onPress={() => setStep((current) => Math.max(current - 1, 0))}
                style={styles.backButton}
              >
                <Text style={styles.backButtonText}>Back</Text>
              </Pressable>
            ) : null}
            {step < fieldGroups.length - 1 ? (
              <Pressable
                accessibilityRole="button"
                onPress={continueToNextStep}
                style={[styles.submitButton, styles.nextButton]}
              >
                <Text style={styles.submitText}>Continue</Text>
                <Text style={styles.buttonArrow}>→</Text>
              </Pressable>
            ) : (
              <Pressable
                accessibilityRole="button"
                disabled={submitting || loadingPlans || plans.length === 0 || !form.requestedPlanCode}
                onPress={() => void submit()}
                style={[
                  styles.submitButton,
                  (submitting || loadingPlans || plans.length === 0 || !form.requestedPlanCode) &&
                    styles.disabled,
                ]}
              >
                {submitting ? (
                  <ActivityIndicator color={colors.surface} />
                ) : (
                  <Text style={styles.submitText}>Submit registration</Text>
                )}
              </Pressable>
            )}
          </View>
          <Text style={styles.footnote}>
            Secure review · Your account is not activated until email verification and platform approval.
          </Text>
        </GlassCard>
        </Animated.View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    backgroundColor: colors.canvas,
    flexGrow: 1,
    paddingBottom: 40,
  },
  page: {
    alignSelf: 'center',
    maxWidth: 820,
    paddingHorizontal: 22,
    width: '100%',
  },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    minHeight: 78,
  },
  back: { color: colors.muted, fontSize: 13, padding: 8 },
  card: { padding: 28 },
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
    marginTop: 8,
  },
  description: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 20,
    marginBottom: 18,
    marginTop: 8,
  },
  progressRow: {
    borderBottomColor: colors.line,
    borderBottomWidth: 1,
    flexDirection: 'row',
    gap: 12,
    justifyContent: 'space-between',
    marginBottom: 8,
    paddingBottom: 18,
  },
  progressItem: { alignItems: 'center', flex: 1, gap: 7 },
  progressNumber: {
    alignItems: 'center',
    backgroundColor: colors.surfaceMuted,
    borderColor: colors.line,
    borderRadius: 16,
    borderWidth: 1,
    height: 32,
    justifyContent: 'center',
    width: 32,
  },
  progressNumberActive: { backgroundColor: colors.dark, borderColor: colors.dark },
  progressNumberText: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  progressNumberTextActive: { color: colors.surface },
  progressLabel: { color: colors.subtle, fontSize: 10, textAlign: 'center' },
  progressLabelActive: { color: colors.ink, fontWeight: '700' },
  stepTitle: { color: colors.ink, fontSize: 20, fontWeight: '700', marginTop: 17 },
  stepDescription: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 5 },
  label: {
    color: colors.ink,
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 7,
    marginTop: 14,
  },
  typeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  typeButton: {
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  typeButtonActive: { backgroundColor: colors.dark, borderColor: colors.dark },
  typeButtonText: { color: colors.muted, fontSize: 12, textTransform: 'capitalize' },
  typeButtonTextActive: { color: colors.surface, fontWeight: '600' },
  input: {
    backgroundColor: colors.surfaceMuted,
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    color: colors.ink,
    fontSize: 13,
    minHeight: 48,
    paddingHorizontal: 13,
    paddingVertical: 11,
  },
  inputInvalid: { borderColor: colors.danger },
  fieldError: { color: colors.danger, fontSize: 11, marginTop: 5 },
  multiline: { minHeight: 88, textAlignVertical: 'top' },
  plans: { gap: 9 },
  plansWide: { flexDirection: 'row', flexWrap: 'wrap' },
  planLoader: { marginVertical: 18 },
  planCard: {
    backgroundColor: colors.surfaceMuted,
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    flexBasis: 220,
    flexGrow: 1,
    padding: 14,
  },
  planCardActive: { borderColor: colors.dark, borderWidth: 2 },
  planName: { color: colors.ink, fontSize: 14, fontWeight: '700' },
  planPrice: { color: colors.muted, fontSize: 12, marginTop: 5 },
  planHint: { color: colors.subtle, fontSize: 10, lineHeight: 15, marginTop: 8 },
  emptyPlans: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: 12,
    marginTop: 10,
    padding: 14,
  },
  planHelp: { color: colors.muted, fontSize: 11, lineHeight: 17, marginTop: 5 },
  planError: { color: colors.warning, fontSize: 12, lineHeight: 18 },
  error: {
    backgroundColor: colors.dangerSoft,
    borderRadius: 12,
    color: colors.danger,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 16,
    padding: 12,
  },
  submitButton: {
    alignItems: 'center',
    backgroundColor: colors.dark,
    borderRadius: 13,
    justifyContent: 'center',
    marginTop: 20,
    minHeight: 50,
  },
  navigationRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
  },
  nextButton: { flex: 1, marginTop: 0 },
  backButton: {
    alignItems: 'center',
    borderColor: colors.line,
    borderRadius: 13,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 50,
    minWidth: 90,
    paddingHorizontal: 18,
  },
  backButtonText: { color: colors.ink, fontSize: 13, fontWeight: '600' },
  buttonArrow: { color: colors.surface, fontSize: 18, marginLeft: 9 },
  submitText: { color: colors.surface, fontSize: 13, fontWeight: '700' },
  disabled: { opacity: 0.55 },
  footnote: {
    color: colors.subtle,
    fontSize: 11,
    lineHeight: 17,
    marginTop: 16,
    textAlign: 'center',
  },
});
