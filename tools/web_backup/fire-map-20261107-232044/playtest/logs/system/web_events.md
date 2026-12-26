
## sanjun-narrow-scene-20261107 · 2026-11-07T23:03:23+08:00 · scene
墙缝把窄道挤成两格。前方灰白的身影肩挨着肩，指节刮过墙面。

DM理由：隔离实战：单人枪械与投掷物对抗二十只感染者，不写入战役
[]

## sanjun-narrow-start-20261107 · 2026-11-07T23:03:23+08:00 · start
三军先动。窄道里的东西还在往前挤。

- 三军 先攻: (103)d8 = 103d8；2+6+3+8+3+7+3+4+2+6+4+5+3+3+3+8+1+4+3+2+7+1+7+5+3+4+7+6+3+7+2+7+4+8+2+5+3+5+6+2+1+8+8+2+6+8+6+3+6+1+7+3+6+3+8+8+5+3+8+3+5+8+2+1+2+2+4+5+1+5+2+2+7+6+7+7+1+1+7+4+2+1+8+6+5+7+7+7+4+7+4+3+2+7+2+2+8+3+5+5+1+4+5+3(追骰)+4(追骰)+1(追骰)+1(追骰)+6(追骰)+6(追骰)+6(追骰)+3(追骰)+8(追骰)+7(追骰)+3(追骰)+4(追骰)+4(追骰)=517

- 感染者01 先攻: (3)d8 = 3d8；6+8+5+5(追骰)=24

DM理由：测试要求三军先手并从首回合直接操作；敌方行动保持暂停
[]

## sanjun-rules-ready-20261107 · 2026-11-07T23:14:27+08:00 · sync
墙壁间传来指节的刮擦声。

DM理由：试玩前对齐既定2d8感染者伤害；倒地个体让出通路；未重置任何行动
[]

## 819b8b53-7bf0-4ad9-ae3a-c5ff90bca68b · 2026-11-07T23:19:09+08:00 · attack
三军 · 单发 → 感染者02；消耗 1 发，检定 23 / 防御 20，命中，伤害 10

- 三军→感染者02 命中: (5)d8 = 5d8；4+3+6+5+5=23

- 感染者02 evade: (3)d8 = 3d8；8+2+5+5(追骰)=20

- 三军→感染者02 伤害: (3)d8 = 3d8；1+5+4=10

DM理由：网页玩家操作；按已实现规则执行
[{"entity": "三军", "field": "equipment.ammo.current_mag", "old": 60, "new": 59, "max": null}, {"fire_mode": "single", "rounds": 1, "costs": ["main"], "damage_policy": "firearms-v1"}, {"entity": "感染者02", "field": "hp", "old": 17, "new": 7, "max": 17}, {"hit": true, "damage": 10, "attack": 23, "defense": 20, "geometry": {"distance": 3, "cover": 0, "range_penalty": 0, "high": false, "rubble_dn": 0, "surround_positions": 0}}]

## cbe799b7-3cfd-488d-8216-e869d1042dbf · 2026-11-07T23:19:31+08:00 · game_throw
三军 · 燃烧瓶碎裂，火焰铺开；8 个目标受初始灼伤

- 三军 投掷 燃烧瓶: (3)d8 = 3d8；3+5+8+8(追骰)+6(追骰)=30

- 三军 → 感染者01 爆炸伤害: (1)d8 = 1d8；3=3

- 三军 → 感染者02 爆炸伤害: (1)d8 = 1d8；2=2

- 三军 → 感染者03 爆炸伤害: (1)d8 = 1d8；1=1

- 三军 → 感染者04 爆炸伤害: (1)d8 = 1d8；7=7

- 三军 → 感染者05 爆炸伤害: (1)d8 = 1d8；2=2

- 三军 → 感染者06 爆炸伤害: (1)d8 = 1d8；5=5

- 三军 → 感染者07 爆炸伤害: (1)d8 = 1d8；3=3

- 三军 → 感染者08 爆炸伤害: (1)d8 = 1d8；6=6

