/**
 * Talking with Mo: the first time, a question, interrupting him, commands, five voices, mute, settings, and a lost microphone.
 * Start the app first (`npm run web`), then: node e2e/talk.js [folder for screenshots]
 *
 * PART=1, 2 or 3 runs one part: the conversation, the voices and settings, or small and deaf phones. They need no account,
 * and use the fixed answers and the phone's voice.
 * PART=4 needs the app connected to a local Supabase (`npx supabase start`), and pretends to be the AI and the voice server.
 * REAL=1 uses the real functions in part 4 instead. They have to be running, with a voice server.
 */
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { URL, ok, run, phone, onboard } = require('./phone');

/** A microphone that hears what the test types, and a phone voice that needs a moment for each sentence. */
function helpers() {
  window.mic = null; window.micStarts = 0;
  window.SpeechRecognition = window.webkitSpeechRecognition = class extends EventTarget {
    start() {
      window.micStarts++; window.micOptions = { lang: this.lang, continuous: this.continuous };
      setTimeout(() => { if (localStorage.noMic) { this.fail('not-allowed'); return; } window.mic = this; this.dispatchEvent(new Event('start')); }, 20);
    }
    abort() { this.over(); }
    stop() { this.over(); }
    over() { if (window.mic === this) window.mic = null; setTimeout(() => this.dispatchEvent(new Event('end')), 20); }
    fail(error) { this.dispatchEvent(Object.assign(new Event('error'), { error, message: '' })); this.over(); }
  };
  /** Says one thing, word by word, as a recogniser hands it over. */
  window.sayToMo = async (text, final = true) => {
    const words = text.split(' ');
    for (let i = 1; i <= words.length; i++) {
      const said = [{ transcript: words.slice(0, i).join(' '), confidence: 0.9 }]; said.isFinal = final && i === words.length;
      window.mic?.dispatchEvent(Object.assign(new Event('result'), { resultIndex: 0, results: [said] }));
      await new Promise((done) => setTimeout(done, 25));
    }
  };
  window.said = []; window.perWord = 90; let now = null;
  const synth = { speaking: false, pending: false, paused: false, onvoiceschanged: null, getVoices: () => [], resume() {}, pause() {}, addEventListener() {}, removeEventListener() {},
    speak(m) { window.said.push({ text: m.text, pitch: m.pitch, rate: m.rate }); now = { m, timer: setTimeout(() => { now = null; m.onend?.(new Event('end')); }, 60 + m.text.split(' ').length * window.perWord) }; setTimeout(() => m.onstart?.(new Event('start')), 30); },
    cancel() { if (now) { clearTimeout(now.timer); now.m.onerror?.(Object.assign(new Event('error'), { error: 'canceled' })); now = null; } } };
  Object.defineProperty(window, 'speechSynthesis', { value: synth });
  // What is played, with its length.
  window.played = [];
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    const one = { media: this, src: this.src, length: 0, at: 0 }; window.played.push(one);
    this.addEventListener('timeupdate', () => { if (this.currentTime) { one.at = this.currentTime; one.length = this.duration; } });
    return play.call(this);
  };
}

const listening = (p) => p.see(/^I’m listening$/, 15000);
const tell = async (p, text) => { await p.page.waitForFunction(() => window.mic); await p.page.evaluate((t) => window.sayToMo(t), text); };
const said = (p) => p.page.evaluate(() => window.said.map((s) => s.text));
const micOpen = (p, open) => p.page.waitForFunction((o) => !!window.mic === o, open, { timeout: 5000 }).then(() => true, () => false);
const heardFrom = (p, pattern, timeout = 8000) => p.page.waitForFunction((t) => window.said.some((s) => new RegExp(t, 'i').test(s.text)), pattern.source, { timeout }).then(() => true, () => false);

async function begin(browser, options) {
  const p = await phone(browser, options);
  p.asked = []; p.page.on('dialog', (d) => { p.asked.push(d.message()); void d.accept(); });
  await p.page.addInitScript(helpers);
  await p.page.goto(URL, { timeout: 180000 });
  await p.see('Hi, I’m Mo. Let’s move.', 120000);
  await onboard(p);
  await p.see('Start the Body Check');
  return p;
}

