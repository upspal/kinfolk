import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { api, upload } from '@/lib/api';
import { takeOver } from '@/lib/handoff';
import { useSound } from '@/lib/audio';
import { useT } from '@/lib/i18n';
import { useFamily } from '@/lib/session';
import { Btn, Choice, Empty, Screen, useAction } from '@/ui';
import { celebrate } from '@/ui/bits';
import { Recorder } from '@/ui/Recorder';

export default function Voice() {
  const { auto, ritual, title, to: whom } = useLocalSearchParams<{ auto?: string; ritual?: string; title?: string; to?: string }>();
  const { t } = useT(), { me, family, others, partner } = useFamily(), qc = useQueryClient(), { busy, run } = useAction(), sound = useSound('preview');
  const [clip, setClip] = useState<{ uri: string; seconds: number } | null>(takeOver), [to, setTo] = useState(whom ?? partner?.id ?? ''), [again, setAgain] = useState(false);
  if (!partner) return <Screen title={t('Voice')}><Empty icon="mic" text={t('Share this code. Your garden starts growing when they arrive.')} /></Screen>;
  const target = others.find((o) => o.id === to) ?? partner;
  const send = () => run('send', async () => {
    const path = await upload(clip!.uri, family!.id, me.id, 'm4a');
    const sent = await api.sendVoice(family!.id, target.id, path, clip!.seconds);
    // The message is already delivered; writing down the words happens quietly.
    api.processVoice(sent.id!).then(() => qc.invalidateQueries({ queryKey: ['voices'] })).catch(() => {});
    const r = ritual ? await api.completeRitual(ritual, { voice: sent.id }) : null;
    qc.invalidateQueries();
    celebrate(r ? { ...r, xp: r.xp + sent.xp, warmth: r.warmth + sent.warmth, unlocked: [...(sent.unlocked ?? []), ...(r.unlocked ?? [])] } : sent, title ?? t('Message for {name}', { name: target.display_name }), { icon: 'mic', who: target.display_name });
  });
  return (
    <Screen title={title ?? t('Message for {name}', { name: target.display_name })}>
      {others.length > 1 ? <Choice value={target.id} onChange={setTo} options={others.map((o) => ({ value: o.id, label: o.display_name }))} /> : null}
      {clip ? (
        <View style={{ gap: 12, paddingTop: 24 }}>
          <Btn big icon="letter" label={t('Send')} busy={busy === 'send'} onPress={send} />
          <Btn kind="plain" icon={sound.state === 'playing' ? 'stop' : 'play'} label={`${t(sound.state === 'playing' ? 'Stop' : 'Listen')} (${Math.max(1, Math.round(clip.seconds))}s)`} onPress={() => run('play', () => sound.playFile(clip.uri))} />
          <Btn kind="quiet" label={t('Record again')} onPress={() => { setClip(null); setAgain(true); }} />
        </View>
      ) : <Recorder key={String(again)} auto={auto === '1' && !again} idleText={t('Just talk, like you would on the phone.')} onDone={(uri, seconds) => setClip({ uri, seconds })} />}
    </Screen>
  );
}
