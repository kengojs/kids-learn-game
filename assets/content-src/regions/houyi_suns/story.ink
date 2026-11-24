// 后羿射日 · 主线与闲聊（蓝本：中国古代神话，公有领域；文字为本项目自己改写。情节改温和：被射中的太阳不会死，
// 而是变成天上的星星；最后一个太阳大哥被说服，每天早上升起、晚上落下，夜里把天空让给月亮）
// 写法同前几本：@角色id 开头表示谁在说话；「English ｜ 中文」双语；{hero} = 孩子起的名字。
// 分支剧情（GDD §10.5）：# checkpoint / # fail: 原因 / VAR 变量。过场（GDD §10.8）：每章 # stage 开场，至少一处动手或跟读。
// 主题词：ten … one 倒着数、sun / moon / star / sky、hot / cold、day / night、bow / arrow、water / river / rain、strong / brave。
VAR hero = "勇者"
VAR kind = 0
VAR stars = false

=== h1 ===
# stage: dry_village
# place: herb_auntie 1100 left
# enter: hero 420
Long, long ago, one morning, ten suns come up in the sky at the same time! ｜ 很久很久以前的一个早上，天上一下子出来了十个太阳！
# shake
It is so hot. The river is dry, and the ground has big cracks. ｜ 好热好热。河干了，地上裂开了大口子。
@herb_auntie Oh, the heat! My plants are dying. ｜ 哎呀，好热！我的草药都要干死了。
# walk: hero 800
@hero Hello! I am {hero}. I fell into this storybook. ｜ 你好！我是 {hero}，我掉进这本故事书里来了。
@herb_auntie Child, it is too hot for you! There is a little water in the well. ｜ 孩子，太热了！井里还有一点点水。
# prop: bucket 🪣 950
# tap: bucket Pull up the bucket from the well! ｜ 从井里把水桶拉上来！
# unprop: bucket
# checkpoint
# place: herb_auntie 1100 left
# place: hero 800 right
@herb_auntie What do we do on a day like this? ｜ 这样的天，我们该怎么办？
* [Play outside in the sun! ｜ 去太阳底下玩！]
  -> play_sun
* [Stay in the shade and drink water. ｜ 待在阴凉处，多喝水。]
  @hero Stay in the shade and drink water. ｜ 待在阴凉处，多喝水。 # speak
  @herb_auntie Good child. The shade of the big tree is still cool. ｜ 好孩子。大树底下还有点凉快。
- # enter: cinder_sprite 1800 right
  # emote: cinder_sprite !
  Little sparks jump out of the hot ground! ｜ 滚烫的地上蹦出了一颗颗小火星！
@herb_auntie Cinder sprites! They burn the last grass! ｜ 是火星精！它们在烧最后一点草！
# battle: h_b1 # explore: dry_village
-> DONE

= play_sun
@hero Play outside in the sun! ｜ 去太阳底下玩！
Ten suns are too hot. Your head feels dizzy, and your mouth is dry. ｜ 十个太阳太晒了，你的头晕晕的，嘴巴干干的。
# fail: 十个太阳热得不得了，在太阳底下玩会中暑！要待在阴凉处（shade），多喝水。
-> DONE

=== h2 ===
# stage: houyi_home
# place: houyi 1000 left
# place: change_e 1200 left
# enter: hero 480
A tall, strong man stands in front of a little house. He has a big bow. ｜ 一座小房子前站着一个又高又壮的人，他拿着一张大弓。
@houyi I am Houyi. I can shoot an arrow far, far away. ｜ 我是后羿。我的箭能射得好远好远。
@change_e And I am Chang'e. The suns are making everybody sick. ｜ 我是嫦娥。太阳们把大家都晒病了。
@houyi I shot an arrow at the sky. But the suns are too high! ｜ 我朝天上射了一箭，可是太阳太高了！
# checkpoint
# place: houyi 1000 left
# place: change_e 1200 left
# place: hero 480 right
@change_e Far in the west, on Kunlun Mountain, there is a magic red bow. ｜ 在很远的西边，昆仑山上，有一张神奇的红弓。
* [Shoot again and again with this bow! ｜ 用这张弓一直射！]
  -> shoot_again
