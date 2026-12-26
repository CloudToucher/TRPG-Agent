"""Shared ability geometry and perception. Preview and resolution share these functions.
Zones live in the battle transaction, never in a character's permanent card.
"""
import copy
import web_rules as rules
import active_effects


def zones(state):
    return (state.get('combat') or {}).get('zones', []) if state.get('mode') == 'combat' else []


def free_for_all(state):
    """scene.rules.factions == 'free_for_all': every side is hostile to every other side."""
    return (state.get('rules') or {}).get('factions') == 'free_for_all'


def hostile(state, a, b):
    """Single hostility rule for attacks, NPC targeting and ability footprints."""
    if a['id'] == b['id'] or a['side'] == b['side']:
        return False
    if free_for_all(state):
        return True
    return 'neutral' not in (a['side'], b['side'])


def armor_of(unit):
    """Card armor plus battle-local shielding; never written back to the card."""
    return unit['equipment'].get('armor', 0) + active_effects.bonus(unit, 'armor_bonus')


def evade_dice(unit):
    return unit['stats']['agi'] + max(0, unit['skills'].get('evade', 0) - 1) + active_effects.bonus(unit, 'evade_dice')


def status_with(unit, name, remaining=None):
    """Replace a same-named status instead of stacking it."""
    kept = [v for v in unit['status'] if (v if isinstance(v, str) else v.get('name')) != name]
    return kept + [name if remaining is None else dict(name=name, remaining=remaining)]


def free_cells(state, exclude=None):
    board = state['board']
    occupied = {rules.pos(u['position']) for uid, u in state['units'].items()
                if not u.get('removed') and uid != exclude}
    return {p for p in rules.cells(board) if rules.terrain(board, p)['type'] != 'wall' and p not in occupied}


def in_fire(state, point):
    """One burning surface, even where several fire sources overlap."""
    if rules.terrain(state['board'], point)['type'] == 'fire':
        return True
    turn = (state.get('combat') or {}).get('turn', 0)
    return any(z.get('kind') == 'fire' and turn < z.get('expires_turn', 10**12)
               and rules.key(point) in z.get('cells', []) for z in zones(state))


def fog_cells(state):
    return ({cell for zone in zones(state) if zone.get('kind') in ('mist_lock', 'darkness') for cell in zone['cells']}
            | {key for key, tile in state['board'].get('terrain', {}).items() if tile['type'] == 'darkness'})


def blinded(state, observer):
    return '致盲' in rules.status_names(observer) or rules.key(observer['position']) in fog_cells(state)


def can_see_position(state, observer, point):
    origin, point = rules.pos(observer['position']), rules.pos(point)
    if (not active_effects.flag(observer, 'sight_through_walls') and
            any(rules.terrain(state['board'], p)['type'] == 'wall' for p in rules.sight_line(origin, point))):
        return False
    sight = state.get('rules', {}).get('sight_radius')
    if sight is not None and rules.distance(origin, point) > sight:
        return False
    if rules.distance(origin, point) <= 1:
        return True
    fog = fog_cells(state)
    if blinded(state, observer) or rules.key(point) in fog:
        return False
    return not any(rules.key(p) in fog for p in rules.sight_line(origin, point))


def can_see(state, observer, target):
    return observer['id'] == target['id'] or can_see_position(state, observer, target['position'])


def visible_ids(state, observer):
    return {uid for uid, unit in state['units'].items() if can_see(state, observer, unit)}


def movement_intent(state, actor, destination=None):
    """Plan with perceived occupants only; execution checks the real next step."""
    known = {uid: u for uid, u in state['units'].items() if can_see(state, actor, u)}
    plans = rules.movement(state['board'], known, actor['id'], destination)
    for route in ([plans] if destination is not None else plans.values()):
        route['uncertain'] = any(not can_see_position(state, actor, p) for p in route['path'][1:])
        if any(in_fire(state, p) and can_see_position(state, actor, p) for p in route['path'][1:]):
            route['warnings'].append('路径经过火区：进入时灼伤，停留会持续受伤')
    return plans


def effective_equipment(unit):
    """A temporary held item never overwrites the saved weapon or its magazine."""
    import firearms
    eq = copy.deepcopy(unit['equipment'])
    summon = unit.get('summon')
    if summon:
        for field in firearms.HELD_FIELDS:
            eq.pop(field, None)
        eq.update(copy.deepcopy(summon['equipment']))
    return eq


