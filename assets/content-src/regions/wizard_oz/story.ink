// 绿野仙踪 · 主线与闲聊（蓝本：L. Frank Baum《The Wonderful Wizard of Oz》1900，公有领域；文字为本项目自己改写，照原书写：
// 银鞋子（不是电影里的红鞋）、卡利达兽、飞猴、金帽子、一桶水、南方的好女巫；不用 1939 年电影或任何动画的台词和造型。
// 情节改温和：东方女巫被房子压住后只剩一双银鞋，西方女巫被水浇到只是缩小跑掉）
// 写法同前几本：@角色id 开头表示谁在说话；「English ｜ 中文」双语；{hero} = 孩子起的名字。
// 分支剧情（GDD §10.5）：# checkpoint / # fail: 原因 / VAR 变量。过场（GDD §10.8）：每章 # stage 开场，至少一处动手或跟读。
// 主题词：颜色 yellow / green / blue / silver / gold、身体 brain / heart / head / eye / leg / arm、courage / brave / afraid、
// home / house / farm / aunt / uncle、road / city / gate / king / balloon / water。
VAR hero = "勇者"
VAR kind = 0
VAR brave = false

=== z1 ===
# stage: kansas_farm
# place: dorothy 1000 left
# place: toto 1120 left
# enter: hero 420
On a grey farm in Kansas, a little girl lives with her aunt and uncle. ｜ 在堪萨斯一片灰扑扑的农场上，住着一个小女孩和她的婶婶、叔叔。
@dorothy Hello! I am Dorothy, and this is my little dog, Toto. ｜ 你好！我叫多萝西，这是我的小狗托托。
# walk: hero 800
@hero Hello! I am {hero}. I fell into this storybook. ｜ 你好！我是 {hero}，我掉进这本故事书里来了。
# shake
@dorothy Look at the sky! A big wind is coming. It is a cyclone! ｜ 看天上！大风要来了，是龙卷风！
# emote: toto !
# run: toto 1500
@dorothy Oh no! Toto is afraid. He is running under the bed! ｜ 哎呀！托托害怕了，钻到床底下去了！
# checkpoint
# place: dorothy 1000 left
# place: toto 1500 left
# place: hero 800 right
@dorothy What do we do, {hero}? ｜ {hero}，我们怎么办？
* [Leave Toto. Run! ｜ 别管托托了，快跑！]
  -> leave_toto
* [Get Toto, and hold him tight! ｜ 抱起托托，紧紧抱住他！]
  @hero Get Toto, and hold him tight! ｜ 抱起托托，紧紧抱住他！ # speak
  # walk: dorothy 1450
  # emote: toto ♥
  @dorothy Got you, Toto! ｜ 抓到你了，托托！
- # shake
  The cyclone lifts the whole house up into the sky! ｜ 龙卷风把整座房子都卷上了天！
  # enter: tornado_imp 1850 right
  # timing: dodge tornado_imp hero Jump! ｜ 跳开！
  @hero Little wind imps are flying around the house! ｜ 一群旋风小妖围着房子飞！
# battle: oz_b1 # explore: kansas_farm
-> DONE

= leave_toto
@hero Leave Toto. Run! ｜ 别管托托了，快跑！
# emote: toto 💧
# emote: dorothy 💧
@dorothy I cannot leave him! He is my best friend. ｜ 我不能丢下他！他是我最好的朋友。
# fail: 托托是多萝西最好的朋友，不能丢下他！先抱起托托：Get Toto, and hold him tight!
-> DONE

