"""High-detail UI art with Codex (ChatGPT image generation): icons, UI frames and backgrounds, batch 1 (2026-11-19).

usage: python gen_hd.py [ids...] [--jobs 4] [--force]
       ids are 'icon:<name>', 'equip:<id>', 'frame:<name>', 'bg:<name>', or a kind ('icon', 'equip', 'frame', 'bg')

- icons: ICONS (emoji -> picture) and the equipment (gen_items.ITEMS), finer pixels than the old 48 x 48 icons;
  every one is drawn with the approved style icon (STYLE_ICON) attached, so the set matches;
- frames: empty UI frames (wood panel, paper card, buttons, slot, tab), cut into nine-slice textures by export_hd.py;
- backgrounds: full screens (region scenery, battle field, village, world map, portrait stage).
Raw pictures go to out/hd/<kind>/<name>_raw.png; `python export_hd.py` puts them in the game. Logs in logs/hd_*.txt.
"""
import os, shutil, subprocess, sys, concurrent.futures as cf
from gen import HERE, fetch
from gen_items import ITEMS

HEAD = "Use your image generation tool to create ONE image. You do not need to save or copy it anywhere; just generate it once and reply 'done'.\n\n"

ICON = HEAD + """Draw ONE inventory / menu ICON for a cosy, bright kids' fantasy storybook RPG, in DETAILED PIXEL ART:
- small pixels: the whole picture is a fine grid of about 96 x 96 art pixels, so the icon has lots of clean detail;
- clean dark brown-purple outline, soft cel shading with 4-5 tones per colour, warm highlights, cool purple-blue shadows,
  bright friendly saturated colours, a small white shine where it is glossy;
- crisp square pixels on a strict grid, no anti-aliasing, no blur, no gradients, no text, no letters, no numbers, no watermark,
  no ground shadow;
- ONE object only, large and centred, filling about 85% of the picture; long items lie diagonally from bottom-left to top-right;
- background: one flat solid pure green colour (#00FF00) filling the whole image (do not use that green on the object);
- original design; do not copy any existing game's icon.
{ref}
Icon: {desc}
"""
REF_ICON = "The attached picture is another icon from the SAME icon set: match its pixel size, outline, shading, palette and level of detail exactly (but draw the new object).\n"
STYLE_ICON = 'out/hd/icon/coin_raw.png'  # the approved style icon (made first, without a reference)

FRAME = HEAD + """Draw ONE empty user-interface FRAME for a cosy, bright kids' fantasy storybook RPG, in DETAILED PIXEL ART
(small crisp square pixels, a fine grid, no anti-aliasing, no blur, no text, no icons, no watermark):
- seen straight on, perfectly flat and symmetrical, a clean rectangle with slightly rounded corners, centred, with green margin all round;
- the border has the SAME thickness on all four sides; the four corners match each other; the straight edges use a simple
  pattern that can be stretched or repeated; the middle is plain and empty (it will hold text);
- background around the frame: one flat solid pure green colour (#00FF00) (do not use that green on the frame);
- original design.
Frame: {desc}
"""

BG = HEAD + """Draw ONE wide landscape BACKGROUND (3:2, landscape) for a cosy, bright kids' fantasy storybook RPG, in DETAILED PIXEL ART:
- small pixels: the picture is a fine grid of about 640 pixels wide, with clean detail, like a polished modern pixel-art game;
- soft daylight, warm friendly colours, gentle cel shading, crisp square pixels, no blur, no text, no letters, no signs with writing,
  no UI, no frame, no watermark;
- NO people, NO characters, NO animals in the picture (they are added by the game);
- original design; do not copy any existing game's scene.
Scene: {desc}
"""

