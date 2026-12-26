"""Trusted local code extension point; loaded fresh, only between atomic events.

Claude Code may add handlers for actual acquired abilities here. Never invent an
ability on a character's behalf. A handler receives (judge, actor, payload), uses
judge.spend/numeric/fields/roll and writes only through judge.batch. It must not
send HTTP, write files directly or alter another event's receipt. Exceptions abort
the whole event. Expose an ability with web_abilities: [its_key] on the real card.
"""
API_VERSION = 1
ACTIONS = {}  # key: {label, target: 'unit'|'tile'|'self', cost, handler}
