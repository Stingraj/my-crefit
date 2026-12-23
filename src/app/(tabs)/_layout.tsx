import { Tabs } from 'expo-router/js-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/design/theme';
import { font } from '@/design/tokens';
import { Icon, type IconName } from '@/design/ui';

const TABS: { name: string; title: string; icon: IconName }[] = [
  { name: 'index', title: 'Today', icon: 'today' }, { name: 'train', title: 'Train', icon: 'train' }, { name: 'skills', title: 'Skills', icon: 'skills' },
  { name: 'food', title: 'Food', icon: 'food' }, { name: 'progress', title: 'Progress', icon: 'progress' },
];

export default function TabsLayout() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Tabs screenOptions={{
      headerShown: false, tabBarActiveTintColor: theme.ink, tabBarInactiveTintColor: theme.soft,
      tabBarStyle: { backgroundColor: theme.background, borderTopColor: theme.track, elevation: 0, height: 62 + insets.bottom, paddingTop: 5 },
      tabBarLabelStyle: { fontFamily: font.medium, fontSize: 12, lineHeight: 17 }, tabBarAllowFontScaling: false, sceneStyle: { backgroundColor: theme.background },
    }}>
      {TABS.map((tab) => (
        <Tabs.Screen key={tab.name} name={tab.name} options={{ title: tab.title, tabBarIcon: ({ color, focused }) => <Icon name={tab.icon} color={color as string} width={focused ? 2.8 : 2} /> }} />
      ))}
    </Tabs>
  );
}