# emoji -> (file name, what to draw). Characters are not here (they have their own pictures).
ICONS = {
    # menu tabs and the top bar
    '🧙': ('hero', 'a blue pointed wizard hat with a gold band and little gold stars.'),
    '✨': ('sparkle', 'three sparkling golden-white four-pointed magic stars, one big and two small.'),
    '🎒': ('bag', 'a brown leather adventurer backpack with a rolled red blanket on top and a gold buckle.'),
    '🐾': ('paw', 'a cute animal paw print, pink pads on a warm brown paw.'),
    '🔨': ('hammer', "a blacksmith's hammer with a steel head and a wooden handle."),
    '📋': ('quests', 'a wooden clipboard holding a parchment quest list with a red check mark.'),
    '📚': ('books', 'a stack of three storybooks (red, blue, green) with gold trims.'),
    '🗺': ('map', 'a parchment treasure map, slightly unrolled, with a red dotted path and a red X.'),
    '🔒': ('lock', 'a closed golden padlock.'),
    '🔓': ('unlock', 'an open golden padlock.'),
    '🪙': ('coin', 'a shiny round gold coin with a star stamped on it.'),
    '📖': ('points', 'an open magic book with glowing golden pages and a green ribbon bookmark.'),
    '❤': ('heart', 'a glossy red heart.'),
    '🔷': ('mana', 'a blue diamond-shaped mana crystal with a sparkle.'),
    '🌟': ('exp', 'a glowing golden star with a soft yellow glow around it.'),
    '⭐': ('star', 'a plump yellow five-pointed star.'),
    '✅': ('check', 'a green rounded square badge with a white check mark.'),
    '❗': ('alert', 'a bold red exclamation mark with a white shine.'),
    '🔊': ('sound', 'a cream-coloured loudspeaker with blue sound waves.'),
    '🔇': ('mute', 'a cream-coloured loudspeaker with a small red cross next to it.'),
    '🔍': ('search', 'a magnifying glass with a gold rim and a wooden handle.'),
    '📅': ('calendar', 'a small desk calendar with a red top band and a gold star on the page.'),
    '🎉': ('party', 'a party popper bursting with colourful confetti and streamers.'),
    '🏆': ('trophy', 'a gold trophy cup with two handles on a wooden base.'),
    '🎁': ('chest', 'a small closed wooden treasure chest with gold trims and a lock plate.'),
    '🔄': ('refresh', 'two curved blue arrows chasing each other in a circle.'),
    '⏫': ('up', 'a green double up-arrow.'),
    '⚔': ('battle', 'two crossed steel swords with gold guards.'),
    '🛠': ('tools', 'a crossed wrench and hammer.'),
    '💬': ('talk', 'a white speech bubble with three dots.'),
    '📝': ('note', 'a paper note with a few lines and a yellow pencil.'),
    '🎯': ('target', 'a red-and-white archery target with an arrow in the middle.'),
    '💡': ('bulb', 'a glowing yellow light bulb.'),
    '⚗': ('flask', 'a round glass alchemy flask with bubbling purple liquid.'),
    '🧩': ('puzzle', 'a green jigsaw puzzle piece.'),
    '🔮': ('crystal', 'a crystal ball on a gold stand with purple swirls inside.'),
    '📜': ('scroll', 'a rolled parchment scroll tied with a red ribbon.'),
    '💫': ('dizzy', 'a yellow dizzy swirl with little stars around it.'),
    '🌀': ('swirl', 'a blue spiral swirl of wind.'),
    '📣': ('megaphone', 'a red megaphone.'),
    '📯': ('horn', 'a golden post horn.'),
    '💚': ('heal', 'a glowing green heart with a white plus sign.'),
    '🏡': ('home', 'a little cottage with a red roof, a round window and a small garden.'),
    '🔔': ('bell', 'a golden bell with a red bow on top.'),
    # items
    '🧪': ('potion_s', 'a small round glass potion bottle with red healing liquid and a cork.'),
    '🍶': ('potion_m', 'a medium glass potion bottle with bright red liquid, a cork and a little heart label.'),
    '💖': ('potion_l', 'a big heart-shaped glass bottle with pink-red potion and sparkles.'),
    '🍵': ('tea', 'a cup of green calming tea with a little leaf floating and steam.'),
    '🌈': ('rainbow', 'a glass potion bottle with rainbow-layered liquid and a gold cork.'),
    '🪨': ('forge_stone', 'a grey forge stone with glowing orange runes carved on it.'),
    '💠': ('reroll', 'a cyan many-faceted crystal with swirling light inside.'),
    '🔹': ('shard', 'a small sharp silvery-white crystal shard.'),
    '📗': ('book_green', 'a green spell book with a leaf emblem on the cover.'),
    '📘': ('book_blue', 'a blue spell book with a musical-note emblem on the cover.'),
    '📕': ('book_red', 'a red spell book with a sword emblem on the cover.'),
    '📙': ('book_orange', 'an orange spell book with a dagger emblem on the cover.'),
    '📒': ('book_yellow', 'a yellow spell book with a hammer emblem on the cover.'),
    '📓': ('book_brown', 'a dark brown spell book with an arrow emblem on the cover.'),
    '🌱': ('seed', 'a magic seed sprouting two glowing green leaves.'),
    '🪶': ('feather', 'a soft white feather with a pale yellow tip.'),
    '🦷': ('fang', 'a big white wolf fang hanging on a brown string.'),
    '🎀': ('ribbon', 'a red ribbon bow.'),
    '🥚': ('egg', 'a speckled cream egg with a warm golden glow.'),
    '🍯': ('gourd', 'a green bottle gourd flask with a red cord tied round its waist and a cork.'),
    '⏳': ('hourglass', 'an hourglass with a wooden frame and light blue sand.'),
    '💎': ('evo_stone', 'a glowing purple-pink faceted gemstone with little sparkles.'),
    '💧': ('water', 'a big shiny blue water droplet.'),
    '🧁': ('cake', 'a cupcake with pink frosting and a red cherry on top.'),
    '🥛': ('milk', 'a glass bottle of milk with a blue cap.'),
    '🔑': ('key', 'an ornate golden key.'),
    '🧺': ('basket', 'a wicker picnic basket with a red-and-white checked cloth.'),
    '🌰': ('acorn', 'a brown acorn with a textured cap.'),
    # skills and elements
    '🪄': ('wand', 'a magic wand with a golden star tip and sparkles.'),
    '🔥': ('fire', 'a bright orange-red fireball flame.'),
    '🛡': ('shield', 'a sturdy round shield made of grey stone blocks with a wooden rim.'),
    '⚡': ('thunder', 'a yellow lightning bolt.'),
    '💥': ('burst', 'a red-orange explosion burst.'),
    '🌊': ('wave', 'a curling blue ocean wave with white foam.'),
    '🌪': ('wind', 'a pale green-white whirlwind tornado.'),
    '🌿': ('vine', 'curling green vines with leaves.'),
    '🎵': ('music', 'a pair of golden musical notes.'),
    '🍃': ('leaves', 'two green leaves blowing in the wind.'),
    '🌸': ('blossom', 'a pink cherry blossom flower.'),
    '🫧': ('bubbles', 'a cluster of shiny blue soap bubbles.'),
    '🌫': ('mist', 'a soft grey-blue mist cloud.'),
    '🧱': ('bricks', 'a small wall of red bricks.'),
    '🗡': ('dagger', 'a short steel dagger with a gold guard.'),
    '🏹': ('bow', 'a wooden bow with an arrow.'),
    '🌑': ('dark', 'a dark purple orb of shadow magic with a faint violet glow.'),
    '⚪': ('none', 'a plain smooth pearl-white round orb.'),
    # explore objects (batch 2): things to tap in the explore scenes
    '🌳': ('tree', 'a round leafy green tree with a brown trunk.'),
    '🐦': ('bird', 'a small round blue bird with an orange beak, sitting.'),
    '🐰': ('rabbit', 'a small white rabbit with pink inner ears, sitting.'),
    '🍄': ('mushroom', 'a red toadstool mushroom with white spots.'),
    '🪧': ('signpost', 'a wooden signpost with a blank wooden board on a post (no writing).'),
    '🌻': ('sunflower', 'a yellow sunflower with a green stem and two leaves.'),
    '🌹': ('rose', 'a red rose with a green stem and leaves.'),
    '🌼': ('daisy', 'a small yellow daisy flower with a green stem.'),
    '🏠': ('house', 'a small cosy cottage with a red tiled roof, a wooden door, two windows and a chimney.'),
    '👓': ('glasses', 'a pair of round reading glasses with thin gold frames.'),
    '🍎': ('apple', 'a shiny red apple with a green leaf.'),
    '🕰': ('clock', 'a wooden mantel clock with a round white face.'),
    '🪟': ('window', 'a wooden window with four glass panes and little curtains, seen from inside.'),
    '🛏': ('bed', 'a small wooden bed with a patchwork quilt and a white pillow, seen from the side.'),
    '👒': ('sunhat', 'a straw sun hat with a red ribbon and a small flower.'),
    '🧸': ('teddy', 'a brown teddy bear sitting.'),
    '🚪': ('door', 'a wooden arched door with iron hinges and a round brass knob.'),
    '🍰': ('cake_slice', 'a slice of strawberry cream cake on a small plate.'),
    '🍲': ('stew_pot', 'a black iron cooking pot with soup, a little steam.'),
    '🥣': ('bowl', 'a wooden bowl with a spoon in it.'),
    '🍞': ('bread', 'a golden loaf of bread.'),
    '🐄': ('cow', 'a cute white cow with brown patches, standing, side view.'),
    '👟': ('shoes', 'a pair of brown leather shoes.'),
    '☀': ('sun', 'a bright yellow sun with short rays (no face).'),
    '☁': ('cloud', 'a fluffy white cloud.'),
    '🏰': ('castle', 'a tall grey stone castle with towers, blue roofs and flags, standing on a cloud.'),
    '🐑': ('sheep', 'a fluffy white sheep, standing, side view.'),
    '👜': ('sack', 'a small brown cloth money bag tied with a string.'),
    '🍽': ('table', 'a sturdy wooden table with four legs.'),
    '🥄': ('spoon', 'a big wooden spoon.'),
    '🪜': ('ladder', 'a wooden ladder.'),
    '🎶': ('harp', 'a small golden harp with sparkling strings.'),
}

