// One-time edit of common.xlsx for the random gear system (GDD §7.1, user request 2026-12-11):
//  - qualities: statMul 白 1, 绿 1.5, 蓝 2, 紫 2.5, 橙 3, 红 3.5 (each tier +0.5), 套装 2.75; affixes = the fewest
//    affixes of the colour, new column affixMax = the most (白 0–1 … 红 5–6, 套装 0);
//  - affixes: a 魔力 affix (mp_t1…t6, two thirds of 体力's numbers: 魔力 is worth 0.6 a point, 体力 0.4);
//  - affix_names (new sheet): 10 prefixes and 10 suffixes per attribute, one of each picked when an affix is rolled;
//  - config: the off-slot weight, the elite affix chance, the random base-stat shape; the old drop extra-affix chain
//    (dropAffixChance / dropAffixCapBase / dropAffixCapStep) goes, the affix count range replaces it.
// Safe to run twice. usage: node tools/content/patch-random-gear.mjs
import ExcelJS from 'exceljs';

const path = 'assets/content-src/common.xlsx', wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(path);
const head = ws => { const h = []; ws.getRow(1).eachCell((c, i) => { h[i] = String(c.value).trim(); }); return h; };
const colOf = (ws, name) => { const h = head(ws); let i = h.indexOf(name); if (i < 0) { i = h.length; ws.getRow(1).getCell(i).value = name; } return i; };

/* ---- qualities ---- */
const Q = { white: [1, 0, 1], green: [1.5, 1, 2], blue: [2, 2, 3], purple: [2.5, 3, 4], orange: [3, 4, 5], red: [3.5, 5, 6], set: [2.75, 0, 0] };
const qs = wb.getWorksheet('qualities'), qId = colOf(qs, 'id'), qMul = colOf(qs, 'statMul'), qMin = colOf(qs, 'affixes'), qMax = colOf(qs, 'affixMax');
qs.eachRow((r, n) => { const q = Q[r.getCell(qId).value]; if (n > 1 && q) { r.getCell(qMul).value = q[0]; r.getCell(qMin).value = q[1]; r.getCell(qMax).value = q[2]; } });

/* ---- 魔力 affix ---- */
const af = wb.getWorksheet('affixes'), ah = head(af), ac = k => ah.indexOf(k), hpRows = [], have = new Set();
af.eachRow((r, n) => { if (n === 1) return; const id = String(r.getCell(ac('id')).value); have.add(id); if (r.getCell(ac('attr')).value === 'hp') hpRows.push(r); });
for (const r of hpRows) {
  const id = String(r.getCell(ac('id')).value).replace(/^hp_/, 'mp_');
  if (have.has(id)) continue;
  const row = af.addRow([]), g = k => r.getCell(ac(k)).value, s = (k, v) => { row.getCell(ac(k)).value = v; };
  const r2 = v => Math.round(Number(v) * 2 / 3 * 100) / 100;
  s('id', id); s('attr', 'mp'); s('slots[]', 'head|body|hands|acc'); s('min', r2(g('min'))); s('max', r2(g('max')));
  s('weight', g('weight')); s('tier', g('tier')); s('levelMin', g('levelMin')); s('prefix', '聪慧的'); s('suffix', '·魔泉');
}

