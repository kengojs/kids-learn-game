// 小红帽 · 主线与闲聊（蓝本：格林童话《小红帽》，公有领域；文字为本项目自己改写）
// 写法：每行开头 @角色id 表示谁在说话（hero = 主角，没有 @ = 旁白）。{hero} = 孩子起的名字。
// 双语：「English ｜ 中文」，用全角竖线 ｜ 隔开。故事画面上英文大字在上（自动朗读，点 🔊 再听一遍），中文在下（可以隐藏）。
//       前面的章节英文短一些，越往后越长。没有 ｜ 的行只显示中文。
// 标签：# explore: 探索id（章节开始前先进 explore.json 里的探索场景） # battle: 战斗id（章节末尾的战斗门槛） # pet: 宠物id  # skill: 技能id  # give: 物品id 数量  # equip: 装备id  # gold: 数量  # clear（区域通关）
VAR hero = "勇者"

=== ch1 ===
放学路上，一本发光的故事书掉在了你脚边。
封面上写着：Little Red Riding Hood（小红帽）。
书页一翻开，一阵风把你卷了进去……
# stage: home_lane
# enter: hero 900 right
# emote: hero ?
Everything is grey. ｜ 四周的一切都是灰色的。
# enter: lulu 700 left
# face: lulu right
@lulu Hello! Who are you? ｜ 你好！你是谁？
* [I am {hero}. ｜ 我是 {hero}。]
  @hero Hello! I am {hero}. ｜ 你好！我是 {hero}。
* [Where am I? ｜ 我在哪儿？]
  @hero Hello! Where am I? ｜ 你好！我在哪儿？ # speak
- # jump: lulu
  @lulu I am Little Red. ｜ 我是小红帽。
# emote: lulu 💧
@lulu This is my hood. It was red. ｜ 这是我的帽子，它本来是红色的。
# enter: chief 1100 right
# face: chief left
@chief I am Grandpa Book. I live in this story. ｜ 我是书爷爷，住在这个故事里。
@chief The Big Bad Wolf took the words. ｜ 大灰狼偷走了故事里的古语。
@chief Now the story is grey. ｜ 所以故事就褪色了。
@chief Learn the words, and the colors come back! ｜ 学会古语，颜色就会回来！
# place: mom 380 right
# face: lulu left
# emote: mom 💧
@mom Little Red, Grandma is sick. ｜ 小红帽，外婆生病了。
# prop: basket 🧺 480
# drag: basket lulu Give the basket to Little Red. ｜ 把篮子交给小红帽。
@mom Take this basket to Grandma. ｜ 把这个篮子带给外婆。
# emote: mom !
@mom Stay on the path! ｜ 记住，不要离开大路！
# jump: lulu
# face: lulu right
@lulu Yes, Mom! ｜ 知道啦，妈妈！
# enter: angry_bunny 1600 right
# run: angry_bunny 1400
# emote: angry_bunny 💢
# emote: lulu !
@lulu Look! An angry rabbit! ｜ 看！一只暴躁兔！
@chief In a fight, a word question comes up. ｜ 战斗时会出现一道古语题。
@chief Answer right, and your magic works! ｜ 答对了，魔法就能放出来！
@chief Try it, {hero}! ｜ 试试看吧，{hero}！
# battle: b_tut1
-> DONE

