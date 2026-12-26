"""Create a disposable narrow-passage horde battle without touching campaign cards."""
import argparse
from pathlib import Path
import shutil
import sys

import yaml

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
import web_bridge as bridge
import web_rules as rules


PLAYER = '三军'
ENEMY_COUNT = 20


def card_text(data, title, body):
    return '---\n' + yaml.safe_dump(data, allow_unicode=True, sort_keys=False) + '---\n\n' + title + '\n\n' + body.rstrip() + '\n'


def write_card(root, relative, data, title, body):
    path = root / relative
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(card_text(data, title, body), encoding='utf-8')


def make_player(root):
    data = dict(
        id=PLAYER,
        stats=dict(str=3, agi=3, con=3, per=3, int=3, wil=3,
                   hp=23, hp_max=23, sp=0, sp_max=0, ep=15, ep_max=15, pp=0),
        skills=dict(melee=0, shoot=3, evade=1, block=0, first_aid=0, search=0,
                    stealth=0, survive=1, lockpick=0, mechanic=0, electronic=0,
                    medicine=0, knowledge=0, persuade=0, intimidate=0,
                    insight=0, construct=0),
        equipment=dict(
            weapon='AR-15', kind='rifle', base_dmg=4, armor=0,
            firearm=dict(action='semi', needs_cycle=False, jammed=False),
            ammo=dict(current_mag=60, mag_capacity=60, magazines=[60, 60], spare_mags=2),
            sidearm=dict(weapon='9mm手枪', kind='pistol', base_dmg=3, armor=0,
                         firearm=dict(action='semi', needs_cycle=False, jammed=False),
                         ammo=dict(current_mag=15, mag_capacity=15, magazines=[], spare_mags=0))),
        tier=0, xp=0, web_status=[], web_visual=dict(model='kun'))
    body = '''## 基本信息

| 项目 | 内容 |
|---|---|
| 姓名 | 三军 |
| 控制者 | 三军 |

## 物品栏

| 物品 | 数量 | 重量 | 备注 |
|---|---:|---|---|
| 手雷 | 1 | — | 破片手雷 |
| 燃烧瓶 | 1 | — | 自制燃烧瓶 |'''
    write_card(root, 'characters/active/三军.md', data, '# 三军', body)


def make_infected(root, index, position):
    name = f'感染者{index:02d}'
    data = dict(
        id=name,
        stats=dict(str=3, agi=3, con=4, per=2, int=0, wil=0,
                   hp=17, hp_max=17, sp=0, sp_max=0, ep=0, ep_max=0, pp=0),
        skills=dict(melee=1, evade=1, block=0),
        equipment=dict(weapon='爪击', kind='melee', base_dmg=1, armor=1),
        tier=2, xp=0, ai_behavior='aggressive_nearest', web_status=[],
        web_combat=dict(melee_damage_dice=2, fumble_status='跌倒'),
        web_visual=dict(model='complete-infected'))
    appearance = '前倾的灰白躯干和隆起肩背，双手探出；指节泛着硬亮的灰色，黑液浸在领口。'
    write_card(root, f'assets/active_enemies/{name}.md', data, f'# {name}',
               '## 可见外貌\n\n' + appearance)
    return dict(path=f'assets/active_enemies/{name}.md', type='enemy', side='enemy',
                position=list(position), group='infected-horde', known_info=appearance)


def build_board():
    board = dict(cols=20, rows=19, terrain={})
    valid = rules.cells(board)
    open_cells = {(q, r) for q in (6, 7) for r in range(-3, 16)}
    open_cells |= {(q, r) for q in range(5, 9) for r in range(7, 10)}
    # A deeper rear court and a loading bay give room to retreat and reposition;
    # the infected still approach through the original two-hex throat.
    open_cells |= {(q, r) for q in range(4, 13) for r in range(10, 15)}
    open_cells |= {(q, r) for q in range(8, 17) for r in range(5, 11)}
    open_cells &= valid
    board['terrain'] = {rules.key(p): {'type': 'wall'} for p in sorted(valid - open_cells)}
    for p in ((5, 9), (8, 8), (11, 10), (14, 6), (15, 8), (5, 13)):
        if p in open_cells:
            board['terrain'][rules.key(p)] = {'type': 'cover'}
    rules.validate_board(board)
    return board


def create(destination):
    root = Path(destination).resolve()
    if root.exists():
        raise ValueError('目标已存在；请使用新目录，不能覆盖试玩记录')
    make_player(root)
    units = [dict(path='characters/active/三军.md', type='player', side='party', position=[6, 9])]
    index = 1
    for r in range(6, -4, -1):
        for q in (6, 7):
            units.append(make_infected(root, index, (q, r)))
            index += 1
    bridge.apply_event(root, dict(
        id='sanjun-narrow-scene-20261107', expected_revision=0, action='scene',
        reason='隔离实战：单人枪械与投掷物对抗二十只感染者，不写入战役',
        narration='墙缝把窄道挤成两格。前方灰白的身影肩挨着肩，指节刮过墙面。',
        scene='窄道 · 二十个影子', viewer=PLAYER,
        rules={'untrained': 'lowest', 'firearms': 'firearms-v1', 'remove_incapacitated_enemies': True},
        board=build_board(), units=units))
    (root / 'tools').mkdir(parents=True, exist_ok=True)
    shutil.copy2(ROOT / 'tools/game_extensions.py', root / 'tools/game_extensions.py')
    bridge.apply_event(root, dict(
        id='sanjun-narrow-start-20261107', expected_revision=1, action='start',
        reason='测试要求三军先手并从首回合直接操作；敌方行动保持暂停',
        narration='三军先动。窄道里的东西还在往前挤。',
        initiative_context={PLAYER: 100}))
    return root


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('destination')
    args = parser.parse_args()
    print(create(args.destination))
