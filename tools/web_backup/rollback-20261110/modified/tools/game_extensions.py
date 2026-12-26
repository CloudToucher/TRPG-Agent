"""Trusted local registry, reloaded between atomic events.
Abilities are enabled ONLY by web_abilities on an acquired character card.
API 2 managed_costs entries spend centrally; handlers must not spend again.
Handlers write through judge, never files/network. Exceptions abort the event.
These entries are versioned example rules, not innate character abilities.

Sections
  1. construct-demo (暗影箭 / 雾锁 / 红潮显现 / 穿墙感知)   — existing isolated examples
  2. arena-demo-v1  (玩家 / 友军 / 敌队共用的后期构式)        — Boss 竞技场试玩
  3. boss-demo-v1   (泯灭者 Boss 专属)                        — 由 boss_pattern 轮转驱动
All arena/boss numbers are playtest values. They are never granted automatically.
"""
import ability_runtime as runtime
import web_rules as rules
import active_effects

API_VERSION = 2


# ---------------------------------------------------------------- helpers ---
def living(unit):
    return not unit.get('removed') and unit['stats'].get('hp', 0) > 0


def hostiles_within(judge, actor, radius, center=None):
    center = center or actor['position']
    return sorted((u for u in judge.s['units'].values()
                   if living(u) and runtime.hostile(judge.s, actor, u)
                   and rules.distance(center, u['position']) <= radius),
                  key=lambda u: (rules.distance(center, u['position']), u['id']))


def allies_within(judge, actor, radius, center=None, include_self=True):
    center = center or actor['position']
    return sorted((u for u in judge.s['units'].values()
                   if living(u) and u['side'] == actor['side']
                   and (include_self or u['id'] != actor['id'])
                   and rules.distance(center, u['position']) <= radius),
                  key=lambda u: (rules.distance(center, u['position']), u['id']))


def strike(judge, actor, target, dice, label, status=None, remaining=None, contest=False):
    """Roll damage after armor; optionally let the target evade first."""
    hit = True
    if contest:
        attack = judge.roll(actor['stats']['wil'] + max(0, actor['skills'].get('construct', 0) - 1),
                            actor['name'] + ' ' + label + ' → ' + target['name'], policy=judge.policy(actor, 'construct'))
        defense = judge.roll(runtime.evade_dice(target), target['name'] + ' 闪避', policy=judge.policy(target, 'evade'))
        defended = defense['evaluated_total'] + (judge.roll(2, target['name'] + ' 防御姿态')['total'] if target.get('guarding') else 0)
        hit = attack['evaluated_total'] > defended and attack['fumbles_count'] < 2
    damage = 0
    if hit:
        count = max(1, dice - runtime.armor_of(target))
        damage = judge.roll(count, actor['name'] + ' ' + label + ' 伤害 → ' + target['name'])['total']
        judge.numeric(target['id'], {'hp': -damage})
        if status and living(target):
            judge.fields(target['id'], {'web_status': runtime.status_with(target, status, remaining)})
    result = dict(target=target['id'], target_name=target['name'], hit=hit, damage=damage)
    if hit and status:
        result['status'] = status
    return result


def heal(judge, actor, target, dice, label):
    missing = target['stats']['hp_max'] - target['stats']['hp']
    amount = 0
    if missing > 0:
        amount = min(missing, judge.roll(dice, actor['name'] + ' ' + label + ' → ' + target['name'])['total'])
        judge.numeric(target['id'], {'hp': amount})
    cleansed = [s for s in ('出血', '燃烧', '减速') if s in rules.status_names(target)]
    if cleansed:
        kept = [v for v in target['status'] if (v if isinstance(v, str) else v.get('name')) not in cleansed]
        judge.fields(target['id'], {'web_status': kept})
    return dict(target=target['id'], target_name=target['name'], hit=True, damage=0, heal=amount,
                cleansed=cleansed)


def narrate(judge, actor, label, hits):
    parts = []
    for h in hits:
        name = h.get('target_name', h['target'])
        if h.get('heal') is not None:
            parts.append(f"{name} +{h['heal']} HP" if h['heal'] else f'{name} 已满')
        elif not h.get('hit', True):
            parts.append(name + ' 闪避')
        else:
            parts.append(f"{name} −{h['damage']} HP" + (' · ' + h['status'] if h.get('status') else ''))
    judge.e['narration'] = actor['name'] + ' · ' + label + ('；' + '、'.join(parts) if parts else '；范围内没有目标')


