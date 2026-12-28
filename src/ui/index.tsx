import { router } from 'expo-router';
import { Children, createContext, useCallback, useContext, useRef, useState, type ReactNode, type RefObject } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl, ScrollView, Text, TextInput, useWindowDimensions, View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle, type ScrollViewInstance } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppError } from '@/lib/api';
import { useCallCat } from '@/lib/helper';
import { inLatin, useT } from '@/lib/i18n';
import { LANGUAGES, type Lang } from '@/lib/languages';
import { setEnglishLetters, useEnglishLetters } from '@/lib/letters';
import { hasIndic } from '@/lib/roman';
import { useLook, useTheme, type Theme } from '@/theme';
import { Icon, Thing } from '@/world/Pixel';

type Size = keyof Theme['size'];
const OWN = new Set<string>(LANGUAGES.flatMap((l) => [l.label, l.hello])); // people look for these in their own script
export function Txt({ children, size = 'md', bold, display, color, center, style, lines, role }: {
  children: ReactNode; size?: Size; bold?: boolean; display?: boolean; color?: string; center?: boolean; style?: StyleProp<TextStyle>; lines?: number; role?: 'header';
}) {
  const t = useTheme(), { lang, latin } = useT();
  const family = display ? (!latin ? t.font.displayHi : t.font.display) : bold ? t.font.bold : t.font.body;
  const pixel = Boolean(display) && latin && t.mode === 'playful', px = Math.round(t.size[size] * (pixel ? 1.25 : 1)); // the pixel face runs small
  const write = (x: ReactNode) => (latin && lang !== 'en' && typeof x === 'string' && !OWN.has(x) ? inLatin(lang, x) : x);
  // A word longer than any line, such as a pasted link, may break anywhere, so it cannot push its neighbours off the screen.
  const endless = Platform.OS === 'web' && [children].flat().some((x) => typeof x === 'string' && /\S{17,}/.test(x)) ? ({ overflowWrap: 'anywhere' } as object) : null;
  // The pixel face has no Devanagari; it is only used for English letters.
  return <Text accessibilityRole={role} numberOfLines={lines} style={[{ fontFamily: family, fontSize: px, lineHeight: Math.round(px * (pixel ? 1.05 : 1.45)), color: color ?? t.c.ink, textAlign: center ? 'center' : 'auto' }, endless, style]}>{Array.isArray(children) ? Children.map(children, write) : write(children)}</Text>;
}

/** Playful: stepped pixel corners. Comfort: a soft rounded panel. */
export function Panel({ children, style, fill, edge, pad = true }: { children: ReactNode; style?: StyleProp<ViewStyle>; fill?: string; edge?: string; pad?: boolean }) {
  const t = useTheme(), bg = fill ?? t.c.card, line = edge ?? t.c.line, b = t.border;
  if (t.mode === 'comfort') return <View style={[{ backgroundColor: bg, borderRadius: t.radius, borderWidth: b, borderColor: line, padding: pad ? t.pad : 0, overflow: 'hidden' }, style]}>{children}</View>;
  const abs = { position: 'absolute' as const };
  return (
    <View style={[{ padding: b + (pad ? t.pad - 2 : 0) }, style]}>
      <View style={[abs, { left: b, right: b, top: 0, bottom: 0, backgroundColor: line }]} />
      <View style={[abs, { left: 0, right: 0, top: b, bottom: b, backgroundColor: line }]} />
      <View style={[abs, { left: b, right: b, top: b, bottom: b, backgroundColor: bg }]} />
      {children}
    </View>
  );
}

