import os
import json
import random
import re
import time
from typing import Dict, List, Any, Tuple, Annotated, TypedDict, Optional
from enum import Enum

from langgraph.graph import StateGraph, END
from langgraph.graph.message import add_messages
import operator

from openai import OpenAI
from character import Character
from prompts import (
    ANALYZE_INTENT_PROMPT,
    PLAN_ATTACK_FORMULA_PROMPT,
    GENERATE_NARRATION_PROMPT,
    SYSTEM_PROMPTS,
)

# 配置日志
import logging

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
    handlers=[logging.FileHandler("battle.log"), logging.StreamHandler()],
)
logger = logging.getLogger("battle_graph")


# 定义状态类型
class BattleState(TypedDict):
    input: Dict  # 用户输入
    context: Dict  # 上下文（规则、角色等）
    analysis: Dict  # 分析结果
    attack: Dict  # 攻击相关
    effects: Dict  # 效果相关
    summary: Dict  # 总结
    telemetry: Dict  # 可观测性数据


# 工具：公式解析器/掷骰器
class DiceRoller:
    @staticmethod
    def parse_and_roll(formula: str) -> Dict:
        """解析掷骰公式并计算结果

        Args:
            formula: 掷骰公式，如 "3+1d6-2d6"

        Returns:
            Dict: 包含详细结果的字典
        """
        logger.info(f"开始解析掷骰公式: {formula}")
        try:
            start_time = time.time()

            # 初始化结果
            result = {
                "detail": [],
                "total": 0,
                "hit": False,
                "damage": 0,
                "formula": formula,
                "success": True,
            }

            # 解析公式
            # 匹配掷骰表达式，如 1d6, 2d10, (22/2)d6 等
            dice_pattern = r"\(?(\d+(?:\.\d+)?(?:/\d+)?)\)?d(\d+)"

            # 替换掷骰表达式为实际结果
            def roll_dice(match):
                dice_expr = match.group(0)  # 完整的匹配表达式，如 "19d6" 或 "(22/2)d6"
                num_dice_expr = match.group(1)  # 骰子数量表达式，如 "19" 或 "22/2"
                dice_sides = int(match.group(2))

                # 计算骰子数量（可能包含表达式，如 22/2）
                try:
                    num_dice = int(
                        float(eval(num_dice_expr.replace("/", "//")))
                    )  # 使用整数除法
                except:
                    logger.error(f"无法计算骰子数量表达式: {num_dice_expr}")
                    num_dice = 1

                rolls = [random.randint(1, dice_sides) for _ in range(num_dice)]

                # 记录详细信息
                roll_detail = {
                    "expression": dice_expr,
                    "rolls": rolls,
                    "sum": sum(rolls),
                }
                result["detail"].append(roll_detail)

                logger.info(f"掷骰: {dice_expr} = {rolls} (总和: {sum(rolls)})")
                return str(sum(rolls))

            # 替换所有掷骰表达式
            formula_with_rolls = re.sub(dice_pattern, roll_dice, formula)
            logger.info(f"替换后的公式: {formula_with_rolls}")

            # 计算最终结果（使用整数除法）
            total = eval(formula_with_rolls.replace("/", "//"))
            result["total"] = total

            # 默认设置伤害等于总值
            result["damage"] = max(0, total)

            # 默认命中判定（可根据规则调整）
            result["hit"] = total > 0

            end_time = time.time()
            logger.info(
                f"掷骰结果: 总值={total}, 命中={result['hit']}, 伤害={result['damage']}"
            )
            logger.info(f"掷骰耗时: {(end_time - start_time)*1000:.2f}ms")

            return result
        except Exception as e:
            logger.error(f"掷骰出错: {str(e)}")
            return {"success": False, "error": str(e), "formula": formula}


# 工具：战斗执行器
class CombatExecutor:
    @staticmethod
    def apply_effects(
        attacker: Character, defender: Character, roll_result: Dict
    ) -> Dict:
        """应用战斗效果

        Args:
            attacker: 攻击方角色
            defender: 防守方角色
            roll_result: 掷骰结果

        Returns:
            Dict: 应用效果后的变更
        """
        logger.info(f"开始应用战斗效果: {attacker.name} -> {defender.name}")
        start_time = time.time()

        changes = {
            "hp_delta": 0,
            "shield_delta": 0,
            "status_delta": [],
            "items_delta": [],
        }

        # 如果命中，应用伤害
        if roll_result.get("hit", False):
            damage = roll_result.get("damage", 0)
            logger.info(f"伤害值: {damage}")

            # 注意：防御减伤已经在LLM生成的公式中考虑，这里不再重复计算
            # 直接应用伤害
            defender.take_damage(damage)
            changes["hp_delta"] = -damage

            logger.info(
                f"{defender.name}受到{damage}点伤害，当前生命值: {defender.current_hp}/{defender.max_hp}"
            )
        else:
            logger.info("攻击未命中")

        end_time = time.time()
        logger.info(f"应用战斗效果耗时: {(end_time - start_time)*1000:.2f}ms")

        return changes


# 工具：状态/物品更新器
class StatusModifier:
    def __init__(self):
        """初始化状态修改器"""
        pass

    def update(self, character: Character, changes: Dict) -> Dict:
        """更新角色状态和物品

        Args:
            character: 要更新的角色
            changes: 已有的变更

        Returns:
            Dict: 更新后的变更
        """
        logger.info(f"开始更新{character.name}的状态和物品")
        start_time = time.time()

        # 处理状态持续时间和过期状态
        expired_statuses = []
        status_effects = []
        total_hp_change = 0

        # 遍历状态列表，检查过期状态
        i = 0
        while i < len(character.status_list):
            status = character.status_list[i]

            # 递减持续时间
            if status.get("duration", 0) > 0:
                status["duration"] -= 1

            # 如果状态过期，移除并还原属性修改
            if status.get("duration", 0) <= 0:
                expired_status = character.status_list.pop(i)
                self._revert_status_effects(character, expired_status)
                expired_statuses.append(expired_status["name"])
                logger.info(f"状态过期移除: {expired_status['name']}")
            else:
                i += 1

                # 处理持续效果
                effects = status.get("effects", {})
                if "hp_damage" in effects:
                    damage = effects["hp_damage"]
                    total_hp_change -= damage
                    status_effects.append(f"{status['name']}造成{damage}点伤害")
                    character.current_hp -= damage
                    character.current_hp = max(0, character.current_hp)
                    logger.info(
                        f"{status['name']}效果: {character.name}受到{damage}点伤害"
                    )

                if "hp_regen" in effects:
                    healing = effects["hp_regen"]
                    total_hp_change += healing
                    status_effects.append(f"{status['name']}恢复{healing}点生命值")
                    character.current_hp += healing
                    character.current_hp = min(character.max_hp, character.current_hp)
                    logger.info(
                        f"{status['name']}效果: {character.name}恢复{healing}点生命值"
                    )

        # 更新changes
        if total_hp_change != 0:
            changes["hp_delta"] = changes.get("hp_delta", 0) + total_hp_change

        changes["status_effects"] = status_effects
        changes["expired_statuses"] = expired_statuses

        # 生成状态汇总
        changes["status_summary"] = self._get_status_summary(character)

        end_time = time.time()
        logger.info(f"状态更新耗时: {(end_time - start_time)*1000:.2f}ms")

        return changes

    def apply_status_from_llm(
        self, character: Character, status_data: Dict, source: str = "llm"
    ) -> Dict:
        """从LLM生成的状态数据应用状态效果

        Args:
            character: 目标角色
            status_data: LLM生成的状态数据，格式如：
                {
                    "status_name": "斗志昂扬",
                    "duration": 3,
                    "effects": {"strength_modifier": 2}
                }
            source: 状态来源

        Returns:
            Dict: 应用结果
        """
        logger.info(f"为{character.name}应用LLM生成的状态: {status_data}")

        # 验证并格式化状态数据
        status_name = status_data.get("status_name", "未知状态")
        duration = status_data.get("duration", 1)
        effects = status_data.get("effects", {})

        formatted_data = {"duration": duration, "effects": effects}

        # 创建状态对象并直接应用
        new_status = {
            "name": status_name,
            "description": status_data.get("description", f"{status_name}状态"),
            "duration": duration,
            "effects": effects,
            "source": source,
        }

        # 应用状态效果到角色属性
        self._apply_status_effects(character, new_status)

        # 添加到状态列表
        character.status_list.append(new_status)

        logger.info(f"状态应用成功: {status_name} ({duration}回合)")

        return {
            "success": True,
            "message": f"成功应用状态: {status_name}",
            "status": new_status,
        }

    def _apply_status_effects(self, character: Character, status: Dict):
        """应用状态效果到角色属性

        Args:
            character: 目标角色
            status: 状态对象
        """
        effects = status.get("effects", {})

        # 处理属性修正值
        for effect_name, value in effects.items():
            if effect_name.endswith("_modifier"):
                # 直接修改角色属性修正值
                if hasattr(character, effect_name):
                    current_value = getattr(character, effect_name)
                    setattr(character, effect_name, current_value + value)
                    logger.info(
                        f"应用{status['name']}: {effect_name} {current_value} -> {current_value + value}"
                    )

        # 处理生命值变化（一次性效果）
        if "hp_damage" in effects:
            damage = effects["hp_damage"]
            old_hp = character.current_hp
            character.current_hp -= damage
            character.current_hp = max(0, character.current_hp)
            logger.info(
                f"应用{status['name']}: 生命值 {old_hp} -> {character.current_hp}"
            )

        if "hp_heal" in effects:
            healing = effects["hp_heal"]
            old_hp = character.current_hp
            character.current_hp += healing
            character.current_hp = min(character.max_hp, character.current_hp)
            logger.info(
                f"应用{status['name']}: 生命值 {old_hp} -> {character.current_hp}"
            )

    def _revert_status_effects(self, character: Character, status: Dict):
        """还原状态效果（状态过期时调用）

        Args:
            character: 目标角色
            status: 过期状态对象
        """
        effects = status.get("effects", {})

        # 还原属性修正值
        for effect_name, value in effects.items():
            if effect_name.endswith("_modifier"):
                if hasattr(character, effect_name):
                    current_value = getattr(character, effect_name)
                    setattr(character, effect_name, current_value - value)
                    logger.info(
                        f"还原{status['name']}: {effect_name} {current_value} -> {current_value - value}"
                    )

    def _get_status_summary(self, character: Character) -> Dict:
        """获取角色状态汇总

        Args:
            character: 目标角色

        Returns:
            Dict: 状态汇总信息
        """
        total_modifiers = {}
        active_statuses = []

        for status in character.status_list:
            active_statuses.append(
                {
                    "name": status["name"],
                    "duration": status.get("duration", 0),
                    "description": status.get("description", ""),
                }
            )

            # 汇总属性修正值
            effects = status.get("effects", {})
            for effect_name, value in effects.items():
                if effect_name.endswith("_modifier"):
                    if effect_name not in total_modifiers:
                        total_modifiers[effect_name] = 0
                    total_modifiers[effect_name] += value

        return {
            "active_status_count": len(active_statuses),
            "active_statuses": active_statuses,
            "total_modifiers": total_modifiers,
        }


