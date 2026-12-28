import { router, useLocalSearchParams } from 'expo-router';
import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { useMe } from '@/lib/session';
import { useTheme } from '@/theme';
import { Bar, Btn, Txt, useAction } from '@/ui';
import { Product } from '@/ui/Product';
import { Columns, Home, PlaySample, Rule, useWide } from '@/ui/Front';

/** /about/how, and /about/kinfolk for the whole product. Not a fixed route, because a signed-out visitor to "/" would fall through to it.
 * For anyone who wonders what happens behind the garden. In English: it is about the models, and no family needs it to use Kinfolk. */
function Step({ name, note, children }: { name: string; note: string; children: ReactNode }) {
  const t = useTheme(), wide = useWide();
  return <><Rule /><View style={{ flexDirection: wide ? 'row' : 'column', gap: wide ? 32 : 8, paddingVertical: 18 }}>
    <View style={{ width: wide ? 230 : undefined }}><Txt display size="xl">{name}</Txt><Txt size="xs" color={t.c.muted}>{note}</Txt></View>
    <View style={{ flex: wide ? 1 : undefined, gap: 8 }}>{children}</View>
  </View></>;
}
const Sure = ({ what, percent }: { what: string; percent: number }) => <View accessible accessibilityLabel={`${what}, ${percent}%`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, maxWidth: 420 }}><Txt size="sm" bold style={{ width: 76 }}>{what}</Txt><View style={{ flex: 1 }}><Bar value={percent} max={100} /></View><Txt size="sm" bold>{percent}%</Txt></View>;
const REST: [string, string][] = [
  ['Saaras and Sarvam Translate', 'Every sentence of a call, written down and turned into the other language.'],
  ['Voice Cloning', "Maa's words in English, in a voice like hers. Off until she says yes."],
  ['Sarvam 105B', 'What to ask next on a call, from your own shared memories.'],
  ['Document AI', 'A photo of a handwritten list becomes a checklist.'],
  ['Embeddings', 'Search "flower" and find a memory written in Hindi.'],
  ['The garden cat', 'Tell her what you need, in ten languages. Dictate hears it, and Token Factory does it for you.'],
];
export default function About() { return useLocalSearchParams<{ page: string }>().page === 'how' ? <How /> : <Product />; }
function How() {
  const t = useTheme(), { session, startDemo } = useMe(), { busy, run } = useAction();
  const cta = session ? <Btn label="Back to the garden" icon="home" onPress={() => router.replace('/')} /> : <Btn label="Try the demo" icon="sun" busy={busy === 'demo'} onPress={() => run('demo', startDemo)} />;
  return (
    <ScrollView style={{ flex: 1, backgroundColor: t.c.bg }} contentContainerStyle={{ width: '100%', maxWidth: 1040, alignSelf: 'center', padding: 20, paddingBottom: 56, gap: 26 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}><Home />{cta}</View>
      <View style={{ gap: 8 }}><Txt role="header" display size="hero">Follow one sentence</Txt><Txt style={{ maxWidth: 640 }}>Maa changes her mind halfway through. This is what each Sarvam model does with it.</Txt></View>
      <View>
        <Step name="Maa speaks" note="Sample voice by Bulbul"><Txt bold>बेटा, कल शाम को, उम्म, नहीं नहीं, परसों शाम को मेरी बीपी की दवा ले आना</Txt><PlaySample id="ask" label="Play" kind="warm" /></Step>
        <Step name="Dictate" note="1.1 seconds"><Txt bold>बेटा, परसों शाम को मेरी BP की दवा ले आना।</Txt><Txt>The "umm" and the wrong day are gone. She meant the day after tomorrow.</Txt></Step>
        <Step name="Prism" note="0.3 seconds"><Sure what="Quest" percent={97} /><Sure what="Medicine" percent={95} /><Txt>So the app asks her to check the details before anything is sent.</Txt></Step>
        <Step name="Token Factory" note="2.3 seconds"><Txt bold>Pick up BP medicine. Day after tomorrow, 6:00 pm.</Txt><Txt>DeepSeek names the day. Our own code works out the date and sets the reward, so a model never can.</Txt></Step>
        <Step name="Bulbul" note="1.9 seconds"><Txt>Rohan taps Listen and hears it. Maa pressed send, not the AI.</Txt></Step>
        <Rule />
      </View>
      <Txt role="header" display size="xl">The rest of the family</Txt>
      {[REST.slice(0, 3), REST.slice(3)].map((row) => <Columns key={row[0][0]}>{row.map(([a, b]) => <View key={a} style={{ gap: 2 }}><Txt bold>{a}</Txt><Txt size="sm">{b}</Txt></View>)}</Columns>)}
      <Btn kind="plain" style={{ alignSelf: 'flex-start' }} icon="leaf" label="See the whole product" onPress={() => router.push('/about/kinfolk')} />
    </ScrollView>
  );
}