/* ---- affix names: 10 + 10 per attribute (the first pair is the affix table's own) ---- */
const NAMES = {
  def: ['稳稳的 坚固的 结实的 牢靠的 铁壁的 厚甲的 护身的 不倒的 硬邦邦的 盾卫的', '守护 铁壁 城墙 坚盾 龟甲 磐甲 堡垒 卫士 铠心 屏障'],
  hp: ['厚实的 健壮的 强壮的 长寿的 活力的 茁壮的 饱满的 精神的 耐打的 大块头的', '长青 生命 大树 灵芝 常春 熊心 长寿 活泉 青松 元气'],
  mp: ['聪慧的 蓝晶的 法力的 灵泉的 星海的 满满的 冥想的 清澈的 深蓝的 涌动的', '魔泉 蓝海 星湖 灵源 法潮 深泉 月池 冥思 水晶 法典'],
  spd: ['轻快的 敏捷的 飞快的 疾行的 迅捷的 风驰的 灵巧的 飞奔的 闪身的 小跑的', '迅风 飞燕 猎豹 流星 追风 飞鹿 疾电 快马 飞羚 旋风'],
  crit_rate: ['闪耀的 锐利的 精准的 致命的 刺眼的 鹰眼的 必中的 锋锐的 眼尖的 一击的', '锋芒 鹰眼 要害 利刃 猎手 准星 破绽 狼牙 剑心 瞄准'],
  crit_dmg: ['明亮的 狂暴的 沉重的 猛烈的 爆裂的 凶猛的 霸道的 重拳的 震天的 怒吼的', '星光 暴击 重锤 怒火 狮吼 巨力 崩山 猛击 霸王 裂地'],
  combo_rate: ['连连的 双击的 接连的 不停的 连环的 快手的 疾打的 节奏的 乱舞的 再来的', '连击 双子 连环 百裂 乱舞 快拳 追击 回旋 双刃 节拍'],
  counter_rate: ['机灵的 警觉的 反手的 回敬的 刺猬的 镜面的 还击的 灵猫的 敏感的 带刺的', '反击 刺猬 回马 镜盾 反弹 猫爪 荆棘 回敬 倒刺 警钟'],
  lifesteal: ['贪吃的 吸血的 饥饿的 回春的 蝙蝠的 汲取的 养分的 吸取的 蚊子的 补给的', '回春 蝙蝠 汲取 树根 水蛭 吸管 补给 藤蔓 复苏 饱餐'],
  pierce_rate: ['尖尖的 锥子的 破甲的 刺穿的 钻头的 利爪的 犀角的 尖锐的 穿刺的 啄木的', '破甲 钻头 犀角 锥心 利爪 啄木 开锁 针尖 破盾 穿山'],
  pierce_depth: ['深深的 透彻的 贯穿的 彻底的 深入的 钻心的 无阻的 直透的 穿墙的 透骨的', '穿石 贯日 透甲 深渊 直入 穿墙 无阻 透心 破壁 通天'],
  dmg_fire: ['暖焰的 火热的 燃烧的 炽热的 火红的 烈焰的 熔岩的 火花的 炎炎的 火苗的', '烈阳 火龙 熔岩 火凤 炎神 篝火 火山 焰心 火狐 朝霞'],
  dmg_water: ['清泉的 浪涌的 冰凉的 湛蓝的 水滴的 潮湿的 海浪的 漩涡的 雨点的 溪流的', '潮汐 海神 漩涡 冰河 雨林 深海 瀑布 溪流 海豚 冰泉'],
  dmg_thunder: ['闪电的 雷霆的 霹雳的 电光的 轰隆的 带电的 雷暴的 电火的 震雷的 炸响的', '雷鸣 雷神 电光 霹雳 雷云 闪击 电龙 轰雷 雷鹰 电弧'],
  dmg_wind: ['轻风的 狂风的 呼啸的 飓风的 风刃的 旋转的 飘飘的 风暴的 微风的 卷云的', '疾风 风神 龙卷 飓风 风刃 呼啸 风筝 苍鹰 云雀 风暴'],
  dmg_earth: ['坚石的 大地的 岩石的 山岳的 震地的 泥土的 巨石的 沙尘的 石头的 地裂的', '大地 山神 巨岩 地震 沙暴 石像 山岳 地龙 泰山 岩心'],
  dmg_light: ['晨光的 闪亮的 圣洁的 光辉的 日出的 耀眼的 金光的 星芒的 灿烂的 光明的', '曙光 日轮 圣光 金辉 白昼 光环 太阳 晨星 天使 极光'],
  dmg_dark: ['夜影的 幽暗的 黑夜的 影子的 深夜的 墨色的 月黑的 迷雾的 夜行的 暗影的', '月影 黑猫 夜枭 幽灵 暗夜 黑洞 蝠翼 墨影 夜幕 影刃'],
  res_fire: ['防火的 耐热的 隔热的 冰心的 凉爽的 不燃的 灭火的 冷静的 清凉的 雪花的', '冰心 雪人 冰屏 寒霜 清凉 防火 灭火 冰盾 雪山 霜甲'],
  res_water: ['防水的 不湿的 雨衣的 干爽的 避水的 油布的 鸭毛的 拒浪的 挡雨的 晒干的', '暖阳 雨伞 鸭羽 干燥 拒水 堤坝 雨衣 晴天 挡浪 沙洲'],
  res_thunder: ['绝缘的 避雷的 橡胶的 接地的 防电的 不麻的 静电的 稳当的 挡雷的 安全的', '避雷 橡胶 地线 稳压 挡电 安全 晴空 防雷 静心 铜针'],
  res_wind: ['挡风的 抗风的 稳重的 扎根的 站稳的 沉稳的 厚重的 防风的 压舱的 定海的', '磐石 扎根 老树 山壁 锚链 风墙 定海 石墩 压石 铁桩'],
  res_earth: ['轻盈的 飘浮的 悬空的 跳跃的 羽毛的 腾空的 轻飘飘的 浮云的 弹跳的 灵跃的', '飞羽 浮云 跳跳 蒲公英 腾空 轻燕 悬浮 蝴蝶 泡泡 飘叶'],
  res_light: ['遮光的 阴凉的 墨镜的 暗色的 挡光的 树荫的 遮阳的 防晒的 柔和的 背光的', '树荫 墨镜 遮阳 阴凉 斗笠 帘幕 伞盖 云遮 柔光 暗房'],
  res_dark: ['明亮的 点灯的 无畏的 不怕黑的 驱暗的 照明的 发光的 萤火的 灯笼的 烛光的', '灯火 萤火 灯笼 烛台 火把 亮星 驱影 明灯 破晓 夜明'],
  res_all: ['安心的 全能的 万全的 周全的 坚定的 不怕的 无忧的 平安的 勇敢的 护佑的', '勇气 平安 万全 护佑 福星 百炼 无畏 金钟 祝福 安康'],
  exp_bonus: ['好学的 聪明的 勤奋的 博学的 用功的 求知的 爱读书的 机智的 思考的 进步的', '智慧 学者 书虫 博士 猫头鹰 灯塔 进步 学堂 百科 求知'],
  gold_bonus: ['幸运的 富有的 发财的 闪金的 招财的 宝藏的 金灿灿的 存钱的 好运的 聚宝的', '金币 招财猫 宝箱 金库 财神 聚宝盆 金矿 元宝 好运 钱袋'],
  splash_rate: ['飞溅的 喷涌的 四散的 扩散的 炸开的 波及的 泼洒的 弹射的 开花的 散射的', '浪花 烟花 喷泉 散弹 水花 花雨 爆竹 流萤 星雨 泼墨'],
  splash_dmg: ['四溅的 横扫的 扫荡的 波浪的 冲击的 席卷的 回荡的 荡漾的 辐射的 余震的', '涟漪 横扫 冲击 余波 风浪 回响 震波 扫尾 荡漾 潮涌'],
  streak_dmg: ['专心的 认真的 不走神的 一心的 连对的 全神的 稳答的 细心的 用心的 心算的', '连对 专注 满分 全对 学霸 心算 一百分 小红花 金星 奖状'],
  spell_crit_rate: ['灵光的 慧眼的 顿悟的 灵感的 机敏的 点金的 洞察的 灵犀的 天才的 闪念的', '慧眼 灵感 顿悟 星眼 灵犀 天机 洞察 神来 点睛 灵光'],
  spell_crit_dmg: ['璀璨的 绚烂的 华丽的 辉煌的 夺目的 壮丽的 极光的 宝石的 星爆的 绽放的', '星辉 极光 星爆 流光 华彩 宝光 绽放 辉煌 彩虹 天穹'],
  spell_combo_rate: ['回响的 吟唱的 二重的 复诵的 回声的 叠咒的 连咒的 循环的 共鸣的 和声的', '咏唱 回声 共鸣 复诵 和弦 双咒 轮唱 叠音 余音 重唱'],
  pen_fire: ['穿火的 透火的 焚透的 燎原的 烧穿的 火钻的 熔穿的 火针的 焰透的 火矢的', '火隙 燎原 焚心 火钻 焰矢 熔穿 火针 灼穿 炎锥 烧透'],
  pen_water: ['穿水的 透水的 渗透的 滴穿的 水钻的 浸透的 洪流的 水刃的 冲穿的 水针的', '水隙 滴穿 渗透 水钻 洪流 水刃 浸润 穿浪 水针 冲刷'],
  pen_thunder: ['穿雷的 透雷的 电穿的 雷针的 贯电的 电钻的 雷矢的 雷透的 导电的 电锥的', '雷隙 电钻 雷针 贯电 雷矢 电锥 导雷 穿云 电穿 雷透'],
  pen_wind: ['穿风的 透风的 风钻的 破风的 风矢的 风锥的 切风的 风针的 裂风的 钻风的', '风隙 破风 风钻 风矢 切风 风锥 裂风 穿林 风针 钻隙'],
  pen_earth: ['穿土的 透土的 钻地的 破岩的 碎石的 凿穿的 地钻的 岩锥的 掘地的 开山的', '土隙 钻地 破岩 凿石 掘金 开山 岩锥 地钻 碎石 穿岩'],
  pen_light: ['穿光的 透光的 折光的 光针的 光矢的 棱镜的 透明的 光钻的 映透的 射线的', '光隙 棱镜 光矢 光针 射线 折光 光钻 透亮 光锥 穿日'],
  pen_dark: ['穿暗的 透暗的 破影的 夜穿的 影针的 影钻的 暗矢的 驱夜的 穿夜的 照影的', '暗隙 破影 影针 穿夜 暗矢 影钻 夜透 驱暗 照影 穿幕'],
  patk: ['有力的 勇猛的 铁拳的 重击的 威猛的 大力的 刚强的 战士的 虎虎的 猛冲的', '力量 猛虎 巨人 铁拳 战神 蛮牛 狮王 勇士 金刚 猛犸'],
  matk: ['灵动的 神秘的 魔法的 奇妙的 咒语的 星辰的 法师的 奥秘的 闪烁的 智者的', '魔力 星辰 奥秘 法师 咒语 魔方 水晶球 贤者 秘法 魔杖'],
};
for (const [attr, [p, s]] of Object.entries(NAMES)) {
  const pre = p.split(' '), suf = s.split(' ');
  if (pre.length !== 10 || suf.length !== 10 || new Set(pre).size !== 10 || new Set(suf).size !== 10) throw new Error(`${attr}: need 10 different prefixes and suffixes`);
}
if (wb.getWorksheet('affix_names')) wb.removeWorksheet(wb.getWorksheet('affix_names').id);
const an = wb.addWorksheet('affix_names');
an.addRow(['attr', 'prefixes[]', 'suffixes[]']);
for (const [attr, [p, s]] of Object.entries(NAMES)) an.addRow([attr, p.split(' ').join('|'), s.split(' ').map(x => '·' + x).join('|')]);