# LLM接口
class LLMInterface:
    def __init__(self, api_key=None, base_url="https://api.deepseek.com"):
        """初始化LLM接口

        Args:
            api_key: DeepSeek API密钥，默认为None（使用环境变量）
            base_url: DeepSeek API基础URL
        """
        self.client = OpenAI(api_key=api_key, base_url=base_url)
        logger.info(f"LLM接口初始化完成，使用API: {base_url}")

    def analyze_intent(
        self,
        user_text: str,
        available_characters: Dict[str, Character],
        rules: Dict = None,
    ) -> Dict:
        """分析用户意图

        Args:
            user_text: 用户输入文本
            available_characters: 可用角色字典 {角色名: 角色对象}
            rules: 规则对象

        Returns:
            Dict: 意图分析结果
        """
        logger.info(f"分析用户意图: '{user_text}'")
        start_time = time.time()

        # 测试阶段强制进攻（仅在没有明确角色信息时）
        if (
            rules
            and rules.get("testing_force_attack", False)
            and not available_characters
        ):
            logger.info("测试模式: 强制将意图设为进攻")
            return {
                "intent": "attack",
                "actor": (
                    list(available_characters.keys())[0]
                    if available_characters
                    else "attacker"
                ),
                "target": "defender",
                "plan": {
                    "action": "普通攻击",
                    "weapon": "默认武器",
                    "skill": "普通攻击",
                },
                "confidence": 0.8,
                "reasoning": "测试模式下的默认行为",
            }

        # 构建角色信息字符串
        characters_info = []
        for name, character in available_characters.items():
            char_info = f"- {name}: {character.get_character_status()}"
            if hasattr(character, "get_detailed_data"):
                char_info += (
                    f"\n  装备: {character.get_equipment_info().replace(chr(10), ', ')}"
                )
                char_info += (
                    f"\n  状态: {character.get_detailed_data().split(chr(10))[-1]}"
                )
            characters_info.append(char_info)

        characters_str = chr(10).join(characters_info)

        # 构建提示
        prompt = ANALYZE_INTENT_PROMPT.format(
            user_text=user_text, available_characters=characters_str
        )

        logger.info("调用LLM分析意图")

        try:
            # 调用LLM
            response = self.client.chat.completions.create(
                model="deepseek-chat",
                messages=[
                    {"role": "system", "content": SYSTEM_PROMPTS["analyze_intent"]},
                    {"role": "user", "content": prompt},
                ],
                stream=False,
            )

            # 解析响应
            content = response.choices[0].message.content
            logger.info(f"LLM响应: {content[:200]}...")  # 只记录前200个字符

            # 提取JSON部分
            json_match = re.search(r"```json\s*([\s\S]*?)\s*```|({[\s\S]*})", content)
            if json_match:
                json_str = json_match.group(1) or json_match.group(2)
                result = json.loads(json_str)
            else:
                # 尝试直接解析整个内容
                result = json.loads(content)

            end_time = time.time()
            logger.info(f"意图分析结果: {result}")
            logger.info(f"意图分析耗时: {(end_time - start_time)*1000:.2f}ms")

            return result

        except Exception as e:
            logger.error(f"解析LLM响应时出错: {str(e)}")
            # 返回默认值
            default_result = {
                "intent": "attack",
                "plan": {
                    "target": "defender",
                    "weapon": "默认武器",
                    "skill": "普通攻击",
                },
            }
            logger.info(f"使用默认意图: {default_result}")
            return default_result

    def plan_attack_formula(self, context: Dict, rules: Dict, plan: Dict) -> Dict:
        """生成攻击公式

        Args:
            context: 攻击上下文
            rules: 规则对象
            plan: 攻击计划

        Returns:
            Dict: 包含公式的字典
        """
        logger.info("开始生成攻击公式")
        start_time = time.time()

        # 提取角色信息
        attacker = context["attacker"]
        defender = context["defender"]

        # 获取武器信息
        weapon_bonus = 0
        weapon_dice = "1d4"

        if attacker.equipment["weapon"]:
            weapon = attacker.equipment["weapon"]
            weapon_bonus = weapon.get("bonus", 0)
            weapon_dice = weapon.get("dice", "1d4")

        # 获取道具信息
        item_bonus = 0
        item_dice = ""
        item_found = None
        if plan.get("item"):
            item_name = plan["item"]
            # 从背包中查找道具信息
            for inventory_item in attacker.inventory:
                if inventory_item["name"] == item_name:
                    item_found = inventory_item
                    # 根据道具描述智能推断效果
                    item_description = inventory_item.get("description", "").lower()
                    if "魔法箭矢" in item_name or "magic arrow" in item_description:
                        item_dice = "5d6"
                        item_bonus = 0
                    elif "药水" in item_name or "potion" in item_description:
                        # 治疗药水通常不造成伤害
                        item_dice = ""
                        item_bonus = 0
                    break

        # 获取技能信息
        skill_bonus = 0
        skill_dice = ""
        if plan.get("skill"):
            skill_name = plan["skill"]
            # 根据技能名称智能推断效果
            if "火球" in skill_name:
                skill_dice = "8d6"
                skill_bonus = 0

        logger.info(f"攻击者武器: bonus={weapon_bonus}, dice={weapon_dice}")
        logger.info(f"道具效果: bonus={item_bonus}, dice={item_dice}")
        logger.info(f"技能效果: bonus={skill_bonus}, dice={skill_dice}")

        # 获取防御者护甲信息
        armor_value = 0
        if defender.equipment["armor"]:
            armor_value = defender.equipment["armor"].get("armor", 0)

        logger.info(f"防御者护甲值: {armor_value}")

        # 构建完整的伤害公式
        damage_parts = []

        # 基础力量伤害
        strength_total = attacker.strength_initial + attacker.strength_modifier
        if strength_total > 0:
            damage_parts.append(f"{strength_total}d6")

        # 力量加成
        strength_modifier = max(0, (strength_total - 10) // 2)
        if strength_modifier > 0:
            damage_parts.append(str(strength_modifier))

        # 武器伤害
        if weapon_dice and weapon_dice != "1d4":
            damage_parts.append(weapon_dice)
        if weapon_bonus > 0:
            damage_parts.append(str(weapon_bonus))

        # 道具伤害
        if item_dice:
            damage_parts.append(item_dice)
        if item_bonus > 0:
            damage_parts.append(str(item_bonus))

        # 技能伤害
        if skill_dice:
            damage_parts.append(skill_dice)
        if skill_bonus > 0:
            damage_parts.append(str(skill_bonus))

        # 防御减伤
        defense_parts = []
        dexterity_total = defender.dexterity_initial + defender.dexterity_modifier
        if dexterity_total > 0:
            defense_parts.append(f"({dexterity_total}//2)d6")
        if armor_value > 0:
            defense_parts.append(str(armor_value))

        # 构建完整公式
        damage_formula = " + ".join(damage_parts) if damage_parts else "1d4"
        defense_formula = " + ".join(defense_parts) if defense_parts else "0"
        full_formula = (
            f"{damage_formula} - ({defense_formula})"
            if defense_formula != "0"
            else damage_formula
        )

        # 构建提示
        prompt = PLAN_ATTACK_FORMULA_PROMPT.format(
            attacker_name=attacker.name,
            attacker_strength=attacker.strength_initial + attacker.strength_modifier,
            attacker_dexterity=attacker.dexterity_initial + attacker.dexterity_modifier,
            weapon_bonus=weapon_bonus,
            weapon_dice=weapon_dice,
            defender_name=defender.name,
            defender_strength=defender.strength_initial + defender.strength_modifier,
            defender_dexterity=defender.dexterity_initial + defender.dexterity_modifier,
            armor_value=armor_value,
            target=plan.get("target", "defender"),
            weapon=plan.get("weapon", "默认武器"),
            item=plan.get("item", ""),
            skill=plan.get("skill", ""),
            item_dice=item_dice,
            skill_dice=skill_dice,
            full_formula=full_formula,
        )

        logger.info("调用LLM生成攻击公式")

        try:
            # 调用LLM
            response = self.client.chat.completions.create(
                model="deepseek-chat",
                messages=[
                    {"role": "system", "content": SYSTEM_PROMPTS["plan_formula"]},
                    {"role": "user", "content": prompt},
                ],
                stream=False,
            )

            # 解析响应
            content = response.choices[0].message.content.strip()
            logger.info(f"LLM返回的公式: {content}")

            # 解析JSON格式的响应
            try:
                json_result = json.loads(content)
                formula = json_result.get("damage", "")
                notes = json_result.get("notes", "")
                logger.info(f"解析成功 - 公式: {formula}, 说明: {notes}")

                # 验证公式语法
                formula_pattern = r"^[\d\+\-\*\/\(\)d\s]+$"
                if not re.match(formula_pattern, formula):
                    error_msg = f"公式语法不符合要求: {formula}"
                    logger.error(error_msg)
                    raise ValueError(error_msg)

            except json.JSONDecodeError:
                logger.warning(
                    f"LLM返回的不是有效JSON，使用原始内容作为公式: {content}"
                )
                formula = content
                # 验证公式语法
                formula_pattern = r"^[\d\+\-\*\/\(\)d\s]+$"
                if not re.match(formula_pattern, formula):
                    error_msg = f"公式语法不符合要求: {formula}"
                    logger.error(error_msg)
                    raise ValueError(error_msg)
            result = {
                "formula": formula,
                "meta": {
                    "weapon": (
                        plan.get("weapon", "默认武器")
                        if not attacker.equipment["weapon"]
                        else attacker.equipment["weapon"]["name"]
                    ),
                    "skill": plan.get("skill", "普通攻击"),
                    "weapon_bonus": (
                        attacker.equipment["weapon"].get("bonus", 0)
                        if attacker.equipment["weapon"]
                        else 0
                    ),
                    "weapon_dice": (
                        attacker.equipment["weapon"].get("dice", "1d4")
                        if attacker.equipment["weapon"]
                        else "1d4"
                    ),
                },
            }

            end_time = time.time()
            logger.info(f"生成攻击公式耗时: {(end_time - start_time)*1000:.2f}ms")

            return result

        except Exception as e:
            logger.error(f"生成攻击公式出错: {str(e)}")
            # 直接报错，不使用默认公式
            raise ValueError(f"生成攻击公式失败: {str(e)}")

    def generate_narration(self, state: Dict) -> Dict:
        """生成战斗叙述

        Args:
            state: 完整的战斗状态

        Returns:
            Dict: 包含叙述的字典
        """
        logger.info("开始生成战斗叙述")
        start_time = time.time()

        # 提取需要的信息，使用动态角色
        attacker = state["context"].get(
            "current_actor", state["context"].get("attacker")
        )
        defender = state["context"].get(
            "current_target", state["context"].get("defender")
        )

        # 如果没有找到动态角色，使用默认角色
        if not attacker and "attacker" in state["context"]:
            attacker = state["context"]["attacker"]
        if not defender and "defender" in state["context"]:
            defender = state["context"]["defender"]
        attack_plan = state["attack"]["plan"]
        formula = state["attack"]["formula"]
        roll_result = state["attack"]["roll_result"]
        changes = state["effects"]["changes"]

        # 获取装备信息
        attacker_weapon = "徒手"
        if attacker.equipment["weapon"]:
            attacker_weapon = attacker.equipment["weapon"]["name"]

        defender_armor = "无护甲"
        if defender.equipment["armor"]:
            defender_armor = defender.equipment["armor"]["name"]

        # 获取状态信息
        attacker_status = (
            "无特殊状态"
            if not attacker.status_list
            else ", ".join([s["name"] for s in attacker.status_list])
        )
        defender_status = (
            "无特殊状态"
            if not defender.status_list
            else ", ".join([s["name"] for s in defender.status_list])
        )

        # 获取道具和技能使用信息
        item_used = attack_plan.get("item", "")
        skill_used = attack_plan.get("skill", "")
        item_skill_info = ""
        if item_used:
            item_skill_info += f"使用道具: {item_used} "
        if skill_used:
            item_skill_info += f"使用技能: {skill_used} "
        if item_skill_info:
            item_skill_info = item_skill_info.strip()

        logger.info(
            f"攻击者: {attacker.name}, 武器: {attacker_weapon}, 状态: {attacker_status}"
        )
        logger.info(
            f"防御者: {defender.name}, 护甲: {defender_armor}, 状态: {defender_status}"
        )
        if item_skill_info:
            logger.info(f"道具/技能: {item_skill_info}")
        # 处理掷骰结果（可能没有total字段）
        if roll_result.get("success", True) and "total" in roll_result:
            roll_info = f"掷骰公式: {formula}, 结果: {roll_result['total']}, 命中: {roll_result.get('hit', False)}, 伤害: {roll_result.get('damage', 0)}"
        else:
            roll_info = f"掷骰公式: {formula}, 结果: {roll_result.get('error', '失败')}, 命中: False, 伤害: 0"

        logger.info(roll_info)
        logger.info(
            f"防御者生命值变化: {changes.get('hp_delta', 0)}, 当前: {defender.current_hp}/{defender.max_hp}"
        )

        # 构建提示
        # 处理掷骰结果的数值
        if roll_result.get("success", True) and "total" in roll_result:
            roll_result_value = roll_result["total"]
            hit_status = "是" if roll_result.get("hit", False) else "否"
            damage_value = roll_result.get("damage", 0)
        else:
            roll_result_value = roll_result.get("error", "失败")
            hit_status = "否"
            damage_value = 0

        prompt = GENERATE_NARRATION_PROMPT.format(
            attacker_name=attacker.name,
            attacker_weapon=attacker_weapon,
            attacker_status=attacker_status,
            item_used=attack_plan.get("item", ""),
            skill_used=attack_plan.get("skill", ""),
            defender_name=defender.name,
            defender_armor=defender_armor,
            defender_status=defender_status,
            weapon=attack_plan.get("weapon", attacker_weapon),
            skill=attack_plan.get("skill", "普通攻击"),
            item=attack_plan.get("item", ""),
            formula=formula,
            roll_result=roll_result_value,
            hit=hit_status,
            damage=damage_value,
            hp_delta=changes.get("hp_delta", 0),
            current_hp=defender.current_hp,
            max_hp=defender.max_hp,
        )

        logger.info("调用LLM生成战斗叙述")

        try:
            # 调用LLM
            response = self.client.chat.completions.create(
                model="deepseek-chat",
                messages=[
                    {"role": "system", "content": SYSTEM_PROMPTS["generate_narration"]},
                    {"role": "user", "content": prompt},
                ],
                stream=False,
            )

            # 解析响应
            narration = response.choices[0].message.content.strip()
            logger.info(f"生成的叙述: {narration[:100]}...")  # 只记录前100个字符

            result = {
                "narration": narration,
                "struct": {
                    "action": attack_plan.get("skill", "普通攻击"),
                    "weapon": attack_plan.get("weapon", attacker_weapon),
                    "damage": roll_result.get("damage", 0),
                    "hp_change": changes.get("hp_delta", 0),
                    "current_hp": defender.current_hp,
                    "max_hp": defender.max_hp,
                },
            }

            end_time = time.time()
            logger.info(f"生成战斗叙述耗时: {(end_time - start_time)*1000:.2f}ms")

            return result

        except Exception as e:
            logger.error(f"生成战斗叙述出错: {str(e)}")
            # 返回默认叙述
            default_narration = (
                f"{attacker.name}使用{attacker_weapon}攻击了{defender.name}，"
            )
            if roll_result.get("hit", False):
                default_narration += f"造成了{roll_result.get('damage', 0)}点伤害。"
                default_narration += f"{defender.name}的生命值变为{defender.current_hp}/{defender.max_hp}。"
            else:
                default_narration += "但未能命中。"

            logger.info(f"使用默认叙述: {default_narration}")

            return {
                "narration": default_narration,
                "struct": {
                    "action": attack_plan.get("skill", "普通攻击"),
                    "weapon": attack_plan.get("weapon", attacker_weapon),
                    "damage": roll_result.get("damage", 0),
                    "hp_change": changes.get("hp_delta", 0),
                    "current_hp": defender.current_hp,
                    "max_hp": defender.max_hp,
                },
            }

    def generate_status_effects(self, context: Dict, battle_description: str) -> Dict:
        """生成状态效果（用于处理LLM幻觉）

        Args:
            context: 战斗上下文
            battle_description: 战斗描述

        Returns:
            Dict: 生成的状态效果列表
        """
        logger.info("开始生成状态效果")
        start_time = time.time()

        # 使用动态角色
        attacker = context.get("current_actor", context.get("attacker"))
        defender = context.get("current_target", context.get("defender"))

        # 如果没有找到动态角色，使用默认角色
        if not attacker and "attacker" in context:
            attacker = context["attacker"]
        if not defender and "defender" in context:
            defender = context["defender"]

        # 获取角色详细信息
        attacker_status = attacker.get_detailed_data()
        defender_status = defender.get_detailed_data()

        # 获取角色装备信息
        attacker_equipment = ", ".join(
            [
                f"{slot}: {equip['name']}" if equip else f"{slot}: 无"
                for slot, equip in attacker.equipment.items()
            ]
        )

        defender_equipment = ", ".join(
            [
                f"{slot}: {equip['name']}" if equip else f"{slot}: 无"
                for slot, equip in defender.equipment.items()
            ]
        )

        # 获取现有状态信息
        attacker_current_statuses = (
            [
                f"{status['name']}({status.get('duration', 0)}回合)"
                for status in attacker.status_list
            ]
            if attacker.status_list
            else ["无"]
        )

        defender_current_statuses = (
            [
                f"{status['name']}({status.get('duration', 0)}回合)"
                for status in defender.status_list
            ]
            if defender.status_list
            else ["无"]
        )

        prompt = f"""
基于以下完整的战斗信息，为角色生成适当的状态效果：

=== 战斗场景 ===
{battle_description}

=== 攻击者详细信息 ===
{attacker_status}
装备: {attacker_equipment}
当前状态: {', '.join(attacker_current_statuses)}

=== 防御者详细信息 ===
{defender_status}
装备: {defender_equipment}
当前状态: {', '.join(defender_current_statuses)}

=== 生成规则 ===
请根据战斗结果和角色当前状态判断是否需要添加新状态效果：

状态效果类型：
1. 战斗增益状态（如斗志昂扬、狂暴、专注等）
2. 战斗减益状态（如中毒、流血、眩晕、虚弱等）
3. 装备/技能产生的持续状态
4. 生命值相关状态（如重伤、濒死等）

状态效果格式：
- 属性修正：strength_modifier, dexterity_modifier, intelligence_modifier, wisdom_modifier
- 持续效果：hp_damage（每回合伤害）, hp_regen（每回合恢复）
- 一次性效果：hp_heal（立即恢复）, hp_damage（立即伤害）

请返回JSON格式：
{{
  "attacker_statuses": [
    {{
      "status_name": "状态名称",
      "duration": 持续回合数,
      "effects": {{"属性修正类型": 数值}}
    }}
  ],
  "defender_statuses": [
    {{
      "status_name": "状态名称",
      "duration": 持续回合数,
      "effects": {{"属性修正类型": 数值}}
    }}
  ]
}}

注意：
- 只在有明确触发条件时才生成状态
- 状态持续时间通常为2-5回合
- 效果数值要合理（属性修正通常±1到±5）
- 如果不需要添加状态，返回空列表
"""

        try:
            response = self.client.chat.completions.create(
                model="deepseek-chat",
                messages=[
                    {
                        "role": "system",
                        "content": "你是一个TRPG游戏助手，负责根据战斗结果生成合理的状态效果。",
                    },
                    {"role": "user", "content": prompt},
                ],
                stream=False,
            )

            content = response.choices[0].message.content.strip()
            logger.info(f"LLM返回的状态效果: {content}")

            try:
                # 尝试直接解析JSON
                status_data = json.loads(content)
                logger.info("状态效果解析成功")

            except json.JSONDecodeError:
                # 如果直接解析失败，尝试提取JSON代码块
                logger.info("尝试提取JSON代码块...")
                import re

                json_match = re.search(r"```json\s*([\s\S]*?)\s*```", content)
                if json_match:
                    try:
                        status_data = json.loads(json_match.group(1))
                        logger.info("JSON代码块提取成功")
                    except json.JSONDecodeError:
                        logger.warning(f"JSON代码块解析失败: {json_match.group(1)}")
                        return {
                            "success": False,
                            "error": "Invalid JSON in code block",
                            "attacker_statuses": [],
                            "defender_statuses": [],
                            "warnings": ["JSON代码块解析失败"],
                        }
                else:
                    logger.warning(f"LLM返回的不是有效JSON: {content}")
                    return {
                        "success": False,
                        "error": "Invalid JSON format",
                        "attacker_statuses": [],
                        "defender_statuses": [],
                        "warnings": ["LLM返回格式错误"],
                    }

            # 验证状态数据
            validated_attacker = self._validate_status_list(
                status_data.get("attacker_statuses", [])
            )
            validated_defender = self._validate_status_list(
                status_data.get("defender_statuses", [])
            )

            end_time = time.time()
            logger.info(f"状态效果生成耗时: {(end_time - start_time)*1000:.2f}ms")

            return {
                "success": True,
                "attacker_statuses": validated_attacker["statuses"],
                "defender_statuses": validated_defender["statuses"],
                "warnings": validated_attacker["warnings"]
                + validated_defender["warnings"],
            }

        except Exception as e:
            logger.error(f"生成状态效果出错: {str(e)}")
            return {
                "success": False,
                "error": str(e),
                "attacker_statuses": [],
                "defender_statuses": [],
                "warnings": [str(e)],
            }

    def _validate_status_list(self, status_list: List) -> Dict:
        """验证状态列表

        Args:
            status_list: 状态列表

        Returns:
            Dict: 验证结果 {"statuses": [], "warnings": []}
        """
        result = {"statuses": [], "warnings": []}

        for status_data in status_list:
            if not isinstance(status_data, dict):
                result["warnings"].append(f"无效状态格式: {status_data}")
                continue

            status_name = status_data.get("status_name", "")
            duration = status_data.get("duration", 1)
            effects = status_data.get("effects", {})

            # 基础验证
            if not status_name:
                result["warnings"].append("状态名称不能为空")
                continue

            # 验证持续时间
            if not isinstance(duration, int) or duration < 1 or duration > 10:
                result["warnings"].append(f"状态持续时间无效: {duration}，应为1-10回合")
                duration = max(1, min(10, duration))  # 修正为合理值

            # 验证效果数据
            if not isinstance(effects, dict):
                result["warnings"].append(f"状态效果格式无效: {effects}")
                continue

            # 验证效果值
            validated_effects = {}
            for effect_name, value in effects.items():
                if not isinstance(value, (int, float)):
                    result["warnings"].append(f"效果值无效: {effect_name}={value}")
                    continue

                # 验证属性修正值范围
                if effect_name.endswith("_modifier"):
                    if not -10 <= value <= 10:
                        result["warnings"].append(
                            f"属性修正值超出范围: {effect_name}={value}，应在-10到10之间"
                        )
                        value = max(-10, min(10, value))  # 修正为合理值

                # 验证生命值效果
                if effect_name in ["hp_damage", "hp_heal", "hp_regen"]:
                    if value < 0:
                        result["warnings"].append(
                            f"生命值效果不能为负数: {effect_name}={value}"
                        )
                        continue

                validated_effects[effect_name] = value

            # 创建验证后的状态数据
            validated_status = {
                "status_name": status_name,
                "duration": duration,
                "description": status_data.get("description", f"{status_name}状态"),
                "effects": validated_effects,
            }

            result["statuses"].append(validated_status)

        return result


# 节点实现
def read_input(state: BattleState) -> BattleState:
    """读取输入节点"""
    # 简单校验输入
    if not state["input"].get("user_text"):
        state["input"]["user_text"] = "默认攻击"

    # 记录遥测数据
    if "events" not in state["telemetry"]:
        state["telemetry"]["events"] = []

    state["telemetry"]["events"].append(
        {
            "node": "ReadInput",
            "in_keys": ["input.user_text"],
            "out_keys": ["input.user_text"],
            "warnings": [],
            "duration_ms": 0,  # 实际应用中可添加计时
        }
    )

    return state


def analyze_intent(state: BattleState, llm_interface: LLMInterface) -> BattleState:
    """分析用户意图节点"""
    logger.info("=== AnalyzeIntent节点开始执行 ===")
    start_time = time.time()

    # 输入信息
    user_text = state["input"]["user_text"]
    rules = state["context"]["rules"]
    logger.info(f"节点输入: user_text='{user_text}', rules={rules}")

    # 获取可用角色信息
    available_characters = {}
    if "attacker" in state["context"]:
        attacker = state["context"]["attacker"]
        if hasattr(attacker, "name"):
            available_characters[attacker.name] = attacker

    if "defender" in state["context"]:
        defender = state["context"]["defender"]
        if hasattr(defender, "name"):
            available_characters[defender.name] = defender

    # 如果有其他可用角色，也添加进来
    if "available_characters" in state["context"]:
        available_characters.update(state["context"]["available_characters"])

    # 调用LLM分析意图
    analysis_result = llm_interface.analyze_intent(
        user_text, available_characters, rules
    )
    logger.info(f"LLM分析结果: {analysis_result}")

    # 更新状态
    intent = analysis_result.get("intent", "attack")
    actor = analysis_result.get("actor", "")
    target = analysis_result.get("target", "")
    plan = analysis_result.get("plan", {})

    state["analysis"]["intent"] = intent
    state["analysis"]["actor"] = actor
    state["analysis"]["target"] = target
    state["attack"]["plan"] = plan

    # 根据分析结果更新战斗上下文
    if actor and actor in available_characters:
        state["context"]["current_actor"] = available_characters[actor]

    if target and target in available_characters:
        state["context"]["current_target"] = available_characters[target]

    # 输出信息
    logger.info(f"节点输出: intent='{intent}', plan={plan}")

    end_time = time.time()
    duration_ms = (end_time - start_time) * 1000

    # 记录遥测数据
    state["telemetry"]["events"].append(
        {
            "node": "AnalyzeIntent",
            "in_keys": ["input.user_text", "context.rules"],
            "out_keys": ["analysis.intent", "attack.plan"],
            "input_data": {"user_text": user_text, "rules": rules},
            "output_data": {"intent": intent, "plan": plan},
            "warnings": [],
            "duration_ms": duration_ms,
        }
    )

    logger.info(f"执行时间: {duration_ms:.2f}ms")
    return state


# 执行进攻子图节点
class AttackSubgraph:
    @staticmethod
    def load_attack_context(state: BattleState) -> BattleState:
        """加载攻击上下文"""
        logger.info("=== LoadAttackContext节点开始执行 ===")
        start_time = time.time()

        # 输入信息
        context = state["context"]
        analysis = state["analysis"]
        logger.info(
            "节点输入: context={}, analysis={}".format(
                str(context)[:200] + "...", str(analysis)[:200] + "..."
            )
        )

        # 根据LLM分析结果设置实际的行动角色和目标
        warnings = []

        # 获取行动角色
        current_actor = None
        current_target = None

        if "current_actor" in context:
            current_actor = context["current_actor"]
        elif analysis.get("actor"):
            # 从可用角色中查找行动角色
            actor_name = analysis["actor"]
            if (
                "attacker" in context
                and hasattr(context["attacker"], "name")
                and context["attacker"].name == actor_name
            ):
                current_actor = context["attacker"]
            elif (
                "defender" in context
                and hasattr(context["defender"], "name")
                and context["defender"].name == actor_name
            ):
                current_actor = context["defender"]
            elif (
                "available_characters" in context
                and actor_name in context["available_characters"]
            ):
                current_actor = context["available_characters"][actor_name]

        # 获取目标角色
        if "current_target" in context:
            current_target = context["current_target"]
        elif analysis.get("target"):
            # 从可用角色中查找目标角色
            target_name = analysis["target"]
            if (
                "attacker" in context
                and hasattr(context["attacker"], "name")
                and context["attacker"].name == target_name
            ):
                current_target = context["attacker"]
            elif (
                "defender" in context
                and hasattr(context["defender"], "name")
                and context["defender"].name == target_name
            ):
                current_target = context["defender"]
            elif (
                "available_characters" in context
                and target_name in context["available_characters"]
            ):
                current_target = context["available_characters"][target_name]

        # 如果没有找到行动角色，使用默认的attacker
        if not current_actor and "attacker" in context:
            current_actor = context["attacker"]
            warnings.append("未找到指定的行动角色，使用默认攻击者")

        # 如果没有找到目标角色，使用默认的defender
        if not current_target and "defender" in context:
            current_target = context["defender"]
            warnings.append("未找到指定的目标角色，使用默认防御者")

        # 更新上下文
        if current_actor:
            context["current_actor"] = current_actor
        if current_target:
            context["current_target"] = current_target

        logger.info(f"行动角色: {current_actor.name if current_actor else 'None'}")
        logger.info(f"目标角色: {current_target.name if current_target else 'None'}")
        logger.info(f"上下文校验完成，警告数量: {len(warnings)}")

        # 输出信息
        logger.info("节点输出: 动态设置了行动角色和目标角色")

        end_time = time.time()
        duration_ms = (end_time - start_time) * 1000

        # 记录遥测数据
        state["telemetry"]["events"].append(
            {
                "node": "LoadAttackContext",
                "in_keys": [
                    "context.rules",
                    "context.attacker",
                    "context.defender",
                    "context.items",
                    "context.status",
                ],
                "out_keys": [],
                "input_data": context,
                "output_data": {},
                "warnings": warnings,
                "duration_ms": duration_ms,
            }
        )

        logger.info(f"执行时间: {duration_ms:.2f}ms")
        return state

    @staticmethod
    def plan_attack_formula(
        state: BattleState, llm_interface: LLMInterface
    ) -> BattleState:
        """生成攻击公式"""
        try:
            # 获取所需数据
            context = state["context"]
            rules = context["rules"]
            plan = state["attack"]["plan"]

            # 使用动态的行动角色和目标角色
            current_actor = context.get("current_actor", context.get("attacker"))
            current_target = context.get("current_target", context.get("defender"))

            # 如果当前上下文没有actor/target，使用默认的
            if not current_actor and "attacker" in context:
                current_actor = context["attacker"]
            if not current_target and "defender" in context:
                current_target = context["defender"]

            # 创建临时的上下文用于公式生成
            temp_context = context.copy()
            temp_context["attacker"] = current_actor
            temp_context["defender"] = current_target

            # 调用LLM生成公式
            formula_result = llm_interface.plan_attack_formula(
                temp_context, rules, plan
            )

            # 更新状态
            state["attack"]["formula"] = formula_result["formula"]
            if "meta" in formula_result:
                state["attack"]["meta"] = formula_result["meta"]

            # 记录遥测数据
            state["telemetry"]["events"].append(
                {
                    "node": "PlanAttackFormula",
                    "in_keys": ["context", "attack.plan"],
                    "out_keys": ["attack.formula", "attack.meta"],
                    "warnings": [],
                    "duration_ms": 0,
                }
            )

            return state

        except Exception as e:
            logger.error(f"PlanAttackFormula节点出错: {str(e)}")
            # 设置错误状态，让系统进入错误处理流程
            state["attack"]["error"] = str(e)
            state["attack"]["formula"] = ""  # 空公式表示出错

            # 记录遥测数据
            state["telemetry"]["events"].append(
                {
                    "node": "PlanAttackFormula",
                    "in_keys": ["context", "attack.plan"],
                    "out_keys": ["attack.error"],
                    "warnings": [str(e)],
                    "duration_ms": 0,
                }
            )

        return state

    @staticmethod
    def parse_and_roll(state: BattleState, dice_roller: DiceRoller) -> BattleState:
        """解析与计算掷骰"""
        # 检查是否有错误
        if "error" in state["attack"]:
            logger.warning(f"检测到错误，跳过掷骰: {state['attack']['error']}")
            # 设置空的掷骰结果
            state["attack"]["roll_result"] = {
                "success": False,
                "error": state["attack"]["error"],
                "formula": "",
            }
            # 记录遥测数据
            state["telemetry"]["events"].append(
                {
                    "node": "ParseAndRoll",
                    "in_keys": ["attack.formula"],
                    "out_keys": ["attack.roll_result"],
                    "warnings": [state["attack"]["error"]],
                    "duration_ms": 0,
                }
            )
            return state

        # 获取公式
        formula = state["attack"]["formula"]

        # 检查公式是否为空
        if not formula or formula.strip() == "":
            error_msg = "公式为空，无法进行掷骰"
            logger.error(error_msg)
            state["attack"]["roll_result"] = {
                "success": False,
                "error": error_msg,
                "formula": formula,
            }
            # 记录遥测数据
            state["telemetry"]["events"].append(
                {
                    "node": "ParseAndRoll",
                    "in_keys": ["attack.formula"],
                    "out_keys": ["attack.roll_result"],
                    "warnings": [error_msg],
                    "duration_ms": 0,
                }
            )
            return state

        # 调用掷骰器
        roll_result = dice_roller.parse_and_roll(formula)

        # 更新状态
        state["attack"]["roll_result"] = roll_result

        # 记录遥测数据
        state["telemetry"]["events"].append(
            {
                "node": "ParseAndRoll",
                "in_keys": ["attack.formula"],
                "out_keys": ["attack.roll_result"],
                "warnings": [],
                "duration_ms": 0,
            }
        )

        return state

    @staticmethod
    def apply_attack_effects(
        state: BattleState, combat_executor: CombatExecutor
    ) -> BattleState:
        """应用伤害/行为"""
        logger.info("=== ApplyAttackEffects节点开始执行 ===")
        start_time = time.time()

        # 检查是否有错误
        if "error" in state["attack"] or not state["attack"]["roll_result"].get(
            "success", True
        ):
            error_info = state["attack"].get("error", "掷骰失败")
            logger.warning(f"检测到错误，跳过伤害应用: {error_info}")

            # 设置空的变更结果
            state["effects"]["changes"] = {
                "hp_delta": 0,
                "shield_delta": 0,
                "status_delta": [],
                "items_delta": [],
                "error": error_info,
            }

            # 记录遥测数据
            state["telemetry"]["events"].append(
                {
                    "node": "ApplyAttackEffects",
                    "in_keys": [
                        "context.attacker",
                        "context.defender",
                        "attack.roll_result",
                    ],
                    "out_keys": ["effects.changes"],
                    "input_data": {"error": error_info},
                    "output_data": state["effects"]["changes"],
                    "warnings": [error_info],
                    "duration_ms": (time.time() - start_time) * 1000,
                }
            )

            logger.info(f"执行时间: {(time.time() - start_time)*1000:.2f}ms")
            return state

        # 使用动态的行动角色和目标角色
        attacker = state["context"].get(
            "current_actor", state["context"].get("attacker")
        )
        defender = state["context"].get(
            "current_target", state["context"].get("defender")
        )

        # 如果没有找到动态角色，使用默认角色
        if not attacker and "attacker" in state["context"]:
            attacker = state["context"]["attacker"]
        if not defender and "defender" in state["context"]:
            defender = state["context"]["defender"]

        roll_result = state["attack"]["roll_result"]
        logger.info(
            "节点输入: attacker={}, defender={}, roll_result={}".format(
                attacker.name if attacker else "None",
                defender.name if defender else "None",
                str(roll_result)[:100] + "...",
            )
        )

        # 调用战斗执行器
        changes = combat_executor.apply_effects(attacker, defender, roll_result)
        logger.info(f"战斗效果应用结果: {changes}")

        # 更新状态
        state["effects"]["changes"] = changes

        # 输出信息
        logger.info("节点输出: changes={}".format(str(changes)[:100] + "..."))

        end_time = time.time()
        duration_ms = (end_time - start_time) * 1000

        # 记录遥测数据
        state["telemetry"]["events"].append(
            {
                "node": "ApplyAttackEffects",
                "in_keys": [
                    "context.attacker",
                    "context.defender",
                    "attack.roll_result",
                ],
                "out_keys": ["effects.changes"],
                "input_data": {
                    "attacker": attacker.name,
                    "defender": defender.name,
                    "roll_result": roll_result,
                },
                "output_data": changes,
                "warnings": [],
                "duration_ms": duration_ms,
            }
        )

        logger.info(f"执行时间: {duration_ms:.2f}ms")
        return state

    @staticmethod
    def post_effect_adjudication(
        state: BattleState, status_modifier: StatusModifier, llm_interface: LLMInterface
    ) -> BattleState:
        """后效应判定与更新"""
        logger.info("=== PostEffectAdjudication节点开始执行 ===")
        logger.info(f"当前state keys: {list(state.keys())}")
        logger.info(f"state对象ID: {id(state)}")
        start_time = time.time()

        # 获取所需数据，使用动态角色
        attacker = state["context"].get(
            "current_actor", state["context"].get("attacker")
        )
        defender = state["context"].get(
            "current_target", state["context"].get("defender")
        )

        # 如果没有找到动态角色，使用默认角色
        if not attacker and "attacker" in state["context"]:
            attacker = state["context"]["attacker"]
        if not defender and "defender" in state["context"]:
            defender = state["context"]["defender"]

        changes = state["effects"]["changes"]
        battle_result = state["attack"]["roll_result"]

        # 1. 更新现有状态持续时间
        logger.info("更新现有状态持续时间")
        attacker_update = status_modifier.update(
            attacker,
            {"hp_delta": 0, "shield_delta": 0, "status_delta": [], "items_delta": []},
        )
        defender_update = status_modifier.update(defender, changes)

        # 更新状态
        state["effects"]["changes"] = defender_update

        # 2. 生成新的状态效果（通过LLM）
        logger.info("生成新的状态效果")
        battle_description = f"{attacker.name}使用{state['attack']['plan'].get('weapon', '武器')}攻击{defender.name}"
        if battle_result.get("success", False) and battle_result.get("hit", False):
            battle_description += f"，造成了{battle_result.get('damage', 0)}点伤害"
        else:
            battle_description += "，但未能造成伤害"

        # 调用LLM生成状态效果
        status_generation = llm_interface.generate_status_effects(
            state["context"], battle_description
        )

        if status_generation["success"]:
            logger.info(
                f"LLM生成了 {len(status_generation['attacker_statuses'])} 个攻击者状态，{len(status_generation['defender_statuses'])} 个防御者状态"
            )

            # 应用攻击者状态
            for status_data in status_generation["attacker_statuses"]:
                result = status_modifier.apply_status_from_llm(
                    attacker, status_data, "llm_battle"
                )
                if not result["success"]:
                    logger.warning(f"应用攻击者状态失败: {status_data}")

            # 应用防御者状态
            for status_data in status_generation["defender_statuses"]:
                result = status_modifier.apply_status_from_llm(
                    defender, status_data, "llm_battle"
                )
                if not result["success"]:
                    logger.warning(f"应用防御者状态失败: {status_data}")

            # 记录警告
            if status_generation["warnings"]:
                logger.warning(f"状态生成警告: {status_generation['warnings']}")

        else:
            logger.warning(
                f"状态效果生成失败: {status_generation.get('error', 'Unknown error')}"
            )

        # 4. 判断是否应用了效果
        has_effects = (
            len(attacker.status_list) > 0
            or len(defender.status_list) > 0
            or status_generation["success"]
            and (
                status_generation["attacker_statuses"]
                or status_generation["defender_statuses"]
            )
        )

        state["attack"]["apply_effects"] = has_effects

        end_time = time.time()
        duration_ms = (end_time - start_time) * 1000

        # 记录遥测数据
        state["telemetry"]["events"].append(
            {
                "node": "PostEffectAdjudication",
                "in_keys": [
                    "context.attacker",
                    "context.defender",
                    "effects.changes",
                    "attack.roll_result",
                ],
                "out_keys": ["effects.changes", "attack.apply_effects"],
                "input_data": {
                    "attacker_statuses": len(attacker.status_list),
                    "defender_statuses": len(defender.status_list),
                    "generated_attacker_statuses": len(
                        status_generation.get("attacker_statuses", [])
                    ),
                    "generated_defender_statuses": len(
                        status_generation.get("defender_statuses", [])
                    ),
                },
                "output_data": {
                    "apply_effects": has_effects,
                    "final_attacker_statuses": len(attacker.status_list),
                    "final_defender_statuses": len(defender.status_list),
                },
                "warnings": status_generation.get("warnings", []),
                "duration_ms": duration_ms,
            }
        )

        logger.info(f"执行时间: {duration_ms:.2f}ms")
        return state

    @staticmethod
    def handle_item_skill_usage(state: BattleState) -> BattleState:
        """处理道具和技能使用效果"""
        logger.info("=== HandleItemSkillUsage节点开始执行 ===")
        logger.info(f"当前state keys: {list(state.keys())}")
        logger.info(f"state对象ID: {id(state)}")
        start_time = time.time()

        # 输入信息
        context = state["context"]
        analysis = state["analysis"]
        plan = state["attack"]["plan"]

        # 获取当前角色
        current_actor = context.get("current_actor", context.get("attacker"))
        if not current_actor:
            logger.info("没有找到行动角色，跳过道具/技能处理")
            return state

        # 检查是否有道具或技能使用
        item_used = plan.get("item")
        skill_used = plan.get("skill")

        if not item_used and not skill_used:
            logger.info("本次行动没有使用道具或技能")
            return state

        logger.info(f"处理角色 {current_actor.name} 的道具/技能使用")
        logger.info(f"道具: {item_used}, 技能: {skill_used}")

        # 构建修改请求
        modification_requests = []

        if item_used:
            # 查找道具信息
            item_info = None
            for inv_item in current_actor.inventory:
                if inv_item["name"] == item_used:
                    item_info = inv_item
                    break

            if item_info:
                # 根据道具类型决定如何处理
                description = item_info.get("description", "").lower()

                if "魔法箭矢" in item_used or "magic arrow" in description:
                    # 魔法箭矢：消耗1个
                    # 获取角色完整信息用于LLM处理
                    character_info = current_actor.to_dict()
                    item_info_str = json.dumps(item_info, ensure_ascii=False, indent=2)
                    character_info_str = json.dumps(
                        character_info, ensure_ascii=False, indent=2
                    )

                    detailed_request = f"""
角色 {current_actor.name} 使用魔法箭矢道具，需要减少道具数量。

角色当前信息：
{character_info_str}

道具信息：
{item_info_str}

具体操作：将 {current_actor.name} 角色的魔法箭矢道具数量减少1个
"""

                    modification_requests.append(
                        {
                            "description": f"使用魔法箭矢，消耗1个",
                            "modification_request": detailed_request.strip(),
                            "item_name": item_used,
                        }
                    )
                elif "药水" in item_used or "potion" in description:
                    # 治疗药水：通常一次性消耗
                    # 获取角色完整信息用于LLM处理
                    character_info = current_actor.to_dict()
                    item_info_str = json.dumps(item_info, ensure_ascii=False, indent=2)
                    character_info_str = json.dumps(
                        character_info, ensure_ascii=False, indent=2
                    )

                    detailed_request = f"""
角色 {current_actor.name} 使用{item_used}道具，需要从背包中移除该道具。

角色当前信息：
{character_info_str}

道具信息：
{item_info_str}

具体操作：从 {current_actor.name} 角色的背包中移除道具"{item_used}"
"""

                    modification_requests.append(
                        {
                            "description": f"使用{item_used}，消耗1个",
                            "modification_request": detailed_request.strip(),
                            "item_name": item_used,
                        }
                    )

        if skill_used:
            # 技能通常不消耗物品，但可能有冷却或其他效果
            # 这里可以根据技能类型添加相应的效果
            if "火球" in skill_used:
                logger.info(f"技能 {skill_used} 使用，无需特殊处理")

        # 如果有修改请求，直接调用角色修改子图处理
        if modification_requests:
            logger.info(
                f"生成了 {len(modification_requests)} 个修改请求，开始直接处理道具消耗"
            )
            try:
                from character_modification_graph import (
                    create_character_modification_graph,
                    init_character_modification_state,
                )

                # 获取可用角色列表
                available_character_names = []
                available_characters = {}
                if current_actor:
                    available_character_names.append(current_actor.name)
                    available_characters[current_actor.name] = current_actor

                # 获取当前目标角色（如果有的话）
                current_target = context.get("current_target", context.get("defender"))
                if current_target:
                    available_character_names.append(current_target.name)
                    available_characters[current_target.name] = current_target

                # 处理每个修改请求
                for i, mod in enumerate(modification_requests):
                    modification_request = mod.get("modification_request", "")
                    description = mod.get("description", "")

                    logger.info(f"处理第{i+1}个修改请求: {description}")
                    logger.info(f"modification_request: '{modification_request}'")

                    if modification_request:
                        logger.info(f"调用角色修改子图处理: {description}")

                        # 创建角色修改子图
                        modification_graph = create_character_modification_graph()

                        # 初始化状态
                        mod_state = init_character_modification_state(
                            modification_request=modification_request,
                            available_characters=available_character_names,
                            characters=available_characters,
                        )

                        # 执行角色修改
                        result = modification_graph.invoke(mod_state)

                        if result.get("execution", {}).get("success", False):
                            logger.info(f"道具消耗执行成功: {description}")
                        else:
                            logger.error(f"道具消耗执行失败: {description}")
                            logger.error(
                                f"错误详情: {result.get('execution', {}).get('error', 'Unknown error')}"
                            )

            except ImportError as e:
                logger.error(f"无法导入角色修改子图: {e}")
            except Exception as e:
                logger.error(f"处理道具消耗时出错: {e}")
        else:
            logger.info("没有生成任何修改请求")

        end_time = time.time()
        duration_ms = (end_time - start_time) * 1000

        # 记录遥测数据
        state["telemetry"]["events"].append(
            {
                "node": "HandleItemSkillUsage",
                "in_keys": ["context.current_actor", "attack.plan"],
                "out_keys": [],
                "input_data": {"item": item_used, "skill": skill_used},
                "output_data": {
                    "modifications_processed": len(modification_requests),
                    "modifications": [
                        mod.get("description", "") for mod in modification_requests
                    ],
                },
                "warnings": [],
                "duration_ms": duration_ms,
            }
        )

        logger.info(f"执行时间: {duration_ms:.2f}ms")
        return state

    @staticmethod
    def summarize(state: BattleState) -> BattleState:
        """子图汇总"""
        logger.info("=== AttackSubgraph.Summarize节点开始执行 ===")
        start_time = time.time()

        # 输入信息
        attack_data = state["attack"]
        effects_data = state["effects"]
        logger.info(
            "节点输入: attack={}, effects={}".format(
                str(attack_data)[:200] + "...", str(effects_data)[:200] + "..."
            )
        )

        # 确保关键产物存在
        required_keys = ["formula", "roll_result"]
        warnings = []
        for key in required_keys:
            if key not in attack_data:
                warnings.append(f"Missing required attack data: {key}")
                logger.warning(f"缺少必要的攻击数据: {key}")

        logger.info(f"数据校验完成，警告数量: {len(warnings)}")

        # 输出信息（子图汇总节点不改变状态，只做校验）
        logger.info("节点输出: 无状态变更")

        end_time = time.time()
        duration_ms = (end_time - start_time) * 1000

        # 记录遥测数据
        state["telemetry"]["events"].append(
            {
                "node": "AttackSubgraph.Summarize",
                "in_keys": [
                    "attack.formula",
                    "attack.roll_result",
                    "effects.changes",
                    "attack.apply_effects",
                ],
                "out_keys": [],
                "input_data": {"attack": attack_data, "effects": effects_data},
                "output_data": {},
                "warnings": warnings,
                "duration_ms": duration_ms,
            }
        )

        logger.info(f"执行时间: {duration_ms:.2f}ms")
        return state


def summarize_narration(state: BattleState, llm_interface: LLMInterface) -> BattleState:
    """整理关键信息并生成描述"""
    # 调用LLM生成叙述
    summary_result = llm_interface.generate_narration(state)

    # 更新状态
    state["summary"] = summary_result

    # 记录遥测数据
    state["telemetry"]["events"].append(
        {
            "node": "SummarizeNarration",
            "in_keys": ["context", "attack", "effects"],
            "out_keys": ["summary.narration", "summary.struct"],
            "warnings": [],
            "duration_ms": 0,
        }
    )

    return state


# 错误处理函数
def handle_error(state: BattleState) -> BattleState:
    """处理错误并生成错误报告"""
    logger.error("=== 战斗系统错误处理 ===")

    # 收集所有错误信息
    errors = []

    # 检查主状态中的错误
    if "error" in state and state["error"]:
        errors.append(f"主流程错误: {state['error']}")

    # 检查分析结果中的错误
    if "analysis" in state and "error" in state["analysis"]:
        errors.append(f"意图分析错误: {state['analysis']['error']}")

    # 检查攻击子图中的错误
    if "attack" in state:
        if "error" in state["attack"] and state["attack"]["error"]:
            errors.append(f"攻击执行错误: {state['attack']['error']}")

        # 检查各个节点的结果
        for node_name in ["plan", "roll_result", "effects"]:
            if node_name in state["attack"] and isinstance(
                state["attack"][node_name], dict
            ):
                if (
                    "error" in state["attack"][node_name]
                    and state["attack"][node_name]["error"]
                ):
                    errors.append(
                        f"{node_name}节点错误: {state['attack'][node_name]['error']}"
                    )

    # 生成错误报告
    error_report = "\n".join(errors) if errors else "未知错误"

    logger.error(f"错误详情: {error_report}")

    # 在状态中记录错误信息
    state["error_report"] = {
        "has_errors": True,
        "error_count": len(errors),
        "errors": errors,
        "summary": error_report,
    }

    # 记录遥测数据
    if "telemetry" not in state:
        state["telemetry"] = {"events": []}

    state["telemetry"]["events"].append(
        {
            "node": "ErrorHandler",
            "in_keys": ["error", "analysis", "attack"],
            "out_keys": ["error_report"],
            "warnings": [],
            "duration_ms": 0,
        }
    )

    logger.error("=== 错误处理完成，战斗流程终止 ===")
    return state


# 路由函数
def route_on_intent(state: BattleState) -> str:
    """根据意图路由"""
    # 检查是否有错误，如果有错误则直接跳转到错误处理节点
    if "error" in state and state["error"]:
        logger.error(f"检测到错误，跳转到错误处理节点: {state['error']}")
        return "error_handler"

    intent = state["analysis"]["intent"]
    if intent == "attack":
        return "attack"
    else:
        return "other"


def route_on_attack_result(state: BattleState) -> str:
    """根据攻击结果路由"""
    # 检查攻击子图是否有错误
    if "attack" in state and "error" in state["attack"] and state["attack"]["error"]:
        logger.error(f"攻击过程中发生错误，跳转到错误处理: {state['attack']['error']}")
        return "error_handler"

    # 正常流程继续
    return "summarize_narration"


def route_attack_subgraph(state: BattleState) -> str:
    """攻击子图内部路由 - 检查错误并决定是否继续"""
    # 检查是否有错误发生
    if "attack" in state:
        # 检查各个阶段是否有错误
        for stage in ["plan", "roll_result", "effects"]:
            if stage in state["attack"] and isinstance(state["attack"][stage], dict):
                if (
                    "error" in state["attack"][stage]
                    and state["attack"][stage]["error"]
                ):
                    logger.error(
                        f"检测到{stage}阶段错误，终止攻击子图执行: {state['attack'][stage]['error']}"
                    )
                    # 设置错误标记，让父图知道发生了错误
                    state["attack"]["error"] = state["attack"][stage]["error"]
                    return "error_exit"  # 虽然实际不会到达，但为了逻辑完整性

    # 如果没有错误，继续正常流程
    return "continue"


# 创建战斗环节图
def create_battle_graph(llm_interface: LLMInterface) -> StateGraph:
    """创建战斗环节图

    Args:
        llm_interface: LLM接口对象

    Returns:
        StateGraph: 战斗环节图
    """
    # 创建工具实例
    dice_roller = DiceRoller()
    combat_executor = CombatExecutor()
    status_modifier = StatusModifier()

    # 创建子图（执行进攻）
    attack_subgraph = StateGraph(BattleState)

    # 添加子图节点
    attack_subgraph.add_node(
        "load_context", lambda state: AttackSubgraph.load_attack_context(state)
    )
    attack_subgraph.add_node(
        "plan_formula",
        lambda state: AttackSubgraph.plan_attack_formula(state, llm_interface),
    )
    attack_subgraph.add_node(
        "parse_roll", lambda state: AttackSubgraph.parse_and_roll(state, dice_roller)
    )
    attack_subgraph.add_node(
        "apply_effects",
        lambda state: AttackSubgraph.apply_attack_effects(state, combat_executor),
    )
    attack_subgraph.add_node(
        "handle_usage", lambda state: AttackSubgraph.handle_item_skill_usage(state)
    )
    attack_subgraph.add_node(
        "post_effect",
        lambda state: AttackSubgraph.post_effect_adjudication(
            state, status_modifier, llm_interface
        ),
    )
    attack_subgraph.add_node("summarize", lambda state: AttackSubgraph.summarize(state))

    # 设置子图边
    attack_subgraph.add_edge("load_context", "plan_formula")
    attack_subgraph.add_edge("plan_formula", "parse_roll")
    attack_subgraph.add_edge("parse_roll", "apply_effects")
    attack_subgraph.add_edge("apply_effects", "handle_usage")
    attack_subgraph.add_edge("handle_usage", "post_effect")
    attack_subgraph.add_edge("post_effect", "summarize")

    # 设置入口和出口
    attack_subgraph.set_entry_point("load_context")
    attack_subgraph.set_finish_point("summarize")

    # 编译子图
    attack_subgraph_compiled = attack_subgraph.compile()

    # 创建主图
    battle_graph = StateGraph(BattleState)

    # 添加主图节点
    battle_graph.add_node("read_input", read_input)
    battle_graph.add_node(
        "analyze_intent", lambda state: analyze_intent(state, llm_interface)
    )
    battle_graph.add_node("execute_attack", attack_subgraph_compiled)
    battle_graph.add_node(
        "summarize_narration", lambda state: summarize_narration(state, llm_interface)
    )
    battle_graph.add_node("error_handler", lambda state: handle_error(state))

    # 设置主图边
    battle_graph.add_edge("read_input", "analyze_intent")
    battle_graph.add_conditional_edges(
        "analyze_intent",
        route_on_intent,
        {
            "attack": "execute_attack",
            "other": "summarize_narration",
            "error_handler": "error_handler",
        },
    )
    battle_graph.add_conditional_edges(
        "execute_attack",
        route_on_attack_result,
        {
            "summarize_narration": "summarize_narration",
            "error_handler": "error_handler",
        },
    )
    battle_graph.add_edge("summarize_narration", END)
    battle_graph.add_edge("error_handler", END)  # 错误处理后直接结束

    # 设置入口
    battle_graph.set_entry_point("read_input")

    # 编译主图
    return battle_graph.compile()


# 初始化战斗状态
def init_battle_state(
    attacker: Character, defender: Character, rules: Dict = None
) -> BattleState:
    """初始化战斗状态

    Args:
        attacker: 攻击方角色
        defender: 防守方角色
        rules: 规则对象，默认为None

    Returns:
        BattleState: 初始化的战斗状态
    """
    if rules is None:
        rules = {
            "testing_force_attack": True,  # 测试阶段强制进攻
            "apply_mode": "real",  # 实际应用变更（可选：real/simulate）
        }

    return BattleState(
        input={"user_text": ""},
        context={
            "rules": rules,
            "attacker": attacker,
            "defender": defender,
            "items": [],
            "status": [],
        },
        analysis={"intent": ""},
        attack={"plan": {}, "formula": "", "roll_result": {}, "apply_effects": False},
        effects={"changes": {}},
        summary={"narration": "", "struct": {}},
        telemetry={"events": [], "spans": {}, "debug": {}},
    )
