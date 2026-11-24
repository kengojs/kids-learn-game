// 丑小鸭 · 主线与闲聊（蓝本：安徒生《丑小鸭》，公有领域；文字为本项目自己改写。情节改温和：沼泽里的猎人改成追着玩的大狗，
// 没有人或动物受伤；冬天把丑小鸭从冰里救出来的是河狸木匠）
// 写法同前几本：@角色id 开头表示谁在说话；「English ｜ 中文」双语；{hero} = 孩子起的名字。
// 分支剧情（GDD §10.5）：# checkpoint / # fail: 原因 / VAR 变量。过场（GDD §10.8）：每章 # stage 开场，至少一处动手或跟读。
// 主题词：spring / summer / autumn / winter、rain / wind / snow / ice / cold、sad / happy / lonely / brave / kind、
// beautiful / different、egg / duck / swan / feather / pond / swim / fly。
VAR hero = "勇者"
VAR kind = 0
VAR dream = false

=== d1 ===
# stage: pond_nest
# place: mama_duck 1000 left
# enter: hero 420
It is summer. By the pond, a mother duck sits on her eggs. ｜ 夏天到了。池塘边，一只鸭妈妈正坐在她的蛋上。
@mama_duck Crack, crack! My babies are coming out. One, two, three, four… ｜ 咔嚓，咔嚓！我的宝宝们出来了。一、二、三、四……
# walk: hero 800
@hero Hello! I am {hero}. I fell into this storybook. ｜ 你好！我是 {hero}，我掉进这本故事书里来了。
@mama_duck Hello, {hero}. But look: the biggest egg is not open yet. ｜ 你好，{hero}。可是你看：最大的那个蛋还没破。
# prop: egg 🥚 1150
# tap: egg Tap the big egg, gently! ｜ 轻轻地敲一敲大蛋！
# unprop: egg
# shake
# enter: grey_duckling 1150 left
@grey_duckling Peep! Peep! ｜ 叽！叽！
# emote: mama_duck ?
@mama_duck Oh! He is so big, and so grey. He is not like the others. ｜ 哦！他好大，又灰灰的，跟别的宝宝都不一样。
# checkpoint
# place: mama_duck 1000 left
# place: grey_duckling 1150 left
# place: hero 800 right
@mama_duck What do you think, {hero}? ｜ 你怎么想，{hero}？
* [He is ugly. Leave him here. ｜ 他好丑，把他留在这儿吧。]
  -> leave_him
* [Every baby is different. He is beautiful too. ｜ 每个宝宝都不一样，他也很美。]
  @hero Every baby is different. He is beautiful too. ｜ 每个宝宝都不一样，他也很美。 # speak
  # emote: grey_duckling ♥
  @mama_duck You are right. And look, he can swim very well! ｜ 你说得对。看，他游得可好了！
- # jump: grey_duckling
  @grey_duckling Splash, splash! ｜ 扑通，扑通！
# enter: pond_frog 1800 right
# emote: pond_frog !
@mama_duck Frogs! They want to push my babies off the nest! ｜ 青蛙！它们想把我的宝宝挤下窝！
# battle: d_b1 # explore: pond_nest
-> DONE

= leave_him
@hero He is ugly. Leave him here. ｜ 他好丑，把他留在这儿吧。
# emote: grey_duckling 💧
@grey_duckling Peep… ｜ 叽……
# fail: 不能因为长得不一样就丢下他！每个宝宝都不一样（different），都值得被爱。
-> DONE

