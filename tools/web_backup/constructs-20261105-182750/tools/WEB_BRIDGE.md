# 动态游戏、本地文件和 Claude Code

## 入口与来源

在项目根运行 `python -X utf8 tools/web_bridge.py serve`。默认端口 0，由系统分配空闲端口；终端与 runtime/web/server.json 给出 URL。可用 `--port 50675` 指定空闲端口，已有服务不会被抢占。`--root 路径` 仅用于隔离副本。当前机器 Python 为 S:/anaconda3/python.exe。

服务只绑定 127.0.0.1。前端 web-client 来自 D:/web 的逐文件复制；原版 main.js/game.js 仍保留作为来源，campaign.js 接替演示规则控制器，shell.js 取自原版页面，scene.js 在原版基础上适配真实单位和地图。Three.js 文件从现有 node_modules 复制到 vendor，许可证保留。不需要安装依赖或构建，不访问网络字体/模型/CDN。旧 web/ 已停用，不删除。

## 谁负责什么

网页负责常规游戏操作与展示；dynamic_game.py 是本地权威规则入口，复用 web_bridge、web_rules、web_store 和 dice_engine。玩家确认后直接执行，**不经过 AI 逐条审批**。NPC 根据角色声明的 aggressive_nearest/guard_position 策略逐动作执行；攻击玩家先保存 pending_attack 等待本次防御选择。AI 负责世界语义、动机、未实现效果及扩展真实代码。

每次动作同时事务保存骰点、动作数、角色 Markdown、回执与日志。幂等 ID 相同返回原结果；同 ID 不同内容拒绝。NPC 每次仅执行一个已保存动作，暂停确认后不投骰/移动/推进；动画仅播放已保存结果，不驱动规则。页面关闭后 NPC 若未暂停仍按游戏规则推进；想停止游戏须先点击暂停。

## 保存与热更新

| 位置 | 权威与恢复 |
|---|---|
| 浏览器 localStorage `trpg_dynamic_v2_项目与玩家scope` | 草稿、选择、视角、背包开关、待发送信封；仅限本浏览器和 origin（含端口）。未确认草稿不改变项目。损坏原文尽量另存 recovery 键。存储满时拒绝新发送，避免丢失操作 ID。 |
| runtime/web/state.json、receipts、transaction.json | 正式场景、先攻、游标、NPC暂停/防御、事件回执。事务先落盘，崩溃恢复重放文件写入，不重新投骰。 |
| 角色 Markdown、logs/combat、logs/system、saves | 正式角色数值与可追踪日志，保留无关正文/YAML；并发版本不符拒绝覆盖。 |
| runtime/web/inbox | 仅可选 AI 便条/特殊物品申请，不是已执行游戏动作。 |
| runtime/web/handoffs | 战斗结束结果，等待 AI 继续当前剧情；不自动发放未知掉落。 |

独立 boot.js 监测前端源文件哈希，稳定两次后重载，页面离开时保存草稿；游戏模块若暂时语法错误，保留存档并等待下一次修复自动重载。卡片文件变化自动接纳最新数值，保留动作与位置，暂停 NPC；已打开的卡片/背包更新。核心 Python 服务代码修改后需停服务并按同一端口重启；已保存动作和离线待发送 ID 可以继续。game_extensions.py 能力代码每次能力动作读取，不需要重启。

并发依靠 OS 文件锁 + SHA256 校验 + 持久写入日志。AI 直接编辑文件仍应先暂停；不协作写入者与事务之间发生冲突时保留现场、拒绝覆盖。文件路径解析后必须在项目内，拒绝目录逃逸/符号链接跳出。网页仅提供明确的静态资源，不提供任意 Markdown/配置下载。

## 普通操作

