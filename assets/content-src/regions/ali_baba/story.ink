// 阿里巴巴与四十大盗 · 主线与闲聊（蓝本：《一千零一夜》，公有领域；文字为本项目自己改写，不用任何电影或动画的造型。情节改温和：
// 四十大盗是一伙胡狼，贪心的哥哥只被关在山洞里、被救了出来；大盗们被封在罐子里、没人受伤，最后把宝藏还给了城里的人）
// 写法同前几本：@角色id 开头表示谁在说话；「English ｜ 中文」双语；{hero} = 孩子起的名字。
// 分支剧情（GDD §10.5）：# checkpoint / # fail: 原因 / VAR 变量。过场（GDD §10.8）：每章 # stage 开场，至少一处动手或跟读。
// 主题词：open / close、door / cave / rock、gold / coin / ring / treasure、jar / oil、ten / twenty / thirty / forty、count、mark / chalk、clever。
VAR hero = "勇者"
VAR kind = 0
VAR marks = false

=== a1 ===
# stage: rocky_hill
# place: ali 1000 left
# enter: hero 420
Far away, there is a hot, rocky hill. A poor man is cutting wood. ｜ 很远很远的地方，有一座又热又满是石头的山。一个穷人正在砍柴。
@ali Chop, chop… This tree is hard, and the sun is hot. ｜ 咔，咔……这棵树好硬，太阳好晒。
# walk: hero 800
@hero Hello! I am {hero}. I fell into this storybook. ｜ 你好！我是 {hero}，我掉进这本故事书里来了。
@ali I am Ali Baba. I cut wood and sell it in the town. ｜ 我是阿里巴巴。我砍柴，拿到城里去卖。
# prop: wood 🪵 620
@ali Can you help me put the wood in my bag? ｜ 你能帮我把柴放进口袋里吗？
# drag: wood ali Give the wood to Ali Baba. ｜ 把柴拿给阿里巴巴。
# unprop: wood
# emote: ali ♥
@ali Thank you, {hero}! ｜ 谢谢你，{hero}！
# shake
# emote: ali !
@ali Listen! Many feet are coming. Many, many feet! ｜ 听！好多脚步声过来了，好多好多！
# checkpoint
# place: ali 1000 left
# place: hero 800 right
@ali Who are they? What do we do? ｜ 他们是谁？我们怎么办？
* [Hide in the tree and be quiet. ｜ 躲到树上，别出声。]
  @hero Hide in the tree and be quiet. ｜ 躲到树上，别出声。 # speak
  # jump: ali
  # jump: hero
  @ali Shh… I can see them from here. ｜ 嘘……我在这儿能看见他们。
* [Say hello to them! ｜ 去跟他们打招呼！]
  -> say_hello
- # enter: jackal_boss 1850 right
  A band of jackals walks to a big rock. They have bags and bags of gold. ｜ 一群胡狼走到一块大石头前，他们背着一袋又一袋金子。
@ali Jackal thieves! One, two, three… so many! ｜ 是胡狼大盗！一、二、三……好多啊！
# exit: jackal_boss right
# enter: sand_scorpion 1800 right
@hero Watch out! A scorpion is under the tree! ｜ 小心！树底下有一只蝎子！
# battle: a_b1
-> DONE

= say_hello
@hero Say hello to them! ｜ 去跟他们打招呼！
The jackals see you. They show their teeth. "Who is there?" ｜ 胡狼们看见你了，龇着牙：「谁在那儿？」
# fail: 那是一伙大盗！不认识的坏人来了，要先躲起来、别出声，看清楚再说。
-> DONE

