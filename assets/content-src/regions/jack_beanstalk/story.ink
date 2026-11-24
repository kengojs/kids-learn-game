// 杰克与魔豆 · 主线与闲聊（蓝本：英国民间故事《杰克与魔豆》，公有领域；文字为本项目自己改写，情节改温和：巨人不会被打死，最后的结局由孩子的选择决定）
// 写法同《小红帽》《三只小猪》：@角色id 开头表示谁在说话；「English ｜ 中文」双语；{hero} = 孩子起的名字。
// 前几章英文短，越往后越长。分支剧情（GDD §10.5）：
//   # checkpoint      —— 「从这一段重来」从这一行重新开始（写在选择前面的提示句上）
//   # fail: 原因       —— 故事走偏了：显示原因，孩子选择「从这一段重来」或「整章重来」
//   VAR 变量           —— 孩子的选择会记到下一章
// 标签：# battle: 战斗id（章节末尾的战斗门槛） # explore: 探索id（章节开始前先进 explore.json 里的探索场景） # clear（区域通关）
VAR hero = "勇者"
VAR kind = 0
VAR bread = false

=== j1 ===
# stage: poor_farm
# place: jack_mom 330 right
# place: jack 560 left
# enter: hero 760
# jump: jack
@jack Hello! I am Jack. I live here with my mom. ｜ 你好！我是杰克，我和妈妈住在这里。
@hero I am {hero}. Nice to meet you! ｜ 我是 {hero}，很高兴认识你！
@jack Come in. But I have no cake for you. ｜ 请进。可是我没有蛋糕招待你。
# prop: bowl 🥣 440
# emote: jack 💧
@jack Look. The bowl is empty. The bread is gone. ｜ 你看，碗是空的，面包也没有了。
# unprop: bowl
# emote: jack_mom 💧
@jack_mom Jack, we have no food and no money. ｜ 杰克，我们没有吃的，也没有钱了。
@jack_mom We have only one thing. It is our cow, Milky. ｜ 我们只剩一样东西：我们的奶牛小白。
@jack_mom Please take her to the market and sell her. ｜ 请把她牵到集市上卖掉。
@jack_mom Sell her for ten gold coins. Not less! ｜ 要卖十个金币，一个也不能少！
# emote: jack !
@jack Ten gold coins. I will remember. ｜ 十个金币，我会记住的。
# place: cow 1280 left
# walk: jack 1080
# walk: hero 940
You go to the barn with Jack. Milky looks at you with big, brown eyes. ｜ 你和杰克走到牛棚。小白睁着大大的棕色眼睛看着你们。
# emote: cow 💧
@cow Moo… ｜ 哞……
@jack Milky, I must take you to the market. I am sorry. ｜ 小白，我得带你去集市了，对不起。
* [Pat the cow. "Be a good girl, Milky." ｜ 摸摸奶牛：「乖乖的，小白。」]
  ~ kind = kind + 1
  @hero Be a good girl, Milky. We will be back soon. ｜ 乖乖的，小白。我们很快就回来。
  # tap: cow Pat Milky! ｜ 摸摸小白！
  # emote: cow ♥
  @cow Moo! ｜ 哞！
  @jack Thank you, {hero}. She likes you. ｜ 谢谢你，{hero}。她喜欢你。
* [Hurry up, cow! ｜ 快点走，牛！]
  @hero Hurry up, cow! It is late! ｜ 快点走，牛！时间不早啦！
  @cow Moo… ｜ 哞……
  @jack Not so fast. She is old, and she is sad. ｜ 别太快，她年纪大了，而且她很难过。
- # walk: jack_mom 760 # prop: bread 🍞 820
  @jack_mom Wait, Jack. Here is some bread for lunch. ｜ 等一下，杰克。这是你的午饭，一小块面包。
~ bread = true
# drag: bread jack Give the bread to Jack. ｜ 把面包拿给杰克。
# emote: jack ♥
@jack Thank you, Mom. ｜ 谢谢妈妈。
@jack_mom Come straight home. And be careful on the road! ｜ 要直接回家。路上要小心！
# walk: jack 1620
# walk: cow 1500
# walk: hero 1760
You walk down a long road. The sun is hot, and the grass is dry. ｜ 你们沿着长长的路走。太阳很大，草地也干巴巴的。
You come to a sign. ｜ 你们来到一个路牌前。
# checkpoint
# place: jack_mom 760 right
# place: jack 1620 right
# place: cow 1500 right
# place: hero 1760 left
# emote: jack ?
Market: turn right. Mill: go straight. Farm: turn left. ｜ 路牌上写的是英文，仔细读一读！
@jack Where is the market? ｜ 集市在哪边？
* [Turn right. ｜ 往右走。]
  @hero Turn right! ｜ 往右走！ # speak
  # jump: jack
  @jack Yes! I can see the flags. Let's go! ｜ 对！我看到旗子了，我们走吧！
* [Go straight. ｜ 直走。]
  -> wrong_mill
* [Turn left. ｜ 往左走。]
  -> wrong_farm
- # enter: field_rat 1000 left # face: jack left # face: hero left # emote: jack !
  Wait! Something is moving in the old garden. ｜ 等等！旁边那座旧菜园里有东西在动。
@jack Rats! They are eating the carrots! ｜ 是老鼠！它们在啃胡萝卜！
# run: field_rat 1350
@jack They want my bread, too! ｜ 它们连我的面包也想吃！
# battle: j_b1 # explore: jack_kitchen
-> DONE

= wrong_mill
@hero Go straight! ｜ 直走！
You walk and walk. At last you see an old mill. ｜ 你们走啊走，终于看到一座旧磨坊。
The mill is closed. There is no market here. ｜ 磨坊关着门，这里没有集市。
# fail: 路牌上写着 Market: turn right —— 去集市要往右走。回去再读一遍路牌吧！
-> DONE