- 地图：选移动→点目标格预览→确认；可分段移动。范围、占位、地形消耗由服务校验。拖右键平移，滚轮缩放，Q/E旋转。
- 攻击：使用当前实际手持武器决定近战/手枪/步枪射程；目标检查、掩体、伤害和弹药由服务器执行。每次敌方攻击玩家可选闪避/硬扛；格挡差值尚未明确，当前不显示格挡按钮，需扩展后启用。
- 背包：打开后选实际装备。收纳不消耗副行动；拔出消耗副行动。已耗尽副行动时可在该装备上选择主行动代用，不提供无上下文的主副换位预设。
- 换弹：选择具体弹匣，副行动战术换弹或主行动紧急换弹；换出的弹匣原余弹写回同一备用槽，不自动装满。magazines 缺失时要求补齐真实余弹，不能由 spare_mags 推测。
- 物品：显示 Markdown 表格的数量/重量/备注和 STR×5 上限；丢弃落入场景地面记录，可从背包“附近地面”拾回已有物品行，绷带可止血；其他使用效果由卡片 web_items 明确后直接执行。没有效果就不猜测扣物品。交易语义仍在 AI 对话处理。
- NPC：nearest 和 guard 自动执行；未知策略/未实现效果暂停并给出原因。每次已保存动作后可暂停；继续准确接回未完成游标。
- 战斗：DM 根据剧情 scene→start 绑定真实单位并投一次先攻，之后网页执行。敌方全部失能自动结算 victory；己方全部失能结算 defeat；已配置 rules.exits 的撤退格支持主行动撤离，最后一人退出结算 retreat。DM 也能 end。

## AI 命令和数据结构

`python -X utf8 tools/web_bridge.py catalog` 列当前真实卡；`context` 私有完整状态和最新卡；`pending` 列便条；`apply runtime/web/decisions/唯一文件.json` 执行干预。CLI 数据含秘密，不能全文贴到玩家页面。

事件必填：id（8–80位英文数字/横线/下划线）、expected_revision、action、reason（私有）、narration（公开）。重复同内容同 ID 安全。可关联 request_id，reply 的 decision 可为 rejected/cancelled。失败不会宣称已保存；已有 transaction.json 时先恢复原事务。

scene 示例是结构说明，必须替换为真实已发生剧情，不能作为正式开局数据：

```json
{
  "id":"scene-unique-001", "expected_revision":0, "action":"scene",
  "reason":"当前剧情已确认遭遇", "narration":"玩家可见的场景描述",
  "scene":"当前真实地点", "viewer":"真实玩家ID",
  "rules":{"untrained":"sum", "exits":["0,2"]},
  "board":{"cols":17,"rows":13,"terrain":{"5,3":{"type":"cover"},"6,3":{"type":"wall"}}},
  "units":[
    {"path":"characters/active/真实角色.md","type":"player","side":"party","position":[1,2]},
    {"path":"assets/active_enemies/真实敌人.md","type":"enemy","side":"enemy","position":[6,2],"disclose":["hp"]}
  ]
}
```

然后读取新 revision，用新的唯一 ID 提交 start。默认开始时 NPC 暂停，玩家可直接操作；点击继续可允许 NPC 到达其阶段自动行动。规则 untrained 的 sum/lowest 冲突须在绑定场景时明确一次。

卡片来源只允许 characters/active 和 assets/active_enemies 下 Markdown。六属性与 HP 从 stats 读取，skills/equipment 保持原结构，名称/控制者/装备与背包表来自当前文件。行为优先 ai_behavior，也识别正文明确的 `行为：aggressive_nearest`。秘密正文不进入 API。其他单位只显示 disclose 白名单及场景 known_info；默认不传资源、装备、技能、故事或私有 AI 理由。viewer 在本地服务绑定，浏览器不能自己切换身份。

可用 DM action：scene/start/sync/reply/roll/move/attack/sprint/stand/convert/reload/end_turn/advance/item/patch/end/story。patch 支持 numbers、fields（装备和 web_status）、units（位置/removed/disclose/known_info/speed）、terrain、reinforcements、resolve_effects、唯一 find/replace 的 Markdown 补丁（带 sha256）。复杂场景配置请读当前实现，不猜 API。人工 patch 仍要记录规则成本；普通网页动作不使用任意 patch 权限。

## 能力与物品扩展

### 射击扩展（2026-11-05）

`tools/firearms.py` 定义枪机、模式、弹数校验与伤害版本，CLI / dynamic_game / NPC 共用。新场景的 `rules.firearms` 默认 `firearms-v1`；旧存档缺省为 `legacy`，不迁移已有结果。平衡版取消远程伤害中的 PER/技能重复加成，保留护甲减骰、精准和要害；未受训枪械按属性骰取最低、情境骰另外加减，修复连射/距离修正反向生效。详细模式、枪栓、卡壳规则见规则09§10.6。