=== ch2 ===
# stage: meadow_path
# place: chief 300 right
# place: hero 560 right
# place: lulu 700 right
# place: angry_bunny 940 left
# jump: lulu
@lulu You did it! ｜ 你做到了！
# emote: angry_bunny ♥
# exit: angry_bunny right
The rabbit is calm now. ｜ 兔子安静下来了。
Its ears are brown again. ｜ 它的耳朵又变回了棕色。
# prop: grass 🌿 1000
# tap: grass Look in the grass! ｜ 看看草丛里！
# unprop: grass
# prop: bunny 🐰 1000
A small rabbit hops out of the grass. ｜ 一只小兔子从草丛里跳了出来。
@lulu It likes you! ｜ 它喜欢你！
# pet: sprout_bunny
@chief This is Sprout Bunny. It will fight with you. ｜ 这是芽芽兔，它会和你一起战斗。
# enter: pipi 1250 right
# emote: pipi 💧
@pipi Tweet… I am Pipi. I can't fly. ｜ 啾……我叫皮皮，我不会飞。
# walk: lulu 1080
# emote: pipi ♥
@lulu Pipi, come with us to Grandma's house! ｜ 皮皮，跟我们一起去外婆家吧！
@chief Here is a fire word for you. ｜ 我再教你一句火之古语。
# skill: m_fire1
@chief Fire beats wood. ｜ 火克木。
@chief Each kind of magic beats two other kinds. ｜ 火、水、风、雷都能克制两种属性：火克木和暗，水克火和土，风克雷和光，雷克水和风。
# enter: dizzy_sheep 1750 right
# emote: dizzy_sheep ?
# emote: lulu !
@lulu Oh no! A dizzy sheep is on the path! ｜ 糟糕！一只迷糊羊挡在路上！
@chief It is a wood sheep. Use your fire blast! ｜ 它是木属性的，用炎爆弹！
# battle: b_tut2
-> DONE

=== ch3 ===
# stage: forest
# enter: hero 260
# enter: lulu 410
# enter: pipi 540
The path goes into the forest. ｜ 小路通进了森林。
The trees are tall and dark. ｜ 树又高又暗。
# walk: pipi 700
# emote: pipi ?
Someone is hiding behind a tree… ｜ 有个家伙躲在树后面……
# enter: wolf 900 right
# emote: lulu !
@wolf Hello, little girl. Where are you going? ｜ 你好呀，小姑娘。你要去哪儿？
@lulu I am going to Grandma's house. ｜ 我要去外婆家。
# jump: pipi
# emote: pipi 💢
@pipi Tweet! Don't talk to him! ｜ 啾！别跟他说话！
# walk: wolf 1250
# face: wolf left
# emote: wolf ♪
@wolf Look at the pretty flowers! Pick some for Grandma. ｜ 看那些漂亮的花！摘几朵送给外婆吧。
* [No, thank you. ｜ 不用了，谢谢。]
  @hero No, thank you. We stay on the path. ｜ 不用了，谢谢。我们不离开大路。 # speak
* [The flowers are pretty… ｜ 花真好看……]
  @hero The flowers are pretty, but Mom said: stay on the path. ｜ 花真好看，可是妈妈说过：不要离开大路。
- # emote: wolf 💢
@wolf Hmph! ｜ 哼！
# exit: wolf right fast
The wolf runs away very fast. ｜ 大灰狼一溜烟跑掉了。
# emote: lulu 💧
@lulu He is running to Grandma's house! ｜ 他往外婆家跑去了！
# shake
# enter: thunder_bull 1500 right
# emote: thunder_bull 💢
# walk: hero 1000
@hero Stay back! A bull is coming! ｜ 退后！有一头牛冲过来了！
# timing: dodge thunder_bull hero Jump! ｜ 跳起来！
# face: thunder_bull right
# enter: smith 420
# emote: smith !
@smith Are you OK? I am the hunter. ｜ 你们没事吧？我是猎人。
@smith The wolf made the bull angry. ｜ 是大灰狼把雷角牛惹生气的。
@chief When the bull uses its skill, it hits very hard. ｜ 雷角牛放技能「蓄力猛击」的时候，会狠狠撞过来。
@chief Here is an earth word: Rock Armor. ｜ 这是土之古语——岩甲术。
# skill: s_earth1
@chief Look at the icon over its head. ｜ 看敌人头上的图标。
@chief Is it aiming at you? Put on your rock armor! ｜ 看到它要用技能打你，就用岩甲术挡一挡！
# battle: b_tut3 # explore: crossroads
-> DONE