export function Btn({ label, icon, onPress, kind = 'primary', busy, disabled, big, style, hint }: {
  label: string; icon?: string; onPress: () => unknown; kind?: 'primary' | 'plain' | 'warm' | 'quiet' | 'danger'; busy?: boolean; disabled?: boolean; big?: boolean; style?: StyleProp<ViewStyle>; hint?: string;
}) {
  const t = useTheme();
  const [bg, fg, accent] = { primary: [t.c.primary, t.c.onPrimary, t.c.marigold], plain: [t.c.card, t.c.ink, t.c.marigold], warm: [t.c.marigold, t.c.onWarm, '#FFF6D8'], quiet: ['transparent', t.c.ink, t.c.marigold], danger: [t.c.card, t.c.danger, '#F3C4BF'] }[kind];
  const off = disabled || busy;
  const inner = (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, minHeight: (big ? t.touch * 1.25 : t.touch) - t.border * 2, paddingHorizontal: 14 }}>
      {busy ? <ActivityIndicator color={fg} /> : icon ? <View style={{ flexShrink: 0 }}><Icon name={icon} color={fg} accent={accent} size={big ? t.icon * 1.4 : t.icon} /></View> : null}
      <Txt bold size={big ? 'lg' : 'md'} color={fg} center style={{ flexShrink: 1 }}>{label}</Txt>
    </View>
  );
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint} aria-disabled={off} aria-busy={busy} disabled={off} onPress={onPress}
      style={({ pressed }) => [{ opacity: off && !busy ? 0.5 : 1, transform: [{ translateY: pressed ? 2 : 0 }] }, style]}>
      {kind === 'quiet' ? inner : <Panel pad={false} fill={bg} edge={kind === 'danger' ? t.c.danger : t.mode === 'playful' ? t.c.edge : kind === 'plain' ? t.c.line : bg}>{inner}</Panel>}
    </Pressable>
  );
}

