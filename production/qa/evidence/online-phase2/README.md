# 第二期「服务器算结果」端到端验收 — 2026-11-25

客户端 http://[::1]:5183 （feat/server-act），服务器 8789（dist-server，SMS_PROVIDER=dev，无 DEV_CHEATS），测试号 13900003333。

| 步骤 | 结果 |
|---|---|
| 登录、建角色、签到 | profile.create / checkin.claim 200，+50 金币 |
| 伪造 PUT（金币 999999、等级 50） | 服务器丢弃，数值不变 |
| debug.grant | 422 not_dev |
| 看故事后刷新 | 章节进度保留，按钮变「挑战」 |
| battle.start → learn.answer → battle.finish | 票据 roster=[angry_bunny]；结算 +31 金币、+50 经验、药水×2、首胜、章节推进到第 2 章（01、02、03 图） |
| shop.buy 药水、木剑 | 200，金币 131→41 |
| forge.enhance 在冒险 Lv1 | 拒绝「冒险等级 10 级开放强化」 |
| egg.hatch 没答够题 | 拒绝 bad_hatch「要连续答对 5 道题」 |
| （测试库里把等级改 10、加蛋和强化石后）forge.enhance | 成功，+1，金币 −60，强化石 −1 |
| 答对 5 题后 egg.hatch | 孵出火花狐 |
| 每步后刷新 | 胜场、药水、木剑 +1、宠物、金币全部从服务器取回 |

战斗后半段与商店 / 强化 / 孵蛋是在同一页面里通过游戏自己的 `act()`（同一个上传队列）调用的：当时 Claude 窗口不在前台，页面每秒只跑 2 帧，画面走不动。
BattleEnd 结算画面请用户实际打一场确认。