def publish(judge, key, **fields):
    spec = ACTIONS[key]
    judge.details.append(dict(ability=key, animation=spec.get('animation', ''), **fields))


def step_toward(state, start, goal, steps, blocked):
    """Walk up to `steps` cells toward goal through free, non-wall cells."""
    current = tuple(start)
    for _ in range(steps):
        if rules.distance(current, goal) <= 1 and tuple(goal) in blocked:
            break
        options = [(current[0] + dq, current[1] + dr) for dq, dr in rules.DIRECTIONS]
        options = [p for p in options if p in rules.cells(state['board'])
                   and rules.terrain(state['board'], p)['type'] != 'wall' and p not in blocked
                   and rules.distance(p, goal) < rules.distance(current, goal)]
        if not options:
            break
        current = min(options, key=lambda p: (rules.distance(p, goal), p))
    return current


# ------------------------------------------------- 1. construct-demo (kept) ---
def shadow_assault(judge, actor, payload):
    spec = ACTIONS['shadow_assault']
    area = runtime.footprint(judge.s, actor, spec, payload.get('destination'))
    bonus = max(0, actor['skills'].get('construct', 0)-1)
    hits = []
    for uid in area['targets']:
        target = judge.s['units'][uid]
        attack = judge.roll(actor['stats']['wil']+bonus, actor['name']+' 暗影穿刺 → '+target['name'],
                            policy=judge.policy(actor, 'construct'))
        geometry = rules.attack_geometry(judge.s['board'], judge.s['units'], actor['id'], uid, 'construct')
        count = runtime.evade_dice(target)
        modifier = geometry['cover'] - (2 if '锁定' in rules.status_names(target) else 0)
        defense = judge.roll(count, target['name']+' 自动闪避', policy=judge.policy(target, 'evade'))
        defended = defense['evaluated_total']
        if modifier:
            defended += judge.roll(abs(modifier), target['name']+' 闪避情境')['total']*(1 if modifier>0 else -1)
        if target.get('guarding'):
            defended += judge.roll(2, target['name']+' 防御姿态')['total']
        hit = attack['evaluated_total'] > defended and attack['fumbles_count'] < 2
        damage = 0
        if hit:
            damage = judge.roll(max(1, spec['damage_dice']+bonus-runtime.armor_of(target)),
                                target['name']+' 暗影伤害')['total']
            judge.numeric(uid, {'hp': -damage})
        hits.append(dict(target=uid, target_name=target['name'], hit=hit, damage=damage,
                         attack=attack['evaluated_total'], defense=defended))
    judge.e['narration'] = actor['name']+' · 暗影箭；'+ ('、'.join(
        judge.s['units'][h['target']]['name']+(' −'+str(h['damage'])+' HP' if h['hit'] else ' 闪避') for h in hits)
        or '影箭沿选定方向穿过')
    uncertainty={uid:any(not runtime.can_see_position(judge.s,unit,p) for p in area['path'][1:])
                 for uid,unit in judge.s['units'].items() if unit['type']=='player'}
    judge.details.append(dict(ability='shadow_assault', animation=spec['animation'],
                              trajectory=area['path'], hits=hits, targets=area['targets'],uncertain_by_viewer=uncertainty))


def mist_lock(judge, actor, payload):
    spec = ACTIONS['mist_lock']
    area = runtime.footprint(judge.s, actor, spec, payload.get('destination'))
    combat = judge.s['combat']
    if sum(zone.get('kind')=='mist_lock' for zone in combat.get('zones',[]))>=3:
        raise ValueError('战场已有三片黑雾；等一片消散后再施放')
    zone = dict(id=judge.e['id'], kind='mist_lock', label='雾锁', cells=area['cells'],
                center=area['center'], caster=actor['id'],
                expires_turn=combat['turn']+spec['duration_rounds']*len(combat['order']))
    combat.setdefault('zones', []).append(zone)
    judge.e['narration'] = actor['name']+' · 雾锁；覆盖 '+str(len(area['cells']))+' 格，持续 2 轮'
    judge.details.append(dict(ability='mist_lock', animation=spec['animation'],
                              cells=area['cells'], center=area['center'], zone_id=zone['id']))


