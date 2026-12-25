"""The voice server: text in, speech out. Only MOTION's own `speak` function may call it, with a shared key.

It keeps nothing: no text, no audio, no names. The log holds only how long things took.
"""
import asyncio
import base64
import hmac
import logging
import os
import time
from pathlib import Path

from starlette.applications import Starlette
from starlette.requests import Request
from starlette.responses import JSONResponse
from starlette.routing import Route

from speech import Engine, Kokoro

log = logging.getLogger("voice")
LONGEST_TEXT = 600
# More people than this at once would all wait too long. They hear their phone's own voice instead.
MOST_WAITING = 8


def app_for(engine: Engine, key: str, at_once: int = 1) -> Starlette:
    if len(key) < 24:
        raise SystemExit("Set VOICE_KEY to a random text of at least 24 characters.")
    turns = asyncio.Semaphore(at_once)
    waiting = 0

    def fail(error: str, status: int) -> JSONResponse:
        return JSONResponse({"error": error}, status_code=status)

    async def speak(request: Request) -> JSONResponse:
        nonlocal waiting
        given = request.headers.get("authorization", "")
        if not hmac.compare_digest(given.encode(), f"Bearer {key}".encode()):
            return fail("not_allowed", 401)
        try:
            body = await request.json()
            text, voice, language = body["text"], body["voice"], body.get("language", "en")
        except (ValueError, KeyError, TypeError, AttributeError):
            return fail("bad_request", 400)
        if not isinstance(text, str) or not text.strip() or len(text) > LONGEST_TEXT or voice not in engine.voices:
            return fail("bad_request", 400)
        # A language nobody tested is refused, not mispronounced.
        if language not in engine.languages:
            return fail("language", 422)
        if waiting >= MOST_WAITING:
            return fail("busy", 503)
        waiting += 1
        began = time.perf_counter()
        try:
            async with turns:
                started = time.perf_counter()
                speech = await asyncio.to_thread(engine.speak, text.strip(), voice)
                audio = await asyncio.to_thread(speech.mp3)
        except Exception as error:  # noqa: BLE001 - whatever went wrong, the phone gets an answer and falls back.
            log.error("speech failed: %s", type(error).__name__)
            return fail("failed", 500)
        finally:
            waiting -= 1
        done = time.perf_counter()
        log.info("voice=%s letters=%d speech=%.2fs waited=%.2fs made=%.2fs bytes=%d", voice, len(text), speech.seconds, started - began, done - started, len(audio))
        return JSONResponse({"audio": base64.b64encode(audio).decode(), "seconds": round(speech.seconds, 3), "sounds": speech.sounds})

    async def health(_: Request) -> JSONResponse:
        return JSONResponse({"ok": True, "engine": engine.name, "voices": engine.voices, "languages": engine.languages})

    return Starlette(routes=[Route("/speak", speak, methods=["POST"]), Route("/health", health)])


def main() -> None:
    import uvicorn
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    engine = Kokoro(Path(os.environ.get("MODEL_DIR", "model")))
    for voice in engine.voices:  # The first sentence after a start is slow, so nobody has to wait for it.
        engine.speak("Hello.", voice)
    uvicorn.run(app_for(engine, os.environ.get("VOICE_KEY", "")), host="0.0.0.0", port=int(os.environ.get("PORT", "8080")), access_log=False)


if __name__ == "__main__":
    main()