=== a2 ===
# stage: cave_door
# place: ali 520 right
# place: hero 380 right
# place: jackal_boss 1300 left
The chief of the thieves stands in front of the big rock. ｜ 大盗首领站在大石头前面。
@jackal_boss Open Sesame! ｜ 芝麻开门！
# shake
The rock opens like a door! The thieves go in, and the rock closes. ｜ 大石头像门一样打开了！大盗们走进去，石头又关上了。
# exit: jackal_boss right
@ali Did you hear that? "Open Sesame!" ｜ 你听见了吗？「芝麻开门！」
# walk: ali 1000
# walk: hero 860
Later, the thieves come out and ride away. ｜ 过了一会儿，大盗们出来骑着骆驼走了。
@ali Now it is our turn. What do I say? ｜ 现在轮到我们了。我该说什么？
# checkpoint
# place: ali 1000 right
# place: hero 860 right
* [Open Sesame! ｜ 芝麻开门！]
  @hero Open Sesame! ｜ 芝麻开门！ # speak
  # prop: rock 🪨 1250
  # tap: rock Tap the big rock! ｜ 拍一拍大石头！
  # unprop: rock
  # shake
  @ali It opens! Look… gold, silver, rings and treasure! ｜ 开了！快看……金子、银子、戒指，还有宝藏！
* [Open Rice! ｜ 大米开门！]
  -> open_rice
- @ali I am poor. I take one small bag of gold for my family. Only one. ｜ 我很穷，我只拿一小袋金子给我的家人，就一袋。
# enter: date_monkey 1800 right
# emote: date_monkey !
@hero Monkeys! They want the treasure too! ｜ 猴子！它们也想要宝藏！
# battle: a_b2 # explore: treasure_cave
-> DONE

= open_rice
@hero Open Rice! ｜ 大米开门！
The big rock does not move. Not one bit. ｜ 大石头一动也不动。
# fail: 咒语要一个字都不差！大盗首领说的是 Open Sesame —— 芝麻开门。
-> DONE

=== a3 ===
# stage: town_street
# place: kasim 1200 left
# enter: ali 520
# enter: hero 380
Ali Baba goes home with his little bag of gold. His rich brother Kasim sees it. ｜ 阿里巴巴带着那一小袋金子回家，被他有钱的哥哥卡西姆看见了。
@kasim Brother! Where did you get that gold? Tell me! ｜ 弟弟！你从哪儿弄来的金子？快告诉我！
@ali There is a cave. You say "Open Sesame", and the rock opens. ｜ 有一个山洞。说「芝麻开门」，石头就会打开。
# emote: kasim !
@kasim I will go now, and I will take all of it! ｜ 我现在就去，我要把金子全拿走！
# exit: kasim right
# checkpoint
# place: ali 520 right
# place: hero 380 right
@ali My brother is so greedy. What do we do? ｜ 我哥哥太贪心了，我们怎么办？
* [Follow him. He may need help. ｜ 跟着他，他可能需要帮忙。]
  @hero Follow him. He may need help. ｜ 跟着他，他可能需要帮忙。 # speak
  # run: ali 1300
  # run: hero 1150
* [Let him go. It is his problem. ｜ 随他去吧，那是他自己的事。]
  -> let_go
- # enter: dust_devil 1800 right
  # shake
  Sand flies everywhere. A dust devil spins on the road! ｜ 沙子漫天飞，一个沙尘旋风精在路上打转！
# timing: dodge dust_devil hero Jump! ｜ 跳开！
@ali It blocks the way to the cave! ｜ 它挡住了去山洞的路！
# battle: a_b3
-> DONE

= let_go
@hero Let him go. It is his problem. ｜ 随他去吧，那是他自己的事。
@ali But… he is my brother. ｜ 可是……他是我的哥哥呀。
# fail: 哥哥虽然贪心，可他是家人。一个人去大盗的山洞很危险 —— 跟上去看看吧！
-> DONE

