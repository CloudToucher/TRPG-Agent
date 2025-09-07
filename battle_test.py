import os
import json
from character import Character
from character_manager import CharacterManager
from battle_graph import create_battle_graph, init_battle_state, LLMInterface
import config

def load_test_characters():
    """加载测试角色"""
    manager = CharacterManager()
    
    # 尝试加载已有角色
    characters = manager.list_characters()
    if len(characters) >= 2:
        attacker = manager.load_character(characters[0])
        defender = manager.load_character(characters[1])
        
        # 确保角色有装备
        if not attacker.equipment["weapon"]:
            # 添加武器
            attacker.equip("weapon", {
                "name": "精制长剑",
                "damage": "1d8+2",
                "bonus": 2,
                "description": "一把锋利的精制长剑"
            })
        
        if not defender.equipment["armor"]:
            # 添加护甲
            defender.equip("armor", {
                "name": "皮甲",
                "defense": 3,
                "description": "一件轻便的皮甲"
            })
            
        return attacker, defender
    
    # 如果没有足够的角色，创建新角色
    attacker = Character(
        name="勇者",
        gender="男",
        age=25,
        description="一位勇敢的战士",
        strength_initial=15,
        dexterity_initial=12,
        intelligence_initial=10,
        wisdom_initial=8,
        max_hp=100
    )
    
    defender = Character(
        name="哥布林",
        gender="未知",
        age=15,
        description="一个凶恶的哥布林",
        strength_initial=8,
        dexterity_initial=14,
        intelligence_initial=6,
        wisdom_initial=5,
        max_hp=50
    )
    
    # 添加一些物品和状态
    attacker.add_item("治疗药水", 3, "恢复20点生命值")
    defender.add_status("虚弱", 2, "力量检定-2")
    
    # 添加装备
    # 武器
    attacker.equip("weapon", {
        "name": "精制长剑",
        "damage": "1d8+2",
        "bonus": 2,
        "description": "一把锋利的精制长剑"
    })
    
    # 盔甲
    attacker.equip("armor", {
        "name": "链甲",
        "defense": 5,
        "description": "一件坚固的链甲"
    })
    
    # 盾牌
    attacker.equip("shield", {
        "name": "钢盾",
        "defense": 2,
        "description": "一面坚固的钢盾"
    })
    
    # 防御者装备
    defender.equip("weapon", {
        "name": "木棒",
        "damage": "1d4",
        "bonus": 0,
        "description": "一根简陋的木棒"
    })
    
    defender.equip("armor", {
        "name": "皮甲",
        "defense": 3,
        "description": "一件轻便的皮甲"
    })
    
    return attacker, defender

def run_battle_test():
    """运行战斗测试"""
    # 加载测试角色
    attacker, defender = load_test_characters()
    
    print("===== 战斗开始 =====")
    print(f"攻击方: {attacker.name}")
    print(attacker.get_detailed_data())
    print(attacker.get_inventory())
    print(attacker.get_equipment_info())
    print("\n")
    print(f"防守方: {defender.name}")
    print(defender.get_detailed_data())
    print(defender.get_inventory())
    print(defender.get_equipment_info())
    print("\n")
    
    # 初始化LLM接口
    api_key = config.DEEPSEEK_API_KEY
    if api_key == "your_api_key_here":
        api_key = input("请在config.py中设置API密钥或直接输入: ")
    
    llm_interface = LLMInterface(api_key=api_key, base_url=config.LLM_BASE_URL)
    
    # 创建战斗图
    battle_graph = create_battle_graph(llm_interface)
    
    # 初始化战斗状态
    state = init_battle_state(attacker, defender, config.BATTLE_RULES)
    
    # 运行战斗循环
    running = True
    while running:
        # 获取用户输入
        user_input = input("\n请输入你的行动 (输入'退出'结束): ")
        if user_input.lower() in ['退出', 'exit', 'quit']:
            running = False
            break
        
        # 更新状态
        state["input"]["user_text"] = user_input
        
        # 执行战斗图
        result = battle_graph.invoke(state)
        
        # 显示结果
        print("\n===== 战斗结果 =====")
        print(result["summary"]["narration"])
        print(f"\n{defender.name}当前生命值: {defender.current_hp}/{defender.max_hp}")
        
        # 检查战斗是否结束
        if defender.current_hp <= 0:
            print(f"\n{defender.name}已被击败!")
            running = False
        
        # 更新状态
        state = result
    
    print("\n===== 战斗结束 =====")

if __name__ == "__main__":
    print("开始执行测试...")
    try:
        run_battle_test()
        print("测试执行完成")
    except Exception as e:
        print(f"测试执行出错: {e}")
        import traceback
        traceback.print_exc()
