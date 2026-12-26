# 游戏体验父目标任务卡

## Active checkpoint — 2026-11-14 / S7–S9 + S3 战棋场景

- **父目标 / 本轮交付**：在 `web-client/src/style-lab.html` 完成观者浮岛基地 S7、盐湖大地形 S8、码头—货轮两层战场 S9、符合 S01 街道剧本的余风城 S3；更新各场景截图。
- **用户约束**：先是战棋地图；六种地形 ground/rough/high/wall/cover/liquid；整格障碍；白灰黑石材、小面积橙/青/赭红；仅硬面几何；动态仅缓慢 position/scale/color；`__lab.audit().violations=[]`。S2 是质量参照。S7 主岛直径至少 20 格；S8 约 90×70 米、landOf、默认隐藏格线。
- **当前证据**：已读公共 board/landOf/barPoly、四个旧场景、S01/03 街道剧本，并查看 S2/S10 截图。当前 Windows 有 Edge，可直接用本地无头浏览器。既有未提交改动保留。
- **已完成**：S7 四岛与三条连续斜坡廊桥，主岛直径 23 格，穹顶大厅 / 柱廊 / 观测塔 / 水园；S8 `landOf` 盐阶地、格状卤水池、下沉矿坑和螺旋道、盐晶林、跨格船骸；S9 共用棋盘的码头 / 高 3 米货轮甲板、两座舷梯、箱垛 / 舱口 / 驾驶楼；S3 按 S01 街道剧本布局，后门路线绕开 Oracle 守区。
- **验收结果**：S7/S8/S9/S3 的 `__lab.audit().violations` 全为空；Edge 无头渲染复核全景及局部，坡道与螺旋路线连续、后门可达；`npm run build` 通过。截图保存于 `web-client/style-lab-shots/S7*.png`、`S8*.png`、`S9*.png`、`S3*.png`。旧 B 分支待办被本轮取代。
- **当前状态**：场景目标已完成；打样页本地服务启动为 `http://localhost:5173/src/style-lab.html`。

## Historical checkpoint — 2026-11-11 / B7–B10 model branches (superseded)

User corrected the target to http://localhost:5173/src/style-lab.html (D:/TRPG_PLAYCC/trpg/web-client), and authorized several newly designed B model branches. Scope: models only. Preserve existing A/T/C/D layouts, lighting, ground, gameplay, and existing B1–B6 work. Add six-role sets B7 Sanctuary (reference sculpture), B8 fractured undead, B9 faceted leaf spirits, B10 mechanical clamps. Prioritize distinctive silhouettes/negative space, warm white stone with sparse orange, stable pieces, and radial symmetry where appropriate. Existing uncommitted files belong to earlier work and must be preserved. Current next step: implement isolated model extension, register it in style-lab.js, then visually inspect each branch and composite compatibility. D:/web is the old prototype, not this task's target. No pending changes to the live combat page.

## 当前检查点：白石雕塑打样页（2026-11-10）

- **本轮范围**：只新增 `style-lab.*` 文件，正式战场文件（`scene.js / unit-models.js / tactics.*`）一行未改。
- **Git 检查点**：`3102827` "checkpoint before style lab"（2026-11-10 21:33，分支 `codex/game-experience`）——任何时候可用 `git checkout 3102827 -- .` 回到此状态。
- **打样页入口**：`web-client/src/style-lab.html`；游戏服务运行时访问 `http://127.0.0.1:<port>/src/style-lab.html`；`?only=KEY` 单卡全屏，`?A=…&B=…&C=…` 切换 D 合成。

### 候选清单

| 键名 | 类别 | 标题 | 截图 |
|------|------|------|------|
| A1 | 地块 | 整块白石板 | `style-lab-shots/A1.png` |
| A2 | 地块 | 纸模折板 | `style-lab-shots/A2.png` |
| A3 | 地块 | 石灰岩断面 | `style-lab-shots/A3.png` |
| A4 | 地块 | 棋盘嵌格 | `style-lab-shots/A4.png` |
| T1 | 主题 | 废墟 | `style-lab-shots/T1.png` |
| T2 | 主题 | 火山熔岩 | `style-lab-shots/T2.png` |
| T3 | 主题 | 雪原 / 盐湖 | `style-lab-shots/T3.png` |
| B1 | 棋子 | 低多边形雕像 | `style-lab-shots/B1.png` |
| B2 | 棋子 | 纸模折纸 | `style-lab-shots/B2.png` |
| B3 | 棋子 | 石碑符号 | `style-lab-shots/B3.png` |
| C1 | 战术状态 | 石面嵌色平涂 | `style-lab-shots/C1.png` |
| C2 | 战术状态 | 浮雕边框 | `style-lab-shots/C2.png` |
| C3 | 战术状态 | 凹线 + 小三角标 | `style-lab-shots/C3.png` |
| C4 | 战术状态 | 碑顶小旗 | `style-lab-shots/C4.png` |
| D  | 合成 | 13×11 整体合成（默认 A1+B1+C1） | `style-lab-shots/D.png` |

