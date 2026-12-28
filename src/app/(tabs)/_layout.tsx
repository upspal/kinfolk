import { useWindowDimensions } from 'react-native';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useT } from '@/lib/i18n';
import { useCatalog, useFamily, useQuests, useRules } from '@/lib/session';
import { useTheme } from '@/theme';
import { Icon } from '@/world/Pixel';

const TABS = [['index', 'Home', 'home'], ['quests', 'Quests', 'scroll'], ['together', 'Together', 'sun'], ['memories', 'Memories', 'book'], ['me', 'Me', 'person']] as const;
export default function Layout() {
  const t = useTheme(), { t: tr, lang, latin } = useT(), inset = useSafeAreaInsets(), { me } = useFamily();
  const waiting = useQuests().data?.filter((q) => q.status === 'pending' && q.assigned_to === me?.id && !(q.postponed_until && Date.parse(q.postponed_until) > Date.now())).length;
  useCatalog(); useRules(); // Fetched once here, so the garden, the character and a new quest open complete.
  const comfort = t.mode === 'comfort', narrow = useWindowDimensions().width < 360;
  return (
    <Tabs screenOptions={{
      headerShown: false, tabBarActiveTintColor: t.c.ink, tabBarInactiveTintColor: t.c.muted, tabBarHideOnKeyboard: true,
      tabBarLabelPosition: 'below-icon',
      tabBarLabelStyle: { fontFamily: t.font.bold, fontSize: (comfort && !narrow ? 15 : narrow ? 12 : 13) - (latin ? 0 : lang === 'hi' ? 1 : 2), lineHeight: comfort ? 22 : 18 },
      tabBarStyle: { height: (comfort ? 86 : 66) + inset.bottom, paddingTop: 6, backgroundColor: t.c.card, borderTopWidth: t.border, borderTopColor: t.c.line, elevation: 0 },
      sceneStyle: { backgroundColor: t.c.bg },
    }}>
      {TABS.map(([name, title, icon]) => (
        <Tabs.Screen key={name} name={name} options={{
          title: tr(title), tabBarBadge: name === 'quests' && waiting ? waiting : undefined, tabBarBadgeStyle: { backgroundColor: t.c.hibiscus, color: '#FFF', fontFamily: t.font.bold },
          tabBarIcon: ({ focused }) => <Icon name={icon} size={comfort ? 33 : 22} color={focused ? t.c.ink : t.c.muted} accent={focused ? t.c.marigold : t.c.sunk} />,
        }} />
      ))}
    </Tabs>
  );
}
