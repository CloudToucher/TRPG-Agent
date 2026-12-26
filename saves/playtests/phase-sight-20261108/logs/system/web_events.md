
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

## fire-map-expand-20261107 · 2026-11-07T23:30:24+08:00 · sync
窄道后方接着一片院落，侧面的装卸区留出了转移空间。

DM理由：用户要求扩大实战地图；保留正在进行的战局和既有火区
[]

## npc-77142bd73f6a49ccb584813f8e3d2157 · 2026-11-07T23:54:51+08:00 · end_turn
感染者08 结束回合

- 感染者08 火区回合末灼伤: (1)d8 = 1d8；7=7

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"entity": "感染者08", "field": "hp", "old": 11, "new": 4, "max": 17}, {"environment_hits": [{"target": "感染者08", "target_name": "感染者08", "damage": 7, "effect": "fire", "phase": "end_turn", "position": [7, 6]}]}]

## npc-7587d186ea7a4edf8addd441d2e31519 · 2026-11-07T23:54:52+08:00 · move
感染者09 · 尝试移动，实际前进 3 格

- 感染者09 进入火区灼伤: (1)d8 = 1d8；5=5

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"entity": "感染者09", "field": "hp", "old": 17, "new": 12, "max": 17}, {"environment_hits": [{"target": "感染者09", "target_name": "感染者09", "damage": 5, "effect": "fire", "phase": "enter", "position": [6, 3]}]}, {"actor": "感染者09", "path": [[6, 2], [6, 3], [6, 4], [6, 5]], "cost": 3, "costs": ["sub"], "intended_destination": [6, 5], "stopped": "", "intended_path": [[6, 2], [6, 3], [6, 4], [6, 5]], "expected_cost": 3}]

## npc-dc158323431c413582f96dd21e971afa · 2026-11-07T23:54:53+08:00 · end_turn
感染者09 结束回合

- 感染者09 火区回合末灼伤: (1)d8 = 1d8；2=2

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"entity": "感染者09", "field": "hp", "old": 12, "new": 10, "max": 17}, {"environment_hits": [{"target": "感染者09", "target_name": "感染者09", "damage": 2, "effect": "fire", "phase": "end_turn", "position": [6, 5]}]}]

## npc-71a4fb05113146f6b64b5d1d5e10e97e · 2026-11-07T23:54:55+08:00 · move
感染者10 · 尝试移动，实际前进 3 格

- 感染者10 进入火区灼伤: (1)d8 = 1d8；3=3

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"entity": "感染者10", "field": "hp", "old": 17, "new": 14, "max": 17}, {"environment_hits": [{"target": "感染者10", "target_name": "感染者10", "damage": 3, "effect": "fire", "phase": "enter", "position": [7, 3]}]}, {"actor": "感染者10", "path": [[7, 2], [7, 3], [7, 4], [7, 5]], "cost": 3, "costs": ["sub"], "intended_destination": [7, 5], "stopped": "", "intended_path": [[7, 2], [7, 3], [7, 4], [7, 5]], "expected_cost": 3}]

## npc-bf2deef3c03a4da8b39e4aeb5114639b · 2026-11-07T23:54:56+08:00 · end_turn
感染者10 结束回合

- 感染者10 火区回合末灼伤: (1)d8 = 1d8；3=3

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"entity": "感染者10", "field": "hp", "old": 14, "new": 11, "max": 17}, {"environment_hits": [{"target": "感染者10", "target_name": "感染者10", "damage": 3, "effect": "fire", "phase": "end_turn", "position": [7, 5]}]}]

## npc-2938ab6f491648d1a7755a2ac6ae550f · 2026-11-07T23:54:57+08:00 · move
感染者11 · 尝试移动，实际前进 3 格

- 感染者11 进入火区灼伤: (1)d8 = 1d8；2=2

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"entity": "感染者11", "field": "hp", "old": 17, "new": 15, "max": 17}, {"environment_hits": [{"target": "感染者11", "target_name": "感染者11", "damage": 2, "effect": "fire", "phase": "enter", "position": [6, 3]}]}, {"actor": "感染者11", "path": [[6, 1], [6, 2], [6, 3], [6, 4]], "cost": 3, "costs": ["sub"], "intended_destination": [6, 4], "stopped": "", "intended_path": [[6, 1], [6, 2], [6, 3], [6, 4]], "expected_cost": 3}]

## npc-077972a8b04d4a018b6c0b3f5824f8b7 · 2026-11-07T23:54:59+08:00 · end_turn
感染者11 结束回合

- 感染者11 火区回合末灼伤: (1)d8 = 1d8；6=6

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"entity": "感染者11", "field": "hp", "old": 15, "new": 9, "max": 17}, {"environment_hits": [{"target": "感染者11", "target_name": "感染者11", "damage": 6, "effect": "fire", "phase": "end_turn", "position": [6, 4]}]}]

## npc-efe0d86b80ad41fab87824d221030568 · 2026-11-07T23:55:00+08:00 · move
感染者12 · 尝试移动，实际前进 3 格

- 感染者12 进入火区灼伤: (1)d8 = 1d8；5=5

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"entity": "感染者12", "field": "hp", "old": 17, "new": 12, "max": 17}, {"environment_hits": [{"target": "感染者12", "target_name": "感染者12", "damage": 5, "effect": "fire", "phase": "enter", "position": [7, 3]}]}, {"actor": "感染者12", "path": [[7, 1], [7, 2], [7, 3], [7, 4]], "cost": 3, "costs": ["sub"], "intended_destination": [7, 4], "stopped": "", "intended_path": [[7, 1], [7, 2], [7, 3], [7, 4]], "expected_cost": 3}]

## npc-f888370983dc4d698a814051dd831900 · 2026-11-07T23:55:01+08:00 · end_turn
感染者12 结束回合

- 感染者12 火区回合末灼伤: (1)d8 = 1d8；8+2(追骰)=10

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"entity": "感染者12", "field": "hp", "old": 12, "new": 2, "max": 17}, {"environment_hits": [{"target": "感染者12", "target_name": "感染者12", "damage": 10, "effect": "fire", "phase": "end_turn", "position": [7, 4]}]}]

## npc-3f515fabfc5a4b73a322744b01933b70 · 2026-11-07T23:55:03+08:00 · move
感染者13 · 尝试移动，实际前进 3 格

- 感染者13 进入火区灼伤: (1)d8 = 1d8；6=6

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"entity": "感染者13", "field": "hp", "old": 17, "new": 11, "max": 17}, {"environment_hits": [{"target": "感染者13", "target_name": "感染者13", "damage": 6, "effect": "fire", "phase": "enter", "position": [6, 3]}]}, {"actor": "感染者13", "path": [[6, 0], [6, 1], [6, 2], [6, 3]], "cost": 3, "costs": ["sub"], "intended_destination": [6, 3], "stopped": "", "intended_path": [[6, 0], [6, 1], [6, 2], [6, 3]], "expected_cost": 3}]

