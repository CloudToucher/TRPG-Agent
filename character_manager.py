import os
import json
from character import Character

class CharacterManager:
    """角色管理器，用于保存和读取角色数据"""
    
    def __init__(self, characters_dir="characters"):
        """初始化角色管理器"""
        self.characters_dir = characters_dir
        # 确保角色目录存在
        if not os.path.exists(characters_dir):
            os.makedirs(characters_dir)
    
    def save_character(self, character):
        """将角色保存到JSON文件
        
        Args:
            character: Character对象
            
        Returns:
            bool: 保存是否成功
        """
        try:
            # 将角色对象转换为字典
            character_dict = character.to_dict()
            
            # 构建文件路径，使用角色名作为文件名
            filename = f"{character.name}.json"
            filepath = os.path.join(self.characters_dir, filename)
            
            # 将字典保存为JSON文件
            with open(filepath, 'w', encoding='utf-8') as f:
                json.dump(character_dict, f, ensure_ascii=False, indent=4)
                
            print(f"角色 {character.name} 已保存到 {filepath}")
            return True
        except Exception as e:
            print(f"保存角色时发生错误: {e}")
            return False
    
    def load_character(self, character_name):
        """从JSON文件中读取角色
        
        Args:
            character_name: 角色名（文件名，不包含.json扩展名）
            
        Returns:
            Character: 读取到的角色对象，如果读取失败则返回None
        """
        try:
            # 构建文件路径
            filename = f"{character_name}.json"
            filepath = os.path.join(self.characters_dir, filename)
            
            # 检查文件是否存在
            if not os.path.exists(filepath):
                print(f"角色文件不存在: {filepath}")
                return None
            
            # 从文件中读取JSON数据
            with open(filepath, 'r', encoding='utf-8') as f:
                character_dict = json.load(f)
            
            # 从字典创建角色对象
            character = Character.from_dict(character_dict)
            print(f"已成功读取角色 {character.name}")
            return character
        except Exception as e:
            print(f"读取角色时发生错误: {e}")
            return None
    
    def list_characters(self):
        """列出所有保存的角色
        
        Returns:
            list: 角色名列表
        """
        try:
            # 获取所有.json文件
            character_files = [f for f in os.listdir(self.characters_dir) 
                              if f.endswith('.json') and os.path.isfile(os.path.join(self.characters_dir, f))]
            
            # 提取角色名（去掉.json后缀）
            character_names = [os.path.splitext(f)[0] for f in character_files]
            return character_names
        except Exception as e:
            print(f"列出角色时发生错误: {e}")
            return []
    
    def delete_character(self, character_name):
        """删除角色文件
        
        Args:
            character_name: 角色名（文件名，不包含.json扩展名）
            
        Returns:
            bool: 删除是否成功
        """
        try:
            # 构建文件路径
            filename = f"{character_name}.json"
            filepath = os.path.join(self.characters_dir, filename)
            
            # 检查文件是否存在
            if not os.path.exists(filepath):
                print(f"角色文件不存在: {filepath}")
                return False
            
            # 删除文件
            os.remove(filepath)
            print(f"已删除角色 {character_name}")
            return True
        except Exception as e:
            print(f"删除角色时发生错误: {e}")
            return False

