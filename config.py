# 配置文件
# 将此文件中的API_KEY替换为你的DeepSeek API密钥

# DeepSeek API配置
# 从环境变量读取API密钥，如果没有设置则使用默认值
import os
DEEPSEEK_API_KEY = os.getenv("DEEPSEEK_API_KEY", "your_api_key_here")

# LLM配置
LLM_MODEL = "deepseek-chat"
LLM_BASE_URL = "https://api.deepseek.com"

# 战斗规则配置
BATTLE_RULES = {
    "testing_force_attack": True,  # 测试阶段强制进攻
    "apply_mode": "real"  # 实际应用变更（可选：real/simulate）
}