- **挑选方式**：直接告诉我键名组合，例如「A3 + B1 + C2」；我再把选定的语言铺到正式战场。
- **下一步（待用户挑选）**：将选定的 A/B/C 分别对应到 `scene.js`（地块）、`unit-models.js`（棋子）、`scene.js updateHighlights`（战术状态）；若需要恢复 `fx-library.js` 技能特效，届时单独一次拉回并去掉 bloom 依赖。



- **本轮范围**：沿用已有 Boss 竞技场存档，再次启动用户修改后的网页。
- **已完成**：服务重启后仍监听 `http://127.0.0.1:52756`，对应 PID 从 `47624` 更新为 `44552`。
- **当前界面**：用户修改已移除 `web-client/src/fx-lab.html` 和 `fx-lab.js`；根路径现为正式战术现场页。未恢复被移除的实验室文件。
- **启动验证**：正式战术现场页 HTTP 200，Three.js 画布加载，无页面脚本异常；竞技场状态接口此前已验证。
- **下一步**：用户在现有战术现场页查看修改效果。本轮再次启动已完成；Git 初始化不属于本轮范围。

## 当前检查点：干净母本与动态生成指南（2026-11-09）

- **父目标**：AI DM 按玩家意图和当前事实生成可玩内容；网页执行空间操作、规则、表现与持久后果，保持连续游玩。
- **用户决定**：一次性测试不保留，除非确有长期借鉴价值；厌恶过度测试、调试；新跑团必须干净独立；网页动态生成需要具体执行文档。
- **当前路线**：保留产品源码、规则、模板、正式备团素材；提炼可复用接法；删除试玩/QA/备份/统计与旧运行态。旧“继续三军试玩、继续扩大测试”的下一步全部已被取代。
- **已完成**：停止 62775 试玩服务；编写并接入 `dm_guide/网页动态生成执行指南.md`；同步 README、启动提示词、架构、桥接与存档说明。必要的 F/G 工程输入移到 `tests/fixtures/active_enemies/`，既有测试不再读根目录旧敌卡。
- **保留理由**：`active_effects.py` 及感知/弹道/伤害/生命周期接入是可复用的产品实现；`phase_sight` 是短小的完整接法示例，默认不授予角色。现有测试源码仅作为维护工具保留，不扩建、不作为开团步骤。
- **重要实现事实**：`--root` 控制角色、状态、日志及能力注册表；网页与 Python 核心仍来自母本。旧 save_manager/dice_engine CLI 固定写母本，不能用于独立战役。NPC 暂停不会锁住玩家按钮。新目录与玩家 ID 隔离浏览器草稿 scope。
- **清理阻塞**：两次 PowerShell 删除均被自动审批拒绝，返回 `blocked by policy`，未执行。saves/playtests、tools/web_backup、旧参考产物、根目录旧敌人和 QA 文件仍在磁盘，不能称已清理。固定范围清理脚本为 `tools/cleanup_playtest_artifacts.ps1`，本轮不再绕过拒绝执行。
- **验证结果**：夹具迁移的既有单项流程 `test_web_bridge.Integration.test_complete_flow_from_real_enemy_cards` 通过；修改的 Python 文件、清理脚本仅做语法核对，文档本地链接有效。不运行整套测试、不创建新试玩；脚本未执行。62775 不再监听。
- **下一步**：在用户本地执行清理脚本后核对空运行态；真正开团时再建立新的 `saves/campaigns/<campaign_id>/`，创建真实角色。当前没有新战役，不替用户推进剧情。

## 持续约束

已有事实、资源、骰点和先攻不能为展示重置；隐藏信息不能从预览、按钮或回执泄漏。一次性裁定复用事务，反复使用的机制才补必要代码。检查证明受检行为，不能代替真实体验或用户审美认可。新内容的规则、费用、目标、持续、可见信息、后果和表现一起落实；没有已实现读取位置的字段不算新机制。
