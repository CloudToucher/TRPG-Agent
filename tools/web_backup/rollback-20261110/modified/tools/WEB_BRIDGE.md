# 动态游戏、本地文件和 Claude Code

## 入口与来源

新战役先按[网页动态生成执行指南](../dm_guide/网页动态生成执行指南.md)准备，再从母本运行 `python -B -X utf8 tools/web_bridge.py --root saves/campaigns/<campaign_id> serve`。默认端口 0，由系统分配空闲端口；终端与战役根 runtime/web/server.json 给出 URL。可用 `--port 50675` 指定空闲端口，已有服务不会被抢占。`--root` 决定角色、状态、日志和能力注册表位置；静态网页和 Python 核心仍来自母本。当前机器 Python 为 S:/anaconda3/python.exe。

服务只绑定 127.0.0.1。前端 web-client 来自 D:/web 的逐文件复制；原版 main.js/game.js 仍保留作为来源，campaign.js 接替演示规则控制器，shell.js 取自原版页面，scene.js 在原版基础上适配真实单位和地图。Three.js 文件从现有 node_modules 复制到 vendor，许可证保留。不需要安装依赖或构建，不访问网络字体/模型/CDN。旧 web/ 已停用，不删除。

## 谁负责什么

网页负责常规游戏操作与展示；dynamic_game.py 是本地权威规则入口，复用 web_bridge、web_rules、web_store 和 dice_engine。玩家确认后直接执行，**不经过 AI 逐条审批**。NPC 根据角色声明的 aggressive_nearest/guard_position 策略逐动作执行；攻击玩家先保存 pending_attack 等待本次防御选择。AI 负责世界语义、动机、未实现效果及扩展真实代码。

每次动作同时事务保存骰点、动作数、角色 Markdown、回执与日志。幂等 ID 相同返回原结果；同 ID 不同内容拒绝。NPC 每次仅执行一个已保存动作，暂停确认后不投骰/移动/推进；动画仅播放已保存结果，不驱动规则。页面关闭后 NPC 若未暂停仍按游戏规则推进；想停止游戏须先点击暂停。

## 保存与热更新

| 位置 | 权威与恢复 |
|---|---|
| 浏览器 localStorage `trpg_tactics_v3_scope`（兼容旧 `trpg_dynamic_v2_scope`） | 草稿、选择、视角、背包开关、待发送信封；scope 由绝对战役根和玩家 ID 生成，并受浏览器 origin（含端口）隔离。未确认草稿不改变项目；新战役使用新根目录，不迁入旧草稿。 |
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

### 个体模型（2026-11-07）

角色不填战术定位或队伍标签，服务端不从属性/装备推断职责。`web_visual: {model: kun}` 指向 `web-client/src/unit-models.js` 内具体模型函数；名字是代码入口，不是人物分类。新人物/怪物出现时，根据外貌描述现场写一个简短 Three.js 几何函数，再绑定模型键。未制作的外形只是中性占位，不能算建模验收完成。

只选两三个最显眼的特征（如前倾长臂、低矮四足裂颚、空心骨壳），用体型比例、姿态和结构表达；保持白色雕塑风，不以换色或徽记代替个体造型。在真实战场尺度和旋转视角下检查是否可区分、是否符合描述、是否遮挡选格。此项和自定义构式的实际表现一样纳入定性验收。无需穷举模板、参数系统或新增回归框架。

“沉稳雕塑感”的参考是 `D:/web/test-results/alabaster-desktop.png` 及该目录 `dist/` 中保存的石雕成品。该目录 `src/scene.js` 的圆锥光环实验稿已在其 TASK.md 中标记弃用，不能误当成用户认可的参考。学习的是稳固比例、完整的大体块、克制的明暗切面与关键轮廓；不照搬阵营色、发光环或人物职业。