## npc-4d723159b8184d95be653d1b116c6c7b · 2026-11-07T23:55:04+08:00 · end_turn
感染者13 结束回合

- 感染者13 火区回合末灼伤: (1)d8 = 1d8；3=3

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"entity": "感染者13", "field": "hp", "old": 11, "new": 8, "max": 17}, {"environment_hits": [{"target": "感染者13", "target_name": "感染者13", "damage": 3, "effect": "fire", "phase": "end_turn", "position": [6, 3]}]}]

## npc-3aae762e039c4e439415dfef442f7939 · 2026-11-07T23:55:06+08:00 · move
感染者14 · 尝试移动，实际前进 3 格

- 感染者14 进入火区灼伤: (1)d8 = 1d8；5=5

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"entity": "感染者14", "field": "hp", "old": 17, "new": 12, "max": 17}, {"environment_hits": [{"target": "感染者14", "target_name": "感染者14", "damage": 5, "effect": "fire", "phase": "enter", "position": [7, 3]}]}, {"actor": "感染者14", "path": [[7, 0], [7, 1], [7, 2], [7, 3]], "cost": 3, "costs": ["sub"], "intended_destination": [7, 3], "stopped": "", "intended_path": [[7, 0], [7, 1], [7, 2], [7, 3]], "expected_cost": 3}]

## npc-e6d26c49a09940e7b7a768e2694aecbf · 2026-11-07T23:55:07+08:00 · end_turn
感染者14 结束回合

- 感染者14 火区回合末灼伤: (1)d8 = 1d8；1=1

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"entity": "感染者14", "field": "hp", "old": 12, "new": 11, "max": 17}, {"environment_hits": [{"target": "感染者14", "target_name": "感染者14", "damage": 1, "effect": "fire", "phase": "end_turn", "position": [7, 3]}]}]

## npc-a93115a1204a4e2fba89b711c2368a9d · 2026-11-07T23:55:08+08:00 · move
感染者15 · 尝试移动，实际前进 3 格

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"actor": "感染者15", "path": [[6, -1], [6, 0], [6, 1], [6, 2]], "cost": 3, "costs": ["sub"], "intended_destination": [6, 2], "stopped": "", "intended_path": [[6, -1], [6, 0], [6, 1], [6, 2]], "expected_cost": 3}]

## npc-04335cb041d34e53bdbd5c8bb4383515 · 2026-11-07T23:55:10+08:00 · end_turn
感染者15 结束回合

DM理由：已声明 NPC 行为规则自动执行一个动作
[]

## npc-10558534d7234c2c933d8b5cabd4a2c4 · 2026-11-07T23:55:11+08:00 · move
感染者16 · 尝试移动，实际前进 3 格

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"actor": "感染者16", "path": [[7, -1], [7, 0], [7, 1], [7, 2]], "cost": 3, "costs": ["sub"], "intended_destination": [7, 2], "stopped": "", "intended_path": [[7, -1], [7, 0], [7, 1], [7, 2]], "expected_cost": 3}]

## npc-cea40cc212ed4b0b9ec894b0cc6ba18b · 2026-11-07T23:55:12+08:00 · end_turn
感染者16 结束回合

DM理由：已声明 NPC 行为规则自动执行一个动作
[]

## npc-3f127eae63bd476485d5eaf2ccc36ff2 · 2026-11-07T23:55:14+08:00 · move
感染者17 · 尝试移动，实际前进 3 格

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"actor": "感染者17", "path": [[6, -2], [6, -1], [6, 0], [6, 1]], "cost": 3, "costs": ["sub"], "intended_destination": [6, 1], "stopped": "", "intended_path": [[6, -2], [6, -1], [6, 0], [6, 1]], "expected_cost": 3}]

## npc-83dddb778a6347f081aeffd7693a67b1 · 2026-11-07T23:55:15+08:00 · end_turn
感染者17 结束回合

DM理由：已声明 NPC 行为规则自动执行一个动作
[]

## npc-71c7f851dc01461eb96fbac44a242dc9 · 2026-11-07T23:55:17+08:00 · move
感染者18 · 尝试移动，实际前进 3 格

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"actor": "感染者18", "path": [[7, -2], [7, -1], [7, 0], [7, 1]], "cost": 3, "costs": ["sub"], "intended_destination": [7, 1], "stopped": "", "intended_path": [[7, -2], [7, -1], [7, 0], [7, 1]], "expected_cost": 3}]

## npc-581ba35e2ad74a5f9dcfb271c232cc25 · 2026-11-07T23:55:18+08:00 · end_turn
感染者18 结束回合

DM理由：已声明 NPC 行为规则自动执行一个动作
[]

## npc-8ad6c5c03d4543eba342ab5919ccec39 · 2026-11-07T23:55:19+08:00 · move
感染者19 · 尝试移动，实际前进 3 格

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"actor": "感染者19", "path": [[6, -3], [6, -2], [6, -1], [6, 0]], "cost": 3, "costs": ["sub"], "intended_destination": [6, 0], "stopped": "", "intended_path": [[6, -3], [6, -2], [6, -1], [6, 0]], "expected_cost": 3}]

## npc-81fbfc4374154288b21e68c26c1b60c2 · 2026-11-07T23:55:21+08:00 · end_turn
感染者19 结束回合

DM理由：已声明 NPC 行为规则自动执行一个动作
[]

## npc-e89f2ae7ff1f475490949cef6a29b2a5 · 2026-11-07T23:55:22+08:00 · move
感染者20 · 尝试移动，实际前进 3 格

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"actor": "感染者20", "path": [[7, -3], [7, -2], [7, -1], [7, 0]], "cost": 3, "costs": ["sub"], "intended_destination": [7, 0], "stopped": "", "intended_path": [[7, -3], [7, -2], [7, -1], [7, 0]], "expected_cost": 3}]

## npc-e3824283dcd844d39d12356aa7eb4962 · 2026-11-07T23:55:23+08:00 · end_turn
感染者20 结束回合

DM理由：已声明 NPC 行为规则自动执行一个动作
[]

## 1d3dbe49-7c29-4279-a63c-0790db9e3cce · 2026-11-08T00:19:06+08:00 · attack
三军 · 快速连射 → 感染者04；消耗 3 发，检定 41 / 防御 13，命中，伤害 22

