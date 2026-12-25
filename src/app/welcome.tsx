import { useQueryClient } from '@tanstack/react-query';
import { ProfileForm, saveProfile, useProfileDraft } from '@/ui/ProfileForm';
import { useT } from '@/lib/i18n';
import { useMe } from '@/lib/session';
import { ThemeProvider } from '@/theme';
import { Btn, Screen, useAction } from '@/ui';

export default function Welcome() {
  const { profile, setLang } = useMe(), qc = useQueryClient(), { t } = useT(), { busy, run } = useAction();
  const [draft, set] = useProfileDraft(profile!);
  return (
    <ThemeProvider lang={draft.lang} mode={draft.mode}>
      <Screen title={t('Who is moving in?')} back={false} footer={<Btn big label={t('Continue')} disabled={!draft.name.trim()} busy={busy === 'save'} onPress={() => run('save', async () => {
        await saveProfile(profile!, draft);
        await qc.invalidateQueries({ queryKey: ['me'] });
      })} />}>
        <ProfileForm draft={draft} set={(d) => { if (d.lang !== draft.lang) setLang(d.lang); set(d); }} />
      </Screen>
    </ThemeProvider>
  );
}
