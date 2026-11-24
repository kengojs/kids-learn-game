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
    # 三只山羊过桥 (billy_goats): goats, people (NPC ids) and the troll
    'goat_s': ('about 55% of', 'Little Horn, the smallest of three billy goat brothers: a small fluffy white-and-cream young goat standing on four legs, two tiny stubby horns, big shy hopeful eyes, a little blue scarf.'),
    'goat_m': ('about 75% of', 'Middle Horn, the middle billy goat brother: a light-brown goat standing on four legs, medium curved horns, a small beard, a clever cheeky grin, a red bandana around the neck.'),
    'big_goat': ('about 110% of', 'Big Horn, the biggest billy goat brother: a big strong dark-brown goat standing on four legs, huge curling horns, a long shaggy beard, a brave proud kind face, a small brass bell on a leather collar.'),
    'miller': ('the same', 'Granny Miller, a kind old woman who runs a water mill: grey hair in a bun under a white cap, round glasses, a flour-dusted green dress with a white apron, holding a small sack of flour.'),
    'ferryman': ('the same', 'Old River the boatman: a sturdy weathered old man with a white beard, a wide straw hat, a blue striped shirt with rolled sleeves, rope coiled on his shoulder, holding a long wooden boat pole.'),
    'bird': ('about 35% of', 'ONLY AN ANIMAL, NO PERSON AND NO BOY IN THE PICTURE: a small kingfisher bird standing alone on its own two feet with a bright blue back, an orange chest, a long dark beak and tiny red feet, perched, cheerful.'),
    'bridge_troll': ('about 145% of', 'the boss Bridge Troll: a big lumpy moss-green troll who lives under a wooden bridge, a huge round nose, shaggy grey hair with leaves and a little twig in it, a patched brown tunic, bare big feet, grumpy tired face with bags under the eyes. Funny-grumpy, not scary or gory.'),
    # 三只山羊过桥 monsters
    'grass_locust': ('about 55% of', 'a grey-green locust monster with see-through wings, long jumping legs, a blade of dry grass in its mouth, greedy eyes, small swirls of wind around it.'),
    'river_crab': ('about 65% of', 'a big red-orange river crab monster with two huge snapping claws raised, small water droplets, stalk eyes, grumpy face.'),
    'pebble_imp': ('about 55% of', 'a round grey rolling stone monster with a cracked face, tiny stubby arms and feet, moss on its head, mischievous grin.'),
    'ember_fly': ('about 45% of', 'a firefly monster with a glowing orange-red fiery tail, small flames trailing behind, buzzing wings, cheeky eyes.'),
    'spark_hog': ('about 60% of', 'a hedgehog monster with spikes crackling with small yellow electric sparks, a wet nose, wet fur dripping, annoyed face.'),
    'mist_wisp': ('about 60% of', 'a floating little spirit made of pale white-blue river mist, a soft wispy tail, two round dark eyes and a sleepy smile, swirls of breeze.'),
    'bridge_bat': ('about 55% of', 'a dark purple bat monster with big leathery wings spread, big ears, tiny fangs, glowing yellow eyes.'),
    'river_pike': ('about 100% of', 'an elite monster: a huge long green pike fish with a giant wide mouth full of blunt teeth, splashing out of the water, angry eyes, water spray around it.'),
    'stone_ram': ('about 100% of', 'an elite monster: a big ram whose body and huge curled horns are made of grey stone with cracks and moss, glowing amber eyes, standing on four legs ready to charge.'),
    # 不来梅的城市乐队 (bremen_band): the four band animals, people (NPC ids) and the raccoon robbers
    'donkey_bard': ('about 110% of', 'Old Donkey, a kind elderly grey donkey standing on four legs, long soft ears, a grey muzzle with a few white hairs, a little red neckerchief with music notes, a tiny brass horn hanging on a cord, hopeful gentle eyes.'),
    'dog': ('about 70% of', 'Old Dog, a tired but loyal old brown-and-white hound standing on four legs, long droopy ears, a grey muzzle, a worn leather collar with a little tag, a big wet nose, a warm friendly face.'),
    'cat': ('about 50% of', 'Old Cat, a plump elderly orange tabby cat sitting up, long curly whiskers, half-closed wise sleepy eyes, a little blue bow tie, a fluffy tail curled around her paws.'),
    'rooster': ('about 45% of', 'Big Red Comb, a proud rooster standing on two feet, a huge bright red comb, shining golden-orange and green tail feathers, beak open crowing, chest puffed out.'),
    'old_farmer': ('the same', 'a grumpy old farmer with a grey moustache, a battered straw hat, a patched brown waistcoat over a white shirt, holding a pitchfork, crossed arms. Grumpy, not scary.'),
    'bread_aunt': ('the same', 'Auntie Bread, a cheerful round baker woman with rosy cheeks, brown hair under a white kerchief, a flour-dusted yellow dress with a white apron, holding a basket of fresh bread loaves.'),
    'pot_tinker': ('the same', 'Old Copper the tinker, a cheerful skinny old man with a bushy grey beard and goggles on his cap, a leather apron full of tools, pots and pans and a little brass horn tied to his big backpack.'),
    'raccoon_chief': ('about 95% of', 'the boss Raccoon Robber Chief: a big chubby raccoon standing on two legs, a black robber mask marking over his eyes, a striped ringed tail, a red bandana, a black feathered hat, a big sack of gold coins over his shoulder, a golden whistle on a string, a sly greedy grin. Funny-sneaky, not scary.'),
    # 不来梅的城市乐队 monsters
    'sack_mouse': ('about 40% of', 'a little brown mouse monster wearing a flour sack like a cloak, flour dust on its whiskers, cheeks stuffed with grain, cheeky greedy grin.'),
    'straw_scare': ('about 95% of', 'a walking scarecrow monster made of straw: a burlap sack head with a stitched grumpy face, a floppy straw hat, a patched coat, straw sticking out, arms spread, little swirls of wind around it. Funny, not scary.'),
    'lantern_moth': ('about 45% of', 'a moth monster whose round body glows like a little paper lantern with warm orange light, small flames on the tips of its dusty wings, curious eyes.'),
    'night_owl': ('about 55% of', 'a dark purple owl monster with huge round glowing yellow eyes, ear tufts, ruffled feathers, perched with wings half open, mischievous look.'),
    'wild_boar': ('about 85% of', 'a wild boar monster with bristly dark-brown fur, short curved tusks, small angry red eyes, standing on four legs about to charge, dust kicking up behind it.'),
    'thunder_drum': ('about 60% of', 'a living drum monster: a round red-and-gold marching drum with a grumpy face on its drum skin, two drumsticks for arms, little yellow lightning sparks around it.'),
    'raccoon_thief': ('about 60% of', 'a raccoon robber standing on two legs, a black mask marking over its eyes, a ringed tail, a small black bandana, carrying a tiny stolen sack, a sneaky grin. Funny-sneaky, not scary.'),
    'brass_horn': ('about 90% of', 'an elite monster: a big old dented brass tuba horn that is alive, a wide bell mouth blowing out yellow sound waves and sparks, two stubby feet, angry eyes on the brass.'),
    'guard_bear': ('about 120% of', 'an elite monster: a big black bear standing on two legs, the door guard of the raccoon robbers, a spiked leather collar, a little guard cap, arms crossed, grumpy face.'),
    # 阿里巴巴与四十大盗 (ali_baba): people (NPC ids), the story pet and the jackal thieves. Original looks, no film or cartoon designs.
    'marjana': ('the same', 'Marjana, a clever cheerful young woman with dark curly hair in one long thick braid, a saffron-orange headscarf, a long teal tunic with little white chalk marks on the sleeve, soft red slippers, holding a small clay jar on her hip and a stick of white chalk, a bright knowing smile.'),
    'ali': ('the same', 'Ali Baba, a kind thin poor woodcutter with a short black beard, a simple green wrapped cap, a patched sand-brown tunic with a rope belt, a bundle of firewood on his back and a small wood axe, a shy gentle smile.'),
    'kasim': ('the same', 'Kasim, a round rich greedy merchant with a curled black moustache, a fat red turban with a big gem, a shiny gold-embroidered robe, rings on his fingers, a heavy money bag in each hand, a greedy grin. Funny, not scary.'),
    'spice_granny': ('the same', 'Spice Granny, a cheerful little old woman with a white headscarf, a purple shawl, round glasses, carrying a tray of small colourful spice bowls and potion bottles.'),
    'coppersmith': ('the same', 'the coppersmith, a big friendly bald man with a bushy brown beard, a leather apron over a blue shirt, a small hammer in one hand and a shining copper pot in the other.'),
    'oil_merchant': ('about 95% of', 'a sneaky "oil merchant" in disguise: a tall jackal standing on two legs wearing a huge striped turban, an obviously fake curly white beard tied on with string, a long brown merchant robe, holding a little oil flask, shifty eyes. Funny-sneaky, not scary.'),
    'jackal_chief': ('about 100% of', 'the boss Jackal Thief Chief: a tall sandy-gold jackal standing on two legs, big pointed ears, a black eye mask, a dark red head wrap with a long tail, a black sash, a curved sword on his belt, a big ring of keys, a sly proud grin. Sneaky, not scary.'),
    # 阿里巴巴与四十大盗 monsters
    'sand_scorpion': ('about 50% of', 'a little sandy-yellow scorpion monster with rocky armour plates, two big pincers held up, a curled stinger tail with a pebble tip, grumpy eyes.'),
    'dust_devil': ('about 70% of', 'a small spinning whirlwind of sand monster with a cheeky face in the swirl, little pebbles and leaves flying around it, a pointy top.'),
    'date_monkey': ('about 55% of', 'a little brown monkey monster with a palm-leaf hat, a curly tail, holding a bunch of sticky dates, cheeky grin. Not a sidekick costume, no vest or hat with tassel.'),
    'sun_lizard': ('about 60% of', 'an orange desert lizard monster with red spiky frills around its neck, tiny flames on its back spines, standing on four legs, hot sunny glow.'),
    'gem_beetle': ('about 45% of', 'a round beetle monster whose shell is a shining faceted gemstone of many colours, little golden legs, sparkles around it, proud face.'),
    'angry_camel': ('about 110% of', 'a grumpy camel monster with one hump, a messy fringe, a colourful saddle blanket with tassels, stamping a hoof, puffing out its cheeks.'),
    'jackal_thief': ('about 70% of', 'a jackal thief standing on two legs, sandy fur, big pointed ears, a black eye mask, a dark head wrap, a little stolen sack, a sneaky grin. Funny-sneaky, not scary.'),
    'cave_golem': ('about 120% of', 'an elite monster: a big golem made of the round stone door of a cave, a grumpy face carved in the stone, rocky arms and legs, small sesame seeds stuck on it, cracks glowing a little.'),
    'oil_jar': ('about 95% of', 'an elite monster: a huge clay oil jar that is alive, hopping on two stubby feet, grumpy eyes painted on the clay, hot oil and little flames bubbling out of its mouth.'),
    # 丑小鸭 (ugly_duckling): the duckling and the swans, people/animals (NPC ids) and the monsters
    'little_swan': ('about 70% of', 'Little Swan, a young graceful white swan standing, a long elegant neck, soft snow-white feathers with a few grey down tufts left on the head, an orange beak, gentle dark kind eyes, wings slightly open as if to protect a friend.'),
    'grey_duckling': ('about 45% of', 'the ugly duckling: a big clumsy fluffy grey duckling, too big for a duck, messy dark-grey down sticking up, big flat orange feet, a long-ish neck, sad shy big eyes. Cute, not really ugly.'),
    'mama_duck': ('about 55% of', 'Mother Duck, a plump kind white farm duck with a little blue bonnet and a yellow beak, wings on her hips, a warm caring face.'),
    'cottage_cat': ('about 50% of', 'the cottage cat, a fat smug grey tabby cat sitting up with a little red ribbon collar, half-closed eyes, purring, tail curled.'),
    'cottage_hen': ('about 45% of', 'the cottage hen, a round proud brown hen with a small red comb, a little white apron, nose in the air, one wing pointing.'),
    'cottage_granny': ('the same', 'the old cottage granny, a tiny kind old woman with round glasses, a white bun, a knitted green shawl, holding knitting needles and a ball of wool.'),
    'beaver_carpenter': ('about 70% of', 'Mr Beaver the carpenter, a friendly brown beaver standing on two legs, two big front teeth, a flat paddle tail, a leather tool apron, a small wooden mallet and a pencil behind his ear.'),
    'white_swan': ('about 80% of', 'a big beautiful white swan, a long curved elegant neck, shining snow-white wings half open, an orange beak, calm wise eyes.'),
    # 丑小鸭 monsters
    'pond_frog': ('about 40% of', 'a little green pond frog monster with a lily pad hat, a wide grumpy mouth, puffed-out cheeks, water drops splashing around it.'),
    'bully_turkey': ('about 70% of', 'a bossy turkey monster with a big fan of brown-and-orange tail feathers, a red wobbly wattle, chest puffed out, laughing rudely. Funny, not scary.'),
    'mud_eel': ('about 55% of', 'a slippery brown mud eel monster coiled in a muddy puddle, a long wiggly body, little whiskers, cheeky eyes, mud bubbles.'),
    'marsh_crane': ('about 75% of', 'a tall grey marsh crane monster standing on one long leg, a long sharp beak, a small red cap of feathers, wind swirls around its wings, grumpy eyes.'),
    'autumn_leaf': ('about 45% of', 'a little spirit made of red and yellow autumn leaves swirling together, a cheeky face in the middle, falling leaves around it.'),
    'rain_cloud': ('about 60% of', 'a grumpy dark grey rain cloud monster with a face, raindrops falling from it and small yellow lightning sparks.'),
    'frost_fox': ('about 55% of', 'a pale blue-white fox monster with frosty fur, ice crystals on its fluffy tail, icy blue eyes, breathing out cold mist.'),
    'big_hound': ('about 100% of', 'an elite monster: a big shaggy brown hunting dog with long floppy ears and a big wet nose, tongue out, a red collar, running playfully but too big and too fast.'),
    'frozen_pike': ('about 100% of', 'an elite monster: a huge pike fish bursting out of a frozen lake, pale blue scales covered with frost, a long jaw full of icicle teeth, angry eyes, ice shards flying.'),
    'blizzard_spirit': ('about 110% of', 'the boss Blizzard Spirit: a big swirling spirit of snow and wind with a cold grumpy face, puffed-out cheeks blowing a snowstorm, long icy arms made of wind, a crown of icicles, snowflakes everywhere. Scary-cute, not frightening.'),
    # 后羿射日 (houyi_suns): people (NPC ids), the story pet, the big sun and the monsters. Simple ancient Chinese clothes, original looks.
    'jade_rabbit': ('about 40% of', 'Little Jade Rabbit, a small snow-white rabbit standing on its hind legs, long ears with soft pink insides, a tiny jade-green pendant on a red cord, holding a little wooden pestle, a faint silver moonlight glow, sweet round red eyes.'),
    'houyi': ('the same', 'Houyi the archer, a tall strong kind young man with a black topknot tied with a red band, a short beard, a sleeveless brown-and-red ancient Chinese warrior tunic with a leather belt, arm guards, a quiver of arrows on his back and a big red bow in his hand, a brave warm smile.'),
    'change_e': ('the same', 'Chang\'e, a gentle clever young woman with long black hair in two soft loops with a small silver moon hairpin, a flowing pale blue-and-white ancient Chinese dress with long sleeves and a light silver sash, a calm kind smile.'),
    'herb_auntie': ('the same', 'the herb auntie, a cheerful round village woman with a blue headscarf, a simple green ancient Chinese jacket and trousers, a straw basket of herbs on her back, holding a little potion gourd.'),
    'bow_smith': ('the same', 'the old bow maker, a thin cheerful old man with a long white beard and a small cap, a brown work robe with rolled sleeves, holding an unfinished wooden bow and a small knife.'),
    'mountain_sage': ('the same', 'the Kunlun mountain spirit, a tall calm old figure with long silver hair and beard, a white-and-grey robe like clouds and snow, a crown of small snowy mountain peaks, a staff of pine wood.'),
    'big_sun': ('about 100% of', 'the boss Big Sun, a big round blazing golden-orange sun with a proud stubborn boy face, puffed cheeks, little flames around the edge like spiky hair, two small stubby arms crossed. Funny-proud, not scary.'),
    # 后羿射日 monsters
    'cinder_sprite': ('about 35% of', 'a tiny bouncing spark monster: a little ball of orange fire with a cheeky face and two stubby feet, sparks flying around it.'),
    'crack_turtle': ('about 65% of', 'a turtle monster whose shell is dry cracked brown earth like a drought field, a few dry grass tufts on top, grumpy sleepy eyes.'),
    'dust_mole': ('about 45% of', 'a little brown mole monster popping out of dusty ground, tiny glasses-like goggles, big digging claws, dust clouds around it.'),
    'heat_mirage': ('about 55% of', 'a wobbly shimmering heat spirit like a ripple of hot air, see-through rainbow-tinted body, a sly face, little shining lights.'),
    'flame_bird': ('about 50% of', 'a small red-orange bird monster with feathers like flames, a long fiery tail, fierce cheeky eyes.'),
    'storm_ox': ('about 100% of', 'a big grey ox monster with fur like thunder clouds, curved horns crackling with yellow lightning, a ring in its nose, stamping a hoof.'),
    'thirst_bat': ('about 45% of', 'a purple bat monster with a little water cup tied on its belly, big ears, a long tongue licking its lips, thirsty sly eyes.'),
    'kunlun_tiger': ('about 115% of', 'an elite monster: a big white tiger with grey stripes and icy blue eyes, snowflakes in its fur, a small cloud-patterned collar, standing proud on a snowy rock.'),
    'gold_crow': ('about 95% of', 'an elite monster: a big shining golden three-legged crow bird with glowing sun-gold feathers, wide wings throwing out hot wind, proud fierce eyes.'),
    # 木偶奇遇记 (pinocchio): people (NPC ids), the story pet and the monsters. From the 1883 book, original looks.
    'talking_cricket': ('about 35% of', 'the Talking Cricket, a small green field cricket standing on its back legs, long thin feelers, big wise kind eyes, folded wings with a soft shine, a tiny leaf held like a book. No clothes, no hat.'),
    'pinocchio': ('about 80% of', 'Pinocchio, a wooden puppet boy carved from light pine wood with visible wood grain and peg joints, a long pointed wooden nose, a little cap made of soft bread crust, a jacket of flowered paper and short tree-bark trousers, bright cheeky eyes.'),
    'geppetto': ('the same', 'Geppetto, a poor kind old woodcarver with a bushy yellowish wig and a grey moustache, a patched brown waistcoat and rolled sleeves, a carving knife and a wood shaving in his hands, warm loving eyes.'),
    'fairy_snail': ('about 45% of', 'the fairy\'s snail helper, a big friendly snail with a pale pink shell, a tiny white maid cap, holding a little lantern with one feeler, sleepy slow smile.'),
    'toy_maker': ('the same', 'the toy maker, a cheerful round man with rosy cheeks and a curly brown beard, a green apron full of little tools, holding a wooden toy horse and a small hammer.'),
    'blue_fairy': ('the same', 'the Fairy with Blue Hair, a kind gentle young woman with long wavy turquoise-blue hair, a simple white dress with a pale blue sash, a small silver star wand, soft sparkles around her.'),
    'liar_fox': ('about 85% of', 'a sly lanky fox standing on two legs who pretends to be lame, leaning on a crutch, a shabby patched coat, a sneaky grin. Funny-sneaky, not scary.'),
    'liar_cat': ('about 75% of', 'a skinny cat standing on two legs who pretends to be blind, wearing round dark glasses, holding a walking stick, a shabby scarf, a sly smile. Funny-sneaky, not scary.'),
    'real_boy': ('about 80% of', 'Pinocchio as a real boy: a happy ordinary young boy with short brown hair, rosy cheeks, a small normal nose, a clean new blue jacket and a school satchel, a big joyful smile.'),
    'great_shark': ('about 130% of', 'the boss Great Shark: a huge grey-blue sea monster shark with an enormous wide mouth like a cave, small cross eyes, rows of round white teeth, waves around it, a little boat stuck between two teeth. Scary-funny, not frightening.'),
    # 木偶奇遇记 monsters
    'wood_termite': ('about 40% of', 'a little pale termite monster with a big round head and strong jaws, chewing a wooden stick, wood crumbs around it, cheeky eyes.'),
    'ink_blot': ('about 45% of', 'a blob of black ink that is alive, with two big white eyes and a wobbly grin, little ink drops splashing around, a quill pen stuck in its top.'),
    'coin_magpie': ('about 50% of', 'a black-and-white magpie monster with shiny blue-green wing tips, a gold coin in its beak, a greedy proud look.'),
    'wind_mouse': ('about 45% of', 'a little tin wind-up mouse monster with a big metal key turning on its back, gear wheels for ears, little yellow electric sparks.'),
    'candy_imp': ('about 40% of', 'a tiny mischievous imp made of a wrapped striped candy, little sugar arms and legs, a cheeky grin, sugar sparkles.'),
    'sea_crab': ('about 60% of', 'a big red crab monster with one huge claw and one small claw, bubbles around it, grumpy stalk eyes.'),
    'jelly_glow': ('about 50% of', 'a glowing see-through blue-and-purple jellyfish monster with long wavy tentacles crackling with little sparks, a sleepy face.'),
    'show_marionette': ('about 100% of', 'an elite monster: a big string puppet from a puppet theatre, a painted wooden face with rosy cheeks and a fixed smile, a colourful harlequin costume, strings going up from its arms and head. Spooky-funny, not scary.'),
    'candy_coach': ('about 110% of', 'an elite monster: a little coach made of candy and cake with lollipop wheels and a cream roof, a grumpy face on the front, hot pink syrup dripping. Funny, not scary.'),
    # 绿野仙踪 (wizard_oz): people (NPC ids), the story pet and the monsters. From the 1900 book, original looks.
    'cowardly_lion': ('about 90% of', 'the Cowardly Lion, a big golden lion with a huge fluffy brown mane, a kind worried face with big shy eyes, a tear on one cheek, his tail held nervously in his paws. No clothes, no medal.'),
    'dorothy': ('about 80% of', 'Dorothy, a little farm girl from Kansas with two short brown braids, a blue-and-white checked cotton dress with a white apron, a pink sunbonnet hanging on her back, shining silver shoes, a small basket on her arm, brave cheerful eyes.'),
    'toto': ('about 35% of', 'Toto, a small black dog with long silky hair, little twinkling black eyes, a funny little nose, a happy wagging tail.'),
    'straw_man': ('about 90% of', 'the Scarecrow, a man made of a stuffed sack with straw poking out of his sleeves, neck and boots, a painted face on a sack head with one eye bigger than the other, an old pointed blue hat, patched blue clothes, a friendly goofy smile.'),
    'tin_man': ('about 90% of', 'the Tin Woodman, a man made all of shining tin plates joined with rivets, a funnel-shaped tin cap, a woodcutter axe over his shoulder, a small oil can at his belt, gentle sad eyes. Silver-grey tin colours.'),
    'north_witch': ('about 70% of', 'the Good Witch of the North, a small kind old woman with white hair, a white gown sprinkled with little sparkling stars, a tall pointed white hat with little bells on the brim, a gentle smile.'),
    'south_witch': ('the same', 'the Good Witch of the South, a beautiful kind young woman with long rich red hair, a pure white dress, a little crown of white flowers, soft glowing light around her.'),
    'oz_wizard': ('about 70% of', 'Oz, a little old man with a bald head and a wrinkled friendly face, a striped waistcoat and a long coat with big pockets, holding a little megaphone, a nervous guilty smile.'),
    'munchkin_cook': ('about 65% of', 'a Munchkin woman, a short round cheerful lady all in blue, a round blue hat with a high pointed top and little bells around the brim, a blue apron, holding a ladle.'),
    'gate_guard': ('about 85% of', 'the Guardian of the Gates of the Emerald City, a short plump man in green clothes with a green cap, round green spectacles, a big ring of keys and a little green box of glasses.'),
    'west_witch': ('about 120% of', 'the boss Wicked Witch of the West: an old bony witch with only one big glaring eye, a black cloak and pointed hat, a silver whistle around her neck, an umbrella in one hand, little flames swirling around her, ordinary pale skin (NOT green). Scary-funny, not frightening.'),
    # 绿野仙踪 monsters
    'tornado_imp': ('about 45% of', 'a little grey whirlwind imp monster, a spinning funnel of wind with two cheeky eyes and a grin, bits of straw and leaves flying around it.'),
    'field_crow': ('about 45% of', 'a black crow monster with glossy feathers, a sharp yellow beak, a piece of corn in its claws, a cheeky naughty look.'),
    'poppy_sprite': ('about 40% of', 'a little sleepy red poppy flower sprite monster with a dark centre for a face, droopy sleepy eyes, swirls of sweet sleepy pollen.'),
    'grey_wolf': ('about 60% of', 'a lean grey wolf monster with shaggy fur, yellow eyes, a growling open mouth, crouched ready to jump. Not too scary.'),
    'black_bee': ('about 35% of', 'a black bee monster with dark stripes, shiny little wings, a sharp stinger with tiny yellow sparks, angry eyebrows.'),
    'river_sprite': ('about 50% of', 'a splashing water sprite monster made of a rushing blue river wave with a foamy white top, two bright eyes, little fish jumping around it.'),
    'fighting_tree': ('about 100% of', 'a grumpy old fighting tree monster with a face in its bark, long bendy branches swinging like arms, roots like feet, a few leaves. Grumpy-funny, not scary.'),
    'kalidah': ('about 110% of', 'an elite monster: a Kalidah, a big beast with the body of a brown bear and the head of an orange-striped tiger, long sharp claws, a roaring mouth. Scary-funny, not frightening.'),
    'winged_monkey': ('about 80% of', 'an elite monster: a Winged Monkey, a brown monkey with a little red waistcoat and big feathery bird wings, a mischievous grin, swooping in flight.'),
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
    # 三只山羊过桥 (billy_goats)
    'grass_locust_2': ('grass_locust', 'an evolved locust pet: bright green armour plates, long shining green wings, strong jumping legs, a brave look, a leaf swirl around it.'),
    'grass_locust_3': ('grass_locust_2', 'a grown storm locust king pet: emerald armour with gold edges, four big glittering wings, a tiny crown of grass, a whirlwind around its legs.'),
    'river_crab_2': ('river_crab', 'an evolved crab pet: a steel-blue shell, two big shining steel claws, small bubbles around it, confident grin.'),
    'river_crab_3': ('river_crab_2', 'a grown tide crab king pet: a deep blue shell like armour with coral spikes, huge claws, a little wave curling behind it, a kind proud face.'),
    'pebble_imp_2': ('pebble_imp', 'an evolved stone pet: a bigger rock body with mossy patches and a small flower growing on its head, sturdy stone arms, a happy grin.'),
    'pebble_imp_3': ('pebble_imp_2', 'a grown mountain stone spirit pet: a tall rock body with crystal veins glowing amber, a mossy mountain-peak head, strong rocky fists.'),
    'ember_fly_2': ('ember_fly', 'an evolved firefly pet: a brighter golden-orange glowing tail, longer flame-shaped wings, a cheerful face, sparks around it.'),
    'ember_fly_3': ('ember_fly_2', 'a grown fire phoenix firefly pet: wings of bright flame like a tiny phoenix, a long glowing tail, a crest of fire, a warm glow.'),
    'spark_hog_2': ('spark_hog', 'an evolved hedgehog pet: dry fluffy fur, spikes tipped with bright yellow lightning, a little lightning-bolt mark on its forehead, cheerful face.'),
    'spark_hog_3': ('spark_hog_2', 'a grown thunder hedgehog pet: golden spikes crackling with lightning like a crown, a small storm cloud floating above, brave grin.'),
    'mist_wisp_2': ('mist_wisp', 'an evolved mist spirit pet: a taller swirling form of white-blue mist with two little mist arms, sparkling dew drops around it, friendly smile.'),
    'mist_wisp_3': ('mist_wisp_2', 'a grown cloud mist fairy pet: an elegant floating spirit of cloud and mist with long flowing sleeves, a glowing pale-blue heart, a halo of tiny clouds.'),
    'bridge_bat_2': ('bridge_bat', 'an evolved bat pet: midnight-blue wings with silver edges, bigger ears, a little crescent moon mark, friendly face with tiny fangs.'),
    'bridge_bat_3': ('bridge_bat_2', 'a grown moon bat king pet: huge night-sky wings dotted with stars, a silver crescent crown, glowing lilac eyes, calm proud pose.'),
    'river_pike_2': ('river_pike', 'an evolved pike fish pet: a sleek green-and-silver body, fins like sharp leaves, splashing water, a determined face.'),
    'river_pike_3': ('river_pike_2', 'a grown deep pool fish king pet: a big dark-teal fish with golden fins and a fin crown, swirling water around it, wise kind eyes.'),
    'stone_ram_2': ('stone_ram', 'an evolved stone ram pet: grey stone body with green moss fur, bigger stone horns carved with spirals, calm brave eyes.'),
    'stone_ram_3': ('stone_ram_2', 'a grown mountain ram king pet: a huge ram of granite with crystal-tipped curled horns, a mossy mane like a mountain forest, golden eyes.'),
    'bridge_troll_2': ('bridge_troll', 'an evolved troll, now a friendly companion: the moss-green troll with flowers growing in his shaggy hair, a clean patched tunic, holding a little wooden plank like a shield, a big happy smile.'),
    'bridge_troll_3': ('bridge_troll_2', 'a grown mountain bridge giant, a friendly hero: a huge troll in mossy stone armour with a flower crown, holding a big wooden bridge plank like a shield, a brass bell on his belt, proud kind face.'),
    'big_goat_2': ('big_goat', 'an evolved billy goat pet: a strong dark-brown goat with iron-capped curling horns, a thick shaggy beard, a brass bell, a brave grin.'),
    'big_goat_3': ('big_goat_2', 'a grown mountain-peak goat king pet: a mighty goat with huge spiral horns that shine like silver, a long flowing beard, a red-and-gold mountain cape, standing proudly on a rock.'),
    # 不来梅的城市乐队 (bremen_band)
    'sack_mouse_2': ('sack_mouse', 'an evolved mouse pet: golden-brown fur, a tidy little wheat-straw cape, an ear of wheat held like a sword, a brave little grin.'),
    'sack_mouse_3': ('sack_mouse_2', 'a grown golden wheat mouse king pet: shining golden fur, a crown woven of wheat, a cape of golden grain, standing proudly on a sack.'),
    'straw_scare_2': ('straw_scare', 'an evolved scarecrow pet, now friendly: a neat straw body, a patched blue coat, a big smiling stitched face, flowers in its hat, a little crow friend on its shoulder.'),
    'straw_scare_3': ('straw_scare_2', 'a grown field wind spirit pet: a tall graceful straw figure with a golden harvest cloak blowing in the wind, a wide straw hat with ribbons, gentle smile.'),
    'lantern_moth_2': ('lantern_moth', 'an evolved lantern moth pet: a brighter golden glowing lantern body, wings patterned like stained glass, warm sparks around it.'),
    'lantern_moth_3': ('lantern_moth_2', 'a grown star lantern moth queen pet: big wings glowing like a night of lanterns and stars, a tiny glowing crown, a calm warm light.'),
    'night_owl_2': ('night_owl', 'an evolved owl pet: deep blue feathers with silver tips, a crescent moon mark on its chest, wise friendly glowing eyes.'),
    'night_owl_3': ('night_owl_2', 'a grown night sky owl king pet: huge wings like the starry night sky, a silver moon crown, calm wise golden eyes.'),
    'wild_boar_2': ('wild_boar', 'an evolved boar pet: thick chestnut fur, longer polished tusks with little rings, a leaf on its head, a determined friendly face.'),
    'wild_boar_3': ('wild_boar_2', 'a grown forest boar king pet: a mighty boar with a mane like a mossy forest, golden tusks, a wooden shield-like plate on its back.'),
    'thunder_drum_2': ('thunder_drum', 'an evolved drum pet: a shiny blue-and-gold drum with a happy face, golden drumsticks, bright lightning swirls around it.'),
    'thunder_drum_3': ('thunder_drum_2', 'a grown sky thunder war drum pet: a big golden drum floating on a little storm cloud, crackling lightning drumsticks, a proud face.'),
    'raccoon_thief_2': ('raccoon_thief', 'an evolved raccoon pet, now honest: a tidy blue scarf instead of the bandana, a little satchel of fruit, a cheerful clever face.'),
    'raccoon_thief_3': ('raccoon_thief_2', 'a grown moonlight raccoon pet: silver-tipped fur, a midnight-blue cape with stars, a tiny lantern, a brave kind look.'),
    'brass_horn_2': ('brass_horn', 'an evolved horn pet: a polished golden horn with a happy face, musical notes floating out of its bell, little feet dancing.'),
    'brass_horn_3': ('brass_horn_2', 'a grown thunder trumpet pet: a grand golden trumpet with lightning curling out of its bell like music, a red ribbon, a proud cheerful face.'),
    'guard_bear_2': ('guard_bear', 'an evolved bear pet, now friendly: dark fur, iron-plated paws, a red scarf, a kind protective smile.'),
    'guard_bear_3': ('guard_bear_2', 'a grown mountain bear king pet: a huge bear in mossy stone armour, a leaf crown, a big round wooden shield, a calm brave face.'),
    'raccoon_chief_2': ('raccoon_chief', 'an evolved raccoon chief, now a friendly hero: the mask marking, a smart green coat, a feathered hat, holding a lute, a warm grin.'),
    'raccoon_chief_3': ('raccoon_chief_2', 'a grown moonlight raccoon king pet: silver-grey fur, a royal purple cape with a crescent moon clasp, a golden whistle on a chain, a noble kind face.'),
    'donkey_bard_2': ('donkey_bard', 'an evolved donkey pet: a sturdier grey donkey with a shining brass horn on a red cord, a little music-note scarf, a bright confident face.'),
    'donkey_bard_3': ('donkey_bard_2', 'a grown Bremen band leader donkey pet: a proud grey donkey in a red-and-gold bandleader jacket with shiny buttons, a golden horn, a tall feathered band hat.'),
    # 阿里巴巴与四十大盗 (ali_baba)
    'sand_scorpion_2': ('sand_scorpion', 'an evolved scorpion pet: shining iron-grey armour plates, a tail tip like a polished steel ball, brave friendly eyes.'),
    'sand_scorpion_3': ('sand_scorpion_2', 'a grown sand dune scorpion king pet: golden armour patterned like dunes, a small crown of red stones, big proud pincers.'),
    'dust_devil_2': ('dust_devil', 'an evolved sand spirit pet: a taller swirling sandstorm with a friendly face, little gold sparkles spinning inside.'),
    'dust_devil_3': ('dust_devil_2', 'a grown desert storm spirit pet: a tall graceful swirl of golden sand and wind, a ribbon of blue sky around it, calm wise face.'),
    'date_monkey_2': ('date_monkey', 'an evolved monkey pet: a neat palm-leaf cape, a little woven basket of dates on its back, a clever smile.'),
    'date_monkey_3': ('date_monkey_2', 'a grown golden date monkey king pet: golden fur, a crown of palm leaves and golden dates, a royal green cape.'),
    'sun_lizard_2': ('sun_lizard', 'an evolved lizard pet: bigger red-gold scales, a crest of flames along its back, a happy toothy grin.'),
    'sun_lizard_3': ('sun_lizard_2', 'a grown blazing sun dragon lizard pet: a sleek dragon-like lizard of gold and red, a ring of sunlight behind it, small wings of flame.'),
    'gem_beetle_2': ('gem_beetle', 'an evolved beetle pet: a clear crystal shell glowing with rainbow light, silver legs, a friendly face.'),
    'gem_beetle_3': ('gem_beetle_2', 'a grown rainbow jewel beetle king pet: a big shell of seven coloured gems, a golden horn like a crown, sparkles all around.'),
    'angry_camel_2': ('angry_camel', 'an evolved camel pet, now friendly: a brave camel with a bright woven saddle, a shield on its side, a calm smile.'),
    'angry_camel_3': ('angry_camel_2', 'a grown desert camel king pet: two big humps, a royal red-and-gold saddle with tassels and bells, a golden head chain.'),
    'jackal_thief_2': ('jackal_thief', 'an evolved jackal pet, now honest: a dark blue scarf instead of the mask, a small lantern, a loyal friendly face.'),
    'jackal_thief_3': ('jackal_thief_2', 'a grown moon shadow jackal pet: silver-grey fur, a midnight cape with a crescent moon clasp, glowing calm eyes.'),
    'cave_golem_2': ('cave_golem', 'an evolved golem pet: a round stone door body with gold lines carved on it, a friendly carved face, a small treasure chest held in its arms.'),
    'cave_golem_3': ('cave_golem_2', 'a grown mountain gate golem king pet: a huge stone gate body with golden carved patterns and gem eyes, mossy shoulders, a calm strong face.'),
    'oil_jar_2': ('oil_jar', 'an evolved jar pet: a shiny jar with copper patterns, a happy painted face, a little flame dancing in its mouth like a candle.'),
    'oil_jar_3': ('oil_jar_2', 'a grown blazing treasure jar pet: a grand golden-and-red jar with jewels around its neck, a crown of warm fire, a proud happy face.'),
    'jackal_chief_2': ('jackal_chief', 'an evolved jackal chief, now a hero: the same tall jackal with a clean white head wrap, a blue sash and a guard badge, a friendly confident grin.'),
    'jackal_chief_3': ('jackal_chief_2', 'a grown desert jackal king pet: shining golden fur, a royal sand-coloured cape, a golden crescent crown, a noble kind face.'),
    'marjana_2': ('marjana', 'Marjana grown more confident: the same braid and headscarf, now a bright orange tunic with a chalk-white sash, a small decorated jar under one arm, a wise smile.'),
    'marjana_3': ('marjana_2', 'Marjana as a wise star heroine: a deep blue tunic with little gold stars, a golden scarf, holding a glowing jar with stars inside, a calm bright smile.'),
    # 丑小鸭 (ugly_duckling)
    'pond_frog_2': ('pond_frog', 'an evolved frog pet: a bright green frog sitting on a big lily pad with a pink lotus flower on its head, friendly smile.'),
    'pond_frog_3': ('pond_frog_2', 'a grown water lily frog king pet: a big jade-green frog with a crown of water lilies, a cape of lily pads, sparkling water around it.'),
    'bully_turkey_2': ('bully_turkey', 'an evolved turkey pet, now friendly: shining red-and-bronze tail feathers, a neat red comb, a kind proud smile.'),
    'bully_turkey_3': ('bully_turkey_2', 'a grown blazing turkey king pet: a huge tail fan of flame-coloured feathers glowing like fire, a golden crown of feathers.'),
    'mud_eel_2': ('mud_eel', 'an evolved eel pet: a cleaner shiny river eel with golden stripes, long whiskers, a friendly face, swirling in clear water.'),
    'mud_eel_3': ('mud_eel_2', 'a grown marsh dragon pet: a long earthy dragon-like eel with small horns, mossy scales and flowing whiskers.'),
    'marsh_crane_2': ('marsh_crane', 'an evolved crane pet: elegant white-and-grey feathers, a red crown, standing gracefully among reeds, calm face.'),
    'marsh_crane_3': ('marsh_crane_2', 'a grown cloud crane pet: a majestic pure white crane with long flowing wing feathers like clouds, a red crown, flying among small clouds.'),
    'autumn_leaf_2': ('autumn_leaf', 'an evolved leaf spirit pet: a swirl of bright red maple leaves with a happy face, golden sparkles.'),
    'autumn_leaf_3': ('autumn_leaf_2', 'a grown golden autumn spirit pet: a graceful figure made of golden and red leaves, a crown of acorns, gentle autumn wind around it.'),
    'rain_cloud_2': ('rain_cloud', 'an evolved cloud pet: a fluffy white-and-blue cloud with a cheerful face, a little rainbow under it, tiny lightning sparks.'),
    'rain_cloud_3': ('rain_cloud_2', 'a grown rainbow cloud spirit pet: a big bright cloud with a rainbow sash, crackling golden lightning, a calm happy face.'),
    'frost_fox_2': ('frost_fox', 'an evolved fox pet: a snow-white fox with two fluffy tails, blue ice crystals on its ears, friendly eyes.'),
    'frost_fox_3': ('frost_fox_2', 'a grown aurora ice fox pet: a graceful white fox with three fluffy tails shimmering with green-and-blue aurora light.'),
    'big_hound_2': ('big_hound', 'an evolved hound pet: a strong brown dog with a blue scarf flying in the wind, ears up, a happy brave face.'),
    'big_hound_3': ('big_hound_2', 'a grown meadow hound king pet: a huge noble dog with a mane like grass in the wind, a golden collar, a proud kind face.'),
    'frozen_pike_2': ('frozen_pike', 'an evolved pike pet: shining silver-blue scales like ice, a friendlier face, a fin crest of clear ice.'),
    'frozen_pike_3': ('frozen_pike_2', 'a grown ice lake fish king pet: a big glittering fish of crystal ice with a crown of icicles and flowing fins.'),
    'blizzard_spirit_2': ('blizzard_spirit', 'an evolved snow spirit pet, now gentle: a swirl of soft snow with a calm smiling face, a little scarf, sparkling snowflakes.'),
    'blizzard_spirit_3': ('blizzard_spirit_2', 'a grown north wind snow king pet: a tall graceful spirit of white wind and snow with a crown of ice crystals and a flowing cloak of snowflakes.'),
    'little_swan_2': ('little_swan', 'Little Swan grown more: a pure white swan with wide shining wings, a little golden feather on the head, a confident gentle face.'),
    'little_swan_3': ('little_swan_2', 'a grown star swan pet: a majestic white swan with wings glittering with little golden stars, a soft halo of light, calm wise eyes.'),
    # 后羿射日 (houyi_suns)
    'cinder_sprite_2': ('cinder_sprite', 'an evolved spark pet: a bigger bright yellow flame ball with a happy face, sparkles like fireworks around it.'),
    'cinder_sprite_3': ('cinder_sprite_2', 'a grown blazing star spirit pet: a graceful figure of golden fire shaped like a little star with flowing flame ribbons.'),
    'crack_turtle_2': ('crack_turtle', 'an evolved turtle pet: a shell of smooth grey stone with green moss and a little flower, a friendly calm face.'),
    'crack_turtle_3': ('crack_turtle_2', 'a grown great earth turtle pet: a huge shell like a small mountain with tiny trees on it, a wise old face.'),
    'dust_mole_2': ('dust_mole', 'an evolved mole pet: shiny brown fur, a little miner helmet with a lamp, strong golden claws, a cheerful face.'),
    'dust_mole_3': ('dust_mole_2', 'a grown earth core mole king pet: dark velvet fur with glowing amber patterns, a crown of crystals, huge golden claws.'),
    'heat_mirage_2': ('heat_mirage', 'an evolved mirage pet: a shimmering rainbow ripple with a gentle smiling face, little floating lights.'),
    'heat_mirage_3': ('heat_mirage_2', 'a grown sky mirage spirit pet: a tall graceful shimmering figure showing a tiny floating palace inside, rainbow light.'),
    'flame_bird_2': ('flame_bird', 'an evolved fire bird pet: bright crimson feathers with gold tips, a long flowing fire tail, a proud friendly look.'),
    'flame_bird_3': ('flame_bird_2', 'a grown vermilion fire bird pet: a majestic red bird with long tail plumes of flame and a golden crest.'),
    'storm_ox_2': ('storm_ox', 'an evolved ox pet: dark blue cloud fur, golden horns with sparks, a calm strong face, a small bell on its collar.'),
    'storm_ox_3': ('storm_ox_2', 'a grown sky thunder ox pet: a huge ox standing on a storm cloud, horns of golden lightning, a mane of rolling clouds.'),
    'thirst_bat_2': ('thirst_bat', 'an evolved bat pet: deep blue wings with silver stars, a little crescent moon mark, a friendly face.'),
    'thirst_bat_3': ('thirst_bat_2', 'a grown moonlit night bat king pet: wide midnight wings sparkling with stars, a silver moon crown.'),
    'kunlun_tiger_2': ('kunlun_tiger', 'an evolved tiger pet: a white tiger with silver-blue stripes, a cloud-patterned scarf, snowflake marks, a brave kind face.'),
    'kunlun_tiger_3': ('kunlun_tiger_2', 'a grown Kunlun tiger king pet: a majestic white tiger with a mane of snowy wind, glowing blue stripes, a crown of ice peaks.'),
    'gold_crow_2': ('gold_crow', 'an evolved golden crow pet, now gentle: bright golden feathers like morning light, a friendly face, a small sun mark on its chest.'),
    'gold_crow_3': ('gold_crow_2', 'a grown three-legged golden sun bird king pet: radiant golden wings spread wide, a ring of sunlight behind it, a noble face.'),
    'big_sun_2': ('big_sun', 'an evolved sun pet, now friendly: a warm golden sun with a cheerful smiling face, gentle soft rays like petals.'),
    'big_sun_3': ('big_sun_2', 'a grown golden sun wheel pet: a grand radiant sun with a calm noble face, rays shaped like a golden wheel and crown.'),
    'jade_rabbit_2': ('jade_rabbit', 'Jade Rabbit grown more: a white rabbit with silver-tipped fur, a jade-green scarf, holding a small glowing medicine pot.'),
    'jade_rabbit_3': ('jade_rabbit_2', 'a grown moon palace jade rabbit pet: a graceful white rabbit with flowing silver moonlight robes, a crescent moon crown, a jade pestle glowing softly.'),
    # 木偶奇遇记 (pinocchio)
    'wood_termite_2': ('wood_termite', 'an evolved bug pet: a sturdy brown oak beetle with a shiny wooden-looking shell and a leaf on its back, a friendly face.'),
    'wood_termite_3': ('wood_termite_2', 'a grown ancient tree guardian beetle pet: a big beetle with a shell like old bark covered in moss and tiny mushrooms, a crown of twigs.'),
    'ink_blot_2': ('ink_blot', 'an evolved ink pet: a cheerful blob of rainbow ink with a happy face, a little paintbrush on top.'),
    'ink_blot_3': ('ink_blot_2', 'a grown book ink spirit pet: a graceful swirl of deep blue ink shaped like a little scholar with an open book and a quill.'),
    'coin_magpie_2': ('coin_magpie', 'an evolved magpie pet, now kind: silver-tipped feathers, a little red ribbon, carrying a letter instead of a coin.'),
    'coin_magpie_3': ('coin_magpie_2', 'a grown good-news golden magpie pet: shining golden and white feathers, a long elegant tail, a happy song.'),
    'wind_mouse_2': ('wind_mouse', 'an evolved mechanical mouse pet: polished brass body, gear ears that spin, a friendly face, bright sparks.'),
    'wind_mouse_3': ('wind_mouse_2', 'a grown thunder machine mouse pet: a sleek golden clockwork mouse with lightning bolt key and glowing blue gears.'),
    'candy_imp_2': ('candy_imp', 'an evolved candy pet: a cheerful lollipop sprite with a swirly rainbow head, a little sugar crown.'),
    'candy_imp_3': ('candy_imp_2', 'a grown rainbow candy fairy pet: a tiny graceful fairy made of glittering rainbow sugar with candy wings.'),
    'sea_crab_2': ('sea_crab', 'an evolved crab pet: an iron-grey shell with shiny claws, a small coral on its back, a brave friendly face.'),
    'sea_crab_3': ('sea_crab_2', 'a grown coral crab king pet: a big crab with a shell covered in colourful coral and pearls, a coral crown.'),
    'jelly_glow_2': ('jelly_glow', 'an evolved jellyfish pet: a glowing star-patterned jellyfish with soft golden tentacles, a gentle smile.'),
    'jelly_glow_3': ('jelly_glow_2', 'a grown deep sea lantern jellyfish pet: a big graceful jellyfish glowing like a lantern with flowing light ribbons.'),
    'show_marionette_2': ('show_marionette', 'an evolved puppet pet, now free: a smiling wooden puppet hero with cut strings hanging loose, a red cape, a little wooden sword.'),
    'show_marionette_3': ('show_marionette_2', 'a grown stage king puppet pet: a grand wooden puppet in a golden theatre costume with a crown and a velvet cape, no strings.'),
    'candy_coach_2': ('candy_coach', 'an evolved coach pet: a little chocolate coach with cookie wheels, a happy face, sprinkles.'),
    'candy_coach_3': ('candy_coach_2', 'a grown sweet dream caravan pet: a fancy wagon of pastel candy and cake with a striped roof and floating balloons.'),
    'great_shark_2': ('great_shark', 'an evolved shark pet, now friendly: a sleek blue shark with a smiling face, a little sailor scarf.'),
    'great_shark_3': ('great_shark_2', 'a grown deep sea shark king pet: a huge royal blue shark with silver fins, a crown of coral and a calm proud face.'),
    'talking_cricket_2': ('talking_cricket', 'the cricket grown more: a bright green cricket with shining wings and longer feelers, holding a tiny lantern, wise eyes.'),
    'talking_cricket_3': ('talking_cricket_2', 'a grown starry night singer cricket pet: an elegant emerald cricket with wings that glitter like a starry night and a small silver violin bow.'),
    # 绿野仙踪 (wizard_oz)
    'tornado_imp_2': ('tornado_imp', 'an evolved whirlwind pet: a bigger bright-blue whirlwind with a happy face and little clouds around it.'),
    'tornado_imp_3': ('tornado_imp_2', 'a grown storm king whirlwind pet: a grand swirling silver-blue tornado wearing a little cloud crown, small lightning flickers.'),
    'field_crow_2': ('field_crow', 'an evolved crow pet, now friendly: shining blue-black feathers, a little straw hat, a clever smile.'),
    'field_crow_3': ('field_crow_2', 'a grown night sky crow king pet: a large proud crow with feathers glittering like a starry night and a silver crest.'),
    'poppy_sprite_2': ('poppy_sprite', 'an evolved flower pet: a bright red poppy fairy with a petal skirt and awake happy eyes, a little leaf wand.'),
    'poppy_sprite_3': ('poppy_sprite_2', 'a grown dream flower queen pet: a graceful flower fairy in red and gold petals with a crown of poppies and floating sparkles.'),
    'grey_wolf_2': ('grey_wolf', 'an evolved wolf pet, now loyal: a silver-maned wolf with bright friendly eyes and a blue scarf.'),
    'grey_wolf_3': ('grey_wolf_2', 'a grown wasteland wolf king pet: a big noble wolf with a flowing silver mane and a calm proud face.'),
    'black_bee_2': ('black_bee', 'an evolved bee pet: a shiny armoured bee with metal-looking stripes, a friendly face, little sparks.'),
    'black_bee_3': ('black_bee_2', 'a grown thunder bee queen pet: an elegant golden-and-black bee with crystal wings and a tiny lightning crown.'),
    'river_sprite_2': ('river_sprite', 'an evolved river pet: a bigger clear blue river spirit with a friendly face and a lily pad hat.'),
    'river_sprite_3': ('river_sprite_2', 'a grown rapids spirit pet: a graceful flowing water spirit with waves like long hair and foam like a cape.'),
    'fighting_tree_2': ('fighting_tree', 'an evolved tree pet, now gentle: a friendly old oak with a smiling face in its bark, acorns and birds in its branches.'),
    'fighting_tree_3': ('fighting_tree_2', 'a grown forest guardian tree pet: a tall wise tree with glowing green leaves, a mossy beard and flowers around its roots.'),
    'kalidah_2': ('kalidah', 'an evolved Kalidah pet, now tame: a tiger-headed bear with softer fur, a calm face and a leaf collar.'),
    'kalidah_3': ('kalidah_2', 'a grown deep valley lord Kalidah pet: a big majestic tiger-headed bear with golden stripes and a stone crown.'),
    'winged_monkey_2': ('winged_monkey', 'an evolved winged monkey pet, now free: golden-tipped wings, a little golden circlet, a happy grin.'),
    'winged_monkey_3': ('winged_monkey_2', 'a grown sky monkey king pet: a proud monkey with huge shining white-gold wings and a royal red cape.'),
    'west_witch_2': ('west_witch', 'an evolved witch pet, now good: a little old witch with a kind smile, a small flame like a candle in her hand, a patched cloak.'),
    'west_witch_3': ('west_witch_2', 'a grown flame witch pet: a wise witch in a deep red cloak with warm friendly fire swirling gently around her.'),
    'cowardly_lion_2': ('cowardly_lion', 'the lion grown braver: a golden lion with a fuller mane, standing proudly, brave bright eyes, no tears.'),
    'cowardly_lion_3': ('cowardly_lion_2', 'a grown King of the Forest lion pet: a magnificent lion with a glowing golden mane and a small crown of leaves, calm and brave.'),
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