FRAMES = {
    'panel': 'a big window frame: a thick warm brown wooden border with wood grain, darker outline, little gold corner caps, around a light cream parchment-paper centre.',
    'card': 'a small card: a thin warm brown wooden border with a dark outline around a light cream paper centre, gently rounded corners.',
    'btn_gold': 'a wide game button in the same style as a wooden-framed paper button, but golden: a warm brown wooden border with wood grain and a dark outline around a bright golden-yellow middle, a light shine along the top inside edge and a darker orange lip along the bottom inside edge.',
    'btn_cream': 'a wide game button: a cream paper button with a warm brown wooden border, a light shine along the top and a darker lip along the bottom, plain cream middle.',
    'slot': 'a square inventory slot: a sunken tan parchment square with a darker inner shadow along the top and left and a thin brown wooden rim.',
}

BGS = {
    'portrait': 'a cosy little stage for a hero portrait: the inside of a warm wooden magic study, a round window with soft daylight, bookshelves with colourful books, a potted plant, a star-patterned rug on a wooden floor; the middle is open and simple so a character can stand in front.',
    'world': 'a storybook world map seen from above on parchment: rolling green meadows with a red-roofed village, a forest, farmland with three little houses (straw, sticks, bricks), and a giant beanstalk rising into clouds with a castle; winding dotted paths connect them; soft painted edges.',
    # 小红帽 (xinxin_meadow): flower meadow at the forest edge, grandma's cottage
    'xinxin_meadow_scenery': "a sunny flower meadow at the edge of a friendly forest: blue sky with a few soft clouds at the top, distant green hills, a little cottage with a red roof far away, the lower 40% is open grass with small flowers and a dirt path.",
    'xinxin_meadow_battle': 'a battle field in a flower meadow: forest trees along the top and sides, the whole lower 60% is a wide open flat clearing of short grass with a few flowers, small stones and a dirt patch, viewed from slightly above.',
    'xinxin_meadow_village': 'a little fairy-tale village seen from slightly above: a row of four cottages with coloured roofs (orange, green, red, blue) across the upper middle, trees and hills behind them along the top, dirt paths crossing a wide open grassy square that fills the lower half, a small pond in the bottom-left corner, flower beds and fences along the edges.',
    # 三只小猪 (three_pigs): farmland, straw, sticks and brick houses
    'three_pigs_scenery': 'a sunny countryside farm: blue sky with soft clouds at the top, golden wheat fields and a windmill far away, a straw hut, a stick hut and a brick house in the distance, the lower 40% is open grass with a dirt road.',
    'three_pigs_battle': 'a battle field on a farm: hay bales, wooden fences and a few trees along the top and sides, the whole lower 60% is a wide open flat field of short grass and dirt, viewed from slightly above.',
    'three_pigs_village': 'a little farm village seen from slightly above: across the upper middle a straw hut, a hut of sticks, a red brick house and a barn, hay bales and trees behind them along the top, dirt paths crossing a wide open grassy yard that fills the lower half, a vegetable patch and a wooden fence along the edges.',
    # 杰克与魔豆 (jack_beanstalk): poor farm, giant beanstalk, cloud kingdom
    'jack_beanstalk_scenery': 'a farm valley with a giant green beanstalk rising up into the clouds, a castle faintly on the clouds high above, blue sky at the top, the lower 40% is open grass with a dirt path.',
    'jack_beanstalk_battle': 'a battle field at the foot of a giant beanstalk: huge curling green bean vines and leaves along the top and sides, the whole lower 60% is a wide open flat field of short grass and dirt, viewed from slightly above.',
    'jack_beanstalk_village': 'a small farm village seen from slightly above: across the upper middle a row of four cottages (orange, green, red and blue roofs), a giant beanstalk rising behind them, trees along the top, dirt paths crossing a wide open grassy square that fills the lower half, a small pond in the bottom-left corner, market baskets and fences along the edges.',
}

