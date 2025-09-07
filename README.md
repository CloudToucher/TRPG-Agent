# TRPG战斗系统

这是一个基于LangGraph的TRPG（桌面角色扮演游戏）战斗系统，使用DeepSeek LLM实现智能战斗决策和叙述生成。

## 功能特点

- 基于LangGraph的战斗环节图和子图结构
- 角色装备系统（武器、盔甲、盾牌、饰品）
- 状态效果系统（如流血、虚弱等）
- 战斗掷骰系统（基于正则解析的掷骰器）
- 详细的战斗日志输出
- 使用DeepSeek LLM生成战斗叙述

## 安装依赖

```bash
pip install langgraph openai python-dotenv
```

## 配置

在`config.py`文件中设置DeepSeek API密钥和其他配置：

```python
# DeepSeek API配置
DEEPSEEK_API_KEY = "your_api_key_here"

# LLM配置
LLM_MODEL = "deepseek-chat"
LLM_BASE_URL = "https://api.deepseek.com"

# 战斗规则配置
BATTLE_RULES = {
    "testing_force_attack": True,  # 测试阶段强制进攻
    "apply_mode": "real"  # 实际应用变更（可选：real/simulate）
}
```

## 使用方法

运行测试脚本以开始一场战斗：

```bash
python battle_test.py
```

在提示输入行动时，可以输入任何攻击相关的描述，例如：

- "使用长剑攻击哥布林"
- "施放火球术"
- "全力劈砍"

输入"退出"结束战斗。

## 系统架构

系统基于LangGraph实现，主要包含以下组件：

1. **战斗环节图**：顶层图，负责整体战斗流程控制
   - 读取输入节点
   - 分析意图节点
   - 执行进攻子图
   - 生成描述节点

2. **执行进攻子图**：负责具体战斗执行
   - 加载上下文
   - 生成攻击公式
   - 解析与计算掷骰
   - 应用伤害/行为
   - 后效应判定与更新

3. **工具类**：
   - DiceRoller：掷骰解析器
   - CombatExecutor：战斗执行器
   - StatusItemUpdater：状态/物品更新器
   - LLMInterface：LLM接口

## 自定义提示词

所有LLM提示词都存储在`prompts.py`文件中，可以根据需要进行修改和优化。

## 日志

系统会生成详细的战斗日志，存储在`battle.log`文件中，包含每个节点的执行情况、掷骰结果、伤害计算等信息。

## 扩展

可以通过以下方式扩展系统：

1. 添加更多角色状态和效果
2. 实现更复杂的装备系统
3. 添加更多战斗动作类型（防御、逃跑等）
4. 优化LLM提示词以获得更好的生成结果