建模时先把身体概括成能站在棋座上的一整块石材，再以少数切口、厚片或负空间表达特征。圆球头、椭球关节和软管四肢即使涂白、加圆座，也容易呈现拼装玩偶感；单纯降低面数同样不是石雕。避免悬空承重、细杆支撑、装饰尖刺与零碎接缝。材质以浅色、非金属、适度粗糙度为主，光照负责表达体积；用户最新反馈允许少量石墨灰或赭红用于底座、暗腔和关键结构，不能把各个部件都涂成不同颜色。`unit-models.js` 的 `volume` 用几层截面构造完整体块，`carving` 用简短轮廓构造有厚度和倒角的石片；新个体按需直接调用即可，无需新建配方体系。

本次三只怪物分别保留偏斜落地重臂、低伏裂颚与三片骨板、厚壳深腔。检查必须同时包含近景正侧背面与默认棋盘尺度；模型顶点有效、网格数量少或测试通过只证明技术可用，不能代替对造型的目视判断。名称牌需要避开模型，不能遮住用来辨识它的结构。

可读性修正（2026-11-07）：灰白为主，背景、地块与石雕要有明度间隔；石墨色薄底座和更清楚的落地阴影建立重量感。硬转折仅用低透明度细灰线，当前 `EdgesGeometry` 阈值 50°、不透明度 0.19，不描全部三角面或加粗黑轮廓。橙色服务选中/行动与少量结构强调，红色服务生命/危险及少数雕塑特征，蓝色用于 SP 与移动模式的少量功能提示。UI 的正文、成本和名称要在窄栏也读得清；成本允许整词换行，地图与浮层根据操作栏实际高度让位。右上角 +/− 支持放大查看，不能依靠放大掩盖默认视角对比不足。不恢复职业徽记、编号或分类配色。

怪物卡可明确写 `monster_rank: elite` 或 `boss`；其余不显示分类，`tier` 仍仅作原有规则数值，不能推导分类。人物卡中的该字段无效。

隔离试玩：`python -B -X utf8 tools/create_construct_playtest.py <新的临时目录>`，然后 `python -B -X utf8 tools/web_bridge.py --root <该目录> serve --port 0`。按 K：红潮显现（真实临时装备）、暗影箭、雾锁。此前依赖已移走的存档种子的生成脚本已替换。

### 构式动作扩展

构式采用“角色授权键 + 服务端注册处理器 + 浏览器动画组件”三段契约。角色卡 `web_abilities: [能力键]` 表示已学会；`tools/game_extensions.py` 的 `ACTIONS` 必须含同一键，否则网页不展示可执行入口。能力定义每次事务前热加载并计算代码摘要；源文件变动会使旧撤回栈失效，重试同一事件ID返回原回执。

能力描述集中声明 `label`、`target`、`cost`、`sp`、`range`、`description`、`icon`、`animation` 和 `rules_version`，可按需声明 `target_side`、`requires_los`、`radius`、持续轮数及伤害骰。目标模式目前支持 `self`、`unit`、`tile`、`line`、`area`。自我目标直接施放；单位和地图目标进入地图预览模式；直线/区域共享同一服务端几何函数 `ability_runtime.footprint`，并把有效落点、覆盖格和可见目标投影给客户端。单位目标的预览也调用该验证函数，包含阵营、视野、射程和遮挡检查。新增形状要同时实现预览与服务器验证，禁止仅在客户端判断合法。

处理器签名为 `handler(judge, actor, payload)`，使用 `judge.roll/numeric/fields` 等事务接口，不直接写文件、不发网络请求、不在模块顶层执行效果，也不接受客户端提交的伤害或骰点。`managed_costs: true` 时服务端在 handler 前统一扣行动与 SP，handler 不得重复扣费。handler 抛错会回滚整笔交易。

服务器把已提交事件的 `animation` 键及确定结果发布给前端；`web-client/src/ability-effects.js` 按键播放演出，动画不得投骰、判定或改变游戏状态。持续区域需写入战斗状态，并同步定义可见性、叠加上限、剩余时间、失效、刷新恢复及 NPC 视野。可参考隔离示例：`shadow_assault` 以直线多目标逐个自动闪避，`mist_lock` 产生受视野约束的持久雾区；它们的暂定数值记于规则09§11，正式角色卡不会自动获得。

