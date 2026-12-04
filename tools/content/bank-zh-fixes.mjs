// Hand-checked Chinese meanings for the primary-school bands (p1–p3) of the ECDICT import (GDD §4.7).
// ECDICT's most-used part of speech often picks a noun or rare sense (give → 弹性, still → 蒸馏室); a child needs the
// common sense. import-bank.mjs applies this table when it writes bank-ecdict.xlsx, and patch-bank-zh.mjs applies it
// to the existing xlsx. Key: English word → [zh, pos].
export const BANK_ZH_FIX = {
  give: ["给", "v"], right: ["对的；右边", "adj"], high: ["高的", "adj"], low: ["低的", "adj"],
  natural: ["自然的", "adj"], still: ["仍然；还", "adv"], kid: ["小孩", "n"], start: ["开始", "v"],
  carry: ["搬；携带", "v"], keep: ["保持；留着", "v"], leave: ["离开", "v"], fine: ["好的；晴朗的", "adj"],
  special: ["特别的", "adj"], medical: ["医疗的", "adj"], good: ["好的", "adj"], old: ["老的；旧的", "adj"],
  mean: ["意思是", "v"], even: ["甚至", "adv"], well: ["好；很好地", "adv"], lot: ["许多", "n"],
  save: ["救；节省", "v"], film: ["电影", "n"], seem: ["好像；似乎", "v"], behind: ["在…后面", "prep"],
  serve: ["服务；端上（饭菜）", "v"], industry: ["工业；行业", "n"], ready: ["准备好的", "adj"], produce: ["生产", "v"],
  lead: ["带领", "v"], meet: ["遇见；见面", "v"], set: ["一套；放置", "n"], sense: ["感觉", "n"],
  raise: ["举起", "v"], along: ["沿着", "prep"], around: ["在…周围", "prep"], race: ["赛跑；比赛", "n"],
  watch: ["观看；手表", "v"], pay: ["付钱", "v"], offer: ["提供", "v"], make: ["做；制作", "v"],
  come: ["来", "v"], look: ["看", "v"], find: ["找到；发现", "v"], thing: ["东西；事情", "n"],
  use: ["用；使用", "v"], call: ["打电话；叫", "v"], try: ["试；尝试", "v"], need: ["需要", "v"],
  own: ["自己的", "adj"], talk: ["说话；交谈", "v"], turn: ["转动；轮到", "v"], show: ["展示；给…看", "v"],
  move: ["移动；搬家", "v"], hold: ["拿着；握住", "v"], stand: ["站", "v"], stop: ["停止", "v"],
  open: ["打开", "v"], wait: ["等待", "v"], stay: ["待；停留", "v"], fall: ["落下；摔倒", "v"],
  cut: ["切；剪", "v"], reach: ["到达；够到", "v"], care: ["关心；照顾", "v"], pass: ["经过；传递", "v"],
  return: ["回来；归还", "v"], drive: ["开车", "v"], break: ["打破；休息", "v"], thank: ["感谢", "v"],
  pick: ["挑选；摘", "v"], wear: ["穿；戴", "v"], hit: ["打；击中", "v"], cover: ["盖；覆盖", "v"],
  catch: ["接住；抓住", "v"], close: ["关上", "v"], fight: ["打架", "v"], drop: ["掉下；滴", "v"],
  push: ["推", "v"], share: ["分享", "v"], rise: ["升起", "v"], lie: ["说谎；躺", "v"],
  wonder: ["想知道；奇迹", "v"], change: ["改变；变化", "v"], next: ["下一个的", "adj"], enough: ["足够的", "adj"],
  whole: ["整个的", "adj"], full: ["满的；饱的", "adj"], up: ["向上", "adv"], out: ["出去；在外面", "adv"],
  down: ["向下", "adv"], back: ["回来；向后", "adv"], off: ["离开；关掉", "adv"], through: ["穿过；通过", "prep"],
  first: ["第一；首先", "num"], second: ["第二；秒", "num"], hundred: ["一百", "num"], little: ["小的；一点", "adj"],
  nothing: ["没有什么", "pron"], really: ["真的；确实", "adv"], great: ["很棒的；伟大的", "adj"], away: ["离开；在远处", "adv"],
  lose: ["丢失；输掉", "v"], minute: ["分钟", "n"], information: ["信息", "n"], sure: ["确定的；当然", "adj"],
  party: ["聚会", "n"], grow: ["生长；种植", "v"], able: ["能够…的", "adj"], everything: ["一切；所有事情", "pron"],
  hard: ["硬的；难的", "adj"], field: ["田地；场地", "n"], free: ["自由的；空闲的", "adj"], space: ["空间；太空", "n"],
  form: ["形式；表格", "n"], couple: ["一对；几个", "n"], practice: ["练习", "n"], test: ["测试；考试", "n"],
  step: ["步；脚步", "n"], term: ["学期", "n"], single: ["单个的", "adj"], floor: ["地板；楼层", "n"],
  throw: ["扔；投", "v"], order: ["顺序；点（菜）", "n"], color: ["颜色", "n"], list: ["清单；名单", "n"],
  trade: ["交换；贸易", "n"], weather: ["天气", "n"], game: ["游戏；比赛", "n"], word: ["单词；话", "n"],
  line: ["线；行", "n"], build: ["建造", "v"], common: ["常见的", "adj"], director: ["导演；主任", "n"],
  cost: ["花费", "n"], end: ["结尾；结束", "n"],
};
// examples whose sentence used the old, wrong sense: replaced with simple original sentences
export const BANK_EX_FIX = {
  well: ['I can swim well.', '我游泳游得很好。'],
  set: ['I have a set of new pens.', '我有一套新钢笔。'],
  right: ['You are right.', '你是对的。'],
  carry: ['Can you carry this box?', '你能搬这个箱子吗？'],
  raise: ['Raise your hand.', '举起你的手。'],
};
