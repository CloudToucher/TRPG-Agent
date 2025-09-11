"""
角色信息修改子图
独立的角色修改系统，支持通过自然语言修改角色属性、装备、物品等
"""

import os
import json
import time
from typing import Dict, List, Any, Tuple, Annotated, TypedDict, Optional
from enum import Enum

from langgraph.graph import StateGraph, END
from langgraph.graph.message import add_messages
import operator

from character import Character
from character_manager import CharacterManager
from config import DEEPSEEK_API_KEY, LLM_MODEL, LLM_BASE_URL
from prompts import CHARACTER_MODIFICATION_PROMPT, SYSTEM_PROMPTS

# 配置日志
import logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
    handlers=[
        logging.FileHandler("character_modification.log"),
        logging.StreamHandler()
    ]
)
logger = logging.getLogger("character_modification")

# 定义状态类型
class CharacterModificationState(TypedDict):
    input: Dict  # 用户输入
    context: Dict  # 上下文（角色等）
    analysis: Dict  # 分析结果
    execution: Dict  # 执行结果
    validation: Dict  # 验证结果
    telemetry: Dict  # 可观测性数据

# DeepSeek LLM接口
class DeepSeekLLMInterface:
    """DeepSeek LLM接口，专门用于角色修改"""

    def __init__(self):
        """初始化DeepSeek LLM接口"""
        try:
            logger.info(f"DeepSeek LLM接口初始化完成，模型: {LLM_MODEL}, Base URL: {LLM_BASE_URL}, API密钥前缀: {DEEPSEEK_API_KEY[:5] if DEEPSEEK_API_KEY else 'None'}...")

            from openai import OpenAI
            logger.info("OpenAI库导入成功")

            self.client = OpenAI(
                api_key=DEEPSEEK_API_KEY,
                base_url=LLM_BASE_URL
            )
            logger.info("OpenAI客户端创建成功")

        except Exception as e:
            logger.error(f"=== DeepSeek LLM接口初始化失败 ===")
            logger.error(f"异常类型: {type(e).__name__}")
            logger.error(f"异常信息: {str(e)}")
            import traceback
            logger.error(f"初始化异常堆栈:\n{traceback.format_exc()}")
            raise

    def generate_modification_expressions(self, modification_request: str, character_info: Dict) -> Dict:
        """生成角色修改表达式
        
        Args:
            modification_request: 修改请求文本
            character_info: 角色信息字典
        
        Returns:
            Dict: 生成的修改表达式
        """
        start_time = time.time()
        logger.info(f"开始生成修改表达式: {modification_request[:50]}...")
        logger.info(f"character_info类型: {type(character_info)}")
        logger.info(f"character_info keys: {list(character_info.keys()) if isinstance(character_info, dict) else 'Not a dict'}")

        # 将角色信息转换为字符串表示
        try:
            logger.info("=== 开始JSON序列化角色信息 ===")
            char_info_str = json.dumps(character_info, ensure_ascii=False, indent=2)
            logger.info(f"JSON序列化成功，长度: {len(char_info_str)}")
        except Exception as json_error:
            logger.error(f"=== JSON序列化失败 ===")
            logger.error(f"错误类型: {type(json_error).__name__}")
            logger.error(f"错误信息: {str(json_error)}")
            logger.error(f"character_info内容: {character_info}")

            # 尝试找到不能序列化的对象
            logger.info("=== 尝试诊断不能序列化的对象 ===")
            for key, value in character_info.items():
                try:
                    json.dumps(value, ensure_ascii=False)
                    logger.info(f"字段 '{key}' 可以序列化")
                except Exception as field_error:
                    logger.error(f"字段 '{key}' 不能序列化: {str(field_error)}")
                    logger.error(f"字段 '{key}' 类型: {type(value)}")
                    logger.error(f"字段 '{key}' 值: {value}")

            raise Exception(f"角色信息JSON序列化失败: {str(json_error)}")

        # 构建提示词
        try:
            logger.info("=== 构建提示词 ===")
            logger.info(f"modification_request 长度: {len(modification_request)}")
            logger.info(f"character_info_str 长度: {len(char_info_str)}")

            # 检查模板变量
            import re
            template_vars = re.findall(r'\{([^}]+)\}', CHARACTER_MODIFICATION_PROMPT)
            logger.info(f"CHARACTER_MODIFICATION_PROMPT 中的模板变量: {template_vars}")

            # 检查传递的参数
            logger.info(f"传递的参数: modification_request, character_info")

            # 对参数中的花括号进行转义，避免被误认为是模板变量
            safe_modification_request = modification_request.replace('{', '{{').replace('}', '}}')
            safe_character_info = char_info_str.replace('{', '{{').replace('}', '}}')

            logger.info("参数转义完成")

            prompt = CHARACTER_MODIFICATION_PROMPT.format(
                modification_request=safe_modification_request,
                character_info=safe_character_info
            )
            logger.info(f"提示词构建成功，长度: {len(prompt)}")
        except Exception as prompt_error:
            logger.error(f"=== 提示词构建失败 ===")
            logger.error(f"错误类型: {type(prompt_error).__name__}")
            logger.error(f"错误信息: {str(prompt_error)}")

            # 详细分析错误
            logger.error("=== 详细错误分析 ===")
            if isinstance(prompt_error, KeyError):
                missing_var = str(prompt_error).strip("'\"")
                logger.error(f"缺失的模板变量: '{missing_var}'")

                # 检查模板中是否真的有这个变量
                if f"{{{missing_var}}}" in CHARACTER_MODIFICATION_PROMPT:
                    logger.error(f"模板中确实包含 {{{missing_var}}}")
                else:
                    logger.error(f"模板中不包含 {{{missing_var}}}")

                # 检查传递的参数中是否包含问题内容
                logger.error("检查传递的参数...")
                for arg_name, arg_value in [("modification_request", modification_request), ("character_info", char_info_str)]:
                    if missing_var in arg_value:
                        logger.error(f"在 {arg_name} 中发现了 '{missing_var}': {arg_value}")

            raise Exception(f"提示词构建失败: {str(prompt_error)}")

        try:
            logger.info(f"发送请求到DeepSeek API，模型: {LLM_MODEL}，系统提示长度: {len(SYSTEM_PROMPTS['character_modification'])}，用户提示长度: {len(prompt)}")
            logger.debug(f"用户提示内容: {prompt[:500]}...")

            # 调用LLM生成修改表达式
            response = self.client.chat.completions.create(
                model=LLM_MODEL,
                messages=[
                    {"role": "system", "content": SYSTEM_PROMPTS["character_modification"]},
                    {"role": "user", "content": prompt}
                ],
                stream=False,
                temperature=0.1,  # 降低随机性，提高准确性
                max_tokens=2000
            )

            logger.info(f"DeepSeek API响应接收完成，choice数量: {len(response.choices)}")
            content = response.choices[0].message.content.strip()
            end_time = time.time()
            logger.info(f"生成修改表达式完成，耗时: {(end_time - start_time)*1000:.2f}ms")
            logger.info(f"响应内容长度: {len(content)}")
            logger.info(f"响应内容前200字符: {content[:200]}")
            logger.info(f"响应内容后200字符: {content[-200:]}")
            logger.debug(f"DeepSeek返回的完整修改表达式: {content}")

            # 解析JSON响应
            try:
                logger.info(f"解析LLM响应数据，类型: {type(result)}，keys: {list(result.keys()) if isinstance(result, dict) else 'Not a dict'}")
                result = json.loads(content)
                logger.info(f"JSON解析成功，类型: {type(result)}")
                logger.info(f"JSON keys: {list(result.keys()) if isinstance(result, dict) else 'Not a dict'}")

                # 记录详细的表达式内容
                expressions = result.get("expressions", [])
                logger.info(f"找到 {len(expressions)} 个表达式")
                for i, expr in enumerate(expressions):
                    logger.info(f"表达式 {i+1} 类型: {type(expr)}")
                    logger.info(f"表达式 {i+1} keys: {list(expr.keys()) if isinstance(expr, dict) else 'Not a dict'}")
                    if isinstance(expr, dict):
                        logger.info(f"表达式 {i+1}: {expr.get('description', 'No desc')} - {expr.get('expression', 'No expr')}")

                return {
                    "success": True,
                    "data": result,
                    "raw_response": content,
                    "processing_time_ms": (end_time - start_time)*1000
                }
            except json.JSONDecodeError as json_error:
                logger.error(f"=== JSON解析失败 ===")
                logger.error(f"错误详情: {str(json_error)}")
                logger.error(f"尝试解析的内容: {content}")
                # 尝试找到JSON块
                import re
                json_match = re.search(r'```json\s*(\{.*?\})\s*```', content, re.DOTALL)
                if json_match:
                    logger.info("找到JSON代码块，尝试解析...")
                    try:
                        result = json.loads(json_match.group(1))
                        logger.info("JSON代码块解析成功")
                        return {
                            "success": True,
                            "data": result,
                            "raw_response": content,
                            "processing_time_ms": (end_time - start_time)*1000
                        }
                    except json.JSONDecodeError as inner_error:
                        logger.error(f"JSON代码块解析也失败: {str(inner_error)}")

                return {
                    "success": False,
                    "error": f"JSON解析失败: {str(json_error)}",
                    "raw_response": content,
                    "processing_time_ms": (end_time - start_time)*1000
                }

        except Exception as e:
            end_time = time.time()
            logger.error(f"调用DeepSeek API失败: {str(e)}")
            return {
                "success": False,
                "error": str(e),
                "processing_time_ms": (end_time - start_time)*1000
            }

