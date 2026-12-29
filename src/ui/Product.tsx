import { Image } from 'expo-image';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Linking, ScrollView, View } from 'react-native';
import { useMe } from '@/lib/session';
import { useTheme } from '@/theme';
import { Btn, Panel, Txt, useAction } from '@/ui';
import { Columns, Home, PlaySample, Rule, TextLink, useWide } from '@/ui/Front';
import { Icon, Thing } from '@/world/Pixel';

/** Screenshots of the demo family (public/shots), cut to the part being talked about. */
const SHOTS = { garden: 780 / 452, note: 748 / 460, favour: 748 / 504, comfort: 748 / 888, flower: 748 / 1060, consent: 748 / 440, 'call-rohan': 780 / 1352, 'call-maa': 780 / 1352, quiet: 748 / 372, people: 748 / 476 };
function Shot({ of, alt, note, max = 420 }: { of: keyof typeof SHOTS; alt: string; note?: string; max?: number }) {
  const t = useTheme();
  return <View style={{ width: '100%', maxWidth: max, alignSelf: 'center', gap: 6 }}>
    <View style={{ borderWidth: t.border, borderColor: t.c.line }}><Image source={{ uri: `/shots/${of}.webp` }} accessibilityLabel={alt} style={{ width: '100%', aspectRatio: SHOTS[of] }} contentFit="cover" /></View>
    {note ? <Txt size="xs" color={t.c.muted}>{note}</Txt> : null}
  </View>;
}
function Part({ title, by, children, shot, flip }: { title: string; by?: string; children: ReactNode; shot: ReactNode; flip?: boolean }) {
  const t = useTheme(), wide = useWide(), words = <View style={{ gap: 10 }}><Txt role="header" aria-level={3} display size="xl">{title}</Txt>{children}{by ? <Txt size="sm" bold color={t.c.primary}>{by}</Txt> : null}</View>;
  return <Columns gap={wide ? 56 : 18} center>{wide && flip ? [<View key="s">{shot}</View>, <View key="w">{words}</View>] : [<View key="w">{words}</View>, <View key="s">{shot}</View>]}</Columns>;
}
const Title = ({ children }: { children: string }) => <Txt role="header" aria-level={2} display size="hero">{children}</Txt>;

const WHY: [string, string, string][] = [
  ['book', 'We think in different languages', 'She is herself in Hindi. He is quicker in English. So both say less than they mean.'],
  ['bell', 'Nobody knows what to ask', 'After food and health, the call has nowhere to go.'],
  ['clock', 'It is easy to leave for tomorrow', 'One missed week looks like any other, until it has been a month.'],
];
/** What supabase/migrations/20261228000300 sets. */
const PAYS: [string, string, number, number][] = [['phone', 'A call', 25, 10], ['mic', 'A voice note', 8, 4], ['camera', 'A shared photo', 5, 3], ['scroll', 'A hard favour', 12, 5], ['scroll', 'An easy favour', 4, 2]];
const SARVAM: [string, string][] = [
  ['Saaras', 'Writes down each sentence of a call, and every voice note.'],
  ['Sarvam Translate', 'Turns it into the other person\'s language.'],
  ['Voice Cloning', 'Says it in a voice like the speaker\'s, once they allow it.'],
  ['Bulbul', 'Reads favours aloud, and speaks when a voice is not cloned.'],
  ['Dictate', 'Hears a spoken favour, and drops the "umm" and the changed mind.'],
  ['Prism', 'Tells "I miss you" from "bring my medicine".'],
  ['DeepSeek on Token Factory', 'Turns the words into a checklist with a day and a time.'],
  ['Sarvam 105B', 'Suggests what to ask next, from the family\'s own memories.'],
  ['Embeddings on Token Factory', 'Finds a Hindi memory when you search in English.'],
  ['Document AI', 'Reads a photo of a handwritten list.'],
];
const RULES: [string, string][] = [
  ['Always a real person', 'There is no AI relative to chat to. AI carries what one person said to another.'],
  ['A person presses send', 'AI writes a draft. Someone in the family reads it and sends it.'],
  ['The database gives rewards', 'A model cannot hand out XP or warmth. The rules live in the database.'],
  ['Calls are forgotten', 'The sound is erased when the call ends, and the words within a day. Only lines you keep stay.'],
  ['Families are walled off', 'Every table checks who is asking. Our tests try to break in from another family.'],
  ['No guilt', 'A quiet month costs nothing, and nobody is ranked. Unlocked things are never taken back.'],
];

