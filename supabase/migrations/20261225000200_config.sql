-- THE central rewards configuration. Every reward in Kinfolk is read from here.
create table public.reward_rules (
  key         text primary key,
  xp          int not null check (xp >= 0),
  warmth      int not null check (warmth >= 0),
  daily_limit int not null check (daily_limit > 0),  -- rewarded times per user per day
  note        text not null default ''
);
insert into public.reward_rules (key, xp, warmth, daily_limit, note) values
  ('call',            10, 10, 1,  'A call the caller confirms happened'),
  ('voice_message',    3,  4, 3,  'At least 2 seconds long'),
  ('photo',            3,  3, 3,  'Photo shared to the memory wall'),
  ('memory_note',      1,  1, 2,  'Written memory'),
  ('quest_easy',       5,  2, 6,  ''),
  ('quest_medium',    10,  3, 4,  ''),
  ('quest_hard',      20,  5, 2,  ''),
  ('family_activity',  0,  5, 6,  'Warmth for "together" quests; kept below the quest XP'),
  ('ritual_daily',     4,  1, 2,  ''),
  ('ritual_weekly',    8, 10, 2,  'Warmth arrives when everyone in the family has answered');

create table public.game_config (
  id                       boolean primary key default true check (id),
  welcome_warmth           int not null default 30,
  warmth_floor             int not null default 20,
  decay_grace_days         int not null default 3,
  decay_points_per_day     int not null default 1,
  decay_max_per_quiet_spell int not null default 15,
  streak_grace_days        int not null default 2,
  daily_xp_cap             int not null default 80,
  daily_warmth_cap         int not null default 30,
  auto_verify_hours        int not null default 72,
  expire_after_due_hours   int not null default 24,
  ai_calls_per_day         int not null default 60
);
insert into public.game_config default values;

insert into public.unlockables (key, name, name_hi, kind, unlock_by, threshold) values
  ('marigolds',    'Marigold patch', 'गेंदे की क्यारी', 'garden',    'warmth', 35),
  ('lantern',      'Garden lantern', 'बगीचे की लालटेन',  'garden',    'warmth', 45),
  ('tulsi',        'Tulsi pot',      'तुलसी का गमला',   'garden',    'warmth', 55),
  ('swing',        'Jhoola swing',   'झूला',            'garden',    'warmth', 65),
  ('fountain',     'Little fountain','छोटा फ़व्वारा',     'garden',    'warmth', 75),
  ('fairy_lights', 'Fairy lights',   'जगमग लड़ियाँ',     'effect',    'warmth', 85),
  ('rainbow',      'Rainbow',        'इंद्रधनुष',         'effect',    'warmth', 95),
  ('flower',       'Hibiscus clip',  'गुड़हल का फूल',    'accessory', 'xp',     10),
  ('cat',          'Garden cat',     'बगीचे की बिल्ली',  'pet',       'xp',     25),
  ('cap',          'Sunny cap',      'धूप वाली टोपी',    'accessory', 'xp',     50),
  ('mailbox',      'Letterbox',      'चिट्ठी का डिब्बा',  'garden',    'xp',     75),
  ('dog',          'Loyal pup',      'वफ़ादार पिल्ला',    'pet',       'xp',     120),
  ('scarf',        'Cozy scarf',     'गरम मफ़लर',       'accessory', 'xp',     160),
  ('parrot',       'Chatty parrot',  'बातूनी तोता',      'pet',       'xp',     220),
  ('crown',        'Paper crown',    'काग़ज़ का ताज',     'accessory', 'xp',     300);

create table private.ritual_templates (
  position int not null, frequency public.ritual_frequency not null, response_kind text not null,
  title text not null, title_hi text not null, description text not null, description_hi text not null
);
insert into private.ritual_templates values
 (1,'daily','photo','One photo from today','आज की एक तस्वीर','Anything at all: lunch, the sky, a funny sign.','कुछ भी: खाना, आसमान, कोई मज़ेदार चीज़।'),
 (2,'daily','text','Ask a small question','एक छोटा सा सवाल','Something you have been curious about lately.','कुछ जो आप जानना चाहते थे।'),
 (3,'daily','voice','A ten-second hello','दस सेकंड का नमस्ते','No news needed. Your voice is enough.','कोई ख़बर ज़रूरी नहीं, आपकी आवाज़ ही काफ़ी है।'),
 (4,'daily','text','Something interesting','कुछ दिलचस्प','A thing you read, heard or noticed today.','आज कुछ पढ़ा, सुना या देखा हो।'),
 (5,'daily','voice','Say goodnight','शुभ रात्रि कहें','Leave a goodnight for them to wake up to.','एक शुभ रात्रि, जो वे सुबह सुन सकें।'),
 (6,'daily','text','A tiny win','एक छोटी सी जीत','What went a little better than expected?','आज क्या उम्मीद से बेहतर हुआ?'),
 (1,'weekly','photo','From the old album','पुराने एल्बम से','Find an old family photo and share who is in it.','एक पुरानी पारिवारिक तस्वीर ढूँढें और बताएँ उसमें कौन है।'),
 (2,'weekly','voice','The week in a minute','हफ़्ते का हाल','Half a minute on how your week really went.','आधे मिनट में बताएँ, हफ़्ता कैसा रहा।'),
 (3,'weekly','text','Do you remember?','याद है?','Write down one family memory you never want to lose.','एक पारिवारिक याद लिखें जिसे आप कभी खोना नहीं चाहते।'),
 (4,'weekly','photo','Cook the same thing','एक जैसा खाना','Both make the same dish this week, then share the plates.','इस हफ़्ते दोनों एक ही चीज़ बनाएँ और तस्वीर भेजें।');