= wrong_farm
@hero Turn left! ｜ 往左走！
You come to a farm. A big dog barks at you. Woof! Woof! ｜ 你们走到一个农场，一条大狗冲着你们汪汪叫。
@jack This is not the market. Run! ｜ 这儿不是集市，快跑！
# fail: 路牌上写着 Farm: turn left，往左是农场。去集市要往右走，回去再读一遍路牌吧！
-> DONE

=== j2 ===
# checkpoint
# stage: market
# place: baker 300 right
# place: peddler 1180 left
# place: cow 900 right
# place: jack 760 right
# place: hero 620 right
The market is full of people. It is loud and happy. ｜ 集市里挤满了人，又热闹又开心。
# jump: baker
@baker Fresh bread! Hot bread! ｜ 新鲜的面包！热腾腾的面包！
# jump: peddler
@peddler Hats, shoes and pots! ｜ 帽子、鞋子和锅！
@jack Milky, stay close to me. ｜ 小白，紧紧跟着我。
# enter: lady 1030 right
# emote: lady ♥
A fine lady comes to Jack. She looks at Milky and smiles. ｜ 一位穿着漂亮的太太走到杰克面前，看着小白笑了。
@lady What a nice cow! I will give you three gold coins. ｜ 多好的奶牛！我给你三个金币。
@jack Three gold coins… ｜ 三个金币……
# emote: jack ?
@jack Mom said ten gold coins. What do I say? ｜ 妈妈说要十个金币。我该怎么说？
* [Yes, three coins. Thank you! ｜ 好的，三个金币，谢谢！]
  -> too_cheap
* [No, ten gold coins, please. ｜ 不行，请给十个金币。]
  @hero No, ten gold coins, please. ｜ 不行，请给十个金币。 # speak
  # exit: lady right
  @lady Ten? That is too much for me. Goodbye! ｜ 十个？对我来说太多了。再见！
  @jack Good job, {hero}. I remembered Mom's words. ｜ 干得好，{hero}。我记住了妈妈的话。
- # walk: hero 1380 # walk: jack 1520 # walk: cow 1640 # emote: jack 💧
  You walk on. Jack is tired and hungry. His tummy says: grrr! ｜ 你们继续往前走。杰克又累又饿，肚子咕咕叫。
# enter: old_man 1800 right
# face: old_man left
Under a tree, an old man sits alone. He looks very thin and very sad. ｜ 一棵大树下，坐着一位孤零零的老爷爷，他又瘦又难过。
@old_man Oh… I am so hungry. I have not eaten all day. ｜ 唉……我好饿，一整天都没吃东西了。
Jack has only one piece of bread. It is his lunch. ｜ 杰克只有一小块面包，那是他的午饭。
# place: hero 1380 right
# place: jack 1520 right
# place: cow 1640 right
# place: old_man 1800 left
# emote: jack ?
@jack What should I do? ｜ 我该怎么办？
* [Give the bread to the old man. ｜ 把面包分给老爷爷。]
  ~ kind = kind + 1
  @hero Jack, let's give him your bread. ｜ 杰克，我们把你的面包给他吧。
  # prop: bread 🍞 1440
  # drag: bread old_man Give the bread to the old man. ｜ 把面包递给老爷爷。
  @jack OK. Here you are, sir. Please eat. ｜ 好。老爷爷，给您，请吃吧。
  # unprop: bread
  # emote: old_man ♥
  @old_man Thank you, kind boy. Nobody was kind to me today. ｜ 谢谢你，好心的孩子。今天没人对我这么好。
* [Keep the bread. We are hungry, too. ｜ 把面包留着，我们也饿。]
  ~ bread = false
  @hero Sorry, sir. We are hungry, too. ｜ 对不起，老爷爷，我们也饿。
  @old_man I see… Never mind. ｜ 我明白了……没关系。
- @old_man Young man, I have something special for you. ｜ 小伙子，我有样特别的东西要给你。
# prop: beans 🫘 1740
# emote: jack !
He opens his hand. There are five small beans in it. ｜ 他张开手，手心里有五颗小小的豆子。
@old_man These are magic beans. They grow very, very tall! ｜ 这是魔豆，会长得很、很高！
@old_man Give me your cow, and they are yours. ｜ 把你的奶牛给我，豆子就是你的了。
{ bread:
  @old_man I will take good care of her. She will eat the greenest grass. ｜ 我会好好照顾她，她会吃到最绿的青草。
- else:
  @old_man I promise she will not be sad. ｜ 我保证，她不会难过的。
}
@jack Beans? But Mom wants money… ｜ 豆子？可是妈妈要的是钱……
@jack But they are magic! What if they are real? ｜ 可是它们是魔豆！万一是真的呢？
* [Say yes. Trade Milky for the beans. ｜ 答应：用小白换魔豆。]
  @hero It is a magic trade. Say yes, Jack! ｜ 这是一场魔法交易。答应吧，杰克！
  @jack OK! It is a trade. ｜ 好！成交。
  # unprop: beans
  # exit: cow right
  # emote: cow ♥
  Milky walks away with the old man. She looks back and says: Moo! ｜ 小白跟着老爷爷走了，她回过头，哞地叫了一声。
* [Say no. Go home with the cow. ｜ 拒绝：牵着奶牛回家。]
  -> go_home
- # exit: old_man right
  The old man smiles and disappears behind the tree. ｜ 老爷爷笑了笑，转身消失在大树后面。
@jack Where did he go? And… oh no. Now what do I tell Mom? ｜ 他去哪儿了？还有……糟了，我怎么跟妈妈说？
# enter: road_goat 1800 right
# run: road_goat 1600
# emote: jack !
On the road home, a goat jumps out! ｜ 回家的路上，一只山羊突然跳了出来！
# timing: dodge road_goat hero Jump! ｜ 跳开！
@jack It wants my beans! ｜ 它想要我的豆子！
# battle: j_b2 # explore: village_market
-> DONE

= too_cheap
@hero Yes, three coins. Thank you! ｜ 好的，三个金币，谢谢！
@lady Here you are. What a good price for me! ｜ 给你。对我来说真是个好价钱！
@jack Oh no… Mom said ten. I have only three. ｜ 糟了……妈妈说要十个，我只拿到三个。
# fail: 妈妈说过要卖十个金币，三个太少了。做交易的时候，要记住答应过的话！
-> DONE