/** /about/kinfolk: the whole product for someone meeting it for the first time. In English, like the page about the models. */
export function Product() {
  const t = useTheme(), wide = useWide(), { session, startDemo } = useMe(), { busy, run } = useAction(), gap = wide ? 88 : 56;
  const demo = session ? <Btn big label="Back to the garden" icon="home" onPress={() => router.replace('/')} /> : <Btn big label="Try the demo" icon="sun" busy={busy === 'demo'} onPress={() => run('demo', startDemo)} />;
  return (
    <ScrollView style={{ flex: 1, backgroundColor: t.c.bg }} contentContainerStyle={{ width: '100%', maxWidth: 1080, alignSelf: 'center', padding: 20, paddingBottom: 72, gap }}>
      <View style={{ gap: wide ? 36 : 20 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}><Home /><TextLink label="Follow one sentence through Sarvam" onPress={() => router.push('/about/how')} /></View>
        <Columns gap={wide ? 48 : 22} center>
          <View style={{ gap: 14 }}>
            <Title>Kinfolk is an app that gets families to talk more.</Title>
            <Txt>It is for up to six people who live apart, and may not share a first language. You call, leave voice notes and ask small favours, each in your own language. Every time you talk, the garden you share grows.</Txt>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{demo}<Btn big kind="plain" icon="play" label="Watch the film" onPress={() => Linking.openURL('https://youtu.be/5yCeF6FO9uk')} /></View>
            <Txt size="sm" color={t.c.muted}>No sign-up. You get a garden of your own, with a sample family in it.</Txt>
          </View>
          <Shot of="garden" max={520} alt="A pixel garden in daylight: a house with a marigold garland, Rohan, Maa, Papa and Isha on the path, and flowers around them" />
        </Columns>
      </View>

      <View style={{ gap: 22 }}>
        <Title>“Eaten?” “Yes.” “Okay, bye.”</Title>
        <Txt style={{ maxWidth: 680 }}>Most of us know this call. It is not short because nobody cares. We think it is short for three reasons, and Kinfolk has an answer to each.</Txt>
        <Columns>{WHY.map(([icon, a, b]) => <View key={a} style={{ gap: 6 }}><Icon name={icon} size={44} accent={t.c.marigold} /><Txt bold size="lg">{a}</Txt><Txt>{b}</Txt></View>)}</Columns>
      </View>

      <View style={{ gap }}>
        <Part title="Each of you speaks your own language" by="Saaras, Sarvam Translate, Voice Cloning, Bulbul" shot={<View style={{ flexDirection: 'row', gap: 12 }}><View style={{ flex: 1 }}><Shot of="call-rohan" alt="Rohan's phone during a call. Maa's words appear in English, with her Hindi underneath" note="Rohan's phone" /></View><View style={{ flex: 1 }}><Shot of="call-maa" alt="Maa's phone in the same call. Her own Hindi words, and a question to ask Rohan, in large text" note="Maa's phone, the same call" /></View></View>}>
          <Txt>Maa says she made rajma, in Hindi. Rohan reads it in English, then hears it, with her own words just below. He answers in English and she gets Hindi.</Txt>
          <Txt>On our filmed call the words arrived about 3 seconds after they were said, and the voice at 5 to 6. It feels like having an interpreter in the room.</Txt>
          <TextLink label="See a call in the film" onPress={() => Linking.openURL('https://youtu.be/5yCeF6FO9uk?t=32')} />
        </Part>
        <Part flip title="There is always something to ask" by="Sarvam 105B" shot={<Shot of="quiet" alt="A card on the call screen: Gone quiet? Ask Maa: Did you cook something special for yourself today?" />}>
          <Txt>When a call goes quiet, a question lights up. It comes from the favours, photos and voice notes these two people already share. This one came from a note in which Maa asked whether he had eaten.</Txt>
          <Txt>It only prompts. The two of them still do the talking.</Txt>
        </Part>
        <Part title="“I miss you” is not a chore" by="Voice Cloning, Prism" shot={<Shot of="note" alt="A voice note from Maa in Hindi with its English translation, and a button to hear it in Maa's voice" />}>
          <Txt>A voice note arrives in both languages. If Maa has said yes, Rohan can hear the English in a voice like hers.</Txt>
          <Txt>And when someone starts to ask a favour but is really saying something loving, Prism notices and Kinfolk offers to send it as a message, in their own voice.</Txt>
          <PlaySample id="hi" label="Maa, in Hindi" kind="warm" /><PlaySample id="en" label="What Rohan hears" />
          <Txt size="xs" color={t.c.muted}>A sample voice made by AI.</Txt>
        </Part>
        <Part flip title="A favour is a reason to talk" by="Dictate, Prism, Token Factory" shot={<Shot of="favour" alt="A quest from Maa: Bring my medicines tomorrow evening, with her Hindi words, a checklist and a time" />}>
          <Txt>Maa speaks one sentence and it becomes a small quest with a day, a time and a checklist. Kinfolk hears that it is about medicine, so it asks her to check the details before it goes.</Txt>
          <Txt>Rohan does it, she thanks him, and the garden shows it.</Txt>
        </Part>
        <Part title="Made for Maa as much as for Rohan" by="Bulbul, Dictate" shot={<Shot of="comfort" max={340} alt="Comfort Mode in Hindi: four large buttons, to talk to Rohan, leave a voice note, ask a favour and share a memory" />}>
          <Txt>Comfort Mode has the same garden with bigger letters, bigger buttons and less to look at. Anything can be spoken, and anything can be read aloud.</Txt>
          <Txt>A cat sits on every main screen. Tell her what you want in your own words and she finds the button for you. She asks before she sends anything.</Txt>
          <Txt>The app speaks English, Hindi, Bengali, Marathi, Telugu, Tamil, Gujarati, Kannada, Malayalam and Punjabi, and can write the Indian ones in English letters.</Txt>
        </Part>
        <Part flip title="Room for the whole family" shot={<Shot of="people" alt="Maa, Papa and Isha side by side, each with a small warmth bar, and Rohan's warmth with Maa below" />}>
          <Txt>Everyone lives in one garden, and you share a separate warmth with each of them. Tap Papa, and the big button calls Papa.</Txt>
          <Txt>A call is always between two people, because that is where the real talking happens. Voice notes stay between the two of you as well.</Txt>
        </Part>
      </View>

      <View style={{ gap: 26 }}>
        <Title>The garden pays you to talk</Title>
        <Txt style={{ maxWidth: 680 }}>A call is worth twice the hardest errand. XP is yours, for hats and small things. Warmth belongs to two people, and it is what makes the garden bloom. Calling Papa counts as much as calling Maa.</Txt>
        <Panel><View style={{ gap: 4 }}>
          <View style={{ flexDirection: 'row' }}><View style={{ flex: 1 }} /><Txt size="xs" bold color={t.c.muted} style={{ width: 70, textAlign: 'right' }}>XP</Txt><Txt size="xs" bold color={t.c.muted} style={{ width: 80, textAlign: 'right' }}>Warmth</Txt></View>
          {PAYS.map(([icon, what, xp, warmth], i) => <View key={what} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 }}><Icon name={icon} size={28} /><Txt bold={i < 2} style={{ flex: 1 }}>{what}</Txt><Txt display size={i < 2 ? 'xl' : 'md'} style={{ width: 46, textAlign: 'right' }}>{xp}</Txt><Txt display size={i < 2 ? 'xl' : 'md'} color={t.c.fresh} style={{ width: 68, textAlign: 'right' }}>{`+${warmth}`}</Txt></View>)}
        </View></Panel>
        <Txt style={{ maxWidth: 680 }}>It is not a daily chore. Warmth never drops, there is no streak to lose, and a reminder comes once a week at most. Each reward has a daily limit, so there is nothing to gain from tapping all evening.</Txt>
        <View style={{ marginTop: wide ? 40 : 20 }}><Part title="Flowers that remember" shot={<Shot of="flower" alt="A big orange flower for Saturday, 26 December, when Rohan called Maa, with Maa's rajma secret in English and Hindi, kept from the call" />}>
          <Txt>Every call and voice note grows a flower. Tap one and you are back on that day, with the voice note to play again, or the line you kept from the call, in both languages.</Txt>
          <Txt>A note you have not heard yet is a bud. It opens when you listen.</Txt>
          <Txt>Hats run out. This does not, because the reward is your own family.</Txt>
          <View style={{ flexDirection: 'row', gap: 14, alignItems: 'flex-end' }} aria-hidden>{['call-0', 'voice-2', 'call-1', 'bud', 'voice-0', 'call-2'].map((k) => <Thing key={k} name={k} scale={3} />)}</View>
        </Part></View>
      </View>

      <View style={{ gap: 20 }}>
        <Title>Why this needs Sarvam</Title>
        <Txt style={{ maxWidth: 680 }}>Take Sarvam out, and Maa and Rohan have a pretty garden and the same short call. Families switch between Hindi and English in the middle of a sentence, and a parent may not want to type at all. The models have to be good at Indian voices first.</Txt>
        <View>{SARVAM.map(([a, b]) => <View key={a}><Rule /><View style={{ flexDirection: wide ? 'row' : 'column', columnGap: 32, paddingVertical: 12 }}><Txt bold size="lg" style={{ width: wide ? 300 : undefined }}>{a}</Txt><Txt style={{ flex: wide ? 1 : undefined }}>{b}</Txt></View></View>)}<Rule /></View>
        <Btn kind="plain" style={{ alignSelf: 'flex-start' }} icon="mic" label="Follow one sentence through all of it" onPress={() => router.push('/about/how')} />
      </View>

      <View style={{ gap: 26 }}>
        <Title>What we promise the family</Title>
        <Columns gap={wide ? 56 : 24}>
          <View style={{ gap: 18 }}>{RULES.map(([a, b]) => <View key={a} style={{ gap: 2 }}><Txt bold size="lg">{a}</Txt><Txt>{b}</Txt></View>)}</View>
          <View style={{ gap: 28 }}>
            <Shot of="consent" alt="The setting Your voice in other languages, with a Turn on button" note="Off until the person whose voice it is turns it on." />
            <View style={{ gap: 6 }}><Txt bold size="lg">Still to do</Txt><Txt>Eight of the ten languages began as AI drafts and have not been read by a native speaker yet. Kinfolk runs in the browser today, and has not been tested as an installed app on a real phone.</Txt></View>
          </View>
        </Columns>
      </View>

      <View style={{ gap: 18 }}>
        <Title>Try it in two minutes</Title>
        {['Open the demo. You are Rohan, and the cat shows you round.', 'Listen to Maa\'s note, then tap the biggest flowers in the garden.', 'Tap "Talk to Maa", then "Talk in your own languages", then "Open Maa\'s phone". Speak from either tab.'].map((s, i) => <View key={s} style={{ flexDirection: 'row', gap: 14, alignItems: 'baseline' }}><Txt display size="xl" color={t.c.primary}>{i + 1}</Txt><Txt style={{ flex: 1, maxWidth: 640 }}>{s}</Txt></View>)}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 20, rowGap: 10 }}>{demo}<TextLink label="Read the code" onPress={() => Linking.openURL('https://github.com/upspal/kinfolk')} /></View>
      </View>
    </ScrollView>
  );
}
