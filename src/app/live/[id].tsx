import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { api, AppError, rows, toDataUrl } from '@/lib/api';
import { playThrough } from '@/lib/audio';
import { canListen, openEar, type Ear } from '@/lib/ear';
import { useT } from '@/lib/i18n';
import { useFamily } from '@/lib/session';
import { ownTab, supabase } from '@/lib/supabase';
import { keepLine } from '@/lib/flowers';
import type { CallLine, ChatPrompt, LiveCall, Reward } from '@/lib/types';
import { useTheme } from '@/theme';
import { Btn, Failed, Loading, Panel, Screen, Txt, useAction, useToast } from '@/ui';
import { celebrate, Photo } from '@/ui/bits';
import { Recorder } from '@/ui/Recorder';
import { Avatar, Icon } from '@/world/Pixel';

const QUIET = 8_000, PATIENCE = 40_000, RINGS = 95_000; // a pause this long brings up something to ask; the last two are for the caller
const KIND = { quest: ['scroll', 'From your quests'], memory: ['book', 'From your memories'], voice: ['mic', 'From your voice messages'], call: ['heart', 'From what you just said'] } as const;
/** In a demo both people can be on one screen, so only the window in use listens and speaks. */
const inUse = (demo: boolean) => Platform.OS !== 'web' || (document.visibilityState === 'visible' && (!demo || document.hasFocus()));

/** What a line sounds like, fetched as soon as it exists and used once. */
const coming = new Map<string, Promise<string>>();
const sound = (line: string) => {
  const p = coming.get(line) ?? rows<{ sound: string }>(supabase.from('call_sounds').select('sound').eq('line_id', line).single()).then((r) => r.sound);
  coming.set(line, p); p.finally(() => setTimeout(() => coming.delete(line), 60_000)).catch(() => {});
  return p;
};

