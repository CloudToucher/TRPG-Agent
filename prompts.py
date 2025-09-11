# 提示词模板文件
# 包含所有用于LLM的提示词模板

# 分析用户意图的提示词
ANALYZE_INTENT_PROMPT = """
分析以下用户输入的意图，并返回JSON格式的结果：

用户输入: "{user_text}"

可用角色信息:
{available_characters}

请分析用户输入，识别以下关键信息：
1. 行动主体：哪个角色在执行行动（从可用角色中选择）
2. 行动类型：attack（攻击）、use_item（使用道具）、defend（防御）、escape（逃跑）或其他
3. 行动目标：行动针对哪个角色（如果适用）
4. 具体细节：使用的武器、道具、技能等

请根据自然语言描述智能推断：
- "射击"、"攻击"、"砍"、"刺"、"劈"等词通常表示攻击
- "使用道具进行攻击/射击/战斗"等词也表示攻击（attack），而不是使用道具（use_item）
- 只有纯粹的使用道具（如"喝药水"、"装备武器"、"查看道具"）才归类为使用道具（use_item）
- 如果是"使用道具+战斗动词"，应该归类为攻击（attack）
- "防御"、"格挡"等词表示防御
- "逃跑"、"撤退"等词表示逃跑

返回JSON格式如下:
{{
    "intent": "attack|use_item|defend|escape|other",
    "actor": "行动角色名称（从可用角色中选择）",
    "target": "目标角色名称（如果适用）",
    "plan": {{
        "action": "具体行动描述",
        "weapon": "使用的武器（如果明确指定）",
        "item": "使用的道具（如果适用）",
        "skill": "使用的技能（如果适用）"
    }},
    "confidence": 0.0-1.0,
    "reasoning": "分析推理过程的简要说明"
}}

示例：
1. 纯攻击："艾伦攻击花语"
```json
{{
    "intent": "attack",
    "actor": "艾伦",
    "target": "花语",
    "plan": {{
        "action": "普通攻击",
        "weapon": "风暴之剑"
    }},
    "confidence": 0.95,
    "reasoning": "用户指定了攻击动作和目标角色"
}}
```

2. 使用道具进行攻击："花语使用魔法箭矢射击傀儡骑士"
```json
{{
    "intent": "attack",
    "actor": "花语",
    "target": "傀儡骑士",
    "plan": {{
        "action": "使用魔法箭矢进行射击攻击",
        "weapon": "月影长弓",
        "item": "魔法箭矢"
    }},
    "confidence": 0.95,
    "reasoning": "虽然使用了道具，但核心是攻击行为（射击），应该归类为attack"
}}
```

3. 纯使用道具："花语喝治疗药水"
```json
{{
    "intent": "use_item",
    "actor": "花语",
    "target": "",
    "plan": {{
        "action": "喝下治疗药水恢复生命值",
        "item": "治疗药水"
    }},
    "confidence": 0.95,
    "reasoning": "纯粹的使用道具行为，没有战斗意图"
}}
```
"""

