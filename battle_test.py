import os
import json
import time
from character_manager import CharacterManager
from battle_graph import create_battle_graph, init_battle_state, LLMInterface, StatusModifier
import config

def run_battle_test():
    """运行战斗测试"""
    print("=== 开始战斗测试 - 函数入口 ===")
    start_time = time.time()
    
    print("开始加载角色...")
    print("创建CharacterManager...")
    manager = CharacterManager()
    print("CharacterManager创建完成")

    # 预加载所有可用角色
    try:
        print("加载所有可用角色...")
        available_characters = {}
        character_names = ["艾伦", "花语", "傀儡骑士"]

        for char_name in character_names:
            print(f"加载{char_name}...")
            character = manager.load_character(char_name)
            if character:
                available_characters[char_name] = character
                print(f"✓ {char_name}加载成功")
            else:
                print(f"✗ {char_name}加载失败")

        if not available_characters:
            print("❌ 没有成功加载任何角色")
            return

        print(f"✅ 成功加载 {len(available_characters)} 个角色: {', '.join(available_characters.keys())}")

        # 设置默认的attacker和defender（用于向后兼容）
        attacker = list(available_characters.values())[0]  # 默认第一个角色
        defender = list(available_characters.values())[1] if len(available_characters) > 1 else attacker

    except Exception as e:
        print(f"加载角色失败: {e}")
        import traceback
        traceback.print_exc()
        return

    print("\n===== 战斗开始 =====")
    print("可用角色状态:")
    for i, (name, character) in enumerate(available_characters.items(), 1):
        print(f"\n角色{i}: {name} ({character.description})")
        print(character.get_detailed_data())
        print(character.get_equipment_info())
    print("\n")

    # 初始化LLM接口
    api_key = config.DEEPSEEK_API_KEY
    print(f"API密钥: {api_key[:5]}...")  # 只显示前5个字符
    if api_key == "your_api_key_here":
        api_key = input("请在config.py中设置API密钥或直接输入: ")

    print("初始化LLM接口...")
    llm_interface = LLMInterface(api_key=api_key, base_url=config.LLM_BASE_URL)
    print("LLM接口初始化完成")

    # 创建战斗图
    print("创建战斗图...")
    battle_graph = create_battle_graph(llm_interface)
    print("战斗图创建完成")

    # 初始化战斗状态
    print("初始化战斗状态...")
    state = init_battle_state(attacker, defender, config.BATTLE_RULES)

    # 添加所有可用角色信息到上下文
    state["context"]["available_characters"] = available_characters
    print("战斗状态初始化完成")

    # 让用户输入自然语言描述战斗行动
    print("\n=== 战斗行动输入 ===")
    print("请输入战斗描述，例如：'花语射击傀儡骑士' 或 '艾伦使用风暴之剑攻击花语'")
    print("系统会自动解析您的意图并执行相应行动。")

    # 为了调试道具使用，直接设置为使用魔法箭矢
    user_input = "花语使用魔法箭矢攻击傀儡骑士"
    print(f"调试模式：自动输入: {user_input}")
    print(f"可用角色: {list(available_characters.keys())}")
    print(f"花语的道具: {available_characters['花语'].inventory}")

    # 检查CHARACTER_MODIFICATION_PROMPT
    from prompts import CHARACTER_MODIFICATION_PROMPT
    import re
    matches = re.findall(r'\{([^}]+)\}', CHARACTER_MODIFICATION_PROMPT)
    print(f"CHARACTER_MODIFICATION_PROMPT 中的模板变量: {matches}")

    if not user_input:
        print("输入为空，使用默认行动")
        user_input = f"{attacker.name}攻击{defender.name}"

    # 更新状态
    state["input"]["user_text"] = user_input

    print(f"\n用户输入: {user_input}")

    # 执行战斗图
    print("\n----- 开始执行战斗图 -----")
    result = battle_graph.invoke(state)
    print("----- 战斗图执行完成 -----\n")

    # 显示节点执行情况
    print("\n===== 节点执行详情 =====")
    events = result.get("telemetry", {}).get("events", [])
    for event in events:
        node_name = event.get("node", "未知节点")
        timestamp = event.get("timestamp", 0)
        print(f"- 节点: {node_name}")
        
        # 显示输入数据
        if "input" in event:
            input_data = event["input"]
            if isinstance(input_data, dict):
                print(f"  输入: {json.dumps(input_data, ensure_ascii=False)[:100]}...")
            else:
                print(f"  输入: {str(input_data)[:100]}...")
            
        # 显示输出数据
        if "output" in event:
            output_data = event["output"]
            if isinstance(output_data, dict):
                print(f"  输出: {json.dumps(output_data, ensure_ascii=False)[:100]}...")
            else:
                print(f"  输出: {str(output_data)[:100]}...")
            
        # 显示LLM响应
        if "llm_response" in event:
            llm_data = event["llm_response"]
            print(f"  LLM响应: 成功={llm_data.get('success', False)}, 处理时间={llm_data.get('processing_time_ms', 0):.2f}ms")

    # 显示结果
    print("\n===== 战斗结果 =====")
    if "narration" in result.get("summary", {}):
        print(result["summary"]["narration"])
    else:
        print("未生成战斗叙述")

    # 显示所有角色的当前状态
    print("\n当前所有角色状态:")
    for name, character in available_characters.items():
        print(f"- {name}: 生命值 {character.current_hp}/{character.max_hp}")

    # 保存所有角色状态
    print("\n===== 保存角色状态 =====")
    try:
        print("正在保存角色数据...")
        save_count = 0
        for name, character in available_characters.items():
            if manager.save_character(character):
                print(f"✅ {name}状态已保存")
                save_count += 1
            else:
                print(f"❌ {name}状态保存失败")

        print(f"保存完成: {save_count}/{len(available_characters)} 个角色")

    except Exception as e:
        print(f"保存角色状态时出错: {e}")
        import traceback
        traceback.print_exc()

    end_time = time.time()
    print(f"\n===== 战斗测试完成，总耗时: {(end_time - start_time)*1000:.2f}ms =====")

if __name__ == "__main__":
    print("=== 主程序入口 ===")
    try:
        print("调用run_battle_test...")
        run_battle_test()
        print("run_battle_test执行完成")
    except Exception as e:
        print(f"测试执行出错: {e}")
        import traceback
        traceback.print_exc()