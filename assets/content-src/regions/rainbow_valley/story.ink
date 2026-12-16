// 原创故事 · 偷走颜色的小狐狸
VAR hero = "勇者"
VAR song = 0
VAR trust = false

=== rv1 ===
# stage: village
# place: rv_lulu 940 left
# enter: hero 480
A letter lands on your nose. There is a tiny paw print on it. ｜ 一封信落在你鼻尖上，信封上还有一个小爪印。
# prop: letter ✉️ 700
# tap: letter Open the letter. ｜ 打开信封。
@rv_lulu Help! Our colors are gone! ｜ 救命！我们的颜色消失了！
@hero Even the sun is gray. ｜ 连太阳都灰了。
@rv_lulu I painted seven doors yesterday. Now I cannot find my own house! ｜ 昨天我给七扇门刷了漆。现在我连自己家都找不到了！
# enter: rv_otto 1160 right
@rv_otto Seven stones are missing from the rainbow box. ｜ 彩虹盒里的七颗宝石不见了。
@rv_lulu I saw a little fox carry the box away. ｜ 我看见一只小狐狸叼走了盒子。
# place: rv_ash 1370 left
# emote: rv_ash !
@rv_ash Stay back! It bites! ｜ 别过来！它会咬人！
# exit: rv_ash right fast
@hero A box that bites? ｜ 会咬人的盒子？
# enter: rv_dust 1210 right
# timing: dodge rv_dust hero Jump! ｜ 跳开！
# shake
A ball of dust snaps its teeth. Click! Click! ｜ 一团灰尘张嘴咬了两下。咔哒！咔哒！
@hero Look out! ｜ 小心！ # speak
# battle: rv_b1 # explore: rv_lane
-> DONE

=== rv2 ===
# stage: forest
# place: hero 450 right
# place: rv_lulu 940 left
# prop: fruit 🍎 705
The paw prints smell like apple juice. ｜ 这串脚印闻起来有苹果汁的味道。
@rv_lulu Which apples are ripe? I cannot see any red. ｜ 哪些苹果熟了？我一点红色都看不到。
# enter: rv_ash 1200 right
# emote: rv_lulu ?
@rv_lulu A fox! Did you take our box? ｜ 狐狸！是你叼走了我们的盒子吗？
# emote: rv_ash 💧
@rv_ash I... I just want to help. ｜ 我……我只是想帮忙。
@rv_ash Try the one by your foot. It smells sweet. ｜ 试试脚边那颗，闻起来很甜。
# drag: fruit rv_lulu Give Lulu the apple. ｜ 把苹果交给露露。
# emote: rv_lulu ♥
@rv_lulu Crunch! You were right! ｜ 咔嚓！你说对了！
# enter: rv_apple 1450 right
A red stone shines inside a big ball of jelly. ｜ 一颗红宝石在大果冻肚子里发光。
@rv_ash Is that red? Does it sound like a little bell? ｜ 那就是红色吗？听起来像小铃铛吗？
@rv_lulu Give us our colors back! ｜ 把颜色还给我们！
# checkpoint
@hero The jelly is rolling toward the little rabbits! ｜ 果冻正朝小兔子们滚去！
* [Chase the fox! ｜ 追狐狸！]
  # fail: 小兔子还在路中间。先拦住果冻，救下它们吧！
  -> DONE
* [Stop the jelly! ｜ 拦住果冻！]
  # walk: hero 1050
  @hero Get behind me! ｜ 躲到我身后！ # speak
- # battle: rv_b2
-> DONE

=== rv3 ===
# stage: flowers
# place: hero 450 right
# place: rv_lulu 760 right
# place: rv_ash 1100 left
Red roofs! Red apples! One stone is safe. ｜ 红屋顶！红苹果！第一颗宝石找回来了。
@rv_lulu You tied a string around every ripe apple. Was that you, Ash? ｜ 每颗熟苹果上都系了绳子。灰灰，是你系的吗？
@rv_ash One knot means sweet. Two means sour. ｜ 一个结是甜的，两个结是酸的。
# prop: seed 🌻 920
# tap: seed Touch the sunflower. ｜ 摸摸向日葵。
@rv_ash Please shine. I want to see yellow. ｜ 求求你，亮起来吧。我想看看黄色。
# shake
The flower opens like a little sun. ｜ 花朵像小太阳一样绽开了。
@rv_lulu How beautiful! ｜ 真漂亮！
@rv_ash It looks the same to me. ｜ 在我看来，还是一样的。
# enter: rv_sun 1360 right
The bees fly away. The little sun has teeth! ｜ 蜜蜂四散飞走。小太阳竟然长着尖牙！
# battle: rv_b3 # explore: rv_field
-> DONE