- 三军→感染者04 命中: (6)d8 = 6d8；4+3+7+8+1+8+7(追骰)+3(追骰)=41

- 感染者04 evade: (3)d8 = 3d8；3+1+8+1(追骰)=13

- 三军→感染者04 伤害: (4)d8 = 4d8；6+4+7+5=22

DM理由：网页玩家操作；按已实现规则执行
[{"entity": "三军", "field": "equipment.ammo.current_mag", "old": 59, "new": 56, "max": null}, {"fire_mode": "rapid", "rounds": 3, "costs": ["main"], "damage_policy": "firearms-v1"}, {"entity": "感染者04", "field": "hp", "old": 7, "new": -15, "max": 17}, {"hit": true, "damage": 22, "attack": 41, "defense": 13, "geometry": {"distance": 2, "cover": 0, "range_penalty": 0, "high": false, "rubble_dn": 0, "surround_positions": 0}}]

## d1a132b6-7b05-448a-8336-5d2d0df57787 · 2026-11-08T00:19:12+08:00 · move
三军 · 尝试移动，实际前进 3 格

DM理由：网页玩家操作；按已实现规则执行
[{"actor": "三军", "path": [[6, 9], [6, 10], [6, 11], [6, 12]], "cost": 3, "costs": ["sub"], "intended_destination": [6, 12], "stopped": "", "intended_path": [[6, 9], [6, 10], [6, 11], [6, 12]], "expected_cost": 3}]

## fecc0af6-7e5a-413c-9859-5ca478090b6c · 2026-11-08T00:19:17+08:00 · end_turn
三军 · 结束回合

DM理由：网页玩家操作；按已实现规则执行
[]

## npc-f965afb4d6b344d4b584ceabce0b2f98 · 2026-11-08T00:19:17+08:00 · move
感染者01 · 尝试移动，实际前进 3 格

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"actor": "感染者01", "path": [[6, 8], [6, 9], [6, 10], [6, 11]], "cost": 3, "costs": ["sub"], "intended_destination": [6, 11], "stopped": "", "intended_path": [[6, 8], [6, 9], [6, 10], [6, 11]], "expected_cost": 3}]

## npc-94a1238ac3d24a51a9f1c31eba3e188a · 2026-11-08T00:19:19+08:00 · attack
感染者01 攻击 三军 · 自动防御

- 感染者01→三军 命中: (3)d8 = 3d8；2+1+4=7

- 三军 evade: (3)d8 = 3d8；1+8+5+8(追骰)+5(追骰)=27

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"hit": false, "damage": 0, "attack": 7, "defense": 27, "geometry": {"distance": 1, "cover": 0, "range_penalty": 0, "high": false, "rubble_dn": 0, "surround_positions": 1}}, {"effect": "反击绊摔", "actor": "三军", "target": "感染者01"}]

## npc-9485a390aca44596b9c34bff36956e16 · 2026-11-08T00:19:20+08:00 · end_turn
感染者01 结束回合

DM理由：已声明 NPC 行为规则自动执行一个动作
[]

## npc-730400f4626b4b058a06cc3040b0b9d8 · 2026-11-08T00:19:21+08:00 · move
感染者02 · 尝试移动，实际前进 3 格

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"actor": "感染者02", "path": [[7, 8], [7, 9], [7, 10], [7, 11]], "cost": 3, "costs": ["sub"], "intended_destination": [7, 11], "stopped": "", "intended_path": [[7, 8], [7, 9], [7, 10], [7, 11]], "expected_cost": 3}]

## npc-a447b52f738d41f69045ef658d843595 · 2026-11-08T00:19:23+08:00 · attack
感染者02 攻击 三军 · 自动防御

- 感染者02→三军 命中: (2)d8 = 2d8；4+3=7

- 三军 evade: (3)d8 = 3d8；2+2+2=6

- 感染者02→三军 伤害: (2)d8 = 2d8；1+6=7

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"entity": "三军", "field": "hp", "old": 23, "new": 16, "max": 23}, {"hit": true, "damage": 7, "attack": 7, "defense": 6, "geometry": {"distance": 1, "cover": 0, "range_penalty": 0, "high": false, "rubble_dn": 0, "surround_positions": 2}}]

## npc-a5cf70a33e7449aeaed81624f9b448b3 · 2026-11-08T00:19:24+08:00 · end_turn
感染者02 结束回合

DM理由：已声明 NPC 行为规则自动执行一个动作
[]

## npc-1b374ce590e3480091fa88894b069914 · 2026-11-08T00:19:25+08:00 · move
感染者03 · 尝试移动，实际前进 3 格

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"actor": "感染者03", "path": [[5, 9], [5, 10], [5, 11], [5, 12]], "cost": 3, "costs": ["sub"], "intended_destination": [5, 12], "stopped": "", "intended_path": [[5, 9], [5, 10], [5, 11], [5, 12]], "expected_cost": 3}]

## npc-47510ae6c4c04887af153af1b4b34a06 · 2026-11-08T00:19:27+08:00 · attack
感染者03 攻击 三军 · 自动防御

- 感染者03→三军 命中: (3)d8 = 3d8；1+5+4=10

- 三军 evade: (3)d8 = 3d8；8+1+3+2(追骰)=14

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"hit": false, "damage": 0, "attack": 10, "defense": 14, "geometry": {"distance": 1, "cover": 0, "range_penalty": 0, "high": false, "rubble_dn": 0, "surround_positions": 3}}]

## npc-125059c6fe6a440685e0cf1a9932c369 · 2026-11-08T00:19:28+08:00 · end_turn
感染者03 结束回合

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"note": "下一单位失去行动能力；等待DM advance确认，不会自动跳过"}]

## npc-f1fc5765306d4f4aa2460b823f2dbb25 · 2026-11-08T00:19:29+08:00 · advance
感染者04 行动

DM理由：已声明 NPC 行为规则自动执行一个动作
[]

## npc-ca0d5e36cc384948a69c7674b83a250e · 2026-11-08T00:19:31+08:00 · move
感染者05 · 尝试移动，实际前进 6 格

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"actor": "感染者05", "path": [[7, 7], [7, 8], [7, 9], [7, 10], [8, 10], [8, 11], [7, 12]], "cost": 6, "costs": ["sub", "main"], "intended_destination": [7, 12], "stopped": "", "intended_path": [[7, 7], [7, 8], [7, 9], [7, 10], [8, 10], [8, 11], [7, 12]], "expected_cost": 6}]

## npc-1882736c775b46658393d62de1722b03 · 2026-11-08T00:19:32+08:00 · end_turn
感染者05 结束回合

DM理由：已声明 NPC 行为规则自动执行一个动作
[]