= go_home
@hero No. Let's take the cow home. ｜ 不行，我们把奶牛带回家。
@jack But we have no food. Mom said: sell her. ｜ 可是我们没有吃的。妈妈说过：要把她卖掉。
Jack and Milky walk home with nothing. The pot at home is still empty. ｜ 杰克牵着小白什么也没带回家，家里的锅还是空的。
# fail: 妈妈让杰克去卖牛换吃的。空手回家，大家还是饿肚子。再想一想，怎样才能帮到杰克和他的妈妈？
-> DONE

=== j3 ===
# stage: beanstalk_yard
# place: jack_mom 420 right
# enter: jack 760
# enter: hero 900
@jack Mom, I am home! ｜ 妈妈，我回来了！
@jack_mom Jack! Where is Milky? Where is the money? ｜ 杰克！小白呢？钱呢？
# prop: beans 🫘 680
@jack I have… five magic beans. ｜ 我有……五颗魔豆。
# emote: jack_mom 💢
# jump: jack_mom
@jack_mom Beans?! You sold our cow for beans?! ｜ 豆子？！你用我们的奶牛换了豆子？！
# unprop: beans
# prop: beans 🫘 860
Mom is so angry that she throws the beans out of the window. ｜ 妈妈气坏了，把豆子从窗户扔了出去。
@jack_mom Go to bed! No dinner for you tonight! ｜ 去睡觉！今晚没有晚饭！
# emote: jack 💧
Jack lies in bed. His tummy is empty, and his heart is heavy. ｜ 杰克躺在床上，肚子空空的，心里沉沉的。
# checkpoint
# place: jack_mom 420 right
# place: jack 760 left
# place: hero 900 left
# emote: jack ?
@jack Mom is so sad. What do I say? ｜ 妈妈好难过，我该说什么？
* [I am sorry, Mom. ｜ 对不起，妈妈。]
  ~ kind = kind + 1
  @jack I am sorry, Mom. I wanted to help. ｜ 对不起，妈妈。我只是想帮忙。
  # emote: jack_mom ♥
  @jack_mom I know, Jack. I am sorry, too. I was too angry. ｜ 我知道，杰克。我也对不起，我刚才太生气了。
* [It is not my fault! ｜ 这不是我的错！]
  @jack It is not my fault! The beans are magic! ｜ 这不是我的错！那些豆子是魔法的！
  @jack_mom Go to sleep, Jack. ｜ 睡觉吧，杰克。
- # wait: 0.5
  Night comes. The moon is big and white. ｜ 夜晚来了，月亮又大又白。
# shake
# shake
# unprop: beans
Creak… creak… creeeak! Something is growing outside! ｜ 嘎吱……嘎吱……嘎吱——！外面有什么东西在长高！
In the morning, a huge green plant stands in the yard. ｜ 早上，院子里立着一棵巨大的绿色植物。
# walk: jack 1000
# face: jack left
# emote: jack !
It is a beanstalk! It goes up and up, through the clouds. ｜ 是一株豆藤！它一直往上长，穿过了云层。
@jack The beans are magic! They are really magic! ｜ 魔豆是真的！它们真的是魔法豆！
# jump: jack
@jack I want to climb it! ｜ 我想爬上去！
@hero Wait. Remember Mom? ｜ 等等，还记得妈妈吗？
# checkpoint
# place: jack_mom 420 right
# place: jack 1000 left
# place: hero 900 right
# emote: jack ?
@jack What should I do first? ｜ 我该先做什么？
* [Climb now. Mom is sleeping. ｜ 现在就爬。妈妈还在睡觉。]
  -> sneak_off
* [Tell Mom first. ｜ 先告诉妈妈。]
  @hero Tell Mom first. ｜ 先告诉妈妈。
  # tap: jack_mom Wake Mom up! ｜ 叫醒妈妈！
  @jack You are right. Mom! Mom! Come and see! ｜ 你说得对。妈妈！妈妈！快来看！
  # walk: jack_mom 640
  # emote: jack_mom !
  @jack_mom Oh my! A beanstalk! Jack, be careful! ｜ 天哪！一棵豆藤！杰克，一定要小心！
  @jack_mom Take {hero} with you. And come home before dinner! ｜ 带上 {hero} 一起去，晚饭前要回家！
- # enter: bean_sprout 1300 right # jump: bean_sprout
  At the bottom of the beanstalk, green vines wake up and wiggle. ｜ 豆藤脚下，绿色的藤蔓醒了，扭来扭去。
@jack Little bean sprouts! They do not want us to climb. ｜ 是小豆苗！它们不想让我们往上爬。
# battle: j_b3
-> DONE

= sneak_off
@hero Climb now! Mom is sleeping. ｜ 现在就爬！妈妈还在睡觉。
Jack climbs and climbs. At home, Mom wakes up. The bed is empty. ｜ 杰克爬呀爬。家里，妈妈醒了，床上空空的。
@jack_mom Jack? Jack! Where are you? ｜ 杰克？杰克！你在哪儿？
# fail: 出门之前一定要告诉家里的大人，不然他们会担心死的！回去，先告诉妈妈吧。
-> DONE

=== j4 ===
# stage: beanstalk_climb
# place: jack 860 right
# place: hero 700 right
The beanstalk is wide and strong. It has big leaves like green stairs. ｜ 豆藤又粗又结实，大叶子像绿色的台阶。
# timing: flap jack Climb up! ｜ 往上爬！
@jack Hold on tight, {hero}! Let's go up. ｜ 抓紧了，{hero}！我们往上爬。
You climb and climb. The farm gets small. The houses look like toys. ｜ 你们爬呀爬，农场越来越小，房子看起来像玩具。
# emote: jack !
@jack Look at the birds! They are flying under our feet! ｜ 看那些鸟！它们在我们脚下飞！
Your hands are tired. A small leaf makes a soft seat. You sit down to rest. ｜ 你的手有点累了，一片小叶子正好是个软软的座位，你们坐下来歇一歇。
# checkpoint
# place: jack 860 right
# place: hero 700 right
# emote: jack 💧
@jack Hmm… it is very, very high. ｜ 嗯……这里好高、好高。
@jack Should I look down? ｜ 我要不要往下看？
* [Look down. ｜ 往下看。]
  -> look_down