=== d2 ===
# stage: duck_farm
# place: farm_turkey 1300 left
# enter: mama_duck 520
# enter: grey_duckling 680
# enter: hero 380
Mother Duck takes her babies to the farm. ｜ 鸭妈妈带着宝宝们来到农场。
@farm_turkey Gobble, gobble! Look at that big grey one. He is so ugly! ｜ 咯咯咯！看那只灰灰的大个子，真丑！
# emote: grey_duckling 💧
@grey_duckling Everybody laughs at me. The hens peck me, and the turkey chases me. ｜ 大家都笑我。母鸡啄我，火鸡追我。
# checkpoint
# place: farm_turkey 1300 left
# place: mama_duck 520 right
# place: grey_duckling 680 right
# place: hero 380 right
@mama_duck What can we say to the turkey? ｜ 我们该跟火鸡说什么？
* [Leave him alone! It is not nice to laugh. ｜ 别欺负他！嘲笑别人不好。]
  @hero Leave him alone! It is not nice to laugh. ｜ 别欺负他！嘲笑别人不好。 # speak
  ~ kind = kind + 1
  # walk: hero 600
  # emote: grey_duckling ♥
  @grey_duckling Thank you, {hero}. ｜ 谢谢你，{hero}。
* [Laugh at the turkey too! ｜ 也去笑话火鸡！]
  -> laugh_back
- # emote: farm_turkey !
  @farm_turkey Gobble! Who are you to tell me? ｜ 咯咯！你凭什么管我？
# timing: dodge farm_turkey hero Jump! ｜ 跳开！
@mama_duck He is angry! Be careful! ｜ 他生气了！小心！
# battle: d_b2
-> DONE

= laugh_back
@hero Laugh at the turkey too! ｜ 也去笑话火鸡！
Now everybody laughs at everybody. The farm is very noisy, and nobody is happy. ｜ 现在大家互相笑话，农场里吵吵闹闹，谁都不开心。
# fail: 用嘲笑回敬嘲笑，只会让大家更难过。要勇敢地说出来：Leave him alone!
-> DONE

=== d3 ===
# stage: night_reeds
# place: grey_duckling 1000 left
# enter: hero 420
It is night. The little grey duckling walks away from the farm. ｜ 夜里，灰灰的小鸭子一个人走出了农场。
@grey_duckling Nobody wants me there. I am going far away. ｜ 那儿没人要我，我要走得远远的。
# walk: hero 800
@hero Wait! It is dark. You must not go alone. ｜ 等等！天这么黑，你不能一个人走。
# emote: grey_duckling 💧
@grey_duckling I am so lonely. ｜ 我好孤单。
# checkpoint
# place: grey_duckling 1000 left
# place: hero 800 right
* [I will go with you. You are not alone. ｜ 我陪你一起走，你不是一个人。]
  @hero I will go with you. You are not alone. ｜ 我陪你一起走，你不是一个人。 # speak
  # emote: grey_duckling ♥
  @grey_duckling Really? Then I am a little less scared. ｜ 真的吗？那我就没那么怕了。
* [Go back and let them laugh. ｜ 回去吧，让他们笑好了。]
  -> go_back
- # prop: lamp 🏮 600
  @hero Here is a little lamp. Let's take it. ｜ 这儿有一盏小灯，带上它吧。
# drag: lamp hero Take the little lamp. ｜ 拿上小灯。
# unprop: lamp
# enter: mud_eel 1800 right
# shake
@grey_duckling Something is moving in the water! ｜ 水里有东西在动！
# battle: d_b3 # explore: night_reeds
-> DONE

= go_back
@hero Go back and let them laugh. ｜ 回去吧，让他们笑好了。
# emote: grey_duckling 💧
@grey_duckling … ｜ ……
# fail: 小鸭子已经很难过了，叫他回去挨笑不是办法。陪着他，告诉他：You are not alone.
-> DONE

