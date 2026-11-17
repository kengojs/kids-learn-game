// Story and dialogue for unit 1. Each knot is one story/dialog step (named in the steps sheet).
// Line tags:   # zh: 中文字幕   # art: 表情（会换成插画）   # walk: 🦆 🏡（走路动画）
// Speaker:     "FARMER: text" is spoken with the farmer voice; plain lines use the narrator.
// Dialogue:    the right answer carries #ok inside the brackets: * [It's a pig. #ok]; wrong answers just shake, so they need no branch.

=== intro ===
This is Milo. Milo is on a farm. # art: 🦊🌾 # zh: 这是小狐狸 Milo，他来到了农场。
-> DONE

=== barn ===
Listen! Who is in the barn? # art: 🦊👂 # zh: 听！谷仓里是谁在叫？
-> DONE

=== sleeping ===
Shh! The animals are sleeping. # art: 😴🌙 # zh: 嘘！小动物们睡着了。拼出名字就能叫醒它们。
-> DONE

=== tell_friends ===
Milo wants to tell his friends. # art: 🦊👋 # zh: Milo 想把看到的告诉朋友们。
-> DONE

=== farmer_question ===
The farmer has a question for Milo. # art: 👨‍🌾❓ # zh: 农场主人有问题要问 Milo，你来帮他回答。
-> DONE

=== farmer_quiz ===
FARMER: What's this? # art: 🐷
* [It's a cat.]
* [It's a pig. #ok]
* [It's a duck.]
- FARMER: Is it a cow? # art: 🐶
* [Yes, it's a cow.]
* [No, it's a dog. #ok]
- FARMER: What's this? # art: 🦆
* [It's a duck. #ok]
* [It's a cow.]
* [It's a dog.]
- -> DONE

=== duck_home ===
The duck is home. Thank you, Milo! # walk: 🦆 🏡 # zh: 小鸭子回家了。谢谢你，Milo！
-> DONE
