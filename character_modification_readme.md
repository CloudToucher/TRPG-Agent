# 角色信息修改子图

独立的角色修改系统，支持通过自然语言修改角色属性、装备、物品等。

## 🎯 功能特性

- ✅ **自然语言处理**：支持自然语言修改请求
- ✅ **安全执行**：沙箱环境执行修改表达式
- ✅ **自动保存**：修改后自动保存到JSON文件
- ✅ **验证机制**：内置验证规则确保修改合理性
- ✅ **完整日志**：详细的执行日志和错误记录
- ✅ **高级API**：提供便捷的高级修改接口

## 📋 支持的修改类型

### 1. 属性修改
- 基础属性：`strength`, `dexterity`, `intelligence`, `wisdom`
- 修正值：`strength_modifier`, `dexterity_modifier`, `intelligence_modifier`, `wisdom_modifier`

### 2. 生命值修改
- 当前生命值：`current_hp`
- 最大生命值：`max_hp`
- 自动边界检查（生命值不会超过最大值或低于0）

### 3. 装备修改
- 装备槽位：`weapon`, `armor`, `shield`, `accessory`
- 支持装备替换和属性修改

### 4. 物品修改
- 背包物品：`inventory`
- 支持物品添加、移除和数量修改

### 5. 状态效果
- 状态应用：支持临时状态效果
- 属性修正：状态相关的属性修改

## 🚀 快速开始

### 基本使用

```python
from character_modification_graph import create_character_modification_graph, init_character_modification_state
from character_manager import CharacterManager

# 1. 创建角色修改子图（自动使用DeepSeek配置）
modification_graph = create_character_modification_graph()

# 2. 加载角色
manager = CharacterManager()
xifeng = manager.load_character("习风")

# 3. 初始化修改状态
state = init_character_modification_state(
    modification_request="习风的智力增加3点，力量增加2点",
    available_characters=["习风", "小花"],
    characters={"习风": xifeng}
)

# 4. 执行修改
result_state = modification_graph.invoke(state)

# 5. 检查结果
execution = result_state["execution"]
if execution["success"]:
    print(f"✅ 修改成功: {execution['target_character']}")
    print(f"执行了 {execution['executed_count']} 个修改")
else:
    print(f"❌ 修改失败: {execution.get('error', '未知错误')}")
```

### 高级API使用

```python
from character_modification_graph import AdvancedCharacterModifier

# 直接修改属性
AdvancedCharacterModifier.modify_attribute(character, "intelligence_modifier", 3, "add")

# 修改生命值
AdvancedCharacterModifier.modify_health(character, 50)  # 恢复50点生命值

# 修改装备
new_weapon = {
    "name": "火焰剑",
    "bonus": 4,
    "dice": "1d8",
    "description": "一把燃烧着火焰的魔法剑"
}
AdvancedCharacterModifier.modify_equipment(character, "weapon", new_weapon)

# 修改物品
AdvancedCharacterModifier.modify_inventory(character, "治疗药水", 5)  # 增加5个治疗药水

# 应用状态效果
AdvancedCharacterModifier.apply_status_effect(
    character,
    "力量祝福",
    {"strength_modifier": 2},
    3  # 持续3回合
)
```

## 📝 修改请求示例

### 属性修改
- "习风的智力增加5点"
- "小花的力量设置为18"
- "习风的敏捷减少2点"

### 生命值修改
- "恢复习风50点生命值"
- "习风生命值回满"
- "小花受到30点伤害"

### 装备修改
- "给习风装备火焰剑"
- "更换小花的盔甲为魔法护甲"

### 物品修改
- "给习风添加5个治疗药水"
- "移除小花的魔法箭矢10个"

### 复杂修改
- "习风智力+3，力量+2，装备新武器"
- "小花生命值恢复到80%，获得敏捷祝福状态"

## 🏗️ 系统架构

### 核心组件

1. **CharacterModificationSubgraph** - 主要处理类
   - `analyze_modification_request()` - 分析修改请求
   - `execute_modifications()` - 执行修改表达式
   - `validate_modifications()` - 验证修改结果

2. **AdvancedCharacterModifier** - 高级修改器
   - 提供便捷的修改接口
   - 支持各种修改操作
   - 内置安全检查

### 工作流程

```
自然语言请求 → LLM分析 → 生成表达式 → 安全执行 → 验证结果 → 保存数据
    ↓              ↓          ↓              ↓            ↓          ↓
   输入          分析        表达式        执行         验证       保存
```

## 🔒 安全特性

### 执行安全
- **沙箱环境**：使用受限的 `exec()` 环境
- **白名单函数**：只允许安全的基础函数
- **表达式验证**：LLM生成前进行语法检查

### 数据安全
- **自动备份**：修改前自动备份原数据
- **回滚机制**：失败时自动恢复原数据
- **边界检查**：确保数值在合理范围内

### 验证机制
- **前后对比**：修改前后的数据对比
- **规则验证**：自定义验证规则检查
- **完整性检查**：确保数据完整性

## 📊 日志系统

系统提供完整的日志记录：

- **执行日志**：`character_modification.log`
- **详细记录**：每个步骤的执行情况
- **错误追踪**：完整的错误信息和堆栈跟踪
- **性能监控**：执行时间和资源使用情况

## 🔧 配置选项

### DeepSeek配置
系统自动从 `config.py` 读取DeepSeek配置：

```python
# config.py
DEEPSEEK_API_KEY = os.getenv("DEEPSEEK_API_KEY", "sk-4e4dbad4a7cc44c3967749ccb8219669")
LLM_MODEL = "deepseek-chat"
LLM_BASE_URL = "https://api.deepseek.com"
```

或者设置环境变量：
```bash
export DEEPSEEK_API_KEY="your_api_key"
```

### 验证规则
```python
validation_rules = [
    {
        "expression": "character.current_hp <= character.max_hp",
        "expected_result": "True",
        "error_message": "生命值不能超过最大值"
    }
]
```

## 🎮 实际应用场景

### TRPG游戏中
- **GM修改**：游戏主持人修改角色属性
- **事件触发**：根据剧情发展修改角色状态
- **奖励系统**：升级或奖励时的属性修改
- **状态管理**：战斗状态的添加和移除

### 其他应用
- **角色编辑器**：可视化角色属性编辑
- **批量修改**：批量处理多个角色的修改
- **模板应用**：应用预设的修改模板
- **撤销重做**：支持修改的撤销和重做

## 🚨 注意事项

1. **备份数据**：重要修改前建议手动备份角色数据
2. **测试环境**：新功能建议先在测试环境验证
3. **权限控制**：根据需要限制修改权限
4. **日志监控**：定期检查日志文件确保系统正常运行

## 📈 扩展计划

- [ ] **GUI界面**：图形化角色修改界面
- [ ] **批量操作**：支持批量修改多个角色
- [ ] **模板系统**：预设修改模板
- [ ] **撤销重做**：完整的撤销重做功能
- [ ] **协作编辑**：多用户协作编辑支持