=== a4 ===
# stage: cave_door
# place: ali 900 right
# place: hero 760 right
@kasim (inside the cave) Open Wheat! Open Bean! Open… open… I forgot! ｜ （山洞里）小麦开门！豆子开门！开……开……我忘了！
@ali It is Kasim! He is in the cave, and he forgot the words! ｜ 是卡西姆！他在山洞里面，把咒语忘了！
# checkpoint
# place: ali 900 right
# place: hero 760 right
@ali The thieves come back soon. Help me open the door! ｜ 大盗们很快就回来了。帮我把门打开！
* [Open Sesame! ｜ 芝麻开门！]
  @hero Open Sesame! ｜ 芝麻开门！ # speak
  # shake
  # enter: kasim 1200 left
  # emote: kasim 💧
  @kasim Brother! Thank you! It was so dark in there. ｜ 弟弟！谢谢你！里面好黑啊。
* [Close Sesame! ｜ 芝麻关门！]
  -> close_it
- @kasim I wanted all the gold. Now I only want to go home. ｜ 我原来想要所有的金子，现在我只想回家。
~ kind = kind + 1
# shake
# enter: cave_golem 1800 right
@ali The stone door is moving by itself! ｜ 石头门自己动起来了！
@hero It is the guard of the cave. Be strong! ｜ 是山洞的看门石怪，加油！
# battle: a_b4 # explore: town_market
-> DONE

= close_it
@hero Close Sesame! ｜ 芝麻关门！
The rock stays shut. Kasim knocks and knocks. ｜ 石头关得紧紧的，卡西姆在里面敲啊敲。
# fail: 要把门打开才能救出卡西姆！open 是打开，close 是关上。
-> DONE

=== a5 ===
# stage: town_street
# place: marjana 1000 left
# enter: ali 420
# enter: hero 560
@marjana Good morning, master! I am Marjana. I keep this house. ｜ 早上好，主人！我是玛尔佳娜，我管着这个家。
@ali Marjana is the cleverest girl in town. ｜ 玛尔佳娜是城里最聪明的姑娘。
# cam: 1300
In the night, a jackal comes down the street. ｜ 夜里，一只胡狼沿着大街走了过来。
# enter: jackal_thief 1700 right
The jackal stops at Ali Baba's house. He puts a white mark on the door. ｜ 胡狼在阿里巴巴家门口停下，在门上画了一个白色记号。
# exit: jackal_thief right
@marjana I saw that! Tomorrow the thieves will come back to this door. ｜ 我看见了！明天大盗们就会回来找这扇门。
# checkpoint
# place: marjana 1000 left
# place: ali 420 right
# place: hero 560 right
@marjana I have an idea. Can you help me? ｜ 我有个主意，你能帮我吗？
* [Put the same mark on every door! ｜ 在每一扇门上都画同样的记号！]
  @hero Put the same mark on every door! ｜ 在每一扇门上都画同样的记号！ # speak
  ~ marks = true
  # prop: chalk ✏️ 900
  # tap: chalk Mark the doors with white chalk! ｜ 用白粉笔在每扇门上画记号！
  # unprop: chalk
  @marjana Now every door has a white mark. Which one is ours? Nobody knows! ｜ 现在每扇门上都有白记号，哪一扇是我们的？谁也不知道！
* [Wash our door clean. ｜ 把我们家的门擦干净。]
  -> wash_door
- # enter: jackal_thief 1800 right
  # enter: gem_beetle 1900 right
  @ali The thief is back, and he has a beetle with him! ｜ 那个大盗回来了，还带着一只甲虫！
# battle: a_b5 # explore: town_street
-> DONE

= wash_door
@hero Wash our door clean. ｜ 把我们家的门擦干净。
The thief comes back. "No mark? Then I will mark it again." ｜ 大盗又回来了：「没记号了？那我再画一个。」
# fail: 擦掉了他还会再画。让每扇门都一模一样，大盗就找不到了 —— 想想玛尔佳娜的聪明办法！
-> DONE

