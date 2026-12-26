# 本地网页战斗与 Claude Code 交接

## 启动与当前数据

在 `D:\TRPG_PLAYCC\trpg` 运行：

```powershell
python -X utf8 tools/web_bridge.py serve
```

默认由操作系统分配空闲端口，终端打印 `http://127.0.0.1:端口`。最近启动信息也写入 `runtime/web/server.json`。只监听本机，不请求第三方 API、字体、脚本或模型。停止用 Ctrl+C。需要恢复同一个浏览器草稿时，用上次端口 `--port 端口`；若该端口被占，命令报错，不抢占其他服务。浏览器暂存按 origin（含端口）、项目和玩家隔离，换端口后正式存档仍在，旧端口的浏览器草稿不会自动迁移。

本次调查时 `characters/active/` **没有玩家卡**，敌人卡有 A–I 九张，其中 A–E 的 HP 已小于等于0。网页不会创造玩家、恢复旧敌人或决定新的遭遇。由当前 DM 创建/恢复真实角色，按剧情选择场景和参战者。`catalog` 可读当前原始卡片的适配结果；这些私有资料只供 DM 命令行读取。

```powershell
python -X utf8 tools/web_bridge.py catalog
python -X utf8 tools/web_bridge.py context
python -X utf8 tools/web_bridge.py pending
```

## 分工与三种保存位置

| 位置 | 内容与权限 |
|---|---|
| 浏览器 localStorage `trpg_web_v1_*` | 未确认行动、便条、物品申请表、选中角色、视角、待送达重试信封；只属于该浏览器与端口。损坏时尽量另存 `.recovery.*`，不清理项目文件。 |
| `runtime/web/inbox/*.json` | 玩家明确提交后的待裁决申请。不是已批准的行动。ID 重试不生成新请求；同一行动阶段/物品限制并发待裁决申请。 |
| `runtime/web/state.json`、角色 Markdown、日志、receipts | 项目权威状态。只有 DM 的 `apply` 能推进规则结果；网页只能提交请求及暂停/继续 NPC。 |

AI DM 负责自然语言、世界语义、NPC 动机、风险、自由请求、规则冲突、掉落与叙事。网页提供地图、角色卡、路径与目标预览；服务校验行动经济、路径/射程及正式写入。骰式依旧由 `dice_engine.py` 解析。

**用户已取消预生成骰池**：`roll()` 与网页裁决现在由 Python 本地直接生成 d8，8 追骰，保存全部明细。不读写 `tools/dice_pool.md`，不要求玩家补池，不由浏览器随机。旧骰池文件和生成脚本仅作历史兼容保留。不要再按旧文档的“先生成骰池”开局。

## Claude Code 的实际工作流

1. 先阅读 `context` 和本轮规则，确认当前 scene、角色、revision、请求与 NPC 暂停位。`context` 是私有 DM 数据，不能直接全文贴给玩家。
2. 用户暂停后，直接在 Claude Code 对话中提问即可，不需要填写网页便条。便条是可选收件入口；网页不自动唤醒 Claude Code，也不假装正在调用模型。
3. DM 在项目内写一个裁决 JSON，例如 `runtime/web/decisions/任意唯一名.json`，再调用下面的命令。一次命令只处理一个可暂停的动作。NPC 批处理要逐条重新读取当前 revision/暂停状态。

```powershell
python -X utf8 tools/web_bridge.py apply runtime/web/decisions/任意唯一名.json
```

4. `apply` 返回 `status: written` 才能告诉玩家已保存。页面自动刷新已写入的叙述和状态。失败则保留请求，CLI 报错；已有事务日志时先恢复原事务，不另投骰。
5. 继续 NPC 由网页“继续 NPC 行动”解除锁定。它不推进游标、不重置动作、不安排后台定时器。DM 再提交下一动作；已处理动作不会重放。中途暂停会在当前原子动作完成后冻结下一动作。
6. `end` 完成后读取交接文件，接着在原对话叙事、裁定掉落，再提交 `story` 作为已接回叙事的确认。

不要在网页战斗中另用 `dice_engine.py roll/stat_update` 结算同一动作后又 `apply attack`。网页事务直接复用该引擎的纯计算/数值适配层；独立命令用于文字流程。DM 直接编辑了角色卡时，网页会显示文件变化，后续游戏裁决需要 `sync` 显式接纳新版本。

## 裁决基本格式

每次裁决：`id`（8–80个英文/数字/横线/下划线，UUID可用）、`expected_revision`（context 当前值）、`action`、`reason`（DM 私有理由）、`narration`（玩家可见文字）。关联网页请求时加 `request_id`。正式事件ID重复且内容相同返回原回执；同ID不同内容拒绝。失败后修正内容应使用新ID与最新 revision；已经成功的事件绝不能另换ID重复执行。

**以下 JSON 是结构示意，不能把占位角色/路径直接用于正式游戏。** 创建场景后再次 `context`，用新的 revision 发起 start。

