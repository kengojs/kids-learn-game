// 木偶奇遇记 · 主线与闲聊（蓝本：科洛迪《木偶奇遇记》1883，公有领域；文字为本项目自己改写，照原书写：大鲨鱼、蓝头发的仙女、
// 会说话的蟋蟀；不用任何电影或动画的名字和造型。情节改温和：没有人被吊起来或打伤，狐狸和猫只是骗子，最后被戳穿）
// 写法同前几本：@角色id 开头表示谁在说话；「English ｜ 中文」双语；{hero} = 孩子起的名字。
// 分支剧情（GDD §10.5）：# checkpoint / # fail: 原因 / VAR 变量。过场（GDD §10.8）：每章 # stage 开场，至少一处动手或跟读。
// 主题词：honest / lie / true / sorry、school / book / pencil / learn / read、father / boy / puppet / wood / nose、
// sea / boat / fish / whale / beach / wave、money / coin / plant / grow。
VAR hero = "勇者"
VAR kind = 0
VAR honest = false

=== p1 ===
# stage: wood_shop
# place: geppetto 1000 left
# enter: hero 420
In a little town, an old woodcarver lives in a tiny shop. ｜ 在一个小镇上，一位老木匠住在一间小小的木匠铺里。
@geppetto I am Geppetto. I have no family, so I will make a wooden boy. ｜ 我叫杰佩托。我没有家人，所以我要刻一个木头小男孩。
# walk: hero 800
@hero Hello! I am {hero}. I fell into this storybook. Can I help? ｜ 你好！我是 {hero}，我掉进这本故事书里来了。我能帮忙吗？
# prop: wood 🪵 900
@geppetto Yes! Hold this piece of wood. It is a very special piece. ｜ 好呀！帮我扶住这块木头，这是一块很特别的木头。
# tap: wood Tap, tap! Help carve the puppet! ｜ 嗒，嗒！帮忙刻木偶！
# unprop: wood
# shake
# enter: pinocchio 1150 left
@pinocchio Hello! Ha ha! I can talk, and I can run! ｜ 你好！哈哈！我会说话，还会跑！
@geppetto My boy! I will call you Pinocchio. ｜ 我的孩子！我叫你皮诺乔吧。
# checkpoint
# place: geppetto 1000 left
# place: pinocchio 1150 left
# place: hero 800 right
@pinocchio What do I say to him, {hero}? ｜ {hero}，我该跟他说什么？
* [Run out of the door and play! ｜ 跑出门去玩！]
  -> run_away
* [Say: Thank you, Father. ｜ 说：谢谢你，爸爸。]
  @hero Say: Thank you, Father. ｜ 说：谢谢你，爸爸。 # speak
  @pinocchio Thank you, Father! ｜ 谢谢你，爸爸！
  # emote: geppetto ♥
  @geppetto Oh, my wooden boy. You make me so happy. ｜ 哦，我的木头孩子，你让我好开心。
- # enter: wood_termite 1800 right
  # emote: wood_termite !
  @geppetto Termites! They want to eat the wood in my shop! ｜ 木蛀虫！它们想把我铺子里的木头啃光！
# battle: n_b1 # explore: wood_shop
-> DONE

= run_away
@hero Run out of the door and play! ｜ 跑出门去玩！
# run: pinocchio 1800
# emote: geppetto 💧
@geppetto Pinocchio! Come back! ｜ 皮诺乔！快回来！
# fail: 爸爸刚把木偶刻出来，一句谢谢都没说就跑了，爸爸会伤心的。先说：Thank you, Father.
-> DONE

=== p2 ===
# stage: wood_shop
# place: pinocchio 900 right
# place: hero 760 right
# place: cricket_friend 1200 left
@cricket_friend Cri-cri! Hello, Pinocchio. I live in this room. ｜ 唧唧！你好，皮诺乔。我住在这个屋子里。
@cricket_friend A good boy goes to school and learns to read. ｜ 好孩子要去上学，学认字。
@pinocchio School? Boring! I want to play all day. ｜ 上学？好无聊！我想玩一整天。
# checkpoint
# place: pinocchio 900 right
# place: hero 760 right
# place: cricket_friend 1200 left
@pinocchio What do I tell this little cricket? ｜ 我该跟这只小蟋蟀说什么？
* [Be quiet, cricket! Go away! ｜ 闭嘴，蟋蟀！走开！]
  -> shut_up
