"""Batch character art with Codex, all in one style.

usage: python gen.py [ids...] [--jobs 4] [--force]

Every prompt = the shared STYLE block + one character line, with the approved hero picture (out/hero_raw.png)
attached as the style reference, so pixel size, outline, shading and palette match. Writes out/<id>_raw.png, then
runs pixelize.py with one shared pixel scale (--up 2) into out/<id>-256.png. Already made pictures are skipped
unless --force. A log per character goes to logs/<id>.txt.
"""
import os, re, shutil, subprocess, sys, concurrent.futures as cf

HERE = os.path.dirname(os.path.abspath(__file__))
REF = 'out/hero_raw.png'

STYLE = """Use your image generation tool to create ONE image. You do not need to save or copy it anywhere; just generate it once and reply 'done'.

The attached picture is the STYLE REFERENCE for a cosy kids' fantasy RPG. Draw a NEW character in exactly the same style:
- same pixel size (each square art pixel as big as in the reference), same dark 1-pixel outline, same cel shading with 3-4 tones per colour,
  warm highlights and cool purple-blue shadows, same saturation and limited palette, same cute-but-not-too-chibi proportions;
- crisp square pixels on a strict grid, no anti-aliasing, no blur, no gradients, no dithering noise, no text, no watermark, no ground shadow;
- full body, facing the viewer at a slight three-quarter angle like the reference, whole figure visible with space around it, centred;
- size: the figure about {scale} the height of the boy in the reference;
- background: one flat solid pure green colour (#00FF00) filling the whole image, nothing else in the background
  (do not use that green anywhere on the character);
- original design; do not copy any existing game's character.

Character: {desc}
"""