```json
{
  "id": "scene-unique-001", "expected_revision": 0, "action": "scene",
  "reason": "由当前剧情确认地点和可见参与者", "narration": "DM的场景叙述",
  "scene": "当前真实地点", "viewer": "真实玩家ID",
  "rules": {"untrained": "sum"},
  "board": {"cols":17,"rows":13,"terrain":{"5,3":{"type":"cover"},"6,3":{"type":"wall"}}},
  "units": [
    {"path":"characters/active/真实玩家ID.md","type":"player","side":"party","position":[1,2]},
    {"path":"assets/active_enemies/真实敌人ID.md","type":"enemy","side":"enemy","position":[6,2],"group":"已确认同种同级组","disclose":["hp"],"known_info":"玩家已经发现的外观"}
  ]
}
```

type 为 `player/npc/enemy`，side 为 `party/enemy/neutral`。位置为 `[q,r]`，也可传 `{q,r,s}`，要求 q+r+s=0。地图使用 odd-q矩形边界：列 q=0..cols-1，r=row-floor(q/2)。地形为 `normal/difficult/high/water/danger/fire/wall/cover/rubble/fence/collapse/special`；special 可给正数 `cost`。场景内单位坐标不能重叠。增援入口也会校验。

`rules.untrained` 是本场 DM 显式规则选择：`sum` 使用总和，`lowest` 按未受训取最低基础骰。现有规则在这点自相矛盾，示意里的 `sum` 不是工具代替 DM 定的全局规则。未填写时，涉及0级技能的攻击会拒绝自动结算，等待裁定。

## 支持的操作

| action | 额外字段与行为 |
|---|---|
| `scene` | 上面的场景绑定；剧情阶段使用。viewer 由 DM 固定，浏览器不能切身份。 |
| `start` | 可选 `initiative_context:{ID:额外骰}`；使用文件AGI+max(0,闪避等级−1)，同组同级敌人共享先攻，群内按声明顺序。玩家优先、玩家AGI优先，再用记录的d8随机解同值。初始暂停NPC。 |
| `move` | `actor,destination`；加权寻路，分段副行动移动；危险路径要求 `resolved_warnings` 写出已处理的检定/反应结果。该字段不会自动造成效果，先用 roll/patch 落实效果。 |
| `attack` | `actor,target,kind:melee/pistol/rifle,defense:evade/tank/block`；玩家防御需 `defense_confirmed:true`。可选 `burst/aim,attack_context,defense_context,damage_context,infection_risk`。命中、伤害与弹药扣除在同一事务。 |
| `sprint/stand/convert` | `actor`；冲刺主行动+3移动、起身副行动剩1移动、主换副。 |
| `reload` | `actor,magazine`（0起始索引），`cost:sub/main`；原弹匣余弹放回该备用槽。 |
| `end_turn` | `actor`；当前单位结束后推进一个游标。可确定的危险格/燃烧/出血/濒死检定在同事件处理。自定义/中毒需先明确 `special_effects_resolved`，限时效果需先由DM patch并确认 `durations_resolved`。 |
| `advance` | `actor`；DM明确处理失去行动能力的当前单位，绝不由刷新自动跳过。也受NPC暂停锁约束。 |
| `roll` | `expr:"(3+1)d8 vs DN12 \| 说明"`，可选 `actor`；用于复杂效果的持久化前置检定，后续patch用 reason 引用此事件。只接受换算好的整数d8，不允许任意代码。 |
| `item` | `actor,item_id,delta`；从context/inventory取item_id，单独修改Markdown数量格。可选 `numbers`（资源增减）、`equipment`（完整装备映射）、`cost`。交易加 `transfer:{actor,item_id}`，目标物品行须已存在；新物品行由DM精确Markdown patch添加。 |
| `reply` | `request_id`，可选 `decision:rejected/cancelled`；默认written。提问、拒绝、取消本身不消费动作。 |
| `patch` | 下节结构化裁决。特殊动作必须写 `actor,cost` 并同步所有实际资源与效果；不能用patch字段伪造行动计数。 |
| `sync` | 显式接纳 DM 已直接编辑的角色文件版本；不重掷、不恢复行动。 |
| `end` | `outcome:victory/retreat/defeat/dm_end`；胜利要求敌方失去行动能力/已撤离；先解决pending_effects。退出并写日志、叙事检查点、完整交接文件。不会自动发放掉落。 |
| `story` | DM继续原剧情的公开叙述，并确认已接收战斗交接。 |

弹匣沿用 `equipment.ammo.current_mag/mag_capacity/spare_mags`，增加 `magazines:[每个备用弹匣剩余弹数]`。不能从“备用数=2”推断两匣都是满的，旧卡须由DM按真实弹数补充。单发扣1，连射扣3并+1命中骰，精准命中−1/伤害+2；没有弹药则拒绝射击。装备来源始终是角色文件。

