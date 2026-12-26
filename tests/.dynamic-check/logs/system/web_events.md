
## dynamic-scene-001 · 2026-11-04T22:48:28+08:00 · scene
隔离验证 · 当前真实敌人卡副本

DM理由：isolated test
[]

## dynamic-browser-start · 2026-11-04T22:48:28+08:00 · start
隔离验证：真实敌人副本；测试玩家不是正式角色

- 验证角色 先攻: (5)d8 = 5d8；2+2+2+2+2=10

- 村民感染者F 先攻: (2)d8 = 2d8；2+2=4

DM理由：isolated browser check
[]

## 54baa4ac-2e25-47c3-8ff6-b460c7e248c2 · 2026-11-04T22:50:34+08:00 · move
验证角色 · move

DM理由：网页玩家操作；按已实现规则执行
[{"actor": "验证角色", "path": [[1, 2], [2, 2]], "cost": 1}]

## 54dc7073-a0d3-4f91-8091-1492fc6d5980 · 2026-11-04T22:52:38+08:00 · attack
验证角色 · attack

- 验证角色→村民感染者F 命中: (5)d8 = 5d8；1+2+3+2+2=10

- 村民感染者F evade: (2)d8 = 2d8；1+3=4

- 验证角色→村民感染者F 伤害: (8)d8 = 8d8；6+6+8+6+1+7+4+6+2(追骰)=46

DM理由：网页玩家操作；按已实现规则执行
[{"entity": "验证角色", "field": "equipment.ammo.current_mag", "old": 3, "new": 2, "max": null}, {"entity": "村民感染者F", "field": "hp", "old": 13, "new": -33, "max": 13}, {"hit": true, "damage": 46, "attack": 10, "defense": 4, "geometry": {"distance": 3, "cover": 0, "range_penalty": 0, "high": false, "rubble_dn": 0, "surround_positions": 0}}]

## 6018c103-15f0-43d0-9e5c-0a321b84d607 · 2026-11-04T22:53:45+08:00 · end_turn
验证角色 · end_turn

DM理由：网页玩家操作；按已实现规则执行
[{"note": "下一单位失去行动能力；等待DM advance确认，不会自动跳过"}]

## npc-0670f6eeed794153979546559bc0d7a9 · 2026-11-04T22:54:06+08:00 · advance
村民感染者F 行动

DM理由：已声明 NPC 行为规则自动执行一个动作
[]

## npc-2947b40e206648d1a42aa0d294f73505 · 2026-11-04T22:54:07+08:00 · move
村民感染者G 移动

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"actor": "村民感染者G", "path": [[6, 2], [5, 3], [4, 3], [3, 3]], "cost": 3}]

## npc-45ca0f67c76f459f874bb6470f562b1b · 2026-11-04T22:54:08+08:00 · end_turn
村民感染者G 行动

DM理由：已声明 NPC 行为规则自动执行一个动作
[]

## 8acb474a-449c-4d89-8f2b-f8a81aaccc27 · 2026-11-04T22:55:46+08:00 · reload
验证角色 · reload

DM理由：网页玩家操作；按已实现规则执行
[]

## 977f751b-859e-4cbc-b797-015d5c509cf2 · 2026-11-04T22:58:10+08:00 · end_turn
验证角色 · 结束回合

DM理由：网页玩家操作；按已实现规则执行
[{"note": "下一单位失去行动能力；等待DM advance确认，不会自动跳过"}]

## npc-3fe2e98c09a74fbbafa110d3b68de64d · 2026-11-04T22:58:12+08:00 · advance
村民感染者F 行动

DM理由：已声明 NPC 行为规则自动执行一个动作
[]

## npc-100c44ab7337406982ba07fd14db5216 · 2026-11-04T22:58:13+08:00 · move
村民感染者G 移动

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"actor": "村民感染者G", "path": [[3, 3], [2, 3]], "cost": 1}]

## npc-082bc89176a8461c867fba9c4440c414 · 2026-11-04T22:58:14+08:00 · game_wait_defense
村民感染者G 攻击 验证角色，请选择防御

