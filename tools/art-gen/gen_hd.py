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
    # 木偶奇遇记 explore objects
    '🍬': ('sweet', 'a wrapped striped candy sweet.'),
    '🐌': ('snail', 'a small snail with a brown spiral shell.'),
    '⛵': ('sailboat', 'a small wooden sailboat with a white sail.'),
    '🐚': ('shell', 'a pink spiral sea shell.'),
    '🎩': ('old_hat', 'an old black hat with a soft brim.'),
    '🍾': ('bottle', 'a green glass bottle with a cork.'),
    '👂': ('donkey_ears', 'two long grey furry donkey ears.'),
    # 绿野仙踪 explore objects and story props
    '🌪️': ('tornado', 'a grey swirling tornado funnel.'),
    '❤️': ('red_heart', 'a shiny red heart.'),
    '🦶': ('foot', 'a cartoon foot.'),
    '🤴': ('king', 'a little king with a crown and a red cape.'),
    '🛢️': ('oil_can', 'a small tin oil can with a long thin spout.'),
    '🟨': ('yellow_brick', 'one yellow brick.'),
    '🐒': ('monkey', 'a small brown monkey.'),
    '🧠': ('brain', 'a cute pink cartoon brain.'),
    '👑': ('crown', 'a golden crown with jewels.'),
    '🦵': ('leg', 'a cartoon leg.'),
    '🎈': ('balloon', 'a big round hot-air balloon with a basket.'),
    '🪴': ('pot_plant', 'a green plant in a clay pot.'),
    '🐶': ('little_dog', 'a small black long-haired dog.'),
    '👠': ('silver_shoe', 'one shining silver shoe.'),
    '👶': ('baby', 'a happy baby.'),
    '🧑‍🌾': ('farmer', 'a farmer with a straw hat and a pitchfork.'),
    '🌧️': ('rain_cloud', 'a grey cloud with rain drops.'),
    '🌬️': ('wind_puff', 'a blowing wind face cloud.'),
    # 后羿射日 explore objects
    '🥤': ('clay_cup', 'a small brown clay cup of water.'),
    '🪭': ('hand_fan', 'an open round paper hand fan with a red flower painted on it.'),
    '🐅': ('tiger', 'a friendly orange tiger sitting.'),
    '⛰️': ('mountain', 'a tall rocky mountain with a snowy top.'),
    '🏞️': ('river', 'a small blue river winding between green banks.'),
    '🌅': ('sunset', 'a big orange sun going down behind a hill.'),
    '🌕': ('full_moon', 'a big round glowing yellow full moon.'),
    '🐇': ('rabbit', 'a small white rabbit sitting.'),
    '🥮': ('mooncake', 'a round golden-brown moon cake with a pattern pressed on top.'),
    # 丑小鸭 explore objects
    '🐸': ('frog', 'a small green frog sitting.'),
    '🦉': ('owl', 'a small brown owl with big round eyes.'),
    '🧣': ('scarf', 'a red-and-white striped woolly scarf.'),
    '☕': ('tea_cup', 'a small white cup of hot tea with steam.'),
    '🧶': ('wool', 'a round ball of red wool with a loose end.'),
    '🐈': ('grey_cat', 'a small grey cat sitting.'),
    '⛄': ('snowman', 'a little snowman with a carrot nose and a red scarf.'),
    '🧊': ('ice_cube', 'a clear blue block of ice.'),
    '❄️': ('snowflake', 'a white six-pointed snowflake.'),
    '🌷': ('tulip', 'a pink tulip with green leaves.'),
    '🌽': ('corn', 'a yellow corn cob with green husks.'),
    # 阿里巴巴与四十大盗 explore objects
    '🧰': ('chest', 'a small wooden treasure chest with brass corners, lid closed.'),
    '💍': ('ring', 'a gold ring with a small round red gem.'),
    '🗡️': ('curved_sword', 'a curved sword with a gold handle, lying flat.'),
    '🫓': ('flatbread', 'a round golden flatbread.'),
    '🍚': ('rice_bowl', 'a small bowl full of white rice.'),
    '🐫': ('camel', 'a friendly one-humped camel standing, side view, with a striped saddle blanket.'),
    '🫒': ('olive', 'two green olives on a little leafy twig.'),
    '✏️': ('chalk', 'a short white stick of chalk with a little white dust.'),
    '🏺': ('clay_jar', 'a big round clay jar with a narrow neck and blue patterns.'),
    '🫗': ('oil_pour', 'a small jug pouring golden oil.'),
    '🥈': ('silver', 'a small shining bar of silver.'),
    '🟤': ('jar_lid', 'a round brown clay lid with a small knob on top.'),
    # 不来梅的城市乐队 explore objects
    '🐴': ('horse', 'a friendly brown horse standing, side view.'),
    '🥕': ('carrot', 'a bright orange carrot with green leaves.'),
    '🪣': ('bucket', 'a small wooden bucket with a metal handle.'),
    '📦': ('box', 'a small closed cardboard box.'),
    '🌙': ('moon', 'a glowing yellow crescent moon.'),
    '☁️': ('cloud', 'a soft round white cloud.'),
    '🌲': ('pine_tree', 'a tall dark green pine tree.'),
    '🦊': ('fox', 'a small orange fox sitting, with a fluffy white-tipped tail.'),
    '🐻': ('bear', 'a sleepy round brown bear sitting.'),
    '🟫': ('path', 'a short stretch of brown dirt path with a few pebbles, seen from above.'),
    '🛖': ('cottage', 'a small wooden cottage with a thatched roof and a lit window.'),
    '🔺': ('roof', 'a small red-tiled pointed roof with a chimney.'),
    '🗝️': ('old_key', 'an old brass key with a round ornate handle.'),
    '🥁': ('drum', 'a red-and-gold marching drum with two drumsticks.'),
    '🎸': ('guitar', 'a small wooden acoustic guitar.'),
    '🪔': ('oil_lamp', 'a small glowing oil lamp with a warm flame.'),
    '🪑': ('chair', 'a simple wooden chair.'),
    '🍽️': ('table', 'a small wooden table with a plate on it.'),
    '🎂': ('cake', 'a round cake with white icing and a cherry on top.'),
    '🧦': ('sock', 'a striped woolly sock.'),
    '🕯️': ('candle', 'a white candle with a warm flame in a small brass holder.'),
    # 三只山羊过桥 explore objects
    '☀️': ('sun', 'a bright cheerful yellow sun with short rays.'),
    '🍂': ('fallen_leaves', 'a small pile of dry brown and orange fallen leaves.'),
    '🌉': ('bridge', 'a small old wooden footbridge with railings, side view.'),
    '🛶': ('boat', 'a small wooden rowing boat with one oar, side view.'),
    '🐟': ('fish', 'a little blue-green river fish, side view.'),
    '🪺': ('nest', 'a small round twig bird nest with three little blue eggs.'),
    '🌾': ('reeds', 'a clump of tall golden reeds and grass stalks.'),
    '🐭': ('mouse', 'a tiny grey mouse with big round ears and a pink tail, sitting.'),
    '🪢': ('rope', 'a coil of thick brown rope with a knot.'),
    '🛏️': ('bed', 'a small simple bed with a quilt and a pillow.'),
    '🖼️': ('picture', 'a small framed picture in a wooden frame showing a little green landscape.'),
    '🏮': ('lamp', 'a small glowing lantern with warm orange light.'),
    '⛑️': ('helmet', 'a sturdy round brown leather helmet with a strap.'),
    '🪵': ('board', 'a short plank of light brown wood.'),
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
    # 三只山羊过桥 (billy_goats): a dry hill, a river and an old wooden bridge, a green meadow on the far side
    'billy_goats_scenery': 'a valley with a bare brown hill on the left, a wide blue river in the middle crossed by an old wooden bridge, a bright green meadow full of flowers on the right, a water mill by the river, blue sky at the top, the lower 40% is open grass with a dirt path.',
    'billy_goats_battle': 'a battle field on a river bank: reeds, river stones and the end of an old wooden bridge along the top and sides, the whole lower 60% is a wide open flat field of short grass and pebbles, viewed from slightly above.',
    'billy_goats_village': 'a little riverside village seen from slightly above: across the upper middle a water mill with a wheel, a boathouse, two cottages and an old wooden bridge over a river, trees behind them along the top, dirt paths crossing a wide open grassy square that fills the lower half, a small pond in the bottom-left corner, fences and flowers along the edges.',
    # 不来梅的城市乐队 (bremen_band): a farm, a long country road, a dark forest and a little robbers cottage
    'bremen_band_scenery': 'a countryside view: an old farm with a red barn on the left, a long winding road going across green fields towards a far-away walled town with towers on the horizon, a dark forest on the right with a little cottage window glowing, blue sky at the top, the lower 40% is open grass with a dirt road.',
    'bremen_band_battle': 'a battle field at the edge of a forest: fence posts, haystacks and dark trees along the top and sides, the whole lower 60% is a wide open flat field of short grass and dirt, viewed from slightly above.',
    'bremen_band_village': 'a little farm village seen from slightly above: across the upper middle a bakery with a bread sign, a tinker workshop with pots hanging outside, a red barn and a cottage, trees behind them along the top, dirt paths crossing a wide open grassy square that fills the lower half, a well in the bottom-left corner, fences and flowers along the edges.',
    # 阿里巴巴与四十大盗 (ali_baba): a rocky hill with a cave door, a sunny old desert town, a house yard full of jars
    'ali_baba_scenery': 'a warm desert landscape: a rocky golden hill with a big round stone in its side on the left, palm trees and an old sandy town with flat roofs and domes on the right, camels walking on a road between them, blue sky at the top, the lower 40% is open sand with a road.',
    'ali_baba_battle': 'a battle field in the desert: rocks, palm trees and a far sandy hill along the top and sides, the whole lower 60% is a wide open flat area of hard sand, viewed from slightly above.',
    'ali_baba_village': 'a little old desert town seen from slightly above: across the upper middle a spice shop with colourful sacks, a coppersmith shop with pots hanging outside, flat-roofed houses with arched doors and palm trees, dirt paths crossing a wide open sandy square that fills the lower half, a well in the bottom-left corner, clay jars and baskets along the edges.',
    # 丑小鸭 (ugly_duckling): a pond by a farm, a marsh, an old cottage and a lake through the four seasons
    'ugly_duckling_scenery': 'a gentle countryside view through the seasons from left to right: a summer farm pond with ducks and green reeds, a marsh, an autumn wood with red leaves and a little cottage, a frozen winter lake with snow on the right, blue sky at the top, the lower 40% is open grass and a path.',
    'ugly_duckling_battle': 'a battle field by a pond: reeds, willow trees and a far farm along the top and sides, the whole lower 60% is a wide open flat meadow of short grass, viewed from slightly above.',
    'ugly_duckling_village': 'a little pond village seen from slightly above: across the upper middle a cosy cottage with a smoking chimney, a beaver carpenter workshop by a little dam, a farm barn and a duck house, willow trees behind them along the top, paths crossing a wide open grassy square that fills the lower half, a small pond in the bottom-left corner, reeds and flowers along the edges.',
    # 后羿射日 (houyi_suns): a dry village under too many suns, a snowy Kunlun mountain, a high hill and a moonlit yard
    'houyi_suns_scenery': 'an ancient Chinese countryside view: a little village with tiled roofs and dry yellow fields on the left, a dry river bed in the middle, tall snowy Kunlun mountains on the right, a hot orange sky with several suns at the top, the lower 40% is open dry earth and a path.',
    'houyi_suns_battle': 'a battle field on dry cracked earth: dry trees, rocks and far mountains along the top and sides, the whole lower 60% is a wide open flat area of cracked dry ground, viewed from slightly above.',
    'houyi_suns_village': 'a little ancient Chinese village seen from slightly above: across the upper middle an herb shop with hanging dried herbs, a bow maker workshop with bows on the wall, small houses with grey tiled roofs and red lanterns, a big old tree behind them along the top, paths crossing a wide open earthen square that fills the lower half, a stone well in the bottom-left corner, rice fields along the edges.',
    # 木偶奇遇记 (pinocchio): an old Italian-style little town, a puppet theatre, a field, Toyland and the sea
    'pinocchio_scenery': 'a storybook view: a little old town with a woodcarver shop and a puppet theatre tent on the left, a field and a dark forest with a small white house in the middle, a colourful candy Toyland far away, and the blue sea with a huge shark tail on the right, blue sky at the top, the lower 40% is open grass and a road.',
    'pinocchio_battle': 'a battle field at the edge of a little old town: cobbled road, small houses and trees along the top and sides, the whole lower 60% is a wide open flat area of grass and dirt road, viewed from slightly above.',
    'pinocchio_village': 'a little old town square seen from slightly above: across the upper middle a woodcarver shop with puppets in the window, a toy shop with wooden toys outside, a small school house and a bakery, hills behind them along the top, cobbled paths crossing a wide open square that fills the lower half, a stone fountain in the bottom-left corner, flower pots along the edges.',
    # 绿野仙踪 (wizard_oz): a grey Kansas farm, the blue Munchkin land, the yellow brick road, the Emerald City and the West
    'wizard_oz_scenery': 'a storybook view: a small grey farmhouse on a flat prairie on the left, blue Munchkin houses and fields of blue flowers, a winding yellow brick road through a red poppy field in the middle, a sparkling green city with tall towers far away, and a dark yellow castle in a dry western land on the right, blue sky at the top, the lower 40% is open grass and the yellow road.',
    'wizard_oz_battle': 'a battle field beside the yellow brick road: a yellow brick road and fields with trees along the top and sides, the whole lower 60% is a wide open flat area of grass and yellow bricks, viewed from slightly above.',
    'wizard_oz_village': 'a Munchkin village square seen from slightly above: across the upper middle round blue houses with dome roofs, a blue potion shop with bottles and a green gatehouse with spectacles on its sign, fields of blue flowers along the top, a yellow brick road crossing a wide open square that fills the lower half, a well in the bottom-left corner, blue flower pots along the edges.',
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
    'story_billy_goats_g1': 'a bare brown hillside with no grass under a hot sun, a few dry bushes, and far away below a blue river with a green meadow beyond it.',
    'story_billy_goats_g2': 'a wide fast blue river with white splashes, a dirt path along the bank, reeds and an old wooden boat pulled up on the shore.',
    'story_billy_goats_g3': 'an old wooden footbridge over a river, a stone water mill on the near bank, green grass on the far bank, morning light.',
    'story_billy_goats_g4': 'the middle of an old wooden bridge with one broken board and a gap, the river below, a bright meadow beyond.',
    'story_billy_goats_g5': 'the dark damp space under a wooden bridge: stone pillars, dripping water, a tiny bed of leaves and an old drawing on a stone, light coming in from the river.',
    'story_billy_goats_g6': 'a bare hilltop at noon with a big flat rock to nap on, the path going down towards a river and a bridge far below.',
    'story_billy_goats_g7': 'an old wooden bridge shaking over a river, dramatic clouds, the strong new boards at the near end, splashes below.',
    'story_billy_goats_g8': 'a bright green meadow full of flowers by a river, a freshly repaired wooden bridge with flowers on its railings, a rainbow in the sky.',
    'story_bremen_band_m1': 'an old farmyard with a red barn, flour sacks by the door, a wooden cart and hay, a grey sky clearing up.',
    'story_bremen_band_m2': 'a long dusty country road between green fields under a hot sun, a wooden milestone pointing to a far-away town.',
    'story_bremen_band_m3': 'a little village street with an old wooden fence, cottages with flower boxes, a rainy-day puddle drying in the sun.',
    'story_bremen_band_m4': 'a farm gate with a tall wooden fence, a chicken coop behind it and a big cooking pot by a kitchen door.',
    'story_bremen_band_m5': 'a big dark forest at night with tall trees, a full moon through the branches and one tiny warm light far away.',
    'story_bremen_band_m6': 'a little wooden cottage in a dark forest at night, its windows glowing warm yellow, smoke from the chimney.',
    'story_bremen_band_m7': 'the glowing window of a forest cottage at night seen up close, a broken window frame and music notes flying out.',
    'story_bremen_band_m8': 'inside a dark cottage at night: a fireplace with glowing embers, a table with food, a door half open, moonlight through the window.',
    'story_bremen_band_m9': 'a cosy forest cottage in the morning sunshine, flowers by the door, a wooden stage with music stands in the yard.',
    'story_ali_baba_a1': 'a hot rocky hill with a few trees, a bundle of firewood and a small axe on the ground, dust far away on the road.',
    'story_ali_baba_a2': 'a big round stone door in the side of a rocky hill, half open, golden light shining out of the cave.',
    'story_ali_baba_a3': 'a sunny old town street with flat-roofed houses and arched doors, a rich house with a red door and a donkey cart outside.',
    'story_ali_baba_a4': 'the closed round stone door of a cave at sunset, a sack of gold dropped beside it, footprints in the sand.',
    'story_ali_baba_a5': 'an old town street at night under the moon, a row of arched wooden doors, each with a small white chalk mark.',
    'story_ali_baba_a6': 'a line of camels carrying big clay jars arriving at a house gate in the evening, lamps glowing in the windows.',
    'story_ali_baba_a7': 'a house yard at night full of rows of big clay jars with lids, a small oil lamp on the wall.',
    'story_ali_baba_a8': 'a cosy feast hall with colourful cushions, low tables with bread, fruit and tea, lamps hanging, a small drum on the floor.',
    'story_ali_baba_a9': 'inside a treasure cave: piles of gold coins, chests, jars and shining cups, the round stone door open at the back.',
    'story_ali_baba_a10': 'a happy old desert town in the morning sun, people sharing bread and gold in the square, flags between the houses.',
    'story_ugly_duckling_d1': 'a summer pond with a duck nest among reeds, five eggs in the nest and one big grey egg, sunshine and dragonflies.',
    'story_ugly_duckling_d2': 'a busy farmyard with hens, ducks and a big turkey, a muddy puddle and a wooden fence, the farm house behind.',
    'story_ugly_duckling_d3': 'a dark night by the water, tall reeds, a small path leading away from a farm far behind, the moon and stars.',
    'story_ugly_duckling_d4': 'a wide marsh with tall grass and reeds, wild ducks on the water, a big dog running far away, grey clouds.',
    'story_ugly_duckling_d5': 'a little old crooked cottage in autumn, a half-open door, a warm light inside, red leaves on the path.',
    'story_ugly_duckling_d6': 'an autumn lake under a grey sky, falling red leaves, a line of white swans flying away to the south.',
    'story_ugly_duckling_d7': 'a frozen winter lake under falling snow, ice everywhere, a small open hole in the ice, bare trees.',
    'story_ugly_duckling_d8': 'a big snowstorm over a white snowy field, swirling snow, a small warm light of a beaver house far away.',
    'story_ugly_duckling_d9': 'a bright spring lake with flowers, green willow trees, blossoms and white swans gliding on clear blue water.',
    'story_houyi_suns_h1': 'an ancient Chinese village under a burning orange sky with ten little suns, a dry cracked river bed and wilting trees.',
    'story_houyi_suns_h2': 'a small ancient Chinese house with a tiled roof and a red door, a big red bow hanging by the door, a dry garden.',
    'story_houyi_suns_h3': 'a snowy path on a tall mountain, pine trees with snow, a big rock at the top with a red bow on it, clouds below.',
    'story_houyi_suns_h4': 'the top of a high hill under a hot sky with seven suns, little new stars shining where some suns were.',
    'story_houyi_suns_h5': 'a strange sky with two moons, one cool and silver, one hot and orange, and a dark cloud hiding something.',
    'story_houyi_suns_h6': 'dry yellow rice fields with deep cracks, a farmer hat on a stick, an empty bucket by a dry well.',
    'story_houyi_suns_h7': 'a high hill with only two suns left in the sky, one big and one small, many stars appearing in the blue.',
    'story_houyi_suns_h8': 'a mountain top at evening, the sky orange and pink, one big stubborn sun not going down, a rain cloud nearby.',
    'story_houyi_suns_h9': 'an ancient Chinese courtyard at night, a big round full moon, red lanterns, a table with moon cakes and tea.',
    'story_pinocchio_p1': 'a tiny poor woodcarver shop with a work bench, carving tools, wood shavings and one special piece of wood glowing a little.',
    'story_pinocchio_p2': 'the same little shop with a small cricket on the wall, a little school book on the table and an old coat hook with no coat.',
    'story_pinocchio_p3': 'a colourful puppet theatre tent in a town square with a red curtain, flags and children queuing.',
    'story_pinocchio_p4': 'a strange empty field at dusk with a small dug hole and a sign, a fox and cat shadows far away.',
    'story_pinocchio_p5': 'a dark forest path leading to a little white house with blue shutters, moonlight through the trees.',
    'story_pinocchio_p6': 'inside a little white house: a small bed, a glass of medicine and a bowl of sweets on a table, a snail on the window sill.',
    'story_pinocchio_p7': 'a colourful Toyland with candy houses, toy balls, merry-go-rounds and no school, a candy coach on the road.',
    'story_pinocchio_p8': 'a stormy sea beach with big waves, a tiny boat far out on the water, dark clouds and seagulls.',
    'story_pinocchio_p9': 'inside a huge shark belly: a dark wet cave-like space, a small table with a candle, an old wrecked boat.',
    'story_pinocchio_p10': 'the woodcarver shop in the morning sunshine, a school satchel by the door, a cricket on the window, flowers on the sill.',
    'story_wizard_oz_z1': 'a grey flat Kansas prairie farm with a small wooden house, a dark storm sky and a big tornado coming from far away.',
    'story_wizard_oz_z2': 'a pretty land of blue flowers and little round blue houses, a small wooden farmhouse landed in the middle, a pair of silver shoes on the grass.',
    'story_wizard_oz_z3': 'a golden corn field beside a yellow brick road, an empty wooden pole in the field, crows in the blue sky.',
    'story_wizard_oz_z4': 'a deep green forest with the yellow brick road going through, a tree half cut, an oil can on a log.',
    'story_wizard_oz_z5': 'a forest road ending at a deep ditch with a fallen tree across it like a bridge, tall trees on both sides.',
    'story_wizard_oz_z6': 'a huge field of bright red poppy flowers under a sunny sky, the yellow road going through, a river at the edge.',
    'story_wizard_oz_z7': 'a great sparkling green city with tall green towers and a big green gate studded with emeralds, the yellow road leading to it.',
    'story_wizard_oz_z8': 'a grand green throne room with a high green marble throne, green jewels on the walls, green light.',
    'story_wizard_oz_z9': 'a dry rocky western land with no trees, a dark sky full of flying winged shapes far away, a yellow castle on a hill.',
    'story_wizard_oz_z10': 'inside a dark stone witch castle kitchen: a big pot, a bucket of water on the floor, a small window, a broom by the wall.',
    'story_wizard_oz_z11': 'the green throne room with a folding screen knocked over, a big hot-air balloon tied up outside the window.',
    'story_wizard_oz_z12': 'a sunny Kansas farm with a new little farmhouse, a green field and a clear blue sky, a pair of silver shoes lying in the grass.',
    'story_jack_beanstalk_j10': 'a happy green farm on a sunny day: a fixed-up farmhouse, fields full of vegetables, a big tree stump where the beanstalk was, a rainbow in the sky.',
}
EXPLORE = {
    'ex_xinxin_meadow_crossroads': 'an open forest clearing where several dirt paths cross, trees around the edges, grass and a few bushes; the middle is open ground.',
    'ex_xinxin_meadow_grandma_door': 'a quiet meadow in front of a forest, open grass and a dirt path, a few bushes at the sides; nothing in the middle.',
    'ex_xinxin_meadow_grandma_room': 'an empty cosy cottage room seen from the front: a wall with flowered wallpaper in the upper half, a wooden floor in the lower half, a round rug; no furniture.',
    'ex_billy_goats_dry_hill': 'a bare brown hillside seen from the front: blue sky in the upper part, a dry dusty slope with cracks and a few dead twigs in the lower half; open and empty.',
    'ex_billy_goats_river_path': 'a river bank seen from the front: a blue river across the upper middle, a sandy grassy bank in the lower half with reeds at the sides; open and empty.',
    'ex_billy_goats_bridge_planks': 'standing on an old wooden bridge seen from the front: the river and far bank in the upper part, wide wooden planks filling the lower half; open, nothing on it.',
    'ex_billy_goats_under_bridge': 'the dark damp space under a wooden bridge seen from the front: wooden beams and stone pillars in the upper half, a damp stone and pebble floor in the lower half; no furniture.',
    'ex_billy_goats_troll_gate': 'the near end of an old wooden bridge seen from the front: the bridge going away into the distance in the upper part, a grassy river bank in the lower half; open and empty.',
    'ex_bremen_band_farm_barn': 'the inside of an old wooden barn seen from the front: wooden walls and beams in the upper half, a straw-covered floor in the lower half; open and empty.',
    'ex_bremen_band_village_street': 'a little village street seen from the front: cottage walls and a blue sky in the upper part, a cobbled street in the lower half; open and empty.',
    'ex_bremen_band_night_forest': 'a dark forest at night seen from the front: a deep blue night sky above tree tops in the upper part, a mossy forest floor in the lower half; open and empty.',
    'ex_bremen_band_cottage_yard': 'the yard of a little forest cottage at night seen from the front: the cottage wall and trees in the upper part, a dirt yard in the lower half; open and empty.',
    'ex_bremen_band_robber_room': 'an empty dark cottage room seen from the front: wooden plank walls in the upper half, a wooden floor in the lower half, dim moonlight; no furniture.',
    'ex_ali_baba_treasure_cave': 'the inside of a treasure cave seen from the front: rough rocky cave walls with a little golden glow in the upper half, a sandy stone floor in the lower half; open and empty.',
    'ex_ali_baba_town_market': 'an old desert town market seen from the front: stalls with striped awnings and a blue sky in the upper part, a sandy square in the lower half; open and empty.',
    'ex_ali_baba_town_street': 'an old town street seen from the front: a row of plain flat-roofed house walls and a blue sky in the upper part, a sandy street in the lower half; open and empty.',
    'ex_ali_baba_jar_yard': 'a house yard at evening seen from the front: a clay wall with an arched gate and a palm tree in the upper part, a sandy yard in the lower half; open and empty.',
    'ex_ali_baba_cave_inside': 'the deepest part of a cave seen from the front: dark rocky walls with a few glowing crystals in the upper half, a stone floor in the lower half; open and empty.',
    'ex_ugly_duckling_pond_nest': 'a summer pond side seen from the front: reeds, willow leaves and a blue sky in the upper part, a grassy bank and still water in the lower half; open and empty.',
    'ex_ugly_duckling_night_reeds': 'a dark night by the water seen from the front: a deep blue starry sky over tall reeds in the upper part, a dark grassy bank in the lower half; open and empty.',
    'ex_ugly_duckling_old_cottage': 'an empty old cottage room seen from the front: wooden walls and a small window in the upper half, a wooden floor with a rag rug in the lower half; no furniture.',
    'ex_ugly_duckling_frozen_lake': 'a frozen winter lake seen from the front: snowy trees and a pale sky in the upper part, a white snowy ice surface in the lower half; open and empty.',
    'ex_ugly_duckling_snow_field': 'a snowy field after a storm seen from the front: a clear blue sky with a soft sun in the upper part, white snow with a few green sprouts in the lower half; open and empty.',
    'ex_houyi_suns_dry_village': 'an ancient Chinese village street seen from the front: walls with grey tiled roofs and a hot orange sky in the upper part, dry dusty ground in the lower half; open and empty.',
    'ex_houyi_suns_kunlun_path': 'a snowy mountain path seen from the front: snowy pine trees and mountain peaks in the upper part, white snow on the ground in the lower half; open and empty.',
    'ex_houyi_suns_star_sky': 'a hill top at night seen from the front: a deep blue starry sky in the upper part, a dark grassy hill top in the lower half; open and empty.',
    'ex_houyi_suns_dry_field': 'a dry rice field seen from the front: a pale hot sky and far hills in the upper part, cracked dry earth in the lower half; open and empty.',
    'ex_houyi_suns_mountain_top': 'a mountain top at evening seen from the front: an orange and pink sunset sky in the upper part, a flat rocky grassy top in the lower half; open and empty.',
    'ex_pinocchio_wood_shop': 'an empty woodcarver workshop seen from the front: wooden walls with tool racks in the upper half, a wooden floor with wood shavings in the lower half; open and empty.',
    'ex_pinocchio_miracle_field': 'an empty field at dusk seen from the front: an orange evening sky and far trees in the upper part, a dug brown field in the lower half; open and empty.',
    'ex_pinocchio_fairy_house': 'an empty room in a little white house seen from the front: white walls with a blue-shuttered window in the upper half, a light wooden floor in the lower half; no furniture.',
    'ex_pinocchio_sea_shore': 'a sandy beach after a storm seen from the front: a grey-blue sea and clearing sky in the upper part, wet sand in the lower half; open and empty.',
    'ex_pinocchio_shark_belly': 'the inside of a huge shark seen from the front: dark curved pink-grey walls like a cave in the upper half, a wet floor with puddles in the lower half; open and empty.',
    'ex_wizard_oz_kansas_farm': 'an empty Kansas farmyard after a storm seen from the front: a grey sky and a flat far prairie in the upper part, a dusty farmyard ground in the lower half; open and empty.',
    'ex_wizard_oz_corn_field': 'an empty corn field edge seen from the front: tall golden corn and blue sky in the upper half, a flat dirt field with a yellow brick road edge in the lower half; open and empty.',
    'ex_wizard_oz_yellow_road': 'an empty forest clearing seen from the front: tall green trees in the upper half, a wide grassy ground with a yellow brick road in the lower half; open and empty.',
    'ex_wizard_oz_emerald_city': 'an empty hall in the Emerald City seen from the front: green walls studded with emeralds in the upper half, a polished green marble floor in the lower half; open and empty.',
    'ex_wizard_oz_witch_castle': 'an empty dark stone castle hall seen from the front: grey stone walls with a small window in the upper half, a stone floor in the lower half; open and empty.',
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
    'clear_billy_goats': 'a joyful sunny ending scene by a river: a freshly repaired wooden bridge with flower garlands on its railings, a bright green meadow full of flowers, a water mill, a big soft rainbow across a blue sky; the lower 45% is open flat grass so characters can stand there.',
    'clear_bremen_band': 'a joyful sunny ending scene: a cosy forest cottage with flowers, a little wooden stage in the yard with music stands, a drum and a horn, bunting flags between the trees, music notes floating in a blue sky; the lower 45% is open flat grass so characters can stand there.',
    'clear_ali_baba': 'a joyful sunny ending scene: an old desert town square with palm trees, colourful flags between flat-roofed houses, baskets of bread and fruit, a big open treasure chest shared out, a rocky hill with an open cave far behind; the lower 45% is open flat sand so characters can stand there.',
    'clear_ugly_duckling': 'a joyful sunny ending scene: a bright spring lake with white swans gliding, cherry blossoms and flowers, green willow trees, a little rainbow in a blue sky; the lower 45% is an open flat green grass bank so characters can stand there.',
    'clear_houyi_suns': 'a joyful peaceful ending scene: an ancient Chinese village at night under one big round full moon and many stars, red lanterns, green rice fields and a full river; the lower 45% is an open flat courtyard so characters can stand there.',
    'clear_pinocchio': 'a joyful sunny ending scene: a little old town square in the morning with a woodcarver shop, a school house with an open door, flags and flowers, the blue sea far behind; the lower 45% is open flat cobbled square so characters can stand there.',
    'clear_wizard_oz': 'a joyful sunny ending scene: a Kansas farm with a little farmhouse and green fields, a rainbow in the sky and the far-away green towers of the Emerald City as a faint dream in the clouds; the lower 45% is open flat grass so characters can stand there.',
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
    # 三只山羊过桥 (billy_goats)
    'stage_billy_goats_hillside': 'a bare brown hillside at noon, from left to right: on the LEFT the hilltop with a big flat napping rock and a dead bush; in the MIDDLE a dusty slope with no grass and a wooden signpost with two blank arrow boards (no writing); on the RIGHT the slope goes down and, far below, a blue river, an old bridge and a bright green meadow.' + STAGE_NOTE,
    'stage_billy_goats_river_path': 'a river bank path, from left to right: on the LEFT a dirt path coming down from a brown hill; in the MIDDLE a wide fast blue river with white splashes beside the path and reeds; on the RIGHT a small wooden jetty, a big tree with a low branch, and the path going on up the river.' + STAGE_NOTE,
    'stage_billy_goats_old_bridge': 'an old wooden footbridge across a river, seen from the side, from left to right: on the LEFT the near bank with a stone water mill and its wheel; in the MIDDLE the long old wooden bridge with railings over the river, its walkway running along the walking strip; on the RIGHT the far bank with bright green grass and flowers.' + STAGE_NOTE,
    'stage_billy_goats_under_bridge': 'the dark damp space under a wooden bridge, from left to right: on the LEFT light coming in from the river bank and pebbles; in the MIDDLE thick stone pillars, wooden beams above, a tiny bed made of leaves and an old drawing scratched on a flat stone; on the RIGHT dark river water lapping the stones.' + STAGE_NOTE,
    'stage_billy_goats_green_meadow': 'a bright green meadow by a river on a sunny day, from left to right: on the LEFT the end of a repaired wooden bridge with flowers on its railings; in the MIDDLE tall soft green grass and wild flowers; on the RIGHT a water mill far away and gentle hills under a rainbow.' + STAGE_NOTE,
    # 不来梅的城市乐队 (bremen_band)
    'stage_bremen_band_farm_yard': 'an old farmyard, from left to right: on the LEFT a red barn with its big door open and flour sacks; in the MIDDLE a dusty yard with a wooden cart and a pile of hay; on the RIGHT a wooden fence, a gate and a road going away.' + STAGE_NOTE,
    'stage_bremen_band_country_road': 'a long country road on a sunny day, from left to right: on the LEFT a wooden milestone and wild flowers; in the MIDDLE a dusty road between green fields and a big shady tree; on the RIGHT the road going on towards far hills.' + STAGE_NOTE,
    'stage_bremen_band_village_fence': 'a little village lane, from left to right: on the LEFT a cottage with a flower box; in the MIDDLE an old wooden fence along the lane; on the RIGHT more cottages, a well and the lane going on.' + STAGE_NOTE,
    'stage_bremen_band_farm_gate': 'a farm gate at sunset, from left to right: on the LEFT the road and a hedge; in the MIDDLE a tall closed wooden farm gate in a fence; on the RIGHT a chicken coop and a farmhouse kitchen door with a big pot.' + STAGE_NOTE,
    'stage_bremen_band_dark_forest': 'a big forest at night, from left to right: on the LEFT tall dark trees and a big rock; in the MIDDLE a mossy clearing under one big tree, the moon through the branches; on the RIGHT a path going on between the trees towards one tiny warm light far away.' + STAGE_NOTE,
    'stage_bremen_band_robber_cottage': 'a little wooden cottage in a dark forest at night, seen from the outside, from left to right: on the LEFT dark trees and bushes; in the MIDDLE the cottage wall with a big glowing yellow window at head height; on the RIGHT the cottage back door, a woodpile and a lantern.' + STAGE_NOTE,
    'stage_bremen_band_cottage_room': 'inside a cosy wooden cottage, from left to right: on the LEFT a stone fireplace with a warm fire; in the MIDDLE a long wooden table with bread, cake and apples; on the RIGHT the door and a window with moonlight.' + STAGE_NOTE,
    # 阿里巴巴与四十大盗 (ali_baba)
    'stage_ali_baba_rocky_hill': 'a hot rocky hill, from left to right: on the LEFT a small wiry tree and a pile of firewood; in the MIDDLE a path between big rocks with one leafy tree to hide in; on the RIGHT a big round rock in the hill side and a dusty road.' + STAGE_NOTE,
    'stage_ali_baba_cave_door': 'the outside of a secret cave, from left to right: on the LEFT rocks and a dry bush; in the MIDDLE a sandy space in front of the hill; on the RIGHT a huge round stone door set in the rocky hill side.' + STAGE_NOTE,
    'stage_ali_baba_town_street': 'an old desert town street, from left to right: on the LEFT a flat-roofed house with an arched wooden door; in the MIDDLE more houses with arched doors and a palm tree; on the RIGHT a bigger house with a red door and a gate.' + STAGE_NOTE,
    'stage_ali_baba_house_yard': 'a house yard at night, from left to right: on the LEFT the house wall with a small oil lamp; in the MIDDLE rows of big clay jars with lids; on the RIGHT more jars, a camel resting and the yard gate.' + STAGE_NOTE,
    'stage_ali_baba_feast_hall': 'a cosy feast hall, from left to right: on the LEFT colourful cushions and a lamp; in the MIDDLE a low table with bread, fruit and tea, an open dance space; on the RIGHT more cushions and an arched window with the night sky.' + STAGE_NOTE,
    'stage_ali_baba_treasure_cave': 'inside a treasure cave, from left to right: on the LEFT the round stone door, open, with daylight coming in; in the MIDDLE piles of gold coins, chests and jars; on the RIGHT shining cups, rings and a dark tunnel going deeper.' + STAGE_NOTE,
    # 丑小鸭 (ugly_duckling)
    'stage_ugly_duckling_pond_nest': 'a summer pond, from left to right: on the LEFT reeds and a willow tree; in the MIDDLE a grassy bank with a duck nest of eggs among the reeds; on the RIGHT the blue pond water with lily pads.' + STAGE_NOTE,
    'stage_ugly_duckling_duck_farm': 'a farmyard, from left to right: on the LEFT a red barn and a hen house; in the MIDDLE a muddy yard with a puddle and some corn on the ground; on the RIGHT a wooden fence and a farm house.' + STAGE_NOTE,
    'stage_ugly_duckling_night_reeds': 'a river bank at night, from left to right: on the LEFT the far-away farm with one lit window; in the MIDDLE tall dark reeds and a narrow path by the water; on the RIGHT the dark water and a small wooden boat.' + STAGE_NOTE,
    'stage_ugly_duckling_marsh': 'a wide marsh on a grey day, from left to right: on the LEFT very tall thick grass and reeds to hide in; in the MIDDLE a muddy path between pools of water; on the RIGHT open water with wild ducks far away.' + STAGE_NOTE,
    'stage_ugly_duckling_old_cottage': 'inside a little old cottage in autumn, from left to right: on the LEFT a door and a window with red leaves outside; in the MIDDLE a wooden floor with a rag rug and a basket of corn; on the RIGHT a warm fireplace with an armchair.' + STAGE_NOTE,
    'stage_ugly_duckling_autumn_lake': 'an autumn lake, from left to right: on the LEFT red and yellow trees dropping leaves; in the MIDDLE a grassy bank with fallen leaves by the water; on the RIGHT the open lake under a grey sky.' + STAGE_NOTE,
    'stage_ugly_duckling_frozen_lake': 'a frozen winter lake with falling snow, from left to right: on the LEFT bare snowy trees; in the MIDDLE the white frozen lake with cracks in the ice; on the RIGHT a little beaver dam and lodge covered in snow.' + STAGE_NOTE,
    'stage_ugly_duckling_snow_field': 'a snowy field in a storm, from left to right: on the LEFT snowy pine trees; in the MIDDLE a wide white snow field with swirling snow; on the RIGHT more snow and a dark stormy sky.' + STAGE_NOTE,
    'stage_ugly_duckling_spring_lake': 'a bright spring lake, from left to right: on the LEFT cherry blossom trees and flowers; in the MIDDLE a green grassy bank by clear blue water; on the RIGHT the lake with lily pads and green willow trees.' + STAGE_NOTE,
    # 后羿射日 (houyi_suns)
    'stage_houyi_suns_dry_village': 'an ancient Chinese village on a burning hot day, from left to right: on the LEFT a big old shady tree; in the MIDDLE a stone well and dry dusty ground with cracks; on the RIGHT an herb shop with dried herbs hanging outside.' + STAGE_NOTE,
    'stage_houyi_suns_houyi_home': 'outside a small ancient Chinese house, from left to right: on the LEFT a dry garden and a fence; in the MIDDLE an open yard of earth; on the RIGHT the house with a grey tiled roof, a red door and bows hanging on the wall.' + STAGE_NOTE,
    'stage_houyi_suns_kunlun_path': 'a high snowy mountain path, from left to right: on the LEFT snowy pine trees and the path coming up; in the MIDDLE a flat snowy place; on the RIGHT a big rock at the top with a red bow on it, clouds below.' + STAGE_NOTE,
    'stage_houyi_suns_sun_hill': 'the top of a high hill under a hot bright sky, from left to right: on the LEFT dry grass and rocks; in the MIDDLE a flat hill top to stand and shoot from; on the RIGHT the edge of the hill and the open sky.' + STAGE_NOTE,
    'stage_houyi_suns_dry_field': 'dry rice fields, from left to right: on the LEFT a little farmer hut; in the MIDDLE dry yellow rice fields with deep cracks and a path between them; on the RIGHT a dry well and a bare tree.' + STAGE_NOTE,
    'stage_houyi_suns_mountain_top': 'a mountain top at evening, from left to right: on the LEFT pine trees and rocks; in the MIDDLE a wide flat rocky top; on the RIGHT the edge with an orange and pink sunset sky and clouds.' + STAGE_NOTE,
    'stage_houyi_suns_moon_yard': 'an ancient Chinese courtyard at night under a full moon, from left to right: on the LEFT a round moon gate and a sweet osmanthus tree; in the MIDDLE a stone table with moon cakes and tea; on the RIGHT red lanterns hanging under a tiled roof.' + STAGE_NOTE,
    # 木偶奇遇记 (pinocchio)
    'stage_pinocchio_wood_shop': 'inside a tiny poor woodcarver shop, from left to right: on the LEFT the door and a small window; in the MIDDLE a work bench with carving tools and wood shavings on the floor; on the RIGHT a fireplace painted on the wall, a small bed and a chair.' + STAGE_NOTE,
    'stage_pinocchio_puppet_theater': 'a puppet theatre in a town square, from left to right: on the LEFT the cobbled street and a lamp post; in the MIDDLE the open square in front of the stage; on the RIGHT a colourful puppet theatre stage with a red curtain.' + STAGE_NOTE,
    'stage_pinocchio_miracle_field': 'a strange field at dusk, from left to right: on the LEFT a road and a bare tree; in the MIDDLE a wide dug field with little holes; on the RIGHT bushes and a wooden sign.' + STAGE_NOTE,
    'stage_pinocchio_forest_path': 'a dark forest at night, from left to right: on the LEFT dark trees and bushes; in the MIDDLE a mossy path under the moon; on the RIGHT a little white house with blue shutters and a lit window.' + STAGE_NOTE,
    'stage_pinocchio_fairy_house': 'inside a little white house, from left to right: on the LEFT a small bed with a blue blanket; in the MIDDLE a light wooden floor with a rug; on the RIGHT a table with a glass of medicine, sweets, and a window.' + STAGE_NOTE,
    'stage_pinocchio_toyland': 'Toyland, from left to right: on the LEFT candy houses and a lollipop tree; in the MIDDLE an open sweet-coloured road with toy balls; on the RIGHT a merry-go-round and a candy coach stop.' + STAGE_NOTE,
    'stage_pinocchio_sea_shore': 'a sandy sea shore after a storm, from left to right: on the LEFT rocks and a small wooden pier; in the MIDDLE wide wet sand with shells; on the RIGHT big blue waves and the open sea.' + STAGE_NOTE,
    'stage_pinocchio_shark_belly': 'inside a huge shark, from left to right: on the LEFT the curved dark wall of the belly; in the MIDDLE a wet floor with an old wrecked boat and a small table with a candle; on the RIGHT the far-away open mouth with a little light and teeth.' + STAGE_NOTE,
    # 绿野仙踪 (wizard_oz)
    'stage_wizard_oz_kansas_farm': 'a flat Kansas farm, from left to right: on the LEFT a small grey wooden farmhouse with a cellar door; in the MIDDLE an open dusty farmyard; on the RIGHT a wooden fence, a windmill and the flat grey prairie.' + STAGE_NOTE,
    'stage_wizard_oz_munchkin_land': 'the land of the Munchkins, from left to right: on the LEFT round blue houses with dome roofs; in the MIDDLE an open green meadow with blue flowers where the yellow brick road begins; on the RIGHT a fallen farmhouse and blue trees.' + STAGE_NOTE,
    'stage_wizard_oz_corn_field': 'a corn field by the road, from left to right: on the LEFT tall golden corn; in the MIDDLE the open yellow brick road; on the RIGHT a wooden pole in the corn and a fence.' + STAGE_NOTE,
    'stage_wizard_oz_yellow_road': 'a deep forest road, from left to right: on the LEFT tall dark green trees; in the MIDDLE the open yellow brick road on the forest floor; on the RIGHT a deep ditch with a fallen tree across it.' + STAGE_NOTE,
    'stage_wizard_oz_poppy_field': 'a poppy field, from left to right: on the LEFT the yellow brick road coming out of trees; in the MIDDLE a wide open field of bright red poppies; on the RIGHT a river bank with reeds.' + STAGE_NOTE,
    'stage_wizard_oz_emerald_city': 'outside the Emerald City, from left to right: on the LEFT the yellow brick road arriving; in the MIDDLE an open green plaza in front of the gate; on the RIGHT a high green wall with a big emerald-studded gate and a gatehouse.' + STAGE_NOTE,
    'stage_wizard_oz_throne_room': 'a green throne room, from left to right: on the LEFT tall green doors; in the MIDDLE an open polished green marble floor; on the RIGHT a high green marble throne and a folding screen beside it.' + STAGE_NOTE,
    'stage_wizard_oz_west_land': 'the dry land of the West, from left to right: on the LEFT dry grass and rocks; in the MIDDLE an open dusty plain with no road; on the RIGHT rocky hills and a yellow castle far away.' + STAGE_NOTE,
    'stage_wizard_oz_witch_castle': 'inside a witch castle, from left to right: on the LEFT a heavy wooden door and a stone wall; in the MIDDLE an open stone floor with a bucket of water; on the RIGHT a big iron pot over a fire and a small high window.' + STAGE_NOTE,
}
BGS.update(STORY); BGS.update(EXPLORE); BGS.update(CLEAR); BGS.update(STAGES)
# 彩虹谷 (tela, 2026-12-16): the raws are the chosen drafts (prompts/comfyui-rv_scenes.json), copied to out/hd/bg/<name>_raw.png;
# made with comfyui_gen.py, never regenerate them with this script's prompts
BGS.update({n: 'tela draft, see prompts/comfyui-rv_scenes.json' for n in (
    'stage_rainbow_valley_village',
    'stage_rainbow_valley_forest',
    'stage_rainbow_valley_flowers',
    'stage_rainbow_valley_lake',
    'stage_rainbow_valley_cottage',
    'stage_rainbow_valley_maze',
    'stage_rainbow_valley_summit',
    'stage_rainbow_valley_temple',
    'stage_rainbow_valley_hill',
    'rainbow_valley_village',
    'rainbow_valley_battle',
    'rainbow_valley_scenery',
    'clear_rainbow_valley',
)})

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