def weapon_manifest_preview(judge, actor, payload):
    replacing = bool(actor.get('summon'))
    actor['summon'] = dict(id=judge.e['id'], ability='weapon_manifest_preview', label='红潮巨剑',
        slot='held', stacking='replace', remaining=2, created_turn=judge.s['combat']['turn'],
        description='暂代原手持装备；近战基础 3d8。再次召唤替换并刷新，不叠加。',
        ends='施放当回合不减时，后续自身回合结束时减 1；解除、换装、失能或离场时提前消散。',
        equipment=dict(weapon='红潮巨剑', kind='melee', base_dmg=3), animation='weapon-manifest')
    judge.e['narration'] = actor['name']+' · '+('重塑红潮巨剑，刷新持续时间' if replacing else '红潮巨剑显现，暂代手持武器')
    judge.details.append(dict(ability='weapon_manifest_preview', animation='weapon-manifest', effect='summon_weapon'))


def phase_sight(judge, actor, payload):
    spec = ACTIONS['phase_sight']
    active_effects.put(actor, 'phase_sight', label=spec['label'], turns=3,
        modifiers=dict(sight_through_walls=True, firearm_through_walls=True, firearm_damage_dice=2),
        source=judge.e['id'], description=spec['description'], icon='eye')
    judge.details.append(dict(ability='phase_sight'))
    judge.e['narration'] = actor['name']+' · 穿墙感知；持续三个自身回合'


# ------------------------------------------------------ 2. arena-demo-v1 ---
def thunder_chain(judge, actor, payload):
    spec = ACTIONS['thunder_chain']
    area = runtime.footprint(judge.s, actor, spec, target_id=payload.get('target'))
    first = judge.s['units'][area['targets'][0]]
    hits, chain, struck = [], [list(actor['position']), list(first['position'])], {first['id']}
    hits.append(strike(judge, actor, first, spec['damage_dice'], '雷链', contest=True))
    current, dice = first, spec['damage_dice'] - 1
    for _ in range(3):
        nxt = next((u for u in hostiles_within(judge, actor, 2, current['position']) if u['id'] not in struck), None)
        if not nxt or dice < 1:
            break
        struck.add(nxt['id']); chain.append(list(nxt['position']))
        hits.append(strike(judge, actor, nxt, dice, '雷链跳跃'))
        current, dice = nxt, dice - 1
    narrate(judge, actor, '雷链', hits)
    publish(judge, 'thunder_chain', trajectory=chain, hits=hits, targets=[h['target'] for h in hits], center=list(first['position']))


def flame_lance(judge, actor, payload):
    spec = ACTIONS['flame_lance']
    area = runtime.footprint(judge.s, actor, spec, payload.get('destination'))
    hits = [strike(judge, actor, judge.s['units'][uid], spec['damage_dice'], '炎枪', status='燃烧', remaining=2)
            for uid in area['targets']]
    narrate(judge, actor, '炎枪', hits)
    publish(judge, 'flame_lance', trajectory=area['path'], cells=area['cells'], hits=hits, targets=area['targets'])


def frost_nova(judge, actor, payload):
    spec = ACTIONS['frost_nova']
    victims = hostiles_within(judge, actor, spec['radius'])
    hits = [strike(judge, actor, u, spec['damage_dice'], '霜爆', status='减速', remaining=2) for u in victims]
    cells = [rules.key(p) for p in rules.cells(judge.s['board'])
             if rules.distance(actor['position'], p) <= spec['radius'] and rules.terrain(judge.s['board'], p)['type'] != 'wall']
    narrate(judge, actor, '霜爆', hits)
    publish(judge, 'frost_nova', center=list(actor['position']), cells=cells, hits=hits, targets=[h['target'] for h in hits])


def meteor_call(judge, actor, payload):
    spec = ACTIONS['meteor_call']
    area = runtime.footprint(judge.s, actor, spec, payload.get('destination'))
    combat = judge.s['combat']
    hits = []
    for uid in area['targets']:
        u = judge.s['units'][uid]
        if u['id'] == actor['id']:
            continue
        dice = spec['damage_dice'] if rules.pos(u['position']) == tuple(area['center']) else spec['damage_dice'] - 2
        hits.append(strike(judge, actor, u, dice, '陨落'))
    zone = dict(id='fire:' + judge.e['id'], kind='fire', label='陨石余焰', cells=area['cells'], center=area['center'],
                actor=actor['id'], expires_turn=combat['turn'] + spec['duration_rounds'] * len(combat['order']))
    combat.setdefault('zones', []).append(zone)
    narrate(judge, actor, '陨落', hits)
    judge.e['narration'] += '；落点燃起余焰 ' + str(spec['duration_rounds']) + ' 轮'
    publish(judge, 'meteor_call', center=area['center'], cells=area['cells'], hits=hits,
            targets=[h['target'] for h in hits], zone_id=zone['id'], duration_rounds=spec['duration_rounds'])