=== a6 ===
# stage: town_street
# place: marjana 1000 left
# place: ali 520 right
# place: hero 380 right
# enter: oil_merchant 1800 right
# walk: oil_merchant 1350
@oil_merchant Good evening! I sell oil. I have forty jars on my camels. ｜ 晚上好！我是卖油的，骆驼上驮着四十个大罐子。
@oil_merchant Can I sleep in your yard tonight? ｜ 今晚我能睡在你家院子里吗？
@ali Yes, of course. Come in! ｜ 当然可以，请进！
# exit: oil_merchant left
# emote: marjana ?
@marjana Hmm… his face. I saw that face at the cave. ｜ 嗯……他的脸，我在山洞那儿见过。
# checkpoint
# place: marjana 1000 left
# place: ali 520 right
# place: hero 380 right
@marjana Our lamp has no oil. Can I take some oil from his jars? ｜ 我们的灯没油了，我能从他的罐子里取点油吗？
* [Yes, but first knock on a jar and listen. ｜ 可以，不过先敲敲罐子听一听。]
  @hero Knock on a jar and listen! ｜ 敲敲罐子听一听！ # speak
  # prop: jar 🏺 1200
  # tap: jar Knock on the jar! ｜ 敲敲罐子！
  # unprop: jar
  # emote: marjana !
  A voice in the jar says, "Is it time, chief?" ｜ 罐子里有个声音说：「首领，到时候了吗？」
  @marjana A thief is in the jar! The oil merchant is the chief of the thieves! ｜ 罐子里有个大盗！那个卖油的就是大盗首领！
* [No, we can buy oil tomorrow. ｜ 不用了，明天再买油吧。]
  -> no_oil
- # enter: angry_camel 1800 right
  # shake
  @ali His camel is angry. It is kicking the gate! ｜ 他的骆驼生气了，在踢大门！
# timing: dodge angry_camel hero Jump! ｜ 跳开！
# battle: a_b6
-> DONE

= no_oil
@hero No, we can buy oil tomorrow. ｜ 不用了，明天再买油吧。
The house is dark. In the dark, the jars are very quiet… too quiet. ｜ 家里黑乎乎的，黑暗里那些罐子安静得……太安静了。
# fail: 玛尔佳娜觉得卖油的人很眼熟。去罐子那儿看一看、听一听，才能发现秘密！
-> DONE

=== a7 ===
# stage: house_yard
# place: marjana 900 right
# place: hero 760 right
The yard is full of big jars. ｜ 院子里摆满了大罐子。
@marjana How many jars have thieves in them? Let's count! Ten, twenty, thirty… ｜ 有多少个罐子里藏着大盗？我们来数一数！十、二十、三十……
# checkpoint
# place: marjana 900 right
# place: hero 760 right
@marjana Ten, twenty, thirty… what comes next? ｜ 十、二十、三十……下一个是多少？
* [Forty! ｜ 四十！]
  @hero Ten, twenty, thirty, forty! ｜ 十、二十、三十、四十！ # speak
  @marjana Forty jars. But only one has oil. So… thirty-nine thieves! ｜ 四十个罐子，只有一个装着油。所以……三十九个大盗！
* [Fifty! ｜ 五十！]
  -> fifty
- @marjana We must close every jar before they wake up. ｜ 我们得在他们醒来前把罐子都封上。
# prop: lid 🟤 1200
# tap: lid Put the lids on the jars! ｜ 把盖子盖到罐子上！
# unprop: lid
@marjana Close, close, close! Now they cannot get out. ｜ 盖上，盖上，盖上！现在他们出不来了。
# shake
# enter: oil_jar 1800 right
@hero Oh no! One big jar is jumping by itself! ｜ 糟糕！有一个大罐子自己蹦起来了！
# battle: a_b7 # explore: jar_yard
-> DONE

= fifty
@hero Fifty! ｜ 五十！
@marjana Hmm, that is too many. Count again with me. ｜ 嗯，太多了，再跟我数一遍。
# fail: 十个十个地数：ten、twenty、thirty，下一个是 forty（四十）。卖油的说过他有四十个罐子！
-> DONE

