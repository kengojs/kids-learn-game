// 三只小猪 · 主线与闲聊（蓝本：英国民间故事《三只小猪》，公有领域；文字为本项目自己改写，情节改温和：没有被吃掉的情节）
// 写法同《小红帽》：@角色id 开头表示谁在说话；「English ｜ 中文」双语；{hero} = 孩子起的名字。
// 分支剧情（GDD §10.5）：
//   # checkpoint      —— 「从这一段重来」从这一行重新开始
//   # fail: 原因       —— 故事走偏了：显示原因，孩子选择「从这一段重来」或「整章重来」
//   VAR 变量           —— 孩子的选择会记到下一章（gift 带了什么、apples 有没有摘到苹果、kind 对别人好不好）
VAR hero = "勇者"
VAR gift = ""
VAR apples = false
VAR kind = 0

=== p1 ===
勇者冒险日记翻到了新的一页。书页上画着三只小猪，可是颜色全都褪掉了。
一阵风吹过，你又被吸进了故事书里……
Three little pigs live with their mom. ｜ 三只小猪和妈妈住在一起。
@mama You are big now. ｜ 你们长大了。
@mama Go and build your own houses. ｜ 去盖你们自己的房子吧。
@mama Build them strong. The wolf is near! ｜ 要盖得结实，狼就在附近！
@hay I am Hay. I like to sleep. ｜ 我叫草草，我喜欢睡觉。
@twig I am Twig. I like to dance. ｜ 我叫枝枝，我喜欢跳舞。
@brick I am Brick. I like to work. ｜ 我叫砖砖，我喜欢干活。
@brick Who are you? ｜ 你是谁？
@hero I am {hero}. I can help you! ｜ 我是 {hero}，我可以帮你们！
@mama Thank you. Take one thing with you. ｜ 谢谢你。带上一样东西吧。
* [A map ｜ 一张地图]
  ~ gift = "map"
  @hero I will take the map. ｜ 我带上地图。
  @mama Good. A map shows you the way. ｜ 好，地图能给你们指路。
* [A bell ｜ 一个铃铛]
  ~ gift = "bell"
  @hero I will take the bell. ｜ 我带上铃铛。
  @mama Good. Ring it, and your friends will hear you. ｜ 好，摇一摇，朋友们就能听见。
- You walk down the road and come to a sign. ｜ 你们沿着小路走，来到一个路牌前。
# checkpoint
Straw: go straight. Sticks: turn right. Bricks: turn left. ｜ 路牌上写的是英文，仔细读一读！
@brick I want to buy bricks. Which way do I go? ｜ 我要买砖头，该往哪边走？
* [Turn right. ｜ 往右走。]
  -> wrong_way
* [Turn left. ｜ 往左走。]
  @hero Turn left! ｜ 往左走！
  @brick Thank you! There is the brick yard. ｜ 谢谢！砖厂就在那儿。
* [Go straight. ｜ 直走。]
  -> wrong_way
- @hay Straw is easy. I go straight! ｜ 稻草最简单，我直走！
@twig Sticks are fun. I turn right! ｜ 树枝最好玩，我往右走！
Wait! Something is rolling down the road… ｜ 等等！路上有东西滚过来了……
@brick Tumbleweeds! The wolf's wind blows them here. ｜ 是风滚草！是狼的风把它们吹来的。
# battle: p_b1
-> DONE

= wrong_way
@hero This way! ｜ 往这边走！
You walk and walk, but you can't find any bricks. ｜ 你们走啊走，一块砖头也没找到。
@brick This is not the brick yard… ｜ 这儿不是砖厂呀……
# fail: 路牌上写着 Bricks: turn left —— 买砖头要往左走。回去再读一遍路牌吧！
-> DONE

=== p2 ===
@hay Look! My straw house is done! ｜ 看！我的稻草房子盖好了！
@hay It took me one hour. Now I can sleep. ｜ 只花了我一个小时，现在可以睡觉啦。
{ gift == "bell":
  @hero I have a bell. If the wolf comes, I will ring it. ｜ 我有铃铛。狼来了，我就摇铃。
- else:
  @hero I have a map. I know where Twig lives. ｜ 我有地图，我知道枝枝住在哪儿。
}
Knock, knock! ｜ 咚咚咚！
# checkpoint
@huff Little pig, little pig, let me come in! ｜ 小猪，小猪，让我进来！
@hay Who is it? ｜ 是谁呀？
@huff I am a friend. I have a cake for you. ｜ 我是你的朋友，我给你带了蛋糕。
@hay A cake! Can I open the door? ｜ 蛋糕！我可以开门吗？
* [Yes, open the door! ｜ 好呀，开门吧！]
  -> open_door
