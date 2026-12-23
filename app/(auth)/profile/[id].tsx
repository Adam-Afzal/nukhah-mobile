// app/(auth)/profile/[id].tsx
import { acceptInterest, expressInterest, getInterest, rejectInterest, withdrawInterest, type WaliGateState } from '@/lib/interestService';
import { getCountryByName } from '@/lib/locationData';
import { getStatusLabel, isOnline } from '@/lib/onlineStatus';
import { getWaliContact } from '@/lib/profileAccessService';
import { supabase } from '@/lib/supabase';
import { useUserStatus } from '@/hooks/useUserStatus';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View
} from 'react-native';

interface ProfileData {
  id: string;
  username: string;
  first_name?: string;
  last_name?: string;
  date_of_birth: string;
  location_country: string;
  location_city: string;
  ethnicity: string;
  marital_status: string;
  build?: string;
  occupation?: string;
  revert?: boolean;
  children?: boolean;
  disabilities?: string;
  prayer_consistency?: string;
  aqeedah?: string;
  beard_commitment?: string;
  hijab_commitment?: string;
  open_to_polygyny?: boolean;
  open_to_hijrah?: boolean;
  living_arrangements?: string;
  preferred_ethnicity?: string[];
  other_spouse_criteria?: string;
  dealbreakers?: string;
  hobbies_and_interests?: string;
  personality?: string;
  applied_by_wali?: boolean;
  wali_name?: string;
  wali_relationship?: string;
  wali_email?: string;
  wali_phone?: string;
  wali_preferred_contact?: string;
  phone?: string;
  masjid_id?: string;
  is_masjid_affiliated?: boolean;
  imam_verified?: boolean;
  hidden?: boolean;
  last_active_at?: string;
}

interface WaliContact {
  name: string;
  relationship: string;
  phone?: string;
  email?: string;
  preferred_contact?: string;
}

interface MasjidInfo {
  id: string;
  name: string;
  marriage_service_url?: string;
}