HERO_OUTFIT = 'blue mage robe with gold trim, gold shoulder guards, brown belt with gold buckle, short red cape, brown boots, holding a wooden staff topped with a golden star'
CHARS = {
    # hero avatars (same outfit as the reference, different hair)
    'hero_02': ('the same', f'the hero as a girl with long black hair in a high ponytail tied with a red ribbon; {HERO_OUTFIT}.'),
    'hero_03': ('the same', f'the hero as a boy with short dark-brown spiky crew-cut hair and a confident grin; {HERO_OUTFIT}.'),
    'hero_04': ('the same', f'the hero as a child with fluffy curly dark-brown hair; {HERO_OUTFIT}.'),
    'hero_05': ('the same', f'the hero as a girl with long straight bright red hair; {HERO_OUTFIT}.'),
    'hero_06': ('the same', f'the hero as a child with silver-white hair in a neat short cut; {HERO_OUTFIT}.'),
    # fairy-tale companions
    'red_hood': ('the same', 'Little Red Riding Hood: a cheerful girl in a bright red hooded cape, blue dress, white apron, brown shoes, carrying a wicker basket with a cake under a cloth.'),
    'pig_hay': ('about 85% of', 'Hay, a sleepy little pink pig standing on two legs, wearing a woven straw hat with a red band, droopy happy eyes, a stalk of hay in his mouth.'),
    'pig_twig': ('about 85% of', 'Twig, a playful little pink pig standing on two legs in a dancing pose, green leaf scarf, holding a twig with leaves like a dance wand.'),
    'pig_brick': ('about 85% of', 'Brick, a hard-working little pink pig standing on two legs, a helmet made of red bricks, holding a builder\'s trowel, determined smile.'),
    'mama_pig': ('the same', 'Mama Pig, a kind plump mother pig standing on two legs, blue ribbon bow on her head, white apron, gentle smile.'),
    # village people
    'mom': ('the same', "the hero's kind mother: long wavy brown hair, pink dress with a white apron, warm smile, hands clasped."),
    'grocer': ('the same', 'the cheerful village grocer: a young woman with a green cap with a white stripe, orange shirt, green apron, holding a basket of carrots and apples.'),
    'grandma': ('about 90% of', 'Grandma: a sweet old lady with white hair in a bun, round glasses, purple dress, pink knitted shawl, leaning on a wooden cane.'),
    'chief': ('the same', 'the village chief: a wise old man with a long white beard and bushy eyebrows, green robe with gold trim, holding a thick red book.'),
    'smith': ('the same', 'the village blacksmith: a strong young man with spiky brown hair, rolled-up orange shirt, green leather apron, holding a big hammer, friendly grin.'),
    'pipi': ('about 55% of', 'Pipi, a round fluffy yellow chick with a tiny orange beak, little orange feet, a tuft of feathers on top, big shiny eyes.'),
    'farmer': ('the same', 'Uncle Li the farmer: an old man with a grey moustache, wide woven straw hat, blue overalls over a light shirt, holding a pitchfork.'),
    'mason': ('the same', 'A-Tu the mason: a sturdy man with a yellow hard hat, orange work shirt, grey trousers, tool belt, holding a trowel and a brick.'),
    'ranger': ('the same', 'A-Shan the forest ranger: a young woman with long brown hair, green brimmed hat with a red feather, green ranger jacket, brown boots, a coil of rope on her belt.'),
    'tinker': ('about 90% of', 'Grandpa Carpenter: an old man with white hair and beard, round glasses, brown work apron full of tools, holding a wooden mallet.'),
    'momo': ('about 70% of', 'Momo, a talking mushroom kid: a big red mushroom cap with white spots on a small cream body with little arms and feet, curious friendly face.'),
    # pets
    'sprout_bunny': ('about 60% of', 'a white bunny pet with a little green sprout with two leaves growing on its head, pink inner ears, sitting up happily.'),
    'bloom_bunny': ('about 60% of', 'a white-and-pink bunny pet with a big pink flower behind one ear, petals floating, sitting up happily.'),
    'ember_kit': ('about 60% of', 'a small orange fox kit pet with a cream chest, a tiny flame flickering on its head and on its tail tip, playful.'),
    'puddle_pal': ('about 55% of', 'a round friendly green frog pet with a shiny water droplet on its head, big glossy eyes, cream belly.'),
    'mist_moth': ('about 70% of', 'a gentle moth pet with big pale-blue wings with purple spots, fluffy lilac body, curly antennae with tiny glowing tips.'),
    # evolved pet forms (pet_evolutions table, GDD §8.1): stage 1 at the first evolution, then two lines each
    'grove_bunny': ('about 70% of', 'an evolved bunny pet, grown a little bigger: white fur with soft green leaf patterns, a crown of fresh green leaves and small vines with tiny white flowers, a leafy tail, calm wise eyes.'),
    'volt_bunny': ('about 70% of', 'an evolved bunny pet, grown a little bigger: pale yellow fur, long ears with zigzag lightning-bolt tips glowing bright yellow, small sparks around it, energetic happy face.'),
    'flare_fox': ('about 65% of', 'an evolved fox pet, a bit older than a kit: bright orange fur, cream chest, a fluffy tail fully wrapped in a friendly orange flame, a small flame tuft on its head, playful grin.'),
    'blaze_fox': ('about 75% of', 'a grown fox pet of fire: deep red-orange fur, three fluffy tails burning with bright warm flames, golden flame markings on its legs, proud brave face.'),
    'sun_fox': ('about 75% of', 'a grown fox pet of sunlight: white-and-gold fur, a glowing golden ring like a small sun halo behind its head, a big fluffy tail with a gold tip, gentle shining eyes.'),
    'wave_frog': ('about 60% of', 'an evolved frog pet sitting on four legs like a real frog (not standing like a person): blue-green skin with light spots, a curling little water wave on its head like a crest, cream belly, webbed feet, cheerful wide smile, a few floating bubbles. Keep the pixels as small and fine as in the reference.'),
    'tide_frog': ('about 70% of', 'a grown frog pet of the sea, an animal sitting on four legs like a real frog (NOT standing like a person, no clothes, no cape): deep blue skin with white foam-like spots, a crest shaped like a breaking ocean wave on its head, a small pink seashell on its back, calm confident smile.'),
    'storm_frog': ('about 70% of', 'a grown frog pet of thunder: dark teal skin with bright yellow lightning stripes, a puffed throat sac crackling with sparks, a small rain cloud floating above its head.'),
    'cloud_moth': ('about 75% of', 'an evolved moth pet: bigger soft white wings shaped like fluffy clouds with light blue edges, fluffy white body, curly antennae, dreamy kind eyes.'),
    'gale_moth': ('about 85% of', 'a grown moth pet of wind: wide sky-blue and teal wings with swirling wind patterns, small swirls of wind around it, sleek fluffy body, determined eyes.'),
    'moon_moth': ('about 85% of', 'a grown moth pet of moonlight, an animal (NOT a person, no human body, no clothes): a fluffy round lavender moth body with six tiny legs, big pale lavender and silver wings with glowing crescent-moon markings, feathery antennae with a tiny star on each tip, small cute animal face, gentle sleepy smile.'),
    # meadow monsters
    'angry_bunny': ('about 60% of', 'an angry brown bunny monster with furrowed brows, puffed cheeks and a stomping foot.'),
    'dizzy_sheep': ('about 70% of', 'a fluffy cream sheep monster with a dark grey face, spiral dizzy eyes and little stars circling its head.'),
    'firetail_fox': ('about 80% of', 'a cunning orange fox monster with a white chest and a huge bushy tail tipped with real flames, sly grin.'),
    'puddle_frog': ('about 60% of', 'a teal-blue water frog monster splashing water drops, wide mouth, cheeky grin.'),
    'mud_pig': ('about 75% of', 'a grumpy pig monster covered in brown mud splashes, angry eyes, muddy hooves.'),
    'thunder_bull': ('about 110% of', 'a stocky brown bull monster with big curved ivory horns, a yellow lightning mark on its forehead, a gold nose ring, angry red eyes, sparks around it.'),
    'little_wolf': ('about 75% of', 'a small mischievous grey wolf monster sitting up, yellow eyes, sharp grin.'),
    'faded_wolf': ('about 130% of', 'the boss Faded Wolf: a big menacing dusky purple-grey wolf that has escaped from a storybook, glowing red eyes, ragged fur fading into wisps at the edges, bared fangs.'),
    # three little pigs monsters
    'tumble_weed': ('about 65% of', 'a rolling ball of dry golden straw monster with angry eyes and a grin, loose stalks sticking out.'),
    'stick_bug': ('about 80% of', 'a thin stick-insect monster that looks like a living twig, six long thin legs, big round eyes, small antennae.'),
    'thief_crow': ('about 70% of', 'a sly black crow monster holding a stolen shiny red apple, sneaky narrow eyes, yellow beak.'),
    'angry_bee': ('about 60% of', 'a chubby yellow-and-black striped bee monster with an angry face, buzzing translucent wings and a sharp stinger.'),
    'huff_pup': ('about 65% of', 'a small light-brown wolf pup monster with puffed cheeks, trying to blow a little gust of wind.'),
    'huff_wolf': ('about 130% of', 'the boss Huff Wolf: a big brown wolf with huge puffed-out cheeks blowing a strong gust of wind (swirling white wind lines), yellow eyes, scruffy fur.'),
    # misty forest monsters
    'mist_shroom': ('about 65% of', 'a purple-blue mushroom monster with glowing pale spots, a sleepy face, puffs of mist around it.'),
    'ember_bat': ('about 70% of', 'a bat monster with red-orange wings, dark body, orange eyes, a little flame for a tail.'),
    'river_otter': ('about 75% of', 'a brown river otter monster standing on its hind legs, cream face, holding a blue shell, water drops.'),
    'stone_turtle': ('about 75% of', 'a turtle monster with a heavy grey stone shell patched with green moss, green head and legs, stubborn face.'),
    'storm_owl': ('about 80% of', 'a blue-grey owl monster with big yellow eyes, feather tufts, crackling yellow lightning around its wings.'),
    'shadow_cub': ('about 75% of', 'a bear cub monster made of dark purple shadow, glowing lilac eyes, wisps of shadow drifting off.'),
    'echo_treant': ('about 140% of', 'the boss Echo Treant: a tree spirit with a face in its bark trunk, glowing green eyes, branch arms, a big leafy crown with small pink blossoms, root feet.'),
    # 杰克与魔豆 (jack_beanstalk): people (NPC ids)
    'jack': ('about 95% of', 'Jack, a brave clever farm boy: messy sandy-blond hair, freckles, a patched brown vest over a cream shirt, green patched trousers rolled up, bare-ankle brown shoes, a small canvas bag on his shoulder with a green bean sprout poking out, eager grin.'),
    'harp': ('about 75% of', 'a small friendly golden harp that is alive: a curved golden frame with a carved kind smiling face at the top, sparkling strings, a tiny pair of golden wings, a few floating music notes. It is an object, not a person.'),
    'baker': ('the same', 'Auntie Baker: a plump cheerful woman with rosy cheeks, brown hair under a white headscarf, flour on her cheek, a yellow dress with a white apron, holding a round loaf of bread.'),
    'peddler': ('the same', 'Old Joe the peddler: a friendly bearded man with a brown flat cap, a patched green coat, a big wooden backpack frame loaded with pots, pans and tools, holding a walking stick.'),
    'jack_mom': ('the same', "Jack's mother, a poor but loving farm woman: brown hair tied back with a faded blue kerchief, a plain grey-blue dress with patches, a worn white apron, a worried kind face."),
    'old_man': ('about 90% of', 'a mysterious kind old man who sells magic beans: a long grey beard, a tall pointed brown hat with a green feather, a dark green travelling cloak with stars stitched on it, holding out an open palm with three glowing green beans.'),
    'cow': ('about 90% of', 'Milky, a gentle white farm cow with a few black patches, standing on four legs, a small brass bell on a red collar, big soft eyes, pink nose.'),
    'gold_hen': ('about 55% of', 'a plump golden hen pet with shiny golden-orange feathers, a red comb, sitting proudly next to one small glowing golden egg.'),
    'lady': ('the same', 'a fussy rich lady at the market: a big floppy pink hat with a flower, a fancy purple dress, a little coin purse in her hand, raised nose.'),
    'wife': ('about 120% of', "the giant's kind wife: a very tall big-boned old woman, grey hair in a bun, a long brown dress with a blue apron, holding a huge wooden ladle, warm gentle face."),
    'sky_giant': ('about 150% of', 'the boss Sky Giant: a huge grumpy cloud-castle giant with wild orange hair and a big bushy orange beard, a dark fur vest, big brown boots, a thick leather belt, angry stomping pose with clenched fists. Funny-scary, not gory.'),
    # 杰克与魔豆 monsters
    'field_rat': ('about 55% of', 'a sneaky brown field rat monster carrying a stolen orange carrot, long pink tail, buck teeth, mischievous eyes.'),
    'road_goat': ('about 75% of', 'a stubborn grey goat monster lowering its curled horns to charge, small yellow sparks on the horns, little beard, angry eyes.'),
    'bean_sprout': ('about 60% of', 'a little bean sprout monster: a fat green bean body with two big leaves for arms, a curly vine on its head, standing on root feet, grumpy face.'),
    'vine_snake': ('about 70% of', 'a coiled snake monster made of green twisting vines, with leaf scales, small water drops, yellow eyes and a flicking tongue.'),
    'cloud_lamb': ('about 65% of', 'a fluffy lamb monster whose wool is a white cloud with light blue shading, floating a little, swirls of wind around its hooves, sleepy cheeky face.'),
    'storm_cloud': ('about 70% of', 'a small grumpy dark-grey storm cloud monster with angry eyes, a puffed cheek, raindrops falling and a yellow lightning bolt below it.'),
    'soup_pot': ('about 100% of', 'an elite monster: a big black iron cooking pot that is alive, bubbling orange soup on top with steam, a carrot sticking out, two stubby legs, angry eyes on the pot, small flames under it.'),
    'giant_hound': ('about 95% of', "the giant's big hound monster: a huge shaggy dark-brown dog with a spiked collar, droopy ears, sharp barking face, standing on four legs."),
    'guard_goose': ('about 90% of', 'an elite monster: a big angry white guard goose with an orange beak and feet, spread wings, honking, wearing a tiny steel helmet.'),
}


