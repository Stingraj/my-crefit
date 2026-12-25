"""Makes the five samples people hear before they choose a voice, with the same engine that speaks later.

    python make_samples.py

The words come from src/content/voices.ts. It writes assets/voices/*.mp3 and the times of their sounds.
"""
import json
import os
import re
from pathlib import Path

from speech import Kokoro

ROOT = Path(__file__).resolve().parent.parent


def main() -> None:
    source = (ROOT / "src/content/voices.ts").read_text()
    engine = Kokoro(Path(os.environ.get("MODEL_DIR", "model")))
    folder = ROOT / "assets/voices"
    folder.mkdir(parents=True, exist_ok=True)
    lines = []
    for voice in engine.voices:
        text = re.search(rf"id: '{voice}'.*?sample: '([^']+)'", source, re.S).group(1)
        speech = engine.speak(text, voice)
        (folder / f"{voice}.mp3").write_bytes(speech.mp3())
        sounds = json.dumps(speech.sounds, ensure_ascii=False, separators=(",", ":"))
        lines.append(f"  {voice}: {{ file: require('@assets/voices/{voice}.mp3'), seconds: {speech.seconds:.2f}, sounds: {sounds} }},")
        print(f"{voice}: {speech.seconds:.1f} s")
    (ROOT / "src/content/voiceSamples.ts").write_text(
        "// Made by voice-server/make_samples.py. Do not edit.\n/* eslint-disable */\nimport type { Sound } from '@/domain/mouth';\n\nimport type { VoiceId } from './voices';\n\n"
        "export const SAMPLES: Record<VoiceId, { file: number; seconds: number; sounds: Sound[] }> = {\n" + "\n".join(lines) + "\n};\n")


if __name__ == "__main__":
    main()