网页 `/api/action` 的 attack payload 使用 `fire_mode: single|rapid|burst|auto|aim`（由枪机限制）。旧 `burst:true` 兼容为半自动快速连射或自动三发点射，栓动拒绝；不能和 aim 叠加。新增 `cycle` / `clear_jam`，可传 `use_main:true` 明确主行动代用。菜单模式在浏览器草稿中按武器记忆，确认框显示行动与弹耗；射后结果、枪机状态、弹匣和人物卡一起事务保存。装备字段 `firearm` 随武器收纳/取出，不落在旧武器上。

```yaml
equipment:
  weapon: 实际武器名称
  kind: rifle
  base_dmg: 4
  firearm:
    action: bolt  # semi / auto / bolt，必须符合实际武器
    needs_cycle: false
    jammed: false
  ammo:
    current_mag: 5
    mag_capacity: 5
    magazines: [5, 2]
    spare_mags: 2
```

这里的字段是接入示例，不是给正式角色发放装备。栓动弹数包含膛内可用弹，不另算+1；本轮没有实现逐发装填或多目标扫射。NPC的待防御意图保存模式与装备哈希；暂停后不能偷推进，外部改枪会要求重新确认待攻击。

测试：`python -X utf8 -m unittest discover -s tests -p test_shooting.py`。统计：`python -X utf8 tests/shooting_balance.py --trials 4000 --output saves/playtests/shooting-20261105`。实射脚本 `tests/play_shooting_session.py` 只允许创建尚不存在的隔离试玩，不覆盖已保存战局。后端源代码变化需重启服务，前端变化仍由 boot.js 保留草稿后重载。

用户获得能力时，在 tools/game_extensions.py 的 ACTIONS 添加处理函数，并在真实卡片 `web_abilities: [能力键]` 启用。公开 label/target/cost 生成菜单，target 支持 self/unit/tile；函数收到 judge、actor、payload，使用 judge.spend/numeric/fields/roll 与 judge.batch。不要直接写文件、发网络请求或在模块顶层执行游戏效果。出错整个事件不提交。新增能力先在隔离副本验证，同 ID 重试不能再次扣 SP。

物品规则在卡片 `web_items` 按物品名定义：`actions: {用法: {cost: sub, consume: 1, numbers: {hp: 3}, remove_status: [出血]}}`。这只是结构举例，不代表瓶装水有治疗效果；只能填写剧情/规则已确定的效果。装备项可提供 equipment 映射；普通武器分类可用 equipment.kind: melee/pistol/rifle。独立弹匣采用 equipment.ammo.magazines: [各备用弹匣真实余弹]。

## 当前具体边界

已支持常规完整战斗流程，但不是规则09的所有特殊规则。以下当前会拒绝或暂停，须 AI 用已有 patch 或增量扩展实现：冲阵/侧击专门策略/BOSS策略；手雷偏移与半径冲突、燃烧瓶范围；格挡差值含糊处；感染/中毒中的非d8遗留式；自定义构式/特殊地形；高处跌落和破坏障碍；未知物品用法、向没有对应物品行的角色交易。大失败的叙事副作用保留为 pending_effects。闪避大成功按规则01自动使攻击者跌倒；NPC有副行动时会起身。普通武器暴击的既定击倒/减速状态已处理。负重表存在缺失重量时不伪造总重，当前仅显示原数据及上限。

正式目录没有玩家卡，不能声称已跑通正式存档实战。自动化和浏览器流程使用 tests/.dynamic-check 内明确标记的模板玩家和真实敌人副本。不会复活正式敌人或迁移测试玩家。

## 验证

`python -X utf8 -m unittest discover -s tests -p 'test_*.py'`：事务恢复/路径/私密投影/物品申请/直接游戏/NPC暂停与防御/热能力更新。`node --test web-client/tests/game.test.js` 仅验证复制基线的旧演示规则，不充当 TRPG 测试。浏览器使用实际本地服务验证，记录在 WEB_TASK_CARD.md。不要运行复制的旧 verify-browser.mjs 来冒充新游戏验收。