/* ---- config ---- */
const cf = wb.getWorksheet('config'), ch = head(cf), kc = ch.indexOf('key'), vc = ch.indexOf('value');
const drop = new Set(['dropAffixChance', 'dropAffixCapBase', 'dropAffixCapStep']), gone = [];
cf.eachRow((r, n) => { if (n > 1 && drop.has(String(r.getCell(kc).value))) gone.push(n); });
for (const n of gone.reverse()) cf.spliceRows(n, 1);
const SET = {
  affixOffSlotWeight: 0.35,
  affixEliteChance: 0.05,
  affixEliteFrom: 'purple',
  equipShapeCut: '[0.15,0.4]',
  equipShapeSecondChance: 0.5,
  equipShapeWeights: '{"hp":0.4,"mp":0.6,"patk":4,"matk":4,"def":3,"spd":12}',
};
const rowOf = {};
cf.eachRow((r, n) => { if (n > 1) rowOf[String(r.getCell(kc).value)] = r; });
for (const [k, v] of Object.entries(SET)) {
  const r = rowOf[k] ?? cf.addRow([]);
  r.getCell(kc).value = k; r.getCell(vc).value = v;
}

await wb.xlsx.writeFile(path);
console.log('qualities, 魔力 affix, affix_names (10 + 10 each), config: done');