export default function ProfileScreen() {
  const router = useRouter();
  const { id, from } = useLocalSearchParams<{ id: string; from?: string }>();
  const { data: userStatus } = useUserStatus();

  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [profileType, setProfileType] = useState<'brother' | 'sister' | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [accountType, setAccountType] = useState<'brother' | 'sister' | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [interestId, setInterestId] = useState<string | null>(null);
  const [interestStatus, setInterestStatus] = useState<string | null>(null);
  const [receivedInterestId, setReceivedInterestId] = useState<string | null>(null);
  const [receivedInterestStatus, setReceivedInterestStatus] = useState<string | null>(null);
  const [isExpressing, setIsExpressing] = useState(false);
  const [isAccepting, setIsAccepting] = useState(false);
  const [isRejecting, setIsRejecting] = useState(false);
  const [waliContact, setWaliContact] = useState<WaliContact | null>(null);
  const [canViewWali, setCanViewWali] = useState(false);
  const [canViewBrotherPhone, setCanViewBrotherPhone] = useState(false);
  const [profileMasjid, setProfileMasjid] = useState<MasjidInfo | null>(null);
  const [currentUserMasjid, setCurrentUserMasjid] = useState<MasjidInfo | null>(null);
  const [masjidStatus, setMasjidStatus] = useState<'verified' | 'pending' | 'rejected' | 'none'>('none');
  const [referenceStatus, setReferenceStatus] = useState<'verified' | 'pending' | 'none'>('none');
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [isSubmittingReport, setIsSubmittingReport] = useState(false);
  const [masjidFilterEnabled, setMasjidFilterEnabled] = useState(false);
  const [myImamVerified, setMyImamVerified] = useState(false);

  useEffect(() => {
    loadData();
  }, [id]);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const { userId, acctType, masjidId } = await loadCurrentUser();
      await Promise.all([
        loadProfile(userId, acctType),
        masjidId ? loadCurrentUserMasjid(masjidId) : Promise.resolve(),
      ]);
    } catch (error) {
      console.error('Error loading data:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const loadCurrentUser = async (): Promise<{ userId: string | null; acctType: 'brother' | 'sister' | null; masjidId: string | null }> => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { userId: null, acctType: null, masjidId: null };

      const { data: setting } = await supabase.from('app_settings').select('value').eq('key', 'masjid_filter_enabled').maybeSingle();
      setMasjidFilterEnabled(setting?.value === 'true');

      const { data: brotherProfile } = await supabase
        .from('brother')
        .select('id, imam_verified, masjid_id')
        .eq('user_id', user.id)
        .maybeSingle();

      if (brotherProfile) {
        setAccountType('brother');
        setCurrentUserId(brotherProfile.id);
        setMyImamVerified(brotherProfile.imam_verified === true);
        return {
          userId: brotherProfile.id,
          acctType: 'brother',
          masjidId: brotherProfile.imam_verified ? (brotherProfile.masjid_id || null) : null,
        };
      }

      const { data: sisterProfile } = await supabase
        .from('sister')
        .select('id, imam_verified, masjid_id')
        .eq('user_id', user.id)
        .maybeSingle();

      if (sisterProfile) {
        setAccountType('sister');
        setCurrentUserId(sisterProfile.id);
        setMyImamVerified(sisterProfile.imam_verified === true);
        return {
          userId: sisterProfile.id,
          acctType: 'sister',
          masjidId: sisterProfile.imam_verified ? (sisterProfile.masjid_id || null) : null,
        };
      }

      return { userId: null, acctType: null, masjidId: null };
    } catch (error) {
      console.error('Error loading current user:', error);
      return { userId: null, acctType: null, masjidId: null };
    }
  };

  const BROTHER_FIELDS = 'id, username, date_of_birth, location_country, location_city, ethnicity, marital_status, build, occupation, prayer_consistency, aqeedah, beard_commitment, children, open_to_hijrah, disabilities, personality, hobbies_and_interests, living_arrangements, other_spouse_criteria, dealbreakers, preferred_ethnicity, is_masjid_affiliated, imam_verified, masjid_id, revert, willing_to_relocate, references_verified, hidden, last_active_at';
  const SISTER_FIELDS = 'id, username, date_of_birth, location_country, location_city, ethnicity, marital_status, build, occupation, prayer_consistency, aqeedah, hijab_commitment, open_to_polygyny, children, open_to_hijrah, disabilities, personality, hobbies_and_interests, living_arrangements, other_spouse_criteria, dealbreakers, preferred_ethnicity, applied_by_wali, is_masjid_affiliated, imam_verified, masjid_id, revert, willing_to_relocate, references_verified, hidden, last_active_at';

  const loadProfile = async (userId: string | null, acctType: 'brother' | 'sister' | null) => {
    if (!id) return;

    try {
      const { data: brotherData } = await supabase
        .from('brother')
        .select(BROTHER_FIELDS)
        .eq('id', id)
        .maybeSingle();

      if (brotherData) {
        setProfile(brotherData as ProfileData);
        setProfileType('brother');
        await Promise.all([
          loadProfileMasjid(brotherData.imam_verified, brotherData.masjid_id, brotherData.is_masjid_affiliated, id, 'brother'),
          loadReferenceVerification(id, 'brother'),
        ]);
        if (userId && acctType) await checkInterestStatusAndAccess(userId, acctType, id, 'brother');
        return;
      }

      const { data: sisterData } = await supabase
        .from('sister')
        .select(SISTER_FIELDS)
        .eq('id', id)
        .maybeSingle();

      if (sisterData) {
        setProfile(sisterData as ProfileData);
        setProfileType('sister');
        await Promise.all([
          loadProfileMasjid(sisterData.imam_verified, sisterData.masjid_id, sisterData.is_masjid_affiliated, id, 'sister'),
          loadReferenceVerification(id, 'sister'),
        ]);
        if (userId && acctType) await checkInterestStatusAndAccess(userId, acctType, id, 'sister');
      }
    } catch (error) {
      console.error('Error loading profile:', error);
    }
  };

  const checkInterestStatusAndAccess = async (
    userId: string,
    acctType: 'brother' | 'sister',
    recipientId: string,
    recipientType: 'brother' | 'sister'
  ) => {
    // Check my interest in them
    const myInterest = await getInterest(userId, recipientId);

    if (myInterest && myInterest.status !== 'withdrawn') {
      setInterestId(myInterest.id);
      setInterestStatus(myInterest.status);
    }

    // Check their interest in me (received interest)
    const theirInterest = await getInterest(recipientId, userId);

    if (theirInterest && theirInterest.status !== 'withdrawn') {
      setReceivedInterestId(theirInterest.id);
      setReceivedInterestStatus(theirInterest.status);
    }

    // Check match access (accepted interest in either direction)
    const hasAcceptedInterest =
      (myInterest && myInterest.status === 'accepted') ||
      (theirInterest && theirInterest.status === 'accepted');

    if (hasAcceptedInterest) {
      // Fetch PII now that we're matched
      const { data: pii } = await supabase
        .from(recipientType)
        .select('first_name, last_name, phone')
        .eq('id', recipientId)
        .maybeSingle();
      if (pii) setProfile(prev => prev ? { ...prev, ...pii } : prev);

      // Brother viewing sister: show wali contact
      if (acctType === 'brother' && recipientType === 'sister') {
        setCanViewWali(true);
        const wali = await getWaliContact(userId, recipientId);
        if (wali) {
          setWaliContact(wali);
        }
      }

      // Sister viewing brother: show brother phone
      if (acctType === 'sister' && recipientType === 'brother') {
        setCanViewBrotherPhone(true);
      }
    }
  };

  const loadReferenceVerification = async (profileId: string, profileType: 'brother' | 'sister') => {
    try {
      const { data } = await supabase
        .from('reference_verification_status')
        .select('verification_status')
        .eq('user_id', profileId)
        .eq('user_type', profileType);

      const refs = data || [];
      if (refs.some(r => r.verification_status === 'verified')) setReferenceStatus('verified');
      else if (refs.some(r => r.verification_status === 'pending')) setReferenceStatus('pending');
      else setReferenceStatus('none');
    } catch (error) {
      console.error('Error loading reference verification:', error);
    }
  };

  const loadProfileMasjid = async (
    imamVerified: boolean | null,
    masjidId: string | null,
    isMasjidAffiliated: boolean | null,
    profileId: string,
    pType: 'brother' | 'sister'
  ) => {
    try {
      if (!isMasjidAffiliated || !masjidId) {
        setMasjidStatus('none');
        return;
      }

      if (imamVerified) {
        setMasjidStatus('verified');
      } else {
        const { data: verification } = await supabase
          .from('imam_verification_status')
          .select('status')
          .eq('user_id', profileId)
          .eq('user_type', pType)
          .maybeSingle();
        setMasjidStatus(verification?.status === 'rejected' ? 'rejected' : 'pending');
      }

      const { data: masjid } = await supabase
        .from('masjid')
        .select('id, name, marriage_service_url')
        .eq('id', masjidId)
        .single();
      if (masjid) setProfileMasjid(masjid);
    } catch (error) {
      console.error('Error loading profile masjid:', error);
    }
  };

  const loadCurrentUserMasjid = async (masjidId: string) => {
    try {
      const { data: masjid } = await supabase
        .from('masjid')
        .select('id, name, marriage_service_url')
        .eq('id', masjidId)
        .single();
      if (masjid) setCurrentUserMasjid(masjid);
    } catch (error) {
      console.error('Error loading current user masjid:', error);
    }
  };

  const showWaliGateOrError = (
    waliGateState: WaliGateState | undefined,
    error: string | undefined,
    fallback: string,
    membershipParams?: { action: 'express'; profileId: string; currentUserId: string; accountType: 'brother' | 'sister'; recipientType: 'brother' | 'sister' }
      | { action: 'accept' | 'reject'; profileId: string; receivedInterestId: string }
  ) => {
    if (membershipParams && error?.toLowerCase().includes('active membership is required')) {
      Alert.alert(
        'Membership Required',
        error,
        [
          { text: 'Not Now', style: 'cancel' },
          { text: 'Get Membership', onPress: () => router.push({ pathname: '/(auth)/payment', params: membershipParams }) },
        ]
      );
      return;
    }

    if (waliGateState === 'not_submitted') {
      Alert.alert(
        'Wali Information Required',
        error || fallback,
        [
          { text: 'Not Now', style: 'cancel' },
          { text: 'Add Wali Details', onPress: () => router.push('/(auth)/edit-profile') },
        ]
      );
      return;
    }

    if (waliGateState === 'rejected') {
      Alert.alert(
        'Wali Details Not Approved',
        error || fallback,
        [
          { text: 'Not Now', style: 'cancel' },
          { text: 'Update Details', onPress: () => router.push('/(auth)/edit-profile') },
        ]
      );
      return;
    }

    if (waliGateState === 'pending') {
      Alert.alert('Wali Details Under Review', error || fallback, [{ text: 'OK' }]);
      return;
    }

    Alert.alert('Error', error || fallback);
  };

  const handleExpressInterest = async () => {
    if (!currentUserId || !accountType || !id || !profile) return;

    const canAct = userStatus?.testingMode || userStatus?.paid;
    if (!canAct) {
      const recipientType = profileType || (accountType === 'brother' ? 'sister' : 'brother');
      Alert.alert(
        'Membership Required',
        'You need an active membership to express interest.',
        [
          { text: 'Not Now', style: 'cancel' },
          {
            text: 'Get Membership', onPress: () => router.push({
              pathname: '/(auth)/payment',
              params: { action: 'express', profileId: id, currentUserId, accountType, recipientType },
            })
          },
        ]
      );
      return;
    }

    if (masjidFilterEnabled && !myImamVerified && profile.imam_verified) {
      Alert.alert(
        'Verification Required',
        'This member is masjid-verified. Complete your masjid verification to express interest in them.',
        [{ text: 'OK' }]
      );
      return;
    }

    setIsExpressing(true);
    try {
      const recipientType = profileType || (accountType === 'brother' ? 'sister' : 'brother');
      const result = await expressInterest(currentUserId, accountType, id, recipientType);

      if (result.success && result.interestId) {
        setInterestId(result.interestId);
        setInterestStatus('pending');
      } else {
        showWaliGateOrError(result.waliGateState, result.error, 'Failed to express interest. Please try again.', {
          action: 'express', profileId: id, currentUserId, accountType, recipientType,
        });
      }
    } catch (error) {
      console.error('Error expressing interest:', error);
      Alert.alert('Error', 'An error occurred. Please try again.');
    } finally {
      setIsExpressing(false);
    }
  };

  const handleWithdrawInterest = async () => {
    if (!interestId) return;

    try {
      const result = await withdrawInterest(interestId);
      if (result.success) {
        setInterestId(null);
        setInterestStatus(null);
      } else {
        Alert.alert('Error', result.error || 'Failed to withdraw interest.');
      }
    } catch (error) {
      console.error('Error withdrawing interest:', error);
      Alert.alert('Error', 'An error occurred. Please try again.');
    }
  };

  const handleAcceptInterest = async () => {
    if (!receivedInterestId) return;

    const canAct = userStatus?.testingMode || userStatus?.paid;
    if (!canAct) {
      Alert.alert(
        'Membership Required',
        'You need an active membership to accept interest.',
        [
          { text: 'Not Now', style: 'cancel' },
          {
            text: 'Get Membership', onPress: () => router.push({
              pathname: '/(auth)/payment',
              params: { action: 'accept', profileId: id, receivedInterestId },
            })
          },
        ]
      );
      return;
    }

    setIsAccepting(true);
    try {
      const result = await acceptInterest(receivedInterestId);
      if (result.success) {
        setReceivedInterestStatus('accepted');

        // Fetch PII now that we're matched
        if (profileType) {
          const { data: pii } = await supabase
            .from(profileType)
            .select('first_name, last_name, phone')
            .eq('id', id!)
            .maybeSingle();
          if (pii) setProfile(prev => prev ? { ...prev, ...pii } : prev);
        }

        // Brother viewing sister: show wali
        if (accountType === 'brother' && profileType === 'sister' && currentUserId) {
          setCanViewWali(true);
          const wali = await getWaliContact(currentUserId, id!);
          if (wali) {
            setWaliContact(wali);
          }
        }
        // Sister viewing brother: show phone
        if (accountType === 'sister' && profileType === 'brother') {
          setCanViewBrotherPhone(true);
        }
      } else {
        showWaliGateOrError(result.waliGateState, result.error, 'Failed to accept interest.', {
          action: 'accept', profileId: id, receivedInterestId,
        });
      }
    } catch (error) {
      console.error('Error accepting interest:', error);
      Alert.alert('Error', 'An error occurred. Please try again.');
    } finally {
      setIsAccepting(false);
    }
  };

  const handleRejectInterest = async () => {
    if (!receivedInterestId) return;

    const canAct = userStatus?.testingMode || userStatus?.paid;
    if (!canAct) {
      Alert.alert(
        'Membership Required',
        'You need an active membership to manage interests.',
        [
          { text: 'Not Now', style: 'cancel' },
          {
            text: 'Get Membership', onPress: () => router.push({
              pathname: '/(auth)/payment',
              params: { action: 'reject', profileId: id, receivedInterestId },
            })
          },
        ]
      );
      return;
    }

    setIsRejecting(true);
    try {
      const result = await rejectInterest(receivedInterestId);
      if (result.success) {
        setReceivedInterestStatus('rejected');
      } else {
        showWaliGateOrError(result.waliGateState, result.error, 'Failed to reject interest.', {
          action: 'reject', profileId: id, receivedInterestId,
        });
      }
    } catch (error) {
      console.error('Error rejecting interest:', error);
      Alert.alert('Error', 'An error occurred. Please try again.');
    } finally {
      setIsRejecting(false);
    }
  };

  const handleCallWali = () => {
    if (waliContact?.phone) {
      Linking.openURL(`tel:${waliContact.phone}`);
    }
  };

  const handleEmailWali = () => {
    if (waliContact?.email && profile) {
      const subject = encodeURIComponent(`Marriage Proposal for ${profile.username}`);
      const body = encodeURIComponent(
        `Assalamu Alaikum ${waliContact.name},\n\n` +
        `I am contacting you regarding a marriage proposal for ${profile.username} through the Mithaq matrimonial platform.\n\n` +
        `I would like to discuss this matter further at your convenience.\n\n` +
        `JazakAllahu Khairan`
      );
      Linking.openURL(`mailto:${waliContact.email}?subject=${subject}&body=${body}`);
    }
  };

  const handleSubmitReport = async () => {
    if (!reportReason.trim()) {
      Alert.alert('Required', 'Please describe the issue before submitting.');
      return;
    }
    setIsSubmittingReport(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error('Not authenticated');
      const { error } = await supabase.functions.invoke('report-user', {
        body: {
          reportedUserId: id,
          reportedUsername: profile?.username,
          reason: reportReason.trim(),
        },
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (error) throw error;
      setShowReportModal(false);
      setReportReason('');
      Alert.alert('Report Submitted', 'Thank you. We will review this report.');
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to submit report. Please try again.');
    } finally {
      setIsSubmittingReport(false);
    }
  };

  const calculateAge = (dateOfBirth: string): number | null => {
    if (!dateOfBirth) return null;
    const today = new Date();
    const birthDate = new Date(dateOfBirth);
    if (isNaN(birthDate.getTime())) return null;
    let age = today.getFullYear() - birthDate.getFullYear();
    const monthDiff = today.getMonth() - birthDate.getMonth();

    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
      age--;
    }

    return age;
  };

  const getMaritalStatusLabel = (status: string) => {
    const labels: Record<string, string> = {
      never_married: 'Never Married',
      divorced: 'Divorced',
      widowed: 'Widowed',
      married: 'Married',
    };
    return labels[status] || status;
  };

  const getBuildLabel = (build: string) => {
    const labels: Record<string, string> = {
      athletic: 'Athletic',
      lean: 'Lean',
      muscular: 'Muscular',
      bulky: 'Bulky',
      heavyset: 'Heavyset',
      average: 'Average',
      curvaceous: 'Curvaceous',
      curvy_athletic: 'Curvy Athletic',
      hourglass: 'Hourglass',
    };
    return labels[build] || build;
  };

  const getCoveringLabel = (covering: string, type: 'hijab' | 'beard') => {
    if (type === 'hijab') {
      const labels: Record<string, string> = {
        niqab: 'Niqab',
        hijab: 'Hijab',
        open_hair: 'Open Hair',
        // Legacy values from before the picker was simplified — kept so old
        // profiles with these still saved don't show a raw DB value.
        hijab_abaya: 'Hijab + Abaya',
        hijab_western_clothing: 'Hijab + Western',
      };
      return labels[covering] || covering;
    } else {
      const labels: Record<string, string> = {
        full_beard: 'Full Beard',
        full_sunnah_beard: 'Full Sunnah Beard',
        trimmed_beard: 'Trimmed Beard',
        mustache_only: 'Mustache Only',
        clean_shaven: 'Clean Shaven',
      };
      return labels[covering] || covering;
    }
  };

  const getLocationFlag = (countryName: string) => {
    if (!countryName) return '🌍';
    const country = getCountryByName(countryName);
    return country?.flag || '🌍';
  };

  if (isLoading || !profile) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#F2CC66" />
      </View>
    );
  }

  const isOwnProfile = currentUserId === id;

  if (profile.hidden && !isOwnProfile) {
    return (
      <View style={styles.container}>
        <View style={styles.scrollContent}>
          <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
            <Text style={styles.backButtonText}>← Back</Text>
          </TouchableOpacity>
          <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', paddingTop: 120 }}>
            <Text style={{ fontSize: 48, marginBottom: 16 }}>👁</Text>
            <Text style={[styles.sectionTitle, { textAlign: 'center' }]}>Profile Hidden</Text>
            <Text style={[styles.longText, { textAlign: 'center', color: '#7B8799', marginTop: 8 }]}>
              This member has hidden their profile.
            </Text>
          </View>
        </View>
      </View>
    );
  }

  const coveringType = profileType === 'sister' ? 'hijab' : 'beard';
  const coveringValue = profileType === 'sister'
    ? profile.hijab_commitment
    : profile.beard_commitment;

  const age = calculateAge(profile.date_of_birth);
  // Determine what bottom buttons to show
  const isMatched =
    interestStatus === 'accepted' || receivedInterestStatus === 'accepted';
  const isRejectedByThem = interestStatus === 'rejected';
  const isRejectedByYou = receivedInterestStatus === 'rejected';
  const showReceivedInterestButtons = !isOwnProfile && receivedInterestId && receivedInterestStatus === 'pending';
  const showExpressInterestButton = !isOwnProfile && !interestId && !showReceivedInterestButtons && !isMatched && !isRejectedByThem && !isRejectedByYou;
  const showWithdrawButton = !isOwnProfile && interestId && interestStatus === 'pending' && !showReceivedInterestButtons;

  return (
    <View style={styles.container}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.topRow}>
          <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
            <Text style={styles.backButtonText}>← Back</Text>
          </TouchableOpacity>
          {!isOwnProfile && (
            <TouchableOpacity onPress={() => setShowReportModal(true)}>
              <Text style={styles.reportButtonText}>Report</Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.headerRow}>
          <Text style={styles.username}>{profile.username}</Text>
          {age != null && <Text style={styles.age}>{age}</Text>}
          <View style={styles.onlineStatusRow}>
            <View style={[styles.onlineDot, isOnline(profile.last_active_at) && styles.onlineDotActive]} />
            <Text style={styles.onlineStatusText}>{getStatusLabel(profile.last_active_at)}</Text>
          </View>
        </View>

        {/* Wali-registered badge */}
        {profileType === 'sister' && profile.applied_by_wali && (
          <View style={styles.verificationRow}>
            <View style={styles.waliBadge}>
              <Text style={styles.waliBadgeText}>Profile registered by Wali</Text>
            </View>
          </View>
        )}

        {/* Verification badges */}
        <View style={styles.verificationRow}>
          {masjidStatus === 'verified' && profileMasjid ? (
            <View style={styles.verificationBadge}>
              <Text style={styles.verificationText}>🕌 {profileMasjid.name} (Verified)</Text>
            </View>
          ) : masjidStatus === 'pending' ? (
            <View style={styles.pendingBadge}>
              <Text style={styles.pendingBadgeText}>🕌 {profileMasjid?.name ? `${profileMasjid.name} (Pending)` : 'Affiliation Pending'}</Text>
            </View>
          ) : masjidStatus === 'rejected' ? (
            <View style={styles.noneBadge}>
              <Text style={styles.noneBadgeText}>🕌 {profileMasjid?.name ? `${profileMasjid.name} (Not Confirmed)` : 'Affiliation Not Confirmed'}</Text>
            </View>
          ) : (
            <View style={styles.noneBadge}>
              <Text style={styles.noneBadgeText}>🕌 No Masjid Affiliation</Text>
            </View>
          )}
          {referenceStatus === 'verified' ? (
            <View style={styles.verificationBadge}>
              <Text style={styles.verificationText}>✓ Reference Verified</Text>
            </View>
          ) : referenceStatus === 'pending' ? (
            <View style={styles.pendingBadge}>
              <Text style={styles.pendingBadgeText}>⏳ Reference Pending</Text>
            </View>
          ) : (
            <View style={styles.noneBadge}>
              <Text style={styles.noneBadgeText}>✗ No References</Text>
            </View>
          )}
        </View>

        <View style={styles.locationRow}>
          <Text style={styles.flag}>{getLocationFlag(profile.location_country)}</Text>
          <Text style={styles.locationText}>{profile.location_city ? `${profile.location_city}, ${profile.location_country}` : profile.location_country}</Text>
        </View>

        {/* BASIC INFO */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Basic Information</Text>

          <View style={styles.infoGrid}>
            {profile.ethnicity && (
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Ethnicity</Text>
                <Text style={styles.infoValue}>{profile.ethnicity}</Text>
              </View>
            )}

            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Marital Status</Text>
              <Text style={styles.infoValue}>{getMaritalStatusLabel(profile.marital_status)}</Text>
            </View>

            {profile.build && (
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Build</Text>
                <Text style={styles.infoValue}>{getBuildLabel(profile.build)}</Text>
              </View>
            )}

            {profile.occupation && (
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Occupation</Text>
                <Text style={styles.infoValue}>{profile.occupation}</Text>
              </View>
            )}

            {profile.prayer_consistency && (
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Prayer</Text>
                <Text style={styles.infoValue}>
                  {({
                    '5x_daily': '5x daily',
                    as_much_as_possible: 'As much as possible',
                    never: 'Never',
                    // Legacy values from before the picker was simplified.
                    always_on_time: 'Always on time',
                    usually_on_time: 'Usually on time',
                    sometimes_miss: 'Sometimes misses',
                    struggling: 'Working on it',
                  } as Record<string, string>)[profile.prayer_consistency] ?? profile.prayer_consistency}
                </Text>
              </View>
            )}

            {profile.aqeedah && (
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Aqeedah</Text>
                <Text style={styles.infoValue}>
                  {({
                    salafi_ahlul_hadith: 'Salafi/Ahlul Hadith',
                    other: 'Other',
                  } as Record<string, string>)[profile.aqeedah] ?? profile.aqeedah}
                </Text>
              </View>
            )}

            {coveringValue && (
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>{profileType === 'sister' ? 'Hijab' : 'Beard'}</Text>
                <Text style={styles.infoValue}>{getCoveringLabel(coveringValue, coveringType)}</Text>
              </View>
            )}

            {profile.children !== undefined && (
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Has Children</Text>
                <Text style={styles.infoValue}>{profile.children ? 'Yes' : 'No'}</Text>
              </View>
            )}

            {profile.open_to_hijrah !== undefined && (
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Open to Hijrah</Text>
                <Text style={styles.infoValue}>{profile.open_to_hijrah ? 'Yes' : 'No'}</Text>
              </View>
            )}

            {profileType === 'sister' && profile.open_to_polygyny !== undefined && (
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Open to Polygyny</Text>
                <Text style={styles.infoValue}>{profile.open_to_polygyny ? 'Yes' : 'No'}</Text>
              </View>
            )}

            {profile.disabilities ? (
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Disabilities</Text>
                <Text style={styles.infoValue}>{profile.disabilities}</Text>
              </View>
            ) : null}
          </View>
        </View>

        {/* PERSONALITY */}
        {profile.personality ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Personality</Text>
            <Text style={styles.longText}>{profile.personality}</Text>
          </View>
        ) : null}

        {/* HOBBIES & INTERESTS */}
        {profile.hobbies_and_interests ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Hobbies & Interests</Text>
            <Text style={styles.longText}>{profile.hobbies_and_interests}</Text>
          </View>
        ) : null}

        {/* LIVING ARRANGEMENTS */}
        {profile.living_arrangements ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Living Arrangements</Text>
            <Text style={styles.longText}>
              {({
                own_property_no_mortgage: 'Own property (no mortgage)',
                own_property_with_mortgage: 'Own property (with mortgage)',
                renting: 'Renting',
                with_family: 'With family',
                flexible: 'Flexible',
                // Legacy values from before the mortgage split was added.
                own_property: 'Own property',
                student_accommodation: 'Student accommodation',
              } as Record<string, string>)[profile.living_arrangements] ?? profile.living_arrangements}
            </Text>
          </View>
        ) : null}

        {/* SPOUSE CRITERIA */}
        {profile.other_spouse_criteria ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Spouse Criteria</Text>
            <Text style={styles.longText}>{profile.other_spouse_criteria}</Text>
          </View>
        ) : null}

        {/* DEALBREAKERS */}
        {profile.dealbreakers ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Dealbreakers</Text>
            <Text style={styles.longText}>{profile.dealbreakers}</Text>
          </View>
        ) : null}

        {/* WALI CONTACT - Only shows for brothers viewing sisters with accepted interest */}
        {canViewWali && waliContact && profileType === 'sister' && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>👤 Wali Contact</Text>

            <View style={styles.waliCard}>
              <View style={styles.waliHeader}>
                <Text style={styles.waliHeaderText}>
                  ✨ Interest Accepted
                </Text>
                <Text style={styles.waliSubtext}>
                  Contact the Wali to proceed with the marriage process
                </Text>
              </View>

              <View style={styles.waliInfo}>
                <View style={styles.waliRow}>
                  <Text style={styles.waliLabel}>Name:</Text>
                  <Text style={styles.waliValue}>{waliContact.name}</Text>
                </View>

                <View style={styles.waliRow}>
                  <Text style={styles.waliLabel}>Relationship:</Text>
                  <Text style={styles.waliValue}>{waliContact.relationship}</Text>
                </View>

                {waliContact.phone && (
                  <View style={styles.waliRow}>
                    <Text style={styles.waliLabel}>Phone:</Text>
                    <Text style={styles.waliValue}>{waliContact.phone}</Text>
                  </View>
                )}

                {waliContact.email && (
                  <View style={styles.waliRow}>
                    <Text style={styles.waliLabel}>Email:</Text>
                    <Text style={styles.waliValue}>{waliContact.email}</Text>
                  </View>
                )}

                {waliContact.preferred_contact && (
                  <View style={styles.waliRow}>
                    <Text style={styles.waliLabel}>Preferred:</Text>
                    <Text style={[styles.waliValue, styles.preferred]}>
                      {waliContact.preferred_contact}
                    </Text>
                  </View>
                )}
              </View>

              <View style={styles.waliButtons}>
                {waliContact.phone && (
                  <TouchableOpacity
                    style={styles.waliButton}
                    onPress={handleCallWali}
                  >
                    <Text style={styles.waliButtonText}>📱 Call Wali</Text>
                  </TouchableOpacity>
                )}

                {waliContact.email && (
                  <TouchableOpacity
                    style={styles.waliButton}
                    onPress={handleEmailWali}
                  >
                    <Text style={styles.waliButtonText}>✉️  Email Wali</Text>
                  </TouchableOpacity>
                )}
              </View>

              <Text style={styles.waliReminder}>
                ☪️  Remember: All communication should be conducted with Islamic etiquette and respect for the Wali's role.
              </Text>
            </View>
          </View>
        )}

        {/* BROTHER CONTACT - Only shows for sisters viewing brothers with accepted interest */}
        {canViewBrotherPhone && profile?.phone && profileType === 'brother' && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>📱 Contact Details</Text>

            <View style={styles.waliCard}>
              <View style={styles.waliHeader}>
                <Text style={styles.waliHeaderText}>
                  ✨ Interest Accepted
                </Text>
                <Text style={styles.waliSubtext}>
                  Share this contact with your Wali to proceed
                </Text>
              </View>

              <View style={styles.waliInfo}>
                <View style={styles.waliRow}>
                  <Text style={styles.waliLabel}>Name:</Text>
                  <Text style={styles.waliValue}>{profile.first_name} {profile.last_name}</Text>
                </View>
                <View style={styles.waliRow}>
                  <Text style={styles.waliLabel}>Phone:</Text>
                  <Text style={styles.waliValue}>{profile.phone}</Text>
                </View>
              </View>

              <TouchableOpacity
                style={styles.waliButton}
                onPress={() => Linking.openURL(`tel:${profile.phone}`)}
              >
                <Text style={styles.waliButtonText}>📱 Call</Text>
              </TouchableOpacity>

              <Text style={[styles.waliReminder, { marginTop: 12 }]}>
                ☪️  Remember: All communication should be conducted with Islamic etiquette. Share this with your Wali.
              </Text>
            </View>
          </View>
        )}

        {/* NIKKAH SERVICES - Only shows when matched, for masjids that offer the service */}
        {isMatched && (profileMasjid?.marriage_service_url || currentUserMasjid?.marriage_service_url) && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>🕌 Nikkah Services</Text>

            {profileMasjid?.marriage_service_url && (
              <View style={[styles.nikkahCard, currentUserMasjid?.marriage_service_url ? { marginBottom: 12 } : undefined]}>
                <Text style={styles.nikkahText}>
                  {profileMasjid.name} offers a nikkah service
                </Text>
                <TouchableOpacity onPress={() => Linking.openURL(profileMasjid.marriage_service_url!)}>
                  <Text style={styles.nikkahLink}>Explore it here →</Text>
                </TouchableOpacity>
              </View>
            )}

            {currentUserMasjid?.marriage_service_url && currentUserMasjid.id !== profileMasjid?.id && (
              <View style={styles.nikkahCard}>
                <Text style={styles.nikkahText}>
                  {currentUserMasjid.name} offers a nikkah service
                </Text>
                <TouchableOpacity onPress={() => Linking.openURL(currentUserMasjid.marriage_service_url!)}>
                  <Text style={styles.nikkahLink}>Explore it here →</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        )}

      </ScrollView>

      {/* Report Modal */}
      <Modal
        visible={showReportModal}
        transparent
        animationType="fade"
        onRequestClose={() => { Keyboard.dismiss(); setShowReportModal(false); }}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ flex: 1 }}
        >
          <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
            <View style={styles.modalOverlay}>
              <TouchableWithoutFeedback>
                <View style={styles.modalCard}>
                  <Text style={styles.modalTitle}>Report User</Text>
                  <Text style={styles.modalSubtitle}>
                    Describe the issue with {profile?.username}'s profile. We review all reports.
                  </Text>
                  <TextInput
                    style={styles.modalInput}
                    placeholder="Describe the issue..."
                    placeholderTextColor="#9CA3AF"
                    value={reportReason}
                    onChangeText={setReportReason}
                    multiline
                    numberOfLines={4}
                    textAlignVertical="top"
                    blurOnSubmit
                    returnKeyType="done"
                    onSubmitEditing={Keyboard.dismiss}
                  />
                  <View style={styles.modalButtons}>
                    <TouchableOpacity
                      style={styles.modalCancel}
                      onPress={() => { Keyboard.dismiss(); setShowReportModal(false); setReportReason(''); }}
                    >
                      <Text style={styles.modalCancelText}>Cancel</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.modalSubmit, isSubmittingReport && { opacity: 0.5 }]}
                      onPress={handleSubmitReport}
                      disabled={isSubmittingReport}
                    >
                      <Text style={styles.modalSubmitText}>
                        {isSubmittingReport ? 'Submitting...' : 'Submit Report'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </TouchableWithoutFeedback>
            </View>
          </TouchableWithoutFeedback>
        </KeyboardAvoidingView>
      </Modal>

      {/* Bottom Buttons */}
      {!isOwnProfile && (
        <View style={styles.bottomContainer}>
          {masjidFilterEnabled && !myImamVerified && profile?.imam_verified && (
            <View style={styles.filterBannerBlocked}>
              <Text style={styles.filterBannerTitle}>🕌 Masjid verification required</Text>
              <Text style={styles.filterBannerText}>
                This member is masjid-verified. Complete your masjid verification to express interest in them. They can still express interest in you.
              </Text>
            </View>
          )}
          {masjidFilterEnabled && myImamVerified && !profile?.imam_verified && (
            <View style={styles.filterBannerInfo}>
              <Text style={styles.filterBannerTitle}>🕌 Not yet masjid-verified</Text>
              <Text style={styles.filterBannerText}>
                This member has not yet completed masjid verification. You can still express interest in them.
              </Text>
            </View>
          )}
          {showReceivedInterestButtons && (
            <View style={styles.twoButtonContainer}>
              <TouchableOpacity
                style={styles.acceptButton}
                onPress={handleAcceptInterest}
                disabled={isAccepting}
              >
                <Text style={styles.acceptButtonText}>
                  {isAccepting ? 'Accepting...' : 'Accept Interest'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.rejectButton}
                onPress={handleRejectInterest}
                disabled={isRejecting}
              >
                <Text style={styles.rejectButtonText}>
                  {isRejecting ? 'Rejecting...' : 'Reject Interest'}
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {showExpressInterestButton && (() => {
            const blockedByFilter = masjidFilterEnabled && !myImamVerified && profile?.imam_verified;
            return (
              <TouchableOpacity
                style={[styles.primaryButton, blockedByFilter && styles.primaryButtonDisabled]}
                onPress={handleExpressInterest}
                disabled={isExpressing || !!blockedByFilter}
              >
                <Text style={styles.primaryButtonText}>
                  {isExpressing ? 'Processing...' : blockedByFilter ? '🕌 Verification Required' : 'Express Interest'}
                </Text>
              </TouchableOpacity>
            );
          })()}

          {showWithdrawButton && (
            <TouchableOpacity
              style={styles.secondaryButton}
              onPress={handleWithdrawInterest}
            >
              <Text style={styles.secondaryButtonText}>Withdraw Interest</Text>
            </TouchableOpacity>
          )}

          {!isOwnProfile && isMatched && (
            <View style={styles.matchedButton}>
              <Text style={styles.matchedButtonText}>Matched</Text>
            </View>
          )}

          {!isOwnProfile && isRejectedByThem && !isMatched && (
            <View style={styles.rejectedButton}>
              <Text style={styles.rejectedButtonText}>Rejected (by them)</Text>
            </View>
          )}

          {!isOwnProfile && isRejectedByYou && !isMatched && (
            <View style={styles.rejectedButton}>
              <Text style={styles.rejectedButtonText}>Rejected (by you)</Text>
            </View>
          )}
        </View>
      )}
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
    paddingBottom: 140,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  backButton: {},
  backButtonText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 16,
    color: '#F2CC66',
  },
  reportButtonText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    color: '#B7312C',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 28,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 24,
    width: '100%',
  },
  modalTitle: {
    fontFamily: 'PlayfairDisplay_700Bold_Italic',
    fontSize: 22,
    color: '#070A12',
    marginBottom: 8,
  },
  modalSubtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    color: '#7B8799',
    lineHeight: 20,
    marginBottom: 16,
  },
  modalInput: {
    backgroundColor: '#F7F8FB',
    borderWidth: 1,
    borderColor: '#E7EAF0',
    borderRadius: 8,
    padding: 12,
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    color: '#070A12',
    minHeight: 100,
    marginBottom: 20,
  },
  modalButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  modalCancel: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E7EAF0',
    alignItems: 'center',
  },
  modalCancelText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14,
    color: '#7B8799',
  },
  modalSubmit: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 8,
    backgroundColor: '#B7312C',
    alignItems: 'center',
  },
  modalSubmitText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14,
    color: '#FFFFFF',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 8,
  },
  username: {
    fontFamily: 'PlayfairDisplay_700Bold_Italic',
    fontSize: 36,
    lineHeight: 48,
    color: '#070A12',
  },
  age: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 24,
    lineHeight: 29,
    color: '#7B8799',
  },
  onlineStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginLeft: 'auto',
  },
  onlineDot: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
    backgroundColor: '#B0B6C2',
  },
  onlineDotActive: {
    backgroundColor: '#3FB864',
  },
  onlineStatusText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 13,
    lineHeight: 16,
    color: '#7B8799',
  },
  verificationRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 20,
    flexWrap: 'wrap',
  },
  verificationBadge: {
    backgroundColor: '#EAF5EE',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#17803A',
  },
  verificationText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
    lineHeight: 15,
    color: '#17803A',
  },
  pendingBadge: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#B45309',
  },
  pendingBadgeText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
    lineHeight: 15,
    color: '#B45309',
  },
  noneBadge: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  noneBadgeText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
    lineHeight: 15,
    color: '#94A3B8',
  },
  waliBadge: {
    backgroundColor: 'rgba(242, 204, 102, 0.15)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(242, 204, 102, 0.4)',
  },
  waliBadgeText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
    lineHeight: 15,
    color: '#F2CC66',
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 32,
  },
  flag: {
    fontSize: 24,
  },
  locationText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 16,
    lineHeight: 19,
    color: '#7B8799',
  },
  section: {
    marginBottom: 32,
  },
  sectionTitle: {
    fontFamily: 'PlayfairDisplay_700Bold',
    fontSize: 24,
    lineHeight: 32,
    color: '#070A12',
    marginBottom: 16,
  },
  infoGrid: {
    gap: 0,
  },
  infoRow: {
    flexDirection: 'row',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E7EAF0',
    gap: 12,
  },
  infoLabel: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    lineHeight: 17,
    color: '#7B8799',
    width: 120,
    flexShrink: 0,
  },
  infoValue: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14,
    lineHeight: 17,
    color: '#070A12',
    flex: 1,
    flexWrap: 'wrap',
  },
  longText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 16,
    lineHeight: 24,
    color: '#070A12',
  },
  waliCard: {
    backgroundColor: '#FFF9E6',
    borderRadius: 12,
    padding: 20,
    borderWidth: 1,
    borderColor: '#F2CC66',
  },
  waliHeader: {
    marginBottom: 16,
  },
  waliHeaderText: {
    fontFamily: 'PlayfairDisplay_600SemiBold',
    fontSize: 18,
    lineHeight: 24,
    color: '#070A12',
    marginBottom: 4,
  },
  waliSubtext: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    lineHeight: 18,
    color: '#7B8799',
  },
  waliInfo: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    padding: 16,
    marginBottom: 16,
  },
  waliRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#E7EAF0',
  },
  waliLabel: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14,
    color: '#7B8799',
  },
  waliValue: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    color: '#070A12',
    flex: 1,
    textAlign: 'right',
  },
  preferred: {
    color: '#17803A',
    fontFamily: 'Inter_600SemiBold',
  },
  waliButtons: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 16,
  },
  waliButton: {
    flex: 1,
    backgroundColor: '#070A12',
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  waliButtonText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 15,
    color: '#F2CC66',
  },
  waliReminder: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    lineHeight: 18,
    color: '#7B8799',
    textAlign: 'center',
  },
  bottomContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 28,
    paddingVertical: 20,
    paddingBottom: 40,
    borderTopWidth: 1,
    borderTopColor: '#E7EAF0',
  },
  primaryButton: {
    backgroundColor: '#070A12',
    borderRadius: 8,
    paddingVertical: 16,
    alignItems: 'center',
  },
  primaryButtonDisabled: {
    backgroundColor: '#1A1F2E',
    opacity: 0.6,
  },
  primaryButtonText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 16,
    color: '#F2CC66',
  },
  filterBannerBlocked: {
    backgroundColor: '#FEF3C7',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#F59E0B',
    padding: 14,
    marginBottom: 12,
  },
  filterBannerInfo: {
    backgroundColor: '#F7F8FB',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E7EAF0',
    padding: 14,
    marginBottom: 12,
  },
  filterBannerTitle: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
    color: '#070A12',
    marginBottom: 4,
  },
  filterBannerText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    color: '#6B7280',
    lineHeight: 17,
  },
  twoButtonContainer: {
    flexDirection: 'column',
    gap: 12,
  },
  acceptButton: {
    backgroundColor: '#17803A',
    borderRadius: 8,
    paddingVertical: 16,
    alignItems: 'center',
  },
  acceptButtonText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 16,
    color: '#FFFFFF',
  },
  rejectButton: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E03A3A',
    borderRadius: 8,
    paddingVertical: 16,
    alignItems: 'center',
  },
  rejectButtonText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 16,
    color: '#E03A3A',
  },
  secondaryButton: {
    backgroundColor: '#F7F8FB',
    borderWidth: 1,
    borderColor: '#E7EAF0',
    borderRadius: 8,
    paddingVertical: 16,
    alignItems: 'center',
  },
  secondaryButtonText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 16,
    color: '#070A12',
  },
  matchedButton: {
    backgroundColor: '#EAF5EE',
    borderWidth: 1,
    borderColor: '#17803A',
    borderRadius: 8,
    paddingVertical: 16,
    alignItems: 'center',
  },
  matchedButtonText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 16,
    color: '#17803A',
  },
  rejectedButton: {
    backgroundColor: '#FDF2F2',
    borderWidth: 1,
    borderColor: '#E03A3A',
    borderRadius: 8,
    paddingVertical: 16,
    alignItems: 'center',
  },
  rejectedButtonText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 16,
    color: '#E03A3A',
  },
  nikkahCard: {
    backgroundColor: '#EAF5EE',
    borderRadius: 12,
    padding: 20,
    borderWidth: 1,
    borderColor: '#17803A',
  },
  nikkahText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 15,
    lineHeight: 22,
    color: '#070A12',
    marginBottom: 8,
  },
  nikkahLink: {
    fontFamily: 'Inter_700Bold',
    fontSize: 15,
    color: '#17803A',
  },
});