def heal_rain(judge, actor, payload):
    spec = ACTIONS['heal_rain']
    area = runtime.footprint(judge.s, actor, spec, payload.get('destination'))
    friends = [judge.s['units'][uid] for uid in area['targets'] if judge.s['units'][uid]['side'] == actor['side']]
    hits = [heal(judge, actor, u, spec['heal_dice'], '愈雨') for u in friends]
    narrate(judge, actor, '愈雨', hits)
    publish(judge, 'heal_rain', center=area['center'], cells=area['cells'], hits=hits, targets=[h['target'] for h in hits])


def aegis_shield(judge, actor, payload):
    spec = ACTIONS['aegis_shield']
    target_id = payload.get('target') or actor['id']
    if target_id != actor['id']:
        runtime.footprint(judge.s, actor, spec, target_id=target_id)
    target = judge.s['units'][target_id]
    active_effects.put(target, 'aegis_shield', label=spec['label'], turns=spec['duration_rounds'],
                       modifiers=dict(armor_bonus=2, evade_dice=1), source=judge.e['id'],
                       description=spec['description'], icon='guard')
    judge.e['narration'] = actor['name'] + ' · 圣盾护住 ' + target['name'] + '；护甲 +2、闪避 +1d8，持续 ' + str(spec['duration_rounds']) + ' 回合'
    publish(judge, 'aegis_shield', targets=[target_id], center=list(target['position']),
            hits=[dict(target=target_id, target_name=target['name'], hit=True, damage=0, status='圣盾')])


def void_pull(judge, actor, payload):
    spec = ACTIONS['void_pull']
    area = runtime.footprint(judge.s, actor, spec, payload.get('destination'))
    center = tuple(area['center'])
    hits, pulled = [], []
    blocked = {rules.pos(u['position']) for u in judge.s['units'].values() if not u.get('removed')}
    for uid in area['targets']:
        u = judge.s['units'][uid]
        if not runtime.hostile(judge.s, actor, u):
            continue
        start = rules.pos(u['position'])
        blocked.discard(start)
        end = step_toward(judge.s, start, center, 2, blocked)
        blocked.add(end)
        if end != start:
            u['position'] = list(end)
            pulled.append(dict(target=uid, path=[list(start), list(end)]))
        hits.append(strike(judge, actor, u, spec['damage_dice'], '虚空牵引', status='锁定', remaining=1))
    narrate(judge, actor, '虚空牵引', hits)
    publish(judge, 'void_pull', center=list(center), cells=area['cells'], hits=hits,
            targets=[h['target'] for h in hits], pulled=pulled)


def blink_step(judge, actor, payload):
    spec = ACTIONS['blink_step']
    area = runtime.footprint(judge.s, actor, spec, payload.get('destination'))
    point = tuple(area['center'])
    if point not in runtime.free_cells(judge.s, exclude=actor['id']):
        raise ValueError('闪步落点必须是空格')
    start = list(actor['position'])
    actor['position'] = list(point)
    judge.e['narration'] = actor['name'] + ' · 闪步至 (' + rules.key(point) + ')'
    publish(judge, 'blink_step', teleport=dict(actor=actor['id'], origin=start, destination=list(point)), center=list(point))


def blade_storm(judge, actor, payload):
    spec = ACTIONS['blade_storm']
    hits = [strike(judge, actor, u, spec['damage_dice'], '剑岚') for u in hostiles_within(judge, actor, 1)]
    narrate(judge, actor, '剑岚', hits)
    publish(judge, 'blade_storm', center=list(actor['position']), hits=hits, targets=[h['target'] for h in hits])


def time_ripple(judge, actor, payload):
    spec = ACTIONS['time_ripple']
    active_effects.put(actor, 'time_ripple', label=spec['label'], turns=spec['duration_rounds'],
                       modifiers=dict(attack_dice=2, evade_dice=2), source=judge.e['id'],
                       description=spec['description'], icon='ring')
    judge.e['narration'] = actor['name'] + ' · 时隙展开；命中与闪避 +2d8，持续 ' + str(spec['duration_rounds']) + ' 回合'
    publish(judge, 'time_ripple', center=list(actor['position']), targets=[actor['id']])