/** A call where each person speaks, and hears, their own language. */
export default function Live() {
  const { id } = useLocalSearchParams<{ id: string }>(), { me, others } = useFamily(), { t: say } = useT(), qc = useQueryClient();
  const call = useQuery({ queryKey: ['live-call', id], staleTime: 0, refetchInterval: (q) => (!q.state.data || q.state.data.status === 'ended' ? false : 4_000), queryFn: () => rows<LiveCall>(supabase.from('live_calls').select('*').eq('id', id).single()) });
  const lines = useQuery({ queryKey: ['call-lines', id], enabled: call.data?.status === 'live', staleTime: 0, refetchInterval: 4_000, queryFn: () => rows<CallLine[]>(supabase.from('call_lines').select('*').eq('call_id', id).order('created_at')) });
  useEffect(() => {
    const ch = supabase.channel(`call-${id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'call_lines', filter: `call_id=eq.${id}` }, ({ new: l }) => {
        // The change itself carries the line, so nobody waits for another trip to the server.
        if (!('id' in l)) return;
        const line = l as CallLine;
        if (line.ready && line.speaker_id !== me.id) sound(line.id).catch(() => {});
        qc.setQueryData<CallLine[]>(['call-lines', id], (old) => (old ? [...old.filter((x) => x.id !== line.id), line].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at)) : old));
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'live_calls', filter: `id=eq.${id}` }, () => qc.invalidateQueries({ queryKey: ['live-call', id] })).subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [id, qc, me.id]);
  const [reward, setReward] = useState<Reward>(), over = useRef(false);
  const hangUp = useCallback(async () => {
    if (over.current) return;
    over.current = true;
    try { setReward(await api.endCall(id)); } catch (e) { over.current = false; throw e; }
    await call.refetch(); qc.invalidateQueries({ queryKey: ['family'] });
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  // Walking away from this screen is hanging up.
  const open = useRef(false); open.current = Boolean(call.data && call.data.status !== 'ended');
  useEffect(() => () => { if (open.current && !over.current) api.endCall(id).catch(() => {}); }, [id]);

  if (call.isError && !call.data) return <Screen title={say('A phone call')}><Failed retry={call.refetch} /></Screen>;
  const c = call.data, them = others.find((o) => o.id === c?.caller_id || o.id === c?.callee_id);
  if (!c || !them) return <Loading />;
  if (c.status === 'ringing') return <Waiting call={c} them={them} hangUp={hangUp} mine={c.caller_id === me.id} />;
  if (c.status === 'live') return <Talking id={id} them={them} lines={lines.data} hangUp={hangUp} />;
  return <After them={them} answered={Boolean(c.answered_at)} lines={lines.data ?? []} reward={reward} />;
}
type Them = ReturnType<typeof useFamily>['others'][number];

function Waiting({ call, them, hangUp, mine }: { call: LiveCall; them: Them; hangUp: () => Promise<void>; mine: boolean }) {
  const t = useTheme(), { t: tr } = useT(), { family, sample } = useFamily(), { busy, run } = useAction(), [late, setLate] = useState(false);
  const demo = Boolean(family?.is_demo) && Platform.OS === 'web' && !ownTab;
  useEffect(() => { const a = setTimeout(() => setLate(true), PATIENCE), b = setTimeout(() => hangUp().catch(() => {}), RINGS); return () => { clearTimeout(a); clearTimeout(b); }; }, [hangUp]);
  return (
    <Screen footer={<Btn big kind="danger" icon="phone" label={tr('Stop calling')} busy={busy === 'end'} onPress={() => run('end', hangUp)} />}>
      <View style={{ alignItems: 'center', gap: 14, paddingTop: 48 }}>
        <Avatar avatar={them.avatar_key} accessory={them.accessory_key} scale={12} />
        <Txt role="header" display size="hero" center>{tr('Calling {name}', { name: them.display_name })}</Txt>
        <Txt center color={t.c.muted}>{tr('You speak your language, {name} hears theirs.', { name: them.display_name })}</Txt>
      </View>
      {sample(them.id) ? <Txt center>{tr('In this demo only Rohan and Maa can pick up. {name} is here so you can see a bigger family.', { name: them.display_name })}</Txt> : null}
      {demo && mine && !sample(them.id) ? <Panel fill={t.c.soft}>
        <Txt bold>{tr("Answer as {name}", { name: them.display_name })}</Txt>
        <Txt size="sm" color={t.c.muted}>{tr('This opens their side in a new tab. Answer there, then talk from either tab. Whichever tab you are looking at listens and speaks.')}</Txt>
        <Btn kind="warm" icon="phone" style={{ marginTop: 10 }} label={tr("Open {name}'s phone", { name: them.display_name })} busy={busy === 'open'} onPress={() => {
          const tab = window.open('about:blank'); // before anything slow, or the browser blocks it
          return run('open', async () => {
            try { const { key } = await api.swapDemo(); const to = `${window.location.origin}/join/demo?as=${encodeURIComponent(key)}`; if (tab) tab.location.href = to; else window.location.assign(to); } catch (e) { tab?.close(); throw e; }
          });
        }} />
      </Panel> : null}
      {late ? <Panel><Txt>{tr('{name} may be busy. You can leave a voice message instead.', { name: them.display_name })}</Txt>
        <Btn kind="plain" icon="mic" style={{ marginTop: 10 }} label={tr('Record a message')} busy={busy === 'voice'} onPress={() => run('voice', async () => { await hangUp(); router.replace(`/voice?to=${them.id}`); })} /></Panel> : null}
    </Screen>
  );
}

function Talking({ id, them, lines, hangUp }: { id: string; them: Them; lines?: CallLine[]; hangUp: () => Promise<void> }) {
  const t = useTheme(), { t: tr } = useT(), { me, family } = useFamily(), toast = useToast(), { busy, run } = useAction(), demo = Boolean(family?.is_demo);
  const ear = useRef<Ear | null>(null), [state, setState] = useState<'starting' | 'tap' | 'on' | 'manual'>(canListen ? 'starting' : 'manual');
  const [muted, setMuted] = useState(false), [speaking, setSpeaking] = useState(false), [sending, setSending] = useState(0), [hearing, setHearing] = useState<string>();
  const live = useRef({ muted, full: false }); live.current.muted = muted;
  const last = useRef(Date.now()), chain = useRef(Promise.resolve());

  // One sentence at a time, so they arrive in the order they were said.
  const send = useCallback((sound: string | Promise<string>) => {
    setSending((n) => n + 1); last.current = Date.now();
    chain.current = chain.current.then(async () => {
      try { await api.sayOnCall(id, await sound); } catch (e) {
        const code = e instanceof AppError ? e.code : 'generic';
        if (code === 'call_limit') live.current.full = true;
        if (code !== 'call_ended') toast(tr(`err.${code}`));
      } finally { setSending((n) => n - 1); last.current = Date.now(); }
    });
  }, [id, toast, tr]);
  const sender = useRef(send); sender.current = send;

  useEffect(() => {
    if (!canListen) return;
    let gone = false;
    openEar({
      open: () => !live.current.muted && !live.current.full && inUse(demo), onSpeaking: (on) => { setSpeaking(on); last.current = Date.now(); }, onSentence: (wav) => sender.current(wav),
    }).then((e) => { if (gone) return e.close(); ear.current = e; setState(e.asleep() ? 'tap' : 'on'); }).catch(() => { if (!gone) { setState('manual'); toast(tr('err.mic_denied')); } });
    return () => { gone = true; ear.current?.close(); ear.current = null; };
  }, [demo]); // eslint-disable-line react-hooks/exhaustive-deps

  // Their words play one after another. A sentence whose voice never came stays as a caption.
  const played = useRef<Map<string, number> | null>(null), playing = useRef(false);
  const next = useCallback(async () => {
    if (!lines || playing.current) return;
    if (!played.current) played.current = new Map(lines.filter((l) => l.ready).map((l) => [l.id, 0])); // rejoining does not replay the call
    if (state === 'starting' || state === 'tap' || !inUse(demo) || ear.current?.talking()) return; // never over someone who is mid-sentence
    for (const l of lines) {
      if (l.speaker_id === me.id) continue;
      const seen = played.current.get(l.id);
      if (seen === 0) continue;
      if (!l.ready) { if (seen === undefined) played.current.set(l.id, Date.now()); if (Date.now() - (seen ?? Date.now()) < 9_000) return; played.current.set(l.id, 0); continue; }
      played.current.set(l.id, 0); playing.current = true; setHearing(l.id);
      try {
        const words = await sound(l.id);
        await (ear.current ? ear.current.play(words) : playThrough(words));
      } catch { /* the caption is still there */ } finally { playing.current = false; last.current = Date.now(); setHearing(undefined); }
      return;
    }
  }, [lines, state, demo, me.id]);
  useEffect(() => { next(); const x = setInterval(next, 700); return () => clearInterval(x); }, [next, hearing]);

  const list = lines ?? [], status = hearing ? tr('{name} is speaking', { name: them.display_name }) : speaking ? tr('Listening...') : sending ? tr('Sending your words...') : muted ? tr('Your microphone is off') : tr('Just talk. {name} will hear you.', { name: them.display_name });
  return (
    <Screen footer={<View style={{ flexDirection: 'row', gap: 10 }}>
      {state === 'on' ? <Btn kind="plain" icon={muted ? 'mic' : 'stop'} style={{ flex: 1 }} label={tr(muted ? 'Unmute' : 'Mute')} onPress={() => setMuted(!muted)} /> : null}
      <Btn kind="danger" icon="phone" style={{ flex: 1 }} label={tr('End call')} busy={busy === 'end'} onPress={() => run('end', async () => { await Promise.race([chain.current, new Promise((r) => setTimeout(r, 4000))]); await hangUp(); })} />
    </View>}>
      <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-end', gap: 36, paddingTop: 8 }}>
        {[{ p: them, on: Boolean(hearing) }, { p: me, on: speaking }].map(({ p, on }) => (
          <View key={p.id} style={{ alignItems: 'center', gap: 4 }}>
            <Panel pad={false} fill={on ? t.c.marigold : t.c.soft}><View style={{ padding: 10 }}><Avatar avatar={p.avatar_key} accessory={p.accessory_key} scale={6} /></View></Panel>
            <Txt size="sm" bold>{p.id === me.id ? tr('You') : p.display_name}</Txt>
          </View>))}
      </View>
      {state === 'tap' ? <Btn big icon="mic" label={tr('Tap to start talking')} onPress={async () => { await ear.current?.wake(); setState('on'); }} />
        : <View accessibilityLiveRegion="polite"><Txt center bold>{state === 'starting' ? tr('Turning on your microphone...') : status}</Txt></View>}
      {state === 'manual' ? <Recorder idleText={tr('Tap, say it, and tap again.')} onDone={(uri) => send(toDataUrl(uri))} /> : null}
      {list.slice(-1).map((l) => <Line key={l.id} l={l} mine={l.speaker_id === me.id} />)}
      <Ask id={id} them={them} count={list.length} mine={list.filter((l) => l.speaker_id === me.id).length} idle={() => !speaking && !hearing && !sending && Date.now() - last.current > QUIET} />
      <View style={{ gap: 10 }}>{list.slice(-6, -1).reverse().map((l) => <Line key={l.id} l={l} mine={l.speaker_id === me.id} />)}</View>
    </Screen>
  );
}

function Line({ l, mine }: { l: CallLine; mine: boolean }) {
  const t = useTheme(), other = mine ? l.heard : l.said;
  return (
    <View style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '88%' }}>
      <Panel fill={mine ? t.c.soft : t.c.card}>
        <Txt>{mine ? l.said : l.heard}</Txt>
        {l.said !== l.heard ? <Txt size="xs" color={t.c.muted}>{other}</Txt> : null}
      </Panel>
    </View>
  );
}

/** Something to ask next, from the family's own quests, memories and messages. It steps forward when the talk goes quiet. */
function Ask({ id, them, count, mine, idle }: { id: string; them: Them; count: number; mine: number; idle: () => boolean }) {
  const t = useTheme(), { t: tr } = useT(), name = them.display_name, [quiet, setQuiet] = useState(false), [at, setAt] = useState(0), from = useRef(0);
  const plain = useMemo<ChatPrompt[]>(() => ['What was the best part of your day?', 'What did you eat today? Who cooked?', 'What made you laugh this week?', 'Tell me about when you were my age.', 'What should we do together next time we meet?'].map((x) => ({ text: tr(x), kind: 'call' })), [tr]);
  const [deck, setDeck] = useState<ChatPrompt[]>(), asking = useRef(false), said = useRef(0);
  const more = useCallback(async () => {
    if (asking.current) return;
    asking.current = true; said.current = count;
    try { const p = await api.callPrompts(id); setDeck((d) => [...(d ?? []), ...(p.length ? p : d ? [] : plain)]); } catch { setDeck((d) => d ?? plain); } finally { asking.current = false; }
  }, [id, count, plain]);
  useEffect(() => { more(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const isQuiet = useRef(idle); isQuiet.current = idle;
  useEffect(() => { const x = setInterval(() => setQuiet(isQuiet.current()), 1000); return () => clearInterval(x); }, []);
  // Once they have spoken again, the question on screen has probably been asked.
  useEffect(() => { if (mine > from.current) { from.current = mine; if (quiet) { setAt((n) => n + 1); setQuiet(false); } } }, [mine, quiet]);
  // Near the end of the deck, and after some real talk, ask for follow-ups to what was said.
  useEffect(() => { if (deck && at >= deck.length - 1 && count >= said.current + 3) more(); }, [at, count, deck, more]);
  const p = deck?.[at % Math.max(deck.length, 1)];
  if (!p) return null;
  const [icon, source] = KIND[p.kind];
  return (
    <View accessibilityLiveRegion="polite"><Panel fill={quiet ? t.c.marigold : t.c.card}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Icon name={icon} size={20} /><Txt size="xs" bold color={quiet ? t.c.onWarm : t.c.muted} style={{ flex: 1 }}>{quiet ? tr('Gone quiet? Ask {name}:', { name }) : deck === plain || plain.includes(p) ? tr('Ask {name}', { name }) : tr(source)}</Txt></View>
      <Txt size="lg" bold color={quiet ? t.c.onWarm : t.c.ink} style={{ marginVertical: 6 }}>{p.text}</Txt>
      {p.photo ? <Photo path={p.photo} height={130} /> : null}
      {deck!.length > 1 ? <Pressable accessibilityRole="button" onPress={() => { setAt(at + 1); setQuiet(false); }} style={{ minHeight: t.touch, justifyContent: 'center' }}><Txt size="sm" bold color={quiet ? t.c.onWarm : t.c.primary}>{tr('Something else')}</Txt></Pressable> : null}
    </Panel></View>
  );
}

function After({ them, answered, lines, reward }: { them: Them; answered: boolean; lines: CallLine[]; reward?: Reward }) {
  const t = useTheme(), { t: tr } = useT(), { me, family } = useFamily(), { busy, run } = useAction(), toast = useToast(), qc = useQueryClient(), [kept, setKept] = useState<string[]>([]);
  const words = (l: CallLine) => (l.speaker_id === me.id ? l.said : l.heard), counted = Boolean(reward && (reward.xp || reward.warmth));
  const done = () => { qc.invalidateQueries(); if (counted) celebrate(reward!, tr('A call with {name}', { name: them.display_name }), { icon: 'phone', who: them.display_name }); else router.dismissTo('/'); };
  if (!answered) return (
    <Screen footer={<Btn big icon="home" label={tr('Back to the garden')} onPress={done} />}>
      <View style={{ alignItems: 'center', gap: 12, paddingTop: 48 }}><Avatar avatar={them.avatar_key} accessory={them.accessory_key} scale={10} /><Txt role="header" display size="xl" center>{tr('You did not get to talk this time.')}</Txt></View>
      <Btn kind="plain" icon="mic" label={tr('Record a message')} onPress={() => router.replace('/voice')} />
    </Screen>
  );
  return (
    <Screen footer={<Btn big icon="home" label={tr(counted ? 'See what grew' : 'Back to the garden')} onPress={done} />}>
      <View style={{ alignItems: 'center', gap: 8, paddingTop: 20 }}><Icon name="heart" size={56} accent="#F0507F" /><Txt role="header" display size="xl" center>{tr('Lovely to hear you two.')}</Txt></View>
      {lines.length ? <>
        <Txt bold>{tr('Keep a favourite line?')}</Txt>
        <Txt size="sm" color={t.c.muted}>{tr('Lines you keep become memories everyone in {family} can see. The rest of the call is erased within a day.', { family: family!.name })}</Txt>
        {lines.slice(-20).map((l) => <Panel key={l.id}>
          <Txt size="xs" bold color={t.c.muted}>{l.speaker_id === me.id ? tr('You') : them.display_name}</Txt><Txt>{words(l)}</Txt>
          {kept.includes(l.id) ? <Txt size="sm" bold color={t.c.primary}>{tr('Kept in your memories')}</Txt>
            : <Btn kind="quiet" icon="heart" label={tr('Keep this')} busy={busy === l.id} onPress={() => run(l.id, async () => {
              await api.shareMemory(family!.id, null, keepLine(l.speaker_id === me.id ? me.display_name : them.display_name, words(l), l.speaker_id === me.id ? l.heard : l.said));
              setKept((k) => [...k, l.id]); toast(tr('Kept in your memories'));
            })} />}
        </Panel>)}
      </> : null}
    </Screen>
  );
}
