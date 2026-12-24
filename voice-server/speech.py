"""Turns text into speech. `Engine` is all the server knows, so another voice model can take Kokoro's place, or stand next to it for another language."""
import io
import os
import threading
from dataclasses import dataclass
from pathlib import Path
from typing import Protocol

import numpy as np

from words import sound_out

RATE = 24_000


@dataclass(frozen=True)
class Speech:
    wave: np.ndarray
    # When each sound begins, in milliseconds, for Mo's mouth. The last one is silence.
    sounds: list[tuple[int, str]]

    @property
    def seconds(self) -> float:
        return len(self.wave) / RATE

    def mp3(self) -> bytes:
        import soundfile
        out = io.BytesIO()
        soundfile.write(out, self.wave, RATE, format="MP3")
        return out.getvalue()


class Engine(Protocol):
    name: str
    voices: tuple[str, ...]
    languages: tuple[str, ...]

    def speak(self, text: str, voice: str) -> Speech: ...


@dataclass(frozen=True)
class Voice:
    file: str
    speed: float
    british: bool = False


# Five different speakers, not one speaker with five names. Keep the ids equal to src/content/voices.ts.
VOICES = {
    "sunny": Voice("af_heart", 1.0),
    "hype": Voice("am_fenrir", 1.0),
    "calm": Voice("af_nicole", 0.92),
    "coach": Voice("bm_george", 0.98, british=True),
    "playful": Voice("af_bella", 1.08),
}
# The model reads at most this many sounds at once.
LONGEST = 500


class Kokoro:
    """Kokoro-82M v1.0, exported with the length of every sound. Apache-2.0. See docs/VOICE.md."""

    name = "kokoro-82m-v1.0"
    voices = tuple(VOICES)
    languages = ("en",)

    def __init__(self, folder: Path, threads: int | None = None):
        import json

        import onnxruntime as ort
        from misaki import en

        options = ort.SessionOptions()
        options.intra_op_num_threads = threads or os.cpu_count() or 1
        self.model = ort.InferenceSession(str(folder / "model.onnx"), options, providers=["CPUExecutionProvider"])
        self.inputs = [i.name for i in self.model.get_inputs()]
        self.ids: dict[str, int] = json.loads((folder / "tokenizer.json").read_text("utf8"))["model"]["vocab"]
        self.styles = {v.file: np.fromfile(folder / f"{v.file}.bin", dtype=np.float32).reshape(-1, 256) for v in VOICES.values()}
        unknown = lambda token: (sound_out(token.text), 1)
        self.read = {british: en.G2P(trf=False, british=british, fallback=unknown) for british in {v.british for v in VOICES.values()}}
        # The text reader isn't made for several threads at once.
        self.lock = threading.Lock()

    def sounds_of(self, text: str, voice: str) -> str:
        with self.lock:
            sounds, _ = self.read[VOICES[voice].british](text)
        return "".join(c for c in sounds if c in self.ids)

    def speak(self, text: str, voice: str) -> Speech:
        parts = self._fit(text, voice)
        waves, marks, start = [], [], 0.0
        for sounds in parts:
            wave, times = self._say(sounds, voice)
            waves.append(wave)
            marks += [(round(start + at), sound) for at, sound in times]
            start += len(wave) / RATE * 1000
        return Speech(np.concatenate(waves), [*marks, (round(start), "")])

    def _fit(self, text: str, voice: str) -> list[str]:
        sounds = self.sounds_of(text, voice)
        if len(sounds) <= LONGEST:
            return [sounds] if sounds.strip() else []
        words = text.split()
        if len(words) < 2:
            return [sounds[:LONGEST]]
        half = len(words) // 2
        return self._fit(" ".join(words[:half]), voice) + self._fit(" ".join(words[half:]), voice)

    def _say(self, sounds: str, voice: str) -> tuple[np.ndarray, list[tuple[float, str]]]:
        v = VOICES[voice]
        ids = [self.ids[c] for c in sounds]
        style = self.styles[v.file][min(len(ids), len(self.styles[v.file]) - 1)][None]
        values = [np.array([[0, *ids, 0]], dtype=np.int64), style, np.array([v.speed], dtype=np.float32)]
        wave, lengths = self.model.run(None, dict(zip(self.inputs, values)))[:2]
        wave, lengths = wave.reshape(-1), lengths.reshape(-1)
        starts = np.concatenate([[0.0], np.cumsum(lengths)[:-1]]) / lengths.sum() * len(wave)
        # Cut the silence at both ends, so Mo starts at once and sentences follow each other naturally.
        loud = np.flatnonzero(np.abs(wave) > 0.012 * max(1e-6, float(np.abs(wave).max())))
        first, last = (max(0, loud[0] - RATE // 40), min(len(wave), loud[-1] + RATE // 6)) if len(loud) else (0, len(wave))
        marks = [(min(max(0.0, float(at) - first), last - first) / RATE * 1000, c) for at, c in zip(starts[1:-1], sounds)]
        return even(wave[first:last]), marks


def even(wave: np.ndarray) -> np.ndarray:
    """Makes the five voices equally loud, without cutting off the loudest parts."""
    voiced = wave[np.abs(wave) > 0.01]
    if not len(voiced):
        return wave
    gain = 0.12 / float(np.sqrt(np.mean(voiced**2)))
    return (wave * min(gain, 0.95 / float(np.abs(wave).max()))).astype(np.float32)
