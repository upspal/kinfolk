import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session } from '@supabase/supabase-js';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { api, AppError, rows } from './api';
import { flowersOf } from './flowers';
import { translate } from './i18n';
import { isLang, speechLocale, type Lang } from './languages';
import { supabase } from './supabase';
import type { Activity, Family, Memory, Notice, Profile, Progress, Quest, Relationship, RewardRule, Ritual, RitualAnswer, Unlockable, VoiceMessage, WarmthEvent } from './types';

type Me = { near?: string; setNear: (id: string) => void; ready: boolean; planting: boolean; session: Session | null; profile: Profile | null; lang: Lang; setLang: (l: Lang) => void; error: boolean; reload: () => void; startDemo: () => Promise<void>; swapDemo: () => Promise<void>; enterDemo: (key: string) => Promise<void> };
const Ctx = createContext<Me>(null!);
export const useMe = () => useContext(Ctx);

export function SessionProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [session, setSession] = useState<Session | null>();
  const [guestLang, setLang] = useState<Lang>(() => { const l = Intl.DateTimeFormat().resolvedOptions().locale.slice(0, 2); return isLang(l) ? l : 'en'; });
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session)).catch(() => setSession(null));
    let who: string | undefined;
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'SIGNED_OUT' || (who && s && s.user.id !== who)) qc.clear(); // never show one person's things to another
      who = s?.user.id; setSession(s);
    });
    return () => data.subscription.unsubscribe();
  }, [qc]);
  const uid = session?.user.id;
  const profile = useQuery({ queryKey: ['me', uid], enabled: Boolean(uid), queryFn: () => rows<Profile>(supabase.from('users').select('*').eq('id', uid!).single()) });
  const [starting, setStarting] = useState(false), chosen = useRef(guestLang);
  chosen.current = guestLang;
  /** A throwaway account in its own ready-made family. The loading screen stays up until the garden is planted. */
  const startDemo = useCallback(async () => {
    setStarting(true);
    try {
      const id = crypto.randomUUID();
      const { data, error } = await supabase.auth.signUp({ email: `demo-${id}@example.com`, password: crypto.randomUUID() });
      if (error || !data.session) throw new AppError('generic');
      try {
        const { family } = await api.startDemo(chosen.current);
        // Home needs all of this next, so it is asked for together.
        if (family) (Object.keys(LISTS) as (keyof typeof LISTS)[]).forEach((k) => qc.prefetchQuery({ queryKey: [k, family], queryFn: (): Promise<unknown> => LISTS[k](family) }));
      } catch (e) { await supabase.auth.signOut(); throw e; }
      await qc.invalidateQueries({ queryKey: ['me'] });
    } finally { setStarting(false); }
  }, [qc]);
  /** Signs in as the other character of this demo, for real: their quests, their language, their screens. */
  const enterDemo = useCallback(async (key: string) => {
    setStarting(true);
    try {
      const { error } = await supabase.auth.verifyOtp({ token_hash: key, type: 'magiclink' });
      if (error) throw new AppError('generic');
    } finally { setStarting(false); }
  }, []);
  const swapDemo = useCallback(async () => {
    setStarting(true);
    try { await enterDemo((await api.swapDemo()).key); } finally { setStarting(false); }
  }, [enterDemo]);
  // Who Home is about right now. Remembered on this phone, for each account.
  const [near, showNear] = useState<{ me: string; id: string }>();
  useEffect(() => { if (uid) AsyncStorage.getItem(`kinfolk.near.${uid}`).then((x) => { if (x) showNear({ me: uid, id: x }); }).catch(() => {}); }, [uid]);
  const setNear = useCallback((id: string) => { if (!uid) return; showNear({ me: uid, id }); AsyncStorage.setItem(`kinfolk.near.${uid}`, id).catch(() => {}); }, [uid]);
  const value = useMemo<Me>(() => ({
    near: near && near.me === uid ? near.id : undefined, setNear,
    startDemo, swapDemo, enterDemo, planting: starting, ready: !starting && session !== undefined && (!uid || !profile.isPending), session: session ?? null, profile: uid ? profile.data ?? null : null,
    lang: (profile.data?.onboarded ? profile.data.preferred_language : undefined) ?? guestLang, setLang, error: Boolean(uid) && profile.isError, reload: () => profile.refetch(),
  }), [session, uid, profile, guestLang, starting, startDemo, swapDemo, enterDemo, near, setNear]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

const tidied = new Map<string, number>();
async function readFamily(id: string) {
  const [family, members, relationships, progress] = await Promise.all([
    rows<Family>(supabase.from('families').select('*').eq('id', id).single()),
    rows<{ role: string; users: Profile }[]>(supabase.from('family_members').select('role, users(*)').eq('family_id', id).order('joined_at')),
    rows<Relationship[]>(supabase.from('relationships').select('*').eq('family_id', id)),
    rows<Progress[]>(supabase.from('user_progress').select('*')),
  ]);
  return { family, members: members.map((m) => m.users), owner: members.find((m) => m.role === 'owner')?.users.id, relationships, progress };
}

/** Everything about the current family that most screens need. */
export function useFamily() {
  const { profile, lang, near, setNear } = useMe(), qc = useQueryClient(), t = (k: string) => translate(lang, k);
  const id = profile?.active_family_id ?? null;
  const q = useQuery({
    queryKey: ['family', id], enabled: Boolean(id),
    queryFn: () => {
      // Housekeeping runs beside the reading, not before it. If it changed something, the family is read again.
      if (Date.now() - (tidied.get(id!) ?? 0) > 60_000) { tidied.set(id!, Date.now()); api.refresh(id!).then(() => qc.invalidateQueries({ queryKey: ['family', id] })).catch(() => {}); }
      return LISTS.family(id!);
    },
  });
  const me = profile!, d = q.data;
  const others = d?.members.filter((m) => m.id !== me?.id) ?? [];
  const mine = d?.relationships.filter((r) => r.user_a === me?.id || r.user_b === me?.id) ?? [];
  // The person this phone last chose. Until then, the one with the most warmth.
  const withMe = (id: string) => mine.find((r) => r.user_a === id || r.user_b === id);
  const closest = others.slice().sort((a, b) => (withMe(b.id)?.warmth_score ?? 0) - (withMe(a.id)?.warmth_score ?? 0))[0], partner = others.find((o) => o.id === near) ?? closest, rel = partner && withMe(partner.id);
  // One garden, the same for everyone: how warm things are between each person and whoever they are closest to.
  const best = d?.members.map((m) => Math.max(0, ...d.relationships.filter((r) => r.user_a === m.id || r.user_b === m.id).map((r) => r.warmth_score))) ?? [];
  const garden = others.length ? Math.round(best.reduce((a, b) => a + b, 0) / best.length) : 30, peak = Math.max(0, ...(d?.relationships.map((r) => r.peak_warmth) ?? []));
  // In the demo only the first two people can be played.
  const sample = (id?: string) => Boolean(d?.family.is_demo && d.members.findIndex((m) => m.id === id) > 1);
  return {
    ...q, id, me, family: d?.family, members: d?.members ?? [], others, partner, closest, rel, withMe, garden, peak, sample, choose: setNear, relationships: mine, isOwner: d?.owner === me?.id,
    progress: d?.progress.find((p) => p.user_id === me?.id), nameOf: (u: string) => d?.members.find((m) => m.id === u)?.display_name ?? t('Someone'),
  };
}

/** Open quests are read apart from finished ones, so a long history never pushes out an old request nobody has answered. */
async function readQuests(f: string) {
  const some = (open: boolean, most: number) => {
    const q = supabase.from('quests').select('*, quest_objectives(*), quest_completions(completion_note, proof_url)').eq('family_id', f), done = ['completed', 'verified', 'cancelled'];
    return rows<Quest[]>((open ? q.not('status', 'in', `(${done})`) : q.in('status', done)).order('created_at', { ascending: false }).limit(most));
  };
  return (await Promise.all([some(true, 150), some(false, 80)])).flat().sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
}

/** What Home shows. Listed here so a new demo can ask for all of it at once. */
const LISTS = {
  family: readFamily,
  quests: readQuests,
  notices: (f: string) => rows<Notice[]>(supabase.from('notifications').select('*').eq('family_id', f).order('created_at', { ascending: false }).limit(60)),
  activity: (f: string) => rows<Activity[]>(supabase.from('activity_events').select('*').eq('family_id', f).order('created_at', { ascending: false }).limit(100)),
  voices: (f: string) => rows<VoiceMessage[]>(supabase.from('voice_messages').select('*').eq('family_id', f).order('created_at', { ascending: false }).limit(200)),
  items: async (f: string) => (await rows<{ item_key: string }[]>(supabase.from('family_world_items').select('item_key').eq('family_id', f))).map((x) => x.item_key),
};
function useFamilyQuery<T>(key: string, run: (family: string) => Promise<T>, on = true) {
  const { profile } = useMe();
  const id = profile?.active_family_id;
  return useQuery({ queryKey: [key, id], enabled: on && Boolean(id), queryFn: () => run(id!) });
}
export const useQuests = () => useFamilyQuery('quests', LISTS.quests);
export const useNotices = () => useFamilyQuery('notices', LISTS.notices);
export const useActivity = () => useFamilyQuery('activity', LISTS.activity);
/** Is this text in that language? The letters give it away. */
export const reads = (lang: Lang) => (s: string) => speechLocale(s, 'en-IN').slice(0, 2) === lang;
/** Only the talks themselves, so a busy week of errands never hides a call. */
const useTalks = () => useFamilyQuery('talks', (f) => rows<Activity[]>(supabase.from('activity_events').select('*').eq('family_id', f).in('type', ['call', 'voice_message']).order('created_at', { ascending: false }).limit(200)));
/** `whole`: with the lines kept from calls, for the page about them. The garden only needs the flowers. */
export function useFlowers(whole = false) {
  const talks = useTalks(), voices = useVoices(), memories = useMemories(whole), { me, nameOf, members } = useFamily(), kept = whole ? memories.data : undefined;
  const data = useMemo(() => (talks.data && voices.data && me && (!whole || kept || memories.isError) ? flowersOf(talks.data, voices.data, me.id, nameOf, kept, reads(me.preferred_language)) : undefined), [talks.data, voices.data, kept, whole, me?.id, members, memories.isError]); // eslint-disable-line react-hooks/exhaustive-deps
  return { data, isPending: !data, isError: talks.isError || voices.isError, refetch: () => Promise.all([talks.refetch(), voices.refetch(), whole ? memories.refetch() : null]) };
}
export const useVoices = () => useFamilyQuery('voices', LISTS.voices);
export const useMemories = (on = true) => useFamilyQuery('memories', (f) => rows<Memory[]>(supabase.from('memories').select('*, memory_reactions(user_id, emoji)').eq('family_id', f).order('created_at', { ascending: false }).limit(80)), on);
export const useItems = () => useFamilyQuery('items', LISTS.items);
export const useRituals = () => useFamilyQuery('rituals', async (f) => {
  const rituals = await rows<Ritual[]>(supabase.rpc('current_rituals', { p_family: f }));
  const since = new Date(Date.now() - 9 * 864e5).toISOString().slice(0, 10);
  const answers = rituals.length ? await rows<RitualAnswer[]>(supabase.from('ritual_completions').select('*').in('ritual_id', rituals.map((r) => r.id)).gte('period_start', since)) : [];
  // Prompts rotate, so only each one's newest period can belong to the current turn.
  const dayAgo = Date.now() - 36 * 3600e3;
  return rituals.map((r) => ({ ...r, answers: answers.filter((a) => a.ritual_id === r.id && (r.frequency === 'weekly' ? a.period_start >= monday() : Date.parse(a.completed_at) > dayAgo)) }));
});
const monday = () => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7) - 1); return d.toISOString().slice(0, 10); };
export const useWarmthEvents = (rel?: string) => useQuery({ queryKey: ['warmth', rel], enabled: Boolean(rel), queryFn: () => rows<WarmthEvent[]>(supabase.from('warmth_events').select('*').eq('relationship_id', rel!).order('created_at', { ascending: false }).limit(30)) });
export const useCatalog = () => useQuery({ queryKey: ['catalog'], staleTime: Infinity, queryFn: () => rows<Unlockable[]>(supabase.from('unlockables').select('*').order('threshold')) });
export const useRules = () => useQuery({ queryKey: ['rules'], staleTime: Infinity, queryFn: async () => Object.fromEntries((await rows<RewardRule[]>(supabase.from('reward_rules').select('*'))).map((r) => [r.key, r])) });

