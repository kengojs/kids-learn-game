// 不来梅的城市乐队 · 主线与闲聊（蓝本：格林童话《不来梅的城市乐队》，公有领域；文字为本项目自己改写，情节改温和：
// 强盗是一伙浣熊，只被歌声吓跑、没人受伤；最后他们把偷的东西还回去，改行当乐队的第一批观众）
// 写法同前几本：@角色id 开头表示谁在说话；「English ｜ 中文」双语；{hero} = 孩子起的名字。
// 分支剧情（GDD §10.5）：# checkpoint / # fail: 原因 / VAR 变量。过场（GDD §10.8）：每章 # stage 开场，至少一处动手或跟读。
// 主题词：donkey / dog / cat / cock、sing / song / music / band、loud / quiet、night / dark / light、window、old / tired。
VAR hero = "勇者"
VAR kind = 0
VAR song = false

=== m1 ===
# stage: farm_yard
# place: old_farmer 1250 left
# place: donkey 1000 right
# enter: hero 420
# emote: donkey 💧
@old_farmer You are too old, Donkey. You cannot carry my bags any more. ｜ 驴子，你太老了，背不动我的口袋了。
@old_farmer Go away. I do not need you. ｜ 走吧，我用不着你了。
# exit: old_farmer right
# emote: donkey 💧
@donkey Hee-haw… I worked for him for many, many years. ｜ 咿——啊……我给他干了好多好多年的活。
# walk: hero 800
@hero Hello. Are you OK? I am {hero}. I fell into this storybook. ｜ 你好，你还好吗？我是 {hero}，我掉进这本故事书里来了。
@donkey I am an old donkey. I am tired, and now I have no home. ｜ 我是一头老驴子。我累了，现在也没有家了。
# prop: carrot 🥕 620
@donkey Is that a carrot? I am so hungry. ｜ 那是胡萝卜吗？我好饿。
# drag: carrot donkey Give the carrot to the donkey. ｜ 把胡萝卜拿给驴子。
# unprop: carrot
# emote: donkey ♥
@donkey Crunch, crunch! Thank you, {hero}. ｜ 咔嚓咔嚓！谢谢你，{hero}。
# checkpoint
# place: donkey 1000 left
# place: hero 800 right
# emote: donkey ?
@donkey What can an old donkey do now? ｜ 一头老驴子，现在还能做什么呢？
* [Hide in the barn and sleep. ｜ 躲进谷仓里睡觉吧。]
  -> hide_barn
* [You have a loud voice. You can sing! ｜ 你的嗓门很大，你可以唱歌呀！]
  @hero You have a loud voice. You can sing! ｜ 你的嗓门很大，你可以唱歌呀！ # speak
  # jump: donkey
  # emote: donkey !
  @donkey Sing? Yes! In the city of Bremen, they need music. I can be a musician! ｜ 唱歌？对呀！不来梅城里需要音乐，我可以去当乐手！
- @donkey Hee-haw! Hee-haw! Listen to my song! ｜ 咿——啊！咿——啊！听我唱歌！
# shake
The barn shakes. The chickens run. It is a very, very loud song. ｜ 谷仓都震了，鸡全跑了。真是一首非常非常响的歌。
# enter: sack_mouse 1800 right
# emote: sack_mouse !
@donkey Look! Mice in the flour bags! ｜ 快看！面粉口袋里有老鼠！
# run: sack_mouse 1500
# battle: m_b1 # explore: farm_barn
-> DONE

= hide_barn
@hero Hide in the barn and sleep. ｜ 躲进谷仓里睡觉吧。
@donkey But the barn is not my home now. The farmer will find me. ｜ 可谷仓已经不是我的家了，农夫会找到我的。
# fail: 躲起来不能解决问题。老驴子虽然背不动口袋，可他嗓门大 —— 帮他想想还能做什么吧！
-> DONE

