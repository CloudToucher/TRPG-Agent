import json
import os

class Character:
    def __init__(self, name, gender, age, description,
                 strength_initial, dexterity_initial, intelligence_initial, wisdom_initial,
                 strength_modifier=0, dexterity_modifier=0, intelligence_modifier=0, wisdom_modifier=0,
                 physical_attack_modifier=0, max_hp=100, current_hp=None, inventory=None, status_list=None):
        # 基本信息
        self.name = name
        self.gender = gender
        self.age = age
        self.description = description
        
        # 属性 - 初始值和修正值
        self.strength_initial = strength_initial
        self.dexterity_initial = dexterity_initial
        self.intelligence_initial = intelligence_initial
        self.wisdom_initial = wisdom_initial
        
        self.strength_modifier = strength_modifier
        self.dexterity_modifier = dexterity_modifier
        self.intelligence_modifier = intelligence_modifier
        self.wisdom_modifier = wisdom_modifier
        self.physical_attack_modifier = physical_attack_modifier
        
        # 生命值
        self.max_hp = max_hp
        self.current_hp = max_hp if current_hp is None else current_hp
        
        # 背包和状态
        self.inventory = inventory or []  # 物品列表: {"name": "剑", "quantity": 1, "description": "一把锋利的剑"}
        self.status_list = status_list or []  # 状态列表: {"name": "中毒", "duration": 3, "description": "每回合损失5点生命值"}
        
        # 装备
        self.equipment = {
            "weapon": None,  # 武器: {"name": "长剑", "bonus": 3, "dice": "1d8", "description": "一把锋利的长剑"}
            "armor": None,   # 盔甲: {"name": "皮甲", "armor": 4, "description": "一件轻便的皮甲"}
            "shield": None,  # 盾牌: {"name": "铁盾", "shield_bonus": 2, "description": "一个简单的木盾"}
            "accessory": None  # 饰品: {"name": "护符", "effect": "力量+2", "description": "一个神秘的护符"}
        }
    
    def get_character_status(self):
        """返回包含角色基本信息的字符串"""
        return f"{self.name}，{self.gender}，{self.age}岁，{self.description}"
    
    def get_detailed_data(self):
        """返回包含角色详细数据的字符串"""
        # 计算最终属性值
        strength = self.strength_initial + self.strength_modifier
        dexterity = self.dexterity_initial + self.dexterity_modifier
        intelligence = self.intelligence_initial + self.intelligence_modifier
        wisdom = self.wisdom_initial + self.wisdom_modifier
        
        # 格式化属性字符串
        attr_str = f"力量: {strength} (初始{self.strength_initial} 修正{self.strength_modifier}), "
        attr_str += f"敏捷: {dexterity} (初始{self.dexterity_initial} 修正{self.dexterity_modifier}), "
        attr_str += f"智力: {intelligence} (初始{self.intelligence_initial} 修正{self.intelligence_modifier}), "
        attr_str += f"感知: {wisdom} (初始{self.wisdom_initial} 修正{self.wisdom_modifier})"
        if self.physical_attack_modifier != 0:
            attr_str += f"\n物理攻击修正: {self.physical_attack_modifier}"
        
        # 格式化生命值字符串
        hp_str = f"生命值: {self.current_hp}/{self.max_hp}"
        
        # 格式化状态字符串
        status_str = "状态: "
        if self.status_list:
            status_details = []
            for status in self.status_list:
                status_details.append(f"{status['name']}(持续{status['duration']}回合, {status['description']})")
            status_str += ", ".join(status_details)
        else:
            status_str += "无"
        
        # 合并所有字符串
        return f"{attr_str}\n{hp_str}\n{status_str}"
    
    def get_inventory(self):
        """返回包含背包中所有物品的字符串"""
        if not self.inventory:
            return "背包: 空"
        
        inventory_str = "背包:"
        for item in self.inventory:
            inventory_str += f"\n- {item['name']} x{item['quantity']}: {item['description']}"
        
        return inventory_str
    
    def add_item(self, name, quantity=1, description=""):
        """向背包中添加物品"""
        # 检查物品是否已存在
        for item in self.inventory:
            if item["name"] == name:
                item["quantity"] += quantity
                return
        
        # 如果不存在，添加为新物品
        self.inventory.append({"name": name, "quantity": quantity, "description": description})
    
    def remove_item(self, name, quantity=1):
        """从背包中移除物品"""
        for i, item in enumerate(self.inventory):
            if item["name"] == name:
                if item["quantity"] < quantity:
                    # 物品数量不足，无法移除指定数量
                    return False
                elif item["quantity"] == quantity:
                    # 物品数量正好等于要移除的数量，移除整个物品
                    self.inventory.pop(i)
                else:
                    # 物品数量足够，减少数量
                    item["quantity"] -= quantity
                return True
        return False  # 物品不存在
        
    def use_item(self, name, quantity=1):
        """使用/消耗物品
        
        Args:
            name: 物品名称
            quantity: 消耗数量，默认为1
            
        Returns:
            bool: 物品是否成功被消耗
            str: 物品描述，如果物品不存在则为空字符串
        """
        item_desc = ""
        for item in self.inventory:
            if item["name"] == name:
                item_desc = item["description"]
                break
                
        # 消耗物品（调用已有的remove_item方法）
        success = self.remove_item(name, quantity)
        
        return success, item_desc
    
    def add_status(self, name, duration, description):
        """添加状态到状态列表"""
        self.status_list.append({"name": name, "duration": duration, "description": description})
    
    def remove_status(self, name):
        """从状态列表中移除状态"""
        for i, status in enumerate(self.status_list):
            if status["name"] == name:
                self.status_list.pop(i)
                return
    
    def take_damage(self, damage_amount):
        """受伤函数，减少当前生命值
        
        Args:
            damage_amount: 伤害数值
            
        Returns:
            bool: 是否存活
        """
        if damage_amount <= 0:
            return True  # 伤害无效
            
        self.current_hp = max(0, self.current_hp - damage_amount)
        return self.current_hp > 0  # 返回是否存活
        
    def update_status_duration(self, turns=1):
        """更新所有状态的持续时间，移除已过期的状态
        
        Args:
            turns: 经过的回合数，默认为1
        """
        if turns <= 0:
            return  # 回合数无效
            
        for i in range(len(self.status_list) - 1, -1, -1):
            self.status_list[i]["duration"] -= turns
            if self.status_list[i]["duration"] <= 0:
                self.status_list.pop(i)
                
    def equip(self, slot, item):
        """装备物品
        
        Args:
            slot: 装备槽位，可选值: weapon, armor, shield, accessory
            item: 要装备的物品字典
            
        Returns:
            bool: 是否成功装备
            dict: 之前装备的物品，如果没有则为None
        """
        if slot not in self.equipment:
            print(f"无效的装备槽位: {slot}")
            return False, None
        
        # 保存之前的装备
        old_equipment = self.equipment[slot]
        
        # 装备新物品
        self.equipment[slot] = item
        
        print(f"{self.name}装备了{item['name']}({slot})")
        return True, old_equipment
    
    def unequip(self, slot):
        """卸下装备
        
        Args:
            slot: 装备槽位，可选值: weapon, armor, shield, accessory
            
        Returns:
            dict: 卸下的装备，如果没有则为None
        """
        if slot not in self.equipment:
            print(f"无效的装备槽位: {slot}")
            return None
        
        # 保存之前的装备
        old_equipment = self.equipment[slot]
        
        # 卸下装备
        self.equipment[slot] = None
        
        if old_equipment:
            print(f"{self.name}卸下了{old_equipment['name']}({slot})")
        return old_equipment
    
    def get_equipment_info(self):
        """获取装备信息"""
        equipment_str = "装备:"
        for slot, item in self.equipment.items():
            if item:
                equipment_str += f"\n- {slot}: {item['name']} - {item['description']}"
            else:
                equipment_str += f"\n- {slot}: 无"
        return equipment_str
    
    def get_defense(self):
        """计算总防御值"""
        defense = 0
        # 计算盔甲防御
        if self.equipment["armor"]:
            defense += self.equipment["armor"].get("armor", 0)
        # 计算盾牌防御
        if self.equipment["shield"]:
            defense += self.equipment["shield"].get("shield_bonus", 0)
        return defense
    
    def get_weapon_damage(self):
        """获取武器骰子伤害"""
        if self.equipment["weapon"]:
            return self.equipment["weapon"].get("dice", "1d4")
        return "1d4"  # 默认徒手伤害
    
    def get_attack_bonus(self):
        """计算攻击加值"""
        bonus = 0
        # 力量加值
        bonus += (self.strength_initial + self.strength_modifier) // 2 - 5
        # 武器加值
        if self.equipment["weapon"]:
            bonus += self.equipment["weapon"].get("bonus", 0)
        return bonus
        
    def to_dict(self):
        """将角色对象转换为字典，用于JSON序列化"""
        return {
            "name": self.name,
            "gender": self.gender,
            "age": self.age,
            "description": self.description,
            "attributes": {
                "strength_initial": self.strength_initial,
                "dexterity_initial": self.dexterity_initial,
                "intelligence_initial": self.intelligence_initial,
                "wisdom_initial": self.wisdom_initial,
                "strength_modifier": self.strength_modifier,
                "dexterity_modifier": self.dexterity_modifier,
                "intelligence_modifier": self.intelligence_modifier,
                "wisdom_modifier": self.wisdom_modifier,
                "physical_attack_modifier": self.physical_attack_modifier,
            },
            "health": {
                "max_hp": self.max_hp,
                "current_hp": self.current_hp
            },
            "inventory": self.inventory,
            "status_list": self.status_list,
            "equipment": self.equipment
        }
        
    @classmethod
    def from_dict(cls, data):
        """从字典创建角色对象"""
        try:
            # 验证必需的字段
            required_fields = ["name", "gender", "age", "description", "attributes", "health"]
            for field in required_fields:
                if field not in data:
                    raise ValueError(f"缺少必需字段: {field}")

            # 验证属性字段
            attr_fields = ["strength_initial", "dexterity_initial", "intelligence_initial", "wisdom_initial",
                          "strength_modifier", "dexterity_modifier", "intelligence_modifier", "wisdom_modifier"]
            for field in attr_fields:
                if field not in data["attributes"]:
                    raise ValueError(f"缺少属性字段: {field}")

            character = cls(
                name=data["name"],
                gender=data["gender"],
                age=data["age"],
                description=data["description"],
                strength_initial=data["attributes"]["strength_initial"],
                dexterity_initial=data["attributes"]["dexterity_initial"],
                intelligence_initial=data["attributes"]["intelligence_initial"],
                wisdom_initial=data["attributes"]["wisdom_initial"],
                strength_modifier=data["attributes"]["strength_modifier"],
                dexterity_modifier=data["attributes"]["dexterity_modifier"],
                intelligence_modifier=data["attributes"]["intelligence_modifier"],
                wisdom_modifier=data["attributes"]["wisdom_modifier"],
                physical_attack_modifier=data["attributes"].get("physical_attack_modifier", 0),
                max_hp=data["health"]["max_hp"],
                current_hp=data["health"]["current_hp"],
                inventory=data.get("inventory", []),
                status_list=data.get("status_list", [])
            )

            # 加载装备数据（如果有）
            if "equipment" in data:
                if isinstance(data["equipment"], dict):
                    character.equipment = data["equipment"]
                else:
                    print(f"警告：装备数据格式不正确，使用默认装备")
                    # 使用默认装备

            print(f"成功创建角色对象: {character.name}")
            return character

        except Exception as e:
            print(f"创建角色对象时出错: {e}")
            import traceback
            traceback.print_exc()
            return None