# ------------------------------------------------------- 3. boss-demo-v1 ---
def boss_quake(judge, actor, payload):
    spec = ACTIONS['boss_quake']
    hits = []
    for u in hostiles_within(judge, actor, spec['radius']):
        h = strike(judge, actor, u, spec['damage_dice'], '地裂震击')
        if h['damage'] >= 8 and living(u) and '跌倒' not in rules.status_names(u):
            judge.fields(u['id'], {'web_status': runtime.status_with(u, '跌倒')}); h['status'] = '跌倒'
        hits.append(h)
    cells = [rules.key(p) for p in rules.cells(judge.s['board'])
             if rules.distance(actor['position'], p) <= spec['radius'] and rules.terrain(judge.s['board'], p)['type'] != 'wall']
    narrate(judge, actor, '地裂震击', hits)
    publish(judge, 'boss_quake', center=list(actor['position']), cells=cells, hits=hits, targets=[h['target'] for h in hits])


def boss_breath(judge, actor, payload):
    spec = ACTIONS['boss_breath']
    area = runtime.footprint(judge.s, actor, spec, payload.get('destination'))
    hits = [strike(judge, actor, judge.s['units'][uid], spec['damage_dice'], '湮灭吐息', status='燃烧', remaining=2)
            for uid in area['targets']]
    narrate(judge, actor, '湮灭吐息', hits)
    publish(judge, 'boss_breath', trajectory=area['path'], cells=area['cells'], hits=hits, targets=area['targets'])


def boss_roar(judge, actor, payload):
    spec = ACTIONS['boss_roar']
    hits = []
    for u in hostiles_within(judge, actor, spec['radius']):
        save = judge.roll(u['stats']['wil'], u['name'] + ' 意志抵抗', 10)
        if save['total'] < 10:
            judge.fields(u['id'], {'web_status': runtime.status_with(u, '眩晕', 1)})
            hits.append(dict(target=u['id'], target_name=u['name'], hit=True, damage=0, status='眩晕'))
        else:
            hits.append(dict(target=u['id'], target_name=u['name'], hit=False, damage=0))
    judge.e['narration'] = actor['name'] + ' · 威压咆哮；' + ('、'.join(h['target_name'] + (' 眩晕' if h['hit'] else ' 抵抗') for h in hits) or '周围没有可威慑的目标')
    publish(judge, 'boss_roar', center=list(actor['position']), hits=hits, targets=[h['target'] for h in hits])


def boss_drain(judge, actor, payload):
    spec = ACTIONS['boss_drain']
    area = runtime.footprint(judge.s, actor, spec, target_id=payload.get('target'))
    target = judge.s['units'][area['targets'][0]]
    hit = strike(judge, actor, target, spec['damage_dice'], '吸髓', contest=True)
    hits = [hit]
    if hit['damage'] and actor['stats']['hp'] < actor['stats']['hp_max']:
        gained = min(hit['damage'], actor['stats']['hp_max'] - actor['stats']['hp'])
        judge.numeric(actor['id'], {'hp': gained})
        hits.append(dict(target=actor['id'], target_name=actor['name'], hit=True, damage=0, heal=gained))
    narrate(judge, actor, '吸髓', hits)
    publish(judge, 'boss_drain', trajectory=[list(target['position']), list(actor['position'])], hits=hits, targets=[target['id']])


def boss_phase(judge, actor, payload):
    spec = ACTIONS['boss_phase']
    active_effects.put(actor, 'boss_phase', label=spec['label'], turns=spec['duration_rounds'],
                       modifiers=dict(armor_bonus=3, evade_dice=2), source=judge.e['id'],
                       description=spec['description'], icon='eye')
    judge.e['narration'] = actor['name'] + ' · 虚化；护甲 +3、闪避 +2d8，持续 1 回合'
    publish(judge, 'boss_phase', center=list(actor['position']), targets=[actor['id']])


def spawn_candidates(state, unit):
    return [state['units'][sid] for sid in unit.get('combat_rules', {}).get('spawns', [])
            if sid in state['units'] and not living(state['units'][sid])]


