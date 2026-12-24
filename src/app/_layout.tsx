import { BricolageGrotesque_700Bold } from '@expo-google-fonts/bricolage-grotesque/700Bold';
import { BricolageGrotesque_800ExtraBold } from '@expo-google-fonts/bricolage-grotesque/800ExtraBold';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useCallback, useEffect, useState } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { Reminders } from '@/components/Reminders';
import { Waiting } from '@/components/State';
import { getRepo, useRepo } from '@/db';
import { openDb } from '@/db/client';
import { loadSettings } from '@/db/settings';
import { MotionTheme, useTheme } from '@/design/theme';
import { useToday } from '@/lib/history';
import { useRecordingCheck } from '@/lib/recording';
import { OutfitProvider } from '@/mo/outfit';
import { AccountProvider } from '@/sync/account';

void SplashScreen.preventAutoHideAsync();
const NOTHING: string[] = [];

export default function RootLayout() {
  const [fontsReady, fontError] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, BricolageGrotesque_700Bold, BricolageGrotesque_800ExtraBold });
  const [opened, setOpened] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const open = useCallback(() => {
    setError(null);
    openDb().then(loadSettings).then(() => setOpened(true), (e: unknown) => setError(e instanceof Error ? e : new Error(String(e))));
  }, []);
  useEffect(open, [open]);

  // A missing font is not worth blocking the app for.
  const ready = (fontsReady || !!fontError) && (opened || !!error);
  useEffect(() => { if (ready) void SplashScreen.hideAsync(); }, [ready]);
  if (!ready) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>{/* Without it, Android phones don't feel a finger on a chart, a dial or Mo. */}
      <MotionTheme>
        {error ? <Waiting error={error} retry={open} /> : <AccountProvider><Screens /></AccountProvider>}
      </MotionTheme>
    </GestureHandlerRootView>
  );
}

function Screens() {
  const theme = useTheme();
  const today = useToday();
  const { data: profile, error, retry } = useRepo((repo) => repo.profile());
  useEffect(() => { void getRepo().then(async (repo) => { await repo.closeOldSessions(); await repo.dropLooseRoutes(); }).catch(() => undefined); }, [today]);
  useRecordingCheck();
  useEffect(() => { void SystemUI.setBackgroundColorAsync(theme.background); }, [theme.background]);

  if (profile === undefined) return <Waiting error={error} retry={retry} />;
  const onboarded = !!profile?.onboarded_at;
  return (
    <OutfitProvider value={profile?.mo_wears ?? NOTHING}>
      <StatusBar style={theme.dark ? 'light' : 'dark'} />
      <Reminders />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.background } }}>
        <Stack.Protected guard={!onboarded} redirectTo="/">
          <Stack.Screen name="onboarding" />
        </Stack.Protected>
        <Stack.Protected guard={onboarded} redirectTo="/onboarding">
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="body-check/index" options={{ gestureEnabled: false }} />
          <Stack.Screen name="body-check/[id]" />
          <Stack.Screen name="session/[id]" options={{ gestureEnabled: false }} />
          <Stack.Screen name="session/rename" options={{ gestureEnabled: false }} />
          <Stack.Screen name="session/share" />
          <Stack.Screen name="ladder/[id]" />
          <Stack.Screen name="category/[id]" />
          <Stack.Screen name="exercise/[id]" />
          <Stack.Screen name="exercise/edit" options={{ gestureEnabled: false }} />
          <Stack.Screen name="exercise/goal" options={{ gestureEnabled: false }} />
          <Stack.Screen name="workout/[id]" />
          <Stack.Screen name="workout/edit" options={{ gestureEnabled: false }} />
          <Stack.Screen name="combos/edit" options={{ gestureEnabled: false }} />
          <Stack.Screen name="records/index" />
          <Stack.Screen name="records/[id]" />
          <Stack.Screen name="records/edit" options={{ gestureEnabled: false }} />
          <Stack.Screen name="body" />
          <Stack.Screen name="track" />
          <Stack.Screen name="outings/[kind]" />
          <Stack.Screen name="log" options={{ gestureEnabled: false }} />
          <Stack.Screen name="video/[id]" />
          <Stack.Screen name="running/index" />
          <Stack.Screen name="running/badges" />
          <Stack.Screen name="running/plan" options={{ gestureEnabled: false }} />
          <Stack.Screen name="running/goal" options={{ gestureEnabled: false }} />
          <Stack.Screen name="running/challenge" options={{ gestureEnabled: false }} />
          <Stack.Screen name="running/shoe" options={{ gestureEnabled: false }} />
          <Stack.Screen name="challenges/index" />
          <Stack.Screen name="challenges/new" options={{ gestureEnabled: false }} />
          <Stack.Screen name="challenges/[id]" />
          <Stack.Screen name="achievements" />
          <Stack.Screen name="wardrobe" />
          <Stack.Screen name="sleep" />
          <Stack.Screen name="food/add" />
          <Stack.Screen name="food/own" options={{ gestureEnabled: false }} />
          <Stack.Screen name="food/plan" />
          <Stack.Screen name="food/list" />
          <Stack.Screen name="why" />
          <Stack.Screen name="talk/index" options={{ animation: 'fade_from_bottom' }} />
          <Stack.Screen name="talk/voices" />
          <Stack.Screen name="talk/settings" />
          <Stack.Screen name="profile/index" />
          <Stack.Screen name="profile/[field]" />
          <Stack.Screen name="profile/location" />
          <Stack.Screen name="profile/reminders" />
          <Stack.Screen name="device-check" />
          <Stack.Screen name="friends" />
        </Stack.Protected>
        <Stack.Screen name="account" />
        <Stack.Screen name="auth-callback" />
      </Stack>
    </OutfitProvider>
  );
}
