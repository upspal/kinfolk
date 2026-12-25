import { router } from 'expo-router';
import { useState } from 'react';
import { useT } from '@/lib/i18n';
import { useFamily, useQuests } from '@/lib/session';
import { Btn, Choice, Empty, Load, Screen } from '@/ui';
import { isOpen, QuestCard } from '@/ui/bits';

export default function Quests() {
  const { t } = useT(), { me, partner } = useFamily(), q = useQuests(), [tab, setTab] = useState<'mine' | 'asked' | 'done'>('mine');
  const ask = partner ? <Btn kind="warm" icon="plus" label={t('New quest')} onPress={() => router.push('/quest/new')} /> : null;
  return (
    <Screen title={t('Quest journal')} back={false} refresh={q.refetch}>
      {ask}
      <Choice value={tab} onChange={setTab} options={[{ value: 'mine', label: t('For me') }, { value: 'asked', label: t('I asked') }, { value: 'done', label: t('Done') }]} />
      <Load q={q}>{(all) => {
        const list = all.filter((x) => tab === 'done' ? !isOpen(x) && x.status !== 'cancelled' : isOpen(x) && (tab === 'mine' ? x.assigned_to : x.created_by) === me.id);
        return list.length ? <>{list.map((x) => <QuestCard key={x.id} q={x} />)}</> : <Empty icon="scroll" text={t(tab === 'mine' ? 'No quests for you right now.' : tab === 'asked' ? 'You have not asked for anything yet.' : 'Finished quests will collect here.')} />;
      }}</Load>
    </Screen>
  );
}
