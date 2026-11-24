// 三只山羊过桥 · 主线与闲聊（蓝本：挪威民间故事《三只山羊嘎啦嘎啦》，公有领域；文字为本项目自己改写，情节改温和：
// 巨怪不会被伤害，他只是又孤单又睡不着；最后大家一起修桥，他当了守桥人）
// 写法同前三本：@角色id 开头表示谁在说话；「English ｜ 中文」双语；{hero} = 孩子起的名字。
// 分支剧情（GDD §10.5）：# checkpoint / # fail: 原因 / VAR 变量。过场（GDD §10.8）：每章 # stage 开场，至少一处动手或跟读。
// 主题词：small / big / bigger / biggest、bridge、river、grass、hill、hungry、wait、brother。
VAR hero = "勇者"
VAR kind = 0
VAR flower = false

=== g1 ===
# stage: hillside
# place: goat_b 1180 left
# place: goat_m 980 left
# place: goat_s 780 left
# enter: hero 420
# emote: goat_s 💧
@goat_s Baa… I am so hungry. ｜ 咩……我好饿。
@goat_m Me too. There is no grass on our hill. ｜ 我也是。我们的山坡上一根草也没有了。
# jump: goat_s
# emote: goat_s !
@goat_s Oh! Hello! Who are you? ｜ 哦！你好！你是谁？
@hero I am {hero}. I fell into this storybook. ｜ 我是 {hero}，我掉进这本故事书里来了。
@goat_s I am Little Horn. I am the small goat. ｜ 我叫小角，我是小山羊。
@goat_m I am Middle Horn. I am bigger. ｜ 我叫中角，我比他大一点。
# jump: goat_b
@goat_b And I am Big Horn. I am the biggest! ｜ 我叫大角，我是最大的！
Three goats: small, bigger, and the biggest. But all three are very, very hungry. ｜ 三只山羊：小的、大一点的、最大的。可是三只都饿极了。
# prop: grass 🌿 600
@goat_s Look, {hero}. This is the last little grass on our hill. ｜ 你看，{hero}，这是我们山坡上最后一小撮草。
# drag: grass goat_s Give the grass to Little Horn. ｜ 把草拿给小角。
# unprop: grass
# emote: goat_s ♥
@goat_s Thank you! Mmm… but it is so small. ｜ 谢谢你！嗯……可是它太少了。
# walk: goat_s 1500
# face: goat_s right
# emote: goat_s !
@goat_s Look! Over the river! The grass is green and tall! ｜ 快看！河对岸！那里的草又绿又高！
# walk: hero 1360
@goat_m There is a bridge over the river. But… ｜ 河上有一座桥。可是……
@goat_b But a troll lives under it. Everybody says so. ｜ 可是桥下面住着一个巨怪，大家都这么说。
# emote: goat_s 💧
@goat_s A troll? I am scared. ｜ 巨怪？我害怕。
# checkpoint
# place: goat_b 1180 left
# place: goat_m 980 right
# place: goat_s 1500 left
# place: hero 1360 right
# emote: goat_m ?
@goat_m What do we do? Stay here, or go to the green grass? ｜ 我们怎么办？待在这里，还是去对岸吃青草？
* [Stay here and wait for rain. ｜ 待在这里，等下雨。]
  -> stay_hill
