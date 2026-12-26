# Claude Code：动态 TRPG 主持与扩展

网页动态游戏是主体，常规执行由本地规则引擎完成，不恢复"每步 AI 审批"旧方案，不重生成近似前端，沿用真实代码增量修改。

**项目布局**：本目录为正式项目。`web-client/` 已校验工作副本，`web/` 停用，`D:/web` 原版只读。详细协议 → `tools/WEB_BRIDGE.md`。

**职责分工**：AI 负责剧情叙事、NPC 意图、未定义效果、规则冲突和程序扩展；网页服务自动执行移动/攻击/扣弹/记账，不替代玩家按回合。

**文件安全**：修改前核对工作树并保留无关改动；不批量生成备份目录；不覆盖无关 YAML/Markdown；不打印 `.env`；修改角色/Python 核心前先暂停 NPC；角色文件编辑自动同步并暂停 NPC；核心 Python 改后重启服务；战役根的 `game_extensions.py` 热加载；前端自动刷新。

**能力与装备**：新能力须有玩家实际获得依据，先扩展 `game_extensions.py` 再加 `web_abilities`；独立保留各弹匣余弹，`magazines` 缺失须补真实值，不从 `spare_mags` 推测；不把未知效果猜成确定规则。

**战斗交接**：结束后读 `runtime/web/handoffs`，继续叙事，裁定掉落，再以 `story` 事件确认交回。玩家暂停后直接在本对话说即可，无需重填网页表单。

**正式存档**：新跑团在 `saves/campaigns/<campaign_id>/` 建独立运行态，所有桥接命令带 `--root`；不把 `tests/` 或旧试玩搬进正式剧情。动态接入先读 `dm_guide/网页动态生成执行指南.md`。旧 `save_manager.py`、`dice_engine.py` CLI 固定写母本，不能用于独立战役。母本 DM 备忘是空模板，本局事实写战役目录。测试通过不等于正式存档已完成。

---

## ⚡ AI 干预清单（每次介入按序执行）

1. `python -B -X utf8 tools/web_bridge.py --root saves/campaigns/<campaign_id> context` — 读游标、暂停标志、角色文件、待处理效果
2. 从输出记录当前 `revision` 号（构造 JSON 必填）
3. 需编辑文件时，先确认 NPC 已暂停
4. 构造 JSON：唯一 `id`、正确 `expected_revision`、私有 `reason`、公开 `narration`
5. `python -B -X utf8 tools/web_bridge.py --root saves/campaigns/<campaign_id> apply 相对路径.json` — 裁决文件路径相对战役根
6. 确认输出包含 **`written`** — 未见此字不算写入完成

## ❌ 禁止清单（最高注意力）

- **不恢复"每步 AI 审批"** — 玩家动作由网页直接执行
- **不重生成近似前端** — 核对既有改动后增量修改真实代码
- **不把 JSON 示例字段直接用于正式角色** — 示例是结构说明，必须替换为真实内容
- **不把同一动作在 CLI 和网页重复结算**
- **不从 `spare_mags` 推测 `magazines` 余弹**
- **不把 `tests/` 测试人物迁入正式存档**