=== z2 ===
# stage: munchkin_land
# place: north_witch 1200 left
# place: munchkin_cook 1350 left
# enter: dorothy 680
# enter: toto 800
# enter: hero 540
Bump! The house comes down in a land of blue flowers and little blue houses. ｜ 咚！房子落在了一片开满蓝花、到处是蓝色小屋的地方。
@munchkin_cook Welcome to the land of the Munchkins! Your house fell on the Wicked Witch of the East! ｜ 欢迎来到芒奇金国！你的房子正好落在东方的坏女巫身上！
@north_witch I am the Good Witch of the North. Look: only her silver shoes are left. ｜ 我是北方的好女巫。你看：她只剩下这双银鞋子了。
# prop: shoes 👠 1000
@north_witch They are yours now, Dorothy. Put them on. ｜ 现在它们是你的了，多萝西。穿上吧。
# drag: shoes dorothy Give the silver shoes to Dorothy. ｜ 把银鞋子交给多萝西。
# unprop: shoes
@dorothy Thank you! But I want to go home to Aunt Em and Uncle Henry. ｜ 谢谢你！可是我想回家，回到艾姆婶婶和亨利叔叔身边。
@north_witch Go to the Emerald City. The great Wizard Oz can help you. ｜ 去翡翠城吧，伟大的魔法师奥兹能帮你。
# checkpoint
# place: north_witch 1200 left
# place: munchkin_cook 1350 left
# place: dorothy 680 right
# place: toto 800 right
# place: hero 540 right
@dorothy Which way is the Emerald City? ｜ 翡翠城在哪边？
* [Go into the dark forest! ｜ 走进黑黑的森林！]
  -> dark_forest
* [Follow the yellow brick road! ｜ 沿着黄砖路走！]
  @hero Follow the yellow brick road! ｜ 沿着黄砖路走！ # speak
  @north_witch Yes. The road of yellow bricks goes all the way to the city. ｜ 对，黄砖铺的路一直通到翡翠城。
  # emote: dorothy ♥
- # enter: field_crow 1850 right
  # enter: tornado_imp 1950 right
  @munchkin_cook Oh dear! A wind imp and a crow are following you! ｜ 哎呀！一只旋风小妖和一只乌鸦跟着你们！
# battle: oz_b2
-> DONE

= dark_forest
@hero Go into the dark forest! ｜ 走进黑黑的森林！
Dorothy walks into the trees. Soon she cannot see the way. ｜ 多萝西走进树林，很快就看不见路了。
# fail: 好女巫说过：要沿着黄砖路走（Follow the yellow brick road），它一直通到翡翠城。
-> DONE

=== z3 ===
# stage: corn_field
# place: straw_man 1150 left
# enter: dorothy 680
# enter: toto 800
# enter: hero 540
By the road, there is a field of corn. A scarecrow is up on a pole. ｜ 路边有一片玉米地，一个稻草人挂在杆子上。
@straw_man Good day! Can you help me down? The pole is very hard on my back. ｜ 你们好！能帮我下来吗？这根杆子硌得我背疼。
# prop: pole 🪵 1150
# tap: pole Tap, tap! Help the scarecrow get down! ｜ 嗒，嗒！帮稻草人下来！
# unprop: pole
# jump: straw_man
@straw_man Thank you! My head is full of straw. I have no brain at all. ｜ 谢谢！我的脑袋里全是稻草，一点脑子都没有。
@dorothy I am going to see the great Oz. He can help me go home. ｜ 我要去见伟大的奥兹，他能帮我回家。
# checkpoint
# place: straw_man 1150 left
# place: dorothy 680 right
# place: toto 800 right
# place: hero 540 right
@straw_man Can Oz give me a brain? ｜ 奥兹能给我一个脑子吗？
* [No. Stay here in the field. ｜ 不能。你就待在地里吧。]
  -> stay_field