const TOUCHES: Record<string, string[]> = {
  quests: ['quests'], quest_objectives: ['quests'], relationships: ['family', 'warmth'], activity_events: ['activity', 'talks', 'family'], voice_messages: ['voices'],
  memories: ['memories'], memory_reactions: ['memories'], ritual_completions: ['rituals'], family_world_items: ['items'], family_members: ['family'], notifications: ['notices'], live_calls: ['ringing', 'live-call'],
};
/** Live updates: any change in the family refreshes just the affected lists. */
export function useLive() {
  const { profile, session } = useMe();
  const qc = useQueryClient(), id = profile?.active_family_id;
  useEffect(() => {
    if (!id || !session) return;
    let ch = supabase.channel(`family-${id}`);
    for (const [table, keys] of Object.entries(TOUCHES)) {
      ch = ch.on('postgres_changes', { event: '*', schema: 'public', table }, () => keys.forEach((k) => qc.invalidateQueries({ queryKey: [k] })));
    }
    ch.subscribe();
    const app = AppState.addEventListener('change', (s) => { if (s === 'active') qc.invalidateQueries(); });
    return () => { supabase.removeChannel(ch); app.remove(); };
  }, [id, session?.user.id, qc]); // eslint-disable-line react-hooks/exhaustive-deps
}
export const levelOf = (xp: number) => {
  let level = 1, need = 30, floor = 0;
  while (xp >= floor + need) { floor += need; level++; need = 30 + (level - 1) * 20; }
  return { level, into: xp - floor, need };
};
