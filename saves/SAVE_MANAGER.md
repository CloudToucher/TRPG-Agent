# 存档系统说明

## 新战役与旧归档的区别

新跑团使用 `saves/campaigns/<campaign_id>/` 独立目录。网页用 `web_bridge.py --root <战役目录>` 运行，每次事务自动保存；继续游戏只需读取该目录并恢复服务，不重新绑定场景或投先攻。角色、场景、能力定义、日志、回执和未完成后果随战役保留，准备步骤见[网页动态生成执行指南](../dm_guide/网页动态生成执行指南.md)。

以下 `save_manager.py` 命令仅操作母本根目录的旧运行态。该工具目前没有 `--root` 参数，也不会自动归档 `campaigns/` 中的独立战役。切换独立战役时先停当前服务，再启动目标根；不混用旧剪切命令，不用测试副本开新团。

## 存档机制

存档是**剪切操作**，不是复制：
- `archive`：将运行态文件移到归档目录，同战役只保留最新一份（单槽位）
- `restore`：将归档文件移回运行态目录，读档后归档被消费

数据始终只在一个地方，不做备份和快照。

## 命令

```bash
# 查看当前运行态
python tools/save_manager.py status

# 存档（剪切当前局到归档目录）
python tools/save_manager.py archive -c [campaign_id] \
  --main-roles "[角色名1+角色名2]" \
  --ai-blip "[状态简述，≤20字]" \
  --note "[会话摘要]"

# 列出所有存档
python tools/save_manager.py list

# 读档（剪切归档回运行目录）
python tools/save_manager.py restore -c [campaign_id]
```

## campaign_id 建议

用简短的英文或拼音标识，如 `day3survivors`、`team_alpha`。

## 存档文件必须包含的区域

存档时 DM 必须填写"活跃状态提醒"，读档时立即恢复：

- **持续效果**：中毒/流血/污染等级/构式效果
- **生存计时**：距下次饥饿/口渴检定的剩余时间
- **手表状态**：当前积分、已解锁功能、未完成任务时限
- **NPC 承诺/任务时限**：未结算的约定
- **待兑现伏笔**：埋设但未揭示的关键线索

## 文件结构

```
saves/
├── SAVE_MANAGER.md              ← 本文件
├── save_initial_template.md     ← 存档格式模板
└── archives/                    ← 归档目录（自动生成）
    └── [campaign_id]/
        ├── manifest.json
        ├── summary.md
        └── data/                 ← 剪切过来的运行态文件
            ├── characters/active/
            ├── logs/
            ├── playground.md
            └── ...
```
