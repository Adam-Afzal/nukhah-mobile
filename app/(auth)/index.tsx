// app/(auth)/index.tsx
import { AnimatedPressable } from '@/components/AnimatedPressable';
import { CompatibilityProfile, calculateHardRuleScore, combineCompatibilityScores, findMatchesForBrother, findMatchesForSister, scoreSpecificProfiles } from '@/lib/embeddingService';
import { COUNTRIES, ETHNICITIES, getCountryByName, getEthnicityByName } from '@/lib/locationData';
import { getStatusLabel, isOnline } from '@/lib/onlineStatus';
import { registerForPushNotifications } from '@/lib/pushService';
import { supabase } from '@/lib/supabase';
import { useUnreadNotifications } from '@/lib/useUnreadNotifications';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Line, Path } from 'react-native-svg';

type Tab = 'local' | 'discover';

// Anyone at or above this compatibility_score gets pulled into the "Top
// Matches" section instead of the regular sorted list, capped at the top N
// by score (ties broken by the unrounded score itself, not display order).
const TOP_MATCH_THRESHOLD = 0.7;
const MAX_TOP_MATCHES = 10;

interface Profile {
  id: string;
  username: string;
  location_country: string;
  location_city: string;
  ethnicity: string;
  marital_status: string;
  build?: string;
  date_of_birth?: string;
  prayer_consistency?: string;
  preferred_ethnicity?: string[];
  living_arrangements?: string;
  open_to_hijrah?: boolean;
  willing_to_relocate?: boolean;
  last_active_at?: string;
  // Sister-only fields
  open_to_polygyny?: boolean;
  hijab_commitment?: string;
  applied_by_wali?: boolean;
  // Enriched from joins
  masjid_name?: string;
  imam_name?: string;
  masjid_id?: string;
  is_masjid_affiliated?: boolean;
  masjid_affiliation_status?: 'verified' | 'pending' | 'rejected' | 'none';
  reference_status?: 'verified' | 'pending' | 'none';
  compatibility_score?: number;
}

interface Filters {
  searchText: string;
  country: string[];
  city: string;
  ethnicity: string[];
  build: string[];
  covering: string[];
  polygyny: 'any' | 'open' | 'monogamy';
  maritalStatus: string[];
  masjid: string;
  imam: string;
}

