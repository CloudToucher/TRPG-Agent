"""Create a disposable three-way Boss arena: your squad, a hostile mercenary squad and a
neutral Boss that attacks everyone. Nothing here touches campaign cards.

    python -B -X utf8 tools/create_boss_arena_playtest.py saves/playtests/boss-arena-01
    python -B -X utf8 tools/web_bridge.py --root saves/playtests/boss-arena-01 serve --port 0

All numbers below are playtest values (arena-demo-v1 / boss-demo-v1); they are not
granted to formal characters.
"""
import argparse
from pathlib import Path
import shutil
import sys

import yaml

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
import web_bridge as bridge
import web_rules as rules


PLAYER = '凛'


def card_text(data, title, body):
    return '---\n' + yaml.safe_dump(data, allow_unicode=True, sort_keys=False) + '---\n\n' + title + '\n\n' + body.rstrip() + '\n'


def write_card(root, relative, data, title, body):
    path = root / relative
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(card_text(data, title, body), encoding='utf-8')


def off(q, row):
    """Offset (column, row) → axial (q, r) used by the board."""
    return (q, row - q // 2)


def firearm(weapon, kind, base, action, cap, mags, sidearm=None):
    eq = dict(weapon=weapon, kind=kind, base_dmg=base, armor=0,
              firearm=dict(action=action, needs_cycle=False, jammed=False),
              ammo=dict(current_mag=cap, mag_capacity=cap, magazines=list(mags), spare_mags=len(mags)))
    if sidearm:
        eq['sidearm'] = sidearm
    return eq


def basic_table(name, controller):
    return f'''## 基本信息

| 项目 | 内容 |
|---|---|
| 姓名 | {name} |
| 控制者 | {controller} |
'''


# ----------------------------------------------------------------- party ---
def make_player(root):
    data = dict(
        id=PLAYER,
        stats=dict(str=3, agi=4, con=3, per=4, int=4, wil=5,
                   hp=26, hp_max=26, sp=34, sp_max=34, ep=20, ep_max=20, pp=0),
        skills=dict(melee=1, shoot=3, evade=2, block=0, first_aid=1, search=1, stealth=1,
                    survive=1, mechanic=0, electronic=1, knowledge=2, persuade=1, intimidate=0,
                    insight=1, construct=3),
        equipment=dict(firearm('M4A1 卡宾枪', 'rifle', 4, 'auto', 30, [30, 30, 30]),
                       armor=1,
                       sidearm=dict(weapon='Glock 19', kind='pistol', base_dmg=3, armor=0,
                                    firearm=dict(action='semi', needs_cycle=False, jammed=False),
                                    ammo=dict(current_mag=15, mag_capacity=15, magazines=[15], spare_mags=1))),
        tier=3, xp=0, web_status=[],
        web_abilities=['thunder_chain', 'flame_lance', 'void_pull', 'blink_step', 'time_ripple', 'meteor_call'],
        web_items={'急救针': dict(actions={'注射': dict(cost='sub', consume=1, numbers=dict(hp=6), remove_status=[])}),
                   '源能安瓿': dict(actions={'吸收': dict(cost='free', consume=1, numbers=dict(sp=8))})},
        web_visual=dict(model='rin'))
    body = basic_table('凛', '玩家') + '''
## 物品栏

| 物品 | 数量 | 重量 | 备注 |
|---|---:|---|---|
| 手雷 | 2 | 0.4kg | 破片手雷 |
| 燃烧瓶 | 1 | 0.8kg | 自制燃烧瓶 |
| 急救针 | 2 | 0.1kg | 战地止痛兴奋剂 |
| 源能安瓿 | 2 | 0.1kg | 回复源能 |
'''
    write_card(root, 'characters/active/凛.md', data, '# 凛', body)
    return dict(path='characters/active/凛.md', type='player', side='party', position=list(off(2, 7)))


def make_ally(root, ident, name, stats, skills, equipment, abilities, pattern, model, speed, position, appearance):
    data = dict(id=ident, stats=stats, skills=skills, equipment=equipment, tier=3, xp=0,
                ai_behavior='skill_pattern', web_status=[], web_abilities=abilities,
                web_combat=dict(pattern=pattern), web_visual=dict(model=model))
    body = basic_table(name, '友军 NPC') + f'\n## 可见外貌\n\n{appearance}\n'
    write_card(root, f'characters/active/{ident}.md', data, f'# {name}', body)
    return dict(path=f'characters/active/{ident}.md', type='npc', side='party', position=list(position),
                speed=speed, disclose=['hp'], known_info=appearance)


def make_party(root):
    units = [make_player(root)]
    units.append(make_ally(root, '铁岸', '铁岸',
        stats=dict(str=5, agi=2, con=5, per=2, int=2, wil=3, hp=34, hp_max=34, sp=16, sp_max=16, ep=10, ep_max=10, pp=0),
        skills=dict(melee=3, evade=1, block=2, construct=1),
        equipment=dict(weapon='破城重锤', kind='melee', base_dmg=3, armor=2, shield='塔盾'),
        abilities=['aegis_shield', 'blade_storm', 'frost_nova'],
        pattern=['aegis_shield', 'blade_storm', 'frost_nova'], model='bulwark', speed=3,
        position=off(3, 6), appearance='肩背厚重、整块塔盾压在身前的壮汉，步伐沉稳。'))
    units.append(make_ally(root, '薇尔', '薇尔',
        stats=dict(str=2, agi=3, con=3, per=4, int=4, wil=4, hp=22, hp_max=22, sp=24, sp_max=24, ep=14, ep_max=14, pp=0),
        skills=dict(shoot=2, evade=2, first_aid=3, construct=2),
        equipment=firearm('MP5 冲锋枪', 'pistol', 3, 'auto', 30, [30, 30]),
        abilities=['heal_rain', 'aegis_shield'],
        pattern=['heal_rain', 'aegis_shield'], model='healer', speed=3,
        position=off(2, 9), appearance='披着长斗篷的纤细身影，腰间挂着药囊，手里是一把短冲锋枪。'))
    return units


# ------------------------------------------------------------- mercenaries ---
def make_enemy(root, ident, name, stats, skills, equipment, model, position, appearance, *,
               behavior='aggressive_nearest', abilities=(), pattern=(), rank='', combat=None, side='enemy', removed=False):
    data = dict(id=ident, stats=stats, skills=skills, equipment=equipment, tier=3, xp=0,
                ai_behavior=behavior, web_status=[], web_visual=dict(model=model))
    if abilities:
        data['web_abilities'] = list(abilities)
    web_combat = dict(combat or {})
    if pattern:
        web_combat['pattern'] = list(pattern)
    if web_combat:
        data['web_combat'] = web_combat
    if rank:
        data['monster_rank'] = rank
    body = f'## 可见外貌\n\n{appearance}\n'
    write_card(root, f'assets/active_enemies/{ident}.md', data, f'# {name}', body)
    return dict(path=f'assets/active_enemies/{ident}.md', type='enemy', side=side, position=list(position),
                disclose=['hp'], known_info=appearance, removed=removed)


def make_mercenaries(root):
    return [
        make_enemy(root, '黑棘·克罗', '黑棘·克罗',
            stats=dict(str=5, agi=4, con=4, per=3, int=2, wil=3, hp=32, hp_max=32, sp=18, sp_max=18, ep=10, ep_max=10, pp=0),
            skills=dict(melee=3, evade=2, construct=1),
            equipment=dict(weapon='双手重剑', kind='melee', base_dmg=3, armor=2),
            model='mercenary', position=off(19, 7), behavior='boss_pattern',
            abilities=['blade_storm', 'time_ripple'], pattern=['time_ripple', 'blade_storm'], rank='elite',
            appearance='黑棘佣兵队长。黑色护甲上钉着倒刺，重剑横在肩上。'),
        make_enemy(root, '黑棘·术士', '黑棘·术士',
            stats=dict(str=2, agi=3, con=3, per=4, int=5, wil=5, hp=22, hp_max=22, sp=30, sp_max=30, ep=10, ep_max=10, pp=0),
            skills=dict(evade=2, construct=3),
            equipment=dict(weapon='符文短杖', kind='melee', base_dmg=1, armor=0),
            model='warlock', position=off(20, 5), behavior='boss_pattern',
            abilities=['meteor_call', 'flame_lance', 'void_pull'], pattern=['flame_lance', 'void_pull', 'meteor_call'],
            appearance='兜帽下只看得到下颌，长袍袖口缠着发亮的符线。'),
        make_enemy(root, '黑棘·狙手', '黑棘·狙手',
            stats=dict(str=3, agi=4, con=3, per=5, int=3, wil=3, hp=20, hp_max=20, sp=0, sp_max=0, ep=10, ep_max=10, pp=0),
            skills=dict(shoot=3, evade=2),
            equipment=firearm('M24 狙击步枪', 'rifle', 5, 'bolt', 5, [5, 5, 5]),
            model='sniper', position=off(20, 10),
            combat=dict(fire_mode='aim'),
            appearance='趴伏姿态的瘦长身影，步枪比人还长，枪口挂着消音器。'),
        make_enemy(root, '黑棘·医官', '黑棘·医官',
            stats=dict(str=2, agi=3, con=3, per=4, int=4, wil=4, hp=20, hp_max=20, sp=22, sp_max=22, ep=10, ep_max=10, pp=0),
            skills=dict(shoot=2, evade=2, first_aid=3, construct=2),
            equipment=firearm('USP 手枪', 'pistol', 3, 'semi', 12, [12, 12]),
            model='healer', position=off(19, 9), behavior='boss_pattern',
            abilities=['heal_rain', 'aegis_shield'], pattern=['heal_rain', 'aegis_shield'],
            appearance='背着红十字药箱的佣兵，手枪压得很低。'),
    ]


# ------------------------------------------------------------------- boss ---
def make_boss(root):
    spawns = []
    for i, p in enumerate(((10, 6), (11, 10)), start=1):
        spawns.append(make_enemy(root, f'裂隙爪牙{i}', f'裂隙爪牙{i}',
            stats=dict(str=4, agi=3, con=3, per=2, int=0, wil=1, hp=16, hp_max=16, sp=0, sp_max=0, ep=0, ep_max=0, pp=0),
            skills=dict(melee=2, evade=1),
            equipment=dict(weapon='爪击', kind='melee', base_dmg=2, armor=1),
            model='rift-spawn', position=off(*p), side='neutral', removed=True,
            combat=dict(melee_damage_dice=3),
            appearance='从裂隙里爬出的扭曲四足体，空心胸腔里亮着一点冷光。'))
    boss = make_enemy(root, '泯灭者', '泯灭者',
        stats=dict(str=7, agi=3, con=7, per=4, int=3, wil=6, hp=120, hp_max=120, sp=99, sp_max=99, ep=0, ep_max=0, pp=0),
        skills=dict(melee=3, evade=1, construct=3),
        equipment=dict(weapon='撕裂巨臂', kind='melee', base_dmg=4, armor=3),
        model='annihilator', position=off(10, 8), side='neutral', behavior='boss_pattern', rank='boss',
        abilities=['boss_quake', 'boss_breath', 'boss_roar', 'boss_drain', 'boss_phase', 'boss_summon'],
        pattern=['boss_breath', 'boss_quake', 'boss_summon', 'boss_drain', 'boss_roar', 'boss_phase'],
        combat=dict(spawns=['裂隙爪牙1', '裂隙爪牙2'], melee_damage_dice=5),
        appearance='高过两人的灰白巨躯，胸口裂开一道竖向深腔，三片骨板从背后张开；每一步都让地面开裂。')
    boss['speed'] = 2
    return [boss] + spawns


# ------------------------------------------------------------------ board ---
def build_board():
    board = dict(cols=22, rows=17, terrain={})
    valid = rules.cells(board)
    terrain = {}
    def put(q, row, kind):
        p = off(q, row)
        if p in valid:
            terrain[rules.key(p)] = {'type': kind}
    # Border: a broken wall with gaps so the arena reads as a ruined hall.
    for q in range(22):
        for row in (0, 16):
            if q % 5 != 2:
                put(q, row, 'wall')
    for row in range(17):
        if row % 4 != 1:
            put(21, row, 'wall')
    # Central raised dais where the Boss waits.
    for q, row in ((10, 7), (10, 9), (9, 8), (11, 8), (9, 7), (11, 7), (10, 8)):
        put(q, row, 'high')
    # Four pillars and cover stubs around the dais.
    for q, row in ((7, 5), (7, 11), (13, 5), (13, 11)):
        put(q, row, 'wall')
    for q, row in ((6, 8), (14, 8), (10, 4), (10, 12), (5, 5), (15, 11), (8, 3), (12, 13)):
        put(q, row, 'cover')
    # Rubble channel north, flooded floor south.
    for q, row in ((4, 3), (5, 3), (16, 3), (17, 3), (8, 14), (9, 14)):
        put(q, row, 'rubble')
    for q, row in ((3, 12), (4, 12), (3, 13), (4, 13), (17, 13), (18, 13)):
        put(q, row, 'water')
    # Dark alcoves the mercenaries can hide in.
    for q, row in ((18, 2), (19, 2), (18, 14), (19, 14)):
        put(q, row, 'darkness')
    board['terrain'] = terrain
    rules.validate_board(board)
    return board


def create(destination):
    root = Path(destination).resolve()
    if root.exists():
        raise ValueError('目标已存在；请使用新目录，不能覆盖试玩记录')
    units = make_party(root) + make_mercenaries(root) + make_boss(root)
    board = build_board()
    occupied = set()
    for u in units:
        if u.get('removed'):
            continue
        p = tuple(u['position'])
        if rules.terrain(board, p)['type'] == 'wall' or p in occupied:
            raise ValueError('单位初始位置与地形或其他单位冲突：' + u['path'])
        occupied.add(p)
    bridge.apply_event(root, dict(
        id='boss-arena-scene-20261109', expected_revision=0, action='scene',
        reason='隔离实战：三方混战 Boss 竞技场，不写入战役',
        narration='废弃大厅的穹顶漏下灰光。中央高台上，那东西缓缓转过身；东侧阴影里，黑棘佣兵已经举起了武器。',
        scene='湮灭大厅 · 三方混战', viewer=PLAYER,
        rules={'untrained': 'lowest', 'firearms': 'firearms-v1', 'remove_incapacitated_enemies': True,
               'factions': 'free_for_all', 'exits': [rules.key(off(0, 7)), rules.key(off(0, 9))]},
        board=board, units=units))
    (root / 'tools').mkdir(parents=True, exist_ok=True)
    shutil.copy2(ROOT / 'tools/game_extensions.py', root / 'tools/game_extensions.py')
    bridge.apply_event(root, dict(
        id='boss-arena-start-20261109', expected_revision=1, action='start',
        reason='试玩要求玩家先手；敌方与 Boss 开局保持暂停，点击继续后自动行动',
        narration='凛先动。高台上的巨躯发出低沉的共鸣。',
        initiative_context={PLAYER: 100}))
    return root


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('destination')
    args = parser.parse_args()
    print(create(args.destination))
