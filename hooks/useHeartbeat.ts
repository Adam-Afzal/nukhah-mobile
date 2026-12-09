import { supabase } from '@/lib/supabase';
import { useEffect, useRef } from 'react';
import { AppState, AppStateStatus } from 'react-native';

const HEARTBEAT_INTERVAL_MS = 60 * 1000;

export function useHeartbeat(enabled: boolean, accountType: 'brother' | 'sister' | null) {
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!enabled || !accountType) return;

    const table = accountType;

    const beat = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      await supabase.from(table).update({ last_active_at: new Date().toISOString() }).eq('user_id', user.id);
    };

    const start = () => {
      if (intervalRef.current) return;
      beat();
      intervalRef.current = setInterval(beat, HEARTBEAT_INTERVAL_MS);
    };

    const stop = () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };

    const handleAppStateChange = (state: AppStateStatus) => {
      if (state === 'active') start();
      else stop();
    };

    if (AppState.currentState === 'active') start();

    const subscription = AppState.addEventListener('change', handleAppStateChange);

    return () => {
      stop();
      subscription.remove();
    };
  }, [enabled, accountType]);
}