普通攻击自动校验射程、视线、邻近半掩体、高地、跌倒/锁定防御、伤情、技能贡献和同轮合围。硬扛固定值=CON+护甲×4.5。格挡“差值减免”的原规则不完整，要求 `block_rule` 和非负 `block_reduction`，由DM先裁定。大成功附加战术效果、大失败、感染会进入 `combat.pending_effects`，未处理不能结束回合或结算。伤害不翻倍，远程暴击按规则额外+1d8。

## 特殊效果、物品和叙事裁量

```json
{
  "id":"patch-unique-001", "expected_revision":12, "action":"patch",
  "reason":"引用前置roll事件，说明检定结果、规则与成本", "narration":"仅给玩家可知的结果",
  "actor":"真实玩家ID", "cost":"main",
  "numbers":{"真实玩家ID":{"sp":-4},"真实敌人ID":{"hp":-8}},
  "fields":{"真实敌人ID":{"web_status":[{"name":"跌倒","remaining":1}]}},
  "units":{"真实敌人ID":{"position":[5,2]}},
  "terrain":{"4,2":{"type":"fire"}},
  "resolve_effects":["待处理效果所属事件ID"]
}
```

numbers 调用 dice_engine 的数值适配；fields 只允许 web_status 与明确装备字段。units 允许 position、removed、disclose、known_info、speed。`reinforcements` 使用scene的单位结构，投先攻后插入当前队列尾部（不扰动当前游标）；若要按先攻插队需DM明确后续排程，目前不提供任意队列重排。

必要时 `markdown:[{path,sha256,find,replace}]` 对角色/敌人/场景 Markdown 做**唯一匹配**替换；只接受这些目录内的 `.md`。必须使用context/原文件最新 SHA256，保留无关正文。`equipment` 整体替换时先合并现有未知字段；更常用的弹匣、数值操作已只改目标字段。浏览器永远不能提交这类正式patch。

投掷物、手雷延迟/卧倒/抛回、燃烧瓶持续范围、构式、借机攻击、冲阵、特殊地形检定、物品新增和剧情变化由 **roll→DM裁决→patch** 处理；不是“已自动实现”的规则。原书手雷“半径2/相邻6格”、d3/d4/d6与全局d8、未受训与总和、持续效果时间点互有矛盾，不能静默猜。DM必须明确范围、d8换算与效果结算点。网页提供申请、地图状态、投骰明细与事务执行，但不会替DM决定这些语义。

## 保密与本地权限

- HTTP只返回明确的玩家投影，不暴露原卡正文、秘密、NPC行为、私有理由、原文件路径或配置。
- 自己的卡展示数值、技能、装备、背包及规定的公开栏目。别人默认仅姓名/阵营/类型/地图信息；DM用 `disclose:["hp","stats","skills","equipment","inventory","status","controller","role","tier"]` 有意逐项公开。不要把秘密复制到 `known_info/narration`。
- 玩家身份由DM的scene.viewer绑定，或启动时 `--player 已授权ID`。**本机文件访问是DM信任边界**：拿到操作系统文件权限的人本来就能读私有文件；本功能不声称阻止本机所有者检查磁盘，也不提供跨网络多人认证。
- 服务校验127.0.0.1 Host、Origin、会话token，不提供目录列表、任意文件读取、浏览器DM执行接口。全程无外部数据上传。

## 一致性、恢复和存档

事务先保存 `runtime/web/transaction.json`（预期旧SHA、新字节与新SHA），再逐文件原子替换，最后状态文件。读写入口持有同一OS锁；进程中断后先恢复事务，新旧SHA均可识别，已写文件不重放，骰点来自保存的事务。发现第三种SHA就停止，不覆盖外部编辑。未写完时不会告诉网页“已保存”。不要手删事务日志；先备份冲突文件，核实每个旧/新版本，再由DM恢复。

这保证的是**遵守同一锁的写入者**。任意外部编辑器不遵守锁时，只能用版本检查发现冲突，无法对外部任意写入承诺文件系统级多文件原子性；Claude Code正式裁决应走apply。服务不可用时保留同一请求ID重试。正常重试失败不会重复消耗，错误或冲突不能绕过校验强行“已保存”。

`save_manager.py` 已把运行态敌人卡与 `runtime/web/**/*.json` 纳入存档，排除server.json。使用原项目剪切式存档/读档前必须停止网页服务，工具会拒绝在线剪切；所有保存入口共用OS锁。**原存档工具的单槽覆盖、剪切语义仍有效**，本次没有执行真实存档/读档。需要普通安全备份时复制整个项目运行态，不要把archive当作无损备份。

## 验证

```powershell
python -X utf8 -m unittest discover -s tests -v
node --check web/app.js
```

测试只写临时目录，使用角色卡模板派生的验证玩家与真实敌人卡副本。`tests/browser_fixture.py` 额外创建 `tests/.browser-check` 专用存档，不能当成正式游戏；`tests/qa_driver.py` 通过真实CLI裁决浏览器请求。实际检查记录见 `WEB_VALIDATION.md`。