# batch 2: one picture per story chapter (story_<region>_<knot>) and the explore places, EMPTY of the things to tap
# (ex_<region>_<explore id>; the game puts those on top). Characters are never drawn.
STORY = {
    'story_xinxin_meadow_ch1': 'a cosy village lane at the edge of a flower meadow in the morning, a little cottage with a red roof and a garden gate, a path leading away.',
    'story_xinxin_meadow_ch2': 'a sunny path through a flower meadow leading towards the edge of a big green forest, a few birch trees.',
    'story_xinxin_meadow_ch3': 'a winding path deep in a big old forest, tall trees with mossy roots, dappled light through the leaves, a little mysterious but not scary.',
    'story_xinxin_meadow_ch4': "grandma's little cottage in a forest clearing in the late afternoon: thatched roof, round windows, a front door with a step, flower pots.",
    'story_xinxin_meadow_ch5': "inside grandma's cosy cottage at sunset: a table with a cake and teacups, a rocking chair, a fireplace, warm light through the window.",
    'story_three_pigs_p1': 'a farmhouse yard in the morning: a little farmhouse with a red door, a fence with an open gate, a dirt road leading out into the countryside.',
    'story_three_pigs_p2': 'a little house made of straw standing in a golden wheat field under a blue sky.',
    'story_three_pigs_p3': 'a little house made of wooden sticks and branches at the edge of a woods, piles of sticks beside it.',
    'story_three_pigs_p4': 'a strong red brick house with a chimney on a green hill, a stone path to its door, evening light.',
    'story_three_pigs_p5': 'inside a cosy brick house: a warm fireplace with a cooking pot, a wooden table set for a celebration, garlands on the wall.',
    'story_jack_beanstalk_j1': 'a small, old, poor farmhouse on a grey morning: patched roof, an empty barn, a dry field, an empty milk pail.',
    'story_jack_beanstalk_j2': 'a busy village market square: stalls with striped awnings selling bread, apples and hats, bunting flags, a well in the middle (no people).',
    'story_jack_beanstalk_j3': 'a little farmhouse yard at dawn where a giant green beanstalk has grown overnight, twisting up past the clouds.',
    'story_jack_beanstalk_j4': 'high up among huge green beanstalk leaves, looking down at a tiny farm and fields far below, clouds around.',
    'story_jack_beanstalk_j5': 'a soft white road made of clouds in the sky, leading to a giant grey castle far away, golden sunlight.',
    'story_jack_beanstalk_j6': "an enormous giant's kitchen seen from a child's height: gigantic table legs, huge pots and a huge oven, a giant spoon on the floor.",
    'story_jack_beanstalk_j7': 'a little farmhouse at sunset with the giant beanstalk behind it, a small empty money bag on the doorstep.',
    'story_jack_beanstalk_j8': "a giant's great hall: an enormous wooden table, a huge fireplace, tall windows, a big straw nest basket on the table.",
    'story_jack_beanstalk_j9': 'a small tower room in a giant castle at night: moonlight through an arched window, a small round table with a velvet cloth, stairs going down.',
    'story_jack_beanstalk_j10': 'a happy green farm on a sunny day: a fixed-up farmhouse, fields full of vegetables, a big tree stump where the beanstalk was, a rainbow in the sky.',
}
EXPLORE = {
    'ex_xinxin_meadow_crossroads': 'an open forest clearing where several dirt paths cross, trees around the edges, grass and a few bushes; the middle is open ground.',
    'ex_xinxin_meadow_grandma_door': 'a quiet meadow in front of a forest, open grass and a dirt path, a few bushes at the sides; nothing in the middle.',
    'ex_xinxin_meadow_grandma_room': 'an empty cosy cottage room seen from the front: a wall with flowered wallpaper in the upper half, a wooden floor in the lower half, a round rug; no furniture.',
    'ex_jack_beanstalk_jack_kitchen': 'an empty small old farmhouse kitchen seen from the front: plain wooden walls with a shelf in the upper half, worn wooden floorboards in the lower half; no furniture.',
    'ex_jack_beanstalk_village_market': 'a village market street seen from the front: market stall awnings and houses along the back, a wide cobblestone square in the lower 60%, empty.',
    'ex_jack_beanstalk_beanstalk_foot': 'a farm field with soft grass and a dirt patch, blue sky with a few clouds at the top, a fence far back; the middle is open.',
    'ex_jack_beanstalk_cloud_road': 'a land of soft white clouds in a blue sky: a fluffy cloud ground in the lower half, golden light; open and empty.',
    'ex_jack_beanstalk_castle_gate': 'the foot of a giant grey stone castle wall seen from the ground, huge stones along the top, a cloud and stone path in the lower half; no door.',
    'ex_jack_beanstalk_jack_yard': 'a small farm yard: grass and a dirt patch in the lower half, a wooden fence and fields along the back, blue sky; open middle.',
    'ex_jack_beanstalk_giant_hall': "an empty giant's stone hall seen from the front: huge stone walls with tapestries in the upper half, a big stone floor in the lower half; no furniture.",
    'ex_jack_beanstalk_harp_room': 'an empty small tower room seen from the front: round stone walls with an arched window glow in the upper half, a wooden floor with a rug in the lower half; no furniture.',
}
# the 5-second "tale finished" animation after a region's last chapter (Clear scene): clear_<region>
CLEAR = {
    'clear_xinxin_meadow': "a joyful sunny ending scene in front of grandma's little thatched cottage at the edge of the forest: a big soft rainbow across a bright blue sky, flower garlands on the cottage, colourful flowers everywhere, a dirt path leading back into the forest on the right; the lower 45% is open flat grass so characters can stand there.",
}
# cutscene stages (GDD §10.8): wide panoramas the camera pans across while the characters act on them (stage_<region>_<name>).
# export_hd.py cuts a 2.4 : 1 band out of the middle, which the game shows 1.5 screens wide, so everything that matters
# sits in that band and the ground the characters walk on runs right across its lower part.
STAGE_NOTE = (' Compose it as a WIDE PANORAMA strip read from left to right: the top 20% of the picture is only plain sky or'
              ' leaves and the bottom 15% only plain ground (both get cut off); a flat, open walkable ground strip runs across the'
              ' whole width in the lower third, so little characters can walk along it from the far left to the far right.')
