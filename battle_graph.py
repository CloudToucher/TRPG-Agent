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
    SYSTEM_PROMPTS
)

# 配置日志
import logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
    handlers=[
        logging.FileHandler("battle.log"),
        logging.StreamHandler()
    ]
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
                "success": True
            }
            
            # 解析公式
            # 匹配掷骰表达式，如 1d6, 2d10 等
            dice_pattern = r'(\d+)d(\d+)'
            
            # 替换掷骰表达式为实际结果
            def roll_dice(match):
                num_dice = int(match.group(1))
                dice_sides = int(match.group(2))
                rolls = [random.randint(1, dice_sides) for _ in range(num_dice)]
                
                # 记录详细信息
                roll_detail = {
                    "expression": f"{num_dice}d{dice_sides}",
                    "rolls": rolls,
                    "sum": sum(rolls)
                }
                result["detail"].append(roll_detail)
                
                logger.info(f"掷骰: {num_dice}d{dice_sides} = {rolls} (总和: {sum(rolls)})")
                return str(sum(rolls))
            
            # 替换所有掷骰表达式
            formula_with_rolls = re.sub(dice_pattern, roll_dice, formula)
            logger.info(f"替换后的公式: {formula_with_rolls}")
            
            # 计算最终结果
            total = eval(formula_with_rolls)
            result["total"] = total
            
            # 默认设置伤害等于总值
            result["damage"] = max(0, total)
            
            # 默认命中判定（可根据规则调整）
            result["hit"] = total > 0
            
            end_time = time.time()
            logger.info(f"掷骰结果: 总值={total}, 命中={result['hit']}, 伤害={result['damage']}")
            logger.info(f"掷骰耗时: {(end_time - start_time)*1000:.2f}ms")
            
            return result
        except Exception as e:
            logger.error(f"掷骰出错: {str(e)}")
            return {
                "success": False,
                "error": str(e),
                "formula": formula
            }

# 工具：战斗执行器
class CombatExecutor:
    @staticmethod
    def apply_effects(attacker: Character, defender: Character, roll_result: Dict) -> Dict:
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
            "items_delta": []
        }
        
        # 如果命中，应用伤害
        if roll_result.get("hit", False):
            damage = roll_result.get("damage", 0)
            logger.info(f"伤害值: {damage}")
            
            # 注意：防御减伤已经在LLM生成的公式中考虑，这里不再重复计算
            # 直接应用伤害
            defender.take_damage(damage)
            changes["hp_delta"] = -damage
            
            logger.info(f"{defender.name}受到{damage}点伤害，当前生命值: {defender.current_hp}/{defender.max_hp}")
        else:
            logger.info("攻击未命中")
        
        end_time = time.time()
        logger.info(f"应用战斗效果耗时: {(end_time - start_time)*1000:.2f}ms")
        
        return changes