=== d4 ===
# stage: marsh
# place: grey_duckling 700 right
# place: hero 560 right
The duckling comes to a big marsh. Wild ducks live here. ｜ 小鸭子来到一大片沼泽，这里住着野鸭子。
@grey_duckling The wild ducks say I can stay, if I am quiet. ｜ 野鸭子说，只要我安安静静的，就能留下来。
# shake
Woof! Woof! A big dog runs into the marsh. He wants to play chase! ｜ 汪！汪！一只大狗冲进了沼泽，他想玩追人的游戏！
# enter: big_hound 1800 right
# checkpoint
# place: grey_duckling 700 right
# place: hero 560 right
# place: big_hound 1800 left
@grey_duckling He is so big! What do I do? ｜ 他好大！我该怎么办？
* [Run out into the open water! ｜ 跑到开阔的水面上去！]
  -> open_water
* [Hide in the tall grass and keep still. ｜ 躲进高高的草里，一动别动。]
  @hero Hide in the tall grass and keep still. ｜ 躲进高高的草里，一动别动。 # speak
  # walk: grey_duckling 420
  @grey_duckling Shh… I am very, very still. ｜ 嘘……我一动也不动。
- # run: big_hound 1100
  # emote: big_hound ?
  @hero The dog is sniffing. He is coming this way! ｜ 大狗在闻，往这边来了！
# timing: dodge big_hound hero Jump! ｜ 跳开！
@hero He found me! I will stop him, so the duckling can rest. ｜ 他找到我了！我来拦住他，让小鸭子歇一歇。
# battle: d_b4
-> DONE

= open_water
@hero Run out into the open water! ｜ 跑到开阔的水面上去！
The dog sees the duckling at once. Splash, splash, he jumps in after him! ｜ 大狗一眼就看见了小鸭子，扑通扑通跳进水里追过来！
# fail: 在开阔的地方，大狗一眼就看见了。要躲进高高的草里（tall grass），一动也别动！
-> DONE

=== d5 ===
# stage: old_cottage
# place: cottage_cat 1100 left
# place: cottage_hen 1300 left
# enter: grey_duckling 640
# enter: hero 480
It is autumn now. The duckling finds a little old cottage. A cat and a hen live here. ｜ 秋天到了。小鸭子找到一座旧旧的小屋，里面住着一只猫和一只母鸡。
@cottage_hen Can you lay eggs? I can! ｜ 你会下蛋吗？我会！
@cottage_cat Can you purr? I can! Purr, purr. ｜ 你会打呼噜吗？我会！呼噜，呼噜。
# emote: grey_duckling 💧
@grey_duckling No… I cannot lay eggs, and I cannot purr. ｜ 不会……我不会下蛋，也不会打呼噜。
# checkpoint
# place: cottage_cat 1100 left
# place: cottage_hen 1300 left
# place: grey_duckling 640 right
# place: hero 480 right
@cottage_hen Then you are no good at all! ｜ 那你一点用都没有！
* [Say: I can swim! I love the water. ｜ 说：我会游泳！我喜欢水。]
  @hero He can swim! He loves the water. ｜ 他会游泳！他喜欢水。 # speak
  @grey_duckling Yes! I can swim, and I can dive. It is my favourite thing! ｜ 对！我会游泳，还会潜水，那是我最喜欢的事！
* [Say: you are right, I can do nothing. ｜ 说：你说得对，我什么都不会。]
  -> do_nothing
- @cottage_cat Swim? Hmm, cats do not like water. But everybody is good at something. ｜ 游泳？嗯，猫不喜欢水。不过每个人都有自己擅长的事。
# prop: corn 🌽 1000
@cottage_hen I am hungry. Can someone get me some corn? ｜ 我饿了，谁能给我拿点玉米？
* [Give the corn to the hen. ｜ 把玉米给母鸡。]
  ~ kind = kind + 1
  # drag: corn cottage_hen Give the corn to the hen. ｜ 把玉米拿给母鸡。
  # unprop: corn
  # emote: cottage_hen ♥
  @cottage_hen Cluck! Thank you. I was not very nice to you. Sorry. ｜ 咯咯！谢谢你。我刚才对你不太好，对不起。
* [Keep the corn. ｜ 玉米自己留着。]
  # unprop: corn
  @cottage_hen Hmph. ｜ 哼。