# evolved forms of the monster pets and fairy-tale friends (patch-monster-eggs.mjs, GDD §8.1): id -> (earlier form's
# picture id, description). Size grows 10% per form from the base picture (at most 150%). The earlier form's picture is
# attached as a second reference so the new form is clearly the same creature.
EVOS = {
    'angry_bunny_2': ('angry_bunny', 'an evolved earth bunny pet, grown a little bigger: brown fur with sandy markings, strong stomping hind legs with small stone anklets, a determined frown that looks brave rather than angry, tiny pebbles bouncing around its feet.'),
    'angry_bunny_3': ('angry_bunny_2', 'a grown earth bunny pet: brown fur with patches of smooth grey stone like armour on its shoulders and forearms, big rock-like fists raised ready to punch, long ears with stone tips, brave confident face.'),
    'dizzy_sheep_2': ('dizzy_sheep', 'an evolved sheep pet: extra-fluffy cream wool shaped like a soft cloud, dark grey face, calm sleepy eyes (no longer dizzy), a gentle breeze curling around it.'),
    'dizzy_sheep_3': ('dizzy_sheep_2', 'a grown wind sheep pet: cream cloud wool with small pale-teal feather wings on its back, curled horns with swirl patterns, floating a little above the ground on a swirl of wind, kind smile.'),
    'firetail_fox_2': ('firetail_fox', 'an evolved fire fox pet: bright orange fur, white chest, a large bushy tail wrapped in a bigger friendly flame, small flame tufts on its ear tips, playful confident grin (friendly, not sly).'),
    'firetail_fox_3': ('firetail_fox_2', 'a grown fire fox pet: red-orange fur with golden flame markings, five fluffy tails each tipped with a bright flame fanned out behind it, proud noble face.'),
    'puddle_frog_2': ('puddle_frog', 'an evolved water frog pet sitting on four legs like a real frog (not standing like a person): teal-blue skin with flowing stream-like light stripes, a little ripple crest on its head, cheerful grin, water drops around it.'),
    'puddle_frog_3': ('puddle_frog_2', 'a grown water frog pet sitting on four legs like a real frog (not standing like a person): deep teal skin with white wave patterns, a big round throat sac like a bubble as if singing, little water drops shaped like music notes floating up, happy closed eyes.'),
    'mud_pig_2': ('mud_pig', 'an evolved earth pig pet standing on four legs: pink-brown pig with a hardened plate of dried mud like armour on its back and head, sturdy hooves, determined friendly eyes.'),
    'mud_pig_3': ('mud_pig_2', 'a grown earth pig pet standing on four legs: a stocky pig with a grey stone helmet and stone shoulder plates with a little moss, small tusks, strong calm face.'),
    'thunder_bull_2': ('thunder_bull', 'an evolved thunder bull pet standing on four legs: brown bull with bright yellow lightning-bolt patterns on its legs, hooves crackling with small sparks, big ivory horns, gold nose ring, brave (not angry) eyes.'),
    'thunder_bull_3': ('thunder_bull_2', 'a grown thunder bull pet standing on four legs: dark brown bull with glowing golden horns, a crackling storm-cloud mane on its shoulders with little lightning bolts, yellow lightning markings, heroic proud face.'),
    'little_wolf_2': ('little_wolf', 'an evolved dark wolf pet standing on four legs: grey-purple fur with darker shadow stripes, alert yellow eyes, a wisp of shadow at its tail tip, loyal friendly look.'),
    'little_wolf_3': ('little_wolf_2', 'a grown dark wolf pet standing on four legs: deep indigo fur with a silver crescent-moon mark on its forehead, a flowing shadowy tail with tiny stars, calm glowing yellow eyes, noble pose.'),
    'faded_wolf_2': ('faded_wolf', 'an evolved big wolf pet, now a loyal friendly companion: dusky purple-grey fur, wisps of night shadow along its back, head raised in a howl, glowing violet eyes, not scary.'),
    'faded_wolf_3': ('faded_wolf_2', 'a grown wolf king pet, friendly and noble: a huge midnight-blue wolf with a mane like the night sky full of small twinkling stars, a silver crescent mark on its brow, glowing kind golden eyes, majestic pose.'),
    'tumble_weed_2': ('tumble_weed', 'an evolved straw pet: a rolling ball of golden straw spinning inside a small whirlwind of pale wind lines, cheerful eyes and grin, loose stalks.'),
    'tumble_weed_3': ('tumble_weed_2', 'a grown wind straw pet: a tall spinning little tornado of golden straw and green leaves with a cheeky face in the middle, white wind swirls around it.'),
    'stick_bug_2': ('stick_bug', 'an evolved twig insect pet: a green bamboo-segment body, long thin legs, two front legs like small bamboo blades, big round friendly eyes, a little leaf on its head.'),
    'stick_bug_3': ('stick_bug_2', 'a grown bamboo insect guardian pet standing upright: jade-green bamboo armour segments, holding a small bamboo staff in its front legs, a tiny leaf cape, big round brave eyes.'),
    'huff_pup_2': ('huff_pup', 'an evolved wind wolf pup pet, a little bigger: light-brown fur, puffed cheeks blowing a strong swirl of wind, ears flapping in the breeze, cheerful.'),
    'huff_pup_3': ('huff_pup_2', 'a grown wind wolf pet in a running pose on four legs: sleek light-brown and white fur streaked with pale teal wind marks, a swirl of wind trailing behind its tail, sharp friendly eyes.'),
    'thief_crow_2': ('thief_crow', 'an evolved crow pet: glossy black-purple feathers, a small dark purple scarf, holding a shiny golden coin in its beak, clever friendly eyes.'),
    'thief_crow_3': ('thief_crow_2', 'a grown night crow pet: deep midnight-blue feathers dotted with tiny glowing stars, long elegant tail feathers, spread wings, wise golden eyes.'),
    'angry_bee_2': ('angry_bee', 'an evolved bee pet: chubby yellow-and-black striped body, a stinger glowing with a tiny lightning spark, buzzing wings with yellow zigzag veins, determined (not angry) face.'),
    'angry_bee_3': ('angry_bee_2', 'a grown queen bee pet: a larger golden-and-black body, a tiny golden crown, crackling lightning sparks between its translucent wings, kind regal face.'),
    'huff_wolf_2': ('huff_wolf', 'an evolved big wind wolf pet, now a friendly companion: brown wolf with scruffy fur, big puffed cheeks blowing swirling white wind lines, teal wind markings on its legs, playful eyes.'),
    'huff_wolf_3': ('huff_wolf_2', 'a grown wind wolf king pet, friendly and majestic: a large brown-and-silver wolf with a flowing mane shaped like swirling storm winds, small grey clouds around its paws, a teal swirl mark on its forehead, proud golden eyes.'),
    'field_rat_2': ('field_rat', 'an evolved digging rat pet: brown fur, big strong digging claws, little miner goggles on its head, carrying a small carrot, cheeky grin.'),
    'field_rat_3': ('field_rat_2', 'a grown earth rat king pet: brown fur with glowing amber vein-like markings, a tiny crown made of a crystal stone, holding a small pickaxe, confident grin.'),
    'road_goat_2': ('road_goat', 'an evolved thunder goat pet standing on four legs: grey goat with bigger curled horns crackling with yellow sparks, little beard, brave eyes.'),
    'road_goat_3': ('road_goat_2', 'a grown mountain thunder goat pet standing on four legs on a small rock: silver-white goat with huge spiral horns glowing with lightning, a small storm cloud above it, heroic proud pose.'),
    'bean_sprout_2': ('bean_sprout', 'an evolved bean sprout pet: a taller green bean body with curling vine arms, several leaves, a small bean-pod hat, cheerful face, root feet.'),
    'bean_sprout_3': ('bean_sprout_2', 'a grown magic beanstalk spirit pet: a small living beanstalk tree with a friendly face in its trunk, twisting vine arms, big leaves, glowing green magic beans hanging on it, root feet.'),
    'vine_snake_2': ('vine_snake', 'an evolved vine snake pet, coiled: emerald-green vine body with blue water-like scales, a small lotus leaf on its head, water drops, friendly yellow eyes.'),
    'vine_snake_3': ('vine_snake_2', 'a grown water serpent pet like a small friendly eastern dragon: a long teal-green body with blue-green scales, small antler-like horns, flowing whisker fins, swirls of water around it.'),
    'cloud_lamb_2': ('cloud_lamb', 'an evolved cloud lamb pet floating: wool made of a soft cloud tinted with pastel rainbow colours, small swirls of wind under its hooves, sleepy happy face.'),
    'cloud_lamb_3': ('cloud_lamb_2', 'a grown sky cloud sheep pet floating: big fluffy white cloud wool with golden sunlight edges, small curled golden horns, little cloud wings, gentle smile.'),
    'storm_cloud_2': ('storm_cloud', 'an evolved storm cloud pet: a bigger dark-grey rain cloud with a cheeky face, steady rain drops falling, two small yellow lightning bolts, playful grin.'),
    'storm_cloud_3': ('storm_cloud_2', 'a grown thunderstorm cloud pet: a big deep purple-grey storm cloud with glowing yellow eyes and a big grin, several crackling lightning bolts beneath it, swirling winds around it.'),
    'soup_pot_2': ('soup_pot', 'an evolved living cooking pot pet: a red iron hot pot on two stubby legs, bubbling red-orange soup with vegetables, steam, small flames under it, happy (not angry) eyes.'),
    'soup_pot_3': ('soup_pot_2', 'a grown living cauldron pet: a big black-and-red iron cauldron on stubby legs, glowing orange lava-like soup bubbling on top, glowing orange cracks on its sides, small flames around it, brave eyes.'),
    'giant_hound_2': ('giant_hound', 'an evolved big hound pet standing on four legs, friendly: shaggy dark-brown fur with violet shadow stripes, paws trailing small wisps of shadow, a studded collar, loyal eyes.'),
    'giant_hound_3': ('giant_hound_2', 'a grown night hound pet standing on four legs: a huge shaggy midnight-black dog with glowing violet eyes, a starry shadowy mane, a silver collar with a moon tag, calm protective pose.'),
    'guard_goose_2': ('guard_goose', 'an evolved goose pet: a big white goose with wide wings edged in teal, wind swirls around its wings, a small steel helmet, proud honking pose.'),
    'guard_goose_3': ('guard_goose_2', 'a grown sky goose king pet: a large white-and-silver goose with huge outspread wings with sky-blue feather tips, a little golden crown on its head, small clouds around its feet, noble face.'),
    'sky_giant_2': ('sky_giant', 'an evolved cloud giant, now a friendly companion: a big giant with wild orange hair and beard, a cloud-white fur vest, a belt with a cloud-shaped buckle, holding a small fluffy cloud, grinning cheerfully.'),
    'sky_giant_3': ('sky_giant_2', 'a grown sky giant, a friendly hero: a huge giant in dark-blue armour decorated with stars and clouds, a big orange beard, a cape like the night sky, holding a large wooden club topped with a star, proud kind face.'),
    'red_hood_2': ('red_hood', 'Little Red Riding Hood as a traveller: the same cheerful girl with a longer bright red hooded cape, a brown travelling satchel, holding a small glowing lantern, sturdy boots, her basket at her side.'),
    'red_hood_3': ('red_hood_2', 'Little Red Riding Hood as a young knight: the same girl, a red hooded cape over light silver armour, a small round shield with a golden flower, a wooden sword at her side, brave smile.'),
    'brick_pig_2': ('pig_brick', 'Brick the pig, grown stronger: a little pink pig standing on two legs, a red brick helmet and a brick chest plate, holding a big trowel and one red brick, determined smile.'),
    'brick_pig_3': ('brick_pig_2', 'Brick the pig as a castle guardian: a pink pig standing on two legs in armour made of red bricks, the helmet shaped like a little castle tower with battlements, holding a large brick shield, proud smile.'),
    'gold_hen_2': ('gold_hen', 'an evolved golden hen pet: shinier golden feathers with long elegant tail feathers, a red comb, a soft glow around it, sitting beside a golden egg.'),
    'gold_hen_3': ('gold_hen_2', 'a grown sun phoenix hen pet: brilliant gold-and-orange feathers, long flowing tail feathers like sun rays, a crest of golden plumes, a glowing sun halo behind its head, kind eyes.'),
}
EVO_NOTE = """
The SECOND attached picture is this creature's earlier form. Keep it clearly the same creature (same species, face and main
colours) but evolved as described, drawn in the style of the FIRST picture.
"""