=== a8 ===
# stage: feast_hall
# place: ali 520 right
# place: marjana 900 right
# place: hero 380 right
# place: jackal_boss 1300 left
The oil merchant does not know his thieves are shut in. He sits at the feast. ｜ 卖油的还不知道他的手下都被关住了，他坐在宴席上。
@jackal_boss What a nice feast! Thank you, Ali Baba. ｜ 好丰盛的宴席！谢谢你，阿里巴巴。
@marjana (quietly) He has a knife under his coat. I must stop him. ｜ （小声地）他的外衣里藏着刀，我得阻止他。
@marjana I will dance for our guest! ｜ 我来给客人跳支舞！
# checkpoint
# place: ali 520 right
# place: marjana 900 right
# place: hero 380 right
# place: jackal_boss 1300 left
@marjana {hero}, play the drum for my dance! Slow or quick? ｜ {hero}，为我的舞打鼓吧！慢的还是快的？
* [Quick, quick, quick! ｜ 快，快，快！]
  @hero Quick, quick, quick! ｜ 快，快，快！ # speak
  # prop: drum 🥁 650
  # tap: drum Play the drum! ｜ 敲鼓！
  # unprop: drum
  # jump: marjana
  # jump: marjana
  @marjana I dance and spin… and now I can see it! ｜ 我跳啊转啊……现在我看清楚了！
  # walk: marjana 1150
  @marjana Master, look! This is no oil merchant. This is the chief of the forty thieves! ｜ 主人，快看！他根本不是卖油的，他是四十大盗的首领！
* [Slow… so slow… ｜ 慢……好慢……]
  -> slow_drum
- # emote: jackal_boss !
  @jackal_boss Thieves, come out! Come out of your jars! ｜ 大盗们，出来！从罐子里出来！
@ali Your thieves cannot come out. But these jackals can! ｜ 你的手下出不来了。可这几只胡狼还在！
# enter: jackal_thief 1800 right
# battle: a_b8
-> DONE

= slow_drum
@hero Slow… so slow… ｜ 慢……好慢……
The slow music makes everyone sleepy. The chief smiles. He has time to take out his knife. ｜ 慢悠悠的音乐让大家都犯困了。首领笑了，他有时间掏出刀来了。
# fail: 要打快快的鼓（quick），玛尔佳娜才能边跳边转，靠近大盗首领看个清楚！
-> DONE

=== a9 ===
# stage: treasure_cave
# place: jackal_boss 1300 left
# enter: ali 380
# enter: marjana 520
# enter: hero 660
The chief runs back to the cave. Everybody runs after him. ｜ 首领逃回了山洞，大家都追了上去。
@jackal_boss Open Sesame! ｜ 芝麻开门！
# shake
@jackal_boss This treasure is mine! All of it! ｜ 这些宝藏都是我的！全是我的！
@marjana It is not yours. You took it from the people of the town. ｜ 不是你的。那是你从城里的人那儿抢来的。
# checkpoint
# place: jackal_boss 1300 left
# place: ali 380 right
# place: marjana 520 right
# place: hero 660 right
@ali He is going to close the cave with us inside! ｜ 他要把我们关在山洞里！
* [Stand in the door so it cannot close! ｜ 站在门口，不让门关上！]
  @hero Stand in the door! ｜ 站在门口！ # speak
  # prop: rock 🪨 900
  # drag: rock hero Put the rock in the door. ｜ 把石头塞进门缝里。
  # unprop: rock
  @marjana Clever! Now the door cannot close. ｜ 真聪明！现在门关不上了。
* [Run deep into the cave. ｜ 往山洞深处跑。]
  -> deep_cave
- @jackal_boss Then I will fight you all! ｜ 那我就跟你们全部打一场！
# shake
# battle: a_boss # explore: cave_inside
-> DONE

= deep_cave
@hero Run deep into the cave. ｜ 往山洞深处跑。
# shake
Boom! The rock closes. It is dark, and the chief laughs outside. ｜ 轰！石头关上了，里面一片漆黑，首领在外面哈哈大笑。
# fail: 跑进山洞深处，门一关就出不去了！要守住门口，不让它关上。
-> DONE

