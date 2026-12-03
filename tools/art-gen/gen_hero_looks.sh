#!/usr/bin/env bash
# Animate our own characters with PixelLab (pixellab-workflow.md §4.4): hero looks and monsters. Each character's game
# still is first flipped to face right (unless the id ends in :noflip — a still that already faces right or the viewer),
# then every action is made from it. Prompts: tools/art-gen/prompts/pixellab-<id>-<action>.txt.
# Frames land in tools/art-gen/out/pixellab/<id>/anim/<action>/ (skipped when already there), 3 jobs at a time.
# A still already at out/pixellab/<id>/still-east.png (e.g. made with --edit-image) is used as it is.
# usage: bash tools/art-gen/gen_hero_looks.sh hero@sword hero_avatar_02 ...              (5 hero actions)
#        ACTS="idle attack hit die" bash tools/art-gen/gen_hero_looks.sh angry_bunny puddle_frog:noflip ...  (monsters)
set -u
cd "$(dirname "$0")/../.."
O=tools/art-gen/out/pixellab
ACTS=${ACTS:-"idle attack cast hit die"}
declare -A FRAMES=([idle]=8 [attack]=12 [cast]=12 [hit]=10 [die]=10)
jobs_list=()
for arg in "$@"; do
  look=${arg%%:noflip}
  mkdir -p "$O/$look"
  # flipped once: after export the game's still is already the flipped one, so never flip it again
  if [ ! -f "$O/$look/still-east.png" ]; then
    if [ "$arg" != "$look" ]; then cp "public/assets/chars/$look.png" "$O/$look/still-east.png"
    else python -c "import sys;from PIL import Image,ImageOps;ImageOps.mirror(Image.open(sys.argv[1]).convert('RGBA')).save(sys.argv[2])" \
      "public/assets/chars/$look.png" "$O/$look/still-east.png"; fi
  fi
  for act in $ACTS; do
    [ -f "$O/$look/anim/$act/east_00.png" ] && continue
    jobs_list+=("$look $act")
  done
done
run() {
  local look=$1 act=$2
  python tools/art-gen/pixellab_gen.py --animate-image "$O/$look/still-east.png" --canvas 192 \
    --anim-action "$(cat "tools/art-gen/prompts/pixellab-$look-$act.txt")" --frames "${FRAMES[$act]}" \
    --out "$O/$look/anim/$act" > "$O/$look/$act.log" 2>&1 && echo "done $look $act" || echo "FAILED $look $act (see $O/$look/$act.log)"
}
for j in "${jobs_list[@]}"; do
  while [ "$(jobs -rp | wc -l)" -ge 3 ]; do sleep 2; done
  run $j &
done
wait
echo "all done"