=== ch4 ===
# stage: cottage_room
# enter: pipi 170
# enter: hero 330
# enter: lulu 480
# place: wolf 1080 left
You go inside. ｜ 你们走进了屋子。
The room is dark… ｜ 里面黑黑的……
# walk: lulu 820
# emote: lulu ?
@lulu Grandma? ｜ 外婆？
# emote: wolf 💧
Someone is in Grandma's bed, with a big nightcap on. ｜ 外婆的床上躺着一个人，戴着一顶大大的睡帽。
@lulu Grandma, what big ears you have! ｜ 外婆，你的耳朵好大呀！
# jump: wolf
@wolf All the better to hear you with! ｜ 这样才能更清楚地听你说话呀！
# walk: hero 640
# emote: hero ?
@hero Grandma, what big eyes you have! ｜ 外婆，你的眼睛好大呀！ # speak
# emote: wolf ♪
@wolf All the better to see you with! ｜ 这样才能更清楚地看见你呀！
# walk: hero 700
@hero Grandma, what a big mouth you have! ｜ 外婆，你的嘴巴好大呀！ # speak
# jump: wolf
# shake
@wolf All the better to… ｜ 这样才能……
# emote: hero !
# emote: pipi !
@hero That is not Grandma! ｜ 那不是外婆！
@hero It is the Big Bad Wolf! ｜ 是大灰狼！
@lulu Where is Grandma? ｜ 外婆在哪儿？
# walk: wolf 1330
# face: wolf left
# emote: wolf ♪
@wolf Ha ha! I locked her in the closet! ｜ 哈哈！我把她锁在衣柜里了！
@lulu Oh no! Grandma is in the ___! ｜ 糟糕！外婆被关在___里！ # word: closet, kitchen, garden ｜ 衣柜
# prop: lock 🔒 1710
# tap: lock Knock on the closet! ｜ 敲敲衣柜！
@grandma I am here! Help me, please! ｜ 我在这儿！请帮帮我！
# walk: wolf 1500
# face: wolf left
# emote: wolf 💢
@chief The wolf is dark. Fire beats dark. ｜ 大灰狼是暗属性的，火克暗，用炎爆弹！
@chief Take this word! It breaks his armor. ｜ 接住这句破甲古语！它能让敌人的防御变低。
# skill: s_break1
@chief When he howls, a very big hit comes next. ｜ 他嚎叫以后，下一回合会是很重的一击。
@chief He may call little wolves, too. ｜ 他还会叫小狼来帮忙。
@chief If he is too strong, go back and practice first. ｜ 要是打不过，就先回去多练练。
* [Let Grandma go! ｜ 放了外婆！]
  @hero Let Grandma go! ｜ 放了外婆！ # speak
* [I am not afraid of you! ｜ 我不怕你！]
  @hero I am not afraid of you! ｜ 我不怕你！ # speak
- # battle: b_boss # explore: grandma_door
-> DONE

=== ch5 ===
# stage: cottage_room
# place: pipi 170 right
# place: hero 330 right
# place: lulu 480 right
# place: grandma 1650 left
# enter: smith 800 left
@smith I heard a noise! Is everyone OK? ｜ 我听到动静了！大家都没事吧？
@smith Grandma, you are safe now! ｜ 外婆，您现在安全了！
# walk: grandma 1100
# emote: grandma ♥
@grandma Thank you, my dears! ｜ 谢谢你们，孩子们！
# walk: lulu 900
# prop: basket 🧺 760
# drag: basket grandma Give the basket to Grandma. ｜ 把篮子交给外婆。
@lulu Grandma! Here is your basket. ｜ 外婆！这是给你的篮子。
@lulu There is cake and milk in it! ｜ 里面有蛋糕和牛奶！
# unprop: basket
# jump: grandma
@grandma Yummy! I feel better already. ｜ 真好吃！我已经感觉好多了。
# jump: lulu
# emote: smith ♪
The pages light up. ｜ 书页一点一点亮了起来。
A red hood, green grass and a blue sky! ｜ 红色的帽子，绿色的草，蓝色的天空！
@chief The story is whole again. ｜ 故事又完整了。
@chief The End! ｜ 全书完！
# timing: flap pipi Flap! Help Pipi fly! ｜ 拍翅膀！帮皮皮飞起来！
# emote: pipi ♥
@pipi Tweet tweet! I think I flew a little! ｜ 啾啾！我刚才好像飞起来了一点点！
# walk: lulu 460
# emote: lulu ♥
@lulu Thank you, {hero}! You are my best friend. ｜ 谢谢你，{hero}！你是我最好的朋友。
勇者冒险日记 · 第一页：我帮小红帽讲完了她的故事。Stay on the path! ｜ 不要离开大路！
# clear # explore: grandma_room
# give: forge_stone 2
-> DONE

