import { AnekLatin_400Regular } from '@expo-google-fonts/anek-latin/400Regular';
import { AnekLatin_500Medium } from '@expo-google-fonts/anek-latin/500Medium';
import { AnekLatin_600SemiBold } from '@expo-google-fonts/anek-latin/600SemiBold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useCallback, useEffect, useState } from 'react';

import { Waiting } from '@/components/State';
import { getRepo, useRepo } from '@/db';
import { openDb } from '@/db/client';
import { loadSettings } from '@/db/settings';
import { MotionTheme, useTheme } from '@/design/theme';
import { useToday } from '@/lib/history';
import { AccountProvider } from '@/sync/account';
import '@/device/gpsTask';

void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsReady, fontError] = useFonts({
    AnekLatin_400Regular, AnekLatin_500Medium, AnekLatin_600SemiBold,
    AnekLatinExpanded_600SemiBold: require('@assets/fonts/AnekLatinExpanded-SemiBold.ttf'),
  });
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
    <MotionTheme>
      {error ? <Waiting error={error} retry={open} /> : <AccountProvider><Screens /></AccountProvider>}
    </MotionTheme>
  );
}

function Screens() {
  const theme = useTheme();
  const today = useToday();
  const { data: profile, error, retry } = useRepo((repo) => repo.profile());
  useEffect(() => { void getRepo().then((repo) => repo.closeOldSessions()).catch(() => undefined); }, [today]);
  useEffect(() => { void SystemUI.setBackgroundColorAsync(theme.background); }, [theme.background]);

  if (profile === undefined) return <Waiting error={error} retry={retry} />;
  const onboarded = !!profile?.onboarded_at;
  return (
    <>
      <StatusBar style={theme.dark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.background } }}>
        <Stack.Protected guard={!onboarded} redirectTo="/">
          <Stack.Screen name="onboarding" />
        </Stack.Protected>
        <Stack.Protected guard={onboarded} redirectTo="/onboarding">
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="body-check/index" options={{ gestureEnabled: false }} />
          <Stack.Screen name="body-check/[id]" />
          <Stack.Screen name="session/[id]" options={{ gestureEnabled: false }} />
          <Stack.Screen name="ladder/[id]" />
          <Stack.Screen name="category/[id]" />
          <Stack.Screen name="exercise/[id]" />
          <Stack.Screen name="exercise/edit" options={{ gestureEnabled: false }} />
          <Stack.Screen name="exercise/goal" options={{ gestureEnabled: false }} />
          <Stack.Screen name="workout/[id]" />
          <Stack.Screen name="workout/edit" options={{ gestureEnabled: false }} />
          <Stack.Screen name="log" options={{ gestureEnabled: false }} />
          <Stack.Screen name="video/[id]" />
          <Stack.Screen name="running/index" />
          <Stack.Screen name="running/badges" />
          <Stack.Screen name="running/plan" options={{ gestureEnabled: false }} />
          <Stack.Screen name="running/goal" options={{ gestureEnabled: false }} />
          <Stack.Screen name="running/challenge" options={{ gestureEnabled: false }} />
          <Stack.Screen name="running/shoe" options={{ gestureEnabled: false }} />
          <Stack.Screen name="coach" options={{ presentation: 'modal' }} />
          <Stack.Screen name="profile/index" />
          <Stack.Screen name="profile/[field]" />
          <Stack.Screen name="device-check" />
        </Stack.Protected>
        <Stack.Screen name="account" />
        <Stack.Screen name="auth-callback" />
      </Stack>
    </>
  );
}
