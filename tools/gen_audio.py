"""Batch-generate English voice clips for a unit with Kokoro TTS.

Reads content/<unit>.json, collects every line the app speaks, renders each one
with Kokoro, and writes audio/<unit>/<slug>.mp3 plus audio/<unit>/manifest.json
(text -> file). Clips that already exist are skipped unless --force is given,
so re-running after adding a level only renders the new lines.

Usage (from the project root):
  ~/.venvs/milo-tts/Scripts/python tools/gen_audio.py app/public/content/unit1-farm.json [--force]
  (the old prototype file content/unit1-farm.json still works too)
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


def collect_lines(unit):
    """Return {text: voice_role} for every line the app will speak."""
    lines = {}
    if "speech" in unit:  # built by app/tools/build-content.mjs: every spoken line with its voice
        for item in unit["speech"]:
            lines.setdefault(item["text"].strip(), item["voice"])
        return lines

    def add(text, role="narrator"):
        text = text.strip()
        if text and text not in lines:
            lines[text] = role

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
    return lines


def slug(text):
    base = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")[:40] or "line"
    return f"{base}-{hashlib.md5(text.encode('utf-8')).hexdigest()[:6]}"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("unit_json")
    ap.add_argument("--out", default="audio")
    ap.add_argument("--force", action="store_true")
    args = ap.parse_args()

    unit_path = Path(args.unit_json)
    unit = json.loads(unit_path.read_text(encoding="utf-8"))
    out_dir = Path(args.out) / unit["id"]
    out_dir.mkdir(parents=True, exist_ok=True)
    voices = unit.get("voices", {})
    lines = collect_lines(unit)

    from kokoro import KPipeline  # imported late so --help works without the model
    # one pipeline per accent: voices starting with "b" (bf_emma, bm_george) are British English, the rest American
    pipelines = {}

    def pipeline_for(voice):
        lang = "b" if voice.startswith("b") else "a"
        if lang not in pipelines:
            pipelines[lang] = KPipeline(lang_code=lang, repo_id="hexgrad/Kokoro-82M")
        return pipelines[lang]

    manifest_path = out_dir / "manifest.json"

    def save_manifest():
        manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")

    manifest, made, skipped = {}, 0, 0
    for text, role in lines.items():
        name = slug(text) + ".mp3"
        target = out_dir / name
        if target.exists() and not args.force:
            manifest[text] = f"{args.out}/{unit['id']}/{name}"
            skipped += 1
            continue
        voice = voices.get(role, voices.get("narrator", "af_heart"))
        speed = SPEED_WORD if len(text.split()) <= 2 else SPEED_SENTENCE
        chunks = [audio.numpy() if hasattr(audio, "numpy") else np.asarray(audio)
                  for _, _, audio in pipeline_for(voice)(text, voice=voice, speed=speed)]
        if not chunks:
            print(f"!! no audio for {text!r}", file=sys.stderr)
            continue
        pad = np.zeros(int(SAMPLE_RATE * 0.08), dtype=np.float32)  # short lead-in so the first sound isn't clipped
        sf.write(target, np.concatenate([pad, *chunks, pad]), SAMPLE_RATE, format="MP3")
        manifest[text] = f"{args.out}/{unit['id']}/{name}"  # only clips that exist, so a long run can be used part-way
        made += 1
        print(f"[{role:8}] {text}  ->  {name}", flush=True)
        if made % 100 == 0:
            save_manifest()  # progress survives an interrupted run; the game picks up what is done so far

    save_manifest()
    print(f"done: {made} rendered, {skipped} reused, {len(manifest)} lines -> {manifest_path}")


if __name__ == "__main__":
    main()
