# Mo's voice

How the spoken conversation works, what it is made of, what it costs, and what isn't proven yet. December 2026.

## How a conversation runs

1. **Listening.** The phone's own speech recognition turns speech into text. The microphone is open only on the Talk screen, and closes on mute, when you leave, or after 25 seconds without a word.
2. **Noticing that you finished.** A pause of 0.85 seconds. Longer when the sentence sounds unfinished ("I went to…"), shorter after a clear question (`src/domain/turn.ts`).
3. **Answering.** Anything serious, and anything that can be counted, is answered on the phone by fixed rules. The rest goes to Claude if the person turned AI answers on. Each sentence is checked before he says it: a number that isn't in the records is never spoken.
4. **Speaking.** Each sentence is turned into speech as soon as it is written, so the first one plays while the rest is still being made. If the voice server can't be reached, the phone's own voice takes over and the screen says so.
5. **His mouth.** The voice model reports when each sound starts, and his mouth follows (`src/domain/mouth.ts`). With the phone's own voice the sounds are guessed from the letters.
6. **Interrupting.** The microphone also listens while he speaks. Words that he is saying himself are taken out. Two words that aren't his stop him, and so does a tap.

| Module | Where |
|---|---|
| Audio input and speech recognition | `src/lib/talk/ears.ts` |
| Pauses, echo and interrupting | `src/domain/turn.ts` |
| The conversation and its seven states | `src/lib/talk/conversation.ts`, `src/domain/talk.ts` |
| Answers, and the checks on them | `src/lib/talk/brain.ts`, `src/domain/counted.ts`, `supabase/functions/coach` |
| Text to speech | `voice-server/`, `supabase/functions/speak` |
| Playing it, and the fallback | `src/lib/talk/mouth.ts` |
| Mo | `src/mo/stage.ts`, `src/domain/mouth.ts` |

Another voice model can take Kokoro's place or stand next to it for another language: it only has to offer what `Engine` in `voice-server/speech.py` asks for.

## What it is made of