# 角色修改子图
class CharacterModificationSubgraph:
    """角色信息修改子图，包含三个节点：
    1. analyze_modification_request: 分析修改指令，生成表达式列表
    2. execute_modifications: 执行修改表达式
    3. validate_modifications: 验证修改结果
    """

    @staticmethod
    def analyze_modification_request(state: CharacterModificationState) -> CharacterModificationState:
        """节点1：分析修改请求，整理出修改表达式列表"""
        logger.info("=== 节点1: 分析修改请求 ===")
        start_time = time.time()

        # 获取用户输入的修改指令
        modification_request = state["input"].get("modification_request", "")
        available_characters = state["context"].get("available_characters", [])
        
        # 记录输入信息
        state["telemetry"]["events"].append({
            "node": "analyze_request",
            "timestamp": time.time(),
            "input": {
                "request": modification_request,
                "available_characters": available_characters
            }
        })

        if not modification_request:
            logger.warning("没有找到修改请求")
            state["analysis"] = {
                "success": False,
                "error": "没有找到修改请求",
                "expressions": []
            }
            return state

        # 获取目标角色信息
        target_character = None
        target_character_name = None
        
        # 尝试从请求中识别目标角色
        for char_name in available_characters:
            if char_name in modification_request:
                target_character_name = char_name
                # 从context中获取角色对象
                for name, char in state["context"].items():
                    if name == char_name or (hasattr(char, 'name') and char.name == char_name):
                        target_character = char
                        break
                if target_character:
                    break
        
        # 如果没有明确指定角色但只有一个可用角色，使用它
        if not target_character and len(available_characters) == 1:
            char_name = available_characters[0]
            for name, char in state["context"].items():
                if name == char_name or (hasattr(char, 'name') and char.name == char_name):
                    target_character = char
                    target_character_name = char_name
                    break
        
        if not target_character:
            logger.warning(f"无法确定目标角色，可用角色: {available_characters}")
            state["analysis"] = {
                "success": False,
                "error": f"无法确定目标角色，请明确指定角色名称。可用角色: {', '.join(available_characters)}",
                "expressions": []
            }
            return state
            
        logger.info(f"已确定目标角色: {target_character_name}")
        
        # 获取角色数据
        character_data = {}
        if hasattr(target_character, 'to_dict'):
            character_data = target_character.to_dict()
        else:
            # 尝试直接将对象转换为字典
            try:
                character_data = {
                    "name": target_character.name,
                    "attributes": {
                        k: getattr(target_character, k) for k in dir(target_character) 
                        if not k.startswith('_') and not callable(getattr(target_character, k))
                    }
                }
            except Exception as e:
                logger.error(f"无法获取角色数据: {str(e)}")
                state["analysis"] = {
                    "success": False,
                    "error": f"无法获取角色数据: {str(e)}",
                    "expressions": []
                }
                return state

        # 调用LLM生成修改表达式
        try:
            logger.info("调用DeepSeek LLM生成修改表达式")
            logger.info(f"修改请求长度: {len(modification_request)} 字符")
            logger.info(f"角色数据类型: {type(character_data)}")
            logger.info(f"角色数据keys: {list(character_data.keys()) if isinstance(character_data, dict) else 'Not a dict'}")

            # 尝试序列化角色数据
            try:
                char_info_str = json.dumps(character_data, ensure_ascii=False, indent=2)
                logger.info(f"角色数据序列化成功，长度: {len(char_info_str)}")
            except Exception as json_error:
                logger.error(f"=== 角色数据序列化失败 ===")
                logger.error(f"序列化错误: {str(json_error)}")
                logger.error(f"角色数据内容: {character_data}")
                raise Exception(f"角色数据序列化失败: {str(json_error)}")

            logger.info("=== 创建DeepSeek接口实例 ===")
            deepseek_interface = DeepSeekLLMInterface()
            logger.info("DeepSeek接口实例创建成功")

            logger.info("=== 调用generate_modification_expressions方法 ===")
            result = deepseek_interface.generate_modification_expressions(
                modification_request,
                character_data
            )
            logger.info("generate_modification_expressions方法调用完成")

            logger.info("=== LLM调用完成 ===")
            logger.info(f"LLM结果success: {result.get('success', False)}")
            logger.info(f"LLM结果keys: {list(result.keys())}")
            logger.info(f"LLM原始响应长度: {len(result.get('raw_response', ''))}")

            # 记录LLM响应
            state["telemetry"]["events"].append({
                "node": "analyze_request",
                "timestamp": time.time(),
                "llm_response": {
                    "success": result.get("success", False),
                    "processing_time_ms": result.get("processing_time_ms", 0)
                }
            })

            if result["success"]:
                logger.info(f"成功解析修改表达式: {len(analysis_result.get('expressions', []))} 个表达式")

                # 记录详细的表达式内容
                for i, expr in enumerate(analysis_result.get("expressions", [])):
                    logger.info(f"最终表达式 {i+1}: {expr.get('description')} - {expr.get('expression')}")

            else:
                logger.error("=== LLM调用失败 ===")
                error_msg = result.get("error", "未知错误")
                raw_response = result.get("raw_response", "")
                logger.error(f"错误信息: {error_msg}")
                logger.error(f"原始响应: {raw_response}")

                state["analysis"] = {
                    "success": False,
                    "error": error_msg,
                    "raw_response": raw_response,
                    "expressions": []
                }
                logger.error(f"解析失败: {error_msg}")

        except Exception as e:
            logger.error(f"=== 分析修改请求出现异常 ===")
            logger.error(f"异常类型: {type(e).__name__}")
            logger.error(f"异常信息: {str(e)}")
            import traceback
            logger.error(f"完整异常堆栈:\n{traceback.format_exc()}")
            state["analysis"] = {
                "success": False,
                "error": str(e),
                "expressions": []
            }
            
        end_time = time.time()
        logger.info(f"分析修改请求完成，耗时: {(end_time - start_time)*1000:.2f}ms")
        return state

    @staticmethod
    def execute_modifications(state: CharacterModificationState) -> CharacterModificationState:
        """节点2：执行修改表达式并保存角色数据"""
        logger.info("=== 节点2: 执行修改表达式 ===")
        start_time = time.time()
        
        # 记录节点开始
        state["telemetry"]["events"].append({
            "node": "execute_modifications",
            "timestamp": time.time(),
            "input": {
                "analysis_success": state.get("analysis", {}).get("success", False)
            }
        })

        analysis = state.get("analysis", {})
        if not analysis.get("success", False):
            logger.warning(f"修改分析失败，跳过执行: {analysis.get('error', '未知错误')}")
            state["execution"] = {
                "success": False,
                "error": f"修改分析失败: {analysis.get('error', '未知错误')}"
            }
            return state

        target_character = analysis.get("target_character_obj")
        target_character_name = analysis.get("target_character", "")
        expressions = analysis.get("expressions", [])
        validation_rules = analysis.get("validation_rules", [])

        if not target_character:
            logger.error(f"找不到目标角色对象: {target_character_name}")
            state["execution"] = {
                "success": False,
                "error": f"找不到目标角色对象: {target_character_name}"
            }
            return state

        logger.info(f"开始为 {target_character.name} 执行 {len(expressions)} 个修改表达式")

        # 执行修改表达式
        executed_expressions = []
        failed_expressions = []

        for expr_data in expressions:
            expr_desc = expr_data.get("description", "")
            expr_code = expr_data.get("expression", "")
            expr_type = expr_data.get("type", "")

            logger.info(f"执行: {expr_desc} - {expr_code}")

            try:
                # 使用exec执行表达式，但限制在安全的上下文中
                local_vars = {"character": target_character, "min": min, "max": max}
                global_vars = {
                    "__builtins__": {
                        "len": len, "str": str, "int": int, "float": float, 
                        "list": list, "dict": dict, "min": min, "max": max,
                        "True": True, "False": False, "None": None
                    }
                }

                exec(expr_code, global_vars, local_vars)

                executed_expressions.append({
                    "description": expr_desc,
                    "expression": expr_code,
                    "type": expr_type,
                    "success": True
                })

                logger.info(f"[成功] 执行成功: {expr_desc}")

            except Exception as e:
                logger.error(f"[失败] 执行失败: {expr_desc} - {str(e)}")
                failed_expressions.append({
                    "description": expr_desc,
                    "expression": expr_code,
                    "type": expr_type,
                    "error": str(e),
                    "success": False
                })

        # 执行验证规则
        validation_results = []
        for rule in validation_rules:
            rule_expr = rule.get("expression", "")
            expected = rule.get("expected_result", True)
            error_msg = rule.get("error_message", "")
            try:
                # 允许常用内置函数
                global_vars = {"__builtins__": {"any": any, "all": all, "len": len}}
                local_vars = {"character": target_character}
                result = eval(rule_expr, global_vars, local_vars)
                if result != expected:
                    logger.warning(f"[警告] 验证失败: {rule_expr}, 期望: {expected}, 实际: {result}, 错误: {error_msg}")
                    failed_validations.append((rule_expr, error_msg))
                else:
                    logger.info(f"[成功] 验证通过: {rule_expr}")
            except Exception as e:
                logger.error(f"[失败] 验证出错: {rule_expr} - {str(e)}")
                failed_validations.append((rule_expr, str(e)))

        # 保存角色数据
        try:
            manager = CharacterManager()
            save_success = manager.save_character(target_character)

            if save_success:
                logger.info(f"[成功] 角色数据保存成功: {target_character.name}")
            else:
                logger.error(f"[失败] 角色数据保存失败: {target_character.name}")

        except Exception as e:
            logger.error(f"保存角色数据时出错: {str(e)}")
            save_success = False

        # 记录执行结果
        state["execution"] = {
            "success": len(failed_expressions) == 0 and save_success,
            "target_character": target_character.name,
            "executed_count": len(executed_expressions),
            "failed_count": len(failed_expressions),
            "executed_expressions": executed_expressions,
            "failed_expressions": failed_expressions,
            "validation_results": validation_results,
            "save_success": save_success
        }
        
        # 记录节点结束
        state["telemetry"]["events"].append({
            "node": "execute_modifications",
            "timestamp": time.time(),
            "output": {
                "success": len(failed_expressions) == 0 and save_success,
                "executed_count": len(executed_expressions),
                "failed_count": len(failed_expressions),
                "save_success": save_success
            }
        })

        end_time = time.time()
        logger.info(f"=== 修改执行完成: {len(executed_expressions)} 成功, {len(failed_expressions)} 失败, 耗时: {(end_time - start_time)*1000:.2f}ms ===")
        return state

    @staticmethod
    def validate_modifications(state: CharacterModificationState) -> CharacterModificationState:
        """节点3：验证修改结果"""
        logger.info("=== 节点3: 验证修改结果 ===")
        start_time = time.time()
        
        # 记录节点开始
        state["telemetry"]["events"].append({
            "node": "validate_modifications",
            "timestamp": time.time()
        })

        execution = state.get("execution", {})
        if not execution.get("success", False):
            logger.warning(f"执行失败，验证结果: {execution.get('error', '未知错误')}")
            state["validation"] = {
                "success": False,
                "error": f"执行失败: {execution.get('error', '未知错误')}"
            }
            return state

        # 获取验证结果
        validation_results = execution.get("validation_results", [])
        failed_validations = [v for v in validation_results if not v.get("passed", True)]

        # 获取执行的表达式
        executed_expressions = execution.get("executed_expressions", [])
        
        # 生成修改摘要
        modifications_summary = []
        for expr in executed_expressions:
            modifications_summary.append({
                "description": expr.get("description", "未知修改"),
                "type": expr.get("type", "未知类型")
            })

        state["validation"] = {
            "success": len(failed_validations) == 0,
            "total_validations": len(validation_results),
            "passed_validations": len(validation_results) - len(failed_validations),
            "failed_validations": failed_validations,
            "modifications_summary": modifications_summary,
            "target_character": execution.get("target_character", "")
        }

        if failed_validations:
            logger.warning(f"验证失败: {len(failed_validations)} 个验证未通过")
            for fail in failed_validations:
                logger.warning(f"  - 表达式: {fail.get('expression')}, 错误: {fail.get('error', '未知错误')}")
        else:
            logger.info("所有验证通过")
            
        # 记录节点结束和修改摘要
        state["telemetry"]["events"].append({
            "node": "validate_modifications",
            "timestamp": time.time(),
            "output": {
                "success": len(failed_validations) == 0,
                "total_validations": len(validation_results),
                "passed_validations": len(validation_results) - len(failed_validations),
                "modifications_count": len(modifications_summary)
            }
        })
        
        end_time = time.time()
        logger.info(f"验证完成，耗时: {(end_time - start_time)*1000:.2f}ms")
        return state

