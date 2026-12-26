"""Deterministic hex geometry. Semantic exceptions remain explicit DM rulings."""
from __future__ import annotations
import heapq
import math
import active_effects

DIRECTIONS = ((1, 0), (1, -1), (0, -1), (-1, 0), (-1, 1), (0, 1))
TERRAINS = {'normal', 'difficult', 'high', 'water', 'danger', 'fire', 'wall',
            'cover', 'rubble', 'fence', 'collapse', 'special', 'darkness'}


def pos(value):
    if isinstance(value, dict):
        q, r = value['q'], value['r']
        if value.get('s', -q-r) != -q-r:
            raise ValueError('Cube坐标必须满足 q+r+s=0')
    else:
        q, r = value
    if type(q) is not int or type(r) is not int:
        raise ValueError('格坐标必须为整数')
    return q, r


def distance(a, b):
    aq, ar = pos(a)
    bq, br = pos(b)
    return max(abs(aq-bq), abs(ar-br), abs(aq+ar-bq-br))


def key(p):
    return ','.join(map(str, pos(p)))


def cells(board):
    return {(q, row - q//2) for q in range(board['cols']) for row in range(board['rows'])}


def validate_board(board):
    if not (1 <= board['cols'] <= 25 and 1 <= board['rows'] <= 19):
        raise ValueError('地图最大25×19格')
    valid = cells(board)
    for k, value in board.get('terrain', {}).items():
        p = tuple(map(int, k.split(',')))
        if p not in valid or value['type'] not in TERRAINS:
            raise ValueError('地图地形或坐标无效')


def terrain(board, p):
    return board.get('terrain', {}).get(key(p), {'type': 'normal'})


def status_names(unit):
    return {s if isinstance(s, str) else s.get('name', '') for s in unit.get('status', [])}


def speed(unit):
    names = status_names(unit)
    hp, maximum = unit['stats'].get('hp', 0), unit['stats'].get('hp_max', 1)
    base = unit.get('speed', 3)
    if maximum and hp / maximum < .25:
        base = min(base, 2)
    if '减速' in names:
        base //= 2
    return 0 if names & {'锁定', '无法移动', '定身'} else base


def move_budget(unit):
    """Remaining purchased movement, plus an optional main-action conversion."""
    a = unit['actions']
    base = a['movement'] if a.get('move_started') or a.get('sub', 0) else 0
    if speed(unit) == 0:
        return 0, 0
    return max(0, base), speed(unit) if a.get('main', 0) else 0


def movement(board, units, actor, destination=None):
    unit = units[actor]
    start = pos(unit['position'])
    occupied = {pos(u['position']) for ident, u in units.items()
                if ident != actor and not u.get('removed')}
    valid = cells(board)
    base, extra = move_budget(unit)
    available = base + extra
    costs, paths, warnings = {start: 0}, {start: [start]}, {start: []}
    queue = [(0, start)]
    while queue:
        cost, p = heapq.heappop(queue)
        if cost != costs[p]:
            continue
        for dq, dr in DIRECTIONS:
            nxt = p[0]+dq, p[1]+dr
            if nxt not in valid or nxt in occupied:
                continue
            t = terrain(board, nxt)
            kind = t['type']
            if kind == 'wall':
                continue
            step = 2 if kind in ('difficult', 'high', 'water', 'cover', 'rubble', 'collapse') else t.get('cost', 1)
            if step < 1:
                raise ValueError('移动消耗必须为正数')
            if '跌倒' in status_names(unit):
                step *= 2
            total = cost + step
            if total > available or total >= costs.get(nxt, math.inf):
                continue
            warn = list(warnings[p])
            if kind in ('water', 'rubble', 'collapse', 'fire', 'special'):
                warn.append(f'{key(nxt)}:{kind} ' + ('效果尚未定义' if kind == 'special' else '进入时检定或受伤，无法撤回'))
            costs[nxt], paths[nxt], warnings[nxt] = total, paths[p]+[nxt], list(dict.fromkeys(warn))
            heapq.heappush(queue, (total, nxt))
    def plan(p):
        costs_used = []
        if costs[p] and not unit['actions'].get('move_started') and unit['actions'].get('sub', 0):
            costs_used.append('sub')
        if costs[p] > base:
            costs_used.append('main')
        blocked = any('special' in w for w in warnings[p])
        return dict(cost=costs[p], path=paths[p], warnings=warnings[p], costs=costs_used,
                    use_main='main' in costs_used, available=not blocked)
    if destination is not None:
        dest = pos(destination)
        if dest not in costs or dest == start:
            raise ValueError('目的地不可达或移动力不足')
        return plan(dest)
    return {key(p): plan(p) for p in costs}


def cube_round(q, r):
    s = -q-r
    rq, rr, rs = round(q), round(r), round(s)
    errors = abs(rq-q), abs(rr-r), abs(rs-s)
    if errors[0] > errors[1] and errors[0] > errors[2]:
        rq = -rr-rs
    elif errors[1] > errors[2]:
        rr = -rq-rs
    return rq, rr


def sight_line(a, b):
    a, b = pos(a), pos(b)
    count = distance(a, b)
    result = set()
    # Both sides of an exact hex edge count; prevents firing through wall cracks.
    for eps in (-1e-6, 1e-6):
        for i in range(1, count):
            t = i / count
            result.add(cube_round(a[0]*(1-t)+b[0]*t+eps, a[1]*(1-t)+b[1]*t+eps))
    return result


def straight_hex_line(a, b):
    """Return an inclusive line only when both hexes share one axial direction."""
    a, b = pos(a), pos(b)
    dq, dr = b[0]-a[0], b[1]-a[1]
    distance_ = distance(a, b)
    if not distance_:
        raise ValueError('直线目标必须离开自身所在格')
    direction = next((d for d in DIRECTIONS if (d[0]*distance_, d[1]*distance_) == (dq, dr)), None)
    if direction is None:
        raise ValueError('穿刺方向必须沿六边形的六条直线')
    return [(a[0]+direction[0]*step, a[1]+direction[1]*step)
            for step in range(distance_+1)]


def attack_range(board, unit, kind):
    if kind not in ('melee', 'pistol', 'rifle', 'throw', 'construct'):
        raise ValueError('未知攻击类型')
    ranges = {'melee': (1, 1), 'pistol': (8, 15), 'rifle': (15, 25), 'throw': (3, 5),
              'construct': (4, 4) if unit.get('tier', 0) <= 1 else (7, 7) if unit['tier'] == 2 else (999, 999)}
    effective, maximum = ranges[kind]
    high = terrain(board, unit['position'])['type'] == 'high'
    if high and kind in ('pistol', 'rifle', 'construct'):
        effective += 1
    return min(effective, maximum), maximum, high


def attack_blocked(board, unit, destination, kind):
    """One ballistic wall policy for target previews and actual attacks."""
    if terrain(board, destination)['type'] == 'wall':
        return True
    if kind == 'melee' or (kind in ('pistol', 'rifle') and
                           active_effects.flag(unit, 'firearm_through_walls')):
        return False
    return any(terrain(board, p)['type'] == 'wall'
               for p in sight_line(unit['position'], destination))


def attack_area(board, unit, kind):
    """Public footprint uses exactly the same range/LOS policy as attacks."""
    effective, maximum, _ = attack_range(board, unit, kind)
    tiles = {}
    for point in cells(board):
        d = distance(unit['position'], point)
        if not 1 <= d <= maximum:
            continue
        blocked = attack_blocked(board, unit, point, kind)
        tiles[key(point)] = dict(distance=d, blocked=blocked, range_penalty=2 if d > effective else 0)
    return dict(kind=kind, effective=effective, maximum=maximum, tiles=tiles)


def attack_geometry(board, units, actor, target, kind):
    a, b = units[actor], units[target]
    if actor == target or b.get('removed') or b['stats'].get('hp', 0) <= 0:
        raise ValueError('目标已失去行动能力或无效')
    d = distance(a['position'], b['position'])
    effective, maximum, high = attack_range(board, a, kind)
    if not 1 <= d <= maximum:
        raise ValueError('目标超出射程')
    if attack_blocked(board, a, b['position'], kind):
        raise ValueError('完整遮蔽阻断弹道')
    cover, rubble = 0, 0
    for p in sight_line(a['position'], b['position']):
        t = terrain(board, p)['type']
        if t in ('cover', 'rubble', 'collapse') and distance(p, b['position']) == 1:
            cover = max(cover, 1)
        if t == 'rubble':
            rubble = 1
    adjacent = {pos(u['position']) for u in units.values() if u['side'] == a['side']
                and not u.get('removed') and u['stats'].get('hp', 0) > 0 and distance(u['position'], b['position']) == 1}
    return dict(distance=d, cover=cover, range_penalty=2 if d > effective else 0,
                high=high, rubble_dn=rubble, surround_positions=len(adjacent))