DM理由：已声明 NPC 行为规则自动执行一个动作
[]

## 9316f59c-9f74-4dfc-ab2f-ca8c51f7e68b · 2026-11-04T23:07:37+08:00 · attack
验证角色 · 防御

- 村民感染者G→验证角色 命中: (3)d8 = 3d8；5+6+6=17

- 验证角色 evade: (5)d8 = 5d8；6+3+2+1+1=13

- 村民感染者G→验证角色 伤害: (4)d8 = 4d8；6+7+3+6=22

DM理由：网页玩家操作；按已实现规则执行
[{"entity": "验证角色", "field": "hp", "old": 29, "new": 7, "max": 29}, {"hit": true, "damage": 22, "attack": 17, "defense": 13, "geometry": {"distance": 1, "cover": 0, "range_penalty": 0, "high": false, "rubble_dn": 0, "surround_positions": 1}}]

## npc-5a666cc1487648a69330d06f4071f8ae · 2026-11-04T23:07:37+08:00 · end_turn
村民感染者G 行动

DM理由：已声明 NPC 行为规则自动执行一个动作
[]

## c777003b-d1fe-4c0e-be59-6d0f3d5048d4 · 2026-11-04T23:09:20+08:00 · attack
验证角色 · 攻击

- 验证角色→村民感染者G 命中: (3)d8 = 3d8；4+6+1=11

- 村民感染者G evade: (2)d8 = 2d8；8+3+8(追骰)+8(追骰)+7(追骰)=34

DM理由：网页玩家操作；按已实现规则执行
[{"entity": "验证角色", "field": "equipment.ammo.current_mag", "old": 8, "new": 7, "max": null}, {"hit": false, "damage": 0, "attack": 11, "defense": 34, "geometry": {"distance": 1, "cover": 0, "range_penalty": 0, "high": false, "rubble_dn": 0, "surround_positions": 1}}]

## qa-special-resolution-001 · 2026-11-04T23:10:57+08:00 · patch
隔离验收：特殊效果由测试 DM 回传确认，继续原游标。

DM理由：隔离验收：模拟 DM 对防御大成功回传，验证 pending_effect 清理与游标继续，不代表正式剧情裁定
[]

## 41bf93f1-ccc6-4e73-9f18-faf691608bc2 · 2026-11-04T23:11:11+08:00 · end_turn
验证角色 · 结束回合

DM理由：网页玩家操作；按已实现规则执行
[{"note": "下一单位失去行动能力；等待DM advance确认，不会自动跳过"}]

## npc-603092b5610e473792e7744eaf6935f3 · 2026-11-04T23:11:11+08:00 · advance
村民感染者F 行动

DM理由：已声明 NPC 行为规则自动执行一个动作
[]

## npc-a7e986698c864464afcb18840eed828c · 2026-11-04T23:11:13+08:00 · game_wait_defense
村民感染者G 攻击 验证角色，请选择防御

DM理由：已声明 NPC 行为规则自动执行一个动作
[]

## 440132bf-cd34-4140-9e4a-dcbe603fdf01 · 2026-11-04T23:12:27+08:00 · attack
队伍已失去行动能力。结果已保存，交回当前剧情。

- 村民感染者G→验证角色 命中: (3)d8 = 3d8；3+2+2=7

- 村民感染者G→验证角色 伤害: (4)d8 = 4d8；4+7+3+3=17

DM理由：网页玩家操作；按已实现规则执行
[{"entity": "验证角色", "field": "hp", "old": 7, "new": -10, "max": 29}, {"hit": true, "damage": 17, "attack": 7, "defense": 4.0, "geometry": {"distance": 1, "cover": 0, "range_penalty": 0, "high": false, "rubble_dn": 0, "surround_positions": 1}}, {"outcome": "defeat"}]

## qa-story-received-001 · 2026-11-04T23:15:43+08:00 · story
隔离验收完成：战斗结果已接回叙事，角色与弹药继续使用已保存状态。

DM理由：隔离浏览器验收，确认本地交接通路，未修改真实游戏
[]
