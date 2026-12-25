"""Downloads exactly the model files that were tested, and checks them. Run once, when the server is built."""
import hashlib
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

HOME = "https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX-timestamped/resolve/dd4401a9add81ac692d20e240d22ec9dda82cc29/"
FILES = {
    "onnx/model.onnx": "651ea8291843a92276a4a003581a215cb07d15e47dde6fcfb1b768f9a1682054",
    "tokenizer.json": "77a02c8e164413299b4b4c403b14f8e0e1c1b727db4d46a09d6327b861060a34",
    "voices/af_heart.bin": "d583ccff3cdca2f7fae535cb998ac07e9fcb90f09737b9a41fa2734ec44a8f0b",
    "voices/am_fenrir.bin": "c27989f741f7ee34d273a39d8a595cc0837d35f5ced9a29b7cc162614616df43",
    "voices/af_nicole.bin": "cd2191ab31b914ed7b318416b0e4440fdf392ddad9106a060819aa600a64f59a",
    "voices/bm_george.bin": "c4b235a4c1f2cd3b939fed08b899ce9385638b763f7b73a59616c4fc9bd6c9bc",
    "voices/af_bella.bin": "f69d836209b78eb8c66e75e3cda491e26ea838a3674257e9d4e5703cbaf55c8b",
}


def fetch(address: str, target: Path) -> None:
    """Hugging Face sometimes asks to come back later. Then this waits, up to five times."""
    for wait in (5, 15, 30, 60, 120, None):
        try:
            with urllib.request.urlopen(address, timeout=60) as source, target.open("wb") as out:
                while block := source.read(1 << 20):
                    out.write(block)
            return
        except (urllib.error.URLError, TimeoutError, ConnectionError) as error:
            code = getattr(error, "code", None)
            if wait is None or (code is not None and code != 429 and code < 500):
                target.unlink(missing_ok=True)
                raise
            asked = str(error.headers.get("Retry-After", "")) if isinstance(error, urllib.error.HTTPError) else ""
            pause = min(int(asked), 300) if asked.isdigit() else wait
            print(f"{target.name}: {error}. Trying again in {pause} seconds.", flush=True)
            time.sleep(pause)


def main(folder: Path) -> None:
    folder.mkdir(parents=True, exist_ok=True)
    for path, wanted in FILES.items():
        target = folder / Path(path).name
        if not target.exists():
            fetch(HOME + path, target)
        found = hashlib.sha256(target.read_bytes()).hexdigest()
        if found != wanted:
            target.unlink()
            sys.exit(f"{path} is not the file that was tested: {found}")
        print(target.name, "is complete")


if __name__ == "__main__":
    main(Path(sys.argv[1] if len(sys.argv) > 1 else "model"))