=== m2 ===
# stage: country_road
# place: dog 1300 left
# enter: donkey 520
# enter: hero 680
The road to Bremen is long. The sun is hot. ｜ 去不来梅的路好长，太阳好晒。
# emote: dog 💧
@dog Woof… woof… I cannot run any more. ｜ 汪……汪……我跑不动了。
# walk: hero 1100
@hero Hello, dog. Why are you so sad? ｜ 你好，小狗。你为什么这么难过？
@dog I am old. I cannot hunt. My master wants to send me away. ｜ 我老了，打不了猎了，我的主人不要我了。
@donkey Me too! Come with us to Bremen. We can make music! ｜ 我也是！跟我们去不来梅吧，我们可以一起玩音乐！
# emote: dog ?
@dog Music? But what can I do? ｜ 音乐？可是我能做什么呢？
# checkpoint
# place: dog 1300 left
# place: donkey 520 right
# place: hero 1100 left
* [You can bark the drum: woof, woof, woof! ｜ 你可以像打鼓一样叫：汪、汪、汪！]
  @hero You can bark like a drum: woof, woof, woof! ｜ 你可以像打鼓一样叫：汪、汪、汪！
  # prop: drum 🥁 1200
  # tap: drum Tap the drum with the dog! ｜ 跟小狗一起敲鼓！
  # unprop: drum
  # jump: dog
  @dog Boom, woof, boom, woof! I can do it! ｜ 咚，汪，咚，汪！我会！
* [Old dogs cannot make music. ｜ 老狗做不了音乐。]
  -> old_dog
- @dog OK! Let's go to Bremen! ｜ 好！我们去不来梅！
# walk: donkey 1500
# walk: dog 1650
# walk: hero 1360
# enter: straw_scare 1900 right
# emote: dog !
@dog Grrr… that scarecrow is walking! ｜ 呜……那个稻草人在走路！
# timing: dodge straw_scare hero Jump! ｜ 跳开！
@donkey It wants to scare us away from the road! ｜ 它想把我们从路上吓跑！
# battle: m_b2
-> DONE

= old_dog
@hero Old dogs cannot make music. ｜ 老狗做不了音乐。
# emote: dog 💧
@dog You are right… I am no good at anything now. ｜ 你说得对……我现在什么都不行了。
# fail: 这样说会让老狗更伤心。老了也有自己会的事 —— 他的叫声又响又有节奏，像在打鼓！
-> DONE

=== m3 ===
# stage: village_fence
# place: cat 1250 left
# enter: donkey 400
# enter: dog 540
# enter: hero 700
A little village. On an old fence sits an old cat. ｜ 一个小村子，旧篱笆上坐着一只老猫。
# emote: cat 💧
@cat Meow… my face is as long as a rainy day. ｜ 喵……我的脸拉得像下雨天一样长。
@hero What is wrong, cat? ｜ 怎么了，猫咪？
@cat My teeth are old. I cannot catch mice. Nobody wants me now. ｜ 我的牙老了，抓不到老鼠，现在没人要我了。
@dog Come with us! We are a band. ｜ 跟我们走吧！我们是一支乐队。
# checkpoint
# place: cat 1250 left
# place: donkey 400 right
# place: dog 540 right
# place: hero 700 right
@cat A band? Then I need a song to sing. Is it a quiet song or a loud song at night? ｜ 乐队？那我得有一首歌。晚上唱的歌，是轻轻的还是很响的？
* [A quiet song, for the night. ｜ 晚上唱轻轻的歌。]
  @hero A quiet song, for the night. ｜ 晚上唱轻轻的歌。 # speak
  @cat Yes! A night song, soft and sweet. Meow~ ｜ 对！一首夜曲，又轻又甜。喵~
* [A very loud song, all night! ｜ 一整晚都唱很响的歌！]
  -> loud_night
- # walk: cat 900
  # jump: cat
  @cat I can sing high notes. Meow, meow, MEOW! ｜ 我能唱很高的音。喵，喵，喵——！
# prop: fish 🐟 1100
@cat Oh… is that a fish? I have not eaten all day. ｜ 哦……那是一条鱼吗？我一整天都没吃东西了。
* [Give the fish to the cat. ｜ 把鱼给老猫。]
  ~ kind = kind + 1
  # drag: fish cat Give the fish to the cat. ｜ 把鱼拿给老猫。
  # unprop: fish
  # emote: cat ♥
  @cat Thank you. You are a kind child. ｜ 谢谢你，你真是个好孩子。
* [Keep the fish for later. ｜ 鱼先留着以后吃。]
  # unprop: fish
  @cat Oh. OK… ｜ 哦，好吧……
- # enter: lantern_moth 1850 right
  Little lights fly over the fence. They are hot like candles! ｜ 一团团小亮光飞过篱笆，烫得像蜡烛一样！
@dog Lantern moths! They burn the fence! ｜ 是灯笼蛾！它们在烧篱笆！
# battle: m_b3 # explore: village_street
-> DONE