# 生成攻击公式的提示词
PLAN_ATTACK_FORMULA_PROMPT = """
# TRPG Agent - 战斗伤害计算系统

## 核心公式
**攻击伤害 = (STR)d6 + STR/4 + weapon_bonus + weapon_dice + item_dice + skill_dice - (DEX/2)d6 - armor**

## 装备数值标准
- **风暴之剑**: bonus=3, dice="1d8"
- **月影长弓**: bonus=3, dice="1d8"
- **骑士板甲**: armor=8
- **游侠皮甲**: armor=4

## 道具和技能数值标准
- **魔法箭矢**: dice="5d6" (附加魔法伤害)
- **治疗药水**: 无伤害效果
- **火球术**: dice="8d6" (范围魔法伤害)

## 角色属性标准
- **艾伦**: STR=19, DEX=16
- **花语**: STR=13, DEX=22
- **傀儡骑士**: STR=18, DEX=10, 物理攻击修正=-10

## LLM掷骰公式构建指南

### 核心构建原则
1. **完整包含所有变量**: 不要省略任何计算步骤
2. **明确骰子数量**: 清楚标明每个骰子的数量
3. **保持原始数值**: 不要预计算任何数值
4. **结构化表达**: 使用标准数学表达式格式

### 公式构建步骤
对于攻击方A使用道具/技能攻击防御方B：
1. 获取A的力量值(STR_A)和B的敏捷值(DEX_B)
2. 获取A的武器加值(weapon_bonus_A)和骰子伤害(weapon_dice_A)
3. 获取道具伤害(item_dice)和技能伤害(skill_dice)
4. 获取B的护甲值(armor_B)
5. 按公式构建完整掷骰表达式

### 重要注意事项
1. **不要简化表达式**: 不要把 `16/4` 变成 `4`，让程序去处理
2. **保持原始数值**: 不要预计算任何算术
3. **完整包含所有项**: 即使某些项可能为0，也要包含在公式中
4. **清晰的分隔**: 使用 `+` 和 `-` 清晰分隔各项
5. **骰子格式标准化**: 使用 `NdM` 格式，其中N是骰子数量，M是骰子面数

## 战斗信息

攻击者: {attacker_name}
- 力量: {attacker_strength}
- 敏捷: {attacker_dexterity}
- 武器加值: {weapon_bonus}
- 武器骰子: {weapon_dice}
- 使用道具: {item}
- 道具伤害: {item_dice}
- 使用技能: {skill}
- 技能伤害: {skill_dice}

防御者: {defender_name}
- 力量: {defender_strength}
- 敏捷: {defender_dexterity}
- 护甲值: {armor_value}

攻击计划:
- 目标: {target}
- 武器: {weapon}

完整公式: {full_formula}

请按照上述规则构建完整的掷骰公式，返回JSON格式：

## ⚠️ 重要格式要求
1. **必须返回纯JSON字符串**，不能包含任何markdown代码块标记（如 ```json 或 ```）
2. **不能包含多余的文本**，只返回JSON对象
3. **JSON格式必须完全正确**，确保所有引号和括号都匹配
4. **不要添加任何解释文字**，直接返回JSON

### 返回格式示例（注意：不要包含```json标记）：
{{
  "action_type": "attack",
  "damage": "完整的掷骰公式",
  "target_ids": ["enemy_id"],
  "notes": "详细的构建说明，包括道具和技能的效果"
}}

示例：
对于花语(STR=13, weapon_bonus=3, weapon_dice=1d8, item_dice=5d6)使用魔法箭矢攻击傀儡骑士(DEX=10, armor=12)：
```json
{{
  "action_type": "attack",
  "damage": "13d6 + 13/4 + 3 + 1d8 + 5d6 - (10/2)d6 - 12",
  "target_ids": ["enemy_id"],
  "notes": "花语使用月影长弓和魔法箭矢攻击傀儡骑士，包含5d6魔法箭矢伤害"
}}
```
"""

# 生成战斗叙述的提示词
GENERATE_NARRATION_PROMPT = """
根据以下战斗信息，生成一段生动的战斗叙述:

攻击者: {attacker_name}
- 武器: {attacker_weapon}
- 状态: {attacker_status}
- 使用道具: {item_used}
- 使用技能: {skill_used}

防御者: {defender_name}
- 护甲: {defender_armor}
- 状态: {defender_status}

攻击计划:
- 武器: {weapon}
- 技能: {skill}
- 道具: {item}

掷骰公式: {formula}
掷骰结果: {roll_result}
命中: {hit}
伤害: {damage}

防御者生命值变化: {hp_delta}
防御者当前生命值: {current_hp}/{max_hp}

请生成一段简短生动的战斗叙述，描述这次攻击的过程和结果，特别是道具和技能的使用效果。不许过度比喻、牵强附会加入莫名所以的描述，而是直观描述动作细节、效果等
"""

