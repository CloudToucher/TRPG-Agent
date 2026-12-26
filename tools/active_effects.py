"""Small battle-local modifiers. Content defines effects; rules read specific hooks.

Adding a modifier name does not implement a new mechanic: its rule still needs
an explicit reader. No character base stats are changed or later subtracted.
"""
import copy


def active(unit):
    return [effect for effect in unit.get('effects', {}).values()
            if effect['remaining'] > 0]


def put(unit, key, *, label, turns, modifiers, source, description='', icon='skill'):
    if type(turns) is not int or turns < 1:
        raise ValueError('持续时间必须为正整数个自身回合')
    if not isinstance(modifiers, dict) or any(type(v) not in (bool, int) for v in modifiers.values()):
        raise ValueError('效果修正必须是布尔值或整数')
    # Reapplying this content replaces its own effect; distinct sources can
    # choose distinct keys. Boolean hooks combine with OR, numeric hooks add.
    unit.setdefault('effects', {})[key] = dict(
        id=key, label=label, remaining=turns, modifiers=copy.deepcopy(modifiers),
        source=source, description=description, icon=icon)


def flag(unit, key):
    return any(effect['modifiers'].get(key) is True for effect in active(unit))


def bonus(unit, key):
    return sum(value for effect in active(unit)
               if type(value := effect['modifiers'].get(key)) is int)


def end_turn(unit):
    """Count this owner's turn, including the application turn, exactly once."""
    expired = []
    for key, effect in list(unit.get('effects', {}).items()):
        effect['remaining'] -= 1
        if effect['remaining'] <= 0:
            expired.append(effect['label'])
            del unit['effects'][key]
    if not unit.get('effects'):
        unit.pop('effects', None)
    return expired


def public(unit):
    """Owner-only display; callers must not share private modifiers or sources."""
    return [{key: copy.deepcopy(effect[key]) for key in
             ('id', 'label', 'remaining', 'description', 'icon')}
            for effect in active(unit)]
