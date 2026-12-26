
## sanjun-narrow-scene-20261107 · 2026-11-07T23:32:18+08:00 · scene
墙缝把窄道挤成两格。前方灰白的身影肩挨着肩，指节刮过墙面。

DM理由：隔离实战：单人枪械与投掷物对抗二十只感染者，不写入战役
[]

## sanjun-narrow-start-20261107 · 2026-11-07T23:32:18+08:00 · start
三军先动。窄道里的东西还在往前挤。

- 三军 先攻: (103)d8 = 103d8；2+8+1+8+5+7+8+6+6+3+3+8+3+4+1+6+2+1+5+1+7+2+3+5+3+8+1+2+2+4+7+5+5+2+2+4+4+1+6+6+4+2+3+5+5+6+1+8+3+2+1+3+3+6+2+1+4+3+3+7+3+1+1+1+3+3+8+8+8+7+7+7+1+5+4+4+1+5+5+6+6+8+4+1+3+8+4+6+5+7+5+6+1+1+8+5+4+1+1+2+4+4+8+4(追骰)+1(追骰)+2(追骰)+3(追骰)+6(追骰)+2(追骰)+8(追骰)+2(追骰)+3(追骰)+8(追骰)+8(追骰)+1(追骰)+8(追骰)+6(追骰)+3(追骰)+6(追骰)+5(追骰)=505

- 感染者01 先攻: (3)d8 = 3d8；6+1+5=12

DM理由：测试要求三军先手并从首回合直接操作；敌方行动保持暂停
[]

## visual-fire-throw · 2026-11-07T23:33:15+08:00 · game_throw
三军 · 燃烧瓶碎裂，火焰铺开；6 个目标受初始灼伤

- 三军 投掷 燃烧瓶: (3)d8 = 3d8；4+4+4=12

- 三军 → 感染者01 爆炸伤害: (1)d8 = 1d8；4=4

- 三军 → 感染者02 爆炸伤害: (1)d8 = 1d8；4=4

- 三军 → 感染者03 爆炸伤害: (1)d8 = 1d8；4=4

- 三军 → 感染者04 爆炸伤害: (1)d8 = 1d8；4=4

- 三军 → 感染者05 爆炸伤害: (1)d8 = 1d8；4=4

- 三军 → 感染者06 爆炸伤害: (1)d8 = 1d8；4=4

DM理由：网页玩家操作；按已实现规则执行
[{"entity": "感染者01", "field": "hp", "old": 17, "new": 13, "max": 17}, {"entity": "感染者02", "field": "hp", "old": 17, "new": 13, "max": 17}, {"entity": "感染者03", "field": "hp", "old": 17, "new": 13, "max": 17}, {"entity": "感染者04", "field": "hp", "old": 17, "new": 13, "max": 17}, {"entity": "感染者05", "field": "hp", "old": 17, "new": 13, "max": 17}, {"entity": "感染者06", "field": "hp", "old": 17, "new": 13, "max": 17}, {"throwable": "燃烧瓶", "animation": "molotov-impact", "center": [6, 6], "cells": ["5,7", "5,8", "6,4", "6,5", "6,6", "6,7", "6,8", "7,4", "7,5", "7,6", "7,7", "8,5", "8,6"], "hits": [{"target": "感染者01", "target_name": "感染者01", "hit": true, "damage": 4, "damage_dice": 1}, {"target": "感染者02", "target_name": "感染者02", "hit": true, "damage": 4, "damage_dice": 1}, {"target": "感染者03", "target_name": "感染者03", "hit": true, "damage": 4, "damage_dice": 1}, {"target": "感染者04", "target_name": "感染者04", "hit": true, "damage": 4, "damage_dice": 1}, {"target": "感染者05", "target_name": "感染者05", "hit": true, "damage": 4, "damage_dice": 1}, {"target": "感染者06", "target_name": "感染者06", "hit": true, "damage": 4, "damage_dice": 1}], "distance": 3, "scatter": null, "duration_rounds": 3, "zone_id": "fire:visual-fire-throw"}]

## visual-fire-enter · 2026-11-07T23:34:43+08:00 · move
三军 · 尝试移动，实际前进 1 格

- 三军 进入火区灼伤: (2)d8 = 2d8；4+4=8

DM理由：网页玩家操作；按已实现规则执行
[{"entity": "三军", "field": "hp", "old": 23, "new": 15, "max": 23}, {"environment_hits": [{"target": "三军", "target_name": "三军", "damage": 8, "effect": "fire", "phase": "enter", "position": [6, 8]}]}, {"actor": "三军", "path": [[6, 9], [6, 8]], "cost": 1, "costs": ["main"], "intended_destination": [6, 8], "stopped": "", "intended_path": [[6, 9], [6, 8]], "expected_cost": 1}]

## 7c806962-52f7-480c-b407-3a9ecff53858 · 2026-11-07T23:34:50+08:00 · end_turn
队伍已失去行动能力。结果已保存，交回当前剧情。

- 三军 火区回合末灼伤: (1)d8 = 1d8；8+8(追骰)+2(追骰)=18

- 三军 濒死: (3)d8 = 3d8；5+7+1=13

DM理由：网页玩家操作；按已实现规则执行
[{"entity": "三军", "field": "hp", "old": 15, "new": -3, "max": 23}, {"environment_hits": [{"target": "三军", "target_name": "三军", "damage": 18, "effect": "fire", "phase": "end_turn", "position": [6, 8]}]}, {"outcome": "defeat"}]