= loud_night
@hero A very loud song, all night! ｜ 一整晚都唱很响的歌！
# shake
All the windows open. "Quiet! We want to sleep!" ｜ 家家户户的窗户都打开了：「安静！我们要睡觉！」
# fail: 晚上大家都在睡觉，唱很响的歌会吵醒所有人。夜里要唱轻轻的歌（quiet）！
-> DONE

=== m4 ===
# stage: farm_gate
# place: rooster 1150 left
# enter: donkey 360
# enter: dog 500
# enter: cat 640
# enter: hero 800
At a farm gate, a big cock is crowing with all his might. ｜ 一个农场的大门口，一只大公鸡正使出全身的力气打鸣。
@rooster Cock-a-doodle-doo! Cock-a-doodle-doo! ｜ 喔喔喔——！喔喔喔——！
@hero Why do you crow so loud? ｜ 你为什么叫得这么响？
# emote: rooster 💧
@rooster Tomorrow is a party. The cook wants to put me in the soup! So I crow today, while I can. ｜ 明天要请客，厨子要把我放进汤里！所以我今天趁还能叫，使劲叫。
@donkey Come with us! You have the best voice of all. ｜ 跟我们走吧！你的嗓子是最好的。
# checkpoint
# place: rooster 1150 left
# place: donkey 360 right
# place: dog 500 right
# place: cat 640 right
# place: hero 800 right
@rooster But the gate is shut. How can I get out? ｜ 可是大门关着，我怎么出去？
* [Fly over the gate! ｜ 从大门上飞过去！]
  @hero Fly over the gate! ｜ 从大门上飞过去！
  # timing: flap rooster Help the cock fly over! ｜ 帮公鸡飞过去！
  # walk: rooster 900
  @rooster I am out! I am free! ｜ 我出来了！我自由了！
* [Wait for the cook to open it. ｜ 等厨子来开门。]
  -> wait_cook
- @hero Now we are four: a donkey, a dog, a cat and a cock! ｜ 现在我们有四个了：驴子、狗、猫和公鸡！ # speak
  # jump: donkey # jump: dog # jump: cat # jump: rooster
  @rooster We are the Bremen Town Band! ｜ 我们是不来梅城市乐队！
# enter: night_owl 1850 right
# emote: cat !
@cat Hoo, hoo… it is getting dark. And owls are coming. ｜ 呼，呼……天要黑了，猫头鹰也来了。
# battle: m_b4
-> DONE

= wait_cook
@hero Wait for the cook to open it. ｜ 等厨子来开门。
The cook comes. He has a big pot in his hand. ｜ 厨子来了，手里拿着一口大锅。
# fail: 等厨子来开门，公鸡就要被放进汤里了！公鸡有翅膀 —— 让他飞过大门！
-> DONE

=== m5 ===
# stage: dark_forest
# enter: donkey 400
# enter: dog 540
# enter: cat 680
# enter: rooster 820
# enter: hero 960
The band walks into a big forest. Now it is night. It is very dark. ｜ 乐队走进了一片大森林。天已经黑了，四周黑漆漆的。
# emote: dog 💧
@dog I am tired. Can we sleep here? ｜ 我累了，我们在这儿睡吧？
@donkey Yes. I sleep under this tree. ｜ 好，我睡在这棵树下。
@rooster I sleep at the top of the tree! ｜ 我睡在树顶上！
# jump: rooster
# emote: rooster !
@rooster Wait! I can see a light! Far away, there is a little light! ｜ 等等！我看见一盏灯！远处有一点小小的亮光！
# checkpoint
# place: donkey 400 right
# place: dog 540 right
# place: cat 680 right
# place: rooster 820 right
# place: hero 960 right
@cat A light means a house. And a house means food and a warm bed. ｜ 有灯就有房子，有房子就有吃的和暖和的床。
@rooster The light is that way: past the big rock, then go left. ｜ 亮光在那边：走过大石头，再往左拐。
* [Go past the big rock, then turn left. ｜ 走过大石头，再往左拐。]
  @hero Past the big rock, then turn left! ｜ 走过大石头，再往左拐！ # speak
  # walk: hero 1300
  # walk: donkey 1100
  @dog My nose says: yes, this way! I smell bread! ｜ 我的鼻子说：对，就是这边！我闻到面包味了！
* [Turn right at the river. ｜ 在小河边往右拐。]
  -> wrong_way
- # enter: wild_boar 1850 right
  # shake
  Crash! Something big runs out of the bushes. ｜ 哗啦！一个大家伙从树丛里冲了出来。