def boss_summon(judge, actor, payload):
    spec = ACTIONS['boss_summon']
    combat = judge.s['combat']
    waiting = spawn_candidates(judge.s, actor)
    if not waiting:
        raise ValueError('裂隙中没有可召唤的单位')
    free = sorted(runtime.free_cells(judge.s), key=lambda p: (rules.distance(actor['position'], p), p))
    free = [p for p in free if 1 <= rules.distance(actor['position'], p) <= 2]
    summoned = []
    for spawn in waiting[:spec['count']]:
        if not free:
            break
        cell = free.pop(0)
        spawn['removed'] = False
        spawn['position'] = list(cell)
        missing = spawn['stats']['hp_max'] - spawn['stats']['hp']
        if missing > 0:
            judge.numeric(spawn['id'], {'hp': missing})
        if spawn['status']:
            judge.fields(spawn['id'], {'web_status': []})
        spawn['actions'] = dict(main=1, sub=1, reaction=1, movement=spawn.get('speed', 3), move_started=False)
        if spawn['id'] not in combat['order']:
            spawn['initiative'] = judge.roll(spawn['stats']['agi'], spawn['id'] + ' 裂隙先攻')['total']
            combat['order'].append(spawn['id'])
        summoned.append(dict(target=spawn['id'], target_name=spawn['name'], position=list(cell)))
    if not summoned:
        raise ValueError('Boss 周围没有空格可供裂隙开启')
    judge.e['narration'] = actor['name'] + ' · 裂隙撕开；' + '、'.join(s['target_name'] for s in summoned) + ' 爬出'
    publish(judge, 'boss_summon', center=list(actor['position']), summoned=summoned, targets=[s['target'] for s in summoned])


