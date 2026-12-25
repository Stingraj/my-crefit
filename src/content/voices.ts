import type { MoveName } from '@/mo/moves';

export type VoiceId = 'sunny' | 'hype' | 'calm' | 'coach' | 'playful';
export type VoiceDef = {
  id: VoiceId; name: string;
  /** What he is like with this voice, in a few words. */
  about: string;
  /** Said when someone tries the voice. */
  sample: string;
  /** Said when someone opens the conversation. */
  hello: readonly string[];
  /** Said when an interruption stops him. */
  yes: readonly string[];
  /** Moves he makes while he speaks. */
  moves: readonly MoveName[];
  /** Without the voice server, the phone's own voice speaks. This makes it a little higher, lower, faster or slower. */
  phone: { pitch: number; rate: number };
};

/** Five voices of Mo. How each one talks is in supabase/functions/coach, and which speaker it uses is in voice-server/speech.py. */
export const VOICES: readonly VoiceDef[] = [
  {
    id: 'sunny', name: 'Sunny', about: 'Warm and cheerful, like a good friend',
    sample: 'Hey! Good to see you. I’m Sunny. Tell me about your day, and we’ll find something nice to do with it.',
    hello: ['Hey! Good to see you. How are you feeling today?', 'Hi there! I was hoping you’d come by. How’s your day going?', 'Hello, you! What’s on your mind?'],
    yes: ['Yes?', 'I’m listening.'], moves: ['chat', 'wave', 'chat'], phone: { pitch: 1.15, rate: 1 },
  },
  {
    id: 'hype', name: 'Hype', about: 'Full of energy, for days you want a push',
    sample: 'Come on! You’ve already done the hardest part, you showed up. Let’s finish this one with proper form!',
    hello: ['There you are! Let’s go! How are you feeling?', 'Yes! You’re here! What are we doing today?', 'Look who showed up! Ready for something good?'],
    yes: ['Go ahead!', 'Talk to me!'], moves: ['chat', 'flex', 'chat'], phone: { pitch: 0.95, rate: 1.08 },
  },
  {
    id: 'calm', name: 'Calm', about: 'Soft and slow, for evenings and stretching',
    sample: 'Take a slow breath in. And let it go. There’s nothing you need to rush. I’m right here with you.',
    hello: ['Hello. It’s good to have you here. How are you feeling?', 'Hi. Take your time. How was your day?', 'Welcome back. What would help you right now?'],
    yes: ['Yes, I’m here.', 'Go on.'], moves: ['chat'], phone: { pitch: 1, rate: 0.86 },
  },
  {
    id: 'coach', name: 'Coach', about: 'Clear and direct, like a professional',
    sample: 'Three sets, with ninety seconds of rest between them. Keep your elbows close, and stop when your form slips.',
    hello: ['Good to see you. How is the body feeling today?', 'Welcome back. What would you like to work on?', 'Hello. How did you recover from your last session?'],
    yes: ['Go ahead.', 'Yes?'], moves: ['chat', 'point', 'chat'], phone: { pitch: 0.82, rate: 0.97 },
  },
  {
    id: 'playful', name: 'Playful', about: 'Funny and curious, never quite serious',
    sample: 'Ooh, squats again? Bold choice. My legs are striped, so nobody can see them shaking. Ready when you are!',
    hello: ['Well, well, look who it is! How are you doing?', 'Oh good, you’re here. I was about to start talking to my tail. How are you?', 'Hey hey! What are we getting up to today?'],
    yes: ['Ooh, what?', 'Hm? Tell me.'], moves: ['chat', 'cheer', 'chat', 'wave'], phone: { pitch: 1.3, rate: 1.08 },
  },
];
export const DEFAULT_VOICE: VoiceId = 'sunny';
/** The chosen voice, or Sunny when a saved name no longer exists. */
export const voiceOf = (id: string | null | undefined): VoiceDef => VOICES.find((v) => v.id === id) ?? VOICES[0]!;
