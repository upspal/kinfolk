import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Linking, View } from 'react-native';
import { api } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { useFamily } from '@/lib/session';
import { useTheme } from '@/theme';
import { Btn, Choice, Screen, Txt, useAction, useToast, leave } from '@/ui';
import { celebrate } from '@/ui/bits';
import { Avatar } from '@/world/Pixel';

/** Uses the phone's own dialler, then asks kindly whether the call happened. */
export default function Call() {
  const { t } = useT(), { c } = useTheme(), { me, family, others, partner, sample } = useFamily(), qc = useQueryClient(), toast = useToast(), { busy, run } = useAction();
  const [to, setTo] = useState(partner?.id ?? ''), dialled = useRef(false), them = others.find((o) => o.id === to) ?? partner;
  const dial = () => Linking.openURL(`tel:${them!.phone!.replace(/[^+0-9]/g, '')}`).catch(() => {});
  // Two people who share a language are best on an ordinary call. Otherwise, let them choose.
  const apart = Boolean(them && them.preferred_language !== me.preferred_language);
  useEffect(() => { if (others.length === 1 && !apart && them?.phone && !dialled.current) { dialled.current = true; dial(); } }, [them?.phone]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!them) return null;
  return (
    <Screen title={t('Call {name}', { name: them.display_name })}>
      {others.length > 1 ? <Choice value={them.id} onChange={setTo} options={others.map((o) => ({ value: o.id, label: o.display_name }))} /> : null}
      <View style={{ alignItems: 'center', gap: 8, paddingVertical: 12 }}><Avatar avatar={them.avatar_key} accessory={them.accessory_key} scale={8} />{them.phone ? <Txt display size="lg">{them.phone}</Txt> : null}</View>
      {sample(them.id) ? <Txt center>{t('In this demo only Rohan and Maa can pick up. {name} is here so you can see a bigger family.', { name: them.display_name })}</Txt> : <>
      <Btn big={apart} kind={apart ? 'primary' : 'plain'} icon="heart" label={t('Talk in your own languages')} busy={busy === 'live'} onPress={() => run('live', async () => { router.replace(`/live/${await api.startCall(family!.id, them.id)}`); })} />
      <Txt size="sm" center color={c.muted}>{t('You speak yours, {name} hears theirs. Kinfolk also suggests things to ask.', { name: them.display_name })}</Txt>
      {them.phone ? <Btn big={!apart} kind={apart ? 'plain' : 'primary'} icon="phone" label={t('Use the phone')} onPress={dial} />
        : <><Txt center color={c.muted}>{t('{name} has not added a phone number yet.', { name: them.display_name })} {t('You can send a voice message instead.')}</Txt><Btn icon="mic" kind="warm" label={t('Record a message')} onPress={() => router.replace(`/voice?to=${them.id}`)} /></>}
      </>}
      <Txt role="header" display size="lg" center style={{ marginTop: 18 }}>{t('Did you get to talk?')}</Txt>
      <Btn kind="plain" icon="check" label={t('Yes, we talked')} busy={busy === 'yes'} onPress={() => run('yes', async () => {
        const r = await api.logCall(family!.id, them.id);
        if (r.duplicate) { toast(t('Already counted. Hope it was a good one.')); leave(); return; }
        qc.invalidateQueries(); celebrate(r, t('A phone call'), { icon: 'phone', who: them.display_name });
      })} />
      <Btn kind="quiet" label={t('Not this time')} onPress={() => leave()} />
    </Screen>
  );
}
