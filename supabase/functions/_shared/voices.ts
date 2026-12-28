/** Bulbul voices a person can choose from for things read aloud to them. The first is what they hear until they choose. */
export const READERS: Record<string, string[]> = {
  en: ['sanchita_enhi_companion', 'simran_enhi_companion', 'ishita_enhi_companion', 'shubh_enhi_companion', 'amit_hi_conversational', 'tarun_hi_conversational'],
  hi: ['sanchita_enhi_companion', 'simran_enhi_companion', 'ishita_enhi_companion', 'shubh_enhi_companion', 'amit_hi_conversational', 'tarun_hi_conversational'],
  bn: ['roopa_bn_conversational', 'arnab_bn_conversation'], mr: ['ishita_mr_conversational', 'nilesh_mr_conversation'],
  te: ['sravani_te_companion', 'pooja_te_conversation', 'charan_te_companion'], ta: ['nila_ta_customer', 'thenmozhi_ta_customer', 'arun_ta_customer'],
  gu: ['pooja_gu_conversational', 'bhavik_gu_conversation'], kn: ['chaitra_kn_conversation', 'chetan_kn_conversation'],
  ml: ['anagha_ml_companion', 'nimisha_ml_companion', 'midhun_ml_companion'], // Bulbul lists only men for Punjabi, but Simran speaks it well: Saaras hears every word of hers back.
  pa: ['simran_enhi_companion', 'anand_pa_conversation', 'jaspal_pa_banking', 'harpreet_pa_narration'],
};
/** The garden cat, in her tutorial and when she answers. She has a voice of her own in English and Hindi, a little quick; elsewhere she has that language's first voice. */
export const catVoice = (lang: string): [voice: string, pace?: number] => (lang === 'en' || lang === 'hi' ? ['ritu_hi_kids', 1.08] : [readerFor(lang)]);
/** The chosen voice if it speaks this language, else that language's first. A choice made in one language never garbles another. */
export const readerFor = (lang: string, chosen?: string | null): string => {
  const list = READERS[lang] ?? READERS.en;
  return chosen && list.includes(chosen) ? chosen : list[0];
};
/** "simran_enhi_companion" is Simran. */
export const voiceName = (id: string) => id[0].toUpperCase() + id.slice(1, id.indexOf('_'));