# timing: dodge wild_boar hero Jump! ｜ 跳开！
@donkey A wild boar! Hee-haw, help! ｜ 野猪！咿——啊，救命！
# battle: m_b5 # explore: night_forest
-> DONE

= wrong_way
@hero Turn right at the river. ｜ 在小河边往右拐。
You walk and walk. The forest gets darker. No light, no house. ｜ 你们走啊走，林子越来越黑，没有灯，也没有房子。
# fail: 公鸡说的是 past the big rock, then go left —— 走过大石头再往左拐。再听一遍公鸡的话吧！
-> DONE

=== m6 ===
# stage: robber_cottage
# place: raccoon_thief 1500 left
# enter: donkey 380
# enter: dog 520
# enter: cat 660
# enter: rooster 800
# enter: hero 940
The light comes from a little cottage. The band walks very quietly. ｜ 亮光是从一座小木屋里照出来的。乐队轻手轻脚地走过去。
@donkey I am the biggest. I can look in the window. ｜ 我最高，我来看看窗户里面。
# walk: donkey 1250
# prop: window 🪟 1350
# tap: window Look in the window with the donkey! ｜ 跟驴子一起往窗户里看！
# unprop: window
# emote: donkey !
@donkey I see a table with lots of food! Bread, cake and apples! ｜ 我看见一张桌子，上面好多吃的！面包、蛋糕、苹果！
@donkey And I see raccoons with masks. They are counting gold coins! ｜ 还有戴着面罩的浣熊，在数金币！
@cat Raccoon robbers! That is the gold they took from the village. ｜ 浣熊强盗！那是他们从村子里偷来的金子。
# checkpoint
# place: raccoon_thief 1500 left
# place: donkey 1250 right
# place: dog 520 right
# place: cat 660 right
# place: rooster 800 right
# place: hero 940 right
@dog What do we do? ｜ 我们怎么办？
* [Run in and fight them all now! ｜ 现在就冲进去跟他们打！]
  -> rush_in