* [Let's go to the green grass together! ｜ 我们一起去对岸吃青草！]
  @hero Let's go to the green grass together! ｜ 我们一起去对岸吃青草！ # speak
  # jump: goat_s
  # jump: goat_m
  @goat_s Together? OK! I am not so scared with a friend. ｜ 一起去？好！有朋友在，我就没那么怕了。
- @goat_b Go first, little ones. I will come after my nap. ｜ 你们先走，小家伙们。我睡个午觉就来。
# exit: goat_b left
There is an old wooden sign at the top of the hill. ｜ 山顶上立着一块旧木头路牌。
# checkpoint
# place: goat_m 980 right
# place: goat_s 1500 left
# place: hero 1360 right
# prop: sign 🪧 1180
Bridge: go down the hill. Cave: go up the hill. ｜ 路牌上写的是英文，仔细读一读！
@goat_s Where is the bridge? ｜ 桥在哪边？
* [Go up the hill. ｜ 往山上走。]
  -> wrong_cave
* [Go down the hill. ｜ 往山下走。]
  @hero Go down the hill! ｜ 往山下走！
  # unprop: sign
  # jump: goat_s
  @goat_s Down, down, down! ｜ 下山，下山，下山！
- # enter: grass_locust 1900 right # emote: goat_m !
  Bzzz! A cloud of grey bugs flies over the hill. ｜ 嗡嗡嗡！一群灰色的虫子飞过了山坡。
@goat_m Locusts! They ate all our grass! ｜ 是蝗虫！我们的草全是被它们吃光的！
# run: grass_locust 1650
@goat_s Now they want to eat my ears! ｜ 现在它们还想啃我的耳朵！
# battle: g_b1 # explore: dry_hill
-> DONE

= stay_hill
@hero Let's stay here and wait for rain. ｜ 我们待在这里，等下雨吧。
You wait one day. You wait two days. No rain comes. ｜ 你们等了一天，又等了两天，一滴雨也没下。
@goat_s Baa… I am too hungry to walk now. ｜ 咩……我饿得走不动了。
# fail: 山坡上已经没有草了，等下去只会越来越饿。要勇敢地出发，去河对岸找青草！
-> DONE

= wrong_cave
@hero Go up the hill! ｜ 往山上走！
You climb and climb. At the top there is a dark, cold cave. ｜ 你们爬啊爬，山顶上只有一个又黑又冷的山洞。
@goat_s This is not a bridge. And there is no grass here! ｜ 这不是桥，这里也没有草！
# fail: 路牌上写着 Bridge: go down the hill —— 去桥要往山下走。回去再读一遍路牌吧！
-> DONE

=== g2 ===
# stage: river_path
# place: ferryman 1450 left
# enter: goat_s 520
# enter: goat_m 380
# enter: hero 660
The path goes down to a wide, fast river. The water is loud: splash, splash! ｜ 小路一直通到一条又宽又急的河边，河水哗啦哗啦地响。
# prop: boat 🛶 1300
@goat_s A boat! Can we go in the boat? ｜ 有船！我们能坐船过去吗？
# walk: hero 1150
@ferryman Hello, little ones. I am Old River, the boatman. ｜ 你们好，小家伙们。我是摆渡人老河。
# emote: ferryman 💧
@ferryman But my boat has a big hole. It cannot swim today. ｜ 可是我的船破了个大洞，今天下不了水。
@goat_m Oh no. Then how do we cross the river? ｜ 糟了，那我们怎么过河？
@ferryman There is an old bridge, up the river. Walk with the water on your left. ｜ 往上游走有一座旧桥。走的时候，让河水在你们的左手边。
# emote: goat_s ?
@goat_s The water is not so deep here. Can we just swim? ｜ 这里的水好像不太深，我们直接游过去行吗？
# checkpoint
# place: ferryman 1450 left
# place: goat_s 520 right
# place: goat_m 380 right
# place: hero 1150 left
* [Yes, let's jump in and swim! ｜ 好，跳下去游过去！]
  -> swim_river
* [No. The river is too fast. Let's find the bridge. ｜ 不行，水太急了。我们去找桥。]
  @hero No. The river is too fast. ｜ 不行，河水太急了。 # speak
  @ferryman Good child. Fast water is not for swimming. ｜ 好孩子。急水可不能游。
- # unprop: boat # walk: hero 1700 # walk: goat_s 1560 # walk: goat_m 1420
  You walk up the river. The water is on your left. ｜ 你们沿着河往上游走，河水在你们的左手边。
# enter: bird 1850 right
# emote: bird 💧
@bird Tweet, tweet! My nest fell down! ｜ 啾啾！我的鸟窝掉下来了！
@goat_s A little bird is crying. Her nest is in the water! ｜ 一只小鸟在哭，她的窝掉进水里了！
# checkpoint
# place: goat_s 1560 right
# place: goat_m 1420 right
# place: hero 1700 right
# place: bird 1850 left
* [Help the bird get her nest. ｜ 帮小鸟把窝捞上来。]
  ~ kind = kind + 1
  @hero Wait, little bird. We will help you. ｜ 等等，小鸟，我们来帮你。
  # prop: nest 🪺 1640
  # drag: nest bird Give the nest back to the bird. ｜ 把鸟窝还给小鸟。
  # unprop: nest
  # emote: bird ♥
  # jump: bird
  @bird Thank you! You are kind. I will sing for you every morning! ｜ 谢谢你们！你们真好。我每天早上都给你们唱歌！
* [We have no time. Let's go. ｜ 我们没时间了，走吧。]
  @hero Sorry, little bird. We are in a hurry. ｜ 对不起，小鸟，我们在赶路。
  @bird Tweet… ｜ 啾……
- # enter: river_crab 1900 right # emote: goat_m !
  Click, clack! Something big walks out of the water. ｜ 咔嚓，咔嚓！有个大家伙从水里爬了出来。
@goat_m A big crab! Look at those claws! ｜ 是一只大螃蟹！看那对大钳子！
# timing: dodge river_crab hero Jump! ｜ 跳开！
@goat_s It wants to pinch my tail! ｜ 它想夹我的尾巴！
# battle: g_b2 # explore: river_path
-> DONE

= swim_river
@hero Yes! Let's jump in and swim! ｜ 好！跳下去游过去！
Splash! The water is cold and very fast. ｜ 扑通！河水又冷又急。
@goat_s Help! The water is pulling me away! ｜ 救命！水把我冲走了！
@ferryman Hold my stick! Quick! ｜ 快抓住我的竹竿！
# fail: 河水又宽又急，下去游非常危险。摆渡人说了往上游走有桥 —— 过河要走桥！
-> DONE

=== g3 ===
# stage: old_bridge
# place: miller 300 right
# enter: goat_s 620
# enter: goat_m 480
# enter: hero 760
At last you see the bridge. It is old and made of wood. ｜ 你们终于看到了那座桥。它又旧又是木头做的。
@miller Hello, dears. I am Granny Miller. My mill is by the river. ｜ 你们好，孩子们。我是磨坊奶奶，我的磨坊就在河边。
@miller Be careful. The troll is under the bridge. He gets very angry. ｜ 小心哦，巨怪就在桥下面，他脾气可大了。
@goat_m Who goes first? ｜ 谁先过去？
# emote: goat_s 💧
@goat_s Me… I am the smallest. Maybe he will not see me. ｜ 我……我最小。也许他看不见我。
# walk: goat_s 1000
Trip, trap, trip, trap. Little Horn walks onto the bridge. ｜ 嗒嗒，嗒嗒。小角走上了木桥。
# shake
# enter: troll 1500 right
# emote: troll 💢
@troll WHO is walking on MY bridge?! ｜ 是谁在我的桥上走？！
@goat_s It… it is only me. Little Horn. I am the small goat. ｜ 是……是我，小角。我是小山羊。
@troll I am going to take you to my cave! ｜ 我要把你抓回我的山洞去！
# emote: goat_s 💧
@goat_s What do I say, {hero}?! ｜ {hero}，我该怎么说？！
# checkpoint
# place: miller 300 right
# place: goat_m 480 right
# place: hero 760 right
# place: goat_s 1000 right
# place: troll 1500 left
* [Run back home! ｜ 快跑回家！]
  -> run_home
* [Fight the troll all alone! ｜ 一个人跟巨怪打！]
  -> fight_alone
* [Wait for my big brother. He is bigger. ｜ 等我的哥哥吧，他更大。]
  @hero Say: wait for my bigger brother! ｜ 说：等我的哥哥吧，他更大！
  @goat_s Wait for my big brother. He is bigger than me! ｜ 等我的哥哥吧，他比我大！
- # emote: troll ?
  @troll Bigger? Hmm… A bigger goat is a better goat. ｜ 更大的？嗯……大一点的山羊更好。
@troll Go! Go away, little one! ｜ 走吧！走开，小家伙！
# walk: goat_s 1780
# jump: goat_s
@goat_s I did it! I am on the other side! ｜ 我过来了！我到对岸了！
# exit: troll right
# emote: troll 💢
@troll Grrr. And stop all that trip-trap! I want to sleep! ｜ 哼。还有，别再嗒嗒嗒地吵了！我要睡觉！
# enter: pebble_imp 1300 right
# enter: ember_fly 1500 right
The troll kicks the stones under the bridge. Two angry stones roll out, and a fire bug flies after them! ｜ 巨怪踢了一脚桥下的石头，两块气呼呼的石头滚了出来，后面还跟着一只火萤虫！
# tap: pebble_imp Point at the rolling stone! ｜ 指一指滚过来的石头！
@miller Watch out, dears! ｜ 小心，孩子们！
# battle: g_b3
-> DONE

= run_home
@hero Run back home, Little Horn! ｜ 快跑回家，小角！
Little Horn runs back up the hill. There is still no grass at home. ｜ 小角跑回了山坡上，家里还是一根草也没有。
@goat_s Baa… now I am safe, but I am still hungry. ｜ 咩……现在安全了，可我还是饿。
# fail: 跑回家又回到没有草的山坡了。小角最小，可以用脑子：告诉巨怪「等我更大的哥哥」！
-> DONE

= fight_alone
@hero Fight him, Little Horn! ｜ 跟他打，小角！
Little Horn puts his little horns down and runs. Bonk! The troll does not even move. ｜ 小角低下小小的角冲过去。咚！巨怪连动都没动一下。
@troll Ha! Your horns are too small! ｜ 哈！你的角太小啦！
# fail: 小角太小了，一个人打不过巨怪。最小的山羊要用脑子：告诉巨怪「等我更大的哥哥」！
-> DONE

=== g4 ===
# stage: old_bridge
# place: miller 300 right
# place: goat_s 1780 left
# place: hero 760 right
# enter: goat_m 620
@goat_m My turn. I am bigger than Little Horn. ｜ 该我了，我比小角大。
@miller Be brave, Middle Horn. ｜ 勇敢点，中角。
# walk: goat_m 1000
Trip, TRAP, trip, TRAP. The bridge creaks a little more. ｜ 嗒嗒，咚咚，嗒嗒，咚咚。木桥吱呀得更响了。
# shake
# enter: troll 1500 right
# emote: troll 💢
@troll WHO is walking on MY bridge again?! ｜ 又是谁在我的桥上走？！
@goat_m It is me, Middle Horn. I am the bigger goat. ｜ 是我，中角。我是大一点的山羊。
@troll Bigger, are you? Then answer my riddle! ｜ 大一点？那就猜猜我的谜语！
@troll A mouse, a goat and a troll. Who is the biggest? ｜ 一只老鼠、一只山羊和一个巨怪，谁最大？
# checkpoint
# place: miller 300 right
# place: goat_s 1780 left
# place: hero 760 right
# place: goat_m 1000 right
# place: troll 1500 left
# emote: goat_m ?
* [The mouse is the biggest. ｜ 老鼠最大。]
  -> riddle_wrong
* [The troll is the biggest. ｜ 巨怪最大。]
  @hero The troll is the biggest! ｜ 巨怪最大！ # speak
  # emote: troll ♥
  @troll Yes! I AM the biggest! Ha, ha! ｜ 对！我就是最大的！哈哈！
- @troll Now, I will take YOU to my cave. ｜ 现在，我要把你抓回山洞去。
@goat_m Wait! My brother is coming. He is bigger than me. ｜ 等一下！我哥哥就要来了，他比我还大。
# checkpoint
# place: miller 300 right
# place: goat_s 1780 left
# place: hero 760 right
# place: goat_m 1000 right
# place: troll 1500 left
@troll Is he? Is he really bigger? Do not lie to a troll! ｜ 是吗？他真的更大吗？可别骗巨怪！
* [Say: "No. I am the biggest goat of all." ｜ 说：「不，我才是最大的山羊。」]
  -> lie_biggest
* [Say: "Yes. He is the biggest of us three." ｜ 说：「是的，他是我们三个里最大的。」]
  @goat_m Yes. Big Horn is the biggest of us three. ｜ 是的，大角是我们三个里最大的。
  @troll Then I will wait for the biggest. Go! ｜ 那我就等最大的那个。走吧！
- # walk: goat_m 1650
  # cam: 1200
  Crack! One old board breaks under Middle Horn's feet! ｜ 咔嚓！中角脚下的一块旧木板断了！
# shake
# timing: flap goat_m Help Middle Horn jump! ｜ 帮中角跳过去！
# jump: goat_m
@goat_m Phew! I am over! ｜ 呼！我过来了！
@goat_s Big brother! ｜ 哥哥！
# exit: troll right
# enter: spark_hog 1300 right
# enter: pebble_imp 1500 right
The broken board falls into the water. A grumpy spiky hog climbs out, all wet and full of sparks. ｜ 断掉的木板掉进了水里，一只浑身湿透、冒着电火花的刺猬气呼呼地爬了上来。
@miller This old bridge is falling apart. Nobody fixes it. ｜ 这座旧桥都快散架了，谁也不来修。
# battle: g_b4 # explore: bridge_planks
-> DONE

= riddle_wrong
@hero The mouse is the biggest! ｜ 老鼠最大！
@troll A MOUSE? A mouse is tiny! You do not know big and small! ｜ 老鼠？老鼠那么小！你连大和小都分不清！
# fail: 老鼠最小，巨怪最大：mouse < goat < troll。the biggest 是「最大的」，再想一想！
-> DONE

= lie_biggest
@goat_m No. I am the biggest goat of all. ｜ 不，我才是最大的山羊。
@troll Then why does your brother sleep up there, on the hill? He is twice as big as you! ｜ 那山坡上睡觉的那只是谁？他有你两个那么大！
@troll You lied to me! Now you stay on my bridge! ｜ 你骗我！现在你就待在我的桥上吧！
# fail: 中角说了谎 —— 大角才是最大的。说谎会被拆穿，说实话才能过桥！
-> DONE

=== g5 ===
# stage: under_bridge
# enter: hero 300
# enter: goat_s 440
@goat_s {hero}, why is the troll so angry? ｜ {hero}，巨怪为什么那么凶？
@hero Let's go and see. Quietly. ｜ 我们去看看吧，轻轻地。
Under the bridge it is dark and wet. Water drips: drip, drop, drip. ｜ 桥下面又黑又潮，水滴滴答答地往下落。
# prop: bed 🛏️ 900
# prop: picture 🖼️ 1100
There is a tiny bed made of leaves, and an old drawing on a stone. ｜ 那里有一张树叶铺的小床，石头上有一张旧旧的画。
@goat_s Look. The drawing has a troll and… lots of friends. ｜ 你看，画上有一个巨怪，还有……好多朋友。
# place: troll 1500 left
# emote: troll 💧
The troll sits by the water. He is not angry now. He is crying. ｜ 巨怪坐在水边。他现在没有生气，他在哭。
@troll Long ago, everybody came to my bridge. We sang and we played. ｜ 很久以前，大家都来我的桥上，我们一起唱歌、一起玩。
@troll Then the bridge got old. Nobody fixed it. Nobody came to see me. ｜ 后来桥旧了，没人修，也没人来看我了。
@troll And all day: trip, trap, trip, trap on my roof! I can never sleep. ｜ 还一整天在我的屋顶上嗒嗒嗒，我从来都睡不好。
# emote: goat_s ?
@goat_s Oh. The bridge is his roof! ｜ 哦，原来桥是他的屋顶！
# checkpoint
# place: hero 300 right
# place: goat_s 440 right
# place: troll 1500 left
* [Laugh at him: "A troll that cries!" ｜ 笑话他：「巨怪还会哭！」]
  -> laugh_troll
* [Throw a stone at him. ｜ 朝他扔石头。]
  -> stone_troll
* [Say hello kindly. ｜ 友好地打个招呼。]
  ~ kind = kind + 1
  # walk: hero 1200
  @hero Hello. I am sorry you are sad. ｜ 你好。你难过，我也很难过。 # speak
  # face: troll left
  # emote: troll !
  @troll You… you are not scared of me? ｜ 你……你不怕我？
  @hero A little. But you look lonely, not bad. ｜ 有一点。可你看起来是孤单，不是坏。
- # checkpoint
  # place: hero 1200 right
  # place: goat_s 440 right
  # place: troll 1500 left
  @goat_s I have a flower from the green side. Can I give it to him? ｜ 我从对岸带了一朵花，可以送给他吗？
* [Yes! Give him the flower. ｜ 可以！把花送给他。]
  ~ flower = true
  ~ kind = kind + 1
  # prop: flower 🌼 1000
  # drag: flower troll Give the flower to the troll. ｜ 把花送给巨怪。
  # unprop: flower
  # emote: troll ♥
  @troll For me? Nobody gave me a flower in a hundred years! ｜ 给我的？一百年都没人送过我花了！
* [Keep it. He may get angry again. ｜ 留着吧，他说不定又会生气。]
  @goat_s OK… I will keep it in my pocket. ｜ 好吧……我先放在口袋里。
- # shake
  # enter: river_pike 1900 right
  # emote: troll !
  Splash! A huge fish with a huge mouth jumps out of the dark water! ｜ 哗啦！一条长着大嘴巴的大鱼从黑漆漆的水里跳了出来！
@troll The big pike! It wants to eat my bed and my drawing! ｜ 是大嘴狗鱼！它想吃我的床和我的画！
@hero Stand back! We will help you! ｜ 往后站！我们来帮你！
# battle: g_b5 # explore: under_bridge
-> DONE

= laugh_troll
@hero Ha, ha! A troll that cries! ｜ 哈哈！巨怪还会哭！
# emote: troll 💢
@troll You laugh at me?! Get out from under my bridge! ｜ 你们笑话我？！从我的桥底下出去！
# fail: 别人难过的时候被笑话，会更伤心、更生气。先想一想他为什么哭，友好地跟他说话吧。
-> DONE

= stone_troll
@hero Take that, troll! ｜ 看石头，巨怪！
The stone hits the troll's tiny bed. The leaves fly everywhere. ｜ 石头砸中了巨怪的小床，树叶飞得到处都是。
@troll My bed! My only bed! ｜ 我的床！我唯一的床！
# fail: 朝别人扔石头会伤到人，也弄坏了他的家。巨怪在哭，他需要的是一句友好的话。
-> DONE

=== g6 ===
# stage: hillside
# place: goat_b 1180 left
# enter: hero 500
# enter: goat_s 360
Now you must bring Big Horn. You go back up the hill. ｜ 现在要把大角带过来了。你们回到了山坡上。
# emote: goat_b 💤
Big Horn is still sleeping. Snore… snore… ｜ 大角还在睡觉。呼……呼……
@goat_s Big brother! Wake up! ｜ 哥哥！快醒醒！
# tap: goat_b Wake Big Horn up! ｜ 叫醒大角！
# jump: goat_b
# emote: goat_b !
@goat_b Huh? What? Is it dinner time? ｜ 嗯？什么？开饭啦？
@goat_s The troll is waiting for you on the bridge! ｜ 巨怪在桥上等你呢！
# emote: goat_b 💢
@goat_b The troll? I will push him into the river with my big horns! ｜ 巨怪？我要用我的大角把他顶进河里！
{ kind >= 1:
  @goat_s Wait, brother. He is not so bad. He is lonely. ｜ 等等，哥哥。他没那么坏，他只是孤单。
}
# checkpoint
# place: goat_b 1180 left
# place: hero 500 right
# place: goat_s 360 right
# emote: goat_b ?
@goat_b So what do you want me to do? ｜ 那你们要我怎么做？
* [Be strong, but be kind. ｜ 要勇敢，也要善良。]
  @hero Be strong, but be kind. ｜ 要勇敢，也要善良。 # speak
  # emote: goat_b ♥
  @goat_b Strong and kind. OK, I can do both! ｜ 又勇敢又善良。好，两样我都做得到！
* [Push him into the deep water! ｜ 把他顶进深水里！]
  -> push_deep
- # walk: goat_b 1700 # walk: hero 1560 # walk: goat_s 1420
  You walk down the hill together. Big Horn is so big that the ground shakes a little. ｜ 你们一起走下山坡。大角个子太大了，地面都轻轻地抖。
# enter: bridge_bat 1900 right
# enter: stone_ram 1900 right
# emote: goat_b 💢
On the path stands a big ram made of stone, with bats all around it. ｜ 小路上站着一头石头做的大公羊，身边还飞着几只蝙蝠。
@goat_b Out of my way, stone head! ｜ 让开，石头脑袋！
# timing: dodge stone_ram hero Jump! ｜ 跳开！
# battle: g_b6
-> DONE

= push_deep
@hero Push him into the deep water! ｜ 把他顶进深水里！
@goat_b Into the deep water? But… what if he cannot swim? ｜ 顶进深水里？可是……万一他不会游泳呢？
@goat_s Brother, that is too much! ｜ 哥哥，那太过分了！
# fail: 我们要拦住巨怪、过桥吃草，不是要伤害他。把他顶进深水太危险了。要勇敢，也要善良！
-> DONE

=== g7 ===
# stage: old_bridge
# place: miller 300 right
# place: goat_s 1780 left
# place: goat_m 1660 left
# place: hero 760 right
# enter: goat_b 600
@miller My, my. What a big goat! ｜ 哎哟哟，好大的一只山羊！
# walk: goat_b 1000
TRIP. TRAP. TRIP. TRAP. The whole bridge shakes. ｜ 咚！咚！咚！咚！整座桥都在晃。
# shake
# shake
# enter: troll 1450 right
# emote: troll 💢
@troll WHO is stomping on MY bridge?! ｜ 是谁在我的桥上咚咚咚？！
@goat_b It is I, Big Horn! The biggest goat! ｜ 是我，大角！最大的山羊！
{ flower:
  # emote: troll ?
  @troll The biggest… You are the brother of the goat with the flower? ｜ 最大的……你是那只送我花的小山羊的哥哥？
  @troll I… I do not know. I am so tired. And so hungry. ｜ 我……我也不知道了。我好累，也好饿。
}
@troll Nobody is crossing my bridge without a fight! I will not be alone again! ｜ 不跟我打一架，谁也别想过桥！我不要再一个人了！
# checkpoint
# place: miller 300 right
# place: goat_s 1780 left
# place: goat_m 1660 left
# place: hero 760 right
# place: goat_b 1000 right
# place: troll 1450 left
# emote: goat_s ?
@goat_s {hero}, the bridge is so old. What if it breaks? ｜ {hero}，这座桥那么旧，万一断了怎么办？
* [Break the bridge, then he can't stop us. ｜ 把桥弄断，他就拦不住我们了。]
  -> break_bridge
* [Fight on the strong end of the bridge. ｜ 到桥头结实的地方去打。]
  @hero Come to the strong end of the bridge! ｜ 到桥头结实的地方来！
  # walk: goat_b 860
  # walk: troll 1200
  @goat_b Good idea. Here the boards are new and strong. ｜ 好主意，这里的木板又新又结实。
- # run: troll 980
  # timing: dodge troll hero Jump! ｜ 跳开！
  @troll Grrraaah! ｜ 吼——！
@goat_b {hero}, stand with me! ｜ {hero}，和我站在一起！
# battle: g_boss # explore: troll_gate
-> DONE

= break_bridge
@hero Break the bridge! ｜ 把桥弄断！
Crack, crack, CRASH! The middle of the bridge falls into the river. ｜ 咔嚓，咔嚓，轰隆！桥的中间掉进了河里。
@goat_s Oh no! Now Big Horn can never cross! And the troll has no roof! ｜ 糟了！这下大角再也过不了河了！巨怪的屋顶也没了！
# fail: 桥断了，谁都过不了河，巨怪也没了家。要保护桥，到桥头结实的地方去对付巨怪！
-> DONE

=== g8 ===
# stage: green_meadow
# place: troll 1150 left
# place: goat_b 960 right
# place: goat_m 820 right
# place: goat_s 680 right
# place: hero 520 right
# place: miller 300 right
Bonk! With one big push, Big Horn sends the troll into the shallow water by the bank. ｜ 咚！大角用力一顶，巨怪掉进了岸边的浅水里。
The water is only up to his knees. He is wet, but he is not hurt. ｜ 水才到他的膝盖，他湿透了，但一点也没受伤。
# emote: troll 💧
He climbs out and sits on the grass. He looks so tired. ｜ 他爬上岸，坐在草地上，看上去累极了。
@troll I lost. Now everybody will go away again. ｜ 我输了。现在大家又都要走了。
@goat_b We will not go away. But you must stop scaring everybody. ｜ 我们不会走。可你不能再吓唬大家了。
@troll I am sorry. I was angry because I was tired and alone. ｜ 对不起。我生气，是因为我太累、太孤单了。
# checkpoint
# place: troll 1150 left
# place: goat_b 960 right
# place: goat_m 820 right
# place: goat_s 680 right
# place: hero 520 right
# place: miller 300 right
# emote: goat_m ?
@goat_m What can we do for the troll? ｜ 我们能为巨怪做点什么？
* [Let's fix the bridge together! ｜ 我们一起把桥修好吧！]
  ~ kind = kind + 1
  @hero Let's fix the bridge together! ｜ 我们一起把桥修好吧！
  # prop: board 🪵 700
  # drag: board troll Give the new board to the troll. ｜ 把新木板递给巨怪。
  # unprop: board
  @miller I have boards at my mill. And soft wool for a quiet roof! ｜ 我的磨坊里有木板，还有软软的羊毛，铺在屋顶上就不吵了！
  # emote: troll ♥
  @troll A new bridge… and a quiet roof? I can sleep again! ｜ 新的桥……还有不吵的屋顶？我又能睡好觉了！
* [Just say goodbye and eat the grass. ｜ 说声再见，去吃草吧。]
  @hero Goodbye, troll. Be nice from now on. ｜ 再见，巨怪。以后要友好哦。
  @troll Goodbye… ｜ 再见……
- # jump: goat_s # jump: goat_m # jump: goat_b
  The goats eat the green grass. Munch, munch, munch! They get fat and happy. ｜ 山羊们吃起了青草，嚼呀嚼呀嚼，吃得又胖又开心。
The colors come back to the story. The river is blue, the grass is green, and the bridge is brown and strong. ｜ 故事的颜色回来了：河水变蓝了，青草变绿了，木桥又结实又是好看的棕色。
{ kind >= 3:
  @troll {hero}, you were kind to a bird, to a sad troll, and to everyone. I want to be the keeper of this bridge. ｜ {hero}，你对小鸟、对难过的巨怪、对每一个人都那么好。我想当这座桥的守桥人。
  @troll Everybody can cross. And I will ring a bell to say: welcome! ｜ 谁都可以过桥。我会摇响铃铛说：欢迎你！
- else:
  @troll I will stay under my bridge. But I will not shout anymore. I promise. ｜ 我还住在桥下面，可我再也不吼了，我保证。
}
{ flower:
  # emote: troll ♥
  @troll And I will plant flowers on my bridge. Little Horn's flower was the first. ｜ 我还要在桥上种满花。小角送我的那朵，是第一朵。
}
# enter: bird 1800 right
# emote: bird ♪
@bird Tweet, tweet! A happy song for a happy bridge! ｜ 啾啾！给快乐的桥唱一首快乐的歌！
@goat_s Big, bigger, biggest… and kind! ｜ 小的、大的、最大的……还有善良的！
# walk: goat_b 700
# jump: goat_b
@goat_b {hero}, the grass is good, but adventures are better. Can I come with you? ｜ {hero}，青草很好吃，可是冒险更好玩。我能跟你一起去吗？
@goat_s Take him! His horns are the strongest! ｜ 带上他吧！他的角最厉害！
The story is finished. ｜ 故事讲完了。
# clear
-> DONE

=== npc_goat_s ===
{ kind >= 3:
  @goat_s Small is OK! A small goat with a kind friend can cross any bridge. ｜ 小也没关系！小山羊有善良的朋友，什么桥都能过。
- else:
  @goat_s Baa! The grass on this side is so green! ｜ 咩！这边的草真绿！
}
-> DONE

=== npc_goat_m ===
@goat_m Riddle time! What is bigger than a goat but smaller than a troll? ｜ 猜谜时间！什么比山羊大、比巨怪小？
@goat_m A cow! Ha, ha! ｜ 一头牛！哈哈！
-> DONE

=== npc_miller ===
@miller Bread from my mill and potions from my pot. Take what you need, dear. ｜ 磨坊的面包，锅里的药水，需要什么就拿吧，孩子。
-> DONE

=== npc_ferryman ===
{ flower:
  @ferryman The troll gave me a flower today! Can you believe it? ｜ 今天巨怪送了我一朵花！你敢信吗？
- else:
  @ferryman Helmets, boots and hammers. Strong things for crossing bridges. ｜ 头盔、靴子和锤子，过桥用的结实东西。
}
-> DONE
