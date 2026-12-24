"""Run with: python -m unittest test_voice. The tests of the real voices need the model: python get_model.py"""
import base64
import os
import re
import unittest
from pathlib import Path

import numpy as np
from starlette.testclient import TestClient

from server import app_for
from speech import RATE, Kokoro, Speech
from words import sound_out

KEY = "a-key-that-is-only-for-tests"
MODEL = Path(os.environ.get("MODEL_DIR", "model"))


class Beep:
    name, voices, languages = "beep", ("sunny",), ("en",)

    def speak(self, text, voice):
        if text == "break":
            raise RuntimeError("secret text")
        return Speech(np.sin(np.arange(RATE) / 20).astype(np.float32) * 0.3, [(0, "b"), (900, "")])


class Rules(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app_for(Beep(), KEY))

    def ask(self, key=KEY, **body):
        return self.client.post("/speak", json=body, headers={"Authorization": f"Bearer {key}"})

    def test_only_with_the_key(self):
        self.assertEqual(self.ask("wrong", text="Hi", voice="sunny").status_code, 401)
        self.assertEqual(self.client.post("/speak", json={"text": "Hi", "voice": "sunny"}).status_code, 401)

    def test_a_short_key_never_starts(self):
        with self.assertRaises(SystemExit):
            app_for(Beep(), "short")

    def test_refuses_what_it_cannot_say_well(self):
        self.assertEqual(self.ask(text="Hi", voice="someone").status_code, 400)
        self.assertEqual(self.ask(text="  ", voice="sunny").status_code, 400)
        self.assertEqual(self.ask(text="a" * 601, voice="sunny").status_code, 400)
        self.assertEqual(self.ask(voice="sunny").status_code, 400)
        self.assertEqual(self.ask(text="నమస్తే", voice="sunny", language="te").status_code, 422)

    def test_answers_with_sound_and_times(self):
        answer = self.ask(text="Hi", voice="sunny").json()
        self.assertEqual(answer["seconds"], 1)
        self.assertEqual(answer["sounds"], [[0, "b"], [900, ""]])
        self.assertGreater(len(base64.b64decode(answer["audio"])), 1000)

    def test_a_failure_tells_nothing(self):
        with self.assertLogs("voice") as logs:
            answer = self.ask(text="break", voice="sunny")
        self.assertEqual((answer.status_code, answer.json()), (500, {"error": "failed"}))
        self.assertNotIn("secret", "".join(logs.output))

    def test_unknown_words_get_sounds(self):
        for word in ("Virabhadrasana", "Matsyendrasana", "paneer", "Lakshmi", "km", "BCAA", "Deadlift"):
            self.assertTrue(sound_out(word), word)


@unittest.skipUnless((MODEL / "model.onnx").exists(), "the model isn't downloaded")
class RealVoices(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.engine = Kokoro(MODEL)

    def test_no_name_in_the_app_is_lost(self):
        content = Path(__file__).parent.parent / "src" / "content"
        names = {n for file in content.glob("*.ts") for n in re.findall(r"(?:title|name|asana): ?['\"`]([^'\"`]+)['\"`]", file.read_text("utf8"))}
        names |= {n for n in re.findall(r"\['([A-Z][^']+)'", (content / "foods.ts").read_text("utf8"))}
        self.assertGreater(len(names), 150)
        for voice in ("sunny", "coach"):
            for name in names:
                spoken = [w for w in re.split(r"[^A-Za-z]+", name) if w]
                self.assertGreaterEqual(len(self.engine.sounds_of(name, voice).split()), len([w for w in spoken if len(w) > 2]) * 0.5, name)
                for word in spoken:
                    self.assertTrue(self.engine.sounds_of(word, voice).strip(), f"{voice} can't say {word}")

    def test_the_voices_sound_different_and_equally_loud(self):
        text = "Good to see you. How are you feeling today?"
        heights, louds = {}, []
        for voice in self.engine.voices:
            wave = self.engine.speak(text, voice).wave
            spectrum = np.abs(np.fft.rfft(wave * np.hanning(len(wave))))
            heights[voice] = round(float((spectrum * np.fft.rfftfreq(len(wave), 1 / RATE)).sum() / spectrum.sum()))
            louds.append(float(np.sqrt(np.mean(wave[np.abs(wave) > 0.01] ** 2))))
        self.assertEqual(len(set(heights.values())), 5, heights)
        self.assertLess(max(louds) / min(louds), 1.35, louds)

    def test_times_run_forward_and_end_with_the_sound(self):
        for voice in self.engine.voices:
            speech = self.engine.speak("Come on! Let’s finish this one with proper form.", voice)
            times = [at for at, _ in speech.sounds]
            self.assertEqual(times, sorted(times))
            self.assertLess(times[0], 120)
            self.assertAlmostEqual(times[-1], speech.seconds * 1000, delta=2)

    def test_a_long_text_is_said_to_its_end(self):
        short = self.engine.speak("You trained three days this week and that is good.", "sunny").seconds
        long = self.engine.speak(" ".join(["You trained three days this week and that is good."] * 11), "sunny").seconds
        self.assertGreater(long, short * 8)


if __name__ == "__main__":
    unittest.main()