# 工具：状态/物品更新器
class StatusItemUpdater:
    @staticmethod
    def update(character: Character, changes: Dict) -> Dict:
        """更新角色状态和物品
        
        Args:
            character: 要更新的角色
            changes: 已有的变更
            
        Returns:
            Dict: 更新后的变更
        """
        logger.info(f"开始更新{character.name}的状态和物品")
        start_time = time.time()
        
        # 更新状态持续时间
        old_status_count = len(character.status_list)
        character.update_status_duration()
        new_status_count = len(character.status_list)
        
        if old_status_count != new_status_count:
            logger.info(f"状态更新: {old_status_count} -> {new_status_count} (移除了{old_status_count - new_status_count}个过期状态)")
        
        # 处理状态效果（例如：流血、中毒等）
        status_effects = []
        for status in character.status_list:
            logger.info(f"处理状态: {status['name']} (剩余回合: {status['duration']})")
            
            if "流血" in status["name"]:
                bleed_damage = 5  # 假设流血每回合造成5点伤害
                character.take_damage(bleed_damage)
                changes["hp_delta"] -= bleed_damage
                status_effects.append(f"流血造成{bleed_damage}点伤害")
                logger.info(f"流血效果: {character.name}受到{bleed_damage}点伤害，当前生命值: {character.current_hp}/{character.max_hp}")
            
            # 可以添加更多状态效果处理
        
        changes["status_effects"] = status_effects
        
        end_time = time.time()
        logger.info(f"状态更新耗时: {(end_time - start_time)*1000:.2f}ms")
        
        return changes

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
        
    def analyze_intent(self, user_text: str, rules: Dict) -> Dict:
        """分析用户意图
        
        Args:
            user_text: 用户输入文本
            rules: 规则对象
            
        Returns:
            Dict: 意图分析结果
        """
        logger.info(f"分析用户意图: '{user_text}'")
        start_time = time.time()
        
        # 测试阶段强制进攻
        if rules.get("testing_force_attack", True):
            logger.info("测试模式: 强制将意图设为进攻")
            return {
                "intent": "attack",
                "plan": {
                    "target": "defender",
                    "weapon": "默认武器",
                    "skill": "普通攻击"
                }
            }
        
        # 构建提示
        prompt = ANALYZE_INTENT_PROMPT.format(user_text=user_text)
        
        logger.info("调用LLM分析意图")
        
        try:
            # 调用LLM
            response = self.client.chat.completions.create(
                model="deepseek-chat",
                messages=[
                    {"role": "system", "content": SYSTEM_PROMPTS["analyze_intent"]},
                    {"role": "user", "content": prompt}
                ],
                stream=False
            )
            
            # 解析响应
            content = response.choices[0].message.content
            logger.info(f"LLM响应: {content[:100]}...")  # 只记录前100个字符
            
            # 提取JSON部分
            json_match = re.search(r'```json\s*([\s\S]*?)\s*```|({[\s\S]*})', content)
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
                    "skill": "普通攻击"
                }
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
        weapon_info = "徒手"
        weapon_damage = "1d4"
        weapon_bonus = 0
        
        if attacker.equipment["weapon"]:
            weapon = attacker.equipment["weapon"]
            weapon_info = f"{weapon['name']} (伤害: {weapon['damage']}, 加值: {weapon.get('bonus', 0)})"
            weapon_damage = weapon['damage']
            weapon_bonus = weapon.get('bonus', 0)
            
        logger.info(f"攻击者武器: {weapon_info}")
        logger.info(f"防御者防御值: {defender.get_defense()}")
        
        # 获取攻击加值
        attack_bonus = attacker.get_attack_bonus()
        logger.info(f"攻击加值: {attack_bonus}")
        
        # 构建提示
        prompt = PLAN_ATTACK_FORMULA_PROMPT.format(
            attacker_name=attacker.name,
            attacker_strength=attacker.strength_initial + attacker.strength_modifier,
            attacker_dexterity=attacker.dexterity_initial + attacker.dexterity_modifier,
            attacker_intelligence=attacker.intelligence_initial + attacker.intelligence_modifier,
            attacker_wisdom=attacker.wisdom_initial + attacker.wisdom_modifier,
            weapon_info=weapon_info,
            attack_bonus=attack_bonus,
            defender_name=defender.name,
            defender_strength=defender.strength_initial + defender.strength_modifier,
            defender_dexterity=defender.dexterity_initial + defender.dexterity_modifier,
            defender_intelligence=defender.intelligence_initial + defender.intelligence_modifier,
            defender_wisdom=defender.wisdom_initial + defender.wisdom_modifier,
            defender_defense=defender.get_defense(),
            target=plan.get("target", "defender"),
            weapon=plan.get("weapon", "默认武器"),
            skill=plan.get("skill", "普通攻击")
        )
        
        logger.info("调用LLM生成攻击公式")
        
        try:
            # 调用LLM
            response = self.client.chat.completions.create(
                model="deepseek-chat",
                messages=[
                    {"role": "system", "content": SYSTEM_PROMPTS["plan_formula"]},
                    {"role": "user", "content": prompt}
                ],
                stream=False
            )
            
            # 解析响应
            content = response.choices[0].message.content.strip()
            logger.info(f"LLM返回的公式: {content}")
            
            # 验证公式语法
            formula_pattern = r'^[\d\+\-\*\/\(\)d\s]+$'
            if not re.match(formula_pattern, content):
                logger.warning(f"公式语法不符合要求: {content}")
                # 如果不符合语法，使用基于武器的默认公式
                default_formula = f"{attack_bonus}+{weapon_damage}"
                logger.info(f"使用默认公式: {default_formula}")
                content = default_formula
            
            result = {
                "formula": content,
                "meta": {
                    "weapon": plan.get("weapon", "默认武器") if not attacker.equipment["weapon"] else attacker.equipment["weapon"]["name"],
                    "skill": plan.get("skill", "普通攻击"),
                    "attack_bonus": attack_bonus,
                    "weapon_damage": weapon_damage
                }
            }
            
            end_time = time.time()
            logger.info(f"生成攻击公式耗时: {(end_time - start_time)*1000:.2f}ms")
            
            return result
            
        except Exception as e:
            logger.error(f"生成攻击公式出错: {str(e)}")
            # 使用默认公式
            default_formula = f"{attack_bonus}+{weapon_damage}"
            logger.info(f"使用默认公式: {default_formula}")
            
            return {
                "formula": default_formula,
                "meta": {
                    "weapon": plan.get("weapon", "默认武器") if not attacker.equipment["weapon"] else attacker.equipment["weapon"]["name"],
                    "skill": plan.get("skill", "普通攻击"),
                    "attack_bonus": attack_bonus,
                    "weapon_damage": weapon_damage
                }
            }
    
    def generate_narration(self, state: Dict) -> Dict:
        """生成战斗叙述
        
        Args:
            state: 完整的战斗状态
            
        Returns:
            Dict: 包含叙述的字典
        """
        logger.info("开始生成战斗叙述")
        start_time = time.time()
        
        # 提取需要的信息
        attacker = state["context"]["attacker"]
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
        attacker_status = "无特殊状态" if not attacker.status_list else ", ".join([s["name"] for s in attacker.status_list])
        defender_status = "无特殊状态" if not defender.status_list else ", ".join([s["name"] for s in defender.status_list])
        
        logger.info(f"攻击者: {attacker.name}, 武器: {attacker_weapon}, 状态: {attacker_status}")
        logger.info(f"防御者: {defender.name}, 护甲: {defender_armor}, 状态: {defender_status}")
        logger.info(f"掷骰公式: {formula}, 结果: {roll_result['total']}, 命中: {roll_result.get('hit', False)}, 伤害: {roll_result.get('damage', 0)}")
        logger.info(f"防御者生命值变化: {changes.get('hp_delta', 0)}, 当前: {defender.current_hp}/{defender.max_hp}")
        
        # 构建提示
        prompt = GENERATE_NARRATION_PROMPT.format(
            attacker_name=attacker.name,
            attacker_weapon=attacker_weapon,
            attacker_status=attacker_status,
            defender_name=defender.name,
            defender_armor=defender_armor,
            defender_status=defender_status,
            weapon=attack_plan.get("weapon", attacker_weapon),
            skill=attack_plan.get("skill", "普通攻击"),
            formula=formula,
            roll_result=roll_result["total"],
            hit="是" if roll_result.get("hit", False) else "否",
            damage=roll_result.get("damage", 0),
            hp_delta=changes.get("hp_delta", 0),
            current_hp=defender.current_hp,
            max_hp=defender.max_hp
        )
        
        logger.info("调用LLM生成战斗叙述")
        
        try:
            # 调用LLM
            response = self.client.chat.completions.create(
                model="deepseek-chat",
                messages=[
                    {"role": "system", "content": SYSTEM_PROMPTS["generate_narration"]},
                    {"role": "user", "content": prompt}
                ],
                stream=False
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
                    "max_hp": defender.max_hp
                }
            }
            
            end_time = time.time()
            logger.info(f"生成战斗叙述耗时: {(end_time - start_time)*1000:.2f}ms")
            
            return result
            
        except Exception as e:
            logger.error(f"生成战斗叙述出错: {str(e)}")
            # 返回默认叙述
            default_narration = f"{attacker.name}使用{attacker_weapon}攻击了{defender.name}，"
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
                    "max_hp": defender.max_hp
                }
            }