物品规则在卡片 `web_items` 按物品名定义：`actions: {用法: {cost: sub, consume: 1, numbers: {hp: 3}, remove_status: [出血]}}`。这只是结构举例，不代表瓶装水有治疗效果；只能填写剧情/规则已确定的效果。装备项可提供 equipment 映射；普通武器分类可用 equipment.kind: melee/pistol/rifle。独立弹匣采用 equipment.ammo.magazines: [各备用弹匣真实余弹]。

## 当前具体边界

已支持常规完整战斗流程，但不是规则09的所有特殊规则。以下当前会拒绝或暂停，须 AI 用已有 patch 或增量扩展实现：冲阵/侧击专门策略/BOSS策略；手雷卧倒/抛回反应；格挡差值含糊处；感染/中毒中的非d8遗留式；自定义构式/特殊地形；高处跌落和破坏障碍；未知物品用法、向没有对应物品行的角色交易。大失败的叙事副作用保留为 pending_effects。闪避大成功按规则01自动使攻击者跌倒；NPC有副行动时会起身。普通武器暴击的既定击倒/减速状态已处理。负重表存在缺失重量时不伪造总重，当前仅显示原数据及上限。

母本没有正式玩家卡，不能声称已跑通正式存档实战。现有工程检查从 `tests/fixtures/active_enemies/` 取必要敌人输入，在临时目录创建玩家；不再依赖根目录旧敌人实例，也不向新战役搬入测试人物。旧 QA 目录不作为恢复入口。

## 验证

按执行指南只验证本次受影响的行为，不默认运行全套检查。现有 `tests/test_*.py` 保留为必要时的工具，临时产物不留存。`node --test web-client/tests/game.test.js` 仅验证复制基线的旧演示规则，不能充当 TRPG 或真实体验验收。当前任务状态见 `GOAL_TASK_CARD.md`。

> 干预清单与禁止事项见 `CLAUDE.md` 末尾，单点维护，不在本文重复。


## 2026-11-07 行动意图与信息边界

- `ability_runtime.movement_intent` 用观察者当前可见单位规划，返回 `uncertain`；正式移动使用同一路线，真实占位只在执行逐格检查。事件同时保存 `intended_destination/intended_path/expected_cost` 与实际 `path/cost/costs/stopped`。未知移动，以及执行途中揭露新视野（包括空地）的移动，不进撤回栈，也锁定此前操作。
- 暗影箭 `fixed_length:true, requires_los:false`：点击位置定方向，延伸 `range` 格，墙/边界截止。`requires_los:false` 不穿墙；普通指定单位攻击仍要看到目标。`darkness` 地形和区域均可遮蔽远距观察，相邻一圈保留局部感知。预览过滤目标、事件过滤命中、操作回执过滤私密 details，服务器完整结果仍保存。
- 红潮沿用旧键 `weapon_manifest_preview` 以兼容显式授权卡，当前语义是 `construct-demo-v2` 的真实临时武器；并非由旧视觉事件迁移成已召唤。`unit.summon` 保存唯一实例、来源、手持位、替换策略、剩余自身回合和武器数值；`effective_equipment` 产生实际手持投影，不覆盖角色卡原装备。`dismiss` 自由解除；装备切换正常扣副行动（不足时明确用主行动），同时解除。死亡、离场、到期、战斗结束清理。前端剪影由当前 `summon` 同步，不从事件历史重建。
- 玩家卡：身份与操控关系、HP/SP/EP/PP、属性、训练技能、已学构式、当前装备、真实状态及本轮记录。默认不发布玩家外貌和 `known_info`；模型外貌材料只用于制作棋子。非玩家卡保留显式 `known_info`，资源/技能/装备仍依 `disclose`。不推断职业、性格、战术定位或评语。
- 棋子保留石雕体块；圆形冷灰底座/方角赭红底座区分友敌，名称牌的你/友/敌/中表示当前操控和阵营事实，不是职业分类。中立不误标为友方，也不列入默认敌对目标。移动使用圆点/实线箭头，攻击使用准星，未知区域降明度；颜色是辅助。
- 召唤占用手持位时，旧请求也不能绕过装备限制去换弹、拉栓或清障；服务端在扣费前拒绝。公开能力事件保留可见命中的结果，隐藏目标、骰点及私有 `uncertain_by_viewer` 不进入网页响应。

