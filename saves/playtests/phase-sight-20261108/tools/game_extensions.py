"""Trusted local registry, reloaded between atomic events.
Abilities are enabled ONLY by web_abilities on an acquired character card.
API 2 managed_costs entries spend centrally; handlers must not spend again.
Handlers write through judge, never files/network. Exceptions abort the event.
These entries are versioned example rules, not innate character abilities.
"""
import ability_runtime as runtime
import web_rules as rules
import active_effects

API_VERSION = 2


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
        count = target['stats']['agi']+max(0, target['skills'].get('evade', 0)-1)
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
            damage = judge.roll(max(1, spec['damage_dice']+bonus-target['equipment'].get('armor',0)),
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


ACTIONS = {
    'phase_sight': dict(label='穿墙感知', target='self', cost='free', sp=0, icon='eye',
        rules_version='phase-sight-demo-v1', managed_costs=True, handler=phase_sight,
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
}