# 节点实现
def read_input(state: BattleState) -> BattleState:
    """读取输入节点"""
    # 简单校验输入
    if not state["input"].get("user_text"):
        state["input"]["user_text"] = "默认攻击"
    
    # 记录遥测数据
    if "events" not in state["telemetry"]:
        state["telemetry"]["events"] = []
    
    state["telemetry"]["events"].append({
        "node": "ReadInput",
        "in_keys": ["input.user_text"],
        "out_keys": ["input.user_text"],
        "warnings": [],
        "duration_ms": 0  # 实际应用中可添加计时
    })
    
    return state

def analyze_intent(state: BattleState, llm_interface: LLMInterface) -> BattleState:
    """分析用户意图节点"""
    logger.info("=== AnalyzeIntent节点开始执行 ===")
    start_time = time.time()

    # 输入信息
    user_text = state["input"]["user_text"]
    rules = state["context"]["rules"]
    logger.info(f"节点输入: user_text='{user_text}', rules={rules}")

    # 调用LLM分析意图
    analysis_result = llm_interface.analyze_intent(user_text, rules)
    logger.info(f"LLM分析结果: {analysis_result}")

    # 更新状态
    intent = analysis_result.get("intent", "attack")
    plan = analysis_result.get("plan", {})

    state["analysis"]["intent"] = intent
    state["attack"]["plan"] = plan

    # 输出信息
    logger.info(f"节点输出: intent='{intent}', plan={plan}")

    end_time = time.time()
    duration_ms = (end_time - start_time) * 1000

    # 记录遥测数据
    state["telemetry"]["events"].append({
        "node": "AnalyzeIntent",
        "in_keys": ["input.user_text", "context.rules"],
        "out_keys": ["analysis.intent", "attack.plan"],
        "input_data": {"user_text": user_text, "rules": rules},
        "output_data": {"intent": intent, "plan": plan},
        "warnings": [],
        "duration_ms": duration_ms
    })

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
        logger.info("节点输入: context={}".format(str(context)[:200] + "..."))

        # 校验必要数据
        required_keys = ["attacker", "defender", "rules"]
        warnings = []
        for key in required_keys:
            if key not in context:
                warnings.append(f"Missing required context: {key}")
                logger.warning(f"缺少必要的上下文数据: {key}")

        logger.info(f"上下文校验完成，警告数量: {len(warnings)}")

        # 输出信息（状态没有改变，所以输出与输入相同）
        logger.info("节点输出: 无状态变更")

        end_time = time.time()
        duration_ms = (end_time - start_time) * 1000

        # 记录遥测数据
        state["telemetry"]["events"].append({
            "node": "LoadAttackContext",
            "in_keys": ["context.rules", "context.attacker", "context.defender", "context.items", "context.status"],
            "out_keys": [],
            "input_data": context,
            "output_data": {},
            "warnings": warnings,
            "duration_ms": duration_ms
        })

        logger.info(f"执行时间: {duration_ms:.2f}ms")
        return state
    
    @staticmethod
    def plan_attack_formula(state: BattleState, llm_interface: LLMInterface) -> BattleState:
        """生成攻击公式"""
        # 获取所需数据
        context = state["context"]
        rules = context["rules"]
        plan = state["attack"]["plan"]
        
        # 调用LLM生成公式
        formula_result = llm_interface.plan_attack_formula(context, rules, plan)
        
        # 更新状态
        state["attack"]["formula"] = formula_result["formula"]
        if "meta" in formula_result:
            state["attack"]["meta"] = formula_result["meta"]
        
        # 记录遥测数据
        state["telemetry"]["events"].append({
            "node": "PlanAttackFormula",
            "in_keys": ["context", "attack.plan"],
            "out_keys": ["attack.formula", "attack.meta"],
            "warnings": [],
            "duration_ms": 0
        })
        
        return state
    
    @staticmethod
    def parse_and_roll(state: BattleState, dice_roller: DiceRoller) -> BattleState:
        """解析与计算掷骰"""
        # 获取公式
        formula = state["attack"]["formula"]
        
        # 调用掷骰器
        roll_result = dice_roller.parse_and_roll(formula)
        
        # 更新状态
        state["attack"]["roll_result"] = roll_result
        
        # 记录遥测数据
        state["telemetry"]["events"].append({
            "node": "ParseAndRoll",
            "in_keys": ["attack.formula"],
            "out_keys": ["attack.roll_result"],
            "warnings": [],
            "duration_ms": 0
        })
        
        return state
    
    @staticmethod
    def apply_attack_effects(state: BattleState, combat_executor: CombatExecutor) -> BattleState:
        """应用伤害/行为"""
        logger.info("=== ApplyAttackEffects节点开始执行 ===")
        start_time = time.time()

        # 输入信息
        attacker = state["context"]["attacker"]
        defender = state["context"]["defender"]
        roll_result = state["attack"]["roll_result"]
        logger.info("节点输入: attacker={}, defender={}, roll_result={}".format(
            attacker.name,
            defender.name,
            str(roll_result)[:100] + "..."
        ))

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
        state["telemetry"]["events"].append({
            "node": "ApplyAttackEffects",
            "in_keys": ["context.attacker", "context.defender", "attack.roll_result"],
            "out_keys": ["effects.changes"],
            "input_data": {"attacker": attacker.name, "defender": defender.name, "roll_result": roll_result},
            "output_data": changes,
            "warnings": [],
            "duration_ms": duration_ms
        })

        logger.info(f"执行时间: {duration_ms:.2f}ms")
        return state
    
    @staticmethod
    def post_effect_adjudication(state: BattleState, status_updater: StatusItemUpdater) -> BattleState:
        """后效应判定与更新"""
        # 获取所需数据
        defender = state["context"]["defender"]
        changes = state["effects"]["changes"]
        
        # 判断是否需要更新状态/物品
        need_update = len(defender.status_list) > 0
        
        # 如果需要更新，调用状态/物品更新器
        if need_update:
            updated_changes = status_updater.update(defender, changes)
            state["effects"]["changes"] = updated_changes
            state["attack"]["apply_effects"] = True
        else:
            state["attack"]["apply_effects"] = False
        
        # 记录遥测数据
        state["telemetry"]["events"].append({
            "node": "PostEffectAdjudication",
            "in_keys": ["context.defender", "effects.changes"],
            "out_keys": ["effects.changes", "attack.apply_effects"],
            "warnings": [],
            "duration_ms": 0
        })
        
        return state
    
    @staticmethod
    def summarize(state: BattleState) -> BattleState:
        """子图汇总"""
        logger.info("=== AttackSubgraph.Summarize节点开始执行 ===")
        start_time = time.time()

        # 输入信息
        attack_data = state["attack"]
        effects_data = state["effects"]
        logger.info("节点输入: attack={}, effects={}".format(
            str(attack_data)[:200] + "...",
            str(effects_data)[:200] + "..."
        ))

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
        state["telemetry"]["events"].append({
            "node": "AttackSubgraph.Summarize",
            "in_keys": ["attack.formula", "attack.roll_result", "effects.changes", "attack.apply_effects"],
            "out_keys": [],
            "input_data": {"attack": attack_data, "effects": effects_data},
            "output_data": {},
            "warnings": warnings,
            "duration_ms": duration_ms
        })

        logger.info(f"执行时间: {duration_ms:.2f}ms")
        return state