=== rv4 ===
# stage: lake
# place: hero 490 right
# place: rv_ash 790 right
# place: rv_blue 1060 left
With yellow back, the sun is warm again. But the lake is quiet. ｜ 黄色回来了，阳光暖洋洋的。镜湖却静悄悄。
@rv_blue My feathers are gray. Who would listen to me now? ｜ 我的羽毛灰扑扑的。现在谁还愿意听我唱歌呢？
# prop: crumbs 🍞 640
# drag: crumbs rv_blue Give Blue some bread. ｜ 给蓝羽鸟一些面包。
@rv_blue Who leaves bread on my rock every night? ｜ 是谁每晚把面包放在我的石头上？
@rv_ash It is me. I like your songs. ｜ 是我。我喜欢你的歌。
# emote: rv_ash ♥
@hero What shall we do? ｜ 我们能做些什么呢？
* [Your song is beautiful. ｜ 你的歌声一直都很好听。]
  ~ song = 1
  @rv_blue Then I will sing the first note. ｜ 那我来唱第一个音。
* [Let's find your color together. ｜ 我们一起找回你的颜色吧。]
  ~ song = 2
  @rv_blue Follow my song to the water. ｜ 跟着我的歌声到水边来。
* [You are our friend. ｜ 你永远是我们的朋友。]
  ~ song = 3
  @rv_blue Will you sing with me? ｜ 你愿意陪我一起唱吗？
- # emote: rv_blue ♪
  @hero La, la, la! ｜ 啦，啦，啦！ # speak
  # enter: rv_lake 1400 right
  A blue stone rises out of the lake. A water spirit grabs it! ｜ 蓝宝石从湖里升起。水灵一把抓住了它！
# battle: rv_b4
-> DONE

=== rv5 ===
# stage: cottage
# place: hero 530 right
# place: rv_otto 1020 left
# place: rv_lulu 1280 left
Blue sings all the way home. Ash is gone. ｜ 蓝羽鸟一路唱着歌回家了。灰灰却不见了。
# prop: diary 📖 800
@rv_otto You found Ash's little book! ｜ 你们找到了灰灰的小册子！
# tap: diary Open the little book. ｜ 打开小册子。
There are seven gray lines on the page. Each line has a different knot. ｜ 纸上缝着七条灰线，每条线打了不同的结。
@rv_otto Ash has never seen colors. He knows every knot by touch. ｜ 灰灰从小就看不见颜色。他用爪子一摸就知道是哪个结。
@rv_lulu Listen to what he wrote. ｜ 听听他写了什么。
I want to see the rainbow. Just once. ｜ 我想看见彩虹。哪怕只有一次。
They say the seven stones can make one wish come true. ｜ 听说七颗宝石能实现一个愿望。
I took the box. When I opened it, black smoke came out. ｜ 我拿走了盒子。一打开，黑烟就跑出来了。
I tried to catch it. It bit my paw. ｜ 我想抓住它。它咬伤了我的爪子。
# emote: rv_lulu 💧
@rv_lulu He was trying to warn us. ｜ 原来他一直想提醒我们。
A fresh green leaf falls out of the book. ｜ 一片新鲜的绿叶从册子里飘了出来。
@hero Let's find Ash. ｜ 我们去找灰灰。 # speak
# explore: rv_book
-> DONE

=== rv6 ===
# stage: maze
# place: hero 400 right
# place: rv_ash 890 left
# place: rv_thorn 1430 left
Ash stands between a wall of thorns and three baby rabbits. ｜ 灰灰挡在一堵荆棘墙和三只小兔子之间。
@rv_ash Run! It is dangerous! ｜ 快跑！这里危险！
# prop: cloth 🩹 640
# drag: cloth rv_ash Help Ash with his paw. ｜ 帮灰灰包扎爪子。
@rv_ash I am sorry. I took the stones. ｜ 对不起。是我拿了宝石。
@rv_ash Can I still help? ｜ 我还能帮忙吗？
@hero It's OK. You were brave. ｜ 没关系。你说出来了，很勇敢。 # speak
# emote: rv_ash ♥
* [Show me the way. ｜ 请你带路。]
  ~ trust = true
  @rv_ash Feel this string. One knot means turn left. ｜ 摸摸这根绳。一个结就往左转。
* [Keep the rabbits safe. ｜ 帮我保护小兔子。]
  @rv_ash Come under my tail, little ones. ｜ 小家伙们，躲到我尾巴下面。
- # walk: hero 1070
  @hero Let's fix it together! ｜ 我们一起解决吧！ # speak
  # emote: rv_ash ♥
  @rv_ash I will guard you! ｜ 我来守护你！
  @rv_ash Answer well, and my fire will keep you safe! ｜ 你们答对题，我的狐火就会保护你们！
# battle: rv_b6
-> DONE

=== rv7 ===
# stage: summit
# place: hero 460 right
# place: rv_lulu 760 right
# place: rv_ash 1070 left
Green leaves cover the path. Four stones ring in the box. ｜ 绿叶铺满小路。盒里有四颗宝石叮当作响。
@rv_lulu Three more! Orange, indigo and purple. ｜ 还差三颗！橙色、靛色和紫色。
{ trust:
  @rv_ash One knot. Turn left! ｜ 一个结。往左转！
- else:
  @rv_ash The rabbits are safe. They found this path! ｜ 小兔子们安全了。这条路还是它们找到的！
}
# prop: knot 🪢 880
# tap: knot Touch the knot. ｜ 摸一摸绳结。
@rv_ash Listen. The first sound comes from the orange rocks. ｜ 听。第一声从橙色岩石里传来。
The second comes from a moth in a dark cave. ｜ 第二声来自幽暗洞穴里的一只飞蛾。
The last comes from the biggest purple flower. ｜ 最后一声来自最大的紫花。
# shake
@hero Three sounds. Three guards. Stay close! ｜ 三种声音，三个守卫。跟紧我！
# battle: rv_b7 # explore: rv_gate
-> DONE

=== rv8 ===
# stage: temple
# place: hero 390 right
# place: rv_ash 780 right
# place: rv_voice 1280 left
Seven stones. Seven notes. The door opens. ｜ 七颗宝石，七个音符。大门开了。
# emote: rv_voice !
@rv_voice Give me the stones, Ash. I can show you a rainbow. ｜ 把宝石给我，灰灰。我能让你看见彩虹。
# prop: arc 🌈 1010
# tap: arc Touch the rainbow. ｜ 触碰彩虹。
For one moment, Ash sees seven bright colors. ｜ 有那么一瞬，灰灰看见了七种明亮的颜色。
@rv_ash Is that a rainbow? ｜ 那就是彩虹吗？
@rv_voice You can keep it forever. Everyone else will see only gray. ｜ 你能永远看见它。其他人只能看见灰色。
# emote: rv_ash 💧
@rv_ash I want to see it again. I really do. ｜ 我想再看一次。真的好想。
# wait: 0.5
@rv_ash But the colors belong to everyone. ｜ 可是颜色属于大家。
# prop: stones 💎 690
# drag: stones hero Give the stones to your friend. ｜ 把宝石交给你的朋友。
@rv_ash Here, {hero}. Let everyone have their colors back. ｜ 给你，{hero}。把颜色还给大家吧。
# shake
@rv_voice Then I will swallow them all! ｜ 那我就把它们全吞掉！
@hero We stand together! ｜ 我们并肩作战！ # speak
# battle: rv_b8 # explore: rv_song
-> DONE

=== rv9 ===
# stage: hill
# place: hero 400 right
# place: rv_ash 800 left
# place: rv_lulu 1060 left
# place: rv_blue 1260 left
# place: rv_otto 1480 left
The smoke lifts. A rainbow stretches from the lake to the hill. ｜ 黑雾散去。一道彩虹从镜湖一直伸到山坡上。
@rv_ash I see gray again. Will you tell me what it looks like? ｜ 我又只看得到灰色了。你们愿意讲给我听吗？
# prop: apple 🍎 650
# drag: apple rv_ash Give Ash a red apple. ｜ 送灰灰一个红苹果。
@rv_lulu Red is sweet. ｜ 红色是甜甜的。
# emote: rv_blue ♪
@rv_blue Blue is cool. ｜ 蓝色是凉凉的。
@rv_otto Yellow is warm. ｜ 黄色是暖暖的。
{
- song == 1:
  @rv_blue You gave me my first note. Here are seven for you. ｜ 你帮我唱出了第一个音。现在我送给你们七个音。
- song == 2:
  @rv_blue We found my color together. Now let us share it. ｜ 我们一起找回了我的颜色。现在一起分享吧。
- else:
  @rv_blue Come on, friends. Sing with me again! ｜ 来吧，朋友们。再陪我唱一次！
}
# emote: rv_ash ♥
@hero Friendship is colorful. ｜ 友谊是五彩缤纷的。 # speak
Ash ties seven knots on a string and hangs a little bell on it. ｜ 灰灰在绳子上打了七个结，又挂上一只小铃铛。
@rv_ash I know what a rainbow feels like now. ｜ 我知道彩虹摸起来是什么感觉了。
# prop: bell 🔔 590
# tap: bell Ring the bell. ｜ 摇响铃铛。
His tail glows in seven colors. The bell rings seven times. ｜ 他的尾巴亮起七彩的光。铃铛响了七次。
@rv_ash This is for you, Rainbow Guardian. Can I come with you? ｜ 送给你，彩虹守护者。我能跟你一起去冒险吗？
@hero Of course, Ash. ｜ 当然可以，灰灰。
We can share colors in many ways. ｜ 颜色可以用很多种方式分享。
# equip: rv_bell # clear
-> DONE

=== talk_rv_ash ===
@rv_ash Close your eyes. Can you hear the colors? ｜ 闭上眼睛。你能听到颜色吗？
-> DONE
=== talk_rv_lulu ===
@rv_lulu My door has a bell now. I can find it in the dark! ｜ 我给门挂上铃铛了。天黑也能找到家！
-> DONE
=== talk_rv_blue ===
@rv_blue One note for you and one for me. ｜ 你一个音，我一个音。
-> DONE
=== talk_rv_otto ===
@rv_otto A wish can change as you grow. ｜ 长大了，愿望也会变。
-> DONE