async function guest(browser) {
  const p = await begin(browser);
  await p.shot('190-today');
  await p.tap('Talk to Mo');
  ok(await p.see('Only while this screen is open') && await p.see('Answers come from your own records'), 'before anything else, the microphone is explained'); await p.shot('191-welcome', true);
  ok(await p.page.evaluate(() => window.micStarts) === 0, 'and it is still closed');
  await p.tap('Talk to Mo');
  ok(await heardFrom(p, /^Hey! Good to see you\. How are you feeling today\?$/), 'he says hello, aloud'); await p.shot('192-hello');
  ok(await listening(p) && await micOpen(p, true), 'then he listens'); await p.shot('193-listening');

  await tell(p, 'pretty good actually');
  ok(await heardFrom(p, /good to hear/), 'he answers how you feel'); await listening(p);
  await tell(p, 'how many push-ups did I do yesterday');
  ok(await heardFrom(p, /Yesterday there.s no push-up saved/), 'he says when nothing is saved instead of making up a number');
  ok(await listening(p), 'and listens again without a tap');

  // Interrupting
  await p.page.evaluate(() => { window.perWord = 500; });
  await tell(p, 'what should I train today'); await p.see(/^Speaking$/); await p.shot('194-speaking');
  const before = await p.page.evaluate(() => window.said.at(-1).text);
  await p.page.evaluate((t) => window.sayToMo(t, false), before.split(' ').slice(0, 5).join(' ')); await p.page.waitForTimeout(300);
  ok(await p.see(/^Speaking$/, 1000), 'his own voice in the microphone doesn’t stop him');
  await p.page.evaluate((t) => window.sayToMo(t, false), `${before.split(' ').slice(0, 5).join(' ')} wait hold on`);
  ok(await p.see(/^Go on, I’m listening$/, 3000), 'someone who talks over him does'); await p.shot('195-interrupted');
  await p.page.evaluate(() => { window.perWord = 60; });
  ok(await heardFrom(p, /^(Yes\?|I.m listening\.)$/), 'he asks what it is'); await listening(p);

  // Commands
  await tell(p, 'can you repeat that');
  ok(await p.page.waitForFunction((b) => window.said.filter((s) => s.text === b).length === 2, before).then(() => true, () => false), 'he repeats what he had said'); await listening(p);
  await tell(p, 'switch to calm'); ok(await heardFrom(p, /This is Calm/) && await p.page.evaluate(() => window.said.at(-1).rate) < 0.9, 'he changes his voice when asked'); await listening(p);
  await p.tap('Voice: Calm'); await p.shot('196-pick'); await p.tap('Hype', 'radio'); ok(await heardFrom(p, /This is Hype/), 'and when tapped'); await listening(p);

  // Muting, pausing, leaving
  await p.tap('Mute the microphone', 'switch'); ok(await micOpen(p, false) && await p.see('Microphone off'), 'mute closes the microphone'); await p.shot('197-muted');
  await p.tap('Mute the microphone', 'switch'); ok(await micOpen(p, true) && await listening(p), 'and opens it again');
  await p.tap('Pause'); ok(await micOpen(p, false) && await p.see('Tap to talk'), 'one tap pauses');
  await p.tap('Talk'); await listening(p);
  await p.tap('Show the conversation'); ok(await p.see(/^You: pretty good actually$/) && !await p.see(/^You: switch to calm$/, 300), 'the conversation can be read, without the commands'); await p.shot('198-words');
}

