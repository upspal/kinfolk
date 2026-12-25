import { useMe } from './session';

/** English is the key; Hindi lives here. A missing entry falls back to English. */
const hi: Record<string, string> = {
  'A little world that grows with your family.': 'एक छोटी सी दुनिया, जो आपके परिवार के साथ बढ़ती है।',
  'Email': 'ईमेल', 'Password': 'पासवर्ड', 'Create account': 'खाता बनाएँ', 'Sign in': 'साइन इन करें', 'I already have an account': 'मेरा खाता पहले से है', 'I am new here': 'मैं यहाँ नया हूँ',
  'At least 8 characters': 'कम से कम 8 अक्षर', 'Who is moving in?': 'कौन रहने आ रहा है?', 'Your name at home': 'घर में आपका नाम', 'Amma, Kabir, Dadi...': 'अम्मा, कबीर, दादी...',
  'Pick your character': 'अपना किरदार चुनें', 'Language': 'भाषा', 'How should Kinfolk look?': 'किनफ़ोक कैसा दिखे?', 'Playful Mode': 'खेल वाला रूप', 'Comfort Mode': 'आसान रूप',
  'A pixel garden, characters and quest cards': 'पिक्सेल बगीचा, किरदार और काम के कार्ड', 'Large text, big buttons, voice first': 'बड़े अक्षर, बड़े बटन, आवाज़ पहले',
  'Phone number (so family can call you)': 'फ़ोन नंबर (ताकि परिवार आपको कॉल कर सके)', 'Continue': 'आगे बढ़ें', 'Save': 'सेव करें',
  'Find your family': 'अपना परिवार ढूँढें', 'Start a new home': 'नया घर बसाएँ', 'You get a code to share with one family member.': 'आपको एक कोड मिलेगा, जो आप परिवार के एक सदस्य को दे सकते हैं।',
  'Family name': 'परिवार का नाम', 'The Sharma nest': 'शर्मा परिवार', 'I have a code': 'मेरे पास कोड है', 'Invitation code': 'निमंत्रण कोड', 'Join family': 'परिवार से जुड़ें',
  'One more pair of footprints': 'बस एक और साथी', 'Share this code. Your garden starts growing when they arrive.': 'यह कोड भेजें। उनके आते ही बगीचा बढ़ने लगेगा।', 'Share invitation': 'निमंत्रण भेजें', 'Copy code': 'कोड कॉपी करें', 'Copied': 'कॉपी हो गया',
  'Home': 'घर', 'Quests': 'काम', 'Together': 'साथ-साथ', 'Memories': 'यादें', 'Me': 'मैं', 'Call': 'कॉल', 'Voice': 'आवाज़', 'New quest': 'नया काम', 'Memory': 'याद',
  'Talk to {name}': '{name} से बात रिकॉर्ड करें', 'Call {name}': '{name} को कॉल करें', 'Ask for something': 'कुछ मँगवाएँ या कहें', 'Share a memory': 'याद साझा करें',
  'Warmth': 'अपनापन', 'days together': 'दिन साथ-साथ', 'Waiting for you': 'आपके लिए', 'All clear. Enjoy the garden.': 'सब हो गया। बगीचे का आनंद लें।', 'Lately': 'हाल ही में', 'See all': 'सब देखें', 'Family story': 'परिवार की कहानी',
  'New voice message from {name}': '{name} की नई आवाज़', 'Today': 'आज', 'This week': 'इस हफ़्ते', 'Quest journal': 'कामों की डायरी', 'For me': 'मेरे लिए', 'I asked': 'मैंने कहा', 'Done': 'पूरे हुए',
  'No quests for you right now.': 'अभी आपके लिए कोई काम नहीं है।', 'You have not asked for anything yet.': 'आपने अभी कुछ नहीं कहा है।', 'Finished quests will collect here.': 'पूरे हुए काम यहाँ दिखेंगे।',
  'Errand': 'बाज़ार-काम', 'Family care': 'देखभाल', 'Surprise': 'सरप्राइज़', 'Custom': 'कुछ और', 'Easy': 'आसान', 'Medium': 'थोड़ा बड़ा', 'Hard': 'बड़ा काम',
  'New': 'नया', 'Accepted': 'मान लिया', 'In progress': 'चल रहा है', 'Finished': 'पूरा हुआ', 'Confirmed': 'पक्का हुआ', 'Cancelled': 'रद्द', 'Still welcome': 'अब भी कर सकते हैं', 'Waiting for a yes': 'हाँ का इंतज़ार', 'Later': 'बाद में',
  'I will do it': 'मैं करूँगा/करूँगी', 'Not now': 'अभी नहीं', 'Mark as done': 'हो गया', 'All good, thank you!': 'सब ठीक है, शुक्रिया!', 'Not quite yet': 'अभी थोड़ा बाकी है', 'Cancel this quest': 'यह काम रद्द करें',
  'Listen': 'सुनें', 'Stop': 'रोकें', 'Translate': 'अनुवाद', 'From {name}': '{name} की ओर से', 'For {name}': '{name} के लिए', 'Checklist': 'सूची', 'Add a note (optional)': 'कुछ लिखें (ज़रूरी नहीं)', 'Add a photo (optional)': 'तस्वीर जोड़ें (ज़रूरी नहीं)', 'Photo added': 'तस्वीर जुड़ गई',
  'Finish quest': 'काम पूरा करें', 'When suits you?': 'कब ठीक रहेगा?', 'This evening': 'आज शाम', 'Tomorrow': 'कल', 'In 3 days': '3 दिन में', 'Next week': 'अगले हफ़्ते', 'No deadline': 'कोई जल्दी नहीं',
  'What do you need?': 'क्या चाहिए?', 'Say it': 'बोलकर बताएँ', 'Type it': 'लिखकर बताएँ', 'Just talk, like you would on the phone.': 'बस बोलिए, जैसे फ़ोन पर बोलते हैं।', '"Beta, bring my medicines this evening."': '"बेटा, शाम को मेरी दवाइयाँ ले आना।"',
  'Listening...': 'सुन रहे हैं...', 'Tap to speak': 'बोलने के लिए दबाएँ', 'Tap to finish': 'रुकने के लिए दबाएँ', 'Making a quest from your words...': 'आपकी बात से काम बना रहे हैं...', 'You said': 'आपने कहा', 'Is this right?': 'क्या यह ठीक है?',
  'We kept your words as they are. Please check the details.': 'हमने आपके शब्द वैसे ही रखे हैं। कृपया एक बार देख लें।', 'Quest title': 'काम', 'Buy vegetables': 'सब्ज़ी लाना', 'A few more words (optional)': 'थोड़ा और बताएँ (ज़रूरी नहीं)', 'Who is it for?': 'किसके लिए?', 'What kind?': 'किस तरह का?', 'How big?': 'कितना बड़ा?', 'When?': 'कब तक?',
  'Add an item': 'चीज़ जोड़ें', 'Where? (optional)': 'कहाँ? (ज़रूरी नहीं)', 'Let me confirm when it is done': 'पूरा होने पर मैं हाँ कहूँगा/कहूँगी', 'Repeat': 'दोहराएँ', 'Once': 'एक बार', 'Every week': 'हर हफ़्ते', 'Every month': 'हर महीने', 'Send quest': 'भेज दें', 'Quest sent to {name}': '{name} को भेज दिया', 'More options': 'और विकल्प', 'Attach a photo': 'तस्वीर लगाएँ',
  'Small rituals': 'छोटी-छोटी रस्में', 'Answer whenever it suits you.': 'जब मन हो, तब जवाब दें।', 'Answered': 'जवाब दिया', 'Answer': 'जवाब दें', '{name} has answered': '{name} ने जवाब दिया', 'Waiting for {name}, no rush': '{name} का इंतज़ार, कोई जल्दी नहीं', 'Voice messages': 'आवाज़ के संदेश', 'No voice messages yet. A ten-second hello is plenty.': 'अभी कोई संदेश नहीं। दस सेकंड का नमस्ते ही काफ़ी है।', 'You': 'आप', 'Heard': 'सुन लिया', 'Your answer': 'आपका जवाब', 'Send': 'भेजें', 'Record a message': 'संदेश रिकॉर्ड करें',
  'Record again': 'फिर से रिकॉर्ड करें', 'Message for {name}': '{name} के लिए संदेश', 'Up to 30 seconds': '30 सेकंड तक', 'Writing down the words...': 'शब्द लिखे जा रहे हैं...',
  'Memory wall': 'यादों की दीवार', 'No memories yet. Start with whatever is in front of you.': 'अभी कोई याद नहीं। जो सामने है, उसी से शुरू करें।', 'Choose a photo': 'तस्वीर चुनें', 'Take a photo': 'तस्वीर खींचें', 'Say something about it': 'इसके बारे में कुछ लिखें', 'Write a memory': 'याद लिखें', 'Add to the wall': 'दीवार पर लगाएँ', 'Delete': 'हटाएँ', 'Delete this memory?': 'यह याद हटाएँ?', 'Keep it': 'रहने दें',
  'Level': 'स्तर', 'My XP': 'मेरे XP', 'My streak': 'मेरा सिलसिला', 'day': 'दिन', 'days': 'दिन', 'Settings': 'सेटिंग्स', 'Look': 'रूप', 'Your garden': 'आपका बगीचा', 'Decorate': 'सजाएँ', 'Accessory': 'सजावट', 'None': 'कुछ नहीं', 'Sign out': 'साइन आउट', 'Family': 'परिवार', 'Reminders on this phone': 'इस फ़ोन पर सूचनाएँ', 'Turn on': 'चालू करें', 'On': 'चालू', 'New invitation code': 'नया निमंत्रण कोड',
  'Placed': 'लगा हुआ', 'Put away': 'हटा दें', 'Join a second family': 'दूसरे परिवार से जुड़ें', 'Place it': 'लगाएँ', 'at {n} warmth': '{n} अपनापन पर', 'at {n} XP': '{n} XP पर', 'Shared warmth opens these for both of you.': 'साझा अपनापन इन्हें दोनों के लिए खोलता है।', 'Your own XP opens these.': 'आपके XP इन्हें खोलते हैं।',
  'How warmth grows': 'अपनापन कैसे बढ़ता है', 'A phone call': 'एक फ़ोन कॉल', 'A voice message': 'आवाज़ का संदेश', 'A shared photo': 'एक तस्वीर', 'A finished quest': 'एक पूरा काम', 'A weekly ritual, both of you': 'हफ़्ते की रस्म, दोनों की', 'Something together': 'कुछ साथ में',
  'Quiet days are fine. After three of them the garden dims very slowly, and it never goes dark.': 'शांत दिन भी ठीक हैं। तीन दिन बाद बगीचा बहुत धीरे-धीरे मंद होता है, पर कभी अँधेरा नहीं होता।', 'Recent warmth': 'हाल का अपनापन', 'A quiet day': 'एक शांत दिन', 'You found each other': 'आप एक-दूसरे से मिले', 'Longest': 'सबसे लंबा', 'Next: {name}': 'अगला: {name}',
  'Notifications': 'सूचनाएँ', 'Nothing new. That is a good thing.': 'कुछ नया नहीं। यह भी अच्छा है।', 'Nothing here yet. Your story starts with one small thing.': 'अभी कुछ नहीं। आपकी कहानी एक छोटी सी बात से शुरू होगी।',
  'Lovely!': 'बहुत बढ़िया!', 'Sent for a yes': 'हाँ के लिए भेजा', '{name} will confirm it, then your rewards arrive.': '{name} हाँ कहेंगे, फिर आपको इनाम मिलेगा।', 'You have already collected today\'s rewards for this. It still counts to them.': 'आज के इनाम आपको मिल चुके हैं। पर उनके लिए यह अब भी मायने रखता है।', 'Unlocked': 'खुल गया', 'Back to the garden': 'बगीचे में वापस', 'Your garden feels it.': 'आपका बगीचा खिल उठा।', 'When {name} answers too, the garden warms up.': 'जब {name} भी जवाब देंगे, बगीचा और खिलेगा।',
  'Did you get to talk?': 'क्या बात हो पाई?', 'Yes, we talked': 'हाँ, बात हुई', 'Not this time': 'इस बार नहीं', '{name} has not added a phone number yet.': '{name} ने अभी फ़ोन नंबर नहीं जोड़ा है।', 'You can send a voice message instead.': 'आप आवाज़ का संदेश भेज सकते हैं।', 'Already counted. Hope it was a good one.': 'यह कॉल पहले ही जुड़ चुकी है। उम्मीद है अच्छी बात हुई।',
  'Go back': 'वापस', 'Try again': 'फिर कोशिश करें', 'Loading': 'खुल रहा है', '{name} finished "{x}"': '{name} ने "{x}" पूरा किया', '{name} called {x}': '{name} ने {x} को कॉल किया', '{name} left {x} a voice message': '{name} ने {x} को आवाज़ भेजी', '{name} shared a memory': '{name} ने एक याद साझा की', '{name} answered "{x}"': '{name} ने "{x}" का जवाब दिया', '{name} moved in': '{name} घर आए',
  'just now': 'अभी', '{n} min ago': '{n} मिनट पहले', '{n} h ago': '{n} घंटे पहले', '{n} d ago': '{n} दिन पहले', 'By {d}': '{d} तक', 'Due {d}': '{d} तक', 'Suggested {d}': '{d} को', 'by tonight': 'आज रात तक',
  // Errors: what happened and what to do next.
  'err.offline': 'इंटरनेट नहीं मिल रहा। कनेक्शन देखकर फिर कोशिश करें।', 'err.generic': 'यह नहीं हो पाया। थोड़ी देर में फिर कोशिश करें।', 'err.invite_not_found': 'यह कोड नहीं मिला। एक बार फिर जाँच लें।', 'err.family_full': 'इस परिवार में अभी जगह नहीं है।', 'err.invalid_status': 'यह काम बदल चुका है। पेज को फिर से खोलें।', 'err.due_in_past': 'यह समय निकल चुका है। आगे का समय चुनें।',
  'err.ai_not_configured': 'आवाज़ समझने की सुविधा अभी चालू नहीं है। आप लिखकर भेज सकते हैं।', 'err.ai_unavailable': 'अभी आवाज़ समझ नहीं पाए। फिर कोशिश करें या लिखकर भेजें।', 'err.ai_busy': 'अभी बहुत लोग बोल रहे हैं। एक मिनट में फिर कोशिश करें।', 'err.nothing_heard': 'कुछ सुनाई नहीं दिया। थोड़ा पास आकर बोलें।', 'err.daily_ai_limit': 'आज की सीमा पूरी हो गई। आप लिखकर भेज सकते हैं।', 'err.mic_denied': 'माइक की अनुमति फ़ोन की सेटिंग्स में दें।', 'err.upload_failed': 'फ़ाइल नहीं भेज पाए। फिर कोशिश करें।', 'err.file_too_big': 'फ़ाइल 10 MB से बड़ी है। छोटी फ़ाइल चुनें।', 'err.bad_login': 'ईमेल या पासवर्ड सही नहीं है।', 'err.email_taken': 'इस ईमेल से खाता पहले से है। साइन इन करें।', 'err.weak_password': 'कम से कम 8 अक्षरों का पासवर्ड चुनें।', 'err.bad_email': 'ईमेल का पता ठीक से लिखें।', 'err.confirm_email': 'हमने आपको ईमेल भेजा है। उसका लिंक खोलकर साइन इन करें।', 'err.bad_phone': 'फ़ोन नंबर ठीक से लिखें, जैसे +91 98765 43210।',
};
const errors: Record<string, string> = {
  offline: 'You seem to be offline. Check your connection and try again.', generic: 'That did not work. Please try again in a moment.', invite_not_found: 'We could not find that code. Check it and try again.', family_full: 'This family has no free place right now.', invalid_status: 'This quest has changed. Go back and open it again.', due_in_past: 'That time has already passed. Pick a later one.',
  ai_not_configured: 'Voice understanding is not switched on yet. You can type it instead.', ai_unavailable: 'We could not understand the recording just now. Try again or type it.', ai_busy: 'The voice service is busy. Try again in a minute.', nothing_heard: 'We did not hear anything. Try again a little closer to the phone.', daily_ai_limit: 'That is all the voice help for today. You can still type.', mic_denied: 'Allow the microphone in your device settings to record.', upload_failed: 'The file could not be sent. Please try again.', file_too_big: 'That file is over 10 MB. Choose a smaller one.',
  bad_login: 'That email and password do not match.', email_taken: 'This email already has an account. Sign in instead.', weak_password: 'Choose a password with at least 8 characters.', bad_email: 'Enter a full email address.', confirm_email: 'We sent you an email. Open its link, then sign in.', bad_phone: 'Enter a full phone number, such as +91 98765 43210.',
};
export type T = (key: string, vars?: Record<string, string | number>) => string;
export const translate = (lang: 'en' | 'hi', key: string, vars: Record<string, string | number> = {}) =>
  Object.entries(vars).reduce((s, [k, v]) => s.replace(`{${k}}`, String(v)), (lang === 'hi' ? hi[key] : undefined) ?? (key.startsWith('err.') ? errors[key.slice(4)] ?? errors.generic : key));
export function useT() {
  const { lang } = useMe();
  const t: T = (key, vars) => translate(lang, key, vars);
  return { t, lang, locale: lang === 'hi' ? 'hi-IN' : 'en-IN' };
}
export function ago(iso: string, t: T, locale: string) {
  const m = Math.floor((Date.now() - Date.parse(iso)) / 60000);
  if (m < 1) return t('just now');
  if (m < 60) return t('{n} min ago', { n: m });
  if (m < 1440) return t('{n} h ago', { n: Math.floor(m / 60) });
  if (m < 10080) return t('{n} d ago', { n: Math.floor(m / 1440) });
  return new Date(iso).toLocaleDateString(locale, { day: 'numeric', month: 'short' });
}
export function when(iso: string, t: T, locale: string) {
  const d = new Date(iso), now = new Date();
  const days = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / 864e5);
  const time = d.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' });
  const day = days === 0 ? t('Today') : days === 1 ? t('Tomorrow') : d.toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' });
  return `${day}, ${time}`;
}