// Navigation Icons
const InterestsIcon = ({ active }: { active: boolean }) => (
  <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
    <Path
      d="M20.84 4.61C20.3292 4.099 19.7228 3.69364 19.0554 3.41708C18.3879 3.14052 17.6725 2.99817 16.95 2.99817C16.2275 2.99817 15.5121 3.14052 14.8446 3.41708C14.1772 3.69364 13.5708 4.099 13.06 4.61L12 5.67L10.94 4.61C9.9083 3.57831 8.50903 2.99871 7.05 2.99871C5.59096 2.99871 4.19169 3.57831 3.16 4.61C2.1283 5.64169 1.54871 7.04097 1.54871 8.5C1.54871 9.95903 2.1283 11.3583 3.16 12.39L4.22 13.45L12 21.23L19.78 13.45L20.84 12.39C21.351 11.8792 21.7563 11.2728 22.0329 10.6053C22.3095 9.93789 22.4518 9.22248 22.4518 8.5C22.4518 7.77752 22.3095 7.0621 22.0329 6.39464C21.7563 5.72718 21.351 5.12075 20.84 4.61Z"
      stroke={active ? '#F2CC66' : '#7B8799'}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

const SearchIcon = ({ active }: { active: boolean }) => (
  <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
    <Circle
      cx={11}
      cy={11}
      r={8}
      stroke={active ? '#F2CC66' : '#7B8799'}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <Path
      d="M21 21L16.65 16.65"
      stroke={active ? '#F2CC66' : '#7B8799'}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

const NotificationsIcon = ({ active, count }: { active: boolean; count?: number }) => (
  <View style={{ position: 'relative' }}>
    <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
      <Path
        d="M18 8C18 6.4087 17.3679 4.88258 16.2426 3.75736C15.1174 2.63214 13.5913 2 12 2C10.4087 2 8.88258 2.63214 7.75736 3.75736C6.63214 4.88258 6 6.4087 6 8C6 15 3 17 3 17H21C21 17 18 15 18 8Z"
        stroke={active ? '#F2CC66' : '#7B8799'}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M13.73 21C13.5542 21.3031 13.3019 21.5547 12.9982 21.7295C12.6946 21.9044 12.3504 21.9965 12 21.9965C11.6496 21.9965 11.3054 21.9044 11.0018 21.7295C10.6982 21.5547 10.4458 21.3031 10.27 21"
        stroke={active ? '#F2CC66' : '#7B8799'}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
    {(count !== undefined && count > 0) && (
      <View style={styles.notificationBadge}>
        <Text style={styles.notificationCount}>
          {count > 99 ? '99+' : String(count)}
        </Text>
      </View>
    )}
  </View>
);

const SettingsIcon = ({ active }: { active: boolean }) => (
  <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
    <Circle
      cx={12}
      cy={12}
      r={3}
      stroke={active ? '#F2CC66' : '#7B8799'}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <Path
      d="M12 1V3"
      stroke={active ? '#F2CC66' : '#7B8799'}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <Path
      d="M12 21V23"
      stroke={active ? '#F2CC66' : '#7B8799'}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <Path
      d="M4.22 4.22L5.64 5.64"
      stroke={active ? '#F2CC66' : '#7B8799'}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <Path
      d="M18.36 18.36L19.78 19.78"
      stroke={active ? '#F2CC66' : '#7B8799'}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <Path
      d="M1 12H3"
      stroke={active ? '#F2CC66' : '#7B8799'}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <Path
      d="M21 12H23"
      stroke={active ? '#F2CC66' : '#7B8799'}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <Path
      d="M4.22 19.78L5.64 18.36"
      stroke={active ? '#F2CC66' : '#7B8799'}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <Path
      d="M18.36 5.64L19.78 4.22"
      stroke={active ? '#F2CC66' : '#7B8799'}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

const FilterIcon = () => (
  <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
    <Line x1={3} y1={6} x2={21} y2={6} stroke="#070A12" strokeWidth={2} strokeLinecap="round" />
    <Line x1={3} y1={12} x2={21} y2={12} stroke="#070A12" strokeWidth={2} strokeLinecap="round" />
    <Line x1={3} y1={18} x2={21} y2={18} stroke="#070A12" strokeWidth={2} strokeLinecap="round" />
  </Svg>
);

export default function SearchScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<Tab>('discover');
  const [sortBy, setSortBy] = useState<'compatibility' | 'last_active'>('compatibility');
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [filteredProfiles, setFilteredProfiles] = useState<Profile[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [accountType, setAccountType] = useState<'brother' | 'sister' | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [currentUserMasjidId, setCurrentUserMasjidId] = useState<string | null>(null);
  const [currentUserMasjidName, setCurrentUserMasjidName] = useState<string | null>(null);
  const [currentUserCompatProfile, setCurrentUserCompatProfile] = useState<CompatibilityProfile | null>(null);
  const pushSetupDone = useRef(false);
  const [filterModalVisible, setFilterModalVisible] = useState(false);
  const [ethnicitySearch, setEthnicitySearch] = useState('');
  const [showEthnicityDropdown, setShowEthnicityDropdown] = useState(false);
  const [countrySearch, setCountrySearch] = useState('');
  const [showCountryDropdown, setShowCountryDropdown] = useState(false);
  const [citySearch, setCitySearch] = useState('');
  const [showCityDropdown, setShowCityDropdown] = useState(false);
  const [masjidList, setMasjidList] = useState<{ id: string; name: string }[]>([]);
  const [masjidSearch, setMasjidSearch] = useState('');
  const [showMasjidDropdown, setShowMasjidDropdown] = useState(false);
  const [imamList, setImamList] = useState<{ id: string; name: string }[]>([]);
  const [imamSearch, setImamSearch] = useState('');
  const [showImamDropdown, setShowImamDropdown] = useState(false);
  const { unreadCount } = useUnreadNotifications();
  
  const [filters, setFilters] = useState<Filters>({
    searchText: '',
    country: [],
    city: '',
    ethnicity: [],
    build: [],
    covering: [],
    polygyny: 'any',
    maritalStatus: [],
    masjid: '',
    imam: '',
  });

  useEffect(() => {
    loadUserAccountType();
  }, []);

  useEffect(() => {
    if (accountType && currentUserId) {
      loadProfiles();
    }
  }, [activeTab, accountType, currentUserId, currentUserMasjidId]);

  useEffect(() => {
    applyFilters();
  }, [profiles, filters]);

  const loadUserAccountType = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data: brotherProfile } = await supabase
        .from('brother')
        .select('id, ethnicity, preferred_ethnicity, living_arrangements, marital_status, open_to_hijrah, willing_to_relocate, masjid_id, imam_verified')
        .eq('user_id', user.id)
        .maybeSingle();

      if (brotherProfile) {
        setAccountType('brother');
        setCurrentUserId(brotherProfile.id);
        setCurrentUserCompatProfile({
          id: brotherProfile.id,
          type: 'brother',
          ethnicity: brotherProfile.ethnicity,
          preferred_ethnicity: brotherProfile.preferred_ethnicity,
          living_arrangements: brotherProfile.living_arrangements,
          marital_status: brotherProfile.marital_status,
          open_to_hijrah: brotherProfile.open_to_hijrah,
          willing_to_relocate: brotherProfile.willing_to_relocate,
        });

        if (brotherProfile.imam_verified && brotherProfile.masjid_id) {
          setCurrentUserMasjidId(brotherProfile.masjid_id as string);
          const { data: masjid } = await supabase.from('masjid').select('name').eq('id', brotherProfile.masjid_id).single();
          setCurrentUserMasjidName(masjid?.name || null);
        }

        await setupPush(brotherProfile.id, 'brother');
        return;
      }

      const { data: sisterProfile } = await supabase
        .from('sister')
        .select('id, ethnicity, preferred_ethnicity, living_arrangements, open_to_polygyny, open_to_hijrah, willing_to_relocate, masjid_id, imam_verified')
        .eq('user_id', user.id)
        .maybeSingle();

      if (sisterProfile) {
        setAccountType('sister');
        setCurrentUserId(sisterProfile.id);
        setCurrentUserCompatProfile({
          id: sisterProfile.id,
          type: 'sister',
          ethnicity: sisterProfile.ethnicity,
          preferred_ethnicity: sisterProfile.preferred_ethnicity,
          living_arrangements: sisterProfile.living_arrangements,
          open_to_polygyny: sisterProfile.open_to_polygyny,
          open_to_hijrah: sisterProfile.open_to_hijrah,
          willing_to_relocate: sisterProfile.willing_to_relocate,
        });

        if (sisterProfile.imam_verified && sisterProfile.masjid_id) {
          setCurrentUserMasjidId(sisterProfile.masjid_id as string);
          const { data: masjid } = await supabase.from('masjid').select('name').eq('id', sisterProfile.masjid_id).single();
          setCurrentUserMasjidName(masjid?.name || null);
        }

        await setupPush(sisterProfile.id, 'sister');
      }
    } catch (error) {
      console.error('Error loading account type:', error);
    }
  };

  const setupPush = async (profileId: string, profileType: 'brother' | 'sister') => {
    if (pushSetupDone.current) return;
    pushSetupDone.current = true;
    try {
      await registerForPushNotifications(profileId, profileType);
    } catch (error) {
      console.error('Error setting up push notifications:', error);
    }
  };

  const calculateAge = (dateOfBirth: string | undefined): number | null => {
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

  const loadProfiles = async () => {
    setIsLoading(true);
    try {
      if (activeTab === 'local') {
        await loadLocalMatches();
      } else {
        await loadRegularProfiles();
      }
    } catch (error) {
      console.error('Error loading profiles:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const loadLocalMatches = async () => {
    if (!currentUserId || !accountType || !currentUserMasjidId) {
      setProfiles([]);
      return;
    }

    try {
      const targetTable = accountType === 'brother' ? 'sister' : 'brother';
      const targetUserType = accountType === 'brother' ? 'sister' : 'brother';
      const extraFields = targetTable === 'sister' ? ', open_to_polygyny, hijab_commitment, applied_by_wali' : '';

      let enrichedProfiles: Profile[] = [];

      if (currentUserMasjidId) {
        const { data: profileDetails, error } = await supabase
          .from(targetTable)
          .select(`id, username, location_country, location_city, ethnicity, marital_status, build, date_of_birth, prayer_consistency, preferred_ethnicity, living_arrangements, open_to_hijrah, willing_to_relocate, is_masjid_affiliated, imam_verified, hidden, last_active_at, masjid:masjid_id(id, name)${extraFields}`)
          .eq('masjid_id', currentUserMasjidId)
          .eq('imam_verified', true)
          .eq('hidden', false);

        if (error) throw error;

        if (profileDetails && profileDetails.length > 0) {
          const profileIds = profileDetails.map((p: any) => p.id);

          const { data: localRefs } = await supabase
            .from('reference_verification_status')
            .select('user_id, verification_status')
            .eq('user_type', targetUserType)
            .in('user_id', profileIds);

          enrichedProfiles = profileDetails.map((profile: any) => {
            const masjid = Array.isArray(profile.masjid) ? profile.masjid[0] : profile.masjid;
            const refs = (localRefs || []).filter((r: any) => r.user_id === profile.id);
            let refStatus: 'verified' | 'pending' | 'none';
            if (refs.some((r: any) => r.verification_status === 'verified')) refStatus = 'verified';
            else if (refs.some((r: any) => r.verification_status === 'pending')) refStatus = 'pending';
            else refStatus = 'none';
            return {
              ...profile,
              masjid_id: masjid?.id,
              masjid_name: masjid?.name,
              masjid_affiliation_status: 'verified' as const,
              reference_status: refStatus,
            };
          });
        }
      }

      // Score all local profiles
      const allIds = enrichedProfiles.map(p => p.id);
      const vectorScores = await scoreSpecificProfiles(currentUserId, accountType, allIds);

      const scored = enrichedProfiles.map(profile => {
        const vectorScore = vectorScores.get(profile.id) ?? null;
        const hardRuleScore = currentUserCompatProfile
          ? calculateHardRuleScore(currentUserCompatProfile, profile)
          : 0.5;
        return {
          ...profile,
          compatibility_score: combineCompatibilityScores(vectorScore, hardRuleScore),
        };
      });

      scored.sort((a, b) => (b.compatibility_score ?? 0) - (a.compatibility_score ?? 0));
      setProfiles(scored);
    } catch (error) {
      console.error('Error loading local matches:', error);
      setProfiles([]);
    }
  };

  const loadRegularProfiles = async () => {
    if (!currentUserId || !accountType) return;

    try {
      const targetTable = accountType === 'brother' ? 'sister' : 'brother';
      const targetUserType = accountType === 'brother' ? 'sister' : 'brother';
      const extraFields = targetTable === 'sister' ? ', open_to_polygyny, hijab_commitment, applied_by_wali' : '';

      // Always fetch all profile IDs — RPC scores used for ordering only.
      // Profiles without embeddings still appear, sorted to the bottom.
      const [{ data: allIdRows }, matches] = await Promise.all([
        supabase.from(targetTable).select('id').neq('id', currentUserId).eq('hidden', false),
        (accountType === 'brother' ? findMatchesForBrother : findMatchesForSister)(currentUserId, 200).catch(() => null),
      ]);

      const profileIds: string[] = (allIdRows || []).map((r: any) => r.id);
      const vectorScoreMap = new Map<string, number>();
      if (matches) matches.forEach((m: any) => vectorScoreMap.set(m.id, m.vector_score));

      if (profileIds.length === 0) {
        setProfiles([]);
        return;
      }

      const { data: profileDetails, error } = await supabase
        .from(targetTable)
        .select(`id, username, location_country, location_city, ethnicity, marital_status, build, date_of_birth, prayer_consistency, preferred_ethnicity, living_arrangements, open_to_hijrah, willing_to_relocate, is_masjid_affiliated, imam_verified, last_active_at, masjid:masjid_id(id, name)${extraFields}`)
        .in('id', profileIds);

      if (error) throw error;
      if (!profileDetails || profileDetails.length === 0) {
        setProfiles([]);
        return;
      }

      const [references, imamVerifications] = await Promise.all([
        supabase
          .from('reference_verification_status')
          .select('user_id, verification_status')
          .eq('user_type', targetUserType)
          .in('user_id', profileIds),
        supabase
          .from('imam_verification_status')
          .select('user_id, status')
          .eq('user_type', targetUserType)
          .in('user_id', profileIds),
      ]);

      const refStatusMap = new Map<string, 'verified' | 'pending' | 'none'>();
      for (const id of profileIds) {
        const refs = (references.data || []).filter((r: any) => r.user_id === id);
        if (refs.some((r: any) => r.verification_status === 'verified')) refStatusMap.set(id, 'verified');
        else if (refs.some((r: any) => r.verification_status === 'pending')) refStatusMap.set(id, 'pending');
        else refStatusMap.set(id, 'none');
      }

      const imamStatusMap = new Map<string, string>();
      for (const v of imamVerifications.data || []) imamStatusMap.set((v as any).user_id, (v as any).status);

      const scored = profileDetails.map((profile: any) => {
        const masjid = Array.isArray(profile.masjid) ? profile.masjid[0] : profile.masjid;
        const vectorScore = vectorScoreMap.get(profile.id) ?? null;
        const hardRuleScore = currentUserCompatProfile
          ? calculateHardRuleScore(currentUserCompatProfile, profile)
          : 0.5;

        const masjidStatus: 'verified' | 'pending' | 'rejected' | 'none' =
          profile.imam_verified ? 'verified' :
          imamStatusMap.get(profile.id) === 'rejected' ? 'rejected' :
          (profile.is_masjid_affiliated && masjid) ? 'pending' : 'none';

        return {
          ...profile,
          masjid_id: masjid?.id,
          masjid_name: masjid?.name,
          masjid_affiliation_status: masjidStatus,
          reference_status: refStatusMap.get(profile.id) ?? 'none',
          compatibility_score: combineCompatibilityScores(vectorScore, hardRuleScore),
        };
      });

      scored.sort((a, b) => (b.compatibility_score ?? 0) - (a.compatibility_score ?? 0));
      setProfiles(scored);
    } catch (error) {
      console.error('Error loading profiles:', error);
      setProfiles([]);
    }
  };

  const applyFilters = () => {
    let filtered = [...profiles];

    if (filters.searchText) {
      const search = filters.searchText.toLowerCase();
      filtered = filtered.filter(p =>
        p.username.toLowerCase().includes(search) ||
        p.location_country?.toLowerCase().includes(search) ||
        p.location_city?.toLowerCase().includes(search)
      );
    }

    if (filters.country.length > 0) {
      filtered = filtered.filter(p => filters.country.includes(p.location_country));
    }

    if (filters.city) {
      filtered = filtered.filter(p =>
        p.location_city?.toLowerCase().includes(filters.city.toLowerCase())
      );
    }

    if (filters.ethnicity.length > 0) {
      filtered = filtered.filter(p => {
        if (!p.ethnicity) return false;
        return filters.ethnicity.some(sel =>
          p.ethnicity === sel || p.ethnicity.startsWith(`${sel} -`)
        );
      });
    }

    if (filters.build.length > 0) {
      filtered = filtered.filter(p => p.build && filters.build.includes(p.build));
    }

    if (filters.covering.length > 0 && accountType === 'brother') {
      filtered = filtered.filter(p => p.hijab_commitment && filters.covering.includes(p.hijab_commitment));
    }

    if (filters.polygyny !== 'any' && accountType === 'brother') {
      const acceptsPolygyny = filters.polygyny === 'open';
      filtered = filtered.filter(p => p.open_to_polygyny === acceptsPolygyny);
    }

    if (filters.maritalStatus.length > 0) {
      filtered = filtered.filter(p => filters.maritalStatus.includes(p.marital_status));
    }

    if (filters.masjid) {
      filtered = filtered.filter(p => 
        p.masjid_name?.toLowerCase().includes(filters.masjid.toLowerCase())
      );
    }
    
    if (filters.imam) {
      filtered = filtered.filter(p => 
        p.imam_name?.toLowerCase().includes(filters.imam.toLowerCase())
      );
    }

    setFilteredProfiles(filtered);
  };

  const getActiveFilterCount = () => {
    let count = 0;
    if (filters.searchText) count++;
    if (filters.country.length > 0) count++;
    if (filters.city) count++;
    if (filters.ethnicity.length > 0) count++;
    if (filters.build.length > 0) count++;
    if (filters.covering.length > 0) count++;
    if (filters.polygyny !== 'any') count++;
    if (filters.maritalStatus.length > 0) count++;
    if (filters.masjid) count++;
    if (filters.imam) count++;
    return count;
  };

  const clearAllFilters = () => {
    setFilters({
      searchText: '',
      country: [],
      city: '',
      ethnicity: [],
      build: [],
      covering: [],
      polygyny: 'any',
      maritalStatus: [],
      masjid: '',
      imam: '',
    });
  };

  const toggleArrayFilter = (key: keyof Filters, value: string) => {
    const currentArray = filters[key] as string[];
    if (currentArray.includes(value)) {
      setFilters({ ...filters, [key]: currentArray.filter(v => v !== value) });
    } else {
      setFilters({ ...filters, [key]: [...currentArray, value] });
    }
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
      curvaceous: 'Curvaceous',
      curvy_athletic: 'Curvy Athletic',
      hourglass: 'Hourglass',
      lean: 'Lean',
      muscular: 'Muscular',
      bulky: 'Bulky',
      heavyset: 'Heavyset',
      average: 'Average',
    };
    return labels[build] || build;
  };

  const getLocationFlag = (countryName: string) => {
    if (!countryName) return '🌍';
    const country = getCountryByName(countryName);
    return country?.flag || '🌍';
  };

  const getEthnicityFlag = (ethnicity: string) => {
    if (!ethnicity) return '🌍';
    const eth = getEthnicityByName(ethnicity);
    return eth?.flag || '🌍';
  };

  const renderFilterModal = () => {
    const brotherBuilds = ['lean', 'muscular', 'bulky', 'heavyset', 'average'];
    const sisterBuilds = ['athletic', 'curvaceous', 'curvy_athletic', 'hourglass', 'heavyset', 'average'];
    const builds = accountType === 'brother' ? sisterBuilds : brotherBuilds;

    const hijabOptions = [
      { value: 'niqab', label: 'Niqab' },
      { value: 'hijab', label: 'Hijab' },
      { value: 'open_hair', label: 'Open Hair' },
    ];

    return (
      <Modal
        visible={filterModalVisible}
        animationType="slide"
        transparent={false}
        onRequestClose={() => setFilterModalVisible(false)}
      >
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <View style={styles.filterModal}>
          <ScrollView style={styles.filterScrollView} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            <View style={styles.filterHeader}>
              <TouchableOpacity onPress={() => setFilterModalVisible(false)}>
                <Text style={styles.filterBackButton}>← Back</Text>
              </TouchableOpacity>
              <Text style={styles.filterTitle}>Search</Text>
            </View>

            <View style={styles.searchBarContainer}>
              <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" style={styles.searchIcon}>
                <Circle cx={11} cy={11} r={8} stroke="#7B8799" strokeWidth={2} />
                <Path d="M21 21L16.65 16.65" stroke="#7B8799" strokeWidth={2} />
              </Svg>
              <TextInput
                style={styles.searchInput}
                placeholder="Search by username, country, or city..."
                placeholderTextColor="#C0C7D1"
                value={filters.searchText}
                onChangeText={(text) => setFilters({ ...filters, searchText: text })}
              />
            </View>

            {getActiveFilterCount() > 0 && (
              <View style={styles.activeFiltersContainer}>
                <View style={styles.activeFiltersBadge}>
                  <Text style={styles.activeFiltersCount}>{getActiveFilterCount()}</Text>
                </View>
                <TouchableOpacity onPress={clearAllFilters}>
                  <Text style={styles.clearAllText}>Clear All</Text>
                </TouchableOpacity>
              </View>
            )}

            <View style={styles.filterContent}>
              <View style={styles.filterSection}>
                <Text style={styles.filterSectionLabel}>LOCATION</Text>

                {/* Country */}
                <Text style={styles.filterBoxLabel}>Country</Text>
                <TextInput
                  style={styles.filterSearchInput}
                  placeholder="Search country..."
                  placeholderTextColor="#7B8799"
                  value={countrySearch}
                  onChangeText={(t) => { setCountrySearch(t); setShowCountryDropdown(true); }}
                  onFocus={() => setShowCountryDropdown(true)}
                />
                {showCountryDropdown && (
                  <View style={styles.dropdownList}>
                    {COUNTRIES.filter(c => !countrySearch || c.name.toLowerCase().includes(countrySearch.toLowerCase())).slice(0, 8).map(c => (
                      <TouchableOpacity
                        key={c.code}
                        style={[styles.dropdownItem, filters.country.includes(c.name) && styles.dropdownItemSelected]}
                        onPress={() => { toggleArrayFilter('country', c.name); setCountrySearch(c.name); setShowCountryDropdown(false); }}
                      >
                        <Text style={styles.dropdownItemText}>{c.flag} {c.name}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}

                {/* City — only if country selected */}
                {filters.country.length > 0 && (
                  <>
                    <Text style={[styles.filterBoxLabel, { marginTop: 12 }]}>City</Text>
                    <TextInput
                      style={styles.filterSearchInput}
                      placeholder="Search city..."
                      placeholderTextColor="#7B8799"
                      value={citySearch}
                      onChangeText={(t) => { setCitySearch(t); setShowCityDropdown(true); }}
                      onFocus={() => setShowCityDropdown(true)}
                    />
                    {showCityDropdown && (() => {
                      const cities = COUNTRIES.filter(c => filters.country.includes(c.name)).flatMap((c: any) => c.majorCities || []);
                      const filtered = cities.filter((city: string) => !citySearch || city.toLowerCase().includes(citySearch.toLowerCase()));
                      return filtered.length > 0 ? (
                        <View style={styles.dropdownList}>
                          {filtered.slice(0, 8).map((city: string) => (
                            <TouchableOpacity
                              key={city}
                              style={[styles.dropdownItem, filters.city === city && styles.dropdownItemSelected]}
                              onPress={() => { setFilters({ ...filters, city }); setCitySearch(city); setShowCityDropdown(false); }}
                            >
                              <Text style={styles.dropdownItemText}>{city}</Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      ) : null;
                    })()}
                  </>
                )}
              </View>

              <View style={styles.filterSection}>
                <Text style={styles.filterSectionLabel}>ETHNICITY</Text>
                <TextInput
                  style={styles.filterSearchInput}
                  placeholder="Search ethnicities..."
                  placeholderTextColor="#7B8799"
                  value={ethnicitySearch}
                  onChangeText={(t) => { setEthnicitySearch(t); setShowEthnicityDropdown(true); }}
                  onFocus={() => setShowEthnicityDropdown(true)}
                />
                {showEthnicityDropdown && (() => {
                  const q = ethnicitySearch.toLowerCase();
                  const results: { name: string; flag: string }[] = [];
                  ETHNICITIES.forEach(eth => {
                    if (!q || eth.name.toLowerCase().includes(q)) results.push({ name: eth.name, flag: eth.flag || '🌍' });
                    eth.subEthnicities?.forEach((sub: string) => {
                      if (q && sub.toLowerCase().includes(q)) results.push({ name: `${eth.name} - ${sub}`, flag: eth.flag || '🌍' });
                    });
                  });
                  return (
                    <View style={styles.dropdownList}>
                      {results.slice(0, 8).map(item => (
                        <TouchableOpacity
                          key={item.name}
                          style={[styles.dropdownItem, filters.ethnicity.includes(item.name) && styles.dropdownItemSelected]}
                          onPress={() => { toggleArrayFilter('ethnicity', item.name); setEthnicitySearch(item.name); setShowEthnicityDropdown(false); }}
                        >
                          <Text style={styles.dropdownItemText}>{item.flag} {item.name}</Text>
                        </TouchableOpacity>
                      ))}
                      {results.length === 0 && <Text style={styles.dropdownEmpty}>No results</Text>}
                    </View>
                  );
                })()}
                {filters.ethnicity.length > 0 && (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                    {filters.ethnicity.map(e => (
                      <TouchableOpacity key={e} style={styles.dropdownItemSelected} onPress={() => toggleArrayFilter('ethnicity', e)}>
                        <Text style={styles.dropdownItemText}>{e} ✕</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
              </View>

              <View style={styles.filterSection}>
                <Text style={styles.filterSectionLabel}>PHYSICAL ATTRIBUTES</Text>
                <View style={styles.filterBox}>
                  <Text style={styles.filterBoxLabel}>Build</Text>
                  <View style={styles.chipRow}>
                    {builds.map((build) => (
                      <TouchableOpacity
                        key={build}
                        style={[
                          styles.chip,
                          filters.build.includes(build) && styles.chipSelected
                        ]}
                        onPress={() => toggleArrayFilter('build', build)}
                      >
                        <Text style={[
                          styles.chipText,
                          filters.build.includes(build) && styles.chipTextSelected
                        ]}>
                          {getBuildLabel(build)}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  {accountType === 'brother' && (
                    <>
                      <Text style={[styles.filterBoxLabel, { marginTop: 16 }]}>Hijab Commitment</Text>
                      <View style={styles.chipRow}>
                        {hijabOptions.map((option) => (
                          <TouchableOpacity
                            key={option.value}
                            style={[
                              styles.chip,
                              filters.covering.includes(option.value) && styles.chipSelected
                            ]}
                            onPress={() => toggleArrayFilter('covering', option.value)}
                          >
                            <Text style={[
                              styles.chipText,
                              filters.covering.includes(option.value) && styles.chipTextSelected
                            ]}>
                              {option.label}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    </>
                  )}
                </View>
              </View>

              {accountType === 'brother' && (
                <View style={styles.filterSection}>
                  <Text style={styles.filterSectionLabel}>POLYGYNY</Text>
                  <View style={styles.filterBox}>
                    <View style={styles.chipRow}>
                      <TouchableOpacity
                        style={[
                          styles.chipLarge,
                          filters.polygyny === 'open' && styles.chipSelected
                        ]}
                        onPress={() => setFilters({ ...filters, polygyny: 'open' })}
                      >
                        <Text style={[
                          styles.chipText,
                          filters.polygyny === 'open' && styles.chipTextSelected
                        ]}>
                          Open to Polygyny
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[
                          styles.chipLarge,
                          filters.polygyny === 'monogamy' && styles.chipSelected
                        ]}
                        onPress={() => setFilters({ ...filters, polygyny: 'monogamy' })}
                      >
                        <Text style={[
                          styles.chipText,
                          filters.polygyny === 'monogamy' && styles.chipTextSelected
                        ]}>
                          Monogamy Only
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              )}

              <View style={styles.filterSection}>
                <Text style={styles.filterSectionLabel}>MARITAL STATUS</Text>
                <View style={styles.filterBox}>
                  <View style={styles.chipRow}>
                    {['never_married', 'divorced', 'widowed', 'married'].map((status) => (
                      <TouchableOpacity
                        key={status}
                        style={[
                          styles.chip,
                          filters.maritalStatus.includes(status) && styles.chipSelected
                        ]}
                        onPress={() => toggleArrayFilter('maritalStatus', status)}
                      >
                        <Text style={[
                          styles.chipText,
                          filters.maritalStatus.includes(status) && styles.chipTextSelected
                        ]}>
                          {getMaritalStatusLabel(status)}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              </View>

              <View style={styles.filterSection}>
                <Text style={styles.filterSectionLabel}>VERIFICATION</Text>
                <View style={styles.filterBox}>
                  <Text style={styles.filterBoxLabel}>Masjid</Text>
                  <TextInput
                    style={styles.filterSearchInput}
                    placeholder="Search by masjid name..."
                    placeholderTextColor="#7B8799"
                    value={masjidSearch}
                    onChangeText={(t) => { setMasjidSearch(t); setShowMasjidDropdown(true); }}
                    onFocus={() => setShowMasjidDropdown(true)}
                  />
                  {showMasjidDropdown && (
                    <View style={styles.dropdownList}>
                      {masjidList.filter(m => !masjidSearch || m.name.toLowerCase().includes(masjidSearch.toLowerCase())).slice(0, 8).map(m => (
                        <TouchableOpacity
                          key={m.id}
                          style={[styles.dropdownItem, filters.masjid === m.name && styles.dropdownItemSelected]}
                          onPress={() => { setFilters({ ...filters, masjid: m.name }); setMasjidSearch(m.name); setShowMasjidDropdown(false); }}
                        >
                          <Text style={styles.dropdownItemText}>🕌 {m.name}</Text>
                        </TouchableOpacity>
                      ))}
                      {masjidList.filter(m => !masjidSearch || m.name.toLowerCase().includes(masjidSearch.toLowerCase())).length === 0 && (
                        <Text style={styles.dropdownEmpty}>No masjids found</Text>
                      )}
                    </View>
                  )}

                  <Text style={[styles.filterBoxLabel, { marginTop: 16 }]}>Imam</Text>
                  <TextInput
                    style={styles.filterSearchInput}
                    placeholder="Search by imam name..."
                    placeholderTextColor="#7B8799"
                    value={imamSearch}
                    onChangeText={(t) => { setImamSearch(t); setShowImamDropdown(true); }}
                    onFocus={() => setShowImamDropdown(true)}
                  />
                  {showImamDropdown && (
                    <View style={styles.dropdownList}>
                      {imamList.filter(i => !imamSearch || i.name.toLowerCase().includes(imamSearch.toLowerCase())).slice(0, 8).map(i => (
                        <TouchableOpacity
                          key={i.id}
                          style={[styles.dropdownItem, filters.imam === i.name && styles.dropdownItemSelected]}
                          onPress={() => { setFilters({ ...filters, imam: i.name }); setImamSearch(i.name); setShowImamDropdown(false); }}
                        >
                          <Text style={styles.dropdownItemText}>👤 {i.name}</Text>
                        </TouchableOpacity>
                      ))}
                      {imamList.filter(i => !imamSearch || i.name.toLowerCase().includes(imamSearch.toLowerCase())).length === 0 && (
                        <Text style={styles.dropdownEmpty}>No imams found</Text>
                      )}
                    </View>
                  )}
                </View>
              </View>
            </View>

            <View style={styles.filterFooter}>
              <Text style={styles.matchCount}>
                {filteredProfiles.length} profiles match your filters
              </Text>
              <TouchableOpacity
                style={styles.applyButton}
                onPress={() => setFilterModalVisible(false)}
              >
                <Text style={styles.applyButtonText}>Apply Filters</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
        </KeyboardAvoidingView>
      </Modal>
    );
  };

  const renderProfileCard = ({ item }: { item: Profile }) => {
    const age = calculateAge(item.date_of_birth);
    const isTopMatch = (item.compatibility_score ?? 0) >= TOP_MATCH_THRESHOLD;

    return (
      <TouchableOpacity
        key={item.id}
        style={[styles.profileCard, isTopMatch && styles.topMatchCard]}
        onPress={() => router.push({
          pathname: `/profile/${item.id}`,
          params: { from: 'search' }
        })}
      >
        <View style={styles.profileHeader}>
          {isTopMatch && (
            <View style={styles.topMatchBadge}>
              <Text style={styles.topMatchBadgeText}>⭐ Top Match</Text>
            </View>
          )}
          {item.open_to_polygyny && (
            <View style={styles.polygynyBadge}>
              <Text style={styles.polygynyText}>Polygyny-Open</Text>
            </View>
          )}
        </View>

        <View style={styles.usernameRow}>
          <Text style={styles.username}>{item.username}</Text>
          {age && (
            <View style={styles.ageBadge}>
              <Text style={styles.ageText}>{age}</Text>
            </View>
          )}
          <View style={styles.onlineStatusRow}>
            <View style={[styles.onlineDot, isOnline(item.last_active_at) && styles.onlineDotActive]} />
            <Text style={styles.onlineStatusText}>{getStatusLabel(item.last_active_at)}</Text>
          </View>
        </View>

        <View style={styles.verificationRow}>
          {item.applied_by_wali && (
            <View style={styles.waliBadge}>
              <Text style={styles.waliBadgeText}>Profile registered by Wali</Text>
            </View>
          )}
          {item.masjid_affiliation_status === 'verified' && item.masjid_name ? (
            <View style={styles.verificationBadge}>
              <Text style={styles.verificationText}>🕌 {item.masjid_name} (Verified)</Text>
            </View>
          ) : item.masjid_affiliation_status === 'pending' ? (
            <View style={styles.pendingBadge}>
              <Text style={styles.pendingText}>🕌 {item.masjid_name ? `${item.masjid_name} (Pending)` : 'Affiliation Pending'}</Text>
            </View>
          ) : item.masjid_affiliation_status === 'rejected' ? (
            <View style={styles.noneBadge}>
              <Text style={styles.noneText}>🕌 {item.masjid_name ? `${item.masjid_name} (Not Confirmed)` : 'Affiliation Not Confirmed'}</Text>
            </View>
          ) : (
            <View style={styles.noneBadge}>
              <Text style={styles.noneText}>🕌 No Masjid Affiliation</Text>
            </View>
          )}
          {item.reference_status === 'verified' ? (
            <View style={styles.verificationBadge}>
              <Text style={styles.verificationText}>✓ Reference Verified</Text>
            </View>
          ) : item.reference_status === 'pending' ? (
            <View style={styles.pendingBadge}>
              <Text style={styles.pendingText}>⏳ Reference Pending</Text>
            </View>
          ) : (
            <View style={styles.noneBadge}>
              <Text style={styles.noneText}>✗ No References</Text>
            </View>
          )}
        </View>

        <View style={styles.infoRow}>
          <Text style={styles.infoText}>
            {getLocationFlag(item.location_country)} {item.location_city ? `${item.location_city}, ${item.location_country}` : item.location_country || 'Location not set'}
          </Text>
          {item.ethnicity && (
            <Text style={styles.infoText}>
              {getEthnicityFlag(item.ethnicity)} {item.ethnicity}
            </Text>
          )}
        </View>

        {item.compatibility_score !== undefined && (
          <View style={styles.compatibilityRow}>
            <View style={styles.compatibilityBarContainer}>
              <View
                style={[
                  styles.compatibilityBarFill,
                  { width: `${Math.round(item.compatibility_score * 100)}%` as any },
                ]}
              />
            </View>
            <Text style={styles.compatibilityText}>
              {Math.round(item.compatibility_score * 100)}% match
            </Text>
          </View>
        )}

        <View style={styles.tagsRow}>
          <View style={[styles.tag, item.marital_status === 'never_married' ? styles.greenTag : styles.defaultTag]}>
            <Text style={[styles.tagText, item.marital_status === 'never_married' && styles.greenTagText]}>
              {getMaritalStatusLabel(item.marital_status)}
            </Text>
          </View>

          {item.build && (
            <View style={[styles.tag, styles.defaultTag]}>
              <Text style={styles.tagText}>{getBuildLabel(item.build)}</Text>
            </View>
          )}

          {item.prayer_consistency && (
            <View style={[styles.tag, styles.defaultTag]}>
              <Text style={styles.tagText}>
                {({
                  '5x_daily': '5x Daily',
                  'as_much_as_possible': 'As Much as Possible',
                  'never': 'Never',
                  'always_on_time': 'Always on Time',
                  'usually_on_time': 'Usually on Time',
                  'sometimes_miss': 'Sometimes Miss',
                  'struggling': 'Struggling',
                } as Record<string, string>)[item.prayer_consistency] ?? item.prayer_consistency}
              </Text>
            </View>
          )}
        </View>
      </TouchableOpacity>
    );
  };

  const renderEmptyState = () => {
    const onLocalWithNoMasjid = activeTab === 'local' && !currentUserMasjidId;

    return (
      <View style={styles.emptyState}>
        <Text style={styles.emptyText}>
          {onLocalWithNoMasjid
            ? 'Join a masjid to see local matches'
            : getActiveFilterCount() > 0
              ? 'No profiles match your filters'
              : activeTab === 'local'
                ? 'No profiles from your masjid yet'
                : 'No profiles found'}
        </Text>
        <Text style={styles.emptySubtext}>
          {onLocalWithNoMasjid
            ? 'Get verified by your local imam to unlock local matches'
            : getActiveFilterCount() > 0
              ? 'Try adjusting your filters'
              : activeTab === 'local'
                ? 'Check back soon for new members'
                : 'Check back soon for new members'}
        </Text>
      </View>
    );
  };

  if (isLoading && profiles.length === 0) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#F2CC66" />
      </View>
    );
  }

  const topMatches = filteredProfiles
    .filter(p => (p.compatibility_score ?? 0) >= TOP_MATCH_THRESHOLD)
    .slice(0, MAX_TOP_MATCHES);
  const topMatchIds = new Set(topMatches.map(p => p.id));
  const regularProfiles = filteredProfiles.filter(p => !topMatchIds.has(p.id));
  const sortedRegularProfiles = sortBy === 'last_active'
    ? [...regularProfiles].sort((a, b) =>
        new Date(b.last_active_at ?? 0).getTime() - new Date(a.last_active_at ?? 0).getTime()
      )
    : regularProfiles;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Who are you looking for?</Text>
        <TouchableOpacity 
          style={styles.filterButton}
          onPress={() => {
            setFilterModalVisible(true);
            supabase.from('masjid').select('id, name').order('name').then(({ data }) => { if (data) setMasjidList(data); });
            supabase.from('imam').select('id, name').order('name').then(({ data }) => { if (data) setImamList(data); });
          }}
        >
          <FilterIcon />
          {getActiveFilterCount() > 0 && (
            <View style={styles.filterBadge}>
              <Text style={styles.filterBadgeText}>{getActiveFilterCount()}</Text>
            </View>
          )}
        </TouchableOpacity>
      </View>

      <View style={styles.tabsContainer}>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'discover' && styles.activeTab]}
          onPress={() => setActiveTab('discover')}
        >
          <Text style={[styles.tabText, activeTab === 'discover' && styles.activeTabText]}>
            Discover
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tab, activeTab === 'local' && styles.activeTab]}
          onPress={() => setActiveTab('local')}
        >
          <Text style={[styles.tabText, activeTab === 'local' && styles.activeTabText]}>
            Local
          </Text>
        </TouchableOpacity>
      </View>

      <View style={styles.sortRow}>
        <Text style={styles.sortLabel}>Sort by</Text>
        <TouchableOpacity
          style={[styles.chip, sortBy === 'compatibility' && styles.chipSelected]}
          onPress={() => setSortBy('compatibility')}
        >
          <Text style={[styles.chipText, sortBy === 'compatibility' && styles.chipTextSelected]}>
            Best Match
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.chip, sortBy === 'last_active' && styles.chipSelected]}
          onPress={() => setSortBy('last_active')}
        >
          <Text style={[styles.chipText, sortBy === 'last_active' && styles.chipTextSelected]}>
            Recently Active
          </Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={sortedRegularProfiles}
        renderItem={renderProfileCard}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContainer}
        ListHeaderComponent={
          <>
            {topMatches.length > 0 && (
              <View style={styles.topMatchesSection}>
                <Text style={styles.topMatchesSectionTitle}>⭐ Top Matches</Text>
                {topMatches.map((item) => renderProfileCard({ item }))}
              </View>
            )}
            {activeTab === 'local' && currentUserMasjidId ? (
              <View style={styles.localBanner}>
                <Text style={styles.localBannerText}>
                  {accountType === 'brother' ? 'Sisters' : 'Brothers'} who attend {currentUserMasjidName || 'your masjid'}
                </Text>
              </View>
            ) : activeTab === 'discover' ? (
              <View style={styles.localBanner}>
                <Text style={styles.localBannerText}>
                  {accountType === 'brother' ? 'Sisters' : 'Brothers'} from across the community
                </Text>
              </View>
            ) : null}
          </>
        }
        ListEmptyComponent={renderEmptyState}
        showsVerticalScrollIndicator={false}
      />

      {renderFilterModal()}

      <View style={[styles.navbar, { paddingBottom: insets.bottom + 8 }]}>
        <View style={styles.navbarBorder} />
        
        <View style={styles.navRow}>
          <AnimatedPressable style={styles.navItem} onPress={() => router.push('/interests')}>
            <InterestsIcon active={false} />
            <Text style={styles.navLabelInactive}>Interests</Text>
          </AnimatedPressable>

          <AnimatedPressable style={styles.navItem} onPress={() => {}}>
            <SearchIcon active={true} />
            <Text style={styles.navLabelActive}>Search</Text>
          </AnimatedPressable>

          <AnimatedPressable style={styles.navItem} onPress={() => router.push('/(auth)/notifications')}>
            <NotificationsIcon active={false} count={unreadCount} />
            <Text style={styles.navLabelInactive}>Notifications</Text>
          </AnimatedPressable>

          <AnimatedPressable style={styles.navItem} onPress={() => router.push('/(auth)/settings')}>
            <SettingsIcon active={false} />
            <Text style={styles.navLabelInactive}>Settings</Text>
          </AnimatedPressable>
        </View>

        <View style={styles.navbarIndicator} />
      </View>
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
  header: {
    paddingHorizontal: 28,
    paddingTop: 51,
    paddingBottom: 16,
    backgroundColor: '#F7F8FB',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerTitle: {
    fontFamily: 'PlayfairDisplay_400Regular',
    fontSize: 24,
    lineHeight: 32,
    color: '#070A12',
  },
  filterButton: {
    position: 'relative',
    padding: 8,
  },
  filterBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
    backgroundColor: '#E03A3A',
    borderRadius: 10,
    minWidth: 20,
    height: 20,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  filterBadgeText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 11,
    color: '#FFFFFF',
  },
  tabsContainer: {
    flexDirection: 'row',
    paddingHorizontal: 28,
    marginBottom: 20,
    gap: 12,
  },
  sortRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 28,
    marginBottom: 16,
    gap: 8,
  },
  sortLabel: {
    fontFamily: 'Inter_700Bold',
    fontSize: 12,
    color: '#7B8799',
    marginRight: 4,
  },
  tab: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#F7F8FB',
    alignItems: 'center',
  },
  activeTab: {
    backgroundColor: '#F8F1DA',
  },
  tabText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 13,
    lineHeight: 16,
    color: '#7B8799',
    fontStyle: 'italic',
  },
  activeTabText: {
    color: '#070A12',
  },
  listContainer: {
    paddingHorizontal: 28,
    paddingBottom: 100,
  },
  localBanner: {
    backgroundColor: '#F8F1DA',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 16,
  },
  localBannerText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
    color: '#070A12',
  },
  topMatchesSection: {
    marginBottom: 8,
  },
  topMatchesSectionTitle: {
    fontFamily: 'PlayfairDisplay_700Bold_Italic',
    fontSize: 18,
    color: '#070A12',
    marginBottom: 12,
  },
  profileCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E7EAF0',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
  },
  topMatchCard: {
    borderWidth: 2,
    borderColor: '#F2CC66',
  },
  profileHeader: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  topMatchBadge: {
    backgroundColor: '#FFF9E6',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#F2CC66',
  },
  topMatchBadgeText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 10,
    lineHeight: 12,
    color: '#070A12',
  },
  polygynyBadge: {
    backgroundColor: '#F8F1DA',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#F2CC66',
    marginBottom: 8,
  },
  polygynyText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 10,
    lineHeight: 12,
    color: '#070A12',
  },
  usernameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    gap: 8,
  },
  username: {
    fontFamily: 'PlayfairDisplay_400Regular',
    fontSize: 20,
    lineHeight: 27,
    color: '#070A12',
    flexShrink: 1,
  },
  ageBadge: {
    backgroundColor: '#F8F1DA',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
  },
  ageText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
    lineHeight: 15,
    color: '#070A12',
  },
  onlineStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginLeft: 'auto',
    flexShrink: 0,
  },
  onlineDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#B0B6C2',
  },
  onlineDotActive: {
    backgroundColor: '#3FB864',
  },
  onlineStatusText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 11,
    lineHeight: 14,
    color: '#7B8799',
  },
  verificationRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
    flexWrap: 'wrap',
  },
  waliBadge: {
    backgroundColor: 'rgba(242, 204, 102, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: 'rgba(242, 204, 102, 0.4)',
  },
  waliBadgeText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 10,
    lineHeight: 12,
    color: '#F2CC66',
  },
  verificationBadge: {
    backgroundColor: '#EAF5EE',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#17803A',
  },
  verificationText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 10,
    lineHeight: 12,
    color: '#17803A',
  },
  pendingBadge: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#B45309',
  },
  pendingText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 10,
    lineHeight: 12,
    color: '#B45309',
  },
  noneBadge: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  noneText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 10,
    lineHeight: 12,
    color: '#94A3B8',
  },
  infoRow: {
    flexDirection: 'column',
    gap: 4,
    marginBottom: 12,
  },
  infoText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    lineHeight: 15,
    color: '#7B8799',
  },
  compatibilityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  compatibilityBarContainer: {
    flex: 1,
    height: 4,
    backgroundColor: '#E7EAF0',
    borderRadius: 2,
    overflow: 'hidden',
  },
  compatibilityBarFill: {
    height: 4,
    backgroundColor: '#F2CC66',
    borderRadius: 2,
  },
  compatibilityText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 11,
    color: '#7B8799',
    minWidth: 60,
    textAlign: 'right',
  },
  tagsRow: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  tag: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 4,
  },
  defaultTag: {
    backgroundColor: '#F8F1DA',
  },
  greenTag: {
    backgroundColor: '#EAF5EE',
  },
  tagText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
    lineHeight: 13,
    color: '#070A12',
    textAlign: 'center',
  },
  greenTagText: {
    color: '#17803A',
  },
  goldTag: {
    backgroundColor: '#F8F1DA',
    borderWidth: 1,
    borderColor: '#F2CC66',
  },
  goldTagText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
    lineHeight: 13,
    color: '#070A12',
    textAlign: 'center',
  },
  emptyState: {
    paddingVertical: 60,
    alignItems: 'center',
  },
  emptyText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 16,
    color: '#070A12',
    marginBottom: 8,
  },
  emptySubtext: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    color: '#7B8799',
  },
  filterModal: {
    flex: 1,
    backgroundColor: '#F7F8FB',
  },
  filterScrollView: {
    flex: 1,
  },
  filterHeader: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 28,
    paddingTop: 60,
    paddingBottom: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#E7EAF0',
  },
  filterBackButton: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 16,
    color: '#F2CC66',
    marginBottom: 12,
  },
  filterTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 28,
    color: '#070A12',
  },
  searchBarContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F7F8FB',
    borderWidth: 1,
    borderColor: '#E7EAF0',
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginHorizontal: 28,
    marginTop: 16,
  },
  searchIcon: {
    marginRight: 12,
  },
  searchInput: {
    flex: 1,
    fontFamily: 'Inter_400Regular',
    fontSize: 15,
    color: '#070A12',
  },
  activeFiltersContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 28,
    marginTop: 16,
    gap: 12,
  },
  activeFiltersBadge: {
    backgroundColor: '#F2CC66',
    borderRadius: 12,
    width: 24,
    height: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  activeFiltersCount: {
    fontFamily: 'Inter_700Bold',
    fontSize: 11,
    color: '#070A12',
  },
  clearAllText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 14,
    color: '#F2CC66',
  },
  filterContent: {
    paddingHorizontal: 28,
    paddingTop: 24,
  },
  filterSection: {
    marginBottom: 24,
  },
  filterSectionLabel: {
    fontFamily: 'Inter_700Bold',
    fontSize: 12,
    color: '#7B8799',
    marginBottom: 12,
  },
  filterBox: {
    backgroundColor: '#F7F8FB',
    borderWidth: 1,
    borderColor: '#E7EAF0',
    borderRadius: 12,
    padding: 16,
    flexDirection: 'column',
    gap: 8,
  },
  filterSearchInput: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E7EAF0',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    color: '#070A12',
    marginBottom: 4,
  },
  dropdownList: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E7EAF0',
    borderRadius: 8,
    marginBottom: 8,
    overflow: 'hidden',
  },
  dropdownItem: {
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  dropdownItemSelected: {
    backgroundColor: 'rgba(242, 204, 102, 0.15)',
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  dropdownItemText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    color: '#070A12',
  },
  dropdownEmpty: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    color: '#7B8799',
    padding: 12,
    textAlign: 'center',
  },
  filterBoxLabel: {
    fontFamily: 'Inter_700Bold',
    fontSize: 13,
    color: '#070A12',
    marginBottom: 12,
  },
  filterInput: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E7EAF0',
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E7EAF0',
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  chipSelected: {
    backgroundColor: '#F2CC66',
    borderColor: '#F2CC66',
  },
  chipText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    color: '#7B8799',
    textAlign: 'center',
  },
  chipTextSelected: {
    fontFamily: 'Inter_700Bold',
    fontSize: 12,
    color: '#070A12',
  },
  chipLarge: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E7EAF0',
    borderRadius: 6,
    paddingVertical: 12,
    alignItems: 'center',
  },
  ethnicityList: {
    flexDirection: 'row',
    gap: 8,
  },
  ethnicityOption: {
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderColor: '#E7EAF0',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  ethnicityOptionSelected: {
    backgroundColor: '#FFFFFF',
    borderColor: '#F2CC66',
  },
  ethnicityOptionText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 15,
    color: '#070A12',
  },
  filterFooter: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E7EAF0',
    paddingHorizontal: 28,
    paddingVertical: 20,
    marginTop: 24,
  },
  matchCount: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    color: '#7B8799',
    textAlign: 'center',
    marginBottom: 12,
  },
  applyButton: {
    backgroundColor: '#070A12',
    borderRadius: 8,
    paddingVertical: 16,
    alignItems: 'center',
  },
  applyButtonText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 16,
    color: '#F2CC66',
  },
  navbar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#FFFFFF',
    paddingTop: 12,
    paddingHorizontal: 20,
  },
  navbarBorder: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: '#E7EAF0',
  },
  navRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
  },
  navItem: {
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
  },
  navLabelActive: {
    fontFamily: 'Inter_700Bold',
    fontSize: 12,
    lineHeight: 15,
    color: '#F2CC66',
    fontStyle: 'italic',
    marginTop: 4,
  },
  navLabelInactive: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    lineHeight: 15,
    color: '#7B8799',
    marginTop: 4,
  },
  notificationBadge: {
    position: 'absolute',
    top: -4,
    right: -8,
    backgroundColor: '#E03A3A',
    borderRadius: 10,
    minWidth: 20,
    height: 20,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  notificationCount: {
    fontFamily: 'Inter_700Bold',
    fontSize: 11,
    lineHeight: 13,
    color: '#FFFFFF',
    fontStyle: 'italic',
  },
  navbarIndicator: {
    position: 'absolute',
    bottom: 8,
    left: '50%',
    width: 100,
    height: 4,
    backgroundColor: '#070A12',
    opacity: 0.3,
    borderRadius: 2,
    transform: [{ translateX: -50 }],
  },
});