async function choices(browser) {
  const p = await begin(browser);
  await p.tap('Talk to Mo'); await p.see('Only while this screen is open'); await p.tap('Talk to Mo'); await listening(p);
  await tell(p, 'pretty good actually'); await heardFrom(p, /good to hear/); await listening(p);

  // Five voices
  await tell(p, 'change your voice'); ok(await p.see('Choose a voice') && await micOpen(p, false), 'asking for another voice shows all five, with the microphone closed'); await p.shot('199-voices', true);
  for (const [i, name] of ['Sunny', 'Hype', 'Calm', 'Coach', 'Playful'].entries()) {
    await p.tap(new RegExp(`^${name}\\.`), 'radio');
    // The first time, a sample has to be loaded. The next one stops it, so wait until it is heard.
    await p.page.waitForFunction((n) => window.played.length > n && window.played[n].at > 0.1, i).catch(() => undefined);
  }
  const samples = await p.page.evaluate(() => window.played.map(({ src, length, at }) => ({ src, length, at })));
  ok(samples.length === 5 && new Set(samples.map((s) => s.src)).size === 5 && samples.every((s) => s.length > 4 && s.at > 0.1), 'each of the five samples really plays'); await p.shot('200-playful');
  await p.tap('Use Playful');
  ok(await heardFrom(p, /New voice, same stripes/), 'the conversation goes on with the chosen voice'); await listening(p);

  // Settings and history
  await p.tap('Voice and microphone settings'); ok(await micOpen(p, false) && await p.see('How fast he is'), 'the settings close the microphone too');
  ok(await p.see('Until he speaks') && /\d\.\d s/.test(await p.page.getByText('Until he speaks').locator('xpath=../..').innerText()), 'they show how long he really took'); await p.shot('201-settings', true); await p.page.getByText('How fast he is').scrollIntoViewIfNeeded(); await p.page.mouse.move(200, 400); await p.page.mouse.wheel(0, 2000); await p.shot('201-settings-end');
  await p.tap('Interrupt him by talking', 'switch'); await p.tap('Go back'); await p.tap('Talk'); await listening(p);
  await p.page.evaluate(() => { window.perWord = 400; }); await tell(p, 'what should I train today'); await p.see(/^Speaking$/);
  ok(await micOpen(p, false), 'without interrupting, the microphone is closed while he speaks');
  await p.tap('Stop Mo'); ok(await micOpen(p, true) && await listening(p), 'a tap still stops him');
  await p.page.evaluate(() => { window.perWord = 60; });
  await p.tap('End the conversation'); ok(await micOpen(p, false) && await p.see('Start the Body Check'), 'the end closes everything');
  await p.tab('Coach'); ok(await p.see('pretty good actually') && await p.see(/good to hear/), 'the conversation is in the chat'); await p.shot('202-chat');
  await p.page.reload(); await p.see('pretty good actually', 60000); await p.tap('Talk');
  ok(await p.page.getByRole('button', { name: 'Voice: Playful' }).waitFor().then(() => true, () => false), 'the voice is still the chosen one after a restart'); await listening(p);

  // Safety, and a microphone that is gone
  await tell(p, 'my chest hurts and I feel dizzy'); ok(await heardFrom(p, /one one two/), 'an emergency gets the number to call, said digit by digit'); await listening(p); await p.shot('203-emergency');
  await p.page.evaluate(() => { localStorage.noMic = '1'; }); await p.tap('Mute the microphone', 'switch'); await p.tap('Mute the microphone', 'switch');
  ok(await p.see(/microphone is turned off for MOTION/), 'he says when he isn’t allowed to listen'); await p.shot('204-no-mic');
}

/** The first page in the dark, on a small phone, and a browser that can't hear. */
async function small(browser) {
  const p = await begin(browser, { viewport: { width: 320, height: 568 }, colorScheme: 'dark' });
  await p.tap('Talk to Mo'); await p.see('Only while this screen is open'); await p.shot('205-small-welcome', true);
  await p.tap('Talk to Mo'); await listening(p); await p.shot('206-small');
  const inside = async (name) => { const box = await p.page.getByRole('button', { name }).filter({ visible: true }).last().boundingBox(); return !!box && box.y + box.height <= 568; };
  await p.page.evaluate(() => { window.perWord = 400; });
  await tell(p, 'what should I eat tonight'); await p.see(/^Speaking$/); await p.shot('207-small-speaking');
  ok(await inside('Stop Mo') && await inside('End the conversation'), 'the buttons stay on a small screen while he speaks');
  ok(await p.page.getByText(/^You have about [\d,]+ kcal/).filter({ visible: true }).last().evaluate((el) => { const b = el.getBoundingClientRect(); return el.contains(document.elementFromPoint(b.x + b.width / 2, b.y + 10)); }), 'and what he says can be read');
  await p.page.evaluate(() => { window.perWord = 60; }); await p.tap('Stop Mo'); await listening(p); await p.shot('208-small-card');
  ok(await inside('Pause') && await inside('End the conversation'), 'and afterwards');
  const deaf = await phone(browser, { reducedMotion: 'reduce' });
  await deaf.page.addInitScript(() => { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; });
  await deaf.page.goto(URL); await deaf.see('Hi, I’m Mo. Let’s move.', 60000); await onboard(deaf); await deaf.see('Start the Body Check');
  await deaf.tap('Talk to Mo'); ok(await deaf.see(/can’t turn speech into text/), 'a device that can’t hear says so'); await deaf.shot('209-deaf');
  await deaf.tap('Type instead'); ok(await deaf.page.getByLabel('Message', { exact: true }).filter({ visible: true }).waitFor().then(() => true, () => false), 'and offers to type');
}