STAGES = {
    'stage_xinxin_meadow_forest': 'a dirt path through a big old friendly forest, running from left to right: on the LEFT the path comes in from a sunny flower meadow at the forest edge; in the MIDDLE one huge thick oak tree right beside the path (big enough for someone to hide behind) and, a little off the path, a bright patch of colourful wild flowers; on the RIGHT the path goes on deeper into taller, darker trees towards a far-away clearing.' + STAGE_NOTE,
    'stage_xinxin_meadow_cottage_room': "the inside of grandma's cosy little cottage seen from the front, one long room from left to right, dim evening light: on the LEFT an open wooden front door with a doormat; in the MIDDLE a wooden bed with a patchwork quilt and a big pillow under a small window; on the RIGHT a tall closed BLUE wooden wardrobe (closet) with two doors and a round knob; wooden floorboards run along the whole bottom." + STAGE_NOTE,
    'stage_xinxin_meadow_home_lane': "a cosy village lane at the edge of a flower meadow in the morning, from left to right: on the LEFT a little cottage with a red roof, a front door and a garden gate with flowers; in the MIDDLE a dirt lane with a wooden fence and a mailbox; on the RIGHT the lane leads away past a few birch trees towards green hills." + STAGE_NOTE,
    'stage_xinxin_meadow_meadow_path': 'a sunny dirt path through a wide flower meadow, from left to right: on the LEFT tall grass and a few rocks; in the MIDDLE a small wooden footbridge over a little stream and patches of colourful flowers; on the RIGHT the path reaches the edge of a big green forest with birch trees.' + STAGE_NOTE,
    # 三只小猪 (three_pigs)
    'stage_three_pigs_farm_road': 'a farmhouse yard in the morning, from left to right: on the LEFT a little farmhouse with a red door and a flower box; in the MIDDLE a wooden fence with an open gate and a well; on the RIGHT a dirt road that splits at a wooden signpost with three blank arrow boards (no writing) leading into the countryside.' + STAGE_NOTE,
    'stage_three_pigs_straw_house': 'a golden wheat field under a blue sky, from left to right: on the LEFT tall wheat and a scarecrow; in the MIDDLE a small round house made of straw with a little door and a window; on the RIGHT a dirt path going off past hay bales towards a far-away woods.' + STAGE_NOTE,
    'stage_three_pigs_stick_house': 'the edge of a woods in the afternoon, from left to right: on the LEFT a dirt path coming out of a wheat field; in the MIDDLE a small house made of wooden sticks and branches with a stick door, piles of sticks beside it; on the RIGHT darker trees of a woods and a path into them.' + STAGE_NOTE,
    'stage_three_pigs_brick_house': 'a green hill in the evening light, from left to right: on the LEFT an apple tree full of red apples; in the MIDDLE a strong red brick house with a tall chimney, a wooden door and a stone path; on the RIGHT a low stone wall and a view of fields below.' + STAGE_NOTE,
    'stage_three_pigs_brick_room': 'inside a cosy red brick house seen from the front, one long room from left to right: on the LEFT a wooden front door and a coat hook; in the MIDDLE a big brick fireplace with a large black cooking pot hanging over it; on the RIGHT a wooden table set for a party with garlands on the wall; wooden floorboards along the whole bottom.' + STAGE_NOTE,
    # 杰克与魔豆 (jack_beanstalk)
    'stage_jack_beanstalk_poor_farm': 'a small, old, poor farm on a grey morning, from left to right: on the LEFT a little farmhouse with a patched roof and a door; in the MIDDLE a dry vegetable patch, an empty milk pail and a wooden fence; on the RIGHT an empty old barn and a dirt road leading away to the village.' + STAGE_NOTE,
    'stage_jack_beanstalk_market': 'a busy village market street with no people, from left to right: on the LEFT a bread stall with a striped awning and loaves; in the MIDDLE a stone well and bunting flags across the street; on the RIGHT an apple stall and a hat stall, and an old bench under a tree; cobblestones along the bottom.' + STAGE_NOTE,
    'stage_jack_beanstalk_beanstalk_yard': 'a little farmhouse yard at dawn, from left to right: on the LEFT the farmhouse door and a small window; in the MIDDLE a GIANT green beanstalk with huge leaves and curling vines growing out of the ground and up out of the top of the picture; on the RIGHT a fence, a field and the sunrise.' + STAGE_NOTE,
    'stage_jack_beanstalk_beanstalk_climb': 'high up in the sky on a giant beanstalk, from left to right: huge green bean leaves form a long wide flat leafy ledge to walk on across the whole lower part; on the LEFT the thick green stalk going up; in the MIDDLE soft clouds and, far below through a gap, tiny fields and a tiny farm; on the RIGHT more leaves and clouds.' + STAGE_NOTE,
    'stage_jack_beanstalk_cloud_road': 'a soft white road made of fluffy clouds high in the sky, golden sunlight, from left to right: on the LEFT the top of a green beanstalk poking out of the clouds; in the MIDDLE a lost little cloud-white field with a few rainbow sparkles; on the RIGHT a giant grey stone castle far away with a huge gate.' + STAGE_NOTE,
    'stage_jack_beanstalk_giant_kitchen': "an enormous giant's kitchen seen from a child's height, from left to right: on the LEFT a huge wooden cupboard with its door a little open; in the MIDDLE a gigantic oven and giant table legs; on the RIGHT huge pots and a giant spoon lying on the stone floor; everything is giant-sized." + STAGE_NOTE,
    'stage_jack_beanstalk_giant_hall': "a giant's great hall seen from a child's height, from left to right: on the LEFT a huge fireplace; in the MIDDLE enormous table legs and a giant wooden chair with a big straw nest basket visible on the table edge above; on the RIGHT tall windows and a small side door; a big stone floor along the bottom." + STAGE_NOTE,
    'stage_jack_beanstalk_harp_room': 'a small tower room in a giant castle at night, from left to right: on the LEFT stone stairs going down; in the MIDDLE a small round table with a velvet cloth under moonlight from an arched window; on the RIGHT a shelf with a big brass alarm bell; wooden floor with a rug along the bottom.' + STAGE_NOTE,
    'stage_jack_beanstalk_happy_farm': 'a happy green farm on a sunny day, from left to right: on the LEFT a fixed-up farmhouse with a new roof and flower boxes; in the MIDDLE fields full of vegetables and a big tree stump where a giant beanstalk was; on the RIGHT a barn with an open door and a rainbow in the sky.' + STAGE_NOTE,
    'stage_xinxin_meadow_village_green':'the grassy green of a little fairy-tale village on a sunny morning, from left to right: on the LEFT the corner of a cottage with a red roof and a flower bed; in the MIDDLE an old wide tree stump and a low wooden fence; on the RIGHT a small gentle grassy hill with a few daisies and a view of meadows and soft clouds beyond.' + STAGE_NOTE,
}
BGS.update(STORY); BGS.update(EXPLORE); BGS.update(CLEAR); BGS.update(STAGES)

