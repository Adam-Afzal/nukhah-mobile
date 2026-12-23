// app/(auth)/edit-profile.tsx
import HierarchicalEthnicityPicker from '@/components/HierarchicalEthnicityPicker';
import SearchablePicker from '@/components/searchablePicker';
import { validateDateOfBirth } from '@/lib/dateOfBirth';
import { updateBrotherEmbedding, updateSisterEmbedding } from '@/lib/embeddingService';
import { supabase } from '@/lib/supabase';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

type AccountType = 'brother' | 'sister';

interface ProfileData {
  username: string;
  build: string;
  ethnicity: string;
  occupation: string;
  marital_status: string;
  children: boolean;
  disabilities: string;
  hobbies_and_interests: string;
  personality: string;
  open_to_hijrah: boolean;
  willing_to_relocate: boolean;
  living_arrangements: string;
  preferred_ethnicity: string[];
  other_spouse_criteria: string;
  dealbreakers: string;
  prayer_consistency: string;
  aqeedah: string;
  date_of_birth: string;
  // Brother-specific
  beard_commitment?: string;
  // Sister-specific
  open_to_polygyny?: boolean;
  applied_by_wali?: boolean;
  wali_name?: string;
  wali_relationship?: string;
  wali_phone?: string;
  wali_email?: string;
  wali_preferred_contact?: string;
}

const BROTHER_BUILD_OPTIONS = [
  { label: 'Select build', value: '' },
  { label: 'Lean', value: 'lean' },
  { label: 'Muscular', value: 'muscular' },
  { label: 'Bulky', value: 'bulky' },
  { label: 'Heavyset', value: 'heavyset' },
  { label: 'Average', value: 'average' },
];

const SISTER_BUILD_OPTIONS = [
  { label: 'Select build', value: '' },
  { label: 'Athletic', value: 'athletic' },
  { label: 'Curvaceous', value: 'curvaceous' },
  { label: 'Curvy Athletic', value: 'curvy_athletic' },
  { label: 'Hourglass', value: 'hourglass' },
  { label: 'Heavyset', value: 'heavyset' },
  { label: 'Average', value: 'average' },
];

const BROTHER_MARITAL_OPTIONS = [
  { label: 'Select status', value: '' },
  { label: 'Never Married', value: 'never_married' },
  { label: 'Married', value: 'married' },
  { label: 'Divorced', value: 'divorced' },
  { label: 'Widowed', value: 'widowed' },
];

const SISTER_MARITAL_OPTIONS = [
  { label: 'Select status', value: '' },
  { label: 'Never Married', value: 'never_married' },
  { label: 'Divorced', value: 'divorced' },
  { label: 'Widowed', value: 'widowed' },
];

const BEARD_COMMITMENT_OPTIONS = [
  { label: 'Select beard commitment', value: '' },
  { label: 'Full Beard', value: 'full_beard' },
  { label: 'Trimmed Beard', value: 'trimmed_beard' },
  { label: 'Mustache Only', value: 'mustache_only' },
  { label: 'Clean Shaven', value: 'clean_shaven' },
];

const PRAYER_CONSISTENCY_OPTIONS = [
  { label: 'Select prayer consistency', value: '' },
  { label: '5x a Day', value: '5x_daily' },
  { label: 'As Much as Possible', value: 'as_much_as_possible' },
  { label: 'Never', value: 'never' },
];

const AQEEDAH_OPTIONS = [
  { label: 'Select aqeedah', value: '' },
  { label: 'Salafi/Ahlul Hadith', value: 'salafi_ahlul_hadith' },
  { label: 'Other', value: 'other' },
];

const WALI_PREFERRED_CONTACT_OPTIONS = [
  { label: 'Select preferred contact', value: '' },
  { label: 'Phone', value: 'phone' },
  { label: 'Email', value: 'email' },
  { label: 'WhatsApp', value: 'whatsapp' },
];

const LIVING_ARRANGEMENTS_OPTIONS = [
  { label: 'Select living arrangements', value: '' },
  { label: 'Own Property (No Mortgage)', value: 'own_property_no_mortgage' },
  { label: 'Own Property (With Mortgage)', value: 'own_property_with_mortgage' },
  { label: 'Renting', value: 'renting' },
  { label: 'With Family', value: 'with_family' },
  { label: 'Flexible', value: 'flexible' },
];

// Native <Picker> renders unreliably on Android — see docs/adr/0004 — so
// these options feed SearchablePicker's trigger+modal instead.
const getOptionLabel = (options: { label: string; value: string }[], value: string) =>
  options.find(o => o.value === value)?.label ?? '';