- # enter: autumn_leaf 1850 right
  The wind blows. Red and yellow leaves dance and spin, and some of them have faces! ｜ 起风了，红红黄黄的叶子转啊转，有几片还长着脸！
# battle: d_b5 # explore: old_cottage
-> DONE

= do_nothing
@hero You are right, he can do nothing. ｜ 你说得对，他什么都不会。
# emote: grey_duckling 💧
The duckling goes into the corner and cries. ｜ 小鸭子缩到角落里哭了。
# fail: 不会下蛋、不会打呼噜，不等于什么都不会！小鸭子会游泳（swim）呀，每个人都有自己会的事。
-> DONE

=== d6 ===
# stage: autumn_lake
# place: grey_duckling 800 right
# place: hero 640 right
The leaves are falling. The sky is grey, and the wind is cold. ｜ 叶子一片片落下，天灰灰的，风冷冷的。
# cam: 1400
# enter: white_swan 1700 left
Then, the most beautiful birds fly over the lake. They are white, with long necks. ｜ 这时，一群最美的鸟飞过湖面，雪白雪白的，脖子长长的。
@white_swan We are swans. Winter is coming, so we fly to the warm south. ｜ 我们是天鹅。冬天要来了，我们要飞到温暖的南方去。
# exit: white_swan right
# emote: grey_duckling !
@grey_duckling Oh… they are so beautiful. I want to fly with them! ｜ 哦……他们真美。我想跟他们一起飞！
# checkpoint
# place: grey_duckling 800 right
# place: hero 640 right
@grey_duckling But can an ugly duckling dream of that? ｜ 可是，一只丑小鸭能有这样的梦想吗？
* [Yes! Keep your dream in your heart. ｜ 能！把梦想放在心里。]
  @hero Yes! Keep your dream in your heart. ｜ 能！把梦想放在心里。 # speak
  ~ dream = true
  # jump: grey_duckling
  @grey_duckling One day, I will fly high too! ｜ 总有一天，我也要飞得高高的！
* [No. Forget about it. ｜ 不能，别想了。]
  -> no_dream
- # enter: rain_cloud 1850 right
  # shake
  Rumble! A dark rain cloud comes over the lake. ｜ 轰隆隆！一朵乌黑的雨云飘到了湖上。
# timing: flap grey_duckling Help the duckling flap out of the rain! ｜ 帮小鸭子扑腾着躲开大雨！
@hero The rain cloud is angry. Stand back, little one! ｜ 雨云生气了，小家伙，退后！
# battle: d_b6
-> DONE

= no_dream
@hero No. Forget about it. ｜ 不能，别想了。
# emote: grey_duckling 💧
@grey_duckling Oh… OK. ｜ 哦……好吧。
# fail: 谁都可以有梦想！告诉小鸭子：Keep your dream in your heart. 把梦想放在心里。
-> DONE

=== d7 ===
# stage: frozen_lake
# place: grey_duckling 900 right
# enter: hero 480
It is winter. It is very, very cold. Snow is falling. ｜ 冬天到了，好冷好冷，天上下着雪。
@grey_duckling I swam and swam to keep the water open. But now… my feet are stuck in the ice! ｜ 我一直游一直游，不让水结冰。可是现在……我的脚被冻在冰里了！
# emote: grey_duckling 💧
# walk: hero 760
@hero Hold on! I am here. ｜ 坚持住！我来了。
# checkpoint
# place: grey_duckling 900 right
# place: hero 760 right
* [Pull his feet out, hard! ｜ 使劲把他的脚拔出来！]
  -> pull_hard