DM理由：网页玩家操作；按已实现规则执行
[{"entity": "感染者01", "field": "hp", "old": 17, "new": 14, "max": 17}, {"entity": "感染者02", "field": "hp", "old": 7, "new": 5, "max": 17}, {"entity": "感染者03", "field": "hp", "old": 17, "new": 16, "max": 17}, {"entity": "感染者04", "field": "hp", "old": 17, "new": 10, "max": 17}, {"entity": "感染者05", "field": "hp", "old": 17, "new": 15, "max": 17}, {"entity": "感染者06", "field": "hp", "old": 17, "new": 12, "max": 17}, {"entity": "感染者07", "field": "hp", "old": 17, "new": 14, "max": 17}, {"entity": "感染者08", "field": "hp", "old": 17, "new": 11, "max": 17}, {"throwable": "燃烧瓶", "animation": "molotov-impact", "center": [6, 5], "cells": ["6,3", "6,4", "6,5", "6,6", "6,7", "7,3", "7,4", "7,5", "7,6"], "hits": [{"target": "感染者01", "target_name": "感染者01", "hit": true, "damage": 3, "damage_dice": 1}, {"target": "感染者02", "target_name": "感染者02", "hit": true, "damage": 2, "damage_dice": 1}, {"target": "感染者03", "target_name": "感染者03", "hit": true, "damage": 1, "damage_dice": 1}, {"target": "感染者04", "target_name": "感染者04", "hit": true, "damage": 7, "damage_dice": 1}, {"target": "感染者05", "target_name": "感染者05", "hit": true, "damage": 2, "damage_dice": 1}, {"target": "感染者06", "target_name": "感染者06", "hit": true, "damage": 5, "damage_dice": 1}, {"target": "感染者07", "target_name": "感染者07", "hit": true, "damage": 3, "damage_dice": 1}, {"target": "感染者08", "target_name": "感染者08", "hit": true, "damage": 6, "damage_dice": 1}], "distance": 4, "scatter": null, "duration_rounds": 3, "zone_id": "fire:cbe799b7-3cfd-488d-8216-e869d1042dbf"}]

## b7249c32-a96e-4db5-a752-35d21fc88c6d · 2026-11-07T23:19:33+08:00 · end_turn
三军 · 结束回合

DM理由：网页玩家操作；按已实现规则执行
[]

## npc-8f91408da58448dd963e57c37e67e38e · 2026-11-07T23:19:37+08:00 · move
感染者01 · 尝试移动，实际前进 2 格

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"actor": "感染者01", "path": [[6, 6], [6, 7], [6, 8]], "cost": 2, "costs": ["sub"], "intended_destination": [6, 8], "stopped": "", "intended_path": [[6, 6], [6, 7], [6, 8]], "expected_cost": 2}]

## npc-644620ad86314b4fa5941a846067f34c · 2026-11-07T23:19:38+08:00 · attack
感染者01 攻击 三军 · 自动防御

- 感染者01→三军 命中: (3)d8 = 3d8；1+2+3=6

- 三军 evade: (3)d8 = 3d8；2+6+5=13

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"hit": false, "damage": 0, "attack": 6, "defense": 13, "geometry": {"distance": 1, "cover": 0, "range_penalty": 0, "high": false, "rubble_dn": 0, "surround_positions": 1}}]

## npc-6bc8e50e6b30455d8b0cecc43a22501b · 2026-11-07T23:19:39+08:00 · end_turn
感染者01 结束回合

DM理由：已声明 NPC 行为规则自动执行一个动作
[]

## npc-f7e0192a65f84a769a9fc5d7a20fbf06 · 2026-11-07T23:19:41+08:00 · move
感染者02 · 尝试移动，实际前进 2 格

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"actor": "感染者02", "path": [[7, 6], [7, 7], [7, 8]], "cost": 2, "costs": ["sub"], "intended_destination": [7, 8], "stopped": "", "intended_path": [[7, 6], [7, 7], [7, 8]], "expected_cost": 2}]

## npc-d6b7f9d72e9d47bc8a34ae1a58797998 · 2026-11-07T23:19:42+08:00 · attack
感染者02 攻击 三军 · 自动防御

- 感染者02→三军 命中: (2)d8 = 2d8；3+3=6

- 三军 evade: (3)d8 = 3d8；4+8+6+1(追骰)=19

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"hit": false, "damage": 0, "attack": 6, "defense": 19, "geometry": {"distance": 1, "cover": 0, "range_penalty": 0, "high": false, "rubble_dn": 0, "surround_positions": 2}}]

## npc-315a8317799d4ee481dbcfc91e13fcdd · 2026-11-07T23:19:43+08:00 · end_turn
感染者02 结束回合

DM理由：已声明 NPC 行为规则自动执行一个动作
[]