=== npc_chief ===
@chief Learn a word today. Say it again next week. ｜ 今天学会一个词，下周再说一遍。
@chief If you still know it after a month, it is really yours. ｜ 过了一个月还记得，这个词才真正属于你。
@chief I also have magic books. Points can buy them. ｜ 我这儿还有技能书，用学识积分就能换。
-> DONE

=== npc_lulu ===
@lulu {hero}! Do you want to walk with me today? ｜ {hero}！今天要一起去散步吗？
* [Yes! ｜ 好呀！]
  @lulu Great! But stay on the path! ｜ 太好啦！不过别离开大路哦！
* [I will review first. ｜ 我先去复习一下。]
  @lulu OK! Grandpa Book says review is the best magic. ｜ 嗯！书爷爷说复习是最厉害的魔法。
- -> DONE

=== npc_pipi ===
@pipi Tweet… Do you think I can fly one day? ｜ 啾……你说，我总有一天能飞吗？
* [Yes, you can! ｜ 一定能！]
  @hero Yes, you can! Let's practice together. ｜ 一定能！我们一起练习。
  @pipi Hee hee… thank you. ｜ 嘿嘿……谢谢你。
* [Start with a jump! ｜ 先从跳开始吧！]
  @hero Start with a jump! Jump! ｜ 先从跳开始吧！Jump！
  @pipi Jump! Tweet! ｜ Jump！啾！
- -> DONE

// 羁绊小剧场（GDD §10.8）：bond_<角色id>_<羁绊等级>，羁绊到了那一级，村子里这个角色头上冒 💬，点了就演一次。
=== bond_pipi_1 ===
# stage: village_green
# place: pipi 880 right
# enter: hero 520
# emote: pipi ♪
@pipi Tweet tweet! I want to fly today! ｜ 啾啾！我今天想学飞！
# jump: pipi
@hero Let's practice together! ｜ 我们一起练习吧！ # speak
# prop: feather 🪶 330
# emote: pipi 💧
@pipi But I am scared. A lucky feather can help me. ｜ 可是我有点怕。要是有一根幸运羽毛就好了。
# drag: feather pipi Give Pipi the feather. ｜ 把羽毛给皮皮。
@pipi Thank you! Now… one, two, three, jump! ｜ 谢谢你！那……一、二、三，跳！
# timing: flap pipi Flap your wings! ｜ 拍拍翅膀！
# jump: pipi
# emote: hero ♥
@pipi I flew! I really flew! ｜ 我飞起来了！我真的飞起来了！
@hero You can fly, Pipi! ｜ 你会飞了，皮皮！ # speak
# walk: pipi 640
@pipi This little star is for you. Keep it! ｜ 这颗小星星送给你，收好哦！
# give: memento_pipi_star 1
-> DONE

=== npc_smith ===
@smith I am the hunter, and I can make gear, too. ｜ 我是猎人，也会打铁。
@smith At level 10, I will teach you to make your gear stronger. ｜ 等你到了 10 级，我教你强化装备。
@smith If it fails, the gear breaks. A safe gem keeps it safe. ｜ 强化失败装备会碎掉，放一颗保护宝石就不怕了。
-> DONE

=== npc_grocer ===
@grocer Potions, magic water and safe gems. They are all here! ｜ 药水、魔力水、保护宝石，都在这儿啦。
-> DONE

=== npc_grandma ===
@grandma Come in, come in! Have some cake. ｜ 快进来，快进来！吃块蛋糕吧。
@grandma New words give the most points. ｜ 答对新古语，学识积分最多。
@grandma After three right answers a day, let a word rest until tomorrow. ｜ 同一个单词一天答对 3 次以后，就让它休息到明天吧。
-> DONE