* [OK, I will listen. I will go to school. ｜ 好，我听你的，我去上学。]
  @hero OK, I will listen. I will go to school. ｜ 好，我听你的，我去上学。 # speak
  # jump: cricket_friend
  @cricket_friend Cri-cri! Good boy! ｜ 唧唧！好孩子！
- # enter: geppetto 400 right
  @geppetto I have no money for a schoolbook… so I sold my warm coat. Here is your book! ｜ 我没钱买课本……所以我把暖和的外套卖了。给，这是你的课本！
# prop: book 📕 600
# drag: book pinocchio Give the schoolbook to Pinocchio. ｜ 把课本交给皮诺乔。
# unprop: book
# enter: ink_blot 1850 right
@cricket_friend Cri! A blot of ink is jumping off the desk! ｜ 唧！一团墨水从桌子上跳下来了！
# battle: n_b2
-> DONE

= shut_up
@hero Be quiet, cricket! Go away! ｜ 闭嘴，蟋蟀！走开！
# emote: cricket_friend 💧
@cricket_friend Cri… you will be sorry one day. ｜ 唧……总有一天你会后悔的。
# fail: 蟋蟀说的是对的话。好朋友的提醒要好好听 —— OK, I will listen.
-> DONE

=== p3 ===
# stage: puppet_theater
# place: pinocchio 700 right
# place: hero 560 right
On the way to school, Pinocchio hears music. There is a puppet show! ｜ 在上学的路上，皮诺乔听见了音乐声。有一场木偶戏！
@pinocchio Puppets like me! I want to see the show. But a ticket costs money… ｜ 跟我一样的木偶！我想看戏。可是票要花钱……
@pinocchio I can sell my schoolbook for a ticket! ｜ 我可以把课本卖了换一张票！
# checkpoint
# place: pinocchio 700 right
# place: hero 560 right
* [Yes, sell the book! ｜ 好，把课本卖了！]
  -> sell_book
* [No! Your father sold his coat for that book. ｜ 不行！你爸爸卖了外套才给你买的课本。]
  @hero No! Your father sold his coat for that book. ｜ 不行！你爸爸卖了外套才给你买的课本。 # speak
  # emote: pinocchio 💧
  @pinocchio You are right… Father is cold now, for me. I will keep the book. ｜ 你说得对……爸爸为了我，现在正挨冻呢。我留着课本。
- # shake
  # enter: show_marionette 1800 left
  The biggest puppet on the stage pulls at its strings. It jumps down! ｜ 戏台上最大的木偶扯着线，跳了下来！
@pinocchio It wants me to stay in the show forever! ｜ 它想让我永远留在戏里！
# timing: dodge show_marionette hero Jump! ｜ 跳开！
# battle: n_b3
-> DONE

= sell_book
@hero Yes, sell the book! ｜ 好，把课本卖了！
Pinocchio sells the book. He sees the show, but now he has no book for school. ｜ 皮诺乔把课本卖了。他看了戏，可是再也没有上学的课本了。
# fail: 那本课本是爸爸卖了暖和的外套才换来的！不能为了看戏把它卖掉。
-> DONE

