import type { Lang } from './languages';
export type Profile = {
  id: string; email: string; display_name: string; avatar_url: string | null; avatar_key: string; accessory_key: string | null; phone: string | null;
  preferred_language: Lang; interface_mode: 'playful' | 'comfort'; onboarded: boolean; voice_clone: boolean; reading_voice: string | null; active_family_id: string | null; created_at: string;
};
export type Family = { id: string; name: string; invite_code: string; max_members: number; timezone: string; created_by: string; is_demo: boolean };
export type Relationship = { id: string; user_a: string; user_b: string; warmth_score: number; peak_warmth: number; current_streak: number; longest_streak: number; last_streak_day: string | null; last_interaction_at: string };
export type Progress = { user_id: string; total_xp: number; current_streak: number; longest_streak: number; last_active_day: string | null };
export type QuestStatus = 'pending' | 'accepted' | 'in_progress' | 'completed' | 'verified' | 'cancelled' | 'expired';
export type Category = 'errand' | 'care' | 'together' | 'surprise' | 'custom';
export type Difficulty = 'easy' | 'medium' | 'hard';
export type Objective = { id: string; position: number; description: string; is_completed: boolean };
export type Quest = {
  id: string; family_id: string; created_by: string; assigned_to: string; title: string; description: string | null; category: Category; status: QuestStatus; difficulty: Difficulty;
  xp_reward: number; warmth_reward: number; due_date: string | null; postponed_until: string | null; location: string | null; attachment_url: string | null; requires_confirmation: boolean;
  recurrence: 'none' | 'weekly' | 'monthly'; source: string; created_at: string; completed_at: string | null; quest_objectives: Objective[];
  quest_completions?: { completion_note: string | null; proof_url: string | null } | { completion_note: string | null; proof_url: string | null }[] | null;
};
export type Notice = { id: string; type: string; title: string; body: string; reference_id: string | null; is_read: boolean; created_at: string };
export type Activity = { id: string; actor_id: string; type: string; detail: string; xp: number; warmth: number; reference_id: string | null; created_at: string };
export type LiveCall = { id: string; family_id: string; caller_id: string; callee_id: string; status: 'ringing' | 'live' | 'ended'; created_at: string; answered_at: string | null };
export type CallLine = { id: string; speaker_id: string; said: string; heard: string; ready: boolean; created_at: string };
export type ChatPrompt = { text: string; kind: 'quest' | 'memory' | 'voice' | 'call'; photo?: string };
/** What Sarvam Prism made of the words. Only changes what the app asks next. */
export type Meaning = { kind: 'task' | 'message' | 'neither'; health: boolean };
export type CatStep = { action: string; person?: string; quest?: string; text?: string; screen?: string; language?: string; instead?: boolean };
export type CatPlan = CatStep & { reply: string; heard: string; audio: string | null; steps?: CatStep[] };
export type VoiceMessage = { id: string; sender_id: string; receiver_id: string; audio_url: string; duration_seconds: number; transcription: string | null; translated_text: string | null; ai_status: string; heard_at: string | null; created_at: string };
export type Memory = { id: string; uploaded_by: string; media_url: string | null; caption: string | null; media_type: 'photo' | 'voice' | 'note'; created_at: string; memory_reactions: { user_id: string; emoji: string }[] };
export type Ritual = { id: string; title: string; title_hi: string | null; description: string; description_hi: string | null; frequency: 'daily' | 'weekly'; response_kind: 'photo' | 'voice' | 'text' };
export type RitualAnswer = { id: string; ritual_id: string; user_id: string; period_start: string; response_text: string | null; completed_at: string };
export type Unlocked = Pick<Unlockable, 'key' | 'name' | 'name_hi' | 'kind'>;
export type Unlockable = { key: string; name: string; name_hi: string; kind: 'accessory' | 'pet' | 'garden' | 'effect'; unlock_by: 'xp' | 'warmth'; threshold: number };
export type RewardRule = { key: string; xp: number; warmth: number; daily_limit: number };
export type WarmthEvent = { id: string; event_type: string; points: number; actor_id: string | null; event_day: string; created_at: string };
export type Reward = {
  id?: string; xp: number; warmth: number; warmth_score?: number; total_xp?: number; limited?: boolean; duplicate?: boolean; awaiting_confirmation?: boolean; waiting_for?: number;
  status?: string; unlocked?: Unlocked[];
};
export type Draft = { title: string; description: string; category: Category; difficulty: Difficulty; due_date: string | null; location: string | null; objectives: string[] };