按需生成的产品与 AI 工作方法见 [架构设计原则](../dm_guide/架构设计原则.md)。扩展处理器只有在角色实际获得能力后才授权；这里的示例数值不授予正式角色。

界面引导分层：能力可提供简短 `summary` 表达用途和关键性质，`description` 保留精确规则并由玩家主动展开；未提供摘要时按目标类型和距离作保守概述，不截断规则句子猜测效果。地图预览负责空间范围；未知路线用虚线，悬停只显示局部代价。触屏先预览，再提交行动；预览绑定战局版本，局势变化后作废。不得把相同解释同时铺在地图图例、悬停与底栏，也不隐藏额外主行动等决策成本。

### 燃烧区域与大地图（2026-11-07）

三军隔离场采用手雷半径1（中心5d8/外圈3d8、延迟到下一单位行动前爆炸）、燃烧瓶半径2/3轮。火区初伤及从区域外进入均为2d8减护甲、最低1d8；同片火区内连续/拆分移动不重复进入伤害，离开再进入重新结算。区域内自身回合末1d8，重叠区域不叠加，离开/到期解除环境影响；不暗加永久燃烧或石墙蔓延。规则资料中未统一的投掷范围不自动迁入其他场景。

进入/轮末灼伤产生按可见性过滤的 `environment_hits`，含target、damage、phase和实际position，前端在对应步播放冲击与伤害；HP、位置与骰点仍由事务保存。`environment: [fire]` 是站在火区的环境标识，不写成角色永久状态。火区逐格渲染，使用实际地形顶面高度，刷新从zones恢复；区域到期移除。超过12枚棋子的密集战场的普通名称随悬停/选择出现，玩家和当前行动者常驻，避免长引线遮住棋盘。
# 战局内限时修正（2026-11-08）

`tools/active_effects.py` 提供小型战局效果容器。能力处理器用 `put(actor, key, label=..., turns=..., modifiers=..., source=judge.e['id'], description=...)` 写入；同键重施替换、布尔修正取或、数值修正相加。单位仍由原事务保存，效果不改永久属性，也不写入角色卡。当前只实现 `sight_through_walls`、`firearm_through_walls`、`firearm_damage_dice` 三个明确读取位置；随真实内容需要增加普通代码，不通过填写新名字假装实现新机制。

效果在自身回合结束减时，施放当回合计入；失能、离场和战斗结束清除。本人可见名称、余时和描述，其他观察者不收到效果细节。感知忽略墙体不等于忽略黑雾/致盲/距离；枪械弹道的预览与结算调用同一判断。增伤合并入原伤害池再算护甲。

`phase_sight` 是已在隔离局使用过的三回合接入示例；保留其源码用于借鉴，不保留试玩进度作为新开局。自由行动/0SP为体验假设，不属于正式平衡规则，不授予新角色。已有 `web_status` 和区域特例仍保留；这不是任意持续行为引擎。

# 三方混战、Boss 轮转与演出层（2026-11-09）

## 阵营与胜负

`scene.rules.factions: 'free_for_all'` 开启三方混战：`ability_runtime.hostile(state,a,b)` 是攻击、NPC 索敌、能力 `target_side`/直线目标的唯一敌对判定——不同 `side` 即敌对，`neutral` 也会被打、也会打人。未设该规则时沿用旧语义（中立不可攻击）。`finish_if_over` 在三方模式下改为：party 全灭→defeat；party 存活且场上只剩一个阵营→victory；撤离逻辑不变。`remove_incapacitated_enemies` 现在对所有非 party 的 NPC 生效。

## 自动技能策略