=== p4 ===
# stage: miracle_field
# place: liar_fox 1200 left
# place: liar_cat 1350 left
# enter: pinocchio 680
# enter: hero 540
On the road, Pinocchio meets a fox and a cat. ｜ 在路上，皮诺乔遇见了一只狐狸和一只猫。
@pinocchio Look! The puppet man gave me five gold coins for my father! ｜ 看！木偶戏的老板给了我五枚金币，让我带给爸爸！
# emote: liar_fox !
@liar_fox Five coins? Come to the Field of Miracles. Plant your coins, and a money tree will grow! ｜ 五枚金币？跟我们去奇迹田吧。把金币种下去，就会长出一棵摇钱树！
@liar_cat Yes, yes, a tree full of gold coins! ｜ 对，对，一整棵树都是金币！
# checkpoint
# place: liar_fox 1200 left
# place: liar_cat 1350 left
# place: pinocchio 680 right
# place: hero 540 right
@pinocchio A money tree! Shall I plant my coins? ｜ 摇钱树！我要把金币种下去吗？
* [Yes, plant them! They will grow. ｜ 种吧！它们会长出来的。]
  -> plant_coins
* [Money does not grow on trees! ｜ 钱不会长在树上！]
  @hero Money does not grow on trees! ｜ 钱不会长在树上！ # speak
  @pinocchio Oh… you are right. Coins are not seeds. ｜ 哦……你说得对，金币又不是种子。
  # emote: liar_fox 💧
  @liar_fox Hmph! Then we will take them another way. ｜ 哼！那我们就换个办法拿。
- # exit: liar_fox left
  # exit: liar_cat left
  # enter: coin_magpie 1800 right
  @hero A magpie! The fox sent it to steal the coins! ｜ 一只喜鹊！是狐狸派它来偷金币的！
# battle: n_b4 # explore: miracle_field
-> DONE

= plant_coins
@hero Yes, plant them! They will grow. ｜ 种吧！它们会长出来的。
Pinocchio plants the coins and waits. At night, the fox and the cat dig them up and run away. ｜ 皮诺乔把金币种下去，一直等。夜里，狐狸和猫把金币挖走跑掉了。
# fail: 金币不是种子，种下去不会长成树！狐狸和猫是在骗人：Money does not grow on trees!
-> DONE

=== p5 ===
# stage: forest_path
# place: blue_fairy 1200 left
# enter: pinocchio 680
# enter: hero 540
In a dark forest, there is a little white house. A fairy with blue hair lives here. ｜ 黑黑的树林里有一座白色小房子，里面住着一位蓝头发的仙女。
@blue_fairy Little puppet, you look tired. Where are your gold coins? ｜ 小木偶，你看起来好累。你的金币呢？
# checkpoint
# place: blue_fairy 1200 left
# place: pinocchio 680 right
# place: hero 540 right
@pinocchio Should I tell her the true story? ｜ 我要把真话告诉她吗？
* [Say: I lost them. ｜ 说：我弄丢了。]
  -> tell_lie
* [Tell the truth: The fox and the cat tricked me. ｜ 说真话：狐狸和猫骗了我。]
  @hero The fox and the cat tricked me. I was wrong to listen to them. ｜ 狐狸和猫骗了我。我不该听他们的。 # speak
  ~ honest = true
  @blue_fairy Thank you for telling the truth. Look, your nose did not grow. ｜ 谢谢你说真话。看，你的鼻子没有变长。
- @blue_fairy A lie grows and grows, like a long nose. The truth makes you light. ｜ 谎话会越长越长，就像长鼻子。说真话会让你一身轻松。
# shake
# enter: wind_mouse 1850 right
@pinocchio Something is clicking in the bushes… tick, tick, tick! ｜ 树丛里有东西在咔嗒响……嘀嗒，嘀嗒，嘀嗒！
# battle: n_b5
-> DONE

= tell_lie
@hero Say: I lost them. ｜ 说：我弄丢了。
@pinocchio I… I lost them. ｜ 我……我弄丢了。
# prop: nose 🥕 800
# emote: pinocchio !
# shake
# emote: pinocchio 💧
Pinocchio's nose grows longer, and longer, and LONGER! He cannot move his head. ｜ 皮诺乔的鼻子变长了，越来越长，越来越长！他的头都转不动了。
# unprop: nose
# fail: 一说谎，鼻子就变长！金币是被狐狸和猫骗走的 —— 要说真话（tell the truth）。
-> DONE