## npc-d205248f24444ef38b74465f33cf143e · 2026-11-08T00:19:33+08:00 · move
感染者06 · 尝试移动，实际前进 3 格

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"actor": "感染者06", "path": [[5, 8], [6, 8], [6, 9], [6, 10]], "cost": 3, "costs": ["sub"], "intended_destination": [6, 10], "stopped": "", "intended_path": [[5, 8], [6, 8], [6, 9], [6, 10]], "expected_cost": 3}]

## npc-7c78bbabff5a41b1a8d504f6ca21be7e · 2026-11-08T00:19:35+08:00 · end_turn
感染者06 结束回合

DM理由：已声明 NPC 行为规则自动执行一个动作
[]

## npc-2d13de1962ee44bfbf421c2c95eb75fc · 2026-11-08T00:19:36+08:00 · move
感染者07 · 尝试移动，实际前进 5 格

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"actor": "感染者07", "path": [[6, 6], [6, 7], [6, 8], [6, 9], [5, 10], [5, 11]], "cost": 5, "costs": ["sub", "main"], "intended_destination": [5, 11], "stopped": "", "intended_path": [[6, 6], [6, 7], [6, 8], [6, 9], [5, 10], [5, 11]], "expected_cost": 5}]

## npc-502dc3e712b540b2ba4376f7fd464309 · 2026-11-08T00:19:37+08:00 · end_turn
感染者07 结束回合

DM理由：已声明 NPC 行为规则自动执行一个动作
[]

## npc-5964db3e766f49baa1252f5b27581e81 · 2026-11-08T00:19:39+08:00 · move
感染者08 · 尝试移动，实际前进 4 格

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"actor": "感染者08", "path": [[7, 6], [7, 7], [7, 8], [7, 9], [7, 10]], "cost": 4, "costs": ["sub", "main"], "intended_destination": [7, 10], "stopped": "", "intended_path": [[7, 6], [7, 7], [7, 8], [7, 9], [7, 10]], "expected_cost": 4}]

## npc-61bc513976af4bc99bc43966cacb869a · 2026-11-08T00:19:40+08:00 · end_turn
感染者08 结束回合

DM理由：已声明 NPC 行为规则自动执行一个动作
[]

## npc-1fe71693860f4ae191877f1a3120bc09 · 2026-11-08T00:19:42+08:00 · move
感染者09 · 尝试移动，实际前进 4 格

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"actor": "感染者09", "path": [[6, 5], [6, 6], [6, 7], [6, 8], [6, 9]], "cost": 4, "costs": ["sub", "main"], "intended_destination": [6, 9], "stopped": "", "intended_path": [[6, 5], [6, 6], [6, 7], [6, 8], [6, 9]], "expected_cost": 4}]

## npc-a7caa1d3a2b242e39120adc36e9797dd · 2026-11-08T00:19:43+08:00 · end_turn
感染者09 结束回合

DM理由：已声明 NPC 行为规则自动执行一个动作
[]

## npc-37773cfec60a46daa87416057c0c473d · 2026-11-08T00:19:44+08:00 · move
感染者10 · 尝试移动，实际前进 6 格

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"actor": "感染者10", "path": [[7, 5], [7, 6], [7, 7], [7, 8], [7, 9], [8, 9], [8, 10]], "cost": 6, "costs": ["sub", "main"], "intended_destination": [8, 10], "stopped": "", "intended_path": [[7, 5], [7, 6], [7, 7], [7, 8], [7, 9], [8, 9], [8, 10]], "expected_cost": 6}]

## npc-a758065a91984868aa84e628e02e7381 · 2026-11-08T00:19:46+08:00 · end_turn
感染者10 结束回合

DM理由：已声明 NPC 行为规则自动执行一个动作
[]

## npc-e26c31e86ff24a70bb4b71f3f0d4d10d · 2026-11-08T00:19:47+08:00 · move
感染者11 · 尝试移动，实际前进 6 格

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"actor": "感染者11", "path": [[6, 4], [6, 5], [6, 6], [6, 7], [6, 8], [7, 8], [7, 9]], "cost": 6, "costs": ["sub", "main"], "intended_destination": [7, 9], "stopped": "", "intended_path": [[6, 4], [6, 5], [6, 6], [6, 7], [6, 8], [7, 8], [7, 9]], "expected_cost": 6}]

## npc-00725119037d446585d92a17e75f3bfb · 2026-11-08T00:19:48+08:00 · end_turn
感染者11 结束回合

DM理由：已声明 NPC 行为规则自动执行一个动作
[]

## npc-6b1da242842e4317bd53fd151d3928f0 · 2026-11-08T00:19:50+08:00 · move
感染者12 · 尝试移动，实际前进 4 格

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"actor": "感染者12", "path": [[7, 4], [6, 5], [6, 6], [6, 7], [6, 8]], "cost": 4, "costs": ["sub", "main"], "intended_destination": [6, 8], "stopped": "", "intended_path": [[7, 4], [6, 5], [6, 6], [6, 7], [6, 8]], "expected_cost": 4}]

## npc-6fc2b9a165824dd88c15d31dd10d584f · 2026-11-08T00:19:51+08:00 · end_turn
感染者12 结束回合

DM理由：已声明 NPC 行为规则自动执行一个动作
[]

## npc-72455f0ff467488cb9a4ed4c0933ad3d · 2026-11-08T00:19:53+08:00 · move
感染者13 · 尝试移动，实际前进 6 格

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"actor": "感染者13", "path": [[6, 3], [6, 4], [6, 5], [6, 6], [6, 7], [7, 7], [7, 8]], "cost": 6, "costs": ["sub", "main"], "intended_destination": [7, 8], "stopped": "", "intended_path": [[6, 3], [6, 4], [6, 5], [6, 6], [6, 7], [7, 7], [7, 8]], "expected_cost": 6}]

## npc-c8f302e13a224e8abee55b9c50b658aa · 2026-11-08T00:19:54+08:00 · end_turn
感染者13 结束回合

DM理由：已声明 NPC 行为规则自动执行一个动作
[]

## npc-17a7bf0523044041a41f238c3ebb9dc4 · 2026-11-08T00:19:56+08:00 · move
感染者14 · 尝试移动，实际前进 4 格

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"actor": "感染者14", "path": [[7, 3], [6, 4], [6, 5], [6, 6], [6, 7]], "cost": 4, "costs": ["sub", "main"], "intended_destination": [6, 7], "stopped": "", "intended_path": [[7, 3], [6, 4], [6, 5], [6, 6], [6, 7]], "expected_cost": 4}]

## npc-75bf3a41c87e4ae08ee60ca785c9ae9d · 2026-11-08T00:19:57+08:00 · end_turn
感染者14 结束回合