/** `big`: drawn with the same size of pixel as the cat it stands beside. */
export function IconBtn({ icon, label, onPress, badge, big }: { icon: string; label: string; onPress: () => void; badge?: number; big?: boolean | number }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={badge ? `${label}, ${badge}` : label} onPress={onPress} hitSlop={6} style={{ minWidth: t.touch, minHeight: t.touch, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={icon} size={typeof big === 'number' ? big : big ? 11 * catScale(t) : undefined} />
      {badge ? <View style={{ position: 'absolute', top: big ? -3 : 3, right: big ? -3 : 1, backgroundColor: t.c.hibiscus, minWidth: 20, paddingHorizontal: 4, borderRadius: t.radius ? 12 : 0 }}><Txt size="xs" bold center color="#FFF" style={{ lineHeight: 20 }}>{badge > 9 ? '9+' : badge}</Txt></View> : null}
    </Pressable>
  );
}

export function Field({ label, error, style, ...p }: TextInputProps & { label: string; error?: string }) {
  const t = useTheme(), { lang, latin } = useT(), [focus, setFocus] = useState(false);
  return (
    <View style={{ gap: 4 }}>
      <Txt bold size="sm">{label}</Txt>
      <Panel pad={false} edge={error ? t.c.danger : focus ? t.c.primary : t.c.line}>
        <TextInput accessibilityLabel={label} placeholderTextColor={t.c.muted} {...p} onFocus={(e) => { setFocus(true); p.onFocus?.(e); }} onBlur={(e) => { setFocus(false); p.onBlur?.(e); }}
          // position: on the web an input is painted under the panel's pixel layers without it, hiding what people type
          style={[{ position: 'relative', zIndex: 1, minHeight: p.multiline ? t.touch * 1.8 : t.touch - 4, paddingHorizontal: 14, paddingVertical: 8, fontFamily: t.font.body, fontSize: t.size.md, color: t.c.ink, textAlignVertical: p.multiline ? 'top' : 'center' }, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null, style]} />
      </Panel>
      {latin && lang !== 'en' && hasIndic(p.value ?? '') ? <Txt size="sm" color={t.c.muted}>{p.value}</Txt> : null}
      {error ? <Txt size="sm" color={t.c.danger}>{error}</Txt> : null}
    </View>
  );
}

export function Choice<V extends string>({ label, options, value, onChange }: { label?: string; options: { value: V; label: string; icon?: string }[]; value: V; onChange: (v: V) => void }) {
  const t = useTheme();
  return (
    <View style={{ gap: 6 }} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {label ? <Txt bold size="sm">{label}</Txt> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {options.map((o) => {
          const on = o.value === value;
          return (
            <Pressable key={o.value} accessibilityRole="radio" accessibilityLabel={o.label} aria-checked={on} onPress={() => onChange(o.value)}>
              <Panel pad={false} fill={on ? t.c.soft : t.c.card} edge={on ? t.c.ink : t.c.idle}>
                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', minHeight: t.touch - 8, paddingHorizontal: 12 }}>
                  {o.icon ? <Icon name={o.icon} size={t.icon} accent={on ? t.c.hibiscus : t.c.marigold} /> : null}
                  <Txt bold={on} size="sm">{o.label}</Txt>
                </View>
              </Panel>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function Bar({ value, max, color, height }: { value: number; max: number; color?: string; height?: number }) {
  const t = useTheme(), cells = 20, on = Math.round((Math.min(value, max) / max) * cells);
  return (
    <Panel pad={false} fill={t.c.sunk}>
      <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max, now: value }} style={{ flexDirection: 'row', height: height ?? (t.mode === 'comfort' ? 22 : 14), gap: t.mode === 'comfort' ? 0 : 2, padding: 2 }}>
        {Array.from({ length: cells }, (_, i) => <View key={i} style={{ flex: 1, backgroundColor: i < on ? color ?? t.c.marigold : 'transparent' }} />)}
      </View>
    </Panel>
  );
}

export const Chip = ({ icon, text, accent, fill }: { icon?: string; text: string; accent?: string; fill?: string }) => {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, maxWidth: '100%', backgroundColor: fill ?? t.c.sunk, paddingHorizontal: 8, paddingVertical: 2, borderRadius: t.radius / 2 }}>
      {icon ? <Icon name={icon} size={t.mode === 'comfort' ? 22 : 11} accent={accent} /> : null}
      <Txt size="xs" bold style={{ flexShrink: 1 }}>{text}</Txt>
    </View>
  );
};

/** Namaste or नमस्ते: which letters to write an Indian language in. */
export function Letters({ lang }: { lang: Lang }) {
  const { t } = useT(), on = useEnglishLetters(), l = LANGUAGES.find((x) => x.value === lang)!;
  if (lang === 'en') return null;
  return <View style={{ gap: 6 }}>
    <Choice label={t('Which letters?')} value={on ? 'english' : 'own'} onChange={(v) => setEnglishLetters(v === 'english')} options={[{ value: 'own', label: l.hello }, { value: 'english', label: l.latin }]} />
    <Txt size="sm" color={useTheme().c.muted}>{t('Only the writing changes. You still speak and listen in your own language.')}</Txt>
  </View>;
}

/** Screen pixels to one drawn pixel, for the cat and the buttons beside her. */
const catScale = (t: Theme) => (t.mode === 'comfort' ? 4 : 3);
/** Always in the same corner: tap the cat and say what you need. */
export function CatBtn() {
  const t = useTheme(), { t: tr } = useT(), call = useCallCat();
  return call ? <Pressable accessibilityRole="button" accessibilityLabel={tr('Ask the cat for help')} onPress={call} hitSlop={4} style={{ minWidth: t.touch, minHeight: t.touch, alignItems: 'center', justifyContent: 'center' }}><Thing name="cat" scale={catScale(t)} /></Pressable> : null;
}

/** A moon by day and a sun by night: one tap changes the look. */
export function LookBtn({ size = true }: { size?: true | number }) {
  const { dark } = useTheme(), { setLook } = useLook(), { t: tr } = useT();
  return <IconBtn big={size} icon={dark ? 'sun' : 'moon'} label={tr('Light or dark')} onPress={() => setLook(dark ? 'light' : 'dark')} />;
}

/** Back to where they came from, or home when the page was opened directly from a link. */
export const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));
export function Header({ title, back = true, right }: { title: string; back?: boolean; right?: ReactNode }) {
  const t = useTheme(), { t: tr } = useT(), tight = useWindowDimensions().width < 360 && title.split(' ').some((w) => w.length > 11);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: t.touch + 8, gap: 4 }}>
      {back ? <IconBtn icon="back" label={tr('Go back')} onPress={leave} /> : null}
      <Txt role="header" display size={tight ? 'lg' : 'xl'} style={{ flex: 1 }} lines={3}>{title}</Txt>
      {right}
      <CatBtn />
    </View>
  );
}