export default function EditProfileScreen() {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [accountType, setAccountType] = useState<AccountType | null>(null);
  const [profileId, setProfileId] = useState<string | null>(null);
  const [originalUsername, setOriginalUsername] = useState('');
  const [isCheckingUsername, setIsCheckingUsername] = useState(false);
  const [usernameError, setUsernameError] = useState('');
  const [ethnicityPickerVisible, setEthnicityPickerVisible] = useState(false);
  const [preferredEthnicityPickerVisible, setPreferredEthnicityPickerVisible] = useState(false);
  const [buildPickerVisible, setBuildPickerVisible] = useState(false);
  const [maritalStatusPickerVisible, setMaritalStatusPickerVisible] = useState(false);
  const [beardCommitmentPickerVisible, setBeardCommitmentPickerVisible] = useState(false);
  const [prayerConsistencyPickerVisible, setPrayerConsistencyPickerVisible] = useState(false);
  const [aqeedahPickerVisible, setAqeedahPickerVisible] = useState(false);
  const [waliPreferredContactPickerVisible, setWaliPreferredContactPickerVisible] = useState(false);
  const [livingArrangementsPickerVisible, setLivingArrangementsPickerVisible] = useState(false);
  const [waliReviewStatus, setWaliReviewStatus] = useState<'pending' | 'approved' | 'rejected' | null>(null);
  const [waliRejectReason, setWaliRejectReason] = useState('');
  // True only for accounts from before date_of_birth was reliably captured
  // (old iOS Application-era sign-ups, or web's old unvalidated Profile
  // Setup) — see CONTEXT.md's "Sign-Up Prefill" entry. Normal accounts
  // already have this set at Profile Setup and never see this field here.
  const [dobMissing, setDobMissing] = useState(false);
  const [dobError, setDobError] = useState('');

  const [formData, setFormData] = useState<ProfileData>({
    username: '',
    build: '',
    ethnicity: '',
    occupation: '',
    marital_status: '',
    children: false,
    disabilities: '',
    hobbies_and_interests: '',
    personality: '',
    open_to_hijrah: false,
    willing_to_relocate: false,
    living_arrangements: '',
    preferred_ethnicity: [],
    other_spouse_criteria: '',
    dealbreakers: '',
    prayer_consistency: '',
    date_of_birth: '',
    aqeedah: '',
    beard_commitment: '',
    open_to_polygyny: false,
  });

  useEffect(() => {
    loadProfile();
  }, []);

  const loadProfile = async () => {
    setIsLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        Alert.alert('Error', 'Not authenticated');
        router.back();
        return;
      }

      // Check if brother
      const { data: brotherData } = await supabase
        .from('brother')
        .select('*')
        .eq('user_id', user.id)
        .single();

      if (brotherData) {
        setAccountType('brother');
        setProfileId(brotherData.id);
        setOriginalUsername(brotherData.username || '');
        setFormData({
          username: brotherData.username || '',
          build: brotherData.build || '',
          ethnicity: brotherData.ethnicity || '',
          occupation: brotherData.occupation || '',
          marital_status: brotherData.marital_status || '',
          children: brotherData.children || false,
          disabilities: brotherData.disabilities || '',
          hobbies_and_interests: brotherData.hobbies_and_interests || '',
          personality: brotherData.personality || '',
          open_to_hijrah: brotherData.open_to_hijrah || false,
          willing_to_relocate: brotherData.willing_to_relocate || false,
          living_arrangements: brotherData.living_arrangements || '',
          preferred_ethnicity: brotherData.preferred_ethnicity || [],
          other_spouse_criteria: brotherData.other_spouse_criteria || '',
          dealbreakers: brotherData.dealbreakers || '',
          prayer_consistency: brotherData.prayer_consistency || '',
          aqeedah: brotherData.aqeedah || '',
          date_of_birth: brotherData.date_of_birth || '',
          beard_commitment: brotherData.beard_commitment || '',
        });
        setDobMissing(!brotherData.date_of_birth);
        setIsLoading(false);
        return;
      }

      // Check if sister
      const { data: sisterData } = await supabase
        .from('sister')
        .select('*')
        .eq('user_id', user.id)
        .single();

      if (sisterData) {
        setAccountType('sister');
        setProfileId(sisterData.id);
        setOriginalUsername(sisterData.username || '');
        setFormData({
          username: sisterData.username || '',
          build: sisterData.build || '',
          ethnicity: sisterData.ethnicity || '',
          occupation: sisterData.occupation || '',
          marital_status: sisterData.marital_status || '',
          children: sisterData.children || false,
          disabilities: sisterData.disabilities || '',
          hobbies_and_interests: sisterData.hobbies_and_interests || '',
          personality: sisterData.personality || '',
          open_to_hijrah: sisterData.open_to_hijrah || false,
          willing_to_relocate: sisterData.willing_to_relocate || false,
          living_arrangements: sisterData.living_arrangements || '',
          preferred_ethnicity: sisterData.preferred_ethnicity || [],
          other_spouse_criteria: sisterData.other_spouse_criteria || '',
          dealbreakers: sisterData.dealbreakers || '',
          prayer_consistency: sisterData.prayer_consistency || '',
          aqeedah: sisterData.aqeedah || '',
          date_of_birth: sisterData.date_of_birth || '',
          open_to_polygyny: sisterData.open_to_polygyny || false,
          applied_by_wali: sisterData.applied_by_wali || false,
          wali_name: sisterData.wali_name || '',
          wali_relationship: sisterData.wali_relationship || '',
          wali_phone: sisterData.wali_phone || '',
          wali_email: sisterData.wali_email || '',
          wali_preferred_contact: sisterData.wali_preferred_contact || '',
        });
        setDobMissing(!sisterData.date_of_birth);
        setWaliReviewStatus(sisterData.wali_review_status || null);
        setWaliRejectReason(sisterData.wali_reject_reason || '');
      }
    } catch (error) {
      console.error('Error loading profile:', error);
      Alert.alert('Error', 'Failed to load profile');
    } finally {
      setIsLoading(false);
    }
  };

  const checkUsernameAvailability = async (username: string): Promise<boolean> => {
    if (username === originalUsername) {
      return true;
    }

    const { data: brotherData } = await supabase
      .from('brother')
      .select('id')
      .eq('username', username)
      .maybeSingle();

    if (brotherData) return false;

    const { data: sisterData } = await supabase
      .from('sister')
      .select('id')
      .eq('username', username)
      .maybeSingle();

    return !sisterData;
  };

  const handleUsernameChange = async (username: string) => {
    const cleanedUsername = username.toLowerCase().replace(/[^a-z0-9_-]/g, '');
    setFormData({ ...formData, username: cleanedUsername });
    setUsernameError('');

    if (cleanedUsername.length < 3) {
      setUsernameError('Username must be at least 3 characters');
      return;
    }

    if (cleanedUsername !== originalUsername) {
      setIsCheckingUsername(true);
      const isAvailable = await checkUsernameAvailability(cleanedUsername);
      setIsCheckingUsername(false);

      if (!isAvailable) {
        setUsernameError('Username is already taken');
      }
    }
  };

  const handleSave = async () => {
    if (!formData.username.trim()) {
      Alert.alert('Validation Error', 'Username is required');
      return;
    }

    if (usernameError) {
      Alert.alert('Validation Error', usernameError);
      return;
    }

    if (!formData.build) {
      Alert.alert('Validation Error', 'Build is required');
      return;
    }

    if (!formData.ethnicity) {
      Alert.alert('Validation Error', 'Ethnicity is required');
      return;
    }

    if (!formData.marital_status) {
      Alert.alert('Validation Error', 'Marital status is required');
      return;
    }

    if (!formData.aqeedah) {
      Alert.alert('Validation Error', 'Aqeedah is required');
      return;
    }

    if (dobMissing) {
      const dobValidationError = validateDateOfBirth(formData.date_of_birth);
      if (dobValidationError) {
        setDobError(dobValidationError);
        Alert.alert('Validation Error', dobValidationError === 'Required'
          ? 'Please enter your date of birth (YYYY-MM-DD)'
          : dobValidationError);
        return;
      }
      setDobError('');
    }

    if (!formData.personality.trim()) {
      Alert.alert('Validation Error', 'Personality is required');
      return;
    }

    setIsSaving(true);
    try {
      if (!profileId || !accountType) {
        throw new Error('Profile not loaded');
      }

      const table = accountType === 'brother' ? 'brother' : 'sister';

      const updateData: Record<string, any> = {
        username: formData.username.trim(),
        build: formData.build,
        ethnicity: formData.ethnicity,
        occupation: formData.occupation.trim(),
        marital_status: formData.marital_status,
        children: formData.children,
        disabilities: formData.disabilities.trim(),
        hobbies_and_interests: formData.hobbies_and_interests.trim(),
        personality: formData.personality.trim(),
        open_to_hijrah: formData.open_to_hijrah,
        willing_to_relocate: formData.willing_to_relocate,
        living_arrangements: formData.living_arrangements.trim(),
        preferred_ethnicity: formData.preferred_ethnicity,
        other_spouse_criteria: formData.other_spouse_criteria.trim(),
        dealbreakers: formData.dealbreakers.trim(),
        prayer_consistency: formData.prayer_consistency,
        aqeedah: formData.aqeedah,
      };

      if (dobMissing) {
        updateData.date_of_birth = formData.date_of_birth;
      }

      if (accountType === 'brother') {
        updateData.beard_commitment = formData.beard_commitment;
      }

      if (accountType === 'sister') {
        updateData.open_to_polygyny = formData.open_to_polygyny;
        updateData.applied_by_wali = formData.applied_by_wali;
        updateData.wali_name = formData.wali_name?.trim() || null;
        updateData.wali_relationship = formData.wali_relationship?.trim() || null;
        updateData.wali_phone = formData.wali_phone?.trim() || null;
        updateData.wali_email = formData.wali_email?.trim() || null;
        updateData.wali_preferred_contact = formData.wali_preferred_contact || null;
      }

      const { error } = await supabase
        .from(table)
        .update(updateData)
        .eq('id', profileId);

      if (error) throw error;

      regenerateEmbedding(profileId, accountType, formData);

      Alert.alert('Success', 'Profile updated successfully', [
        { text: 'OK', onPress: () => router.back() }
      ]);
    } catch (error: any) {
      console.error('Error saving profile:', error);
      Alert.alert('Error', error.message || 'Failed to save profile');
    } finally {
      setIsSaving(false);
    }
  };

  const regenerateEmbedding = async (id: string, type: AccountType, data: ProfileData) => {
    try {
      if (type === 'brother') {
        await updateBrotherEmbedding(id, data);
      } else {
        await updateSisterEmbedding(id, data);
      }
    } catch (error) {
      console.error('Error regenerating embedding:', error);
    }
  };

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#F2CC66" />
      </View>
    );
  }

  const buildOptions = accountType === 'brother' ? BROTHER_BUILD_OPTIONS : SISTER_BUILD_OPTIONS;
  const maritalOptions = accountType === 'brother' ? BROTHER_MARITAL_OPTIONS : SISTER_MARITAL_OPTIONS;

  return (
    <View style={styles.container}>
      <KeyboardAwareScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        bottomOffset={20}
        keyboardShouldPersistTaps="handled"
      >
        {/* Back Button */}
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}
        >
          <Text style={styles.backButtonText}>← Back</Text>
        </TouchableOpacity>

        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Edit Profile</Text>
          <Text style={styles.headerSubtitle}>Update your information</Text>
        </View>

        {/* Username Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Username</Text>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Username *</Text>
            <View style={styles.usernameInputContainer}>
              <TextInput
                style={[
                  styles.input,
                  usernameError ? styles.inputError : null,
                  !usernameError && formData.username !== originalUsername && formData.username.length >= 3 ? styles.inputSuccess : null,
                ]}
                value={formData.username}
                onChangeText={handleUsernameChange}
                placeholder="Enter username"
                placeholderTextColor="#9CA3AF"
                autoCapitalize="none"
              />
              {isCheckingUsername && (
                <ActivityIndicator size="small" color="#F2CC66" style={styles.usernameSpinner} />
              )}
              {!isCheckingUsername && !usernameError && formData.username !== originalUsername && formData.username.length >= 3 && (
                <Text style={styles.usernameCheckmark}>✓</Text>
              )}
            </View>
            {usernameError && (
              <Text style={styles.errorText}>{usernameError}</Text>
            )}
            {!usernameError && !isCheckingUsername && formData.username !== originalUsername && formData.username.length >= 3 && (
              <Text style={styles.successText}>Username is available</Text>
            )}
            <Text style={styles.hint}>Letters, numbers, hyphens, and underscores only</Text>
          </View>

          {dobMissing && (
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Date of Birth *</Text>
              <TextInput
                style={[styles.input, dobError ? styles.inputError : null]}
                value={formData.date_of_birth}
                onChangeText={(text) => { setFormData({ ...formData, date_of_birth: text }); setDobError(''); }}
                placeholder="YYYY-MM-DD"
                placeholderTextColor="#9CA3AF"
                keyboardType="numbers-and-punctuation"
              />
              {dobError ? (
                <Text style={styles.errorText}>{dobError}</Text>
              ) : (
                <Text style={styles.hint}>We couldn&apos;t find this on your account — please enter it</Text>
              )}
            </View>
          )}
        </View>

        {/* Basic Information Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Basic Information</Text>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Build *</Text>
            <TouchableOpacity
              style={styles.pickerTrigger}
              onPress={() => setBuildPickerVisible(true)}
            >
              <Text style={formData.build ? styles.pickerTriggerText : styles.pickerPlaceholder}>
                {getOptionLabel(buildOptions, formData.build) || 'Select build'}
              </Text>
              <Text style={styles.pickerArrow}>›</Text>
            </TouchableOpacity>
          </View>

          <SearchablePicker
            visible={buildPickerVisible}
            onClose={() => setBuildPickerVisible(false)}
            onSelect={(value) => setFormData({ ...formData, build: value })}
            items={buildOptions.filter(o => o.value !== '')}
            title="Select Build"
            placeholder="Search build..."
            selectedValue={formData.build}
          />

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Ethnicity *</Text>
            <TouchableOpacity
              style={styles.pickerTrigger}
              onPress={() => setEthnicityPickerVisible(true)}
            >
              <Text style={formData.ethnicity ? styles.pickerTriggerText : styles.pickerPlaceholder}>
                {formData.ethnicity || 'Select your ethnicity'}
              </Text>
              <Text style={styles.pickerArrow}>›</Text>
            </TouchableOpacity>
          </View>

          <HierarchicalEthnicityPicker
            visible={ethnicityPickerVisible}
            onClose={() => setEthnicityPickerVisible(false)}
            onSelect={(value) => setFormData({ ...formData, ethnicity: value })}
            title="Select Ethnicity"
            selectedValue={formData.ethnicity}
          />

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Occupation</Text>
            <TextInput
              style={styles.input}
              value={formData.occupation}
              onChangeText={(text) => setFormData({ ...formData, occupation: text })}
              placeholder="e.g., Software Engineer, Student"
              placeholderTextColor="#9CA3AF"
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Marital Status *</Text>
            <TouchableOpacity
              style={styles.pickerTrigger}
              onPress={() => setMaritalStatusPickerVisible(true)}
            >
              <Text style={formData.marital_status ? styles.pickerTriggerText : styles.pickerPlaceholder}>
                {getOptionLabel(maritalOptions, formData.marital_status) || 'Select status'}
              </Text>
              <Text style={styles.pickerArrow}>›</Text>
            </TouchableOpacity>
          </View>

          <SearchablePicker
            visible={maritalStatusPickerVisible}
            onClose={() => setMaritalStatusPickerVisible(false)}
            onSelect={(value) => setFormData({ ...formData, marital_status: value })}
            items={maritalOptions.filter(o => o.value !== '')}
            title="Select Marital Status"
            placeholder="Search status..."
            selectedValue={formData.marital_status}
          />

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Prayer Consistency</Text>
            <TouchableOpacity
              style={styles.pickerTrigger}
              onPress={() => setPrayerConsistencyPickerVisible(true)}
            >
              <Text style={formData.prayer_consistency ? styles.pickerTriggerText : styles.pickerPlaceholder}>
                {getOptionLabel(PRAYER_CONSISTENCY_OPTIONS, formData.prayer_consistency) || 'Select prayer consistency'}
              </Text>
              <Text style={styles.pickerArrow}>›</Text>
            </TouchableOpacity>
          </View>

          <SearchablePicker
            visible={prayerConsistencyPickerVisible}
            onClose={() => setPrayerConsistencyPickerVisible(false)}
            onSelect={(value) => setFormData({ ...formData, prayer_consistency: value })}
            items={PRAYER_CONSISTENCY_OPTIONS.filter(o => o.value !== '')}
            title="Select Prayer Consistency"
            placeholder="Search..."
            selectedValue={formData.prayer_consistency}
          />

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Aqeedah *</Text>
            <TouchableOpacity
              style={styles.pickerTrigger}
              onPress={() => setAqeedahPickerVisible(true)}
            >
              <Text style={formData.aqeedah ? styles.pickerTriggerText : styles.pickerPlaceholder}>
                {getOptionLabel(AQEEDAH_OPTIONS, formData.aqeedah) || 'Select aqeedah'}
              </Text>
              <Text style={styles.pickerArrow}>›</Text>
            </TouchableOpacity>
          </View>

          <SearchablePicker
            visible={aqeedahPickerVisible}
            onClose={() => setAqeedahPickerVisible(false)}
            onSelect={(value) => setFormData({ ...formData, aqeedah: value })}
            items={AQEEDAH_OPTIONS.filter(o => o.value !== '')}
            title="Select Aqeedah"
            placeholder="Search..."
            selectedValue={formData.aqeedah}
          />

          {accountType === 'brother' && (
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Beard Commitment</Text>
              <TouchableOpacity
                style={styles.pickerTrigger}
                onPress={() => setBeardCommitmentPickerVisible(true)}
              >
                <Text style={formData.beard_commitment ? styles.pickerTriggerText : styles.pickerPlaceholder}>
                  {getOptionLabel(BEARD_COMMITMENT_OPTIONS, formData.beard_commitment ?? '') || 'Select beard commitment'}
                </Text>
                <Text style={styles.pickerArrow}>›</Text>
              </TouchableOpacity>
            </View>
          )}

          <SearchablePicker
            visible={beardCommitmentPickerVisible}
            onClose={() => setBeardCommitmentPickerVisible(false)}
            onSelect={(value) => setFormData({ ...formData, beard_commitment: value })}
            items={BEARD_COMMITMENT_OPTIONS.filter(o => o.value !== '')}
            title="Select Beard Commitment"
            placeholder="Search..."
            selectedValue={formData.beard_commitment ?? ''}
          />

        </View>

        {/* Personal Details Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Personal Details</Text>

          <View style={styles.switchGroup}>
            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>Do you have children?</Text>
              <Switch
                value={formData.children}
                onValueChange={(value) => setFormData({ ...formData, children: value })}
                trackColor={{ false: '#E7EAF0', true: '#F2CC66' }}
                thumbColor={formData.children ? '#070A12' : '#7B8799'}
              />
            </View>
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Disabilities (if any)</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              value={formData.disabilities}
              onChangeText={(text) => setFormData({ ...formData, disabilities: text })}
              placeholder="Any physical or health conditions to mention"
              placeholderTextColor="#9CA3AF"
              multiline
              numberOfLines={3}
              textAlignVertical="top"
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Hobbies & Interests</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              value={formData.hobbies_and_interests}
              onChangeText={(text) => setFormData({ ...formData, hobbies_and_interests: text })}
              placeholder="What do you enjoy doing in your free time?"
              placeholderTextColor="#9CA3AF"
              multiline
              numberOfLines={3}
              textAlignVertical="top"
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Personality *</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              value={formData.personality}
              onChangeText={(text) => setFormData({ ...formData, personality: text })}
              placeholder="Describe your personality"
              placeholderTextColor="#9CA3AF"
              multiline
              numberOfLines={4}
              textAlignVertical="top"
            />
          </View>
        </View>

        {/* Preferences Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Preferences</Text>

          <View style={styles.switchGroup}>
            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>Open to hijrah?</Text>
              <Switch
                value={formData.open_to_hijrah}
                onValueChange={(value) => setFormData({ ...formData, open_to_hijrah: value })}
                trackColor={{ false: '#E7EAF0', true: '#F2CC66' }}
                thumbColor={formData.open_to_hijrah ? '#070A12' : '#7B8799'}
              />
            </View>
          </View>

          <View style={styles.switchGroup}>
            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>Willing to relocate?</Text>
              <Switch
                value={formData.willing_to_relocate}
                onValueChange={(value) => setFormData({ ...formData, willing_to_relocate: value })}
                trackColor={{ false: '#E7EAF0', true: '#F2CC66' }}
                thumbColor={formData.willing_to_relocate ? '#070A12' : '#7B8799'}
              />
            </View>
          </View>

          {accountType === 'sister' && (
            <View style={styles.switchGroup}>
              <View style={styles.switchRow}>
                <Text style={styles.switchLabel}>Open to polygyny?</Text>
                <Switch
                  value={formData.open_to_polygyny}
                  onValueChange={(value) => setFormData({ ...formData, open_to_polygyny: value })}
                  trackColor={{ false: '#E7EAF0', true: '#F2CC66' }}
                  thumbColor={formData.open_to_polygyny ? '#070A12' : '#7B8799'}
                />
              </View>
            </View>
          )}

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Living Arrangements</Text>
            <TouchableOpacity
              style={styles.pickerTrigger}
              onPress={() => setLivingArrangementsPickerVisible(true)}
            >
              <Text style={formData.living_arrangements ? styles.pickerTriggerText : styles.pickerPlaceholder}>
                {getOptionLabel(LIVING_ARRANGEMENTS_OPTIONS, formData.living_arrangements) || 'Select living arrangements'}
              </Text>
              <Text style={styles.pickerArrow}>›</Text>
            </TouchableOpacity>
          </View>

          <SearchablePicker
            visible={livingArrangementsPickerVisible}
            onClose={() => setLivingArrangementsPickerVisible(false)}
            onSelect={(value) => setFormData({ ...formData, living_arrangements: value })}
            items={LIVING_ARRANGEMENTS_OPTIONS.filter(o => o.value !== '')}
            title="Select Living Arrangements"
            placeholder="Search..."
            selectedValue={formData.living_arrangements}
          />

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Preferred Ethnicity</Text>
            <Text style={styles.hint}>Select "Any" or choose specific ethnicities</Text>

            <TouchableOpacity
              style={[
                styles.radioOption,
                formData.preferred_ethnicity.includes('Any') && styles.radioOptionSelected,
              ]}
              onPress={() => {
                setFormData(prev => ({
                  ...prev,
                  preferred_ethnicity: prev.preferred_ethnicity.includes('Any') ? [] : ['Any']
                }));
              }}
            >
              <View style={styles.radio}>
                {formData.preferred_ethnicity.includes('Any') && <View style={styles.radioInner} />}
              </View>
              <Text style={styles.radioText}>Any Ethnicity</Text>
            </TouchableOpacity>

            {!formData.preferred_ethnicity.includes('Any') && (
              <TouchableOpacity
                style={styles.pickerTrigger}
                onPress={() => setPreferredEthnicityPickerVisible(true)}
              >
                <Text style={formData.preferred_ethnicity.length > 0 ? styles.pickerTriggerText : styles.pickerPlaceholder}>
                  {formData.preferred_ethnicity.length > 0
                    ? `${formData.preferred_ethnicity.length} selected: ${formData.preferred_ethnicity.slice(0, 2).join(', ')}${formData.preferred_ethnicity.length > 2 ? '...' : ''}`
                    : 'Select specific ethnicities'}
                </Text>
                <Text style={styles.pickerArrow}>›</Text>
              </TouchableOpacity>
            )}

            {formData.preferred_ethnicity.includes('Any') && (
              <Text style={styles.hint}>Open to all ethnicities</Text>
            )}
          </View>

          <HierarchicalEthnicityPicker
            visible={preferredEthnicityPickerVisible}
            onClose={() => setPreferredEthnicityPickerVisible(false)}
            onSelect={(value) => {
              setFormData(prev => {
                const isSelected = prev.preferred_ethnicity.includes(value);
                return {
                  ...prev,
                  preferred_ethnicity: isSelected
                    ? prev.preferred_ethnicity.filter(e => e !== value)
                    : [...prev.preferred_ethnicity, value]
                };
              });
            }}
            title="Select Preferred Ethnicities"
            selectedValue={formData.preferred_ethnicity}
            multiSelect={true}
          />

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Other Spouse Criteria</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              value={formData.other_spouse_criteria}
              onChangeText={(text) => setFormData({ ...formData, other_spouse_criteria: text })}
              placeholder="What else are you looking for in a spouse?"
              placeholderTextColor="#9CA3AF"
              multiline
              numberOfLines={4}
              textAlignVertical="top"
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Dealbreakers</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              value={formData.dealbreakers}
              onChangeText={(text) => setFormData({ ...formData, dealbreakers: text })}
              placeholder="What are your non-negotiables?"
              placeholderTextColor="#9CA3AF"
              multiline
              numberOfLines={4}
              textAlignVertical="top"
            />
          </View>
        </View>

        {accountType === 'sister' && (
          <View style={styles.section}>
            <View style={styles.waliHeaderRow}>
              <Text style={styles.sectionTitle}>Wali Details</Text>
              {waliReviewStatus && (
                <View style={[
                  styles.waliBadge,
                  waliReviewStatus === 'approved' && styles.waliBadgeApproved,
                  waliReviewStatus === 'rejected' && styles.waliBadgeRejected,
                  waliReviewStatus === 'pending' && styles.waliBadgePending,
                ]}>
                  <Text style={styles.waliBadgeText}>{waliReviewStatus}</Text>
                </View>
              )}
            </View>
            <Text style={styles.hint}>
              You won't be able to express or accept interest until this is approved by an admin.
            </Text>

            {waliReviewStatus === 'rejected' && waliRejectReason && (
              <View style={styles.waliRejectBox}>
                <Text style={styles.waliRejectText}>Not approved: {waliRejectReason}</Text>
              </View>
            )}

            <View style={styles.switchGroup}>
              <View style={styles.switchRow}>
                <Text style={styles.switchLabel}>Is your wali completing this on your behalf?</Text>
                <Switch
                  value={formData.applied_by_wali}
                  onValueChange={(value) => setFormData({ ...formData, applied_by_wali: value })}
                  trackColor={{ false: '#E7EAF0', true: '#F2CC66' }}
                  thumbColor={formData.applied_by_wali ? '#070A12' : '#7B8799'}
                />
              </View>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Wali Name</Text>
              <TextInput
                style={styles.input}
                value={formData.wali_name}
                onChangeText={(text) => setFormData({ ...formData, wali_name: text })}
                placeholder="Full name of your wali"
                placeholderTextColor="#9CA3AF"
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Relationship to Wali</Text>
              <TextInput
                style={styles.input}
                value={formData.wali_relationship}
                onChangeText={(text) => setFormData({ ...formData, wali_relationship: text })}
                placeholder="e.g. Father, Brother, Uncle"
                placeholderTextColor="#9CA3AF"
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Wali Phone</Text>
              <TextInput
                style={styles.input}
                value={formData.wali_phone}
                onChangeText={(text) => setFormData({ ...formData, wali_phone: text })}
                placeholder="Wali's phone number"
                placeholderTextColor="#9CA3AF"
                keyboardType="phone-pad"
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Wali Email</Text>
              <TextInput
                style={styles.input}
                value={formData.wali_email}
                onChangeText={(text) => setFormData({ ...formData, wali_email: text })}
                placeholder="Wali's email"
                placeholderTextColor="#9CA3AF"
                keyboardType="email-address"
                autoCapitalize="none"
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Preferred Contact Method</Text>
              <TouchableOpacity
                style={styles.pickerTrigger}
                onPress={() => setWaliPreferredContactPickerVisible(true)}
              >
                <Text style={formData.wali_preferred_contact ? styles.pickerTriggerText : styles.pickerPlaceholder}>
                  {getOptionLabel(WALI_PREFERRED_CONTACT_OPTIONS, formData.wali_preferred_contact ?? '') || 'Select preferred contact'}
                </Text>
                <Text style={styles.pickerArrow}>›</Text>
              </TouchableOpacity>
            </View>

            <SearchablePicker
              visible={waliPreferredContactPickerVisible}
              onClose={() => setWaliPreferredContactPickerVisible(false)}
              onSelect={(value) => setFormData({ ...formData, wali_preferred_contact: value })}
              items={WALI_PREFERRED_CONTACT_OPTIONS.filter(o => o.value !== '')}
              title="Select Preferred Contact"
              placeholder="Search..."
              selectedValue={formData.wali_preferred_contact ?? ''}
            />
          </View>
        )}

        {/* Save Button */}
        <TouchableOpacity
          style={[styles.saveButton, isSaving && styles.saveButtonDisabled]}
          onPress={handleSave}
          disabled={isSaving}
        >
          <Text style={styles.saveButtonText}>
            {isSaving ? 'Saving...' : 'Save Changes'}
          </Text>
        </TouchableOpacity>

        {/* Cancel Button */}
        <TouchableOpacity
          style={styles.cancelButton}
          onPress={() => router.back()}
          disabled={isSaving}
        >
          <Text style={styles.cancelButtonText}>Cancel</Text>
        </TouchableOpacity>

        <View style={{ height: 40 }} />
      </KeyboardAwareScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F7F8FB',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F7F8FB',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 28,
    paddingTop: 60,
    paddingBottom: 40,
  },
  backButton: {
    marginBottom: 16,
    paddingVertical: 8,
  },
  backButtonText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 16,
    lineHeight: 19,
    color: '#F2CC66',
  },
  header: {
    marginBottom: 24,
  },
  headerTitle: {
    fontFamily: 'PlayfairDisplay_700Bold_Italic',
    fontSize: 32,
    lineHeight: 43,
    color: '#070A12',
    marginBottom: 4,
  },
  headerSubtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    lineHeight: 17,
    color: '#7B8799',
  },
  section: {
    marginBottom: 32,
  },
  sectionTitle: {
    fontFamily: 'PlayfairDisplay_600SemiBold',
    fontSize: 20,
    lineHeight: 27,
    color: '#070A12',
    marginBottom: 16,
  },
  waliHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  waliBadge: {
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: '#FFF3CD',
  },
  waliBadgeApproved: {
    backgroundColor: '#DCF5E3',
  },
  waliBadgeRejected: {
    backgroundColor: '#FBE1E1',
  },
  waliBadgePending: {
    backgroundColor: '#FFF3CD',
  },
  waliBadgeText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
    color: '#070A12',
    textTransform: 'capitalize',
  },
  waliRejectBox: {
    backgroundColor: '#FBE1E1',
    borderRadius: 8,
    padding: 12,
    marginBottom: 16,
  },
  waliRejectText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    lineHeight: 18,
    color: '#7A2020',
  },
  inputGroup: {
    marginBottom: 20,
  },
  label: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14,
    lineHeight: 17,
    color: '#070A12',
    marginBottom: 8,
  },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E7EAF0',
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontFamily: 'Inter_400Regular',
    fontSize: 15,
    lineHeight: 18,
    color: '#070A12',
  },
  inputError: {
    borderColor: '#E03A3A',
  },
  inputSuccess: {
    borderColor: '#17803A',
  },
  textArea: {
    minHeight: 100,
    paddingTop: 12,
  },
  usernameInputContainer: {
    position: 'relative',
  },
  usernameSpinner: {
    position: 'absolute',
    right: 16,
    top: 14,
  },
  usernameCheckmark: {
    position: 'absolute',
    right: 16,
    top: 12,
    fontSize: 20,
    color: '#17803A',
  },
  hint: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    lineHeight: 15,
    color: '#7B8799',
    marginTop: 4,
    fontStyle: 'italic',
  },
  errorText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
    lineHeight: 15,
    color: '#E03A3A',
    marginTop: 4,
  },
  successText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
    lineHeight: 15,
    color: '#27AE60',
    marginTop: 4,
  },
  pickerTrigger: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E7EAF0',
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  pickerTriggerText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 15,
    color: '#070A12',
    flex: 1,
  },
  pickerPlaceholder: {
    fontFamily: 'Inter_400Regular',
    fontSize: 15,
    color: '#9CA3AF',
    flex: 1,
  },
  pickerArrow: {
    fontSize: 24,
    color: '#7B8799',
  },
  switchGroup: {
    marginBottom: 16,
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E7EAF0',
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  switchLabel: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14,
    color: '#070A12',
  },
  radioOption: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E7EAF0',
    borderRadius: 8,
    marginBottom: 8,
  },
  radioOptionSelected: {
    backgroundColor: 'rgba(242, 204, 102, 0.1)',
    borderColor: '#F2CC66',
  },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#F2CC66',
    marginRight: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  radioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#F2CC66',
  },
  radioText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    color: '#070A12',
  },
  saveButton: {
    backgroundColor: '#F2CC66',
    borderRadius: 8,
    paddingVertical: 16,
    alignItems: 'center',
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 4,
  },
  saveButtonDisabled: {
    opacity: 0.5,
  },
  saveButtonText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 16,
    lineHeight: 19,
    color: '#070A12',
    fontStyle: 'italic',
  },
  cancelButton: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: '#E7EAF0',
    borderRadius: 8,
    paddingVertical: 16,
    alignItems: 'center',
  },
  cancelButtonText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 16,
    lineHeight: 19,
    color: '#7B8799',
  },
});