- 感染者14 火区回合末灼伤: (1)d8 = 1d8；5=5

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"entity": "感染者14", "field": "hp", "old": 11, "new": 6, "max": 17}, {"environment_hits": [{"target": "感染者14", "target_name": "感染者14", "damage": 5, "effect": "fire", "phase": "end_turn", "position": [6, 7]}]}]

## npc-67224c1ee1754a4cb2479526b3f62821 · 2026-11-08T00:19:58+08:00 · move
感染者15 · 尝试移动，实际前进 6 格

- 感染者15 进入火区灼伤: (1)d8 = 1d8；7=7

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"entity": "感染者15", "field": "hp", "old": 17, "new": 10, "max": 17}, {"environment_hits": [{"target": "感染者15", "target_name": "感染者15", "damage": 7, "effect": "fire", "phase": "enter", "position": [6, 3]}]}, {"actor": "感染者15", "path": [[6, 2], [6, 3], [6, 4], [6, 5], [6, 6], [7, 6], [7, 7]], "cost": 6, "costs": ["sub", "main"], "intended_destination": [7, 7], "stopped": "", "intended_path": [[6, 2], [6, 3], [6, 4], [6, 5], [6, 6], [7, 6], [7, 7]], "expected_cost": 6}]

## npc-174e9905ee4d4e8f82f71ca6c616f11b · 2026-11-08T00:20:00+08:00 · end_turn
感染者15 结束回合

DM理由：已声明 NPC 行为规则自动执行一个动作
[]

## npc-5c4e6fc99e384a8092c6a734c9e4dd07 · 2026-11-08T00:20:01+08:00 · move
感染者16 · 尝试移动，实际前进 4 格

- 感染者16 进入火区灼伤: (1)d8 = 1d8；2=2

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"entity": "感染者16", "field": "hp", "old": 17, "new": 15, "max": 17}, {"environment_hits": [{"target": "感染者16", "target_name": "感染者16", "damage": 2, "effect": "fire", "phase": "enter", "position": [6, 3]}]}, {"actor": "感染者16", "path": [[7, 2], [6, 3], [6, 4], [6, 5], [6, 6]], "cost": 4, "costs": ["sub", "main"], "intended_destination": [6, 6], "stopped": "", "intended_path": [[7, 2], [6, 3], [6, 4], [6, 5], [6, 6]], "expected_cost": 4}]

## npc-bf20a09b610d41e88da32d4a23a94607 · 2026-11-08T00:20:03+08:00 · move
感染者16 · 尝试移动，实际前进 2 格

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"actor": "感染者16", "path": [[6, 6], [5, 7], [5, 8]], "cost": 2, "costs": [], "intended_destination": [5, 8], "stopped": "", "intended_path": [[6, 6], [5, 7], [5, 8]], "expected_cost": 2}]

## npc-8caaf74fe06e4d9da3eea65d16d1d04e · 2026-11-08T00:20:04+08:00 · end_turn
感染者16 结束回合

DM理由：已声明 NPC 行为规则自动执行一个动作
[]

## npc-79ca6b559f364e158873f0b2b1abded2 · 2026-11-08T00:20:05+08:00 · move
感染者17 · 尝试移动，实际前进 5 格

- 感染者17 进入火区灼伤: (1)d8 = 1d8；2=2

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"entity": "感染者17", "field": "hp", "old": 17, "new": 15, "max": 17}, {"environment_hits": [{"target": "感染者17", "target_name": "感染者17", "damage": 2, "effect": "fire", "phase": "enter", "position": [6, 3]}]}, {"actor": "感染者17", "path": [[6, 1], [6, 2], [6, 3], [6, 4], [6, 5], [6, 6]], "cost": 5, "costs": ["sub", "main"], "intended_destination": [6, 6], "stopped": "", "intended_path": [[6, 1], [6, 2], [6, 3], [6, 4], [6, 5], [6, 6]], "expected_cost": 5}]

## npc-5b36928df1164650aa223f3556914399 · 2026-11-08T00:20:07+08:00 · end_turn
感染者17 结束回合

- 感染者17 火区回合末灼伤: (1)d8 = 1d8；8+5(追骰)=13

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"entity": "感染者17", "field": "hp", "old": 15, "new": 2, "max": 17}, {"environment_hits": [{"target": "感染者17", "target_name": "感染者17", "damage": 13, "effect": "fire", "phase": "end_turn", "position": [6, 6]}]}]

## npc-288fa1beb70443b1ac5c36af833f9eec · 2026-11-08T00:20:08+08:00 · move
感染者18 · 尝试移动，实际前进 5 格

- 感染者18 进入火区灼伤: (1)d8 = 1d8；1=1

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"entity": "感染者18", "field": "hp", "old": 17, "new": 16, "max": 17}, {"environment_hits": [{"target": "感染者18", "target_name": "感染者18", "damage": 1, "effect": "fire", "phase": "enter", "position": [7, 3]}]}, {"actor": "感染者18", "path": [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5], [7, 6]], "cost": 5, "costs": ["sub", "main"], "intended_destination": [7, 6], "stopped": "", "intended_path": [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5], [7, 6]], "expected_cost": 5}]

## npc-6076f72cb2ef42988df00d59d5e53252 · 2026-11-08T00:20:09+08:00 · end_turn
感染者18 结束回合

- 感染者18 火区回合末灼伤: (1)d8 = 1d8；7=7

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"entity": "感染者18", "field": "hp", "old": 16, "new": 9, "max": 17}, {"environment_hits": [{"target": "感染者18", "target_name": "感染者18", "damage": 7, "effect": "fire", "phase": "end_turn", "position": [7, 6]}]}]

## npc-bca666d9dd604bca9bacf565f2b0cc80 · 2026-11-08T00:20:11+08:00 · move
感染者19 · 尝试移动，实际前进 5 格

- 感染者19 进入火区灼伤: (1)d8 = 1d8；1=1

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"entity": "感染者19", "field": "hp", "old": 17, "new": 16, "max": 17}, {"environment_hits": [{"target": "感染者19", "target_name": "感染者19", "damage": 1, "effect": "fire", "phase": "enter", "position": [6, 3]}]}, {"actor": "感染者19", "path": [[6, 0], [6, 1], [6, 2], [6, 3], [6, 4], [6, 5]], "cost": 5, "costs": ["sub", "main"], "intended_destination": [6, 5], "stopped": "", "intended_path": [[6, 0], [6, 1], [6, 2], [6, 3], [6, 4], [6, 5]], "expected_cost": 5}]

## npc-286450e82c5e4b4e9487c8b10f3e33df · 2026-11-08T00:20:12+08:00 · end_turn
感染者19 结束回合

