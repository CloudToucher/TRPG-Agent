# 骰池协议 v2

## 核心设计

本系统**只使用 d8**。骰子由玩家提前生成一批，AI 按序消耗。  
追骰机制（出 8 追加一枚）由工具自动处理，不额外消耗骰池。

---

## 生成骰池

```bash
python tools/dice_pool.py -o       # 标准骰池，写入 tools/dice_pool.md
python tools/dice_pool.py -o -l    # 大号骰池（数量翻倍）
python tools/dice_pool.py -o -a    # 追加到已有骰池
```

**标准骰池**：200 个 d8（约够 15-20 轮探索或 5-8 场战斗）  
生成后将 `tools/dice_pool.md` 内容发给 DM。

---

## 骰式语言（DSL）

### 基本表达式

```
(骰数表达式)d8 | 语义说明
```

骰数表达式是加减整数，支持：
- 字面量：`3`、`-2`
- 实体字段引用：`林立.str`、`警察丧尸A.armor`

**完整示例**：

```
(林立.base_dmg + 林立.str + 林立.melee + 2 - 警察丧尸A.armor - 1)d8 | 消防斧+力量+技能+偷袭-护甲-局促

→ 解析：(3 + 3 + 1 + 2 - 1 - 1)d8 = 7d8
→ 投骰：[6, 5, 3, 8, 2, 7, 4]
→ 追骰：8 → +6
→ 总和：6+5+3+8+6+2+7+4 = 41
→ 结果：41 | 7d8!，第4枚追骰得6
```

### 实体字段约定

角色卡 md 文件中必须有以下 YAML 数据块（供工具读取）：

```yaml
---
id: 林立
stats:
  str: 3
  agi: 2
  con: 3
  per: 2
  int: 2
  wil: 2
  hp: 21
  hp_max: 21
  sp: 8
  sp_max: 8
  ep: 14
  ep_max: 14
  pp: 0
skills:
  melee: 2
  shoot: 0
  evade: 1
  block: 0
  first_aid: 0
  search: 1
  stealth: 0
  survive: 0
  lockpick: 0
  mechanic: 0
  electronic: 0
  medicine: 0
  knowledge: 0
  persuade: 0
  intimidate: 0
  insight: 1
  construct: 0
equipment:
  weapon: 铁管
  base_dmg: 2
  armor: 0
tier: 0
xp: 0
---
```

工具通过解析 YAML frontmatter 读取字段，角色卡叙事内容在 frontmatter 之后。  
同类敌人用后缀区分：`警察丧尸A`、`警察丧尸B`——对应 `assets/active_enemies/` 下的临时文件。

### ⚠️ 技能等级 vs. 骰池贡献骰数

**`skills.*` 字段存储技能等级（0–5），不是骰池贡献骰数。**

骰池贡献骰数 = `max(0, 技能等级 − 1)`（`01_数值体系§四`）：

| 技能等级 | 名称 | 骰池贡献 |
|---|---|---|
| 0 | 未受训 | +0 骰（且有取最低值惩罚） |
| 1 | 入门 | +0 骰 |
| 2 | 熟练 | +1 骰 |
| 3 | 精通 | +2 骰 |
| 4 | 大师 | +3 骰 |
| 5 | 宗师 | +4 骰 |

**构建骰池时的正确做法：**

```
# 大壮近战攻击池（melee等级=2 → 贡献+1骰）
攻击池 = str(4) + skill_bonus_dice(melee=2→1) + 情境 = 5d8 + 情境

# 错误做法：直接用 大壮.melee（得到等级值2，计算多1骰）
# 正确写法：stat("大壮","str") + skill_bonus_dice("大壮","melee") + context
```

**在骰式表达式（DSL）中**，推荐直接写骰数字面量，由 DM 提前换算：

```
(大壮.base_dmg + 大壮.str + 1 + 偷袭2)d8 | 砍刀+STR4+近战熟练+偷袭
→  (2     +  4   + 1 + 2)d8 = 9d8
       ↑                ↑
   base_dmg=2         melee等级2→贡献1骰，手动写"1"
```

**工具调用：**
```bash
python tools/dice_engine.py skill_dice 大壮 melee
# 输出：大壮.melee: 等级=2  骰池贡献=+1d8
```

### 检定池表达式

```
check(林立.per + 林立.search + 1)d8 vs DN18 | 搜索房间，光线充足

→ 解析：(2 + 1 + 1)d8 = 4d8
→ 投骰：[5, 8, 3, 7]
→ 追骰：8 → +4
→ 总和：5+8+4+3+7 = 27
→ 判定：27 ≥ 18(困难) → 成功（稳妥）
```

---

## 工具实现规范

脚本位置：`tools/dice_engine.py`

### 接口

```python
roll(expr: str) -> RollResult
# expr: "(3+2-1)d8" 或含实体引用的完整表达式（实体数据直接从文件读取）
# 返回结构化结果
```

```python
stat(entity_id: str, field: str) -> int | float
# 从 characters/active/ 或 assets/active_enemies/ 读取字段原始值
# ⚠️ 技能字段返回的是等级（0–5），不是骰池贡献骰数

stat_update(entity_id: str, field: str, delta: int, reason: str) -> dict
# 修改字段，返回 {old, new, max}，自动写入系统日志

skill_bonus_dice(entity_id: str, skill_name: str) -> int
# 把技能等级转为骰池贡献骰数 = max(0, level − 1)
# 示例：大壮.melee=2(熟练) → 1d8
# 命令行：python dice_engine.py skill_dice 大壮 melee
```

### `RollResult` 结构

```json
{
  "expr_raw": "(林立.base_dmg + 林立.str + 1)d8",
  "expr_resolved": "(2+3+1)d8 = 6d8",
  "dice_count": 6,
  "rolls": [5, 8, 3, 6, 2, 7],
  "explodes": [{"index": 1, "trigger": 8, "bonus_roll": 4}],
  "total": 35,
  "breakdown": "5+8+4(追骰)+3+6+2+7=35",
  "crits": 1,
  "fumbles": 0
}
```

### 自动日志写入

每次 `roll()` 调用自动追加到 `logs/system/system_YYYYMMDD.md`：

```
[07:46] [roll] 林立→警察丧尸A 伤害 (2+3+1+2-1)d8=7d8 → [5,8!,3,6,2,7,4]+追[4]=39 扣HP:39-1(护甲)=38
```

---

## DM 使用方式

DM **不需要手动管理骰子消耗**，工具自动完成。DM 只需要：

1. 语义构建骰式表达式（决定成分）
2. 调用工具执行（工具消耗骰池、追骰、记录日志）
3. 将结果嵌入叙事输出

### 输出格式约定

战斗伤害：
```
🎲 (林立.base_dmg + 林立.str + 林立.melee + 偷袭2 - 警察丧尸A.armor - 局促1)d8
   = 7d8! → [6,5,3,8,2,7,4]+[追骰:6] = 41
```

技能检定：
```
🎲 check (林立.per + 林立.search + 光线1)d8 vs DN18
   = 4d8! → [5,8,3,7]+[追骰:4] = 27 → 困难成功（稳妥）
```

---

## 骰池不足提醒

工具自动检查剩余骰子数，低于 20 时在结果中附加提醒：
> `⚠ 骰池剩余 18 个 d8，建议运行 python tools/dice_pool.py -o -a 补充`