* [Call the beaver. He can break the ice. ｜ 叫河狸来，他能把冰凿开。]
  @hero Mr Beaver! Please help us break the ice! ｜ 河狸先生！请帮我们把冰凿开！ # speak
  # enter: beaver_carpenter 1700 right
  # walk: beaver_carpenter 1080
  @beaver_carpenter Tap, tap! Help me tap the ice around his feet. ｜ 嗒，嗒！帮我在他的脚周围敲冰。
  # prop: ice 🧊 980
  # tap: ice Tap the ice with the beaver! ｜ 跟河狸一起敲冰！
  # unprop: ice
  # jump: grey_duckling
  @grey_duckling I am free! Thank you, thank you! ｜ 我出来了！谢谢，谢谢！
- @beaver_carpenter Come to my warm house. It is too cold out here. ｜ 到我暖和的家里来吧，外面太冷了。
# shake
# enter: frozen_pike 1850 right
@beaver_carpenter Oh no! The big pike is under the ice. It broke out! ｜ 糟糕！大狗鱼在冰底下，它冲出来了！
# battle: d_b7 # explore: frozen_lake
-> DONE

= pull_hard
@hero Pull his feet out, hard! ｜ 使劲把他的脚拔出来！
# emote: grey_duckling 💧
@grey_duckling Ouch! Ouch! It hurts! ｜ 哎哟！哎哟！好疼！
# fail: 硬拔会弄伤小鸭子的脚。去找会凿冰的河狸木匠帮忙吧！
-> DONE

=== d8 ===
# stage: snow_field
# place: grey_duckling 640 right
# place: beaver_carpenter 500 right
# enter: hero 360
On the way to the beaver's house, the wind gets stronger and stronger. ｜ 在去河狸家的路上，风越刮越大。
# shake
# shake
A huge snowstorm comes. In the middle of the snow, there is a cold face! ｜ 一场好大的暴风雪来了，雪里还有一张冷冰冰的脸！
# enter: snow_boss 1800 left
# checkpoint
# place: grey_duckling 640 right
# place: beaver_carpenter 500 right
# place: hero 360 right
# place: snow_boss 1800 left
@beaver_carpenter It is the Blizzard Spirit! It wants to freeze the whole winter. ｜ 是暴风雪精！它想把整个冬天都冻住。
* [Everybody hide alone under the snow! ｜ 大家各自躲到雪底下去！]
  -> hide_snow
* [Stay close together and keep warm! ｜ 大家紧紧靠在一起，互相取暖！]
  @hero Stay close together and keep warm! ｜ 大家紧紧靠在一起，互相取暖！ # speak
  # walk: grey_duckling 480
  # walk: beaver_carpenter 420
  @grey_duckling Together, I am not cold at all. ｜ 大家在一起，我一点也不冷了。
- # prop: fire 🔥 1100
  @beaver_carpenter Fire beats the cold wind. Take this torch! ｜ 火能打败冷风，拿着这支火把！
# drag: fire hero Take the torch. ｜ 拿起火把。
# unprop: fire
@snow_boss Whoooo! Nobody stops my snow! ｜ 呜——！谁也别想挡住我的雪！
# battle: d_boss # explore: snow_field
-> DONE

= hide_snow
@hero Everybody hide alone under the snow! ｜ 大家各自躲到雪底下去！
Under the snow, each one is alone, and each one gets colder and colder. ｜ 在雪底下，大家各自一个，越来越冷。
# fail: 一个人躲在雪里会越来越冷。大家靠在一起（together）才暖和！
-> DONE

