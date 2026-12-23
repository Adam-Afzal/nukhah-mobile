// app/(onboarding)/profile-setup.tsx
import HierarchicalEthnicityPicker from '@/components/HierarchicalEthnicityPicker';
import SearchablePicker from '@/components/searchablePicker';
import { validateDateOfBirth } from '@/lib/dateOfBirth';
import { updateBrotherEmbedding, updateSisterEmbedding } from '@/lib/embeddingService';
import { COUNTRIES } from '@/lib/locationData';
import { queryClient } from '@/lib/queryClient';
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
import Svg, { Path } from 'react-native-svg';

type AccountType = 'brother' | 'sister';
type Section = 'username' | 'basic' | 'personal' | 'preferences';

interface ProfileData {
  // Identity
  username: string;
  first_name: string;
  last_name: string;
  phone: string;
  slug: string;
  date_of_birth: string;
  location_country: string;
  location_city: string;

  // Basic info
  build: string;
  ethnicity: string;
  occupation: string;
  marital_status: string;

  // Personal
  children: boolean;
  disabilities: string;
  hobbies_and_interests: string;
  personality: string;

  // Deen
  prayer_consistency: string;
  aqeedah: string;

  // Preferences
  open_to_hijrah: boolean;
  willing_to_relocate: boolean;
  living_arrangements: string;
  preferred_ethnicity: string[];
  other_spouse_criteria: string;
  dealbreakers: string;

  // Sister-specific
  open_to_polygyny?: boolean;
  hijab_commitment?: string;
  beard_commitment?: string;