def summarize_narration(state: BattleState, llm_interface: LLMInterface) -> BattleState:
    """整理关键信息并生成描述"""
    # 调用LLM生成叙述
    summary_result = llm_interface.generate_narration(state)
    
    # 更新状态
    state["summary"] = summary_result
    
    # 记录遥测数据
    state["telemetry"]["events"].append({
        "node": "SummarizeNarration",
        "in_keys": ["context", "attack", "effects"],
        "out_keys": ["summary.narration", "summary.struct"],
        "warnings": [],
        "duration_ms": 0
    })
    
    return state

# 路由函数
def route_on_intent(state: BattleState) -> str:
    """根据意图路由"""
    intent = state["analysis"]["intent"]
    if intent == "attack":
        return "attack"
    else:
        return "other"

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
    status_updater = StatusItemUpdater()
    
    # 创建子图（执行进攻）
    attack_subgraph = StateGraph(BattleState)
    
    # 添加子图节点
    attack_subgraph.add_node("load_context", lambda state: AttackSubgraph.load_attack_context(state))
    attack_subgraph.add_node("plan_formula", lambda state: AttackSubgraph.plan_attack_formula(state, llm_interface))
    attack_subgraph.add_node("parse_roll", lambda state: AttackSubgraph.parse_and_roll(state, dice_roller))
    attack_subgraph.add_node("apply_effects", lambda state: AttackSubgraph.apply_attack_effects(state, combat_executor))
    attack_subgraph.add_node("post_effect", lambda state: AttackSubgraph.post_effect_adjudication(state, status_updater))
    attack_subgraph.add_node("summarize", lambda state: AttackSubgraph.summarize(state))
    
    # 设置子图边
    attack_subgraph.add_edge("load_context", "plan_formula")
    attack_subgraph.add_edge("plan_formula", "parse_roll")
    attack_subgraph.add_edge("parse_roll", "apply_effects")
    attack_subgraph.add_edge("apply_effects", "post_effect")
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
    battle_graph.add_node("analyze_intent", lambda state: analyze_intent(state, llm_interface))
    battle_graph.add_node("execute_attack", attack_subgraph_compiled)
    battle_graph.add_node("summarize_narration", lambda state: summarize_narration(state, llm_interface))
    
    # 设置主图边
    battle_graph.add_edge("read_input", "analyze_intent")
    battle_graph.add_conditional_edges(
        "analyze_intent",
        route_on_intent,
        {
            "attack": "execute_attack",
            "other": "summarize_narration"
        }
    )
    battle_graph.add_edge("execute_attack", "summarize_narration")
    battle_graph.add_edge("summarize_narration", END)
    
    # 设置入口
    battle_graph.set_entry_point("read_input")
    
    # 编译主图
    return battle_graph.compile()

# 初始化战斗状态
def init_battle_state(attacker: Character, defender: Character, rules: Dict = None) -> BattleState:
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
            "apply_mode": "real"  # 实际应用变更（可选：real/simulate）
        }
    
    return BattleState(
        input={
            "user_text": ""
        },
        context={
            "rules": rules,
            "attacker": attacker,
            "defender": defender,
            "items": [],
            "status": []
        },
        analysis={
            "intent": ""
        },
        attack={
            "plan": {},
            "formula": "",
            "roll_result": {},
            "apply_effects": False
        },
        effects={
            "changes": {}
        },
        summary={
            "narration": "",
            "struct": {}
        },
        telemetry={
            "events": [],
            "spans": {},
            "debug": {}
        }
    )
