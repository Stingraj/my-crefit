import { createAudioPlayer, setAudioModeAsync, type AudioPlayer, type AudioSource } from 'expo-audio';
import * as Speech from 'expo-speech';

import type { VoiceDef } from '@/content/voices';
import { getSetting } from '@/db/settings';
import { guessSounds, mouthAt, readSounds, type MouthShape, type Sound } from '@/domain/mouth';
import { forSpeech } from '@/domain/speech';

import { clipFile } from './clipFile';
import type { Clip, Mouth } from './conversation';
import { callServer } from './stream';

type Spoken = { audio: string; seconds: number; sounds: Sound[] };
/** After a failure the phone's own voice speaks for a while, so nobody waits for a server that is down again and again. */
const REST = 60_000;
/** How soon a server that didn't answer is asked again. */
const AGAIN = 10_000;
/** Nobody waits longer than this for one sentence. */
const PATIENCE = 6000;

/** Lets sound play next to the microphone, also when the phone is switched to silent. */
export const readyToTalk = (listening: boolean) => setAudioModeAsync({ playsInSilentMode: true, allowsRecording: listening, interruptionMode: 'mixWithOthers', shouldPlayInBackground: false }).catch(() => undefined);

/** Mo's five voices from MOTION's own voice server, with the phone's voice when it can't be reached. */
export class MoMouth implements Mouth {
  private playing: { stop: () => void; at: () => number; read: ReturnType<typeof readSounds> } | null = null;
  private tiredUntil = 0;
  private awake: Promise<boolean> | null = null;
  private asked = 0;
  private up = true;

  /** Wakes the voice server while the screen opens. */
  wake(): Promise<boolean> {
    if (this.awake) return this.awake;
    this.asked = Date.now();
    return (this.awake = callServer('speak', { check: true }, AbortSignal.timeout(PATIENCE)).then((r) => !!r, () => false).then((up) => (this.up = up)));
  }
  /** A server that was asleep may be ready by now. This asks again without anyone waiting for it. */
  private askAgain() {
    if (this.up || Date.now() < this.asked + AGAIN) return;
    this.awake = null; void this.wake();
  }

  async make(text: string, voice: VoiceDef, signal: AbortSignal): Promise<Clip> {
    const own = !getSetting('talk_phone_voice', false) && Date.now() > this.tiredUntil;
    if (own && (await this.wake()) && !signal.aborted) {
      const late = new AbortController(), stop = () => late.abort(), timer = setTimeout(stop, PATIENCE);
      signal.addEventListener('abort', stop);
      try {
        const answer = await callServer('speak', { text: forSpeech(text), voice: voice.id }, late.signal);
        if (!answer) throw new Error('refused');
        const spoken = (await answer.json()) as Spoken;
        const file = clipFile(spoken.audio);
        return { own: true, bytes: Math.round(spoken.audio.length * 0.75), play: (started) => this.playFile(file.uri, spoken.sounds, spoken.seconds, started).finally(file.remove) };
      } catch { if (!signal.aborted) this.tiredUntil = Date.now() + REST; } finally { clearTimeout(timer); signal.removeEventListener('abort', stop); }
    }
    if (own) this.askAgain();
    return { own: false, bytes: 0, play: (started) => this.playPhone(forSpeech(text), voice, started) };
  }

  stop() { this.playing?.stop(); }

  shape(): MouthShape | null { const { playing } = this; return playing ? mouthAt(playing.read, playing.at()) : null; }

  /** Plays a sentence whose sounds are known. Used for the samples of the five voices too. */
  playFile(source: AudioSource, sounds: readonly Sound[], seconds: number, started: () => void): Promise<void> {
    this.stop();
    return new Promise((done) => {
      const player: AudioPlayer = createAudioPlayer(source, { updateInterval: 100, keepAudioSessionActive: true });
      let begun = false, last = -1, since = 0;
      const finish = () => {
        if (this.playing !== me) return;
        this.playing = null;
        clearTimeout(guard); listener.remove();
        try { player.pause(); player.remove(); } catch { /* Already gone. */ }
        done();
      };
      // Some players only move their clock now and then. In between it is counted here.
      const at = () => {
        if (!begun) return -1000;
        const now = player.currentTime * 1000;
        if (now !== last) { last = now; since = Date.now(); }
        return last + Math.min(300, Date.now() - since);
      };
      const listener = player.addListener('playbackStatusUpdate', (status) => {
        const broken = !!status.error || status.playbackState === 'failed';
        if (!begun && (broken || status.playing || status.currentTime > 0)) { begun = true; started(); }
        if (status.didJustFinish) finish();
        // A sentence that can't be played stays on the screen for as long as it would have lasted.
        else if (broken) { clearTimeout(guard); guard = setTimeout(finish, seconds * 1000); }
      });
      let guard = setTimeout(finish, seconds * 1000 + 4000);
      const me = this.playing = { stop: finish, at, read: readSounds(sounds) };
      player.play();
    });
  }

  private playPhone(text: string, voice: VoiceDef, started: () => void): Promise<void> {
    this.stop();
    return new Promise((done) => {
      const { pitch, rate } = voice.phone, sounds = guessSounds(text, rate);
      let from = 0;
      const finish = () => { if (this.playing !== me) return; this.playing = null; clearTimeout(guard); void Speech.stop(); done(); };
      const begin = () => { if (from || this.playing !== me) return; from = Date.now(); started(); };
      const me = this.playing = { stop: finish, at: () => (from ? Date.now() - from : -1000), read: readSounds(sounds) };
      // A phone without a voice stays silent. The words are still on the screen, for as long as he would need to say them.
      const length = sounds.at(-1)![0];
      let guard = setTimeout(() => { begin(); guard = setTimeout(finish, length); }, 2500);
      Speech.speak(text, {
        language: 'en-IN', pitch, rate,
        onStart: () => { clearTimeout(guard); guard = setTimeout(finish, length * 2 + 6000); begin(); },
        onDone: () => { begin(); finish(); }, onStopped: finish, onError: () => { clearTimeout(guard); begin(); guard = setTimeout(finish, length); },
      });
    });
  }
}