# 创建角色修改子图
def create_character_modification_graph() -> StateGraph:
    """创建角色信息修改子图
    
    使用内置的DeepSeek LLM接口自动处理角色修改请求
    
    Returns:
        StateGraph: 角色修改子图
    """
    # 创建子图
    modification_graph = StateGraph(CharacterModificationState)
    
    # 添加节点
    modification_graph.add_node("analyze_request", CharacterModificationSubgraph.analyze_modification_request)
    modification_graph.add_node("execute_modifications", CharacterModificationSubgraph.execute_modifications)
    modification_graph.add_node("validate_modifications", CharacterModificationSubgraph.validate_modifications)
    
    # 设置边
    modification_graph.add_edge("analyze_request", "execute_modifications")
    modification_graph.add_edge("execute_modifications", "validate_modifications")
    
    # 设置入口和出口
    modification_graph.set_entry_point("analyze_request")
    modification_graph.set_finish_point("validate_modifications")
    
    # 编译子图
    return modification_graph.compile()

# 初始化角色修改状态
def init_character_modification_state(modification_request: str, available_characters: List[str], characters: Dict[str, Character]) -> CharacterModificationState:
    """初始化角色修改状态
    
    Args:
        modification_request: 修改请求文本
        available_characters: 可用角色名称列表
        characters: 角色对象字典
        
    Returns:
        CharacterModificationState: 初始化后的状态
    """
    # 记录初始化时间
    init_time = time.time()
    
    return CharacterModificationState(
        input={
            "modification_request": modification_request,
            "timestamp": init_time
        },
        context={
            "available_characters": available_characters,
            **characters
        },
        analysis={},
        execution={},
        validation={},
        telemetry={
            "events": [{
                "node": "init",
                "timestamp": init_time,
                "request": modification_request,
                "available_characters": available_characters
            }],
            "spans": {},
            "start_time": init_time
        }
    )