* [Don't look down. Look up! ｜ 不往下看，抬头往上看！]
  @hero Don't look down. Look up! ｜ 不往下看，抬头往上看！ # speak
  @jack Good idea! I can see the white clouds. They are close. ｜ 好主意！我看到白云了，它们好近。
- # prop: leaf 🍃 1100
  @jack Let's count the leaves. One, two, three… ｜ 我们来数叶子吧。一、二、三……
@jack Seven, eight, nine… what comes next? ｜ 七、八、九……接下来是几？
* [Eleven ｜ 十一]
  -> wrong_number
* [Ten ｜ 十]
  # tap: leaf Tap the tenth leaf! ｜ 点一点第十片叶子！
  @hero Ten! ｜ 十！
  @jack Yes! Ten leaves, and ten more. Let's go! ｜ 对！十片叶子，还有十片。我们走！
* [Eight ｜ 八]
  -> wrong_number
- # unprop: leaf # shake # emote: jack !
  Whoosh! A long, green vine wraps around Jack's leg. ｜ 嗖！一条长长的绿藤缠住了杰克的腿。
@jack Help! It will not let go! ｜ 救命！它不放开我！
# enter: vine_snake 1400 right
# run: vine_snake 1200
A vine snake is hiding in the leaves. ｜ 一条缠藤蛇藏在叶子里。
# battle: j_b4 # explore: beanstalk_foot
-> DONE

= look_down
@hero Let's look down. ｜ 我们往下看看。
The ground is so far away. Everything turns round and round. ｜ 地面离得太远了，一切都在转圈圈。
@jack Oh… I am dizzy. My hands… ｜ 哎呀……我头晕，我的手……
# fail: 爬得很高的时候往下看会头晕、手会松。要抬头看上面，抓紧了再爬！
-> DONE

= wrong_number
@hero Is it that number? ｜ 是这个数吗？
@jack Hmm… no. Seven, eight, nine… I lost count. ｜ 嗯……不对。七、八、九……我数乱了。
You slip on the wet leaves. Jack catches you just in time. ｜ 你在湿叶子上滑了一下，杰克赶紧拉住了你。
# fail: 九后面是十（ten）。数错了就会爬错地方，再数一遍吧！
-> DONE

=== j5 ===
# stage: cloud_road
# place: jack 420 right
# place: hero 300 right
# jump: jack
@jack We are in the clouds! ｜ 我们在云上了！
The clouds are like cotton. Under them, the sun shines gold. ｜ 云像棉花一样，云层上面，阳光金灿灿的。
# cam: 1600
# wait: 0.6
# cam: 420
@jack Look! There is a big castle on a hill. ｜ 看！山坡上有一座大城堡。
@jack It is very, very big. It looks like a house for a giant. ｜ 它好大好大，像是巨人住的房子。
# enter: cloud_lamb 900 right
# emote: cloud_lamb 💧
Baa… baa… A small, white lamb is walking in circles. ｜ 咩……咩……一只白白的小羊在原地转圈圈。
# place: jack 420 right
# place: hero 300 right
# place: cloud_lamb 900 left
# emote: jack ?
@jack A lamb! Is it lost? ｜ 一只小羊！它迷路了吗？
@hero Maybe it is looking for its mom. ｜ 也许它在找妈妈。
* [Help the lamb. ｜ 帮小羊找妈妈。]
  ~ kind = kind + 1
  # tap: cloud_lamb Pat the lamb! ｜ 摸摸小羊！
  @hero Don't cry, little lamb. We will help you. ｜ 别哭，小羊。我们来帮你。
  Soon, you find the lamb's mother behind a big, soft cloud. ｜ 没多久，你们在一朵软软的大云后面找到了小羊的妈妈。
  # jump: cloud_lamb
  # emote: cloud_lamb ♥
  @jack Look! They are happy. The little lamb is smiling. ｜ 看！它们好开心，小羊在笑呢。
* [Walk on. The castle is more important. ｜ 继续走，去城堡更重要。]
  @hero Let's walk on. The castle is more important. ｜ 我们继续走吧，去城堡更重要。
  Baa… baa… The little lamb follows you for a while, then it stops. ｜ 咩……咩……小羊跟了你们一会儿，就停下来了。
- # exit: cloud_lamb left # walk: hero 1100 # walk: jack 1240
  You walk up the cloud road. The wind is cool. ｜ 你们沿着云路往上走，风凉凉的。
# shake
Suddenly, the sky turns grey. Boom! Boom! ｜ 突然，天空变灰了。轰隆！轰隆！
# enter: storm_cloud 1700 right
# emote: storm_cloud 💢
A little storm cloud comes down. It is very angry! ｜ 一朵小雷云飘了下来，它气呼呼的！
# timing: dodge storm_cloud hero Jump! ｜ 跳开！
@jack It does not like visitors. Get ready! ｜ 它不喜欢客人。准备好！
# battle: j_b5 # explore: cloud_road
-> DONE

=== j6 ===
# stage: giant_kitchen
# place: wife 1000 left
# place: jack 640 right
# place: hero 500 right
# emote: wife !
@wife Oh my! Little children! What are you doing here? ｜ 天哪！小朋友！你们来这里做什么？
@wife It is not safe. My husband is a giant. He is grumpy, and he likes to shout. ｜ 这里不安全。我丈夫是个巨人，他脾气不好，还爱大喊大叫。
# checkpoint
# place: wife 1000 left
# place: jack 640 right
# place: hero 500 right
# emote: jack ?
@jack Please let us in. What do I say? ｜ 请让我们进去。我该怎么说？
* [Open the door now! ｜ 马上开门！]
  -> be_rude
* [Please, may I come in? I am very hungry. ｜ 请问我可以进来吗？我很饿。]
  @jack Please, may I come in? I am very hungry. ｜ 请问我可以进来吗？我很饿。
  # emote: wife ♥
  @wife Oh, you are so polite. Come in, come in! ｜ 哦，你们真有礼貌。快进来，快进来！
- The kitchen is huge. The table is as big as a field. ｜ 厨房大得不得了，桌子像田野那么大。
# prop: soup 🍲 820
# tap: soup Have some soup! ｜ 喝口热汤吧！
@wife Here is some hot soup and a big piece of bread. ｜ 这是热汤和一大块面包。
{ bread:
  @jack I shared my lunch with a hungry old man. And now you share with me. ｜ 我把午饭分给了一位饿肚子的老爷爷，现在您又分给我们吃的。
  @wife Kindness comes back to you, little one. ｜ 善意总会回到你身边的，孩子。
- else:
  @jack Thank you! It is the best soup I have ever had. ｜ 谢谢您！这是我喝过的最好喝的汤。
}
# unprop: soup
# shake
# shake
Boom! Boom! Boom! The floor shakes. ｜ 咚！咚！咚！地板在震动。
@wife Quick! My husband is home. Hide! ｜ 快！我丈夫回来了，藏起来！
# checkpoint
# place: wife 1000 left
# place: jack 640 right
# place: hero 500 right
# emote: jack !
@jack Where can we hide? ｜ 我们藏哪儿？
* [In the hot oven. ｜ 藏进热烘烘的烤箱里。]
  -> hide_oven
* [In the big, empty cupboard. ｜ 藏进又大又空的橱柜里。]
  # walk: jack 200
  # walk: hero 120
  @hero In the big, empty cupboard. ｜ 藏进又大又空的橱柜里。 # speak
  @wife Yes, that is a good place. Be quiet! ｜ 对，那是个好地方。别出声！
* [Under the table, in front of everybody. ｜ 就藏在桌子底下，大家一眼就能看见的地方。]
  -> hide_table
- # enter: giant 1350 right # shake
  Through a little hole in the cupboard door, you can see the giant. He is as tall as a tree! ｜ 透过橱柜门上的小洞，你们看到了巨人，他像大树一样高！
# emote: giant 💢
# jump: giant
@giant Fee-fi-fo-fum! I smell a boy in my house! ｜ 咿——呼——嗨——哼！我闻到我的房子里有个男孩的味道！
@wife No, dear. It is only the soup. ｜ 没有的事，亲爱的。那是汤的味道。
@giant Hmm… Soup. Maybe. ｜ 嗯……汤。也许吧。
# prop: coins 💰 1200
He sits down and eats a huge dinner. Then he takes out a big bag of gold coins and counts them. ｜ 他坐下来吃了一顿大得吓人的晚饭，然后掏出一大袋金币数了起来。
@giant One, two, three, four, five… ｜ 一、二、三、四、五……
Soon, the giant yawns. He is sleepy. ｜ 没过多久，巨人打了个哈欠，他困了。
# emote: giant 💤
@giant Zzz… Zzz… Zzz… ｜ 呼……呼……呼……
@jack He is sleeping. Now is the time. ｜ 他睡着了，就是现在。
@jack But I will take only one little bag. It is ours. ｜ 可是我只拿一小袋。这本来就是我们家的东西。
@wife Quietly, quietly, dear child. ｜ 轻一点，轻一点，好孩子。
# walk: jack 1120
# unprop: coins
# walk: jack 420
Jack takes a small bag of coins and tiptoes out of the cupboard. ｜ 杰克拿了一小袋金币，踮着脚走出了橱柜。
# enter: soup_pot 1600 right
# shake
# emote: jack !
Clank! Something moves on the stove. The big soup pot jumps down. It is alive! ｜ 哐当！炉子上有东西动了，大汤锅跳了下来，它活了！
# timing: dodge soup_pot hero Jump! ｜ 跳开！
@jack Run! The giant's pot is chasing us! ｜ 快跑！巨人的汤锅在追我们！
# battle: j_b6 # explore: castle_gate
-> DONE

= be_rude
@jack Open the door now! ｜ 马上开门！
@wife How rude! I will not open the door. ｜ 多没礼貌！我不开门。
The small door closes. Bang! ｜ 小门砰地关上了。
# fail: 想让别人帮忙，要说「Please」，还要客气地问。大声命令只会让门关得更紧！
-> DONE

= hide_oven
@hero In the hot oven! ｜ 藏进热烘烘的烤箱里！
Jack opens the oven door. Whoosh! A hot wind comes out. ｜ 杰克打开烤箱门，呼！一股热风冲了出来。
@jack Hot! Hot! Hot! ｜ 烫！烫！烫！
# fail: 烤箱里是滚烫的，会烫伤人。要躲到又安全又不会被发现的地方！
-> DONE

= hide_table
@hero Under the table. ｜ 躲到桌子底下。
The giant sits down. His big boot is right next to you. ｜ 巨人坐了下来，他的大靴子就在你们旁边。
@giant What is that? A little foot? ｜ 那是什么？一只小脚丫？
# fail: 桌子底下谁都能看见，巨人一低头就会发现你们。要找一个看不见的地方藏起来！
-> DONE

=== j7 ===
# stage: beanstalk_yard
# place: jack_mom 420 right
# enter: jack 1000 left
# enter: hero 1140 left
# walk: jack 640
# walk: hero 780
@jack_mom Jack! You are home! Are you OK? ｜ 杰克！你回来了！你没事吧？
# prop: coins 💰 700
# drag: coins jack_mom Give the gold to Mom. ｜ 把金币交给妈妈。
@jack Mom, look! Gold coins! ｜ 妈妈，你看！金币！
# jump: jack_mom
# emote: jack_mom ♥
@jack_mom Gold! Oh, Jack… I am so happy. And I was so angry yesterday. I am sorry. ｜ 金币！哦，杰克……我太高兴了。昨天我真不该那么生气。对不起。
@jack Don't be sorry, Mom. The old man was right. ｜ 别说对不起，妈妈。老爷爷说得对。
For many days, Jack and his mom buy bread and milk. The house is full of food. ｜ 好多天里，杰克和妈妈买了面包和牛奶，家里堆满了吃的。
# unprop: coins
# emote: jack_mom 💧
But money goes fast. One morning, the bag is empty again. ｜ 可是钱花得很快。一天早晨，口袋又空了。
@jack Mom, I want to go up again. ｜ 妈妈，我还想再上去一次。
@jack The wife said something to me. She said: "The giant took many things from your family a long time ago." ｜ 巨人太太对我说过一句话：「很久以前，巨人从你们家拿走了很多东西。」
@jack_mom Our family's things? Maybe your dad's golden hen… ｜ 我们家的东西？也许是你爸爸的那只金母鸡……
@jack_mom Oh, Jack. Please be careful. And take {hero} with you! ｜ 哦，杰克，一定要小心。还要带上 {hero} 一起去！
# stage: beanstalk_climb
# place: jack 860 right
# place: hero 700 right
# timing: flap hero Climb up! ｜ 往上爬！
You climb the beanstalk again. This time, you climb faster. You know the way. ｜ 你们又一次爬上了豆藤，这一次爬得更快，因为已经认得路了。
On the way, the vines wave at you. They remember you, too. ｜ 路上，藤蔓向你们挥动，它们也认得你们了。
# stage: cloud_road
# place: jack 1240 right
# place: hero 1100 right
# cam: 1500
You walk along the cloud road to the castle. The gate is open a little. ｜ 你们沿着云路走向城堡，大门开着一条缝。
# checkpoint
# place: jack 1240 right
# place: hero 1100 right
# emote: jack ?
@jack I want to go in quietly. Which way is best? ｜ 我想悄悄进去，走哪条路最好？
* [Through the big front gate. ｜ 从正中间的大门进去。]
  -> front_gate
* [Through the small door beside the gate. ｜ 从大门旁边的小门进去。]
  @hero Through the small door. The wife knows us. ｜ 从小门进去，巨人太太认识我们。 # speak
  @jack Good idea! It is small and quiet. ｜ 好主意！那里又小又安静。
- # enter: giant_hound 1750 right # run: giant_hound 1500 # shake # emote: jack !
  Suddenly, two big dogs jump out from behind the gate. Woof! Woof! ｜ 突然，两条大狗从门后面跳了出来，汪！汪！
@jack The giant's hounds! They can smell strangers! ｜ 巨人的猎狗！它们能闻出陌生人！
# battle: j_b7 # explore: jack_yard
-> DONE

= front_gate
@hero Through the big front gate! ｜ 从正中间的大门进去！
The big gate is open, but the giant's hounds sleep right behind it. Woof! ｜ 大门是开着的，可是巨人的猎狗就睡在门后面，汪！
@jack Oh no! They are looking at us. ｜ 糟了！它们在看着我们。
# fail: 正中间的大门是巨人和猎狗进出的地方，最容易被发现。要走旁边的小门！
-> DONE

=== j8 ===
# stage: giant_hall
# place: wife 1700 left
# place: jack 420 right
# place: hero 280 right
# emote: wife !
@wife Hurry up, children. The giant is coming back! ｜ 快一点，孩子们。巨人要回来了！
# exit: wife right
# enter: giant 1250 right
# place: hen 1050 left
# shake
Boom! Boom! The giant walks into the hall. He has a hen in his hands. ｜ 咚！咚！巨人走进大厅，手里抓着一只母鸡。
@giant Lay! ｜ 下蛋！
# jump: hen
# prop: egg 🥚 960
The hen says cluck, cluck, and lays a golden egg. Plop! ｜ 母鸡咯咯叫了两声，下了一个金蛋，啪嗒！
@giant Ha, ha! Lay another! ｜ 哈哈！再下一个！
@hen Cluck… cluck… ｜ 咯咯……咯咯……
@hen (I am very tired.) ｜ （我好累呀。）
# emote: hen 💧
You can see the hen is sad. ｜ 你们看得出来，母鸡很不开心。
# unprop: egg
# emote: giant 💤
After a while, the giant falls asleep with his head on the table. ｜ 过了一会儿，巨人趴在桌子上睡着了。
# checkpoint
# place: jack 420 right
# place: hero 280 right
# place: giant 1250 left
# place: hen 1050 left
# emote: jack ?
@jack Now we can take the hen. How do we walk? ｜ 现在我们可以带走母鸡了。要怎么走过去？
* [Run fast! ｜ 快跑过去！]
  -> run_noisy
* [Tiptoe quietly. ｜ 踮着脚，轻轻地走。]
  # walk: jack 880
  # walk: hero 760
  @hero Tiptoe quietly. ｜ 踮着脚，轻轻地走。
  @jack Shh… step, step, step. ｜ 嘘……一步、一步、一步。
- The hen looks at you. You put a finger on your lips. ｜ 母鸡看着你们，你把手指放在嘴唇上。
@hen Cluck. ｜ 咯。
# tap: hen Pick up the hen gently. ｜ 轻轻抱起母鸡。
Jack picks her up gently. She is warm and soft. ｜ 杰克轻轻地把她抱了起来，她又暖又软。
@jack Come with us. You can be free now. ｜ 跟我们走吧，你现在自由了。
{ kind >= 2:
  # emote: hen ♥
  @hen Cluck, cluck! (Thank you, kind children!) ｜ 咯咯！（谢谢你们，好心的孩子！）
  The hen lays a little golden egg in your hand. It is warm. ｜ 母鸡在你手心里下了一枚小小的金蛋，暖暖的。
- else:
  @hen Cluck, cluck. (Thank you.) ｜ 咯咯。（谢谢。）
}
# enter: guard_goose 1800 right
# emote: guard_goose 💢
Honk! Honk! Honk! At the gate, a big white goose spreads its wings. ｜ 嘎！嘎！嘎！大门口，一只白色的大鹅张开了翅膀。
@jack It is the giant's goose! It is guarding the gate. ｜ 是巨人的大鹅！它在看门。
# timing: dodge guard_goose hero Jump! ｜ 跳开！
@jack Its voice is so loud. The giant will wake up! ｜ 它的声音太大了，巨人会被吵醒的！
# battle: j_b8 # explore: giant_hall
-> DONE

= run_noisy
@hero Run fast! ｜ 快跑过去！
Bang! Jack's boot hits a big spoon. The spoon falls on the floor. ｜ 砰！杰克的靴子踢到一把大勺子，勺子掉在地上。
@giant Who is there?! ｜ 谁在那儿？！
# fail: 巨人睡着了，跑起来会弄出声音把他吵醒。要踮起脚，轻轻地走！
-> DONE

=== j9 ===
# stage: harp_room
# place: wife 560 right
# place: jack 760 right
# place: hero 400 right
# place: harp 960 left
@wife Take it, please. It is not mine. It is not his. It belongs to Jack's family. ｜ 请把它带走吧。它不是我的，也不是他的，它属于杰克的家。
@wife I could not say it for many years, because I was afraid. ｜ 好多年了我都不敢说，因为我害怕。
@jack Thank you. We will bring it home. ｜ 谢谢您，我们会把它带回家。
The little room is quiet. A small golden harp sits on a table. ｜ 小房间里静悄悄的，一把小小的金竖琴放在桌子上。
# emote: harp 💧
@harp (A very small, sad song.) ｜ （一首很小声、很难过的歌。）
@harp La… la… la… ｜ 啦……啦……啦……
# checkpoint
# place: wife 560 right
# place: jack 760 right
# place: hero 400 right
# place: harp 960 left
# emote: jack ?
@jack It is so beautiful. How do we take it? ｜ 它真好听。我们怎么带走它？
* [Grab the harp and run! ｜ 抓起竖琴就跑！]
  -> grab_harp
* [Ask the harp: "Do you want to come with us?" ｜ 先问问竖琴：「你愿意跟我们走吗？」]
  ~ kind = kind + 1
  # walk: hero 860
  # tap: harp Ask the harp gently. ｜ 轻轻问问竖琴。
  @hero Little harp, do you want to come with us? ｜ 小竖琴，你愿意跟我们走吗？
  # jump: harp
  # emote: harp ♥
  @harp Oh! Nobody ever asked me before! Yes, yes, please! ｜ 哦！从来没有人问过我！愿意，愿意，求你们了！
- @harp I know the way down. Please, be quiet, and I will sing a sleeping song for the giant. ｜ 我知道下去的路。请小声一点，我来给巨人唱一首催眠曲。
# emote: harp ♪
The harp sings a soft, slow song. Upstairs, the giant sleeps even more deeply. ｜ 竖琴唱起轻轻的慢歌，楼上的巨人睡得更沉了。
# exit: wife left
# walk: jack 240
# walk: hero 360
# walk: harp 480
You walk down the stairs, step by step. The castle is quiet. ｜ 你们一级一级走下楼梯，城堡里静悄悄的。
Near the gate, the hen lets out a little cluck. ｜ 快到门口时，母鸡轻轻咯了一声。
# cam: 1600
# shake
# cam: 300
Just then, a bell rings. Ding-dong! Ding-dong! ｜ 就在这时，铃声响了，叮咚！叮咚！
@harp Oh no! The giant's alarm bell! He knows we are here! ｜ 哎呀！巨人的警报铃！他知道我们在这里了！
# enter: giant 1600 right
# emote: giant 💢
@giant Fee-fi-fo-fum! Where are my hen and my harp?! ｜ 咿——呼——嗨——哼！我的母鸡和竖琴在哪儿？！
@jack Run! Back to the beanstalk! ｜ 快跑！回豆藤那里去！
You run out of the gate. The giant is running behind you. Boom! Boom! Boom! ｜ 你们冲出大门，巨人在后面追，咚！咚！咚！
# stage: beanstalk_climb
# place: jack 860 right
# place: hero 700 right
# place: harp 560 right
# enter: giant 1500 right
# timing: dodge giant hero Jump! ｜ 跳开！
You jump onto the beanstalk and slide down fast. But the giant jumps on, too! ｜ 你们跳上豆藤飞快地往下滑，可是巨人也跳了上来！
# shake
# shake
The beanstalk shakes like a rope in the wind. ｜ 豆藤像风里的绳子一样摇晃起来。
@jack_mom Jack! What is happening?! ｜ 杰克！出什么事了？！
# checkpoint
# stage: beanstalk_yard
# place: jack_mom 420 right
# place: jack 640 right
# place: hero 780 right
# place: harp 520 right
@jack Mom! Bring me the axe! Quick! ｜ 妈妈！快把斧头拿来！
@hero Wait, Jack. Don't hurt him. We must stop him, but we can do it safely. ｜ 等一等，杰克。别伤害他。我们要拦住他，但要用安全的办法。
@jack You are right. We only want our things back. ｜ 你说得对。我们只想拿回属于我们的东西。
# enter: giant 1100 right
# shake
# emote: giant 💢
Down in the yard, the giant steps off the beanstalk. He is red in the face. ｜ 院子里，巨人从豆藤上走了下来，气得满脸通红。
@giant You little thieves! Give me back my hen and my harp! ｜ 你们这些小偷！把我的母鸡和竖琴还给我！
@jack They are not yours! They are my family's! ｜ 它们不是你的！它们是我家的！
@giant I do not care! I will smash this house! ｜ 我才不管！我要把这座房子砸扁！
# emote: harp ♪
@harp Be brave, {hero}! I will sing for you! ｜ 勇敢一点，{hero}！我来为你唱歌！
# battle: j_boss # explore: harp_room
-> DONE

= grab_harp
@hero Grab the harp and run! ｜ 抓起竖琴就跑！
Jack takes the harp quickly. The harp is so surprised. ｜ 杰克一把抓起竖琴，竖琴吓了一大跳。
@harp Master! Master! Help! ｜ 主人！主人！救命！
Upstairs, the giant opens his eyes. ｜ 楼上，巨人睁开了眼睛。
# fail: 不问一声就抓走，竖琴会吓得大叫。先轻轻地问一问它愿不愿意！
-> DONE

=== j10 ===
# stage: happy_farm
# place: giant 1150 left
# place: wife 1320 left
# place: harp 960 left
# place: hen 820 right
# place: jack 680 right
# place: jack_mom 540 right
# place: hero 400 right
The giant stands in the yard. He is wet from the rain, and his clothes are torn. ｜ 巨人站在院子里，被雨淋湿了，衣服也破了。
# emote: giant 💧
He sits down on the ground. He is tired and sad, and he is no longer angry. ｜ 他一屁股坐在地上，又累又伤心，不再生气了。
@giant I… I am sorry. ｜ 我……我很抱歉。
@giant I had no friends in the sky. ｜ 我在天上一个朋友也没有。
@giant The hen and the harp made me feel not so alone. But I took them, and that was wrong. ｜ 母鸡和竖琴让我觉得没那么孤单。可是我把它们拿走了，这是不对的。
@wife My dear, you were very, very wrong. But you can say sorry now. ｜ 亲爱的，你错得很厉害。不过你现在可以说对不起了。
@giant Sorry, Jack. Sorry, little hen. Sorry, harp. ｜ 对不起，杰克。对不起，小母鸡。对不起，竖琴。
# emote: harp ?
@harp Hmm… I will think about it. But a sorry is a good start. ｜ 嗯……我要想一想。不过，道歉是个好的开始。
# checkpoint
# place: giant 1150 left
# place: wife 1320 left
# place: harp 960 left
# place: hen 820 right
# place: jack 680 right
# place: jack_mom 540 right
# place: hero 400 right
# emote: jack ?
@jack What do we do with the beanstalk? ｜ 我们该拿大豆藤怎么办？
* [Cut it down. Then the giant can't come back. ｜ 砍倒它，这样巨人就不能再下来了。]
  @hero Cut it down. Then no one can come back and take things. ｜ 砍倒它，这样就没有人能再下来拿东西了。
  @jack OK. Mom, the axe! ｜ 好。妈妈，拿斧头！
  # exit: giant right
  # exit: wife right
  The giant goes back up before the beanstalk falls. The wife waves from the clouds. ｜ 豆藤倒下之前，巨人爬回了天上，太太在云上向你们挥手。
* [Leave it. The giant can visit as a friend. ｜ 留着它。巨人可以做客人来看我们。]
  ~ kind = kind + 1
  @hero Leave it. Maybe the giant can visit us as a friend one day. ｜ 留着它吧。也许哪天，巨人可以作为朋友来看我们。
  @giant Really? Do you mean it? ｜ 真的吗？你是认真的？
  @jack If you say sorry every day, and you never take anything again. ｜ 只要你每天都说对不起，再也不拿别人的东西。
  # tap: giant Shake hands with the giant! ｜ 和巨人握握手！
  # emote: giant ♥
  @giant I promise. I will plant a garden in the sky. ｜ 我保证。我要在天上种一座花园。
- # jump: jack # jump: hen # emote: harp ♪
  The colors come back to the story. The sky is blue, the leaves are green, and the gold shines again. ｜ 故事的颜色回来了：天空变蓝了，叶子变绿了，金子又闪闪发亮。
@jack_mom Jack, you are so brave. And so kind. ｜ 杰克，你好勇敢，也好善良。
@jack Mom, {hero} helped me every day. ｜ 妈妈，是 {hero} 每天都在帮我。
{ kind >= 4:
  @harp {hero}, you were kind to everyone: a cow, a man, a lamb, a harp, even a giant. ｜ {hero}，你对每个人都那么好：奶牛、老爷爷、小羊、竖琴，连巨人都是。
- else:
  @harp {hero}, you were brave and smart. Thank you! ｜ {hero}，你又勇敢又聪明，谢谢你！
}
{ bread:
  # enter: old_man 200
  # emote: old_man ♥
  @old_man Hee, hee. I knew Jack was a kind boy. ｜ 嘿嘿，我就知道杰克是个好孩子。
  # enter: cow 1700 right
  # emote: cow ♥
  Far away, you hear a soft sound. Moo! It is Milky, happy in a green meadow. ｜ 远处传来一声轻轻的哞！是小白，它正在绿油油的草地上，开心极了。
- else:
  # enter: cow 1700 right
  # emote: cow ♥
  Far away, you hear a soft sound. Moo! It is Milky. She is OK, and she is eating green grass. ｜ 远处传来一声轻轻的哞！是小白，她很好，正在吃青草。
}
# walk: hen 520
# jump: hen
@hen Cluck, cluck! (Can I come with you, {hero}? I like adventures!) ｜ 咯咯！（{hero}，我可以跟你去冒险吗？我喜欢冒险！）
@jack Take her with you. She is a good friend. ｜ 带上她吧，她是个好朋友。
The story is finished. ｜ 故事讲完了。
# clear
-> DONE

=== npc_jack ===
{ kind >= 3:
  @jack You are so kind, {hero}. I want to be like you. ｜ {hero}，你真善良，我想成为像你一样的人。
- else:
  @jack Climbing is easy when a friend is with you. ｜ 有朋友在身边，爬起来就容易多了。
}
-> DONE

=== npc_harp ===
@harp La, la, la… Do you like my song? ｜ 啦，啦，啦……你喜欢我的歌吗？
-> DONE

=== npc_baker ===
{ bread:
  @baker Fresh bread! Share it with a friend. It tastes better! ｜ 新鲜的面包！和朋友分着吃，更好吃！
- else:
  @baker Bread, soup and potions. I have everything you need. ｜ 面包、汤和药水，你要的我这儿都有。
}
-> DONE

=== npc_peddler ===
@peddler Axes, bows and boots! Strong things for strong children. ｜ 斧头、弓和靴子！给强壮的孩子准备的结实东西。
-> DONE