* [Let's make a plan first. ｜ 我们先想个办法。]
  @hero Let's make a plan first. ｜ 我们先想个办法。 # speak
  @rooster Good idea. We are old, but we are clever! ｜ 好主意。我们老了，可我们聪明！
- @cat Shh! Something big is at the back door. ｜ 嘘！后门那儿有个大家伙。
# enter: brass_horn 1850 right
@donkey An old horn… it is moving! ｜ 一把旧铜号……它在动！
# shake
@hero It is the robbers' alarm! Stop it before it wakes them! ｜ 那是强盗的警报！在它把强盗吵醒前拦住它！
# battle: m_b6 # explore: cottage_yard
-> DONE

= rush_in
@hero Run in and fight them all now! ｜ 现在就冲进去跟他们打！
The robbers are many. They jump up, and the band has to run away. ｜ 强盗好多，他们一跳起来，乐队只好逃走了。
# fail: 强盗有一大群，老动物们硬冲打不过。要先想个聪明的办法！
-> DONE

=== m7 ===
# stage: robber_cottage
# place: donkey 1250 right
# enter: dog 520
# enter: cat 660
# enter: rooster 800
# enter: hero 940
@rooster Here is my plan. We stand on top of each other, like a tower! ｜ 我的办法是：我们一个站在一个身上，叠成一座塔！
@rooster Then we all sing at the window, as loud as we can! ｜ 然后我们一起对着窗户唱，能唱多响就唱多响！
@donkey I am the biggest. I stand at the bottom. ｜ 我最大，我站在最下面。
# checkpoint
# place: donkey 1250 right
# place: dog 520 right
# place: cat 660 right
# place: rooster 800 right
# place: hero 940 right
@dog Who stands on the donkey? ｜ 谁站在驴子身上？
* [The dog, then the cat, then the cock at the top. ｜ 先是狗，然后是猫，最上面是公鸡。]
  @hero The dog, then the cat, then the cock at the top! ｜ 先是狗，然后是猫，最上面是公鸡！ # speak
  # walk: dog 1250
  # jump: dog
  @dog Woof! I am on the donkey. ｜ 汪！我站到驴子身上了。
  # walk: cat 1250
  # jump: cat
  @cat Meow! I am on the dog. ｜ 喵！我站到狗身上了。
  # walk: rooster 1250
  # timing: flap rooster Help the cock jump to the top! ｜ 帮公鸡跳到最上面！
* [The cock at the bottom, the donkey at the top. ｜ 公鸡在最下面，驴子在最上面。]
  -> wrong_tower
- @rooster One, two, three… sing! ｜ 一、二、三……唱！
  @hero Hee-haw! Woof! Meow! Cock-a-doodle-doo! ｜ 咿——啊！汪！喵！喔喔喔！ # speak
  ~ song = true
  # shake
  # shake
  Crash! The window breaks, and the loud song flies into the room. ｜ 哗啦！窗户被震碎了，响亮的歌声飞进了屋里。
@raccoon_boss A monster! A monster with four heads! Run! ｜ 怪物！一个四个脑袋的怪物！快跑！
# enter: guard_bear 1850 right
@cat Their guard bear is not scared. It is coming! ｜ 他们的看门熊没被吓跑，它冲过来了！
# battle: m_b7
-> DONE

= wrong_tower
@hero The cock at the bottom, the donkey at the top! ｜ 公鸡在最下面，驴子在最上面！
# emote: rooster 💧
@rooster Ouch! Ouch! The donkey is too big for me! ｜ 哎哟！哎哟！驴子对我来说太大了！
# fail: 叠罗汉要大的在下面、小的在上面：驴子 → 狗 → 猫 → 公鸡。再排一次吧！
-> DONE

=== m8 ===
# stage: cottage_room
# place: donkey 1180 right
# place: dog 900 left
# place: cat 620 right
# place: rooster 1460 left
# enter: hero 400
The robbers run away into the forest. The band eats the food and goes to sleep. ｜ 强盗们逃进了林子里。乐队吃饱了饭，各自去睡觉。
@cat I sleep by the warm fire. ｜ 我睡在暖暖的炉火边。
@dog I sleep behind the door. ｜ 我睡在门后面。
@donkey I sleep in the yard, and the cock sleeps on the roof. ｜ 我睡在院子里，公鸡睡在屋顶上。
# cam: 1200
In the middle of the night, a dark shape comes back to the cottage. ｜ 半夜里，一个黑影偷偷摸回了小屋。
# enter: raccoon_boss 1850 left
@raccoon_boss The house is quiet now. I want my gold back. ｜ 屋里现在很安静。我要把我的金子拿回来。
# checkpoint
# place: donkey 1180 right
# place: dog 900 left
# place: cat 620 right
# place: rooster 1460 left
# place: hero 400 right
# place: raccoon_boss 1850 left
@hero The robber chief is back! What do we do? ｜ 强盗头子回来了！我们怎么办？
* [Turn off every light and hide. ｜ 把灯全关了，躲起来。]
  -> hide_dark
* [Everybody wake up and make a noise! ｜ 大家都醒过来，弄出声音！]
  @hero Everybody wake up and make a noise! ｜ 大家都醒过来，弄出声音！ # speak
  # emote: cat !
  @cat Hiss! ｜ 嘶——！
  # jump: dog
  @dog Woof, woof! ｜ 汪，汪！
  # jump: donkey
  @donkey Hee-haw! ｜ 咿——啊！
  @rooster Cock-a-doodle-doo! ｜ 喔喔喔——！
- # emote: raccoon_boss 💧
  @raccoon_boss A witch! A ghost! A giant! Oh, no, no, no! ｜ 有巫婆！有鬼！有巨人！不要，不要，不要！
# prop: candle 🕯️ 1640
@hero Light the candle. Let him see who we are. ｜ 点亮蜡烛，让他看看我们是谁。
# drag: candle raccoon_boss Bring the candle to the robber chief. ｜ 把蜡烛拿到强盗头子面前。
# emote: raccoon_boss !
# unprop: candle
@raccoon_boss Oh! You are just animals… and a child. Then I will not run! ｜ 哦！原来你们只是几只动物……还有一个小孩。那我就不跑了！
# shake
# battle: m_boss # explore: robber_room
-> DONE

= hide_dark
@hero Turn off every light and hide. ｜ 把灯全关了，躲起来。
The robber chief walks in. He takes the gold, and he takes the food too. ｜ 强盗头子走进来，拿走了金子，连吃的也一起拿走了。
# fail: 躲起来，强盗头子就把金子全拿走了。乐队的本领是声音 —— 大家一起弄出响声来吓他！
-> DONE

=== m9 ===
# stage: cottage_room
# place: raccoon_boss 1300 left
# place: donkey 900 right
# place: dog 760 right
# place: cat 620 right
# place: rooster 1040 right
# place: hero 480 right
The robber chief sits down on the floor. He cannot fight any more. ｜ 强盗头子一屁股坐在地上，再也打不动了。
# emote: raccoon_boss 💧
@raccoon_boss You won. Please do not sing again! My ears hurt. ｜ 你们赢了。求你们别再唱了！我的耳朵好疼。
@donkey We will not hurt you. But the gold is not yours. ｜ 我们不会伤害你。可这些金子不是你的。
@raccoon_boss I know. We took it from the village. I am sorry. ｜ 我知道，那是我们从村子里偷的。对不起。
# checkpoint
# place: raccoon_boss 1300 left
# place: donkey 900 right
# place: dog 760 right
# place: cat 620 right
# place: rooster 1040 right
# place: hero 480 right
# emote: cat ?
@cat What can the robbers do now? ｜ 那强盗们以后做什么呢？
* [Give the gold back, and come and listen to our music! ｜ 把金子还回去，再来听我们的音乐吧！]
  ~ kind = kind + 1
  @hero Give the gold back, and come and listen to our music! ｜ 把金子还回去，再来听我们的音乐吧！
  # prop: gold 🪙 1100
  # drag: gold raccoon_boss Give the bag of gold to the chief to take home. ｜ 把金币袋交给强盗头子，让他送回村子。
  # unprop: gold
  # emote: raccoon_boss ♥
  @raccoon_boss Music? Nobody ever asked me to listen to music. Yes, please! ｜ 音乐？从来没人请我听音乐。好呀，好呀！
* [Just tell them to go away. ｜ 就叫他们走开吧。]
  @hero Go away, and do not come back. ｜ 走吧，别再回来了。
  @raccoon_boss OK… ｜ 好吧……
- The colors come back to the story. The forest is green, the cottage is warm, and the moon is bright. ｜ 故事的颜色回来了：森林变绿了，小屋暖暖的，月亮亮亮的。
{ kind >= 2:
  @raccoon_boss The village will get its gold back. And we will be the first audience of the Bremen Town Band! ｜ 村子会拿回金子的。我们要当不来梅城市乐队的第一批观众！
  # enter: raccoon_thief 1700 left
  @raccoon_boss Every Sunday we will clap the loudest. Clap, clap, clap! ｜ 每个星期天，我们都拍得最响。啪，啪，啪！
- else:
  @raccoon_boss We will go far away. You will not see us again. ｜ 我们会走得远远的，你们再也见不到我们了。
}
{ song:
  @rooster And our tower song is the best song in the world! ｜ 我们的叠罗汉之歌，是世界上最好听的歌！
}
@dog We did not get to Bremen… ｜ 我们没走到不来梅……
@cat But we have a home, and we have each other. ｜ 可我们有了一个家，还有彼此。
# jump: dog # jump: cat # jump: rooster
# walk: donkey 640
@donkey {hero}, I am old, but my voice is strong. Can I come on your adventure? I will sing for you! ｜ {hero}，我老了，可我的嗓子还很响。我能跟你去冒险吗？我给你唱歌！
@rooster Take him! His song can scare away anything! ｜ 带上他吧！他的歌什么都能吓跑！
The story is finished. ｜ 故事讲完了。
# clear
-> DONE

=== npc_dog ===
{ song:
  @dog Woof! Our tower song was so loud, the moon shook! ｜ 汪！我们的叠罗汉之歌好响，连月亮都晃了！
- else:
  @dog Woof, woof! My nose is old, but it still knows where the bread is. ｜ 汪，汪！我的鼻子老了，可还知道面包在哪儿。
}
-> DONE

=== npc_cat ===
{ kind >= 2:
  @cat Meow~ A kind heart makes the sweetest song. ｜ 喵~ 一颗善良的心，能唱出最甜的歌。
- else:
  @cat Meow~ Do you want to hear my night song? It is quiet and soft. ｜ 喵~ 想听我的夜曲吗？又轻又软。
}
-> DONE

=== npc_bread_aunt ===
@bread_aunt Fresh bread and warm potions! Musicians need to eat, too. ｜ 新鲜面包和热乎乎的药水！乐手也要吃饭呀。
-> DONE

=== npc_pot_tinker ===
@pot_tinker Horns, hammers and bells. I fix anything that makes a noise! ｜ 号角、锤子和铃铛。会响的东西，我都能修！
-> DONE
