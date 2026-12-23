// app/(auth)/_layout.tsx
import { useHeartbeat } from '@/hooks/useHeartbeat';
import { useUserStatus } from '@/hooks/useUserStatus';
import { Stack, useRouter, useSegments } from 'expo-router';
import { useEffect, useRef } from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';

export default function AuthLayout() {
  const { data: userStatus, isLoading, isError, error, refetch } = useUserStatus();
  const rawSegments = useSegments();
  const segments = [...rawSegments];
  const router = useRouter();
  const isNavigatingRef = useRef(false);

  useHeartbeat(!!userStatus?.hasProfile, userStatus?.accountType ?? null);

  // Only a genuinely invalid/expired session means "log out, go to welcome" —
  // any other failure (network blip, DB hiccup) gets a retry instead, since
  // signing out would destroy a perfectly valid session over a transient error.
  useEffect(() => {
    if (isError && error?.message === 'NO_USER') {
      console.log('No valid session — redirecting to welcome');
      router.replace('/welcome');
    }
  }, [isError, error]);

  useEffect(() => {
    if (isLoading || !userStatus || isNavigatingRef.current) return;

    // Don't redirect if we've navigated outside the (auth) group
    if (segments[0] !== '(auth)') return;

    const inOnboarding = (segments[0] as string) === '(onboarding)';
    const onboardingPage = inOnboarding ? segments[1] : null;

    const navigate = (path: string) => {
      isNavigatingRef.current = true;
      router.replace(path as any);
      setTimeout(() => { isNavigatingRef.current = false; }, 100);
    };

    // Payment is not an onboarding step. Membership is enforced only at
    // interest-action time (see docs/adr/0003) — profile setup, masjid
    // affiliation, and references are free for everyone.

    // Step 1: Profile setup (profile-intro leads directly into profile-setup)
    if (!userStatus.hasProfile) {
      const profilePages = ['profile-intro', 'profile-setup'];
      if (!profilePages.includes(onboardingPage || '')) {
        console.log('No profile → profile-intro');
        navigate('/(onboarding)/profile-intro');
      }
      return;
    }

    // Step 2: Masjid affiliation
    if (!userStatus.hasMasjidAffiliation) {
      if (onboardingPage !== 'masjid-affiliation') {
        console.log('No masjid affiliation → masjid-affiliation');
        navigate('/(onboarding)/masjid-affiliation');
      }
      return;
    }

    // Step 3: Reference (required before accessing main app)
    if (!userStatus.hasReferences) {
      if (onboardingPage !== 'references') {
        console.log('No references → references');
        navigate('/(onboarding)/references');
      }
      return;
    }

    // All steps complete → main app
    if (inOnboarding) {
      console.log('Onboarding complete → main app');
      navigate('/(auth)');
    }
  }, [userStatus, isLoading, segments]);

  if (isLoading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#070A12' }}>
        <ActivityIndicator size="large" color="#F2CC66" />
      </View>
    );
  }

  // Retries (see hooks/useUserStatus.ts) are exhausted and it's not a
  // genuinely invalid session — likely no network. Offer retry rather than
  // signing the user out or showing a blank screen.
  if (isError && error?.message !== 'NO_USER') {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#070A12', padding: 24, gap: 16 }}>
        <Text style={{ color: '#E8D7B5', fontSize: 16, textAlign: 'center' }}>
          Couldn't load your account. Check your connection and try again.
        </Text>
        <TouchableOpacity onPress={() => refetch()} style={{ backgroundColor: '#F2CC66', paddingVertical: 12, paddingHorizontal: 24, borderRadius: 8 }}>
          <Text style={{ color: '#070A12', fontWeight: '700' }}>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false }} />
  );
}