## npc-6d7c8b4d1b274bac8aa97a71b5224162 · 2026-11-07T23:19:45+08:00 · move
感染者03 · 尝试移动，实际前进 2 格

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"actor": "感染者03", "path": [[6, 5], [6, 6], [6, 7]], "cost": 2, "costs": ["sub"], "intended_destination": [6, 7], "stopped": "", "intended_path": [[6, 5], [6, 6], [6, 7]], "expected_cost": 2}]

## npc-9283e21db21642d99aac091fdd769ec2 · 2026-11-07T23:19:46+08:00 · move
感染者03 · 尝试移动，实际前进 2 格

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"actor": "感染者03", "path": [[6, 7], [5, 8], [5, 9]], "cost": 3, "costs": ["main"], "intended_destination": [5, 9], "stopped": "", "intended_path": [[6, 7], [5, 8], [5, 9]], "expected_cost": 3}]

## npc-ff5dfba9eee5467b9f408dab6db7d030 · 2026-11-07T23:19:47+08:00 · end_turn
感染者03 结束回合

DM理由：已声明 NPC 行为规则自动执行一个动作
[]

## npc-2807fd9b841f425285d15030a30bc617 · 2026-11-07T23:19:49+08:00 · move
感染者04 · 尝试移动，实际前进 2 格

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"actor": "感染者04", "path": [[7, 5], [6, 6], [6, 7]], "cost": 2, "costs": ["sub"], "intended_destination": [6, 7], "stopped": "", "intended_path": [[7, 5], [6, 6], [6, 7]], "expected_cost": 2}]

## npc-79b2a95f531d4916a35172e2e6c3aae6 · 2026-11-07T23:19:50+08:00 · end_turn
感染者04 结束回合

- 感染者04 回合末持续伤害: (1)d8 = 1d8；3=3

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"entity": "感染者04", "field": "hp", "old": 10, "new": 7, "max": 17}]

## npc-7157455dbb5b47379390183b670232fb · 2026-11-07T23:19:51+08:00 · move
感染者05 · 尝试移动，实际前进 4 格

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"actor": "感染者05", "path": [[6, 4], [6, 5], [6, 6], [7, 6], [7, 7]], "cost": 4, "costs": ["sub", "main"], "intended_destination": [7, 7], "stopped": "", "intended_path": [[6, 4], [6, 5], [6, 6], [7, 6], [7, 7]], "expected_cost": 4}]

## npc-895b949fe66a48119b452909179e1f5d · 2026-11-07T23:19:53+08:00 · end_turn
感染者05 结束回合

DM理由：已声明 NPC 行为规则自动执行一个动作
[]

## npc-2ee25566cbcf438dbf14530354dc6d32 · 2026-11-07T23:19:54+08:00 · move
感染者06 · 尝试移动，实际前进 4 格

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"actor": "感染者06", "path": [[7, 4], [6, 5], [6, 6], [5, 7], [5, 8]], "cost": 4, "costs": ["sub", "main"], "intended_destination": [5, 8], "stopped": "", "intended_path": [[7, 4], [6, 5], [6, 6], [5, 7], [5, 8]], "expected_cost": 4}]

## npc-707b3ed09e66485db7967f5f71024672 · 2026-11-07T23:19:55+08:00 · end_turn
感染者06 结束回合

DM理由：已声明 NPC 行为规则自动执行一个动作
[]

## npc-ec97605ecb95472081df4a5ebd1f3aeb · 2026-11-07T23:19:57+08:00 · move
感染者07 · 尝试移动，实际前进 3 格

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"actor": "感染者07", "path": [[6, 3], [6, 4], [6, 5], [6, 6]], "cost": 3, "costs": ["sub"], "intended_destination": [6, 6], "stopped": "", "intended_path": [[6, 3], [6, 4], [6, 5], [6, 6]], "expected_cost": 3}]

## npc-92f5f420226345d2bb3d528e68115b96 · 2026-11-07T23:19:58+08:00 · end_turn
感染者07 结束回合

- 感染者07 回合末持续伤害: (1)d8 = 1d8；3=3

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"entity": "感染者07", "field": "hp", "old": 14, "new": 11, "max": 17}]

## npc-b7a0720e2137488dba36fa89bc527b7b · 2026-11-07T23:19:59+08:00 · move
感染者08 · 尝试移动，实际前进 3 格

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"actor": "感染者08", "path": [[7, 3], [7, 4], [7, 5], [7, 6]], "cost": 3, "costs": ["sub"], "intended_destination": [7, 6], "stopped": "", "intended_path": [[7, 3], [7, 4], [7, 5], [7, 6]], "expected_cost": 3}]
