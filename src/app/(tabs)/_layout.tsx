import { Tabs } from 'expo-router/js-tabs';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/design/theme';
import { font } from '@/design/tokens';
import { Icon, type IconName } from '@/design/ui';
import { useRepo } from '@/db';
import { MoFace } from '@/mo/Mo';

const TABS: { name: string; title: string; icon: IconName | null }[] = [
  { name: 'index', title: 'Today', icon: 'today' }, { name: 'train', title: 'Train', icon: 'train' }, { name: 'coach', title: 'Coach', icon: null },
  { name: 'food', title: 'Food', icon: 'food' }, { name: 'progress', title: 'Progress', icon: 'progress' },
];

export default function TabsLayout() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { data: profile } = useRepo((repo) => repo.profile());
  const coach = profile?.coach_name ?? 'Coach';
  return (
    <Tabs screenOptions={{
      headerShown: false, tabBarActiveTintColor: theme.hue.train.text, tabBarInactiveTintColor: theme.soft, tabBarHideOnKeyboard: true,
      tabBarStyle: { backgroundColor: theme.card, borderTopColor: theme.track, elevation: 0, height: 64 + insets.bottom, paddingTop: 6 },
      tabBarLabelStyle: { fontFamily: font.semibold, fontSize: 12, lineHeight: 16 }, tabBarAllowFontScaling: false, sceneStyle: { backgroundColor: theme.background },
    }}>
      {TABS.map((tab) => (
        <Tabs.Screen key={tab.name} name={tab.name} options={{
          title: tab.icon ? tab.title : coach,
          tabBarAccessibilityLabel: tab.icon ? tab.title : `${coach}, your coach`,
          tabBarIcon: ({ color, focused }) => (tab.icon ? <Icon name={tab.icon} color={color as string} width={focused ? 2.6 : 2} />
            : <View style={{ marginTop: -26, borderWidth: 4, borderColor: theme.card, borderRadius: 40 }}><View style={{ borderWidth: 3, borderColor: focused ? theme.accent : theme.sun, borderRadius: 36 }}><MoFace size={50} background={theme.sun} mood={focused ? 'joy' : 'happy'} /></View></View>),
        }} />
      ))}
    </Tabs>
  );
}