=== p6 ===
# stage: fairy_house
# place: blue_fairy 1100 left
# place: fairy_snail 1300 left
# enter: pinocchio 680
# enter: hero 540
Pinocchio is cold and sick after the long night. ｜ 走了一整夜，皮诺乔又冷又病。
@blue_fairy Here is your medicine. It will make you better. ｜ 这是你的药，喝了就会好。
@pinocchio No! It is bitter! I do not want it! ｜ 不要！太苦了！我不喝！
# checkpoint
# place: blue_fairy 1100 left
# place: fairy_snail 1300 left
# place: pinocchio 680 right
# place: hero 540 right
* [Do not drink it. Throw it away. ｜ 别喝了，扔掉吧。]
  -> no_medicine
* [Drink the medicine, then eat a sweet! ｜ 先喝药，再吃一块糖！]
  @hero Drink the medicine, then eat a sweet! ｜ 先喝药，再吃一块糖！ # speak
  # prop: medicine 🧪 900
  # drag: medicine pinocchio Give the medicine to Pinocchio. ｜ 把药递给皮诺乔。
  # unprop: medicine
  @pinocchio Gulp… yuck! But… I feel better already! ｜ 咕咚……好苦！可是……我已经感觉好多了！
- @fairy_snail I… will… bring… the… sweet… ｜ 我……去……拿……糖……
# enter: candy_imp 1850 right
@blue_fairy Oh! The sweets have come to life. Candy imps! ｜ 哎呀！糖果活过来了，是糖果捣蛋鬼！
# battle: n_b6 # explore: fairy_house
-> DONE

= no_medicine
@hero Do not drink it. Throw it away. ｜ 别喝了，扔掉吧。
# emote: pinocchio 💧
Pinocchio gets colder and sicker. ｜ 皮诺乔越来越冷，病得越来越重。
# fail: 药虽然苦，可是能治病！先喝药，再吃一块糖就不苦啦。
-> DONE

=== p7 ===
# stage: toyland
# place: pinocchio 700 right
# place: hero 560 right
A big coach full of children comes down the road. It is made of candy! ｜ 一辆坐满孩子的大马车沿着路开过来，车是糖做的！
@pinocchio It goes to Toyland! No school, no books, only games every day! ｜ 它去玩具国！不上学、不读书，每天都是游戏！
In Toyland, the children play and play… and their ears begin to grow long and furry. ｜ 在玩具国里，孩子们玩啊玩……他们的耳朵开始变得又长又毛茸茸。
# emote: pinocchio !
@pinocchio My ears! They are like donkey ears! ｜ 我的耳朵！像驴子的耳朵！
# checkpoint
# place: pinocchio 700 right
# place: hero 560 right
* [Stay and play forever! ｜ 留下来一直玩！]
  -> stay_play
* [Go home before night, and go to school! ｜ 天黑前回家，明天去上学！]
  @hero Go home before night, and go to school! ｜ 天黑前回家，明天去上学！ # speak
  # prop: ears 👂 760
  # tap: ears Tap the long ears to make them small! ｜ 点一点长耳朵，让它们变小！
  # unprop: ears
  @pinocchio Phew! My ears are small again. ｜ 呼！我的耳朵又变小了。
- # shake
  # enter: candy_coach 1850 right
  @hero The candy coach is coming back to take us! ｜ 糖果马车又回来要把我们拉走了！
# battle: n_b7
-> DONE

= stay_play
@hero Stay and play forever! ｜ 留下来一直玩！
The ears grow longer. Now there is a tail too! "Hee-haw!" says Pinocchio. ｜ 耳朵越来越长，还长出了尾巴！皮诺乔一开口：「咿——啊！」
# fail: 只玩不学，就会在玩具国变成小驴子！天黑前要回家，明天去上学。
-> DONE

