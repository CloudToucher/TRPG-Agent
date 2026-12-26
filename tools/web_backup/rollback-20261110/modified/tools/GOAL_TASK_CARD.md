# 游戏体验父目标任务卡

## 当前检查点：修改后重启预览（2026-11-10）

- **本轮范围**：用户修改后重启已有 Boss 竞技场与 FX 实验室，沿用现有试玩存档。
- **已完成**：重启 `saves/playtests/boss-arena-01` 后台服务，PID `47624`，地址仍为 `http://127.0.0.1:52756`；旧 PID `46644` 已被替代。
- **启动修复**：新版环境浮尘属性 `dust` 与已有受击粒子方法 `dust()` 重名，初始化误读函数的 geometry 而崩溃；将环境浮尘属性统一改为 `ambientDust`。
- **启动验证**：使用本机 Edge 实际加载实验室，HTTP 200，生成 1 个画布和 111 个特效按钮，加载遮罩消失；点击“近战重击”完成，无页面脚本异常。其余演出与战斗规则尚未逐项验证。
- **下一步**：用户刷新预览页查看修改效果并反馈。本轮重启已完成；Git 初始化不属于本轮范围。

## 检查点：演出层升级与三方 Boss 竞技场（2026-11-09 晚）

- **本轮产出**：`web-client/src/polish.css`（视觉/手感层）、`fx-library.js`（特效原语 + 24 个 animation 键编排）、`fx-lab.html/js`（可视化预览页）、`scene.js` 演出升级、8 个新棋子模型；后端 `rules.factions=free_for_all` 三方敌对与胜负、`boss_pattern/skill_pattern` 技能轮转策略、`armor_bonus/evade_dice/attack_dice` 战局修正读取位、arena-demo-v1 十技能 + boss-demo-v1 六技能；`tools/create_boss_arena_playtest.py`；`.gitignore` + `tools/git_init.ps1` / `git_commit.ps1`。协议说明追加在 `tools/WEB_BRIDGE.md` 末节。
- **未验证**：本轮工具环境无法执行 Python/Node，所有改动仅经人工复读，未运行。首次 `create_boss_arena_playtest.py` 与打开 `/src/fx-lab.html` 若报错，优先修复而不是回退。
- **下一步**：用户本地执行 `tools/git_init.ps1`；生成隔离竞技场并实际试玩；在 fx-lab 逐个审视特效，按反馈删改数值与色彩。

## 上一检查点：干净母本与动态生成指南（2026-11-09）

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