JOBS = {}
for e, (name, desc) in ICONS.items():
    JOBS['icon:' + name] = ('icon', name, ICON.format(ref='' if name == 'coin' else REF_ICON, desc=desc), None if name == 'coin' else STYLE_ICON)
for iid, desc in ITEMS.items():
    JOBS['equip:' + iid] = ('equip', iid, ICON.format(ref=REF_ICON, desc=desc), STYLE_ICON)
for name, desc in FRAMES.items():
    JOBS['frame:' + name] = ('frame', name, FRAME.format(desc=desc), None)
for name, desc in BGS.items():
    JOBS['bg:' + name] = ('bg', name, BG.format(desc=desc), None)


def raw_path(kind, name):
    return os.path.join(HERE, 'out', 'hd', kind, f'{name}_raw.png')


def run(jid, force=False):
    kind, name, prompt, ref = JOBS[jid]
    raw = raw_path(kind, name)
    lid = 'hd_' + kind + '_' + name
    if force or not os.path.exists(raw):
        cmd = [shutil.which('codex') or 'codex', 'exec', '--skip-git-repo-check', '-s', 'workspace-write']
        if ref: cmd += ['-i', ref]
        with open(os.path.join(HERE, 'logs', lid + '.txt'), 'w', encoding='utf-8') as log:
            try:
                subprocess.run(cmd + ['-'], cwd=HERE, input=prompt.encode('utf-8'), stdout=log, stderr=subprocess.STDOUT, timeout=900)
            except subprocess.TimeoutExpired:
                pass
        fetch(lid, raw)
    return jid, 'ok' if os.path.exists(raw) else 'NO IMAGE'


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    jobs = int(sys.argv[sys.argv.index('--jobs') + 1]) if '--jobs' in sys.argv else 4
    if '--jobs' in sys.argv: args.remove(str(jobs))
    os.makedirs(os.path.join(HERE, 'logs'), exist_ok=True)
    for k in ('icon', 'equip', 'frame', 'bg'): os.makedirs(os.path.join(HERE, 'out', 'hd', k), exist_ok=True)
    ids = []
    for a in args or list(JOBS):
        ids += [j for j in JOBS if j.split(':')[0] == a] if ':' not in a else [a]
    with cf.ThreadPoolExecutor(jobs) as ex:
        for jid, msg in ex.map(lambda j: run(j, '--force' in sys.argv), ids):
            print(jid, '-', msg, flush=True)