* [Come with us! Let's ask Oz for a brain. ｜ 跟我们一起走！去问奥兹要一个脑子。]
  @hero Come with us! Let's ask Oz for a brain. ｜ 跟我们一起走！去问奥兹要一个脑子。 # speak
  # walk: straw_man 900
  @straw_man Hooray! I am not afraid of anything… but a lit match! ｜ 好耶！我什么都不怕……就怕点着的火柴！
- # enter: field_crow 1800 right
  # enter: field_crow 1900 right
  @straw_man The crows! They are never afraid of me. ｜ 乌鸦！它们一点也不怕我。
# battle: oz_b3 # explore: corn_field
-> DONE

= stay_field
@hero No. Stay here in the field. ｜ 不能。你就待在地里吧。
# emote: straw_man 💧
@straw_man All alone, with the crows… ｜ 一个人，跟乌鸦待在一起……
# fail: 稻草人刚被救下来，想要一个脑子。带上他一起走吧：Come with us!
-> DONE

=== z4 ===
# stage: yellow_road
# place: tin_man 1150 left
# enter: dorothy 680
# enter: straw_man 820
# enter: hero 540
In the forest, they hear a sad sound. ｜ 在森林里，他们听见了一个难过的声音。
@tin_man Mmm… mmm… ｜ 嗯……嗯……
@dorothy It is a man made of tin! He cannot move at all. ｜ 是一个铁皮做的人！他一动也不能动。
@tin_man Oil… my oil can… The rain made me rusty. ｜ 油……我的油罐……雨把我淋得生锈了。
# checkpoint
# place: tin_man 1150 left
# place: dorothy 680 right
# place: straw_man 820 right
# place: hero 540 right
* [Pour water on his arms. ｜ 往他的胳膊上浇水。]
  -> pour_water
* [Put oil on his arms and legs! ｜ 给他的胳膊和腿上油！]
  @hero Put oil on his arms and legs! ｜ 给他的胳膊和腿上油！ # speak
  # prop: oil 🛢️ 900
  # drag: oil tin_man Bring the oil can to the Tin Woodman. ｜ 把油罐拿给铁皮人。
  # unprop: oil
  # jump: tin_man
  @tin_man Ah! I can move my arms! I can move my legs! Thank you! ｜ 啊！我的胳膊能动了！腿也能动了！谢谢你们！
- @tin_man I am empty inside. I have no heart. Can Oz give me a heart? ｜ 我的身体里空空的，没有心。奥兹能给我一颗心吗？
  @dorothy Come with us, and ask him! ｜ 跟我们走，去问他吧！
  ~ kind = kind + 1
  # enter: river_sprite 1850 right
  @straw_man The stream is jumping out of its bed! ｜ 小溪从河床里跳出来了！
# battle: oz_b4 # explore: yellow_road
-> DONE

= pour_water
@hero Pour water on his arms. ｜ 往他的胳膊上浇水。
# shake
The Tin Woodman gets more rusty. Now he cannot even say "mmm". ｜ 铁皮人锈得更厉害了，现在连「嗯」都说不出来了。
# fail: 铁皮人就是被雨水淋锈的！要用油罐给他上油（oil），不能浇水。
-> DONE

=== z5 ===
# stage: yellow_road
# enter: dorothy 680
# enter: toto 600
# enter: straw_man 820
# enter: tin_man 960
# enter: hero 540
# shake
# enter: lion_friend 1600 left
@lion_friend ROAR! ｜ 嗷呜！
# run: lion_friend 1100
# emote: toto !
@dorothy Stop! Do not hurt Toto! You are a big lion, and he is a little dog! ｜ 住手！别伤害托托！你是大狮子，他只是一只小狗！
# emote: lion_friend 💧
@lion_friend I… I am sorry. I am a coward. I roar, but inside I am always afraid. ｜ 我……对不起。我是个胆小鬼。我会吼，可心里总是害怕。
# checkpoint
# place: dorothy 680 right
# place: straw_man 820 right
# place: tin_man 960 right
# place: lion_friend 1100 left
# place: hero 540 right
# place: toto 600 right
@lion_friend Can Oz give me courage? ｜ 奥兹能给我勇气吗？
* [Ha ha! A lion who is afraid! ｜ 哈哈！一头害怕的狮子！]
  -> laugh_lion
* [Come with us. You are braver than you think! ｜ 跟我们走吧。你比你想的更勇敢！]
  @hero Come with us. You are braver than you think! ｜ 跟我们走吧。你比你想的更勇敢！ # speak
  ~ brave = true
  # emote: lion_friend ♥
  @lion_friend Thank you, {hero}. I will try. ｜ 谢谢你，{hero}，我试试看。
- # shake
  They come to a deep ditch. On the other side, there is a great roar. ｜ 他们来到一条深沟边，沟对面传来一声大吼。
  # enter: kalidah 1850 right
  @lion_friend Kalidahs! Bodies like bears and heads like tigers! ｜ 是卡利达兽！熊的身子、老虎的头！
  @tin_man I will cut a tree with my axe to make a bridge! ｜ 我用斧头砍棵树搭成桥！
# battle: oz_b5
-> DONE

= laugh_lion
@hero Ha ha! A lion who is afraid! ｜ 哈哈！一头害怕的狮子！
# emote: lion_friend 💧
The Lion puts his big head down and cries. ｜ 狮子低下大大的脑袋，哭了。
# fail: 害怕不可笑，每个人都有害怕的时候。鼓励他：You are braver than you think!
-> DONE

=== z6 ===
# stage: poppy_field
# enter: dorothy 680
# enter: straw_man 820
# enter: tin_man 960
# enter: lion_friend 1100
# enter: hero 540
Soon they come to a big field of red flowers. The smell is sweet. ｜ 不久，他们来到一大片红花田，花香甜甜的。
@dorothy Poppies… so pretty… I am so sleepy… ｜ 罂粟花……好漂亮……我好困……
# emote: dorothy 💤
# emote: lion_friend 💤
@straw_man The flowers make people and animals sleep! I am made of straw, so I am fine. ｜ 这种花会让人和动物睡着！我是稻草做的，所以没事。
@tin_man And I am tin! But we must wake them up! ｜ 我是铁皮的！可我们得叫醒他们！
# checkpoint
# place: dorothy 680 right
# place: straw_man 820 right
# place: tin_man 960 right
# place: lion_friend 1100 right
# place: hero 540 right
* [Lie down and sleep with them. ｜ 也躺下跟他们一起睡。]
  -> sleep_too
* [Wake up! Carry them out of the flowers! ｜ 醒醒！把他们抬出花田！]
  @hero Wake up! Carry them out of the flowers! ｜ 醒醒！把他们抬出花田！ # speak
  # prop: zzz 💤 950
  # tap: zzz Tap, tap! Wake everybody up! ｜ 嗒，嗒！把大家都叫醒！
  # unprop: zzz
  @dorothy Oh! I had a long sleep. Thank you! ｜ 哦！我睡了好久。谢谢你们！
  @lion_friend The field mice helped to pull me out. Thank you, little mice! ｜ 是田鼠们帮忙把我拉出来的。谢谢你们，小田鼠！
- # enter: poppy_sprite 1800 right
  # enter: poppy_sprite 1900 right
  @straw_man The poppies are coming after us! ｜ 罂粟花追过来了！
# battle: oz_b6
-> DONE

= sleep_too
@hero Lie down and sleep with them. ｜ 也躺下跟他们一起睡。
# emote: hero 💤
Everybody sleeps in the red flowers… and sleeps… and sleeps. ｜ 大家都在红花里睡着了……睡啊……睡啊……
# fail: 罂粟花会让人一直睡下去！要叫醒大家，把他们抬出花田：Wake up!
-> DONE

=== z7 ===
# stage: emerald_city
# place: gate_guard 1200 left
# enter: dorothy 680
# enter: straw_man 820
# enter: tin_man 960
# enter: lion_friend 1100
# enter: hero 540
At the end of the yellow brick road, there is a great green city. ｜ 黄砖路的尽头，是一座绿色的大城。
@gate_guard Stop! This is the Emerald City. Everybody must put on green glasses. ｜ 站住！这里是翡翠城，每个人都要戴上绿眼镜。
@gate_guard The city is so bright, it can hurt your eyes. ｜ 城里太亮了，会刺痛你们的眼睛。
# checkpoint
# place: gate_guard 1200 left
# place: dorothy 680 right
# place: straw_man 820 right
# place: tin_man 960 right
# place: lion_friend 1100 right
# place: hero 540 right
* [No! We will not wear them! ｜ 不！我们不戴！]
  -> no_glasses
* [OK. Thank you for the glasses. ｜ 好的，谢谢你的眼镜。]
  @hero OK. Thank you for the glasses. ｜ 好的，谢谢你的眼镜。 # speak
  # prop: glasses 👓 900
  # drag: glasses dorothy Give the green glasses to Dorothy. ｜ 把绿眼镜递给多萝西。
  # unprop: glasses
  @dorothy Everything is green! Green houses, green streets, even a green sky! ｜ 什么都是绿的！绿房子、绿街道，连天都是绿的！
- @gate_guard Wolves are around the city today. Be careful! ｜ 今天城外有狼，要小心！
  # enter: grey_wolf 1850 right
# battle: oz_b7 # explore: emerald_city
-> DONE

= no_glasses
@hero No! We will not wear them! ｜ 不！我们不戴！
@gate_guard Then you cannot come in. That is the rule. ｜ 那你们就不能进城。这是规矩。
# fail: 守门人说了，不戴绿眼镜就不能进城。有礼貌地说：Thank you for the glasses.
-> DONE

=== z8 ===
# stage: throne_room
# place: oz_wizard 1200 left
# enter: dorothy 680
# enter: straw_man 820
# enter: tin_man 960
# enter: lion_friend 1100
# enter: hero 540
In a big green room, there is a giant head on a green throne. ｜ 在一间绿色大屋子里，一个巨大的脑袋立在绿色宝座上。
# shake
@oz_wizard I am Oz, the Great and Terrible! What do you want? ｜ 我是奥兹，伟大又可怕的奥兹！你们想要什么？
@dorothy I want to go home. My friends want a brain, a heart and courage. ｜ 我想回家。我的朋友们想要一个脑子、一颗心和勇气。
@oz_wizard First, go to the West. Stop the Wicked Witch of the West! Then I will help you. ｜ 先去西方，打败西方的坏女巫！然后我就帮你们。
# emote: lion_friend !
@lion_friend The West! But… I am so afraid. ｜ 西方！可是……我好害怕。
# checkpoint
# place: oz_wizard 1200 left
# place: dorothy 680 right
# place: straw_man 820 right
# place: tin_man 960 right
# place: lion_friend 1100 right
# place: hero 540 right
* [Then let's give up and stay here. ｜ 那就算了，待在这儿吧。]
  -> give_up
* [We are friends. Let's go together! ｜ 我们是朋友，一起去！]
  @hero We are friends. Let's go together! ｜ 我们是朋友，一起去！ # speak
  @tin_man Together! ｜ 一起去！
  @straw_man Together! ｜ 一起去！
- They walk to the West. The land has no road and no trees. ｜ 他们向西走。那片土地上没有路，也没有树。
  # enter: grey_wolf 1800 right
  # enter: black_bee 1900 right
  @dorothy The witch has one eye, but she can see very far. She is sending her wolves and bees! ｜ 女巫只有一只眼睛，可是能看得很远。她派来了狼和黑蜂！
# battle: oz_b8
-> DONE

= give_up
@hero Then let's give up and stay here. ｜ 那就算了，待在这儿吧。
# emote: dorothy 💧
@dorothy Then I can never go home… ｜ 那我就永远回不了家了……
# fail: 不能放弃！有朋友在一起，就有勇气：We are friends. Let's go together!
-> DONE

=== z9 ===
# stage: west_land
# enter: dorothy 680
# enter: straw_man 820
# enter: tin_man 960
# enter: lion_friend 1100
# enter: hero 540
The witch puts on a golden cap. She calls the Winged Monkeys! ｜ 女巫戴上一顶金帽子，叫来了飞猴！
# shake
# enter: winged_monkey 1850 right
# timing: dodge winged_monkey hero Jump! ｜ 跳开！
@straw_man They are pulling the straw out of me! ｜ 它们在拔我身上的稻草！
@tin_man They are throwing me down on the rocks! ｜ 它们把我往石头上扔！
# checkpoint
# place: dorothy 680 right
# place: straw_man 820 right
# place: tin_man 960 right
# place: lion_friend 1100 right
# place: hero 540 right
# place: winged_monkey 1850 left
@lion_friend {hero}! What do we do? ｜ {hero}！我们怎么办？
* [Hide behind a rock. ｜ 躲到石头后面。]
  -> hide_rock
* [Lion, roar! Be brave! ｜ 狮子，吼！勇敢点！]
  @hero Lion, roar! Be brave! ｜ 狮子，吼！勇敢点！ # speak
  # shake
  @lion_friend ROAR!!! ｜ 嗷——呜！！！
  # emote: winged_monkey !
  @lion_friend I did it! I was not afraid! ｜ 我做到了！我没有害怕！
- # enter: black_bee 1950 right
# battle: oz_b9
-> DONE

= hide_rock
@hero Hide behind a rock. ｜ 躲到石头后面。
The monkeys fly over the rock and carry everybody away. ｜ 飞猴飞过石头，把大家都抓走了。
# fail: 躲起来没有用！给狮子打打气，让他吼一声：Lion, roar! Be brave!
-> DONE

=== z10 ===
# stage: witch_castle
# place: witch_boss 1250 left
# enter: dorothy 680
# enter: toto 800
# enter: hero 540
The monkeys take Dorothy and Toto to the witch's castle. ｜ 飞猴把多萝西和托托抓到了女巫的城堡。
@witch_boss Give me those silver shoes! Their magic is very strong. ｜ 把银鞋子给我！它们的魔法可厉害了。
# shake
@dorothy She took one of my shoes! ｜ 她抢走了我的一只鞋！
@hero Dorothy, look! There is a bucket of water! ｜ 多萝西，看！那儿有一桶水！
# checkpoint
# place: witch_boss 1250 left
# place: dorothy 680 right
# place: toto 800 right
# place: hero 540 right
# prop: bucket 🪣 950
* [Cry, and give her the other shoe. ｜ 哭着把另一只鞋也给她。]
  -> give_shoe
* [Stand up to her! Get the bucket of water! ｜ 勇敢面对她！拿起那桶水！]
  @hero Stand up to her! Get the bucket of water! ｜ 勇敢面对她！拿起那桶水！ # speak
  # drag: bucket dorothy Give the bucket of water to Dorothy. ｜ 把那桶水交给多萝西。
  # unprop: bucket
  @dorothy Give me back my shoe! ｜ 把鞋还给我！
- # emote: witch_boss !
  @witch_boss Water! Keep it away from me! Bees, come! Fire, come! ｜ 水！别过来！黑蜂，来！火，来！
  # timing: dodge witch_boss hero Jump! ｜ 跳开！
# battle: oz_boss # explore: witch_castle
-> DONE

= give_shoe
@hero Cry, and give her the other shoe. ｜ 哭着把另一只鞋也给她。
@witch_boss Ha ha! Now both shoes are mine! ｜ 哈哈！现在两只鞋都是我的了！
# fail: 银鞋子是多萝西回家的希望，不能给坏女巫！勇敢地拿起那桶水：Stand up to her!
-> DONE

=== z11 ===
# stage: throne_room
# place: oz_wizard 1200 left
# enter: dorothy 680
# enter: toto 600
# enter: straw_man 820
# enter: tin_man 960
# enter: lion_friend 1100
# enter: hero 540
After the battle, Dorothy threw the water. The witch got smaller and smaller, and ran away with a squeak! ｜ 打完这一仗，多萝西把水泼了过去。女巫越变越小，「吱」的一声逃走了！
They come back to the Emerald City with the golden cap. ｜ 他们带着金帽子回到了翡翠城。
@oz_wizard I am Oz, the Great and… ｜ 我是奥兹，伟大又……
# run: toto 1360
# shake
Toto knocks over a screen. Behind it, there is a little old man! ｜ 托托撞倒了一扇屏风，后面站着一个矮小的老头！
@oz_wizard Oh dear. You found me. I am not a great wizard. I am just an ordinary man. ｜ 哎呀，被你们发现了。我不是什么大魔法师，只是一个普通人。
# checkpoint
# place: oz_wizard 1200 left
# place: dorothy 680 right
# place: straw_man 820 right
# place: tin_man 960 right
# place: lion_friend 1100 right
# place: hero 540 right
# place: toto 1360 left
@dorothy You tricked us! ｜ 你骗了我们！
* [Everybody makes mistakes. Can you help us now? ｜ 谁都会犯错。现在你能帮我们吗？]
  ~ kind = kind + 1
  @hero Everybody makes mistakes. Can you help us now? ｜ 谁都会犯错。现在你能帮我们吗？ # speak
  # emote: oz_wizard ♥
* [You are a bad man! ｜ 你是个坏人！]
  @hero You are a bad man! ｜ 你是个坏人！
  # emote: oz_wizard 💧
- @oz_wizard Scarecrow, you had good ideas all the way. You have a brain! ｜ 稻草人，你一路上都有好主意。你有脑子！
  @oz_wizard Tin Woodman, you cried for a little bug. You have a heart! ｜ 铁皮人，你为一只小虫子掉过眼泪。你有心！
  @oz_wizard Lion, you roared at the monkeys. You have courage! ｜ 狮子，你对着飞猴大吼。你有勇气！
  # prop: balloon 🎈 1200
  @oz_wizard And Dorothy, I will take you home in my big balloon! ｜ 多萝西，我用我的大气球带你回家！
  # run: toto 1700
  @dorothy Toto, come back! ｜ 托托，快回来！
  # unprop: balloon
  The balloon flies up without Dorothy. Oz is gone! ｜ 气球没等多萝西就飞上了天。奥兹走了！
  @straw_man Now I can think! The Good Witch of the South can help. Let's go south! ｜ 现在我会想办法了！南方的好女巫能帮忙，我们去南方！
  # enter: fighting_tree 1850 right
  @tin_man The trees on this road hit with their arms! ｜ 这条路上的树会用树枝打人！
# battle: oz_b10
-> DONE

=== z12 ===
# stage: kansas_farm
# place: south_witch 1200 left
# enter: dorothy 680
# enter: toto 800
# enter: straw_man 940
# enter: tin_man 1060
# enter: lion_friend 1500
# enter: hero 540
In a red castle in the South lives the Good Witch of the South. ｜ 南方的一座红色城堡里，住着南方的好女巫。
@south_witch Dorothy, your silver shoes can take you home. You could go home on the first day! ｜ 多萝西，你的银鞋子就能带你回家。你第一天就能回去了！
@dorothy Then why did I not go? ｜ 那我为什么没回去呢？
@south_witch Then the Scarecrow had no brain, the Tin Woodman had no heart, and the Lion had no courage. ｜ 那样的话，稻草人就没有脑子，铁皮人就没有心，狮子也没有勇气了。
@south_witch Click your heels together three times, and say where you want to go. ｜ 把脚跟碰三下，说出你想去的地方。
@hero Click your heels three times, and say: Take me home! ｜ 脚跟碰三下，说：带我回家！ # speak
@dorothy Take me home to Aunt Em! ｜ 带我回家，回到艾姆婶婶身边！
# shake
The silver shoes fly through the air. Dorothy is on the farm in Kansas again! ｜ 银鞋子带着她飞过天空。多萝西又回到了堪萨斯的农场！
The colors come back to the story. The road is yellow, the city is green, and the farm is home. ｜ 故事的颜色回来了：黄砖路黄黄的，翡翠城绿绿的，农场就是家。
{ kind >= 2:
  @dorothy You were kind to everybody, {hero}. Even to Oz! ｜ {hero}，你对每个人都那么好，连奥兹也是！
  @dorothy There is no place like home… and there is no friend like you. ｜ 哪里都比不上家……也没有哪个朋友比得上你。
- else:
  @dorothy Thank you, {hero}. I am home at last! ｜ 谢谢你，{hero}，我终于到家了！
}
{ brave:
  @lion_friend {hero}, you told me I was braver than I thought. You were right! ｜ {hero}，你说我比我想的更勇敢。你说对了！
}
# walk: lion_friend 1000
@lion_friend {hero}, the animals in the forest want me to be their king. But first, can I come on your adventure? ｜ {hero}，森林里的动物想让我当大王。可是在那之前，我能跟你去冒险吗？
@toto Woof! Woof! ｜ 汪！汪！
The story is finished. ｜ 故事讲完了。
# clear
-> DONE

=== npc_dorothy ===
{ kind >= 2:
  @dorothy Aunt Em, Uncle Henry, Toto, and you. My heart is full! ｜ 艾姆婶婶、亨利叔叔、托托，还有你。我的心满满的！
- else:
  @dorothy My silver shoes go click, click, click! ｜ 我的银鞋子咔嗒、咔嗒、咔嗒！
}
-> DONE

=== npc_straw_man ===
@straw_man Let me think… Yes! A good idea comes from a busy head. ｜ 让我想想……对了！好主意都是从爱动脑的脑袋里来的。
-> DONE

=== npc_tin_man ===
{ brave:
  @tin_man The Lion is brave, and I have a heart. Tick, tick, it says. ｜ 狮子很勇敢，我也有了一颗心。它在嘀嗒、嘀嗒地跳。
- else:
  @tin_man Please keep my oil can close. I do not like the rain. ｜ 请把我的油罐放在身边，我不喜欢下雨。
}
-> DONE

=== npc_munchkin_cook ===
@munchkin_cook Blue for the Munchkins, green for the city! Potions for every color of the road. ｜ 芒奇金是蓝色，翡翠城是绿色！路上每种颜色，都有合适的药水。
-> DONE

=== npc_gate_guard ===
@gate_guard Put on your green glasses! Swords, axes and hammers, all green and shiny. ｜ 戴好绿眼镜！剑、斧头和锤子，都是绿闪闪的。
-> DONE