=== d9 ===
# stage: spring_lake
# place: young_swan 900 right
# place: beaver_carpenter 640 right
# place: hero 480 right
The snowstorm is gone. The sun comes out, and the ice melts. ｜ 暴风雪走了。太阳出来了，冰也化了。
It is spring! Flowers open, and birds sing. ｜ 春天来啦！花开了，鸟儿在唱歌。
@hero Look in the water. Who is that? ｜ 看看水里，那是谁？
# prop: mirror 💧 1050
# tap: mirror Look into the lake! ｜ 往湖水里看！
# unprop: mirror
# emote: young_swan !
@young_swan Is that me? A white swan, with a long neck? ｜ 那是我吗？一只脖子长长的白天鹅？
# enter: white_swan 1700 left
@white_swan Welcome back, little brother! You were a swan all the time. ｜ 欢迎回来，小弟弟！你一直都是一只天鹅呀。
# checkpoint
# place: young_swan 900 right
# place: beaver_carpenter 640 right
# place: hero 480 right
# place: white_swan 1700 left
# enter: farm_turkey 1850 left
@farm_turkey Gobble… I laughed at you. I am sorry. ｜ 咯咯……我以前笑话你，对不起。
@young_swan What do I say to him, {hero}? ｜ {hero}，我该跟他说什么？
* [It is OK. Let's be friends. ｜ 没关系，我们做朋友吧。]
  ~ kind = kind + 1
  @hero It is OK. Let's be friends. ｜ 没关系，我们做朋友吧。 # speak
  # emote: farm_turkey ♥
  @farm_turkey Friends! Gobble, gobble! ｜ 朋友！咯咯咯！
* [Now you are the ugly one! ｜ 现在你才是丑的那个！]
  @hero Now you are the ugly one! ｜ 现在你才是丑的那个！
  # emote: farm_turkey 💧
  # exit: farm_turkey left
- The colors come back to the story. The lake is blue, the grass is green, and the swan is white and bright. ｜ 故事的颜色回来了：湖水蓝蓝的，草地绿绿的，天鹅又白又亮。
{ kind >= 3:
  @young_swan I remember every kind thing: a friend in the dark, the corn for the hen, the turkey's sorry. ｜ 每件好事我都记得：黑夜里的朋友、给母鸡的玉米、火鸡的道歉。
  @white_swan A kind heart makes the most beautiful swan. ｜ 一颗善良的心，才让天鹅最美丽。
- else:
  @white_swan Come, little brother. The lake is big, and there is room for everybody. ｜ 来吧，小弟弟。湖很大，大家都有地方。
}
{ dream:
  @young_swan I kept my dream in my heart all winter. And now I can fly! ｜ 我把梦想放在心里，熬过了整个冬天。现在我能飞了！
}
# walk: young_swan 640
@young_swan {hero}, you stayed with me in summer, autumn and winter. Can I come on your adventure? I will keep you safe with my wings. ｜ {hero}，夏天、秋天、冬天你都陪着我。我能跟你去冒险吗？我会用翅膀保护你。
@beaver_carpenter Take him! A friend like that is better than gold. ｜ 带上他吧！这样的朋友比金子还珍贵。
The story is finished. ｜ 故事讲完了。
# clear
-> DONE

=== npc_mama_duck ===
{ kind >= 3:
  @mama_duck My biggest egg was a swan! I love all my babies, grey or white. ｜ 我最大的蛋是一只天鹅！不管灰的还是白的，我都爱我的宝宝们。
- else:
  @mama_duck Quack, quack! Every baby is different, and every baby is special. ｜ 嘎，嘎！每个宝宝都不一样，每个宝宝都很特别。
}
-> DONE

=== npc_cottage_cat ===
{ dream:
  @cottage_cat Purr… The swan told me about his dream. I want to dream of a big fish. ｜ 呼噜……天鹅跟我讲了他的梦想。我想梦见一条大鱼。
- else:
  @cottage_cat Purr, purr. In winter, the best place is by the warm fire. ｜ 呼噜，呼噜。冬天最好的地方，就是暖暖的炉火边。
}
-> DONE

=== npc_cottage_granny ===
@cottage_granny Come in, come in! A hot potion is good on a cold day. ｜ 进来，进来！冷天喝一瓶热药水最好了。
-> DONE

=== npc_beaver_carpenter ===
@beaver_carpenter Tap, tap! I make bows, swords and hammers from the best wood and ice. ｜ 嗒，嗒！我用最好的木头和冰做弓、剑和锤子。
-> DONE