`ai_behavior: boss_pattern`（或语义相同的 `skill_pattern`，用于友军 NPC）读取卡片 `web_combat.pattern: [能力键...]` 做轮转：`dynamic_game.plan_pattern` 从 `combat.pattern_cursor[uid]` 开始找第一个 `descriptor` 可用、payload 可选的能力，选法由 `choose_payload` 按能力的 `affects`（enemies/allies）给候选落点/目标打分（敌对单位 +2、误伤友方 −3、单体偏向残血）。没有可施放技能时退回普通 `aggressive_nearest` 攻击/移动。`pattern_cursor` 不发布到网页。注册表可选字段：`affects`、`ally_any`（友方满血也可施放）、`effect_key`（已有同名战局效果时跳过）、`usable(state,unit)`（额外前置条件，`descriptor` 会给出“当前条件不满足”）。

`active_effects` 新增读取位置：`armor_bonus`（`ability_runtime.armor_of` 统一加到护甲，攻击伤害/硬扛/能力伤害都走它）、`evade_dice`（被动闪避与能力对抗的闪避骰）、`attack_dice`（普通攻击命中骰）。`ability_runtime.status_with` 替换同名状态避免叠加；`free_cells` 供瞬移/召唤选空格。

## arena-demo-v1 / boss-demo-v1

`game_extensions.py` 第 2、3 节：雷链、炎枪、霜爆、陨落、愈雨、圣盾、虚空牵引、闪步、剑岚、时隙；Boss 的地裂震击、湮灭吐息、威压咆哮、吸髓、虚化、裂隙召唤（从 `web_combat.spawns` 列出的、已 `removed` 或失能的卡复活到 Boss 旁，加入先攻末尾）。全部 `managed_costs`，公开事件新增 `pulled`（牵引路径）、`teleport`（origin/destination）、`summoned` 三个按可见性过滤的字段，`hits` 允许 `status`/`heal`。这些是隔离试玩数值，不授予正式角色。

隔离试玩：`python -B -X utf8 tools/create_boss_arena_playtest.py saves/playtests/boss-arena-01`，然后 `serve --root 该目录`。玩家“凛”+ 友军铁岸/薇尔（skill_pattern）对抗黑棘佣兵四人（队长/术士/医官为 boss_pattern，狙手 aggressive_nearest + aim）与中立 Boss 泯灭者；地图 22×17，中央高台、四根柱、碎石/水面/黑暗角落，西侧两格出口。

## 演出层

`web-client/src/fx-library.js` 提供 `FX` 原语（冲击波、符文阵、光柱、火花、雷弧、投射物、火焰、陨石、光束、剑气、星云、雨幕、冰地、冰晶、护盾泡、地裂、音波环、碎石、残影、染色、击退、跳跃、震屏、闪白、顿帧）与 `FX_HANDLERS`（每个 `animation` 键一段编排）。`AbilityEffects` 构造时自动注册；演出异常只记录 console，不影响已保存结果。`scene.js` 升级：移动有起跳/落地/面向、近战突进、射击有枪口焰/曳光/后坐与弹数、受击火花/后仰/震屏、重击闪白顿帧、失能倒塌、当前行动者光柱、悬停六边形指示、伤害数字按量级分级。`polish.css` 是叠在 `tactics.css` 之上的视觉层（玻璃面板、按钮涟漪、横幅、回合/胜负 banner），不改原可读性规则。

`/src/fx-lab.html` 用同一套 `Battlefield` 渲染示例棋盘，逐个触发全部演出、调速、巡演；顶栏星形图标可直达。新增 `animation` 键时同时在 `FX_HANDLERS` 注册并在 `fx-lab.js` 的 `DEMOS` 补一条。

新棋子：`rin`、`bulwark`、`healer`、`mercenary`、`warlock`、`sniper`、`annihilator`、`rift-spawn`；中立阵营使用石墨色六边底座。

## Git

根目录 `.gitignore` 排除 `.env`、`runtime/`、`saves/playtests/`、`tools/web_backup/`、QA 目录与 node_modules。`tools/git_init.ps1` 初始化并首提交，`tools/git_commit.ps1 "msg"` 日常提交；开团前 `git tag campaign-<id>-start`。

