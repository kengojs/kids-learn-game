"""Evolved pet forms on the LAN tela service (tela-workflow.md §5): drafts the second and third forms of a pet line.

  stage2: every variant in the file is an edit of the FIRST form's 128 px still (<Picture 1>), one seed each,
          so the user can pick among different looks (e.g. ranger / scout / apprentice).
  stage3: every variant is an edit of the SECOND form's draft of the same variant name: the third form keeps
          the second form's outfit and upgrades each piece (tela-workflow.md §5.3).

The prompt file is JSON (template: prompts/pet-evolution-template.json, worked example:
prompts/comfyui-rv_fox-variants.json):
  { "base": first-form id, "form2": id, "form3": id, "keep2": "...", "keep3": "...", "style": "...",
    "stage2": { variant: prompt }, "stage3": { variant: prompt } }
{keep2} / {keep3} / {style} in a prompt are replaced by those texts.

usage (PowerShell, TELA_KEY from the user's environment; log start and end on the shared folder page first):
  python tools/art-gen/gen_pet_evolution.py stage2 --file tools/art-gen/prompts/<file>.json --seed 202
  python tools/art-gen/gen_pet_evolution.py stage3 --file tools/art-gen/prompts/<file>.json --seed 204 --from-seed 202
Drafts go to tools/art-gen/out/comfyui/<form>/<variant>/draft_1024_<seed>.webp, then: comfyui_gen.py snap, monster, export.
"""
import argparse
import json
import sys
from pathlib import Path

from PIL import Image

sys.path.insert(0, str(Path(__file__).parent))
import comfyui_gen as cg  # noqa: E402

OUT = Path("tools/art-gen/out/comfyui")


def still_ref(base: str) -> Path:
    """The first form's still blown up ×6 on white, placed like comfyui_gen.py monster's reference picture."""
    ref = OUT / "monsters" / base / "ref_1024.png"
    if ref.exists():
        return ref
    still = Image.open(f"public/assets/chars/{base}.png").convert("RGBA")
    pic = Image.new("RGBA", (1024, 1024), (255, 255, 255, 255))
    pic.alpha_composite(still.resize((128 * cg.SCALE, 128 * cg.SCALE), Image.NEAREST), (cg.X0, cg.Y0))
    ref.parent.mkdir(parents=True, exist_ok=True)
    pic.convert("RGB").save(ref)
    return ref


def draft_ref(form: str, variant: str, seed: int) -> Path:
    """A second-form draft as a PNG reference for its third form."""
    src = OUT / form / variant / f"draft_1024_{seed}.webp"
    if not src.exists():
        sys.exit(f"{src}: no second-form draft for variant {variant} (run stage2 with seed {seed} first)")
    ref = src.with_name("ref_1024.png")
    Image.open(src).convert("RGB").save(ref)
    return ref


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("stage", choices=("stage2", "stage3"))
    ap.add_argument("--file", required=True, help="prompt JSON (see the module doc)")
    ap.add_argument("--seed", type=int, required=True)
    ap.add_argument("--from-seed", type=int, help="stage3: seed of the second-form drafts to start from")
    ap.add_argument("--only", help="comma list of variant names (default: all in the file)")
    a = ap.parse_args()
    spec = json.loads(Path(a.file).read_text(encoding="utf-8"))
    variants = spec[a.stage]
    if a.only:
        variants = {k: v for k, v in variants.items() if k in a.only.split(",")}
    form = spec["form2" if a.stage == "stage2" else "form3"]
    for name, text in variants.items():
        if a.stage == "stage2":
            ref = still_ref(spec["base"])
        else:
            if a.from_seed is None:
                sys.exit("stage3 needs --from-seed (the second-form drafts' seed)")
            ref = draft_ref(spec["form2"], name, a.from_seed)
        for key in ("keep2", "keep3", "style"):
            text = text.replace("{" + key + "}", spec.get(key, ""))
        png, secs = cg.tela_generate(text, 1024, a.seed, ref)
        cg.save_png(png, OUT / form / name, f"draft_1024_{a.seed}", False,
                    {"mode": "pet-" + a.stage, "id": form, "variant": name, "ref": ref.as_posix(), "prompt": text,
                     "seed": a.seed, "seconds": round(secs, 1)})
        print(f"{form} {name}: {secs:.0f}s", flush=True)


if __name__ == "__main__":
    main()