  // Wali (sister only, auto-populated from application)
  wali_name?: string;
  wali_relationship?: string;
  wali_phone?: string;
  wali_email?: string;
  wali_preferred_contact?: string;
  applied_by_wali?: boolean;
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

const HIJAB_COMMITMENT_OPTIONS = [
  { label: 'Select hijab commitment', value: '' },
  { label: 'Niqab', value: 'niqab' },
  { label: 'Hijab', value: 'hijab' },
  { label: 'Open Hair', value: 'open_hair' },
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

export default function ProfileSetup() {
  const router = useRouter();
  const [accountType, setAccountType] = useState<AccountType | null>(null);
  const [currentSection, setCurrentSection] = useState<Section>('username');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isCheckingUsername, setIsCheckingUsername] = useState(false);
  const [usernameAvailable, setUsernameAvailable] = useState<boolean | null>(null);
  const [usernameError, setUsernameError] = useState('');
  const [dobFromSignUp, setDobFromSignUp] = useState(true);
  const [dobError, setDobError] = useState('');
  const [ethnicityPickerVisible, setEthnicityPickerVisible] = useState(false);
  const [preferredEthnicityPickerVisible, setPreferredEthnicityPickerVisible] = useState(false);
  const [locationPickerVisible, setLocationPickerVisible] = useState(false);
  const [buildPickerVisible, setBuildPickerVisible] = useState(false);
  const [maritalStatusPickerVisible, setMaritalStatusPickerVisible] = useState(false);
  const [beardCommitmentPickerVisible, setBeardCommitmentPickerVisible] = useState(false);
  const [hijabCommitmentPickerVisible, setHijabCommitmentPickerVisible] = useState(false);
  const [prayerConsistencyPickerVisible, setPrayerConsistencyPickerVisible] = useState(false);
  const [aqeedahPickerVisible, setAqeedahPickerVisible] = useState(false);
  const [waliPreferredContactPickerVisible, setWaliPreferredContactPickerVisible] = useState(false);
  const [livingArrangementsPickerVisible, setLivingArrangementsPickerVisible] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const locationItems = COUNTRIES.flatMap(country =>
    country.majorCities.map(city => ({
      label: `${city}, ${country.name}`,
      value: `${city}|${country.name}`,
      flag: country.flag,
      subtitle: country.name,
    }))
  );

  const [profileData, setProfileData] = useState<ProfileData>({
    username: '',
    first_name: '',
    last_name: '',
    phone: '',
    slug: '',
    date_of_birth: '',
    location_country: '',
    location_city: '',
    build: '',
    ethnicity: '',
    occupation: '',
    marital_status: '',
    children: false,
    disabilities: '',
    hobbies_and_interests: '',
    personality: '',
    prayer_consistency: '',
    aqeedah: '',
    open_to_hijrah: false,
    willing_to_relocate: false,
    living_arrangements: '',
    preferred_ethnicity: [],
    other_spouse_criteria: '',
    dealbreakers: '',
    open_to_polygyny: false,
    hijab_commitment: '',
    beard_commitment: '',
    wali_name: '',
    wali_relationship: '',
    wali_phone: '',
    wali_email: '',
    wali_preferred_contact: '',
  });

  const handleLogout = async () => {
    Alert.alert(
      'Log Out',
      'Are you sure you want to log out?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Log Out',
          style: 'destructive',
          onPress: async () => {
            try {
              setIsLoggingOut(true);
              await supabase.auth.signOut();
              router.replace('/welcome');
            } catch (error) {
              console.error('Error logging out:', error);
              Alert.alert('Error', 'Failed to log out. Please try again.');
            } finally {
              setIsLoggingOut(false);
            }
          },
        },
      ],
    );
  };

  useEffect(() => {
    loadAccountType();
  }, []);

  const loadAccountType = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        Alert.alert('Error', 'No user found');
        router.replace('/welcome');
        return;
      }

      // account_type is set at Sign Up (hooks/useSignUp.ts, via the sign-up edge function).
      // application_type is the equivalent key for accounts created before the Application
      // system was removed — same idea, different name. See docs/adr/0001 for the removal.
      const accountType = (user.user_metadata?.account_type ?? user.user_metadata?.application_type ?? null) as 'brother' | 'sister' | null;

      if (!accountType) {
        Alert.alert('Error', 'Could not determine your account type. Please contact support.');
        router.replace('/welcome');
        return;
      }

      setAccountType(accountType);

      // Pre-fill from Sign Up (first/last name, DOB, phone were collected there).
      // Accounts from before the current Sign Up flow (see CONTEXT.md's
      // "Application (legacy)" entry) never had date_of_birth captured into
      // user_metadata — those users enter it here instead.
      const meta = user.user_metadata ?? {};
      setDobFromSignUp(!!meta.date_of_birth);
      setProfileData(prev => ({
        ...prev,
        first_name: meta.first_name || '',
        last_name: meta.last_name || '',
        phone: meta.phone_number || '',
        date_of_birth: meta.date_of_birth || '',
      }));
    } catch (error) {
      console.error('Error loading account type:', error);
      Alert.alert('Error', 'Failed to load profile data');
    } finally {
      setIsLoading(false);
    }
  };

  const checkUsernameAvailability = async (username: string) => {
    if (!username || username.length < 3) {
      setUsernameError('Username must be at least 3 characters');
      setUsernameAvailable(false);
      return;
    }

    if (!/^[a-zA-Z0-9_-]+$/.test(username)) {
      setUsernameError('Username can only contain letters, numbers, hyphens, and underscores');
      setUsernameAvailable(false);
      return;
    }

    setIsCheckingUsername(true);
    setUsernameError('');

    try {
      const [brotherCheck, sisterCheck] = await Promise.all([
        supabase.from('brother').select('username').eq('username', username).single(),
        supabase.from('sister').select('username').eq('username', username).single(),
      ]);

      const exists = brotherCheck.data || sisterCheck.data;

      if (exists) {
        setUsernameAvailable(false);
        setUsernameError('Username already taken');
      } else {
        setUsernameAvailable(true);
        setUsernameError('');
      }
    } catch (error) {
      console.error('Error checking username:', error);
    } finally {
      setIsCheckingUsername(false);
    }
  };

  useEffect(() => {
    if (profileData.username) {
      const timer = setTimeout(() => {
        checkUsernameAvailability(profileData.username);
      }, 500);
      return () => clearTimeout(timer);
    } else {
      setUsernameAvailable(null);
      setUsernameError('');
    }
  }, [profileData.username]);

  const generateSlug = (firstName: string, lastName: string) => {
    const random = Math.random().toString(36).substring(2, 7).toUpperCase();
    return `${firstName}-${random}`;
  };

  const handleSaveSection = async () => {
    if (!validateSection()) {
      return;
    }

    if (currentSection === 'preferences') {
      await handleFinalSave();
    } else {
      const sections: Section[] = ['username', 'basic', 'personal', 'preferences'];
      const currentIndex = sections.indexOf(currentSection);
      if (currentIndex < sections.length - 1) {
        setCurrentSection(sections[currentIndex + 1]);
      }
    }
  };

  const validateSection = (): boolean => {
    switch (currentSection) {
      case 'username':
        if (!profileData.first_name.trim()) {
          Alert.alert('Missing Information', 'Please enter your first name');
          return false;
        }
        if (!profileData.last_name.trim()) {
          Alert.alert('Missing Information', 'Please enter your last name');
          return false;
        }
        const dobValidationError = validateDateOfBirth(profileData.date_of_birth);
        if (dobValidationError) {
          setDobError(dobValidationError);
          Alert.alert('Missing Information', dobValidationError === 'Required'
            ? 'Please enter your date of birth (YYYY-MM-DD)'
            : dobValidationError);
          return false;
        }
        setDobError('');
        if (!profileData.location_country) {
          Alert.alert('Missing Information', 'Please select your location');
          return false;
        }
        if (!profileData.username) {
          Alert.alert('Missing Information', 'Please choose a username');
          return false;
        }
        if (!usernameAvailable) {
          Alert.alert('Invalid Username', usernameError || 'Username is not available');
          return false;
        }
        break;
      case 'basic':
        if (!profileData.build) {
          Alert.alert('Missing Information', 'Please select your build');
          return false;
        }
        if (!profileData.ethnicity) {
          Alert.alert('Missing Information', 'Please select your ethnicity');
          return false;
        }
        if (!profileData.marital_status) {
          Alert.alert('Missing Information', 'Please select your marital status');
          return false;
        }
        if (!profileData.prayer_consistency) {
          Alert.alert('Missing Information', 'Please select your prayer consistency');
          return false;
        }
        if (!profileData.aqeedah) {
          Alert.alert('Missing Information', 'Please select your aqeedah');
          return false;
        }
        if (accountType === 'brother' && !profileData.beard_commitment) {
          Alert.alert('Missing Information', 'Please select your beard commitment');
          return false;
        }
        if (accountType === 'sister' && !profileData.hijab_commitment) {
          Alert.alert('Missing Information', 'Please select your hijab commitment');
          return false;
        }
        break;
      case 'personal':
        if (!profileData.personality.trim()) {
          Alert.alert('Missing Information', 'Please describe your personality');
          return false;
        }
        break;
      case 'preferences':
        // No required fields in preferences
        break;
    }
    return true;
  };

  const handleFinalSave = async () => {
    setIsSaving(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        Alert.alert('Error', 'No user found');
        return;
      }

      const slug = profileData.slug || generateSlug(profileData.first_name, profileData.last_name);

      const baseProfile = {
        user_id: user.id,
        username: profileData.username,
        slug,
        email: user.email,
        first_name: profileData.first_name,
        last_name: profileData.last_name,
        phone: profileData.phone,
        date_of_birth: profileData.date_of_birth || null,
        location_country: profileData.location_country,
        location_city: profileData.location_city,
        build: profileData.build,
        ethnicity: profileData.ethnicity,
        occupation: profileData.occupation,
        marital_status: profileData.marital_status,
        children: profileData.children,
        disabilities: profileData.disabilities,
        hobbies_and_interests: profileData.hobbies_and_interests,
        personality: profileData.personality,
        prayer_consistency: profileData.prayer_consistency,
        aqeedah: profileData.aqeedah,
        open_to_hijrah: profileData.open_to_hijrah,
        willing_to_relocate: profileData.willing_to_relocate,
        living_arrangements: profileData.living_arrangements,
        other_spouse_criteria: profileData.other_spouse_criteria,
        dealbreakers: profileData.dealbreakers,
        preferred_ethnicity: profileData.preferred_ethnicity.length > 0 ? profileData.preferred_ethnicity : ['Any'],
      };

      const embeddingData = {
        personality: profileData.personality,
        hobbies_and_interests: profileData.hobbies_and_interests,
        location_country: profileData.location_country,
        location_city: profileData.location_city,
        ethnicity: profileData.ethnicity,
        preferred_ethnicity: profileData.preferred_ethnicity,
        marital_status: profileData.marital_status,
        children: profileData.children,
        open_to_hijrah: profileData.open_to_hijrah,
        willing_to_relocate: profileData.willing_to_relocate,
        living_arrangements: profileData.living_arrangements,
        other_spouse_criteria: profileData.other_spouse_criteria,
        dealbreakers: profileData.dealbreakers,
        date_of_birth: profileData.date_of_birth,
        build: profileData.build,
        prayer_consistency: profileData.prayer_consistency,
        aqeedah: profileData.aqeedah,
      };

      if (accountType === 'brother') {
        const brotherProfile = {
          ...baseProfile,
          beard_commitment: profileData.beard_commitment,
        };
        const { data, error } = await supabase.from('brother').insert(brotherProfile).select('id').single();
        if (error) throw error;
        updateBrotherEmbedding(data.id, {
          ...embeddingData,
          beard_commitment: profileData.beard_commitment,
        }).catch(err => console.error('Embedding update failed (non-blocking):', err));
      } else if (accountType === 'sister') {
        const sisterProfile = {
          ...baseProfile,
          open_to_polygyny: profileData.open_to_polygyny,
          hijab_commitment: profileData.hijab_commitment,
          wali_name: profileData.wali_name || null,
          wali_relationship: profileData.wali_relationship || null,
          wali_phone: profileData.wali_phone || null,
          wali_email: profileData.wali_email || null,
          wali_preferred_contact: profileData.wali_preferred_contact || null,
          applied_by_wali: profileData.applied_by_wali || false,
        };
        const { data, error } = await supabase.from('sister').insert(sisterProfile).select('id').single();
        if (error) throw error;
        updateSisterEmbedding(data.id, {
          ...embeddingData,
          open_to_polygyny: profileData.open_to_polygyny,
          hijab_commitment: profileData.hijab_commitment,
        }).catch(err => console.error('Embedding update failed (non-blocking):', err));
      }

      Alert.alert(
        'Profile Created',
        'Your profile has been set up successfully.',
        [{ text: 'Continue', onPress: async () => {
          await queryClient.invalidateQueries({ queryKey: ['userStatus'] });
          router.push('/(onboarding)/masjid-affiliation');
        }}]
      );
    } catch (error: any) {
      console.error('Error saving profile:', error);
      Alert.alert('Error', error.message || 'Failed to save profile');
    } finally {
      setIsSaving(false);
    }
  };

  const updateField = (field: keyof ProfileData, value: any) => {
    setProfileData(prev => ({ ...prev, [field]: value }));
  };

  const renderProgressBar = () => {
    const sections: Section[] = ['username', 'basic', 'personal', 'preferences'];
    const currentIndex = sections.indexOf(currentSection);
    const progress = ((currentIndex + 1) / sections.length) * 100;

    return (
      <View style={styles.progressContainer}>
        <View style={styles.progressBar}>
          <View style={[styles.progressFill, { width: `${progress}%` }]} />
        </View>
        <Text style={styles.progressText}>
          Step {currentIndex + 1} of {sections.length}
        </Text>
      </View>
    );
  };

  const handleLocationSelect = (value: string) => {
    const [city, country] = value.split('|');
    setProfileData(prev => ({
      ...prev,
      location_city: city,
      location_country: country,
    }));
  };

  const getLocationDisplayValue = () => {
    if (profileData.location_city && profileData.location_country) {
      return `${profileData.location_city}|${profileData.location_country}`;
    }
    return '';
  };

  const getLocationDisplayText = () => {
    if (profileData.location_city && profileData.location_country) {
      const country = COUNTRIES.find(c => c.name === profileData.location_country);
      return `${country?.flag || ''} ${profileData.location_city}, ${profileData.location_country}`;
    }
    return '';
  };

  const renderUsernameSection = () => (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>Your Identity</Text>
      <Text style={styles.sectionSubtitle}>Let's start with your basic information</Text>

      <View style={styles.inputGroup}>
        <Text style={styles.label}>First Name *</Text>
        <TextInput
          style={styles.input}
          value={profileData.first_name}
          onChangeText={(text) => updateField('first_name', text)}
          placeholder="Enter your first name"
          placeholderTextColor="#7B8799"
          spellCheck={true}
        />
      </View>

      <View style={styles.inputGroup}>
        <Text style={styles.label}>Last Name *</Text>
        <TextInput
          style={styles.input}
          value={profileData.last_name}
          onChangeText={(text) => updateField('last_name', text)}
          placeholder="Enter your last name"
          placeholderTextColor="#7B8799"
          spellCheck={true}
        />
      </View>

      <View style={styles.inputGroup}>
        <Text style={styles.label}>Date of Birth *</Text>
        {dobFromSignUp ? (
          <TextInput
            style={[styles.input, { backgroundColor: '#F0F0F0', color: '#7B8799' }]}
            value={profileData.date_of_birth}
            editable={false}
          />
        ) : (
          <>
            <TextInput
              style={[styles.input, dobError && styles.inputError]}
              value={profileData.date_of_birth}
              onChangeText={(text) => { updateField('date_of_birth', text); setDobError(''); }}
              placeholder="YYYY-MM-DD"
              placeholderTextColor="#7B8799"
              keyboardType="numbers-and-punctuation"
            />
            {dobError ? (
              <Text style={styles.errorText}>{dobError}</Text>
            ) : (
              <Text style={styles.hintText}>We couldn&apos;t find this from sign up — please enter it</Text>
            )}
          </>
        )}
      </View>

      <View style={styles.inputGroup}>
        <Text style={styles.label}>Location *</Text>
        <TouchableOpacity
          style={styles.pickerTrigger}
          onPress={() => setLocationPickerVisible(true)}
        >
          <Text style={profileData.location_country ? styles.pickerTriggerText : styles.pickerPlaceholder}>
            {getLocationDisplayText() || 'Select your location'}
          </Text>
          <Text style={styles.pickerArrow}>›</Text>
        </TouchableOpacity>
      </View>

      <SearchablePicker
        visible={locationPickerVisible}
        onClose={() => setLocationPickerVisible(false)}
        onSelect={handleLocationSelect}
        items={locationItems}
        title="Select Location"
        placeholder="Search city or country..."
        selectedValue={getLocationDisplayValue()}
      />

      <View style={styles.inputGroup}>
        <Text style={styles.label}>Username *</Text>
        <View style={styles.usernameInputContainer}>
          <TextInput
            style={[
              styles.input,
              usernameAvailable === true && styles.inputSuccess,
              usernameAvailable === false && styles.inputError,
            ]}
            value={profileData.username}
            onChangeText={(text) => updateField('username', text.toLowerCase().replace(/[^a-z0-9_-]/g, ''))}
            placeholder="Choose a unique username"
            placeholderTextColor="#7B8799"
            autoCapitalize="none"
            autoCorrect={false}
          />
          {isCheckingUsername && (
            <ActivityIndicator size="small" color="#F2CC66" style={styles.usernameSpinner} />
          )}
          {!isCheckingUsername && usernameAvailable === true && (
            <Text style={styles.usernameCheckmark}>✓</Text>
          )}
          {!isCheckingUsername && usernameAvailable === false && (
            <Text style={styles.usernameX}>✗</Text>
          )}
        </View>
        {usernameError && <Text style={styles.errorText}>{usernameError}</Text>}
        {usernameAvailable === true && <Text style={styles.successText}>Username is available!</Text>}
        <Text style={styles.helperText}>
          3+ characters, letters, numbers, hyphens, and underscores only
        </Text>
      </View>

      <TouchableOpacity
        style={styles.logoutButton}
        onPress={handleLogout}
        disabled={isLoggingOut}
      >
        <View style={styles.logoutButtonContent}>
          <Svg width="20" height="20" viewBox="0 0 24 24" fill="none">
            <Path
              d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"
              stroke="#E03A3A"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
          <Text style={styles.logoutButtonText}>
            {isLoggingOut ? 'Logging out...' : 'Log Out'}
          </Text>
        </View>
      </TouchableOpacity>
    </View>
  );

  const renderBasicSection = () => {
    const buildOptions = accountType === 'brother' ? BROTHER_BUILD_OPTIONS : SISTER_BUILD_OPTIONS;
    const maritalOptions = accountType === 'brother' ? BROTHER_MARITAL_OPTIONS : SISTER_MARITAL_OPTIONS;

    return (
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Basic Information</Text>
        <Text style={styles.sectionSubtitle}>Tell us about yourself</Text>

        <View style={styles.inputGroup}>
          <Text style={styles.label}>Build *</Text>
          <TouchableOpacity
            style={styles.pickerTrigger}
            onPress={() => setBuildPickerVisible(true)}
          >
            <Text style={profileData.build ? styles.pickerTriggerText : styles.pickerPlaceholder}>
              {getOptionLabel(buildOptions, profileData.build) || 'Select build'}
            </Text>
            <Text style={styles.pickerArrow}>›</Text>
          </TouchableOpacity>
        </View>

        <SearchablePicker
          visible={buildPickerVisible}
          onClose={() => setBuildPickerVisible(false)}
          onSelect={(value) => updateField('build', value)}
          items={buildOptions.filter(o => o.value !== '')}
          title="Select Build"
          placeholder="Search build..."
          selectedValue={profileData.build}
        />

        <View style={styles.inputGroup}>
          <Text style={styles.label}>Ethnicity *</Text>
          <TouchableOpacity
            style={styles.pickerTrigger}
            onPress={() => setEthnicityPickerVisible(true)}
          >
            <Text style={profileData.ethnicity ? styles.pickerTriggerText : styles.pickerPlaceholder}>
              {profileData.ethnicity || 'Select your ethnicity'}
            </Text>
            <Text style={styles.pickerArrow}>›</Text>
          </TouchableOpacity>
        </View>

        <HierarchicalEthnicityPicker
          visible={ethnicityPickerVisible}
          onClose={() => setEthnicityPickerVisible(false)}
          onSelect={(value) => updateField('ethnicity', value)}
          title="Select Ethnicity"
          selectedValue={profileData.ethnicity}
        />

        <View style={styles.inputGroup}>
          <Text style={styles.label}>Occupation</Text>
          <TextInput
            style={styles.input}
            value={profileData.occupation}
            onChangeText={(text) => updateField('occupation', text)}
            placeholder="e.g., Software Engineer, Student, Unemployed"
            placeholderTextColor="#7B8799"
            spellCheck={true}
          />
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.label}>Marital Status *</Text>
          <TouchableOpacity
            style={styles.pickerTrigger}
            onPress={() => setMaritalStatusPickerVisible(true)}
          >
            <Text style={profileData.marital_status ? styles.pickerTriggerText : styles.pickerPlaceholder}>
              {getOptionLabel(maritalOptions, profileData.marital_status) || 'Select status'}
            </Text>
            <Text style={styles.pickerArrow}>›</Text>
          </TouchableOpacity>
        </View>

        <SearchablePicker
          visible={maritalStatusPickerVisible}
          onClose={() => setMaritalStatusPickerVisible(false)}
          onSelect={(value) => updateField('marital_status', value)}
          items={maritalOptions.filter(o => o.value !== '')}
          title="Select Marital Status"
          placeholder="Search status..."
          selectedValue={profileData.marital_status}
        />

        {accountType === 'brother' && (
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Beard Commitment *</Text>
            <TouchableOpacity
              style={styles.pickerTrigger}
              onPress={() => setBeardCommitmentPickerVisible(true)}
            >
              <Text style={profileData.beard_commitment ? styles.pickerTriggerText : styles.pickerPlaceholder}>
                {getOptionLabel(BEARD_COMMITMENT_OPTIONS, profileData.beard_commitment ?? '') || 'Select beard commitment'}
              </Text>
              <Text style={styles.pickerArrow}>›</Text>
            </TouchableOpacity>
          </View>
        )}

        <SearchablePicker
          visible={beardCommitmentPickerVisible}
          onClose={() => setBeardCommitmentPickerVisible(false)}
          onSelect={(value) => updateField('beard_commitment', value)}
          items={BEARD_COMMITMENT_OPTIONS.filter(o => o.value !== '')}
          title="Select Beard Commitment"
          placeholder="Search..."
          selectedValue={profileData.beard_commitment ?? ''}
        />

        <View style={styles.inputGroup}>
          <Text style={styles.label}>Prayer Consistency *</Text>
          <TouchableOpacity
            style={styles.pickerTrigger}
            onPress={() => setPrayerConsistencyPickerVisible(true)}
          >
            <Text style={profileData.prayer_consistency ? styles.pickerTriggerText : styles.pickerPlaceholder}>
              {getOptionLabel(PRAYER_CONSISTENCY_OPTIONS, profileData.prayer_consistency) || 'Select prayer consistency'}
            </Text>
            <Text style={styles.pickerArrow}>›</Text>
          </TouchableOpacity>
        </View>

        <SearchablePicker
          visible={prayerConsistencyPickerVisible}
          onClose={() => setPrayerConsistencyPickerVisible(false)}
          onSelect={(value) => updateField('prayer_consistency', value)}
          items={PRAYER_CONSISTENCY_OPTIONS.filter(o => o.value !== '')}
          title="Select Prayer Consistency"
          placeholder="Search..."
          selectedValue={profileData.prayer_consistency}
        />

        <View style={styles.inputGroup}>
          <Text style={styles.label}>Aqeedah *</Text>
          <TouchableOpacity
            style={styles.pickerTrigger}
            onPress={() => setAqeedahPickerVisible(true)}
          >
            <Text style={profileData.aqeedah ? styles.pickerTriggerText : styles.pickerPlaceholder}>
              {getOptionLabel(AQEEDAH_OPTIONS, profileData.aqeedah) || 'Select aqeedah'}
            </Text>
            <Text style={styles.pickerArrow}>›</Text>
          </TouchableOpacity>
        </View>

        <SearchablePicker
          visible={aqeedahPickerVisible}
          onClose={() => setAqeedahPickerVisible(false)}
          onSelect={(value) => updateField('aqeedah', value)}
          items={AQEEDAH_OPTIONS.filter(o => o.value !== '')}
          title="Select Aqeedah"
          placeholder="Search..."
          selectedValue={profileData.aqeedah}
        />

        {accountType === 'sister' && (
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Hijab Commitment *</Text>
            <TouchableOpacity
              style={styles.pickerTrigger}
              onPress={() => setHijabCommitmentPickerVisible(true)}
            >
              <Text style={profileData.hijab_commitment ? styles.pickerTriggerText : styles.pickerPlaceholder}>
                {getOptionLabel(HIJAB_COMMITMENT_OPTIONS, profileData.hijab_commitment ?? '') || 'Select hijab commitment'}
              </Text>
              <Text style={styles.pickerArrow}>›</Text>
            </TouchableOpacity>
          </View>
        )}

        <SearchablePicker
          visible={hijabCommitmentPickerVisible}
          onClose={() => setHijabCommitmentPickerVisible(false)}
          onSelect={(value) => updateField('hijab_commitment', value)}
          items={HIJAB_COMMITMENT_OPTIONS.filter(o => o.value !== '')}
          title="Select Hijab Commitment"
          placeholder="Search..."
          selectedValue={profileData.hijab_commitment ?? ''}
        />
      </View>
    );
  };

  const renderPersonalSection = () => (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>Personal Details</Text>
      <Text style={styles.sectionSubtitle}>Share more about yourself</Text>

      <View style={styles.switchGroup}>
        <View style={styles.switchRow}>
          <Text style={styles.label}>Do you have children?</Text>
          <Switch
            value={profileData.children}
            onValueChange={(value) => updateField('children', value)}
            trackColor={{ false: '#E7EAF0', true: '#F2CC66' }}
            thumbColor={profileData.children ? '#070A12' : '#7B8799'}
          />
        </View>
      </View>

      <View style={styles.inputGroup}>
        <Text style={styles.label}>Disabilities (if any)</Text>
        <TextInput
          style={[styles.input, styles.textArea]}
          value={profileData.disabilities}
          onChangeText={(text) => updateField('disabilities', text)}
          placeholder="Any physical or health conditions to mention"
          placeholderTextColor="#7B8799"
          multiline
          numberOfLines={3}
          spellCheck={true}
        />
      </View>

      <View style={styles.inputGroup}>
        <Text style={styles.label}>Hobbies & Interests</Text>
        <TextInput
          style={[styles.input, styles.textArea]}
          value={profileData.hobbies_and_interests}
          onChangeText={(text) => updateField('hobbies_and_interests', text)}
          placeholder="What do you enjoy doing in your free time?"
          placeholderTextColor="#7B8799"
          multiline
          numberOfLines={3}
          spellCheck={true}
        />
      </View>

      <View style={styles.inputGroup}>
        <Text style={styles.label}>Personality *</Text>
        <TextInput
          style={[styles.input, styles.textArea]}
          value={profileData.personality}
          onChangeText={(text) => updateField('personality', text)}
          placeholder="Describe your personality"
          placeholderTextColor="#7B8799"
          multiline
          numberOfLines={4}
          spellCheck={true}
        />
      </View>

      {accountType === 'sister' && (
        <View>
          <Text style={[styles.sectionTitle, { fontSize: 18, marginTop: 8, marginBottom: 4 }]}>Wali Details</Text>
          <Text style={[styles.sectionSubtitle, { marginBottom: 16 }]}>You won't be able to express or accept interest until this is complete — you can always add it later.</Text>

          <View style={styles.switchGroup}>
            <View style={styles.switchRow}>
              <View style={{ flex: 1, marginRight: 12 }}>
                <Text style={styles.label}>Is your wali completing this on your behalf?</Text>
                <Text style={styles.hint}>Toggle this if a father, brother, or uncle is filling in this section for you</Text>
              </View>
              <Switch
                value={profileData.applied_by_wali}
                onValueChange={(value) => updateField('applied_by_wali', value)}
                trackColor={{ false: '#E7EAF0', true: '#F2CC66' }}
                thumbColor={profileData.applied_by_wali ? '#070A12' : '#7B8799'}
              />
            </View>
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Wali Name</Text>
            <TextInput
              style={styles.input}
              value={profileData.wali_name}
              onChangeText={(text) => updateField('wali_name', text)}
              placeholder="Full name of your wali"
              placeholderTextColor="#7B8799"
              spellCheck={true}
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Relationship to Wali</Text>
            <TextInput
              style={styles.input}
              value={profileData.wali_relationship}
              onChangeText={(text) => updateField('wali_relationship', text)}
              placeholder="e.g. Father, Brother, Uncle"
              placeholderTextColor="#7B8799"
              spellCheck={true}
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Wali Phone</Text>
            <TextInput
              style={styles.input}
              value={profileData.wali_phone}
              onChangeText={(text) => updateField('wali_phone', text)}
              placeholder="+44..."
              placeholderTextColor="#7B8799"
              keyboardType="phone-pad"
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Wali Email</Text>
            <TextInput
              style={styles.input}
              value={profileData.wali_email}
              onChangeText={(text) => updateField('wali_email', text)}
              placeholder="wali@example.com"
              placeholderTextColor="#7B8799"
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
              <Text style={profileData.wali_preferred_contact ? styles.pickerTriggerText : styles.pickerPlaceholder}>
                {getOptionLabel(WALI_PREFERRED_CONTACT_OPTIONS, profileData.wali_preferred_contact ?? '') || 'Select preferred contact'}
              </Text>
              <Text style={styles.pickerArrow}>›</Text>
            </TouchableOpacity>
          </View>

          <SearchablePicker
            visible={waliPreferredContactPickerVisible}
            onClose={() => setWaliPreferredContactPickerVisible(false)}
            onSelect={(value) => updateField('wali_preferred_contact', value)}
            items={WALI_PREFERRED_CONTACT_OPTIONS.filter(o => o.value !== '')}
            title="Select Preferred Contact"
            placeholder="Search..."
            selectedValue={profileData.wali_preferred_contact ?? ''}
          />
        </View>
      )}
    </View>
  );

  const renderPreferencesSection = () => (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>Preferences</Text>
      <Text style={styles.sectionSubtitle}>What are you looking for?</Text>

      <View style={styles.switchGroup}>
        <View style={styles.switchRow}>
          <Text style={styles.label}>Open to hijrah?</Text>
          <Switch
            value={profileData.open_to_hijrah}
            onValueChange={(value) => updateField('open_to_hijrah', value)}
            trackColor={{ false: '#E7EAF0', true: '#F2CC66' }}
            thumbColor={profileData.open_to_hijrah ? '#070A12' : '#7B8799'}
          />
        </View>
      </View>

      <View style={styles.switchGroup}>
        <View style={styles.switchRow}>
          <Text style={styles.label}>Willing to relocate?</Text>
          <Switch
            value={profileData.willing_to_relocate}
            onValueChange={(value) => updateField('willing_to_relocate', value)}
            trackColor={{ false: '#E7EAF0', true: '#F2CC66' }}
            thumbColor={profileData.willing_to_relocate ? '#070A12' : '#7B8799'}
          />
        </View>
      </View>

      {accountType === 'sister' && (
        <View style={styles.switchGroup}>
          <View style={styles.switchRow}>
            <Text style={styles.label}>Open to polygyny?</Text>
            <Switch
              value={profileData.open_to_polygyny}
              onValueChange={(value) => updateField('open_to_polygyny', value)}
              trackColor={{ false: '#E7EAF0', true: '#F2CC66' }}
              thumbColor={profileData.open_to_polygyny ? '#070A12' : '#7B8799'}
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
          <Text style={profileData.living_arrangements ? styles.pickerTriggerText : styles.pickerPlaceholder}>
            {getOptionLabel(LIVING_ARRANGEMENTS_OPTIONS, profileData.living_arrangements) || 'Select living arrangements'}
          </Text>
          <Text style={styles.pickerArrow}>›</Text>
        </TouchableOpacity>
      </View>

      <SearchablePicker
        visible={livingArrangementsPickerVisible}
        onClose={() => setLivingArrangementsPickerVisible(false)}
        onSelect={(value) => updateField('living_arrangements', value)}
        items={LIVING_ARRANGEMENTS_OPTIONS.filter(o => o.value !== '')}
        title="Select Living Arrangements"
        placeholder="Search..."
        selectedValue={profileData.living_arrangements}
      />

      <View style={styles.inputGroup}>
        <Text style={styles.label}>Preferred Ethnicity</Text>
        <Text style={styles.hint}>Select "Any" or choose specific ethnicities</Text>

        <TouchableOpacity
          style={[
            styles.radioOption,
            profileData.preferred_ethnicity.includes('Any') && styles.radioOptionSelected,
          ]}
          onPress={() => {
            setProfileData(prev => ({
              ...prev,
              preferred_ethnicity: prev.preferred_ethnicity.includes('Any') ? [] : ['Any']
            }));
          }}
        >
          <View style={styles.radio}>
            {profileData.preferred_ethnicity.includes('Any') && <View style={styles.radioInner} />}
          </View>
          <Text style={styles.radioText}>Any Ethnicity</Text>
        </TouchableOpacity>

        {!profileData.preferred_ethnicity.includes('Any') && (
          <TouchableOpacity
            style={styles.pickerTrigger}
            onPress={() => setPreferredEthnicityPickerVisible(true)}
          >
            <Text style={profileData.preferred_ethnicity.length > 0 ? styles.pickerTriggerText : styles.pickerPlaceholder}>
              {profileData.preferred_ethnicity.length > 0
                ? `${profileData.preferred_ethnicity.length} selected: ${profileData.preferred_ethnicity.slice(0, 2).join(', ')}${profileData.preferred_ethnicity.length > 2 ? '...' : ''}`
                : 'Select specific ethnicities'}
            </Text>
            <Text style={styles.pickerArrow}>›</Text>
          </TouchableOpacity>
        )}

        {profileData.preferred_ethnicity.includes('Any') && (
          <Text style={styles.hint}>✓ Open to all ethnicities</Text>
        )}
      </View>

      <HierarchicalEthnicityPicker
        visible={preferredEthnicityPickerVisible}
        onClose={() => setPreferredEthnicityPickerVisible(false)}
        onSelect={(value) => {
          setProfileData(prev => {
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
        selectedValue={profileData.preferred_ethnicity}
        multiSelect={true}
      />

      <View style={styles.inputGroup}>
        <Text style={styles.label}>Other Spouse Criteria</Text>
        <TextInput
          style={[styles.input, styles.textArea]}
          value={profileData.other_spouse_criteria}
          onChangeText={(text) => updateField('other_spouse_criteria', text)}
          placeholder="What else are you looking for in a spouse?"
          placeholderTextColor="#7B8799"
          multiline
          numberOfLines={4}
          spellCheck={true}
        />
      </View>

      <View style={styles.inputGroup}>
        <Text style={styles.label}>Dealbreakers</Text>
        <TextInput
          style={[styles.input, styles.textArea]}
          value={profileData.dealbreakers}
          onChangeText={(text) => updateField('dealbreakers', text)}
          placeholder="What are your non-negotiables?"
          placeholderTextColor="#7B8799"
          multiline
          numberOfLines={4}
          spellCheck={true}
        />
      </View>
    </View>
  );

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#F2CC66" />
        <Text style={styles.loadingText}>Loading...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <KeyboardAwareScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.contentContainer}
        bottomOffset={20}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Create Your Profile</Text>
          <Text style={styles.headerSubtitle}>
            {accountType === 'brother' ? 'Brother Profile' : 'Sister Profile'}
          </Text>
        </View>

        {renderProgressBar()}

        {currentSection === 'username' && renderUsernameSection()}
        {currentSection === 'basic' && renderBasicSection()}
        {currentSection === 'personal' && renderPersonalSection()}
        {currentSection === 'preferences' && renderPreferencesSection()}

        <View style={styles.buttonContainer}>
          {currentSection !== 'username' && (
            <TouchableOpacity
              style={styles.backButton}
              onPress={() => {
                const sections: Section[] = ['username', 'basic', 'personal', 'preferences'];
                const currentIndex = sections.indexOf(currentSection);
                if (currentIndex > 0) {
                  setCurrentSection(sections[currentIndex - 1]);
                }
              }}
            >
              <Text style={styles.backButtonText}>← Back</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={[styles.nextButton, isSaving && styles.nextButtonDisabled]}
            onPress={handleSaveSection}
            disabled={isSaving}
          >
            {isSaving ? (
              <ActivityIndicator color="#F2CC66" />
            ) : (
              <Text style={styles.nextButtonText}>
                {currentSection === 'preferences' ? 'Complete Profile' : 'Continue →'}
              </Text>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAwareScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FDFDFD',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FDFDFD',
  },
  loadingText: {
    marginTop: 16,
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    color: '#7B8799',
  },
  scrollView: {
    flex: 1,
  },
  contentContainer: {
    paddingBottom: 40,
  },
  header: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 28,
    paddingTop: 60,
    paddingBottom: 24,
    borderBottomWidth: 1,
    borderBottomColor: '#E7EAF0',
  },
  headerTitle: {
    fontFamily: 'PlayfairDisplay_700Bold',
    fontSize: 32,
    color: '#070A12',
    marginBottom: 8,
  },
  headerSubtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    color: '#7B8799',
  },
  progressContainer: {
    paddingHorizontal: 28,
    paddingVertical: 24,
    backgroundColor: '#FFFFFF',
  },
  progressBar: {
    height: 8,
    backgroundColor: '#E7EAF0',
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: 8,
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#F2CC66',
  },
  progressText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
    color: '#7B8799',
    textAlign: 'center',
  },
  section: {
    paddingHorizontal: 28,
    paddingVertical: 24,
  },
  sectionTitle: {
    fontFamily: 'PlayfairDisplay_700Bold',
    fontSize: 24,
    color: '#070A12',
    marginBottom: 8,
  },
  sectionSubtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    color: '#7B8799',
    marginBottom: 24,
  },
  inputGroup: {
    marginBottom: 20,
  },
  label: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14,
    color: '#070A12',
    marginBottom: 8,
  },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E7EAF0',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontFamily: 'Inter_400Regular',
    fontSize: 15,
    color: '#070A12',
  },
  inputSuccess: {
    borderColor: '#17803A',
  },
  inputError: {
    borderColor: '#E03A3A',
    borderWidth: 2,
  },
  textArea: {
    minHeight: 100,
    textAlignVertical: 'top',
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
  usernameX: {
    position: 'absolute',
    right: 16,
    top: 12,
    fontSize: 20,
    color: '#E03A3A',
  },
  errorText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 12,
    lineHeight: 16,
    color: '#E03A3A',
    marginTop: 4,
  },
  hintText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    lineHeight: 16,
    color: '#7B8799',
    marginTop: 4,
  },
  successText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    color: '#17803A',
    marginTop: 4,
  },
  helperText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    lineHeight: 16,
    color: '#7B8799',
    marginTop: 4,
  },
  hint: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    color: '#7B8799',
    fontStyle: 'italic',
    marginBottom: 8,
  },
  pickerTrigger: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E7EAF0',
    borderRadius: 12,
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
    color: '#7B8799',
    flex: 1,
  },
  pickerArrow: {
    fontSize: 24,
    color: '#7B8799',
  },
  switchGroup: {
    marginBottom: 20,
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E7EAF0',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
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
  buttonContainer: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 28,
    paddingTop: 24,
  },
  backButton: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderColor: '#E7EAF0',
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
  },
  backButtonText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 16,
    color: '#070A12',
  },
  nextButton: {
    flex: 1,
    backgroundColor: '#070A12',
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
  },
  nextButtonDisabled: {
    opacity: 0.6,
  },
  nextButtonText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 16,
    color: '#F2CC66',
  },
  logoutButton: {
    marginTop: 32,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E7EAF0',
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  logoutButtonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  logoutButtonText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 15,
    color: '#E03A3A',
  },
});