/** The AI and the voice server as the functions hand them over, with one of the real samples as his voice. */
function servers([audio, sounds, seconds]) {
  const real = window.fetch.bind(window);
  window.asked = []; window.spoken = []; window.down = '';
  window.fetch = async (input, init) => {
    const url = String(input.url ?? input), name = /\/functions\/v1\/(coach|speak)/.exec(url)?.[1];
    if (!name) return real(input, init);
    const body = JSON.parse(init.body);
    if (window.down.includes(name)) return new Response('{"error":"failed"}', { status: 502 });
    if (body.check) return Response.json({ ready: true });
    if (name === 'speak') { window.spoken.push(body); await new Promise((d) => setTimeout(d, 150)); return Response.json({ audio, sounds, seconds }); }
    window.asked.push(body);
    const text = /weather/.test(body.question) ? 'Rainy days are my favourite. You did 999 push-ups in the rain. Do you like the sound of it?' : 'Painting a boat sounds lovely. Blue would suit it, I think. What will you call it?';
    const encode = (v) => new TextEncoder().encode(`${JSON.stringify(v)}\n`);
    return new Response(new ReadableStream({ async start(out) { for (const piece of text.match(/.{1,9}/gs)) { out.enqueue(encode({ text: piece })); await new Promise((d) => setTimeout(d, 20)); } out.enqueue(encode({ done: true })); out.close(); } }));
  };
}

async function member(browser) {
  const p = await begin(browser);
  if (!process.env.REAL) {
    const sample = /sunny: \{.*?seconds: ([\d.]+), sounds: (\[\[.*?\]\]) \}/.exec(readFileSync(join(__dirname, '../src/content/voiceSamples.ts'), 'utf8'));
    await p.page.addInitScript(servers, [readFileSync(join(__dirname, '../assets/voices/sunny.mp3')).toString('base64'), JSON.parse(sample[2]), Number(sample[1])]);
  }
  await p.page.goto(`${URL}/account`); await p.tap('Create an account instead');
  await p.fill('Email', `talk-${Date.now()}@example.com`); await p.fill('Password', 'correct-horse-battery'); await p.tap('Create account'); await p.see('Up to date');
  await p.page.goto(`${URL}/talk/settings`); await p.tap(/^With AI/, 'radio'); await p.page.waitForTimeout(800);
  ok(p.asked.some((t) => /typed or spoken/.test(t)), 'turning the AI on explains that spoken questions are sent too');
  await p.page.goto(URL); await p.tap('Talk to Mo'); ok(await p.see('Answers come from AI'), 'the first page says that answers come from AI'); await p.shot('210-welcome-ai', true);
  await p.tap('Talk to Mo');
  ok(await p.page.waitForFunction(() => window.played.length > 0, undefined, { timeout: 15000 }).then(() => true, () => false) && (await said(p)).length === 0, 'he speaks with his own voice, not with the phone’s'); await p.page.waitForTimeout(900); await p.shot('211-own-voice');
  await listening(p);
  await tell(p, 'I am painting a boat this weekend'); const t = Date.now();
  await p.page.waitForFunction(() => window.played.length > 1, undefined, { timeout: 15000 }); console.log(`       ${Date.now() - t} ms from the last word to his voice`); await p.shot('212-answer');
  if (process.env.REAL) { await listening(p); await p.shot('213-real'); return; }
  ok((await p.page.evaluate(() => window.spoken)).some((s) => s.voice === 'sunny' && s.text === 'Painting a boat sounds lovely.'), 'the first sentence is spoken while the rest is written');
  await p.page.evaluate(() => { for (const m of window.played) m.media.playbackRate = 4; }); await p.page.waitForTimeout(500);
  await p.tap('Stop Mo'); await listening(p);
  await tell(p, 'what is the weather like'); await p.page.waitForFunction(() => window.asked.length === 2); await p.page.waitForTimeout(1200);
  const [sent, spoken] = await p.page.evaluate(() => [window.asked[1], window.spoken.map((s) => s.text)]);
  ok(sent.recent[0].body === 'I am painting a boat this weekend' && sent.voice === 'sunny' && sent.facts.length > 3, 'he remembers what was said before, and knows the records');
  ok(spoken.some((s) => /Rainy days/.test(s)) && !spoken.some((s) => /nine hundred ninety-nine|999/.test(s)), 'a number that isn’t in the records is never spoken');
  const asked = await p.page.evaluate(() => window.asked.length); await p.tap('Stop Mo'); await listening(p);
  await tell(p, 'my knee hurts when I run'); await p.see(/^Speaking$/, 15000); ok(await p.page.evaluate(() => window.asked.length) === asked, 'pain is never sent to the AI');
  await p.tap('Stop Mo'); await listening(p); await p.page.evaluate(() => { window.down = 'coach speak'; });
  await tell(p, 'what should I train today'); ok(await heardFrom(p, /./) && await p.see('With your phone’s own voice'), 'without the servers he still answers, with the phone’s voice, and says so'); await p.shot('214-fallback');
}

run(async (browser) => {
  const parts = [guest, choices, small, member], part = Number(process.env.PART ?? 0);
  // Without a number, everything that needs no account.
  for (const walk of part ? [parts[part - 1]] : parts.slice(0, 3)) await walk(browser);
});