def footprint(state, actor, spec, destination=None, target_id=None):
    """Validate an aim point and return the authoritative effect footprint."""
    board = state['board']
    if spec['target'] == 'unit':
        target = state['units'].get(target_id)
        if (not target or target.get('removed') or target['stats']['hp'] <= 0
                or not can_see(state, actor, target)):
            raise ValueError('请选择当前可见且有行动能力的目标')
        side = spec.get('target_side', 'any')
        if side == 'enemy' and not hostile(state, actor, target):
            raise ValueError('该能力只能指定敌对目标')
        if side == 'ally' and target['side'] != actor['side']:
            raise ValueError('该能力只能指定友方目标')
        distance = rules.distance(actor['position'], target['position'])
        if distance > spec.get('range', 0):
            raise ValueError('目标超出构式射程')
        path = rules.sight_line(actor['position'], target['position'])
        if any(rules.terrain(board, p)['type'] == 'wall' or
                (spec.get('requires_los', True) and not can_see_position(state, actor, p)) for p in path):
            raise ValueError('目标被遮挡或位于当前视野外')
        return dict(cells=[rules.key(target['position'])], targets=[target_id],
                    center=list(rules.pos(target['position'])), distance=distance)
    try:
        point = rules.pos(destination)
    except (ValueError, KeyError, TypeError):
        raise ValueError('请选择有效的地图格子') from None
    if point not in rules.cells(board) or rules.terrain(board, point)['type'] == 'wall':
        raise ValueError('不能选择战场外或墙体内的格子')
    if rules.distance(actor['position'], point) > spec['range']:
        raise ValueError('目标超出构式射程')
    if spec.get('requires_los', True) and not can_see_position(state, actor, point):
        raise ValueError('目标在当前视野外')
    if spec['target'] == 'tile':
        path = rules.sight_line(actor['position'], point)
        if any(rules.terrain(board, p)['type'] == 'wall' or
                (spec.get('requires_los', True) and not can_see_position(state, actor, p)) for p in path):
            raise ValueError('目标格被遮挡或位于当前视野外')
        targets = [u['id'] for u in state['units'].values()
                   if not u.get('removed') and u['stats']['hp'] > 0
                   and rules.pos(u['position']) == point]
        return dict(cells=[rules.key(point)], targets=targets, center=list(point),
                    distance=rules.distance(actor['position'], point))
    if spec['target'] == 'line':
        path = rules.straight_hex_line(actor['position'], point)
        if spec.get('fixed_length'):
            origin = path[0]
            direction = (path[1][0]-origin[0], path[1][1]-origin[1])
            path = [origin]
            for step in range(1, spec['range']+1):
                p = (origin[0]+direction[0]*step, origin[1]+direction[1]*step)
                if p not in rules.cells(board) or rules.terrain(board, p)['type'] == 'wall':
                    break
                path.append(p)
            if point not in path or len(path) < 2:
                raise ValueError('墙体阻断该方向；请选择墙体前的方向格')
        elif any(rules.terrain(board, p)['type'] == 'wall' for p in path[1:]):
            raise ValueError('完整遮蔽阻断穿刺线')
        if spec.get('requires_los', True) and any(not can_see_position(state, actor, p) for p in path[1:]):
            raise ValueError('该能力需要看清整条穿刺线')
        targets = sorted((u for u in state['units'].values()
                          if hostile(state, actor, u)
                          and not u.get('removed') and u['stats']['hp'] > 0
                          and rules.pos(u['position']) in path[1:]),
                         key=lambda u: rules.distance(actor['position'], u['position']))
        return dict(path=[list(p) for p in path], cells=[rules.key(p) for p in path[1:]],
                    targets=[u['id'] for u in targets], distance=len(path)-1)
    if any(rules.terrain(board, p)['type'] == 'wall' for p in rules.sight_line(actor['position'], point)):
        raise ValueError('完整遮蔽阻断构式落点')
    cells = sorted(rules.key(p) for p in rules.cells(board)
                   if rules.distance(point, p) <= spec.get('radius', 0) and rules.terrain(board, p)['type'] != 'wall')
    targets = [u['id'] for u in state['units'].values() if not u.get('removed')
               and u['stats']['hp'] > 0 and rules.key(u['position']) in cells]
    return dict(cells=cells, targets=targets, center=list(point))


def previews(state, actor, actions):
    result = {}
    for key, spec in actions.items():
        if spec.get('target') not in ('unit', 'tile', 'line', 'area'):
            continue
        targets = {}
        if spec.get('target') == 'unit':
            candidates = ((rules.key(unit['position']), None, uid)
                          for uid, unit in state['units'].items() if uid != actor['id'])
        else:
            candidates = ((rules.key(point), point, None) for point in sorted(rules.cells(state['board'])))
        for cell, point, target_id in candidates:
            # Cheap distance gate before the full footprint (keeps polling fast with many abilities).
            anchor = point if point is not None else state['units'][target_id]['position']
            if 'range' in spec and rules.distance(actor['position'], anchor) > spec['range']:
                continue
            try:
                area = footprint(state, actor, spec, point, target_id)
                area['targets'] = [uid for uid in area['targets'] if can_see(state, actor, state['units'][uid])]
                area['uncertain'] = any(not can_see_position(state, actor, tuple(map(int, k.split(',')))) for k in area['cells'])
                targets[cell] = area
            except ValueError:
                pass
        result[key] = dict(targets=targets)
    return result


def descriptor(state, actor, key, spec):
    result = {field: copy.deepcopy(spec[field]) for field in
              ('label','target','target_side','requires_los','fixed_length','cost','sp','range','radius','duration_rounds','damage_dice','heal_dice',
               'animation','summary','description','icon','rules_version') if field in spec}
    cost = spec.get('cost', 'main')
    if cost == 'sub' and not actor.get('actions', {}).get('sub'):
        cost = 'main'
    result.update(id=key, actual_cost=cost)
    c = state.get('combat') or {}
    reason = ''
    if state['mode'] != 'combat' or c['order'][c['cursor']] != actor['id']:
        reason = '等待自己的战斗回合'
    elif c.get('pending_effects'):
        reason = '先处理已暂停的特殊效果'
    elif actor['stats']['hp'] <= 0 or actor.get('removed'):
        reason = '已失去行动能力'
    elif cost != 'free' and not actor.get('actions', {}).get(cost):
        reason = '主、副行动均不足' if spec.get('cost') == 'sub' else '主行动已用完'
    elif actor['stats'].get('sp', 0) < spec.get('sp', 0):
        reason = '源能不足'
    elif callable(spec.get('usable')) and not spec['usable'](state, actor):
        reason = '当前条件不满足'
    result.update(available=not reason, reason=reason)
    return result