- 感染者19 火区回合末灼伤: (1)d8 = 1d8；2=2

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"entity": "感染者19", "field": "hp", "old": 16, "new": 14, "max": 17}, {"environment_hits": [{"target": "感染者19", "target_name": "感染者19", "damage": 2, "effect": "fire", "phase": "end_turn", "position": [6, 5]}]}]

## npc-9937b7329e7a459e9ff38fdfbc429139 · 2026-11-08T00:20:14+08:00 · move
感染者20 · 尝试移动，实际前进 5 格

- 感染者20 进入火区灼伤: (1)d8 = 1d8；7=7

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"entity": "感染者20", "field": "hp", "old": 17, "new": 10, "max": 17}, {"environment_hits": [{"target": "感染者20", "target_name": "感染者20", "damage": 7, "effect": "fire", "phase": "enter", "position": [7, 3]}]}, {"actor": "感染者20", "path": [[7, 0], [7, 1], [7, 2], [7, 3], [7, 4], [7, 5]], "cost": 5, "costs": ["sub", "main"], "intended_destination": [7, 5], "stopped": "", "intended_path": [[7, 0], [7, 1], [7, 2], [7, 3], [7, 4], [7, 5]], "expected_cost": 5}]

## npc-6fc4bdbfe0da43e5aa2d9dbb8b422500 · 2026-11-08T00:20:15+08:00 · end_turn
感染者20 结束回合

- 感染者20 火区回合末灼伤: (1)d8 = 1d8；8+4(追骰)=12

- 感染者20 濒死: (4)d8 = 4d8；6+8+5+2+3(追骰)=24

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"entity": "感染者20", "field": "hp", "old": 10, "new": -2, "max": 17}, {"environment_hits": [{"target": "感染者20", "target_name": "感染者20", "damage": 12, "effect": "fire", "phase": "end_turn", "position": [7, 5]}]}]

## 80575155-2883-47c8-932c-b823de39f89e · 2026-11-08T01:44:37+08:00 · game_throw
三军 · 手雷落地，下一名单位行动前爆炸

- 三军 投掷 手雷: (3)d8 = 3d8；2+3+3=8

DM理由：网页玩家操作；按已实现规则执行
[{"throwable": "手雷", "animation": "grenade-throw", "center": [7, 10], "cells": ["6,10", "6,11", "7,10", "7,11", "7,9", "8,10", "8,9"], "distance": 2, "scatter": null, "armed": true, "zone_id": "grenade:80575155-2883-47c8-932c-b823de39f89e"}]

## 02294b67-6cc3-47ce-a8d5-62b80864987f · 2026-11-08T01:44:42+08:00 · move
三军 · 尝试移动，实际前进 3 格

DM理由：网页玩家操作；按已实现规则执行
[{"actor": "三军", "path": [[6, 12], [6, 13], [6, 14], [6, 15]], "cost": 3, "costs": ["main"], "intended_destination": [6, 15], "stopped": "", "intended_path": [[6, 12], [6, 13], [6, 14], [6, 15]], "expected_cost": 3}]

## f485f8c5-9822-4405-bc01-4408f355c611 · 2026-11-08T01:44:45+08:00 · end_turn
三军 · 结束回合

DM理由：网页玩家操作；按已实现规则执行
[]

## npc-dd600f1a83d84c6c931b756325735fcd · 2026-11-08T01:44:45+08:00 · game_detonate
手雷爆炸；6 个目标受到爆炸伤害

- 三军 → 感染者01 爆炸伤害: (2)d8 = 2d8；2+3=5

- 三军 → 感染者02 爆炸伤害: (2)d8 = 2d8；1+1=2

- 三军 → 感染者06 爆炸伤害: (2)d8 = 2d8；2+5=7

- 三军 → 感染者08 爆炸伤害: (4)d8 = 4d8；7+5+3+1=16

- 三军 → 感染者10 爆炸伤害: (2)d8 = 2d8；6+3=9

- 三军 → 感染者11 爆炸伤害: (2)d8 = 2d8；4+8+2(追骰)=14

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"entity": "感染者01", "field": "hp", "old": 14, "new": 9, "max": 17}, {"entity": "感染者02", "field": "hp", "old": 5, "new": 3, "max": 17}, {"entity": "感染者06", "field": "hp", "old": 12, "new": 5, "max": 17}, {"entity": "感染者08", "field": "hp", "old": 4, "new": -12, "max": 17}, {"entity": "感染者10", "field": "hp", "old": 11, "new": 2, "max": 17}, {"entity": "感染者11", "field": "hp", "old": 9, "new": -5, "max": 17}, {"throwable": "手雷", "animation": "grenade-detonate", "center": [7, 10], "cells": ["6,10", "6,11", "7,10", "7,11", "7,9", "8,10", "8,9"], "hits": [{"target": "感染者01", "target_name": "感染者01", "hit": true, "damage": 5, "damage_dice": 2}, {"target": "感染者02", "target_name": "感染者02", "hit": true, "damage": 2, "damage_dice": 2}, {"target": "感染者06", "target_name": "感染者06", "hit": true, "damage": 7, "damage_dice": 2}, {"target": "感染者08", "target_name": "感染者08", "hit": true, "damage": 16, "damage_dice": 4}, {"target": "感染者10", "target_name": "感染者10", "hit": true, "damage": 9, "damage_dice": 2}, {"target": "感染者11", "target_name": "感染者11", "hit": true, "damage": 14, "damage_dice": 2}], "zone_id": "grenade:80575155-2883-47c8-932c-b823de39f89e"}]

## npc-8cdd23701af148f1b5f85c24ebbc777e · 2026-11-08T01:44:46+08:00 · stand
感染者01 起身，消耗副行动

DM理由：已声明 NPC 行为规则自动执行一个动作
[]

## npc-73f5f343f2e74bafac88f6f90affd7ea · 2026-11-08T01:44:48+08:00 · move
感染者01 · 尝试移动，实际前进 3 格

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"actor": "感染者01", "path": [[6, 11], [6, 12], [6, 13], [6, 14]], "cost": 3, "costs": ["main"], "intended_destination": [6, 14], "stopped": "", "intended_path": [[6, 11], [6, 12], [6, 13], [6, 14]], "expected_cost": 3}]

## npc-903f7533dc7a4744ab844f3fea5d826c · 2026-11-08T01:44:49+08:00 · end_turn
感染者01 结束回合

DM理由：已声明 NPC 行为规则自动执行一个动作
[]