# 画面语言 v2 · 雪花石膏与余烬（2026-11-10）

用户要求在保留白灰质感的前提下重建建模与画面语言。新约定取代 2026-11-07 的"石雕体块 / volume / carving"说明：

- **后处理**：`web-client/src/render-pipeline.js` 自带 HDR 目标 → 亮度阈值 → 两级可分离模糊 → ACES 合成（辉光、暗角、微颗粒），不依赖 three/addons/postprocessing。`Battlefield.pipeline.enabled=false` 可退回直出。
- **地块**：悬浮雪花石板（瓷质顶面、石墨底面），战术状态全部由顶面的发光接缝（`line`）与填充面（`highlight`）表达，不再给石材换色；视野外只把顶面材质换成 `TILE.dimTop`。地形用材质与体块区分：墙是带黑曜石芯的瓷质柱、掩体是倒角矮块、高台是加发光边线的升起石板、碎石是随机十二面体、水面是流动 shader、黑暗是黑曜石凹坑 + 漂浮雾层。战场上方有 220 枚漂浮尘埃点。`tiles` 条目新增 `surfaceY`（可落脚平面世界高度）；`height` 仍为相对偏移以兼容旧调用。导出 `SURFACE`/`UNIT_Y`。
- **棋子**（`unit-models.js`）：悬浮圆台 + 瓷质身体 + 石墨/铁锈配件 + 一枚 emissive>1 的发光核心 + 可选漂浮部件；`createPiece` 返回的 group 带 `userData.idle(t)`，由 `scene.loop` 每帧驱动（呼吸、漂浮、核心闪烁）。`plinth-glow` 环随行动/被选为目标增亮。阵营仅由底座材质与环色区分（蓝/锈红/石板灰），不做职业配色。14 个模型全部按新语言重写，键名不变。
- **光照**：暖主光 + 冷轮廓光 + RoomEnvironment 0.35，PCFSoft 阴影，渐变背景球，远景薄雾。
- `fx-library.js` 的 `at()` 与 `ability-effects.js` 的 `surfaceY()` 改读 `tile.surfaceY`。

## 音效（2026-11-10）

`web-client/src/audio.js` 用 Web Audio **实时合成**全部音效（振荡器 + 滤波噪声 + 卷积混响 + 总线限幅），没有音频文件，不动 CSP，不访问网络。首次用户手势自动解锁；音量/静音存 localStorage `trpg_audio_v1`。导出单例 `sfx`：`sfx.play(name,{pan,intensity})`、`sfx.ambient(bool)`、`sfx.volume`、`sfx.muted`；`SOUND_NAMES` 列出全部约 55 个键。相同音效 35ms 内去重，连发不梳状滤波。

接入点：`scene.js` 的 `panOf(id)` 把单位屏幕位置映射成立体声；移动（step/land/whoosh）、近战（swing→hit/crit）、射击（按 `equipment.kind`/枪机选 rifle/pistol/sniper，未命中加 ricochet）、闪避、倒地、火区灼伤；`fx-library.js` 的 `fx.sound(name, unitId|Vector3)` 在每段技能编排里加元素层（thunder/flame/frost/meteor/heal/shield/void/blink/blade/time 与 boss.*）；`ability-effects.js` 旧演出（shadow/mist/grenade/molotov）；`tactics.js` 的 UI 层（按钮 click/confirm、悬停、模式切换、对话框开关、toast 区分提示/拒绝、三种横幅、换弹）并在顶栏加音量控件（图标静音、悬停出滑条）。页面加载即开启环境底噪（极低音 + 慢速滤波噪声）。`fx-lab.html` 新增"音效"区可逐个试听，巡演时跳过 UI 音。

调音约定：UI 走 `ui` 总线（-5dB、无混响）；战斗一击类短促、低频以正弦下扫；元素类用滤波噪声形状区分（雷=高通爆裂、火=低通上扫+噼啪、冰=高频玻璃音簇、虚空=长下扫）；Boss 全部有 40–80Hz 底。新增音效只需在 `SOUNDS` 加一个函数。