def evo_scale(cid):
    """'about N% of': the base picture's size, +10% per form after it, at most 150%"""
    tier, base = 0, cid
    while base in EVOS: base, tier = EVOS[base][0], tier + 1
    m = re.search(r'(\d+)%', CHARS[base][0])
    return f'about {min(150, round((int(m.group(1)) if m else 100) * (1 + 0.1 * tier)))}% of'


for _id, (_prev, _desc) in EVOS.items():
    CHARS[_id] = (evo_scale(_id), _desc)


GEN = os.path.join(os.path.expanduser('~'), '.codex', 'generated_images')


def fetch(cid, raw):
    """Codex keeps every generated picture in ~/.codex/generated_images/<session id>/; take this run's newest one
    (sometimes the agent cannot copy it out itself)"""
    try:
        sid = next(l.split()[-1] for l in open(os.path.join(HERE, 'logs', cid + '.txt'), encoding='utf-8', errors='replace') if l.startswith('session id:'))
        d = os.path.join(GEN, sid)
        pics = sorted((os.path.join(d, f) for f in os.listdir(d) if f.endswith('.png')), key=os.path.getmtime)
        if pics: shutil.copyfile(pics[-1], raw)
    except (StopIteration, OSError):
        pass


def run(cid, force=False):
    raw = os.path.join(HERE, 'out', f'{cid}_raw.png')
    if force or not os.path.exists(raw):
        scale, desc = CHARS[cid]
        prompt = STYLE.format(id=cid, scale=scale, desc=desc)
        refs = ['-i', REF]
        if cid in EVOS:  # an evolved form: its earlier form's picture as the second reference
            prev = os.path.join('out', EVOS[cid][0] + '_raw.png')
            if not os.path.exists(os.path.join(HERE, prev)): return cid, 'WAIT (earlier form not drawn yet)'
            refs += ['-i', prev]; prompt += EVO_NOTE
        with open(os.path.join(HERE, 'logs', cid + '.txt'), 'w', encoding='utf-8') as log:
            # the prompt goes in on stdin ('-'): Windows' codex.cmd shim cannot pass a multi-line argument
            subprocess.run([shutil.which('codex') or 'codex', 'exec', '--skip-git-repo-check', '-s', 'workspace-write', *refs, '-'],
                           cwd=HERE, input=prompt.encode('utf-8'), stdout=log, stderr=subprocess.STDOUT, timeout=900)
        fetch(cid, raw)
    if not os.path.exists(raw):
        return cid, 'NO IMAGE'
    r = subprocess.run([sys.executable, 'pixelize.py', raw, os.path.join('out', f'{cid}-256.png'), '--colors', '32', '--up', '2'],
                       cwd=HERE, capture_output=True, text=True)
    return cid, (r.stdout.strip().splitlines() or [r.stderr.strip()])[0]


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    jobs = int(sys.argv[sys.argv.index('--jobs') + 1]) if '--jobs' in sys.argv else 4
    if '--jobs' in sys.argv: args.remove(str(jobs))
    force = '--force' in sys.argv
    os.makedirs(os.path.join(HERE, 'logs'), exist_ok=True)
    ids = args or list(CHARS)
    with cf.ThreadPoolExecutor(jobs) as ex:
        for cid, msg in ex.map(lambda c: run(c, force), ids):
            print(cid, '-', msg, flush=True)