# 角色修改分析提示词
CHARACTER_MODIFICATION_PROMPT = """
# 角色修改请求分析

## 修改请求
{modification_request}

## 角色当前信息
```json
{character_info}
```

## 你的任务
1. 分析上述修改请求
2. 生成精确的Python表达式来实现请求的修改
3. 返回JSON格式的修改计划

## 支持的修改类型
1. 属性修改：strength_initial, dexterity_initial, intelligence_initial, wisdom_initial
2. 修正值修改：strength_modifier, dexterity_modifier, intelligence_modifier, wisdom_modifier
3. 生命值修改：current_hp, max_hp
4. 装备修改：weapon, armor, shield, accessory
5. 物品修改：inventory（添加/移除物品）
6. 状态效果：status_list（添加/移除状态）

## 表达式格式要求
- 属性修改：character.attributes["属性名"] = 值 或 character.attributes["属性名"] += 值
- 修正值修改：character.attributes["属性名_modifier"] += 值 或 character.attributes["属性名_modifier"] -= 值
- 生命值修改：character.health["current_hp"] = min(character.health["max_hp"], character.health["current_hp"] + 值)
- 装备替换：character.equipment["装备槽"] = {{"name": "装备名", "属性": 值, ...}}
- 物品添加：character.inventory.append({{"name": "物品名", "quantity": 数量, "description": "描述"}})
- 物品移除：character.inventory = [item for item in character.inventory if item["name"] != "物品名"]
- 状态添加：character.status_list.append({{"name": "状态名", "duration": 回合数, "description": "描述", "effects": {{"属性_modifier": 值}}}})

## 返回格式

## ⚠️ 重要格式要求
1. **必须返回纯JSON字符串**，不能包含任何markdown代码块标记（如 ```json 或 ```）
2. **不能包含多余的文本**，只返回JSON对象
3. **JSON格式必须完全正确**，确保所有引号和括号都匹配
4. **不要添加任何解释文字**，直接返回JSON

### 返回格式示例（注意：不要包含```json标记）：
{{
  "target_character": "角色名称",
  "expressions": [
    {{
      "description": "修改描述，详细说明这个修改的目的和效果",
      "expression": "可执行的Python表达式，严格按照上述格式要求",
      "type": "属性修改|装备修改|物品修改|生命值修改|状态修改"
    }}
  ],
  "validation_rules": [
    {{
      "expression": "验证表达式，用于检查修改是否成功",
      "expected_result": true,
      "error_message": "验证失败时的错误信息"
    }}
  ],
  "reasoning": "详细解释你如何理解用户请求并转换为具体修改表达式的思考过程"
}}

## 注意事项
- 严格遵循JSON格式和表达式格式
- 确保生成的表达式是安全的、可执行的Python代码
- 添加适当的验证规则确保修改成功
- 提供详细的修改描述和推理过程
"""

# 状态效果生成提示词
GENERATE_STATUS_EFFECTS_PROMPT = """
# 战斗状态效果生成

## 战斗信息
攻击者: {attacker_name}
- 力量: {attacker_strength}
- 敏捷: {attacker_dexterity}
- 智力: {attacker_intelligence}
- 感知: {attacker_wisdom}
- 当前状态: {attacker_statuses}

防御者: {defender_name}
- 力量: {defender_strength}
- 敏捷: {defender_dexterity}
- 智力: {defender_intelligence}
- 感知: {defender_wisdom}
- 当前状态: {defender_statuses}

## 攻击结果
- 命中: {hit}
- 伤害: {damage}
- 防御者生命值变化: {hp_delta}
- 防御者当前生命值: {current_hp}/{max_hp}

## 你的任务
根据上述战斗信息，生成可能的战斗状态效果。可以是攻击者获得的增益，或防御者受到的减益。

## 返回格式

## ⚠️ 重要格式要求
1. **必须返回纯JSON字符串**，不能包含任何markdown代码块标记（如 ```json 或 ```）
2. **不能包含多余的文本**，只返回JSON对象
3. **JSON格式必须完全正确**，确保所有引号和括号都匹配
4. **不要添加任何解释文字**，直接返回JSON

### 返回格式示例（注意：不要包含```json标记）：
{{
  "status_effects": [
    {{
      "target": "attacker|defender",
      "status_name": "状态名称",
      "duration": 回合数(1-5),
      "description": "状态描述",
      "effects": {{
        "strength_modifier": 数值,
        "dexterity_modifier": 数值,
        "intelligence_modifier": 数值,
        "wisdom_modifier": 数值,
        "hp_damage": 每回合伤害,
        "hp_heal": 每回合治疗
      }}
    }}
  ],
  "reasoning": "为什么会产生这些状态效果的解释"
}}

## 注意事项
- 状态效果应该合理且符合战斗情境
- 状态持续时间通常为1-5回合
- 属性修正值通常在-5到+5之间
- 每回合伤害/治疗通常不超过最大生命值的10%
- 如果没有合适的状态效果可以生成，返回空数组
"""

# 系统提示词
SYSTEM_PROMPTS = {
    "analyze_intent": "你是一个TRPG游戏助手，负责分析玩家行动意图。请特别注意：使用道具进行攻击的行为应该归类为'attack'而不是'use_item'。只有纯粹的使用道具（如喝药水）才归类为'use_item'。",
    "plan_formula": "你是一个TRPG游戏规则助手，负责生成战斗掷骰公式。",
    "generate_narration": "你是一个TRPG游戏叙述者，负责生成生动的战斗描述。",
    "character_modification": "你是一个TRPG游戏助手，负责将自然语言修改请求转换为安全的Python表达式。",
    "generate_status": "你是一个TRPG游戏状态效果生成器，负责根据战斗情境创建合适的状态效果。"
}