"""Batch-generate English voice clips with Kokoro TTS (American voices).

Reads a speech list (the game's public/content/speech.json, built by tools/content/build-content.mjs), renders
each (line, voice) pair with Kokoro, and writes audio/<id>/<file>.mp3 plus audio/<id>/manifest.json (key -> file).

Keys: a line in the narrator voice is keyed by its text; a line in any other voice (a story character) by
"<voice>:<text>", so the same English said by two characters is recorded in each one's voice
(src/core/audio.ts `voiced`). Clips that already exist are skipped unless --force is given, so re-running after
adding lines only renders the new ones; --prune deletes clips no longer in the list.

Usage (from the project root):
  ~/.venvs/milo-tts/Scripts/python tools/gen_audio.py public/content/speech.json --out public/audio [--prune] [--force]
  (old unit files such as prototypes/milo-farm/app/public/content/unit1-farm.json still work)
(The environment lives at a short path because Windows refuses to load some
 DLLs from deeply nested folders.)
"""
import argparse
import hashlib
import json
import re
import sys
from pathlib import Path

import numpy as np
import soundfile as sf

SAMPLE_RATE = 24000
# Kids hear single words slower than full sentences.
SPEED_WORD = 0.8
SPEED_SENTENCE = 0.9
# big, slow voices (giants, monsters) a little slower still
VOICE_SPEED = {"am_onyx": 0.85, "am_fenrir": 0.88, "am_santa": 0.85}
VOICE_NAME = re.compile(r"^[ab][fm]_[a-z]+$")


def collect_lines(unit):
    """Return [(text, voice)] for every line the app will speak (each pair once, in order)."""
    voices = unit.get("voices", {})
    narrator = unit.get("narrator") or voices.get("narrator", "af_heart")
    seen, lines = set(), []

    def add(text, voice=None):
        text = text.strip()
        voice = voice or narrator
        if not VOICE_NAME.match(voice):  # an old-style role name ("narrator", "wolf") -> its voice
            voice = voices.get(voice, narrator)
        if text and (text, voice) not in seen:
            seen.add((text, voice))
            lines.append((text, voice))

    if "speech" in unit:  # built by build-content.mjs: every spoken line with its voice
        for item in unit["speech"]:
            add(item["text"], item["voice"])
        return lines, narrator

    for key, w in unit["words"].items():
        add(key)
        add(w["sound"])
        add(w["intro"])
    for text in unit.get("uiSpeech", []):
        add(text)
    boss = unit.get("boss")
    if boss:
        for text in boss["lines"].values():
            add(text)
        for pet in unit.get("pets", []):
            add(f"Go, {pet['name']}!")
    for level in unit["levels"]:
        for step in level["steps"]:
            t = step["type"]
            if t in ("story", "speak"):
                add(step["en"])
            elif t == "order":
                add(" ".join(step["words"]))
            elif t == "dialog":
                for turn in step["turns"]:
                    add(turn["ask"], step.get("voice", "narrator"))
                    add(turn["answer"])
    return lines, narrator


def slug(text):
    base = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")[:40] or "line"
    return f"{base}-{hashlib.md5(text.encode('utf-8')).hexdigest()[:6]}"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("unit_json")
    ap.add_argument("--out", default="audio")
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--prune", action="store_true", help="delete .mp3 files in the folder that the list no longer uses")
    args = ap.parse_args()

    unit_path = Path(args.unit_json)
    unit = json.loads(unit_path.read_text(encoding="utf-8"))
    out_dir = Path(args.out) / unit["id"]
    out_dir.mkdir(parents=True, exist_ok=True)
    lines, narrator = collect_lines(unit)

    from kokoro import KPipeline  # imported late so --help works without the model
    # one pipeline per accent: voices starting with "b" are British English, the rest American
    pipelines = {}

    def pipeline_for(voice):
        lang = "b" if voice.startswith("b") else "a"
        if lang not in pipelines:
            pipelines[lang] = KPipeline(lang_code=lang, repo_id="hexgrad/Kokoro-82M")
        return pipelines[lang]

    manifest_path = out_dir / "manifest.json"
    # the URL prefix the manifest has always used (the game only reads the file name)
    prefix = f"{args.out}/{unit['id']}"

    def save_manifest():
        manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")

    manifest, made, skipped = {}, 0, 0
    for text, voice in lines:
        key, name = (text, slug(text) + ".mp3") if voice == narrator else (f"{voice}:{text}", f"{voice}-{slug(text)}.mp3")
        target = out_dir / name
        if target.exists() and not args.force:
            manifest[key] = f"{prefix}/{name}"
            skipped += 1
            continue
        speed = SPEED_WORD if len(text.split()) <= 2 else SPEED_SENTENCE
        speed = min(speed, VOICE_SPEED.get(voice, speed))
        chunks = [audio.numpy() if hasattr(audio, "numpy") else np.asarray(audio)
                  for _, _, audio in pipeline_for(voice)(text, voice=voice, speed=speed)]
        if not chunks:
            print(f"!! no audio for {text!r}", file=sys.stderr)
            continue
        pad = np.zeros(int(SAMPLE_RATE * 0.08), dtype=np.float32)  # short lead-in so the first sound isn't clipped
        sf.write(target, np.concatenate([pad, *chunks, pad]), SAMPLE_RATE, format="MP3")
        manifest[key] = f"{prefix}/{name}"  # only clips that exist, so a long run can be used part-way
        made += 1
        print(f"[{voice:10}] {text}  ->  {name}", flush=True)
        if made % 100 == 0:
            save_manifest()  # progress survives an interrupted run; the game picks up what is done so far

    save_manifest()
    pruned = 0
    if args.prune:
        used = {Path(f).name for f in manifest.values()}
        for f in out_dir.glob("*.mp3"):
            if f.name not in used:
                f.unlink()
                pruned += 1
    print(f"done: {made} rendered, {skipped} reused, {pruned} pruned, {len(manifest)} lines -> {manifest_path}")


if __name__ == "__main__":
    main()
