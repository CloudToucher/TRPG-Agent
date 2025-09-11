# 配置文件
# 将此文件中的API_KEY替换为你的DeepSeek API密钥

# DeepSeek API配置
import os

# 方法1：从环境变量读取API密钥
DEEPSEEK_API_KEY = os.getenv("DEEPSEEK_API_KEY")

# 方法2：如果环境变量未设置，可以在这里直接设置API密钥
# 请将下面的API密钥替换为你的实际API密钥
if DEEPSEEK_API_KEY is None:
    DEEPSEEK_API_KEY = "sk-4e4dbad4a7cc44c3967749ccb8219669"  

# 检查API密钥是否已正确配置 - 注释掉检查逻辑，因为已经设置了密钥
# if DEEPSEEK_API_KEY == "your_deepseek_api_key_here":
#     raise ValueError(
#         "请配置DeepSeek API密钥：\n"
#         "方法1：在系统环境变量中设置 DEEPSEEK_API_KEY\n"
#         "方法2：在config.py中将 'your_deepseek_api_key_here' 替换为你的实际API密钥\n"
#         "获取API密钥：https://platform.deepseek.com/"
#     )

# LLM配置
LLM_MODEL = "deepseek-chat"
LLM_BASE_URL = "https://api.deepseek.com"

# 战斗规则配置
BATTLE_RULES = {
    "testing_force_attack": True,  # 测试阶段强制进攻
    "apply_mode": "real"  # 实际应用变更（可选：real/simulate）
}