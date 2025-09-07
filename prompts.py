# 提示词模板文件
# 包含所有用于LLM的提示词模板

# 分析用户意图的提示词
ANALYZE_INTENT_PROMPT = """
分析以下用户输入的意图，并返回JSON格式的结果：

用户输入: "{user_text}"

请将意图分类为以下之一：attack（进攻）、defend（防御）、escape（逃跑）或other（其他）。
如果是进攻，请提供进攻计划（目标、武器、技能等）。

返回JSON格式如下:
{{
    "intent": "attack|defend|escape|other",
    "plan": {{
        "target": "目标名称",
        "weapon": "使用的武器",
        "skill": "使用的技能"
    }}
}}
"""

# 生成攻击公式的提示词
PLAN_ATTACK_FORMULA_PROMPT = """
根据以下战斗信息，生成一个严格语法的掷骰公式（如 "3+1d6-2d6"）:

攻击者: {attacker_name}
- 力量: {attacker_strength}
- 敏捷: {attacker_dexterity}
- 智力: {attacker_intelligence}
- 感知: {attacker_wisdom}
- 武器: {weapon_info}
- 攻击加值: {attack_bonus}

防御者: {defender_name}
- 力量: {defender_strength}
- 敏捷: {defender_dexterity}
- 智力: {defender_intelligence}
- 感知: {defender_wisdom}
- 防御值: {defender_defense}

攻击计划:
- 目标: {target}
- 武器: {weapon}
- 技能: {skill}

请生成一个严格语法的掷骰公式，表示此次攻击的命中和伤害计算。
格式要求：只返回公式本身，如 "3+1d6-2d6"，不要包含任何其他文本。

注意：不要在公式中直接减去防御值，防御值会在后续步骤中单独处理。
"""

# 生成战斗叙述的提示词
GENERATE_NARRATION_PROMPT = """
根据以下战斗信息，生成一段生动的战斗叙述:

攻击者: {attacker_name}
- 武器: {attacker_weapon}
- 状态: {attacker_status}

防御者: {defender_name}
- 护甲: {defender_armor}
- 状态: {defender_status}

攻击计划:
- 武器: {weapon}
- 技能: {skill}

掷骰公式: {formula}
掷骰结果: {roll_result}
命中: {hit}
伤害: {damage}

防御者生命值变化: {hp_delta}
防御者当前生命值: {current_hp}/{max_hp}

请生成一段简短生动的战斗叙述，描述这次攻击的过程和结果。
"""

# 系统提示词
SYSTEM_PROMPTS = {
    "analyze_intent": "你是一个TRPG游戏助手，负责分析玩家行动意图。",
    "plan_formula": "你是一个TRPG游戏规则助手，负责生成战斗掷骰公式。",
    "generate_narration": "你是一个TRPG游戏叙述者，负责生成生动的战斗描述。"
}