* [No! Look out of the window first. ｜ 不行！先从窗户往外看一看。]
  @hero No! Look out of the window first. ｜ 不行！先从窗户往外看一看。
  @hay Oh! It is a big grey wolf! ｜ 哎呀！是一只大灰狼！
- @hay Not by the hair on my chinny chin chin! ｜ 我下巴上的毛都不答应——不开门！
@huff Then I'll huff, and I'll puff, and I'll blow your house in! ｜ 那我就呼——呼——把你的房子吹倒！
The wolf huffs and puffs. The straw flies away! ｜ 狼呼呼一吹，稻草全飞走了！
# checkpoint
@hay My house is gone! What do I do? ｜ 我的房子没了！我该怎么办？
* [Hide under the straw! ｜ 快躲到稻草下面！]
  -> hide_in_straw
* [Run to Twig's house! ｜ 快跑去枝枝家！]
  @hero Run to Twig's house! ｜ 快跑去枝枝家！
- { gift == "map":
  @hero My map says: Twig's house is behind the hill. ｜ 我的地图上写着：枝枝家在小山后面。
- else:
  @hero I'll ring the bell! ｜ 我来摇铃！
  Ding, ding! Twig hears the bell and waves to you. ｜ 叮铃叮铃！枝枝听见铃声，朝你们招手。
}
@hay I was lazy… My house was not strong. ｜ 我太懒了……我的房子不结实。
* [It's OK. We can build a better one. ｜ 没关系，我们可以盖一座更好的。]
  ~ kind = kind + 1
  @hero It's OK, Hay. We can build a better one. ｜ 没关系，草草。我们可以盖一座更好的。
  @hay Thank you. You are a good friend. ｜ 谢谢你，你真是个好朋友。
* [Yes. Next time, work harder. ｜ 是啊，下次要更努力。]
  @hero Yes. Next time, work harder. ｜ 是啊，下次要更努力。
  @hay You are right. I will. ｜ 你说得对，我会的。
- The wolf's pups are running after you! ｜ 狼的小崽子们追过来了！
# battle: p_b2
-> DONE

= open_door
@hay OK! Come in, my friend! ｜ 好的，请进吧，朋友！
The door opens. It is the wolf! He puts Hay into a big bag. ｜ 门一开——是狼！他把草草装进了一个大口袋。
@huff Ha ha! Now I have a little pig! ｜ 哈哈！抓到一只小猪啦！
# fail: 草草给不认识的人开了门。有人敲门的时候，要先看清楚是谁！
-> DONE

= hide_in_straw
@hay I'll hide under the straw. ｜ 我躲到稻草下面。
@huff Hee hee. I can see your little pink tail! ｜ 嘿嘿，我看到你粉红色的小尾巴啦！
The wolf picks Hay up. ｜ 狼一把抓起了草草。
# fail: 稻草一吹就散，根本藏不住。要跑到更安全的地方去！
-> DONE

=== p3 ===
@twig Come in, come in! My stick house is very strong! ｜ 快进来！我的木房子可结实了！
@twig Well… it is strong enough, I think. ｜ 嗯……应该够结实吧，我想。
@hay Is it stronger than my straw house? ｜ 它比我的稻草房子结实吗？
@twig Of course! Let's dance! ｜ 当然！我们来跳舞吧！
Night comes. The forest is very quiet. ｜ 夜晚来了，森林里静悄悄的。
Knock, knock. ｜ 咚咚。
# checkpoint
@huff Open the door, my sweet little pigs. It is your mom! ｜ 开开门呀，我的乖宝贝们，妈妈回来啦！
@twig Mom? Mom is here! ｜ 妈妈？妈妈来了！
A grey, hairy foot is under the door. ｜ 门缝下面，露出一只灰灰的、毛茸茸的脚。
* [Open the door for Mom! ｜ 快给妈妈开门！]
  -> open_for_mom
* [Show us your foot first! ｜ 先让我们看看你的脚！]
  @hero Show us your foot first! ｜ 先让我们看看你的脚！
  @twig Mom has small pink feet. This foot is big, grey and hairy! ｜ 妈妈的脚又小又粉。这只脚又大、又灰、又毛！
  @hay It is the wolf! ｜ 是狼！
- @huff Grrr! Then I'll huff, and I'll puff, and I'll blow your house in! ｜ 哼！那我就呼——呼——把你的房子吹倒！
The sticks shake and shake. Crack! The house falls down. ｜ 树枝摇啊摇，咔嚓！房子塌了。
# checkpoint
@twig Where can we go now? ｜ 我们现在能去哪儿？
* [Into the dark forest! ｜ 跑进黑森林！]
  -> dark_forest
* [To Brick's house! It is made of bricks. ｜ 去砖砖家！那是用砖头盖的。]
  @hero To Brick's house! It is made of bricks. ｜ 去砖砖家！那是用砖头盖的。
- { gift == "map":
  @hero My map shows a short way. Follow me! ｜ 我的地图上有一条近路，跟我来！
  You take the short way. The wolf can't find you. ｜ 你们走了近路，狼找不到你们。
- else:
  @hero I'll ring the bell! ｜ 我来摇铃！
  Ding, ding! Brick hears the bell and opens the door for you. ｜ 叮铃叮铃！砖砖听见了，赶紧给你们开门。
}
Black crows fly down from the trees. They help the wolf! ｜ 一群黑乌鸦从树上飞下来——它们是狼的帮手！
# battle: p_b3
-> DONE

= open_for_mom
@twig Mom! Come in! ｜ 妈妈！快进来！
The door opens. It is not Mom. It is the wolf! ｜ 门开了。不是妈妈——是狼！
# fail: 门缝下面那只又灰又毛的大脚，不是妈妈的脚。开门之前，一定要先确认是谁！
-> DONE

= dark_forest
@twig Run into the forest! ｜ 跑进森林！
It is very dark. You can't see the way. ｜ 森林里太黑了，什么路也看不见。
@huff Hee hee. I can see in the dark! ｜ 嘿嘿，我在黑暗里也看得清清楚楚！
# fail: 夜里的黑森林是狼的地盘。要跑去最结实的砖房子才安全！
-> DONE

=== p4 ===
@brick Welcome to my house. It took me ten days to build it. ｜ 欢迎来我家。我花了十天才把它盖好。
@hay Ten days? I only took one hour! ｜ 十天？我只花了一个小时！
@brick That is why my house is strong. ｜ 所以我的房子才这么结实。
@huff Little pigs, little pigs, let me come in! ｜ 小猪，小猪，让我进来！
@brick Not by the hair on my chinny chin chin! ｜ 我下巴上的毛都不答应——不开门！
The wolf huffs and puffs. He huffs and puffs again. The house does not move! ｜ 狼呼呼地吹，又呼呼地吹，房子一动也不动！
@huff Hmm… I have a better idea. ｜ 嗯……我有一个更好的主意。
@huff There are red apples on Mr. Lee's farm. Let's pick them together at six o'clock tomorrow! ｜ 李伯伯的农场里有红苹果。明天六点，我们一起去摘吧！
# checkpoint
@brick What should we do? ｜ 我们该怎么办？
* [Go at six, like the wolf says. ｜ 照狼说的，六点去。]
  -> at_six
* [Go at five, before the wolf comes. ｜ 五点就去，赶在狼前面。]
  ~ apples = true
  @hero Let's go at five, before the wolf comes! ｜ 我们五点就去，赶在狼前面！
  At five o'clock, you pick a big basket of apples. ｜ 五点钟，你们摘了满满一大篮苹果。
  When the wolf comes at six, you are already at home! ｜ 狼六点到的时候，你们早就回到家啦！
* [Don't go. Let's stay at home. ｜ 不去了，我们待在家里。]
  @hero Don't go. Let's stay at home. ｜ 不去了，我们待在家里。
  @twig No apples… but we are safe. ｜ 没有苹果……不过我们很安全。
- @huff Grrr! You tricked me! ｜ 呜——你们骗了我！
@huff Now I will climb onto the roof and come down the chimney! ｜ 现在我要爬上屋顶，从烟囱钻下去！
# checkpoint
@brick Quick! What do we put under the chimney? ｜ 快！烟囱下面放什么？
* [A soft bed for him. ｜ 给他放一张软软的床。]
  -> soft_bed
* [A big pot of cold water! ｜ 一大锅冷水！]
  @hero A big pot of cold water! ｜ 一大锅冷水！
  @brick Good idea! ｜ 好主意！
- The wolf slides down the chimney and lands in the cold water. SPLASH! ｜ 狼顺着烟囱滑下来，扑通一声掉进了冷水里！
@huff Brrr! So cold! ｜ 好冷，好冷！
@huff You little pigs! Now I am really, really angry! ｜ 你们这些小猪！我真的、真的生气啦！
@brick {hero}, use your magic words! ｜ {hero}，快用古语魔法！
# battle: p_boss
-> DONE

= at_six
@hero Let's go at six. ｜ 我们六点去吧。
At six o'clock, the wolf is waiting under the apple tree. ｜ 六点钟，狼早就在苹果树下等着了。
@huff Ha! I knew you would come! ｜ 哈！我就知道你们会来！
# fail: 狼说的时间，就是他的陷阱。要比狼早一步才行！
-> DONE

= soft_bed
@hero A soft bed for him. ｜ 给他放一张软软的床。
The wolf lands on the soft bed. He is not hurt at all. ｜ 狼落在软床上，一点儿也没摔疼。
@huff Thank you for the bed! Now, where are those little pigs? ｜ 谢谢你们的床！小猪们在哪儿呢？
# fail: 软软的床只会让狼舒舒服服地进屋。要放一样会让他吓一跳的东西！
-> DONE

=== p5 ===
The wolf sits on the floor. He is wet, cold and tired. ｜ 狼坐在地上，又湿、又冷、又累。
@huff I'm sorry. I was hungry, and I was mean. ｜ 对不起。我肚子饿了，就变得很坏。
{ apples:
  @brick We have a basket of apples. Do you want one? ｜ 我们有一篮苹果，你要一个吗？
- else:
  @brick We have some hot soup. Do you want some? ｜ 我们有热汤，你要喝一点吗？
}
* [Yes. Let's be friends. ｜ 好，我们做朋友吧。]
  ~ kind = kind + 1
  @hero You can eat with us. But no more blowing down houses! ｜ 你可以和我们一起吃。不过，不许再吹倒别人的房子了！
  @huff Thank you… I promise. ｜ 谢谢……我保证。
* [Go home, wolf. Don't come back. ｜ 回家吧，狼。别再来了。]
  @hero Go home, wolf. And don't scare the pigs again! ｜ 回家吧，狼。不许再吓唬小猪们了！
  @huff OK… OK… I'm going. ｜ 好吧……好吧……我走。
- The colors come back to the story. The sky is blue, and the bricks are red again. ｜ 故事的颜色回来了：天空变蓝了，砖头又红了。
{ kind >= 2:
  @hay {hero}, you were kind to everyone, even to the wolf! ｜ {hero}，你对每个人都那么好，连狼都是！
- else:
  @hay {hero}, you were brave and smart! ｜ {hero}，你又勇敢又聪明！
}
{ apples:
  @twig And we have apples! Let's make an apple pie! ｜ 而且我们还有苹果！来做苹果派吧！
}
@mama My three little pigs are safe. Thank you, {hero}! ｜ 我的三只小猪都平安了。谢谢你，{hero}！
@brick Now we will build one big brick house, all together. ｜ 现在，我们要一起盖一座大大的砖房子。
@hay This time, I will help! ｜ 这一次，我也来帮忙！
@brick {hero}, can I come with you? My bricks can keep you safe! ｜ {hero}，我可以跟你去冒险吗？我的砖头能保护你！
The story is finished. ｜ 故事讲完了。
# clear
-> DONE

=== npc_hay ===
{ kind >= 1:
  @hay You said it's OK when my house fell down. Thank you! ｜ 我的房子倒了，你说没关系。谢谢你！
- else:
  @hay I don't sleep so much now. I want a strong house! ｜ 我现在不怎么睡懒觉了，我想要一座结实的房子！
}
-> DONE

=== npc_twig ===
@twig Let's dance! One, two, three! ｜ 来跳舞吧！一、二、三！
-> DONE

=== npc_brick ===
@brick Good work takes time. One brick, then another brick. ｜ 好东西要慢慢做。一块砖，再一块砖。
-> DONE

=== npc_farmer ===
{ apples:
  @farmer You picked my apples at five o'clock? Smart little pigs! ｜ 你们五点就来摘我的苹果了？真是聪明的小猪！
- else:
  @farmer Apples, potions, soup… I have everything on my farm. ｜ 苹果、药水、热汤……我的农场里什么都有。
}
-> DONE

=== npc_mason ===
@mason Straw, sticks or bricks? For a strong hat, I use bricks! ｜ 稻草、树枝还是砖头？要做结实的帽子，我用砖头！
-> DONE