=== p8 ===
# stage: sea_shore
# place: pinocchio 700 right
# place: hero 560 right
Pinocchio runs home. But the shop is empty. ｜ 皮诺乔跑回家，可是木匠铺里空空的。
@cricket_friend Cri-cri! Your father went to sea in a little boat to find you. A big storm came! ｜ 唧唧！你爸爸坐着小船出海去找你了。后来来了一场大风暴！
# shake
@pinocchio Father! I must find him! ｜ 爸爸！我一定要找到他！
# checkpoint
# place: pinocchio 700 right
# place: hero 560 right
* [It is too far. Forget about him. ｜ 太远了，别管他了。]
  -> forget_father
* [Let's take a boat and go to sea! ｜ 我们坐船出海去找！]
  ~ kind = kind + 1
  @hero Let's take a boat and go to sea! ｜ 我们坐船出海去找！ # speak
  # prop: boat ⛵ 900
  # drag: boat pinocchio Push the little boat to Pinocchio. ｜ 把小船推到皮诺乔身边。
  # unprop: boat
  @pinocchio Wood floats! I am not afraid of the sea. ｜ 木头会浮！我不怕大海。
- # enter: sea_crab 1800 right
  # enter: jelly_glow 1900 right
  @hero Crabs and jellyfish on the beach! ｜ 海滩上有螃蟹和水母！
# battle: n_b8 # explore: sea_shore
-> DONE

= forget_father
@hero It is too far. Forget about him. ｜ 太远了，别管他了。
# emote: pinocchio 💧
@pinocchio But… he sold his coat for me. ｜ 可是……他为了我把外套都卖了。
# fail: 爸爸为了找皮诺乔才出的海，可不能丢下他！坐船出海去找吧。
-> DONE

=== p9 ===
# stage: shark_belly
# place: geppetto 1200 left
# enter: pinocchio 680
# enter: hero 540
A huge shark opens its mouth and swallows the boat! ｜ 一条大鲨鱼张开大嘴，把小船一口吞了下去！
Inside the shark, it is dark. Far away, there is a little candle. ｜ 鲨鱼肚子里黑漆漆的，远处有一点小小的烛光。
# prop: candle 🕯️ 1100
@geppetto Who is there? Pinocchio? Is it you? ｜ 谁在那儿？皮诺乔？是你吗？
@pinocchio Father! I found you! ｜ 爸爸！我找到你了！
# unprop: candle
# walk: pinocchio 1050
# emote: geppetto ♥
# checkpoint
# place: geppetto 1200 left
# place: pinocchio 1050 right
# place: hero 540 right
@geppetto I have been here for days. How can we get out? ｜ 我在这儿待了好多天了。我们怎么出去呢？
* [Stay here and wait. ｜ 待在这儿等着。]
  -> wait_inside
* [The shark sleeps with its mouth open. Let's swim out now! ｜ 鲨鱼张着嘴睡觉，我们现在就游出去！]
  @hero The shark sleeps with its mouth open. Let's swim out now! ｜ 鲨鱼张着嘴睡觉，我们现在就游出去！ # speak
  @pinocchio Father, hold on to me. Wood floats! ｜ 爸爸，抓紧我，木头会浮！
- # shake
  # enter: shark_boss 1850 left
  @shark_boss Who is walking on my tongue?! ｜ 谁在我的舌头上走来走去？！
# timing: dodge shark_boss hero Jump! ｜ 跳开！
@hero It woke up! We must fight our way out! ｜ 它醒了！我们只能打出去了！
# battle: n_boss # explore: shark_belly
-> DONE

= wait_inside
@hero Stay here and wait. ｜ 待在这儿等着。
The candle gets smaller and smaller. Soon it will go out. ｜ 蜡烛越烧越短，很快就要灭了。
# fail: 待在鲨鱼肚子里只会越来越黑。趁鲨鱼张着嘴睡觉，赶快游出去！
-> DONE

=== p10 ===
# stage: wood_shop
# place: geppetto 1100 left
# place: pinocchio 800 right
# place: hero 560 right
# place: cricket_friend 1300 left
Pinocchio and his father are home again. But Father is weak and tired. ｜ 皮诺乔和爸爸回到了家。可是爸爸又虚弱又疲惫。
@pinocchio Father needs warm milk every day. Milk costs money. ｜ 爸爸每天都要喝热牛奶，牛奶要花钱。
# checkpoint
# place: geppetto 1100 left
# place: pinocchio 800 right
# place: hero 560 right
# place: cricket_friend 1300 left
@pinocchio What should I do? ｜ 我该怎么做？
* [Work hard and learn hard to help Father. ｜ 努力干活、努力学习，帮爸爸。]
  ~ kind = kind + 1
  @hero Work hard and learn hard to help Father. ｜ 努力干活、努力学习，帮爸爸。 # speak
  # prop: milk 🥛 950
  # drag: milk geppetto Give the warm milk to Father. ｜ 把热牛奶递给爸爸。
  # unprop: milk
  # emote: geppetto ♥
* [Play all day, Father can wait. ｜ 玩一整天，爸爸等等吧。]
  @hero Play all day, Father can wait. ｜ 玩一整天，爸爸等等吧。
  @cricket_friend Cri… ｜ 唧……
- # enter: blue_fairy 1500 left
  @blue_fairy Pinocchio, you were brave at sea, and you found your father. ｜ 皮诺乔，你在海上很勇敢，还找到了你的爸爸。
# shake
# exit: pinocchio right
# enter: real_boy 800 right
The next morning, Pinocchio wakes up. He is not wood any more. He is a real boy! ｜ 第二天早上，皮诺乔醒来，发现自己不再是木头了。他是一个真正的孩子了！
@real_boy Father! Look at my hands! Look at my nose! ｜ 爸爸！看我的手！看我的鼻子！
The colors come back to the story. The shop is warm, the sea is blue, and the sun is bright. ｜ 故事的颜色回来了：木匠铺暖暖的，大海蓝蓝的，太阳亮亮的。
{ kind >= 2:
  @geppetto You worked for me, and you learned for me. You are the best son in the world. ｜ 你为我干活，为我学习。你是世界上最好的儿子。
  @blue_fairy A real boy has a real, kind heart. ｜ 真正的孩子，有一颗真正善良的心。
- else:
  @geppetto My boy, real at last. Now, let's go to school together tomorrow. ｜ 我的孩子，终于变成真的了。明天，我们一起去学校吧。
}
{ honest:
  @real_boy I told the truth to the fairy, and my nose stayed small. I will always tell the truth! ｜ 我对仙女说了真话，鼻子就没变长。我以后都说真话！
}
# walk: cricket_friend 1000
@cricket_friend Cri-cri! {hero}, Pinocchio does not need me any more. Can I come on your adventure? I will remind you of the right thing! ｜ 唧唧！{hero}，皮诺乔不再需要我了。我能跟你去冒险吗？我会提醒你做对的事！
@real_boy Take him! He is small, but he is always right. ｜ 带上他吧！他虽然小，可他说的总是对的。
The story is finished. ｜ 故事讲完了。
# clear
-> DONE

=== npc_pinocchio ===
{ honest:
  @pinocchio My nose is small, because I tell the truth! ｜ 我的鼻子小小的，因为我说真话！
- else:
  @pinocchio School is not boring after all. I can read now! ｜ 上学一点都不无聊。我现在会认字了！
}
-> DONE

=== npc_geppetto ===
{ kind >= 2:
  @geppetto Every day my boy brings me warm milk. I am the happiest father! ｜ 我的孩子每天都给我端热牛奶。我是最幸福的爸爸！
- else:
  @geppetto Tap, tap. A good piece of wood can become anything. ｜ 嗒，嗒。一块好木头，能变成任何东西。
}
-> DONE

=== npc_fairy_snail ===
@fairy_snail Wel… come… Potions… are… here… Take… your… time… ｜ 欢……迎……药水……在……这儿……慢……慢……挑……
-> DONE

=== npc_toy_maker ===
@toy_maker Wooden swords, little bows and big hammers. Toys for brave children! ｜ 木头剑、小弓和大锤子。给勇敢孩子的玩具！
-> DONE