## npc-36c0231fb8264404a2fa73c51e480f29 · 2026-11-08T01:44:50+08:00 · move
感染者02 · 尝试移动，实际前进 4 格

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"actor": "感染者02", "path": [[7, 11], [6, 12], [6, 13], [7, 13], [7, 14]], "cost": 4, "costs": ["sub", "main"], "intended_destination": [7, 14], "stopped": "", "intended_path": [[7, 11], [6, 12], [6, 13], [7, 13], [7, 14]], "expected_cost": 4}]

## npc-1b1c0784405c443d9b2ea272c607fb15 · 2026-11-08T01:44:52+08:00 · end_turn
感染者02 结束回合

DM理由：已声明 NPC 行为规则自动执行一个动作
[]

## npc-9f8259ee730242eaa1696f24c44881d1 · 2026-11-08T01:44:53+08:00 · move
感染者03 · 尝试移动，实际前进 6 格

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"actor": "感染者03", "path": [[5, 12], [6, 12], [6, 13], [7, 13], [8, 13], [8, 14], [7, 15]], "cost": 6, "costs": ["sub", "main"], "intended_destination": [7, 15], "stopped": "", "intended_path": [[5, 12], [6, 12], [6, 13], [7, 13], [8, 13], [8, 14], [7, 15]], "expected_cost": 6}]

## npc-e62f5ff629fa405f9299fa02ecd10da3 · 2026-11-08T01:44:54+08:00 · end_turn
感染者03 结束回合

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"note": "下一单位失去行动能力；等待DM advance确认，不会自动跳过"}]

## npc-b76c1034cbba4db3875e6f5b6aa567ac · 2026-11-08T01:44:56+08:00 · advance
感染者04 行动

DM理由：已声明 NPC 行为规则自动执行一个动作
[]

## npc-8ac30be8d18246f3a2ba742eeb8d2833 · 2026-11-08T01:44:57+08:00 · move
感染者05 · 尝试移动，实际前进 1 格

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"actor": "感染者05", "path": [[7, 12], [6, 13]], "cost": 1, "costs": ["sub"], "intended_destination": [6, 13], "stopped": "", "intended_path": [[7, 12], [6, 13]], "expected_cost": 1}]

## npc-a4bc8c92ddf64664a2c11ca63c81ce34 · 2026-11-08T01:44:58+08:00 · end_turn
感染者05 结束回合

DM理由：已声明 NPC 行为规则自动执行一个动作
[]

## npc-8b0c9c9196ec472cbcee9f3f8cc05e22 · 2026-11-08T01:45:00+08:00 · move
感染者06 · 尝试移动，实际前进 4 格

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"actor": "感染者06", "path": [[6, 10], [6, 11], [6, 12], [7, 12], [7, 13]], "cost": 4, "costs": ["sub", "main"], "intended_destination": [7, 13], "stopped": "", "intended_path": [[6, 10], [6, 11], [6, 12], [7, 12], [7, 13]], "expected_cost": 4}]

## npc-e034d2fd77ca4300ac76af2098cd04ac · 2026-11-08T01:45:01+08:00 · end_turn
感染者06 结束回合

DM理由：已声明 NPC 行为规则自动执行一个动作
[]

## npc-5ccf411474a244c2b3a2bcf471e6c615 · 2026-11-08T01:45:03+08:00 · move
感染者07 · 尝试移动，实际前进 4 格

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"actor": "感染者07", "path": [[5, 11], [4, 12], [4, 13], [4, 14], [5, 14]], "cost": 4, "costs": ["sub", "main"], "intended_destination": [5, 14], "stopped": "", "intended_path": [[5, 11], [4, 12], [4, 13], [4, 14], [5, 14]], "expected_cost": 4}]

## npc-f29c4ef8e0584b7795a1d923a9106331 · 2026-11-08T01:45:04+08:00 · end_turn
感染者07 结束回合

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"note": "下一单位失去行动能力；等待DM advance确认，不会自动跳过"}]

## npc-76552096a97a4450af4caad0cb3a3bdc · 2026-11-08T01:45:05+08:00 · advance
感染者08 行动

DM理由：已声明 NPC 行为规则自动执行一个动作
[]

## npc-d1bee20433b148b4a7d1e7a985ba6ec9 · 2026-11-08T01:45:07+08:00 · move
感染者09 · 尝试移动，实际前进 6 格

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"actor": "感染者09", "path": [[6, 9], [6, 10], [6, 11], [6, 12], [7, 12], [8, 12], [8, 13]], "cost": 6, "costs": ["sub", "main"], "intended_destination": [8, 13], "stopped": "", "intended_path": [[6, 9], [6, 10], [6, 11], [6, 12], [7, 12], [8, 12], [8, 13]], "expected_cost": 6}]

## npc-919731cca0de48cc84ae3f60112fcfd3 · 2026-11-08T01:45:08+08:00 · end_turn
感染者09 结束回合

DM理由：已声明 NPC 行为规则自动执行一个动作
[]

## npc-b55f27f57d0e4009a2a157f8520ce72e · 2026-11-08T01:45:09+08:00 · move
感染者10 · 尝试移动，实际前进 2 格

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"actor": "感染者10", "path": [[8, 10], [7, 11], [6, 12]], "cost": 2, "costs": ["sub"], "intended_destination": [6, 12], "stopped": "", "intended_path": [[8, 10], [7, 11], [6, 12]], "expected_cost": 2}]

## npc-4a040fa088c24803aa400613fc0d4275 · 2026-11-08T01:45:11+08:00 · end_turn
感染者10 结束回合

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"note": "下一单位失去行动能力；等待DM advance确认，不会自动跳过"}]

## npc-0f0203ac46034bb9aef8ca8c96ca6278 · 2026-11-08T01:45:12+08:00 · advance
感染者11 行动

- 感染者11 濒死: (4)d8 = 4d8；8+6+6+4+1(追骰)=25

DM理由：已声明 NPC 行为规则自动执行一个动作
[]

## npc-4fc4773756764cb48b714714193eb1f8 · 2026-11-08T01:45:13+08:00 · move
感染者12 · 尝试移动，实际前进 3 格

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"actor": "感染者12", "path": [[6, 8], [6, 9], [6, 10], [6, 11]], "cost": 3, "costs": ["sub", "main"], "intended_destination": [6, 11], "stopped": "", "intended_path": [[6, 8], [6, 9], [6, 10], [6, 11]], "expected_cost": 3}]

## npc-3115d6b5a34d40c49cffca510b722cf1 · 2026-11-08T01:45:15+08:00 · end_turn
感染者12 结束回合

DM理由：已声明 NPC 行为规则自动执行一个动作
[]