* [Let's go to Kunlun Mountain and find the magic bow. ｜ 我们去昆仑山找神弓吧。]
  @hero Let's go to Kunlun Mountain and find the magic bow. ｜ 我们去昆仑山找神弓吧。 # speak
  # jump: houyi
  @houyi Yes! Chang'e, look after the village. We will be back! ｜ 好！嫦娥，你照顾好村子，我们很快回来！
- # walk: houyi 1300
  # walk: hero 1150
  The river on the way is dry. Turtles and moles come out of the cracks. ｜ 路上的河也干了，乌龟和鼹鼠从裂缝里钻了出来。
# enter: crack_turtle 1800 right
# battle: h_b2
-> DONE

= shoot_again
@hero Shoot again and again with this bow! ｜ 用这张弓一直射！
@houyi Swish, swish, swish… The arrows fall down. My arms are so tired. ｜ 嗖，嗖，嗖……箭都掉下来了，我的胳膊好累。
# fail: 普通的弓射不到那么高。嫦娥说了，昆仑山上有一张神弓 —— 去找它吧！
-> DONE

=== h3 ===
# stage: kunlun_path
# place: kunlun_tiger 1500 left
# enter: houyi 520
# enter: hero 380
Kunlun Mountain is very, very high. There is snow at the top, and it is cold. ｜ 昆仑山好高好高，山顶上有雪，冷飕飕的。
@houyi Here it is cold, and down there it is hot. What a strange day! ｜ 这上面冷，下面热。真是奇怪的一天！
# prop: bow 🏹 1250
@hero Look! The red bow is on that rock! ｜ 快看！红弓就在那块石头上！
# emote: kunlun_tiger !
# walk: kunlun_tiger 1350
@mountain_sage Who is there? This bow is not for everybody. ｜ 谁在那儿？这张弓可不是谁都能拿的。
# checkpoint
# place: kunlun_tiger 1350 left
# place: houyi 520 right
# place: hero 380 right
* [Take the bow and run! ｜ 拿了弓就跑！]
  -> grab_bow
* [Ask politely: May we use the bow, please? ｜ 有礼貌地问：我们能用一用这张弓吗？]
  @hero May we use the bow, please? Ten suns are burning the land. ｜ 我们能用一用这张弓吗？十个太阳快把大地烤焦了。 # speak
  ~ kind = kind + 1
  @mountain_sage You asked nicely. But first, show me you are brave. ｜ 你问得很有礼貌。不过先让我看看你够不够勇敢。
- # shake
  @mountain_sage White Tiger, test them! ｜ 白虎，考考他们！
# timing: dodge kunlun_tiger hero Jump! ｜ 跳开！
# battle: h_b3 # explore: kunlun_path
-> DONE

= grab_bow
@hero Take the bow and run! ｜ 拿了弓就跑！
# shake
The bow does not move. It is as heavy as the mountain. ｜ 弓一动也不动，像整座山那么重。
# fail: 别人的东西不能抢！神弓只给有礼貌的人 —— 先问一问：May we use the bow, please?
-> DONE

=== h4 ===
# stage: sun_hill
# place: houyi 700 right
# place: hero 540 right
# place: sun_boy 1500 left
Houyi stands on the highest hill with the magic red bow. ｜ 后羿拿着神弓，站在最高的山头上。
@sun_boy Ha ha! We are ten suns. We play in the sky all day! ｜ 哈哈！我们是十个太阳，我们整天在天上玩！
@houyi Suns, you are too hot! I will make you into stars. ｜ 太阳们，你们太热了！我要把你们变成星星。
# checkpoint
# place: houyi 700 right
# place: hero 540 right
# place: sun_boy 1500 left
@houyi Count down with me, {hero}. Ten suns, then… ｜ {hero}，跟我一起倒着数。十个太阳，然后……
* [Ten, nine, eight, seven! ｜ 十、九、八、七！]
  @hero Ten, nine, eight, seven! ｜ 十、九、八、七！ # speak
  # prop: arrow 🏹 1000
  # tap: arrow Shoot the arrow with Houyi! ｜ 跟后羿一起射箭！
  # unprop: arrow
  # shake
  Swish! One sun turns into a little star and flies up into the dark. ｜ 嗖！一个太阳变成了一颗小星星，飞到高高的夜空里去了。
  @houyi Nine… eight… seven! Now there are only six suns. ｜ 九……八……七！现在只剩六个太阳了。
* [Ten, eight, six, four! ｜ 十、八、六、四！]
  -> skip_count
- @hero The new stars are blinking at us! ｜ 新星星在朝我们眨眼睛呢！
* [Say goodnight to the new stars. ｜ 跟新星星说晚安。]
  ~ stars = true
  @hero Goodnight, little stars! You can shine all night now. ｜ 晚安，小星星！现在你们可以整夜闪闪发光了。 # speak
  # emote: hero ♥
* [Shoot the next one! ｜ 快射下一个！]
  @hero Quick, the next one! ｜ 快，下一个！
- # enter: flame_bird 1850 right
  @sun_boy My birds, stop them! ｜ 我的鸟儿们，拦住他们！
# battle: h_b4 # explore: star_sky
-> DONE

= skip_count
@hero Ten, eight, six, four! ｜ 十、八、六、四！
@houyi Hmm? We missed some suns. Count again, one by one. ｜ 嗯？漏掉好几个太阳了。一个一个地，再数一遍。
# fail: 倒着数要一个一个来：ten、nine、eight、seven……不能跳着数！
-> DONE

=== h5 ===
# stage: sun_hill
# place: houyi 700 right
# place: hero 540 right
The suns are scared now. They want to play a trick. ｜ 太阳们害怕了，想耍个花招。
# cam: 1300
Two of them hide behind a cloud. One of them pretends to be the moon! ｜ 两个躲到了云后面，还有一个假装成了月亮！
@houyi Two moons in the sky? One is the real moon, and one is a sun. ｜ 天上有两个月亮？一个是真月亮，一个是太阳变的。
# checkpoint
# place: houyi 700 right
# place: hero 540 right
@houyi Which one is the sun, {hero}? ｜ {hero}，哪个是太阳？
* [The cold, quiet one. ｜ 冷冷的、静静的那个。]
  -> wrong_moon
* [The hot, bright one is the sun! ｜ 又热又亮的那个是太阳！]
  @hero The hot, bright one is the sun! ｜ 又热又亮的那个是太阳！ # speak
  # prop: arrow 🏹 1100
  # tap: arrow Shoot the hot "moon"! ｜ 射那个热热的「月亮」！
  # unprop: arrow
  Swish! The fake moon turns into a star. Now there are only five suns. ｜ 嗖！假月亮变成了一颗星星，现在只剩五个太阳了。
- # enter: storm_ox 1800 right
  # shake
  Rumble! A thunder ox runs out of the cloud. ｜ 轰隆！一头雷云牛从云里冲了出来。
@houyi The suns were hiding behind it! ｜ 太阳们就躲在它后面！
# battle: h_b5
-> DONE

= wrong_moon
@hero The cold, quiet one. ｜ 冷冷的、静静的那个。
@houyi No, no! That is the real moon. We need the moon at night. ｜ 不，不！那是真月亮，晚上我们需要月亮。
# fail: 月亮是凉凉的（cold），太阳是热热的（hot）、亮亮的。要射的是热的那个！
-> DONE

=== h6 ===
# stage: dry_field
# place: herb_auntie 1100 left
# enter: houyi 520
# enter: hero 380
The fields are dry. The rice is yellow and thin. ｜ 田地干巴巴的，稻子又黄又瘦。
@herb_auntie Five suns are still too many. The farmers are so thirsty. ｜ 五个太阳还是太多了，种田的人们渴坏了。
# checkpoint
# place: herb_auntie 1100 left
# place: houyi 520 right
# place: hero 380 right
# prop: water 💧 900
@herb_auntie This is the last cup of water. ｜ 这是最后一杯水了。
* [Give the water to the rice plants. ｜ 把水浇给稻子。]
  ~ kind = kind + 1
  @hero Give the water to the rice plants. ｜ 把水浇给稻子。 # speak
  # drag: water herb_auntie Give the water to the auntie for the rice. ｜ 把水交给大婶浇稻子。
  # unprop: water
  @herb_auntie Thank you. The rice can live one more day! ｜ 谢谢你，稻子又能多活一天了！
* [Pour it on the ground for fun. ｜ 倒在地上玩。]
  -> pour_out
- # enter: thirst_bat 1800 right
  # emote: thirst_bat !
  @houyi Bats! They drink all the water in the well! ｜ 蝙蝠！它们把井里的水都喝光了！
# timing: dodge thirst_bat hero Jump! ｜ 跳开！
# battle: h_b6 # explore: dry_field
-> DONE

= pour_out
@hero Pour it on the ground for fun. ｜ 倒在地上玩。
Hiss… The hot ground drinks the water at once. Nothing is left. ｜ 嘶……滚烫的地一下子就把水喝光了，什么也没剩下。
# fail: 这是最后一杯水，可不能浪费！把水浇给稻子吧。
-> DONE

=== h7 ===
# stage: sun_hill
# place: houyi 700 right
# place: hero 540 right
# place: sun_boy 1500 left
Houyi shoots again and again. Five, four, three, two… ｜ 后羿一箭又一箭：五、四、三、二……
@houyi Now there are only two suns: a big one and a small one. ｜ 现在只剩两个太阳了：一个大的，一个小的。
# shake
@houyi Swish! The small sun is a star now. ｜ 嗖！小太阳也变成星星了。
# checkpoint
# place: houyi 700 right
# place: hero 540 right
# place: sun_boy 1500 left
@houyi One more arrow… ｜ 再射一箭……
* [Shoot the last sun too! ｜ 把最后一个太阳也射下来！]
  -> no_sun
* [Stop! We need one sun. ｜ 停！我们需要一个太阳。]
  @hero Stop! We need one sun. ｜ 停！我们需要一个太阳。 # speak
  @houyi You are right. With no sun, the world is dark and cold. ｜ 你说得对。没有太阳，世界又黑又冷。
- @sun_boy Ha! Then I am the king of the sky. I will NEVER go down! ｜ 哈！那我就是天空之王了。我永远都不下山！
# enter: gold_crow 1800 right
@houyi His gold crow is coming! ｜ 他的金乌飞过来了！
# battle: h_b7
-> DONE

= no_sun
@hero Shoot the last sun too! ｜ 把最后一个太阳也射下来！
The sky goes dark. It gets colder and colder. The rice cannot grow at all. ｜ 天一下子黑了，越来越冷，稻子一点也长不了。
# fail: 一个太阳都没有，世界又黑又冷，庄稼也长不出来。要留下一个太阳（one sun）！
-> DONE

=== h8 ===
# stage: mountain_top
# place: houyi 700 right
# place: hero 540 right
# place: sun_boy 1400 left
It is evening, but the big sun will not go down. ｜ 到傍晚了，可是太阳大哥就是不肯下山。
@sun_boy The sky is mine, day and night! ｜ 天空是我的，白天晚上都是我的！
@houyi But the moon and the stars need the night sky. ｜ 可是月亮和星星需要夜晚的天空。
# checkpoint
# place: houyi 700 right
# place: hero 540 right
# place: sun_boy 1400 left
@houyi How can we tell him? ｜ 我们怎么跟他说呢？
* [Day for the sun, night for the moon! ｜ 白天给太阳，夜晚给月亮！]
  @hero Day for the sun, night for the moon! ｜ 白天给太阳，夜晚给月亮！ # speak
  @sun_boy Hmph! Then win against me first! ｜ 哼！那先打赢我再说！
* [Shoot him now, before he speaks! ｜ 别跟他说话，现在就射！]
  -> shoot_now
- # prop: cloud ☁️ 1000
  @houyi A rain cloud! Water beats fire. Pull it over! ｜ 一朵雨云！水克火，把它拉过来！
# drag: cloud sun_boy Pull the rain cloud to the sun. ｜ 把雨云拉到太阳那儿。
# unprop: cloud
# shake
# battle: h_boss # explore: mountain_top
-> DONE

= shoot_now
@hero Shoot him now, before he speaks! ｜ 别跟他说话，现在就射！
@houyi No… we said we need one sun. Let's talk to him first. ｜ 不行……我们说好要留下一个太阳的。先跟他好好说。
# fail: 最后一个太阳要留下！先告诉他规矩：Day for the sun, night for the moon.
-> DONE

=== h9 ===
# stage: moon_yard
# place: sun_boy 1300 left
# place: houyi 700 right
# place: change_e 860 right
# place: hero 540 right
@sun_boy OK, OK, you win. I am sorry. I was having too much fun. ｜ 好吧好吧，你们赢了。对不起，我玩得太开心了。
@houyi Every morning, come up in the east. Every evening, go down in the west. ｜ 每天早上从东边升起，每天傍晚从西边落下。
@sun_boy I promise. Goodbye for tonight! ｜ 我保证。今晚再见啦！
# exit: sun_boy left
The sun goes down. It is cool at last. A big round moon comes up. ｜ 太阳落山了，终于凉快了。一轮又大又圆的月亮升了起来。
# enter: moon_rabbit 1500 left
@change_e Look, a little white rabbit came down with the moonlight. ｜ 看，一只小白兔跟着月光下来了。
# checkpoint
# place: houyi 700 right
# place: change_e 860 right
# place: hero 540 right
# place: moon_rabbit 1500 left
@change_e Tonight is the Mid-Autumn Festival. What do we do with the moon cakes? ｜ 今晚是中秋节。月饼怎么办呢？
# prop: cake 🥮 1100
* [Share them with everybody. ｜ 跟大家一起分着吃。]
  ~ kind = kind + 1
  @hero Share them with everybody. ｜ 跟大家一起分着吃。 # speak
  # drag: cake moon_rabbit Give a moon cake to the little rabbit. ｜ 把一块月饼给小兔子。
  # unprop: cake
  # emote: moon_rabbit ♥
* [Eat them all myself! ｜ 我一个人全吃了！]
  # unprop: cake
  @moon_rabbit Oh… ｜ 哦……
- The colors come back to the story. The rice is green, the river is full, and the moon is bright. ｜ 故事的颜色回来了：稻子绿了，河水满了，月亮亮了。
{ kind >= 2:
  @herb_auntie Everybody is sitting together under the moon. This is the best Mid-Autumn ever! ｜ 大家都坐在月亮底下。这是最好的一个中秋节！
  @change_e Polite words, kind hands. That is how we beat ten suns. ｜ 有礼貌的话，善良的手。我们就是这样打败了十个太阳。
- else:
  @change_e The sun goes down, the moon comes up. The world is right again. ｜ 太阳落下，月亮升起，世界又正常了。
}
{ stars:
  @houyi Look up! Our nine new stars are saying goodnight to you. ｜ 抬头看！我们的九颗新星星在跟你说晚安呢。
}
# walk: moon_rabbit 760
@moon_rabbit {hero}, can I come on your adventure? I can bring the cool moonlight to heal your friends! ｜ {hero}，我能跟你去冒险吗？我能带来凉凉的月光，给你的朋友们治伤！
@change_e Take her! She is small, but her heart is as bright as the moon. ｜ 带上她吧！她虽然小，心却像月亮一样亮。
The story is finished. ｜ 故事讲完了。
# clear
-> DONE

=== npc_houyi ===
{ stars:
  @houyi Every night I count my stars: one, two, three… nine! ｜ 每天晚上我都数我的星星：一、二、三……九！
- else:
  @houyi A strong arm is good. A clever head is better. ｜ 力气大是好事，脑子聪明更好。
}
-> DONE

=== npc_change_e ===
{ kind >= 2:
  @change_e You shared the moon cakes. The moon smiles at kind children. ｜ 你把月饼分给了大家。月亮会对善良的孩子笑的。
- else:
  @change_e The moon is cold, and the sun is hot. We need both of them. ｜ 月亮是凉的，太阳是热的。我们两个都需要。
}
-> DONE

=== npc_herb_auntie ===
@herb_auntie Fresh herbs and cool potions! Good for a hot, hot day. ｜ 新鲜草药和凉凉的药水！大热天用正好。
-> DONE

=== npc_bow_smith ===
@bow_smith Bows, arrows and swords. A good bow can reach the sky! ｜ 弓、箭和剑。一张好弓，能射到天上！
-> DONE