| Part | Version | Licence |
|---|---|---|
| [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M), the voices | v1.0, as [ONNX with timestamps](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX-timestamped), files checked by hash | Apache-2.0 |
| [misaki](https://github.com/hexgrad/misaki), text to sounds | 0.9.4 | Apache-2.0 |
| spaCy and its small English model | 3.8.21 and 3.8.0 | MIT |
| ONNX Runtime | 1.32.0 | MIT |
| num2words | 0.5.14 | LGPL, used unchanged on the server |
| expo-speech-recognition | 58.2 | MIT |
| expo-audio, expo-speech | 58 | MIT |

The other packages of the server are in `voice-server/requirements.txt`, all under open licences that allow commercial use. The usual partner of misaki, eSpeak, is GPL and is not used. Words that misaki doesn't know are sounded out by `voice-server/words.py`.

The speech recognition is the one part that isn't open source. It belongs to Apple, Google or the browser. It is free, needs no download and is made for speed.

| Mo's voice | Kokoro speaker |
|---|---|
| Sunny | `af_heart` |
| Hype | `am_fenrir` |
| Calm | `af_nicole`, a little slower |
| Coach | `bm_george`, British |
| Playful | `af_bella`, a little faster |

## What was compared

Measured on the development machine, four processor cores without a graphics card. It is a shared machine, so its speed changes.

| Model | Result | Decision |
|---|---|---|
| Kokoro-82M | 2 to 4 times faster than speaking. Reports the time of every sound | Used for English |
| Qwen3-TTS 0.6B | 4 to 5 times slower than speaking, so it needs a graphics card. No Hindi or Telugu. Apache-2.0 | Only if its sound is clearly preferred |
| Whisper, English | 1 of 104 words wrong, on computer-made voices only. About 2 seconds for an answer | A possible replacement for the phone's recognition |
| Whisper, real Hindi speakers | 30% of words wrong | Not good enough |
| Whisper, real Telugu speakers | 91% of words wrong | Not usable |
| IndicConformer (MIT), Indic Parler-TTS (Apache-2.0) | Not tested. Their terms have to be accepted with a Hugging Face account first | First candidates for Hindi and Telugu |
| Indic-Speak | Not tested. Its licence asks for a visible credit and may need written approval | Second choice |

## Running the voice server

It needs 1 GB of memory, and no graphics card. More processor cores make the first sentence come sooner. The model is part of the container, which is about 1.3 GB.

```bash
docker build -t motion-voice voice-server
```

```bash
docker run -p 8080:8080 -e VOICE_KEY=a-long-random-text motion-voice
```

`VOICE_KEY` is a password you make up, at least 24 characters, for example with `openssl rand -hex 32`. Any host that runs a container will do. Then tell Supabase where it is. Neither value ever goes into the app:

```bash
npx supabase secrets set VOICE_URL=https://your-voice-server VOICE_KEY=the-same-text
```

```bash
npx supabase functions deploy speak coach
```

```bash
npx supabase db push
```

Without Docker: Python 3.12, `pip install -r requirements.txt`, `python get_model.py`, `python server.py`. Its tests: `python -m unittest test_voice`. After changing a voice or a sample text, `python make_samples.py` makes the five samples in the app again.

## Speed

Measured in the container on the machine above, with nothing else asking:

| Sentence | Typical | Slowest | Length of the speech |
|---|---|---|---|
| 21 letters, such as "Hey! Good to see you." | 0.8 s | 1.2 s | 1.4 s |
| 47 letters | 1.3 to 1.5 s | 2.0 s | 2.8 s |
| 93 letters | 2.3 to 3.1 s | 4.1 s | 6.4 s |

The server starts in about 7 seconds. It makes one sentence at a time and accepts eight at once. A ninth person hears the phone's own voice.

The app measures every answer on the phone: how long until it noticed that you finished, until the first sentence was written, until he spoke, how much was loaded, and how many answers failed. It is under Talk, then settings. Nothing of it is sent anywhere.

**Not measured:** how long Claude takes to begin. That needs a real key.

## Cost

- **The voice server** costs what the machine costs, not a fee for each sentence. At [Railway's prices](https://docs.railway.com/pricing), that is up to about $10 a month for its memory and 3 to 6 cents for each hour that Mo speaks.
- **Claude** is billed for each answer that isn't given by fixed rules. The records are cached during a conversation, so only the first answer pays the full price for them.
- **Limits for each person and day:** 150 spoken questions to Claude and 60,000 letters of speech, which is a bit more than an hour. They are enforced in the database.
- **What was used:** in the SQL editor of Supabase, `select * from private.talk_costs;` shows people, answers, minutes of speech and tokens for each day. The tokens of an answer that was interrupted are not in there, only that it was asked.

## Privacy

- MOTION never records or saves the sound of a conversation. The text is kept in the chat if the person wants that, and can be deleted.
- Whether the phone recognises speech by itself or asks Apple or Google depends on the phone and its languages. The app checks and says which it is.
- With AI answers on, the words and a summary of the records go to Claude. Pain, illness, emergencies, self-harm and crash diets are recognised on the phone and not sent. No list of words catches every such message.
- The sentences that Mo says go to the voice server. It keeps none of them, and its log holds only how long things took.
- The keys for Claude and the voice server are on the server only.

## Not proven yet

Nothing here has run on a real phone. A browser with a pretend microphone tested the logic, and the voice server and both functions really ran, but these need a person and a phone:

| What | Why it could go wrong |
|---|---|
| Understanding | Accents, noise, wind, music in the room |
| Interrupting on Android | Android doesn't take his voice out of the microphone the way iPhone does. The app compares the words instead. If he keeps interrupting himself, turn off "Interrupt him by talking" |
| Android 12 and older | The recogniser can't keep listening. The app starts it again after each sentence, and some phones beep each time |
| Bluetooth earphones | Switching between speaking and listening can take a moment |
| Android | Version 0.13.0 compiles into an installable app with the microphone permission, the recogniser and the five samples in it. Nobody has opened it yet |
| iPhone | Has never been compiled |

## Not built yet

- **Memory** that lasts longer than the chat, with a page to review and delete it.
- **Voice commands that do something**: starting a workout, saving repetitions, logging a meal. For now he says where to do it.
- **Talking during a workout** with these voices. Workouts still use the phone's own voice.
- **Check-ins** in the morning and evening, spoken after a tap on a notification. The reminders that exist are text only.
- **Hindi, Telugu and Hinglish.** Each will be switched on only after its models pass a test with real speakers. The voice server refuses every language that wasn't tested.