# --------------------------------------------------------------- registry ---
ACTIONS = {
    # 1. construct-demo
    'phase_sight': dict(label='穿墙感知', target='self', cost='free', sp=0, icon='eye',
        rules_version='phase-sight-demo-v1', managed_costs=True, handler=phase_sight, effect_key='phase_sight',
        summary='个人透墙感知，枪弹穿墙，枪械伤害池 +2d8。持续 3 回合。',
        description='试用规则：自由行动、0 SP。仅自身感知忽略墙体，仍受黑雾、致盲与感知距离限制；情报不共享。手枪和步枪可穿墙，原射程、命中、弹耗与其他掩体规则保留。每次命中向原伤害池加入 2d8 后统一计算护甲。持续三个自身回合，施放当回合计为第一个；重施刷新、不叠加。失能或战斗结束时解除。'),
    'weapon_manifest_preview': dict(label='红潮显现', target='self', cost='sub', sp=3,
        animation='weapon-manifest', icon='attack', rules_version='construct-demo-v2',
        summary='召唤近战巨剑。持续 2 回合，重施刷新。',
        description='召唤一把近战巨剑，基础伤害 3d8，暂代手持武器；持续到之后第 2 个自身回合结束。重施替换并刷新，不叠加。可自由解除；换装、失能或战斗结束时消散，恢复原武器及弹匣。',
        managed_costs=True, handler=weapon_manifest_preview),
    'shadow_assault': dict(label='暗影箭', target='line', cost='main', sp=3, range=4, fixed_length=True, requires_los=False,
        damage_dice=2, animation='shadow-assault', icon='shadow', rules_version='construct-demo-v2',
        summary='沿一个方向穿刺 4 格，可射入黑暗。',
        description='选六向直线上的格子确定方向，固定穿刺 4 格，遇墙或地图边界停止；空格、雾中和黑暗均可盲射。线上敌人分别自动闪避；未知处命中不提供情报。命中 2d8，构式第 2 级起每级 +1d8，护甲减骰。不移动、不误伤友方。',
        managed_costs=True, handler=shadow_assault),
    'mist_lock': dict(label='雾锁', target='area', cost='sub', sp=2, range=4, radius=1,
        duration_rounds=2, animation='mist-lock', icon='mist', rules_version='construct-demo-v1',
        summary='黑雾笼罩落点及邻格，遮蔽双方视野。',
        description='覆盖中心与相邻六格。雾中所有单位（含友方）只能看相邻一圈；黑雾阻断远处视线。持续到你的第二个后续回合开始；可重叠但不增强，战场最多 3 片，各自消散。',
        managed_costs=True, handler=mist_lock),

    # 2. arena-demo-v1 — 玩家 / 友军 / 敌队共用
    'thunder_chain': dict(label='雷链', target='unit', target_side='enemy', cost='main', sp=4, range=6, damage_dice=3,
        animation='thunder-chain', icon='spike', rules_version='arena-demo-v1', managed_costs=True, handler=thunder_chain,
        summary='电击一名敌人 3d8，再向 2 格内最近敌人连跳至多 3 次，每跳 −1d8。',
        description='指定 6 格内可见敌人，对方自动闪避；命中 3d8 减护甲。随后雷电向距上一目标 2 格内、尚未被击中的最近敌人跳跃，最多 3 次，伤害骰依次为 2d8、1d8（跳跃不可闪避）。不会跳向友方或中立以外的非敌对单位。'),
    'flame_lance': dict(label='炎枪', target='line', cost='main', sp=3, range=5, fixed_length=True, damage_dice=3,
        animation='flame-lance', icon='fire', rules_version='arena-demo-v1', managed_costs=True, handler=flame_lance,
        summary='直线 5 格火焰长枪，线上敌人 3d8 并燃烧 2 回合。',
        description='选择六向之一，火焰沿直线穿刺 5 格，遇墙或边界停止。线上每个敌对单位受 3d8 减护甲伤害并获得「燃烧」2 回合（自身回合末 2d8）。需要看清整条直线。'),
    'frost_nova': dict(label='霜爆', target='self', cost='main', sp=3, radius=2, damage_dice=2,
        animation='frost-nova', icon='ring', rules_version='arena-demo-v1', managed_costs=True, handler=frost_nova,
        summary='以自身为中心 2 格冰爆：敌人 2d8 并减速 2 回合。',
        description='以施法者为中心半径 2 格的所有敌对单位受 2d8 减护甲伤害，并获得「减速」2 回合（移动力减半）。不伤及友方。'),
    'meteor_call': dict(label='陨落', target='area', cost='main', sp=6, range=7, radius=1, damage_dice=5, duration_rounds=2,
        animation='meteor-call', icon='fire', rules_version='arena-demo-v1', managed_costs=True, handler=meteor_call,
        summary='7 格内召落陨石：中心 5d8、外圈 3d8，并留下 2 轮余焰。',
        description='选择 7 格内可见落点。中心格单位受 5d8、相邻格受 3d8（均减护甲），不分敌我。落点及相邻格成为燃烧区域 2 轮，进入或停留按火区规则灼伤。施法者自身不受本次直接伤害，但站在余焰中仍会灼伤。'),
    'heal_rain': dict(label='愈雨', target='area', cost='sub', sp=4, range=5, radius=1, heal_dice=3, affects='allies',
        animation='heal-rain', icon='cross', rules_version='arena-demo-v1', managed_costs=True, handler=heal_rain,
        summary='5 格内落下治愈之雨：范围友军回复 3d8，解除出血/燃烧/减速。',
        description='选择 5 格内可见落点，中心与相邻格的己方单位各回复 3d8 HP（不超过上限），并解除「出血」「燃烧」「减速」。不影响敌人。'),
    'aegis_shield': dict(label='圣盾', target='unit', target_side='ally', cost='sub', sp=3, range=5, duration_rounds=2, affects='allies', ally_any=True,
        animation='aegis-shield', icon='guard', rules_version='arena-demo-v1', managed_costs=True, handler=aegis_shield,
        summary='为 5 格内一名友军附加护甲 +2、闪避 +1d8，持续 2 回合。',
        description='指定 5 格内可见友方单位。目标获得「圣盾」：护甲 +2、被动闪避 +1d8，持续目标的 2 个自身回合；重施刷新不叠加。'),
    'void_pull': dict(label='虚空牵引', target='area', cost='main', sp=5, range=6, radius=2, damage_dice=2,
        animation='void-pull', icon='shadow', rules_version='arena-demo-v1', managed_costs=True, handler=void_pull,
        summary='6 格内开启虚空：半径 2 的敌人被拉向中心至多 2 格，受 2d8 并锁定 1 回合。',
        description='选择 6 格内可见落点。半径 2 内每个敌对单位沿空格被拉向中心最多 2 格（遇单位/墙停止），然后受 2d8 减护甲伤害并获得「锁定」1 回合（无法移动、闪避 −2d8）。'),
    'blink_step': dict(label='闪步', target='tile', cost='sub', sp=2, range=5,
        animation='blink-step', icon='move', rules_version='arena-demo-v1', managed_costs=True, handler=blink_step,
        summary='瞬移到 5 格内可见空格，不消耗移动力。',
        description='选择 5 格内可见、无人占据的非墙格，立即瞬移到该格。不触发火区进入伤害以外的地形效果（落在火区仍按进入灼伤规则由后续回合末结算）。'),
    'blade_storm': dict(label='剑岚', target='self', cost='main', sp=3, radius=1, damage_dice=3,
        animation='blade-storm', icon='slash', rules_version='arena-demo-v1', managed_costs=True, handler=blade_storm,
        summary='旋斩相邻所有敌人 3d8。',
        description='对相邻 6 格内所有敌对单位各造成 3d8 减护甲伤害，不可闪避。'),
    'time_ripple': dict(label='时隙', target='self', cost='free', sp=5, duration_rounds=2, effect_key='time_ripple',
        animation='time-ripple', icon='ring', rules_version='arena-demo-v1', managed_costs=True, handler=time_ripple,
        summary='自由行动：命中与闪避 +2d8，持续 2 回合。',
        description='自由行动、5 SP。自身普通攻击命中骰 +2d8、被动闪避 +2d8，持续 2 个自身回合；重施刷新不叠加。'),

    # 3. boss-demo-v1 — 泯灭者
    'boss_quake': dict(label='地裂震击', target='self', cost='main', sp=0, radius=2, damage_dice=3,
        animation='quake', icon='spike', rules_version='boss-demo-v1', managed_costs=True, handler=boss_quake,
        summary='Boss 震地：2 格内所有敌人 3d8，重击者跌倒。',
        description='以 Boss 为中心半径 2 格的所有敌对单位受 3d8 减护甲伤害；单次伤害 ≥ 8 的目标跌倒。'),
    'boss_breath': dict(label='湮灭吐息', target='line', cost='main', sp=0, range=5, fixed_length=True, damage_dice=4,
        animation='annihilation-breath', icon='fire', rules_version='boss-demo-v1', managed_costs=True, handler=boss_breath,
        summary='直线 5 格吐息：4d8 并燃烧 2 回合。',
        description='沿六向之一喷出湮灭之息 5 格，线上敌对单位受 4d8 减护甲伤害并燃烧 2 回合。'),
    'boss_roar': dict(label='威压咆哮', target='self', cost='sub', sp=0, radius=3,
        animation='roar', icon='stun', rules_version='boss-demo-v1', managed_costs=True, handler=boss_roar,
        summary='3 格内敌人进行意志检定（DN10），失败者眩晕 1 回合。',
        description='半径 3 格内所有敌对单位投意志 d8 对抗 DN10（未受训取低），失败者获得「眩晕」1 回合（下回合没有主行动）。'),
    'boss_drain': dict(label='吸髓', target='unit', target_side='enemy', cost='main', sp=0, range=3, damage_dice=3,
        animation='drain', icon='bleed', rules_version='boss-demo-v1', managed_costs=True, handler=boss_drain,
        summary='3 格内单体 3d8，Boss 回复等量 HP。',
        description='指定 3 格内可见敌对单位，对方自动闪避；命中 3d8 减护甲，Boss 回复等量 HP（不超过上限）。'),
    'boss_phase': dict(label='虚化', target='self', cost='sub', sp=0, duration_rounds=1, effect_key='boss_phase',
        animation='phase-shift', icon='eye', rules_version='boss-demo-v1', managed_costs=True, handler=boss_phase,
        summary='护甲 +3、闪避 +2d8，持续 1 回合。',
        description='Boss 身躯半实体化：护甲 +3、被动闪避 +2d8，持续到自身回合结束。'),
    'boss_summon': dict(label='裂隙召唤', target='self', cost='main', sp=0, count=2,
        animation='rift-summon', icon='shadow', rules_version='boss-demo-v1', managed_costs=True, handler=boss_summon,
        usable=lambda state, unit: bool(spawn_candidates(state, unit)) ,
        summary='从裂隙召回至多 2 只已倒下的爪牙到 Boss 身边。',
        description='卡片 web_combat.spawns 列出的爪牙若已失能或尚未出场，至多 2 只在 Boss 1–2 格内的空格重新出现，HP 回满，加入先攻末尾。没有可召唤单位时不可施放。'),
}