## npc-63dabdd60c2c43219e64e022c99596b2 · 2026-11-08T01:45:16+08:00 · move
感染者13 · 尝试移动，实际前进 4 格

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"actor": "感染者13", "path": [[7, 8], [7, 9], [7, 10], [7, 11], [7, 12]], "cost": 4, "costs": ["sub", "main"], "intended_destination": [7, 12], "stopped": "", "intended_path": [[7, 8], [7, 9], [7, 10], [7, 11], [7, 12]], "expected_cost": 4}]

## npc-c9dbbbe31a9b4150a2a08cd1f9477c74 · 2026-11-08T01:45:17+08:00 · end_turn
感染者13 结束回合

DM理由：已声明 NPC 行为规则自动执行一个动作
[]

## npc-d0eb2bd7956a408ebaa1b4bd7cc1dabf · 2026-11-08T01:45:19+08:00 · move
感染者14 · 尝试移动，实际前进 5 格

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"actor": "感染者14", "path": [[6, 7], [6, 8], [6, 9], [5, 10], [5, 11], [5, 12]], "cost": 5, "costs": ["sub", "main"], "intended_destination": [5, 12], "stopped": "", "intended_path": [[6, 7], [6, 8], [6, 9], [5, 10], [5, 11], [5, 12]], "expected_cost": 5}]

## npc-9f16f70ee3a44cc5bdc79e8297bbc9a4 · 2026-11-08T01:45:20+08:00 · end_turn
感染者14 结束回合

DM理由：已声明 NPC 行为规则自动执行一个动作
[]

## npc-c74aea34c3cc4ee2824d021ef6efad92 · 2026-11-08T01:45:21+08:00 · move
感染者15 · 尝试移动，实际前进 6 格

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"actor": "感染者15", "path": [[7, 7], [7, 8], [7, 9], [7, 10], [7, 11], [8, 11], [8, 12]], "cost": 6, "costs": ["sub", "main"], "intended_destination": [8, 12], "stopped": "", "intended_path": [[7, 7], [7, 8], [7, 9], [7, 10], [7, 11], [8, 11], [8, 12]], "expected_cost": 6}]

## npc-f28c3773fcac49eebfe25cadb07e11d7 · 2026-11-08T01:45:23+08:00 · end_turn
感染者15 结束回合

DM理由：已声明 NPC 行为规则自动执行一个动作
[]

## npc-76b7302e97984fffab81693826431149 · 2026-11-08T01:45:24+08:00 · move
感染者16 · 尝试移动，实际前进 5 格

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"actor": "感染者16", "path": [[5, 8], [6, 8], [6, 9], [6, 10], [7, 10], [7, 11]], "cost": 5, "costs": ["sub", "main"], "intended_destination": [7, 11], "stopped": "", "intended_path": [[5, 8], [6, 8], [6, 9], [6, 10], [7, 10], [7, 11]], "expected_cost": 5}]

## npc-67cc8f77fdce4bddb2c037e4648639aa · 2026-11-08T01:45:25+08:00 · end_turn
感染者16 结束回合

DM理由：已声明 NPC 行为规则自动执行一个动作
[]

## npc-bc7a44aa36c3406c83416dffff80c1ff · 2026-11-08T01:45:27+08:00 · move
感染者17 · 尝试移动，实际前进 4 格

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"actor": "感染者17", "path": [[6, 6], [6, 7], [6, 8], [6, 9], [6, 10]], "cost": 4, "costs": ["sub", "main"], "intended_destination": [6, 10], "stopped": "", "intended_path": [[6, 6], [6, 7], [6, 8], [6, 9], [6, 10]], "expected_cost": 4}]

## npc-6bee70dffde147bba7a1290ab208da67 · 2026-11-08T01:45:28+08:00 · end_turn
感染者17 结束回合

DM理由：已声明 NPC 行为规则自动执行一个动作
[]

## npc-5980af928fb54a1d9bde9bbbcb782693 · 2026-11-08T01:45:30+08:00 · move
感染者18 · 尝试移动，实际前进 6 格

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"actor": "感染者18", "path": [[7, 6], [7, 7], [7, 8], [7, 9], [7, 10], [8, 10], [8, 11]], "cost": 6, "costs": ["sub", "main"], "intended_destination": [8, 11], "stopped": "", "intended_path": [[7, 6], [7, 7], [7, 8], [7, 9], [7, 10], [8, 10], [8, 11]], "expected_cost": 6}]

## npc-9d101984d6044d16b780abfe96221f77 · 2026-11-08T01:45:31+08:00 · end_turn
感染者18 结束回合

DM理由：已声明 NPC 行为规则自动执行一个动作
[]

## npc-317d6aabca544514b8c520418fac0b12 · 2026-11-08T01:45:32+08:00 · move
感染者19 · 尝试移动，实际前进 6 格

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"actor": "感染者19", "path": [[6, 5], [6, 6], [6, 7], [6, 8], [6, 9], [5, 10], [5, 11]], "cost": 6, "costs": ["sub", "main"], "intended_destination": [5, 11], "stopped": "", "intended_path": [[6, 5], [6, 6], [6, 7], [6, 8], [6, 9], [5, 10], [5, 11]], "expected_cost": 6}]

## npc-c6328eee2b824a238428e429d209068f · 2026-11-08T01:45:34+08:00 · end_turn
感染者19 结束回合

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"note": "下一单位失去行动能力；等待DM advance确认，不会自动跳过"}]

## npc-6fcfcb7b8542412b9972804afb5ffa48 · 2026-11-08T01:45:35+08:00 · advance
感染者20 行动

- 感染者20 濒死: (4)d8 = 4d8；1+3+7+5=16

DM理由：已声明 NPC 行为规则自动执行一个动作
[{"zone_expired": "fire:cbe799b7-3cfd-488d-8216-e869d1042dbf", "effect": "fire"}]

## phase-sight-grant-20261108 · 2026-11-08T21:11:42+08:00 · patch
穿墙感知已加入构式，可在当前回合自由施放。

DM理由：用户授权在隔离副本试用；只授予能力，保留回合与资源
[]

## 20d05ca8-85ba-4bbf-8fdb-1e1cf92f4633 · 2026-11-09T01:57:19+08:00 · game_ability
三军 · 穿墙感知；持续三个自身回合

DM理由：网页玩家操作；按已实现规则执行
[{"ability": "phase_sight", "cost": "free", "sp": 0}, {"ability": "phase_sight", "ability_label": "穿墙感知"}]

## e6b9ff39-3883-47e6-a8a2-47874e5548dc · 2026-11-09T01:57:22+08:00 · game_guard
三军 · 防御姿态；到下回合开始前闪避 +2d8

DM理由：网页玩家操作；按已实现规则执行
[]