export function Screen({ children, title, back, right, refresh, footer, scroller, edges = ['top'] }: { children: ReactNode; title?: string; back?: boolean; right?: ReactNode; refresh?: () => Promise<unknown>; footer?: ReactNode; scroller?: RefObject<ScrollViewInstance | null>; edges?: ('top' | 'bottom')[] }) {
  const t = useTheme(), inset = useSafeAreaInsets(), [busy, setBusy] = useState(false);
  return (
    <SafeAreaView edges={edges} style={{ flex: 1, backgroundColor: t.c.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView ref={scroller} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: t.pad, paddingBottom: t.pad * 2 + (footer ? 0 : inset.bottom), gap: t.gap, width: '100%', maxWidth: 560, alignSelf: 'center' }}
          refreshControl={refresh ? <RefreshControl refreshing={busy} onRefresh={async () => { setBusy(true); await refresh().catch(() => {}); setBusy(false); }} tintColor={t.c.primary} /> : undefined}>
          {title ? <Header title={title} back={back} right={right} /> : null}
          {children}
        </ScrollView>
        {footer ? <View style={{ padding: t.pad, paddingBottom: Math.max(inset.bottom, t.pad), gap: 8, borderTopWidth: t.border, borderColor: t.c.line, backgroundColor: t.c.bg, width: '100%', maxWidth: 560, alignSelf: 'center' }}>{footer}</View> : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export const Section = ({ title, right }: { title: string; right?: ReactNode }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 }}><Txt role="header" display size="lg" style={{ flex: 1 }}>{title}</Txt>{right}</View>
);
export function Empty({ icon, text, action }: { icon: string; text: string; action?: ReactNode }) {
  const t = useTheme();
  return <View style={{ alignItems: 'center', gap: 12, paddingVertical: 28, paddingHorizontal: 16 }}><Icon name={icon} size={55} color={t.c.muted} /><Txt center color={t.c.muted}>{text}</Txt>{action}</View>;
}
export function Loading() {
  const t = useTheme(), { t: tr } = useT();
  return <View accessibilityLabel={tr('Loading')} style={{ flex: 1, minHeight: 200, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.bg }}><ActivityIndicator size="large" color={t.c.primary} /></View>;
}
export function Failed({ retry }: { retry: () => void }) {
  const { t } = useT();
  return <Empty icon="leaf" text={t(Platform.OS === 'web' && navigator.onLine ? 'err.generic' : 'err.offline')} action={<Btn kind="plain" label={t('Try again')} onPress={retry} />} />;
}
/** Shows loading, error or content for a query, so no screen forgets a state. */
export function Load<D>({ q, children }: { q: { data?: D; isPending: boolean; isError: boolean; refetch: () => unknown }; children: (d: D) => ReactNode }) {
  if (q.data !== undefined) return <>{children(q.data)}</>;
  return q.isError ? <Failed retry={q.refetch} /> : <Loading />;
}

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const t = useTheme(), inset = useSafeAreaInsets(), { t: tr } = useT();
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable accessibilityLabel={tr('Go back')} onPress={onClose} style={{ flex: 1, backgroundColor: '#22304A99' }} />
      <View style={{ backgroundColor: t.c.bg, borderTopWidth: t.border, borderColor: t.c.line, alignItems: 'center' }}>
        <View style={{ width: '100%', maxWidth: 560, padding: t.pad, paddingBottom: Math.max(inset.bottom, t.pad), gap: t.gap }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}><Txt role="header" display size="lg" style={{ flex: 1 }}>{title}</Txt><IconBtn icon="close" label={tr('Go back')} onPress={onClose} /></View>
          {children}
        </View>
      </View>
    </Modal>
  );
}

const ToastCtx = createContext<(m: string, bad?: boolean) => void>(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }: { children: ReactNode }) {
  const t = useTheme(), inset = useSafeAreaInsets();
  const [msg, setMsg] = useState<{ m: string; bad?: boolean } | null>(null), timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const show = useCallback((m: string, bad?: boolean) => { clearTimeout(timer.current); setMsg({ m, bad }); timer.current = setTimeout(() => setMsg(null), bad ? 6000 : 3200); }, []);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      {msg ? <View pointerEvents="none" accessibilityLiveRegion="assertive" style={{ position: 'absolute', top: inset.top + 12, left: 16, right: 16, alignItems: 'center' }}>
        <Panel fill={msg.bad ? t.c.bad : t.c.soft} edge={t.c.ink} style={{ maxWidth: 520 }}><Txt bold size="sm" center>{msg.m}</Txt></Panel>
      </View> : null}
    </ToastCtx.Provider>
  );
}

/** Runs an action once at a time and turns failures into a sentence. */
export function useAction() {
  const toast = useToast(), { t } = useT(), [busy, setBusy] = useState<string | null>(null), running = useRef(new Set<string>());
  const run = useCallback(async (key: string, task: () => Promise<unknown>) => {
    // Only a repeat of the same action is ignored: a different button must work while the last one is still refreshing.
    if (running.current.has(key)) return;
    running.current.add(key); setBusy(key);
    try { await task(); } catch (e) { if (!(e instanceof AppError)) console.error(e); toast(t(`err.${e instanceof AppError ? e.code : 'generic'}`), true); } finally { running.current.delete(key); setBusy((b) => (b === key ? null : b)); }
  }, [toast, t]);
  return { busy, run };
}