=== a10 ===
# stage: treasure_cave
# place: jackal_boss 1300 left
# place: ali 520 right
# place: marjana 760 right
# place: kasim 380 right
# place: hero 640 right
The chief sits on the floor. His curved sword falls down. ｜ 首领一屁股坐在地上，弯刀掉了。
# emote: jackal_boss 💧
@jackal_boss You won. You are too clever for me. ｜ 你们赢了。你们太聪明了，我斗不过。
# checkpoint
# place: jackal_boss 1300 left
# place: ali 520 right
# place: marjana 760 right
# place: kasim 380 right
# place: hero 640 right
@kasim So much gold! What do we do with it? ｜ 这么多金子！我们拿它怎么办？
* [Give it back to the people of the town. ｜ 还给城里的人。]
  ~ kind = kind + 1
  @hero Give it back to the people of the town. ｜ 还给城里的人。
  # prop: gold 🪙 1000
  # drag: gold ali Give the gold to Ali Baba to take to town. ｜ 把金子交给阿里巴巴，让他带回城里。
  # unprop: gold
  @ali Yes. A little for my family, and the rest for everybody. ｜ 对。一点点给我的家人，剩下的都给大家。
* [Keep it all! ｜ 全都留着！]
  @hero Keep it all! ｜ 全都留着！
  @ali Hmm… but it is not ours. ｜ 嗯……可这不是我们的呀。
- The colors come back to the story. The hill is gold in the sun, and the town is bright and happy. ｜ 故事的颜色回来了：山在阳光下金灿灿的，城里又亮堂又热闹。
{ kind >= 2:
  @kasim I was greedy before. Now I want to help, too. I will open a bread shop for the poor! ｜ 我以前太贪心了。现在我也想帮忙，我要给穷人开一家面包铺！
  @jackal_boss And we… we will guard the camel road, so nobody takes gold again. ｜ 我们……我们去守着骆驼走的路，再也没人能抢金子了。
- else:
  @jackal_boss We will go far, far away into the desert. ｜ 我们会走得远远的，走进沙漠深处。
}
{ marks:
  @ali Marjana, your white marks on every door saved our house! ｜ 玛尔佳娜，你在每扇门上画的白记号救了我们家！
}
# walk: marjana 860
@marjana {hero}, I can count, I can mark, and I can see every trick. Can I come on your adventure? ｜ {hero}，我会数数、会画记号，什么诡计都瞒不过我。我能跟你去冒险吗？
@ali Take her! She is the cleverest friend you can have. ｜ 带上她吧！她是你能找到的最聪明的朋友。
The story is finished. ｜ 故事讲完了。
# clear
-> DONE

=== npc_ali ===
{ kind >= 2:
  @ali The town is happy now. Kind hands are better than full bags. ｜ 城里的人现在都很开心。善良的手比装满的口袋更好。
- else:
  @ali Chop, chop! I still cut wood every morning. ｜ 咔，咔！我每天早上还是去砍柴。
}
-> DONE

=== npc_marjana ===
{ marks:
  @marjana One white mark is a secret. Forty white marks are no secret at all! ｜ 一个白记号是秘密，四十个白记号就不是秘密啦！
- else:
  @marjana Ten, twenty, thirty, forty! Counting is my favourite game. ｜ 十、二十、三十、四十！数数是我最喜欢的游戏。
}
-> DONE

=== npc_kasim ===
@kasim I said "Open Wheat" and "Open Bean"… never again! It is Open Sesame! ｜ 我说了「小麦开门」「豆子开门」……再也不会了！是芝麻开门！
-> DONE

=== npc_spice_granny ===
@spice_granny Pepper, salt and potions! A little spice makes you strong. ｜ 胡椒、盐和药水！一点点香料让你变强壮。
-> DONE

=== npc_coppersmith ===
@coppersmith Copper pots and curved swords. Tap, tap, tap, all day long! ｜ 铜锅和弯刀，叮，叮，叮，敲一整天！
-> DONE
