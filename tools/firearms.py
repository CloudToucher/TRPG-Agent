"""Versioned firearm rules shared by the webpage, NPCs, CLI and balance probe."""
from __future__ import annotations

VERSION = 'firearms-v1'
HELD_FIELDS = ('weapon', 'base_dmg', 'ammo', 'kind', 'shield', 'firearm')
ACTIONS = {'semi': '半自动', 'auto': '全自动', 'bolt': '栓动'}
MODES = {
    'single': dict(label='单发', rounds=1, hit=0, damage=0, costs=['main']),
    'rapid': dict(label='快速连射', rounds=3, hit=1, damage=0, costs=['main']),
    'burst': dict(label='三发点射', rounds=3, hit=1, damage=0, costs=['main']),
    'auto': dict(label='全自动扫射', rounds=6, hit=2, damage=1, costs=['main', 'sub']),
    'aim': dict(label='精准射击', rounds=1, hit=-1, damage=2, costs=['main']),
}
AVAILABLE = {'semi': ('single', 'rapid', 'aim'), 'auto': ('single', 'burst', 'auto', 'aim'),
             'bolt': ('single', 'aim')}


def mechanism(eq):
    value = eq.get('firearm', {})
    if not isinstance(value, dict) or value.get('action', 'semi') not in ACTIONS:
        raise ValueError('枪机须为 firearm.action: semi / auto / bolt')
    for key in ('needs_cycle', 'jammed'):
        if key in value and type(value[key]) is not bool:
            raise ValueError('枪机状态必须为布尔值')
    return value.get('action', 'semi')


def ammo(eq):
    value = eq.get('ammo', {})
    if not isinstance(value, dict):
        raise ValueError('弹匣数据无效')
    cap, count = value.get('mag_capacity'), value.get('current_mag')
    if type(cap) is not int or cap < 1 or type(count) is not int or not 0 <= count <= cap:
        raise ValueError('弹匣容量或余弹无效；请先修正角色卡')
    return value


def magazine(eq, index):
    value = ammo(eq)
    mags = value.get('magazines')
    if not isinstance(mags, list) or any(type(n) is not int or not 0 <= n <= value['mag_capacity'] for n in mags):
        raise ValueError('须记录每枚备用弹匣的真实余弹，不能超过容量')
    if type(index) is not int or not 0 <= index < len(mags) or mags[index] <= 0:
        raise ValueError('所选弹匣无弹药')
    return value


def mode(eq, event):
    action = mechanism(eq)
    for key in ('aim', 'burst'):
        if key in event and type(event[key]) is not bool:
            raise ValueError('射击选项必须为布尔值')
    if event.get('aim') and event.get('burst'):
        raise ValueError('精准与连射不能叠加')
    selected = event.get('fire_mode')
    if selected is not None and (event.get('aim') or event.get('burst')):
        raise ValueError('一次只选择一种射击模式')
    selected = selected or ('aim' if event.get('aim') else ('burst' if action == 'auto' else 'rapid') if event.get('burst') else 'single')
    if selected not in AVAILABLE[action]:
        raise ValueError('当前枪械不支持此射击模式')
    return dict(MODES[selected], id=selected, mechanism=action)


def ready(eq, shot):
    value = ammo(eq)
    state = eq.get('firearm', {})
    if state.get('jammed'):
        raise ValueError('枪械卡壳，请先清障')
    if shot['mechanism'] == 'bolt' and state.get('needs_cycle'):
        raise ValueError('射后尚未操作枪栓，请先上膛')
    if value['current_mag'] < shot['rounds']:
        raise ValueError('此模式弹药不足；选择单发或从背包换弹')


def damage_dice(eq, stats, skill_bonus, armor, shot, critical=False, policy=VERSION, context=0, wound=0):
    if policy not in (VERSION, 'legacy'):
        raise ValueError('未知枪械伤害规则版本')
    count = eq.get('base_dmg', 1) + shot['damage'] + int(critical) + context - armor
    if policy == 'legacy':
        count += stats['per'] + skill_bonus - wound
    return max(1, int(count))


def summary(eq, actions, policy, combat=True):
    action = mechanism(eq)
    result = dict(action=action, label=ACTIONS[action], needs_cycle=eq.get('firearm', {}).get('needs_cycle', False),
                  jammed=eq.get('firearm', {}).get('jammed', False), policy=policy, modes=[])
    for key in AVAILABLE[action]:
        shot = dict(MODES[key], id=key)
        reason = ''
        try:
            ready(eq, dict(shot, mechanism=action))
            if combat and any(actions.get(c, 0) < 1 for c in shot['costs']):
                reason = '行动不足'
            if not combat:
                reason = '尚未进入战斗'
        except ValueError as exc:
            reason = str(exc)
        result['modes'].append(dict(shot, available=not reason, reason=reason,
                                    damage_dice=damage_dice(eq, {'per': 0}, 0, 0, shot, policy=VERSION)))
    return result
