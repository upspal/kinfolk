import { useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { api, rows, upload } from '@/lib/api';
import { ago, useT } from '@/lib/i18n';
import { useFamily, useMemories, reads } from '@/lib/session';
import { keptLine } from '@/lib/flowers';
import { supabase } from '@/lib/supabase';
import type { Memory } from '@/lib/types';
import { useTheme } from '@/theme';
import { Btn, Empty, Field, IconBtn, Load, Panel, Screen, Sheet, Txt, useAction } from '@/ui';
import { KeptLine, Photo, pickPhoto } from '@/ui/bits';
import { Recorder } from '@/ui/Recorder';
import { Avatar, Icon } from '@/world/Pixel';

const REACTIONS = [['heart', '#F0507F', 'Love'], ['laugh', '#FFC93C', 'Laugh'], ['hug', '#FFB08A', 'Hug'], ['wow', '#8FD3E8', 'Wow']] as const;
export default function Memories() {
  const { add, find } = useLocalSearchParams<{ add?: string; find?: string }>(), { t } = useT(), { family, me, partner } = useFamily(), q = useMemories(), qc = useQueryClient(), { busy, run } = useAction();
  const [open, setOpen] = useState(false), [photo, setPhoto] = useState<string | null>(null), [caption, setCaption] = useState(''), [saying, setSaying] = useState(false);
  const [query, setQuery] = useState(''), [found, setFound] = useState<Memory[] | null>(null);
  useEffect(() => { if (add) { setOpen(true); router.setParams({ add: undefined }); } }, [add]);
  const pick = (from: 'library' | 'camera') => run('pick', async () => { const p = await pickPhoto(from); if (p) setPhoto(p); });
  const share = () => run('share', async () => {
    const r = await api.shareMemory(family!.id, photo ? await upload(photo, family!.id, me.id, 'jpg') : null, caption);
    setOpen(false); setPhoto(null); setCaption(''); qc.invalidateQueries();
    router.push({ pathname: '/celebrate', params: { r: JSON.stringify(r), title: t('Share a memory'), who: partner?.display_name ?? '' } });
  });
  const say = (uri: string) => run('say', async () => {
    setSaying(false);
    const words = await api.dictate(family!.id, await upload(uri, family!.id, me.id, 'm4a'));
    setCaption((c) => `${c} ${words}`.trim().slice(0, 500));
  });
  useEffect(() => { if (find && family) { setQuery(String(find)); search(String(find)); } }, [find, family?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const search = (words = query) => run('search', async () => {
    if (query.trim().length < 2) return setFound(null);
    const ids = await api.searchMemories(family!.id, words);
    const got = ids.length ? await rows<Memory[]>(supabase.from('memories').select('*, memory_reactions(user_id, emoji)').in('id', ids)) : [];
    setFound(got.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)));
  });
  const clear = () => { setFound(null); setQuery(''); };
  // Reactions and deletions reach the list, so results show the list's copy when it has one.
  const shown = (all: Memory[]) => found ? found.map((m) => all.find((x) => x.id === m.id) ?? m) : all;
  return (
    <Screen title={t('Memory wall')} back={false} refresh={q.refetch}>
      <Btn kind="warm" icon="plus" label={t('Share a memory')} onPress={() => setOpen(true)} />
      {(q.data?.length ?? 0) > 1 ? <>
        <Field label={t('Find a memory')} value={query} onChangeText={(v) => { setQuery(v); if (!v) setFound(null); }} placeholder={t('Flowers, food, Diwali... in any language')} maxLength={200} returnKeyType="search" onSubmitEditing={() => search()} />
        {query.trim().length > 1 ? <Btn kind="plain" label={t('Search')} busy={busy === 'search'} onPress={() => search()} /> : null}
        {found ? <View style={{ flexDirection: 'row', alignItems: 'center' }}><Txt bold style={{ flex: 1 }}>{t('Closest first')}</Txt><Btn kind="quiet" label={t('Show all')} onPress={clear} /></View> : null}
      </> : null}
      <Load q={q}>{(all) => all.length ? <>{shown(all).map((m) => <Card key={m.id} m={m} onGone={() => setFound((f) => f && f.filter((x) => x.id !== m.id))} />)}</> : <Empty icon="book" text={t('No memories yet. Start with whatever is in front of you.')} />}</Load>
      <Sheet open={open} onClose={() => { setSaying(false); setOpen(false); }} title={t('Share a memory')}>
        {photo ? <Panel pad={false}><Image source={{ uri: photo }} style={{ height: 200 }} contentFit="cover" accessibilityLabel={t('Photo added')} /></Panel> : null}
        <View style={{ flexDirection: 'row', gap: 8 }}><Btn style={{ flex: 1 }} kind="plain" icon="book" label={t('Choose a photo')} onPress={() => pick('library')} /><Btn style={{ flex: 1 }} kind="plain" icon="camera" label={t('Take a photo')} onPress={() => pick('camera')} /></View>
        <Field label={t(photo ? 'Say something about it' : 'Write a memory')} value={caption} onChangeText={setCaption} multiline maxLength={500} />
        {saying ? <Recorder auto idleText={t('Say it the way you would tell them.')} onDone={say} /> : <Btn kind="quiet" icon="mic" label={t('Say it instead')} busy={busy === 'say'} onPress={() => setSaying(true)} />}
        <Btn big label={t('Add to the wall')} disabled={!photo && !caption.trim()} busy={busy === 'share'} onPress={share} />
      </Sheet>
    </Screen>
  );
}
function Card({ m, onGone }: { m: Memory; onGone: () => void }) {
  const t = useTheme(), { t: tr, locale } = useT(), { me, members } = useFamily(), line = m.media_type === 'note' ? keptLine(m.caption, reads(me.preferred_language)) : null, qc = useQueryClient(), { run } = useAction(), [asking, setAsking] = useState(false);
  const by = members.find((x) => x.id === m.uploaded_by), mine = m.memory_reactions.find((r) => r.user_id === me.id)?.emoji;
  const react = (emoji: string) => run('react', async () => {
    if (mine === emoji) await rows(supabase.from('memory_reactions').delete().eq('memory_id', m.id).eq('user_id', me.id));
    else await rows(supabase.from('memory_reactions').upsert({ memory_id: m.id, user_id: me.id, emoji }));
    await qc.invalidateQueries({ queryKey: ['memories'] });
  });
  const remove = () => run('del', async () => {
    await rows(supabase.from('memories').delete().eq('id', m.id));
    if (m.media_url) await supabase.storage.from('family-media').remove([m.media_url]);
    setAsking(false); onGone(); await qc.invalidateQueries({ queryKey: ['memories'] });
  });
  return (
    <Panel pad={false}>
      {m.media_url ? <Photo path={m.media_url} label={m.caption ?? undefined} /> : null}
      <View style={{ padding: t.pad, gap: 10 }}>
        {line ? <KeptLine l={line} /> : m.caption ? <Txt size={m.media_url ? 'md' : 'lg'}>{m.caption}</Txt> : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Avatar avatar={by?.avatar_key ?? 'leaf'} accessory={by?.accessory_key} scale={2} />
          <View style={{ flex: 1 }}><Txt size="sm" bold>{by?.display_name ?? ''}</Txt><Txt size="xs" color={t.c.muted}>{ago(m.created_at, tr, locale)}</Txt></View>
          {by?.id === me.id ? <IconBtn icon="close" label={tr('Delete')} onPress={() => setAsking(true)} /> : null}
        </View>
        <View style={{ flexDirection: 'row', gap: 6 }}>{REACTIONS.map(([k, col, label]) => { const n = m.memory_reactions.filter((r) => r.emoji === k).length; return (
          <Pressable key={k} accessibilityRole="button" accessibilityLabel={`${label}${n ? `, ${n}` : ''}`} aria-selected={mine === k} onPress={() => react(k)} style={{ flexDirection: 'row', gap: 4, alignItems: 'center', justifyContent: 'center', minWidth: t.touch, minHeight: t.touch - 4, backgroundColor: mine === k ? t.c.soft : t.c.sunk, paddingHorizontal: 8 }}><Icon name={k} accent={n ? col : t.c.card} />{n ? <Txt size="xs" bold>{n}</Txt> : null}</Pressable>); })}</View>
      </View>
      <Sheet open={asking} onClose={() => setAsking(false)} title={tr('Delete this memory?')}><Btn kind="danger" label={tr('Delete')} onPress={remove} /><Btn kind="plain" label={tr('Keep it')} onPress={() => setAsking(false)} /></Sheet>
    </Panel>
  );
}
