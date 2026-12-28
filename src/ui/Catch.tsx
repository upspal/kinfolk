import { Component, type ReactNode } from 'react';
import { Platform } from 'react-native';
import { useT } from '@/lib/i18n';
import { Btn, Empty, Screen } from '.';

/** The screens load when they are first opened. After an update the old files are gone, so a page left open has to start again. */
const missingFile = (e: unknown) => /loading (module|chunk|script)|dynamically imported|failed to fetch/i.test(String((e as Error)?.message));
const KEY = 'kinfolk.restarted';
function restartedLately() {
  try { const last = Number(sessionStorage.getItem(KEY)); sessionStorage.setItem(KEY, String(Date.now())); return Date.now() - last < 30_000; } catch { return true; }
}
function Sorry({ offline, again }: { offline: boolean; again: () => void }) {
  const { t } = useT();
  return <Screen><Empty icon="leaf" text={t(offline ? 'err.offline' : 'err.generic')} action={<>
    <Btn kind="warm" label={t('Try again')} onPress={() => (Platform.OS === 'web' ? window.location.reload() : again())} />
    {Platform.OS === 'web' ? <Btn kind="plain" icon="home" label={t('Back to the garden')} onPress={() => window.location.assign('/')} /> : null}
  </>} /></Screen>;
}
/** If a screen breaks, people see a sentence and a way on, never an empty page. */
export class Catch extends Component<{ children: ReactNode }, { error: unknown }> {
  state = { error: null as unknown };
  static getDerivedStateFromError(error: unknown) { return { error: error ?? new Error('unknown') }; }
  componentDidCatch(error: unknown) {
    console.error(error);
    if (Platform.OS === 'web' && missingFile(error) && navigator.onLine && !restartedLately()) window.location.reload();
  }
  render() { return this.state.error ? <Sorry offline={missingFile(this.state.error)} again={() => this.setState({ error: null })} /> : this.props.children; }
}
