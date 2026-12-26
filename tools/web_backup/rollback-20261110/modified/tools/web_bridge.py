#!/usr/bin/env python3
"""Local web/Claude Code bridge. Local authoritative rules, atomic saves and Claude Code extensions."""
from __future__ import annotations
import argparse
import copy
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import re
import secrets
import sys
from urllib.parse import urlparse

import dice_engine as dice
from web_store import Store, Batch, Conflict, digest, encode, safe_path, atomic_write
from web_model import card, public_card, change_inventory, parse_card
import web_rules as rules
import firearms
import ability_runtime
import active_effects

ROOT = Path(__file__).resolve().parent.parent
STATE = 'runtime/web/state.json'
TERMINAL = {'written', 'rejected', 'cancelled'}


def now():
    return datetime.now().astimezone().isoformat(timespec='seconds')


def ident(value):
    if not isinstance(value, str) or not re.fullmatch(r'[A-Za-z0-9_-]{8,80}', value):
        raise ValueError('事件ID须为8–80位字母、数字、下划线或横线')
    return value


def initial():
    return dict(schema=1, revision=0, viewer=None, scene='', narration='', mode='story',
                units={}, board=dict(cols=17, rows=13, terrain={}), combat=None,
                requests={}, events=[], receipts={}, handoff=None, rules={})


def read_state(batch):
    raw = batch.read(STATE)
    if raw is None:
        return initial()
    try:
        state = json.loads(raw)
        if state['schema'] != 1 or not isinstance(state['requests'], dict):
            raise ValueError('schema')
        return state
    except (ValueError, KeyError, TypeError) as exc:
        raise Conflict('网页存档损坏或版本不支持；保留原文件，请 DM 检查 runtime/web/state.json') from exc


def hydrate(batch, state, strict=False):
    for uid, unit in state['units'].items():
        current = card(batch, unit['path'])
        if current['id'] != uid:
            raise Conflict('角色ID改变，需由 DM 重新绑定场景')
        if strict and current['revision'] != unit['revision']:
            raise Conflict(f'角色卡 {uid} 已被外部修改；请 context 后用 sync 裁决确认同步')
        unit.update(current)


def alive(unit):
    return not unit.get('removed') and unit['stats'].get('hp', 0) > 0


def fresh_actions(unit):
    if not alive(unit):
        return dict(main=0, sub=0, reaction=0, movement=0, move_started=False)
    return dict(main=0 if '眩晕' in rules.status_names(unit) else 1,
                sub=1, reaction=1, movement=rules.speed(unit), move_started=False)


def save(batch, state):
    state['revision'] += 1
    state['updated_at'] = now()
    batch.write(STATE, encode(state))


def snapshot(root, viewer=None):
    store = Store(root)
    with store.locked():
        batch = Batch(store)
        state = read_state(batch)
        player = viewer or state['viewer']
        notices = []
        for uid, unit in state['units'].items():
            try:
                current = card(batch, unit['path'])
                if unit['revision'] != current['revision']:
                    notices.append(f'{unit["name"]}的角色卡已变化；正式行动等待 DM 同步')
                unit.update(current)
            except (ValueError, OSError):
                notices.append('场景中有角色文件不可读取，请 DM 检查；未采用过期数据结算')
        if not player or player not in state['units']:
            notices.append('尚未绑定玩家角色。请在 Claude Code 创建或恢复运行态角色，再用 scene 裁决绑定。')
        pending = [r for r in state['requests'].values() if r['viewer'] == player]
        public = dict(schema=1, revision=state['revision'], viewer=player,
                      scope=digest((str(Path(root).resolve())+'|'+str(player)).encode())[:20],
                      scene=state['scene'], narration=state['narration'], mode=state['mode'],
                      board=state['board'], combat=state['combat'], notices=notices,
                      units={u: public_card(v, u == player) for u, v in state['units'].items()},
                      requests=pending, events=state['events'][-100:], handoff=state['handoff'])
        public['movement'], public['targets'] = {}, {}
        combat = state['combat']
        if state['mode'] == 'combat' and combat and combat['order'][combat['cursor']] == player:
            public['movement'] = rules.movement(state['board'], state['units'], player)
            for kind in ('melee', 'pistol', 'rifle', 'throw', 'construct'):
                public['targets'][kind] = {}
                for target in state['units']:
                    try:
                        public['targets'][kind][target] = rules.attack_geometry(state['board'], state['units'], player, target, kind)
                    except ValueError:
                        pass
        return public


def submit(root, data, viewer=None):
    store = Store(root)
    with store.locked():
        batch = Batch(store)
        state = read_state(batch)
        player = viewer or state['viewer']
        request_id = ident(data.get('id'))
        kind = data.get('kind')
        if kind not in ('action', 'item', 'free', 'cancel'):
            raise ValueError('请求类型无效')
        content = {k: data.get(k) for k in ('id', 'kind', 'text', 'payload', 'card_revision', 'combat_id', 'turn')}
        signature = digest(encode(content))
        previous = state['requests'].get(request_id)
        if previous:
            if previous['signature'] != signature or previous['viewer'] != player:
                raise Conflict('同一ID的内容或身份发生变化')
            return previous
        if not isinstance(data.get('text'), str) or not 1 <= len(data['text'].strip()) <= 4000:
            raise ValueError('请输入1–4000字的行动或请求')
        if kind in ('action', 'item'):
            if player not in state['units'] or state['units'][player]['type'] != 'player':
                raise ValueError('尚未绑定可操控玩家角色')
            unit = card(batch, state['units'][player]['path'])
            if unit['revision'] != data.get('card_revision'):
                raise Conflict('角色卡已变化，请重新检查后提交')
        if kind == 'action':
            combat = state['combat']
            if state['mode'] != 'combat' or not combat or combat['id'] != data.get('combat_id'):
                raise Conflict('战斗已变化，请重新确认行动')
            if combat['turn'] != data.get('turn') or combat['order'][combat['cursor']] != player:
                raise Conflict('当前不是你的这个回合')
            if any(r['viewer'] == player and r['kind'] == 'action' and r['status'] not in TERMINAL for r in state['requests'].values()):
                raise Conflict('已有待裁决行动；可向 DM 申请取消或延后')
        if kind == 'item':
            payload = data.get('payload') or {}
            item = next((i for i in unit['inventory'] if i['item_id'] == payload.get('item_id')), None)
            count = payload.get('quantity')
            if not item or type(count) is not int or not 1 <= count <= item['quantity']:
                raise ValueError('物品数量不足或已变化')
            if any(r['viewer'] == player and r['kind'] == 'item' and r['status'] not in TERMINAL
                   and (r.get('payload') or {}).get('item_id') == item['item_id'] for r in state['requests'].values()):
                raise Conflict('这个物品已有待裁决申请')
        request = dict(**content, viewer=player, status='waiting_dm', signature=signature,
                       created_at=now(), submitted_revision=state['revision'])
        state['requests'][request_id] = request
        batch.write(f'runtime/web/inbox/{request_id}.json', encode(request))
        save(batch, state)
        batch.commit()
        return request


def pause(root, data):
    """Transport control only. Never changes the turn or consumes game resources."""
    store = Store(root)
    with store.locked():
        batch = Batch(store)
        state = read_state(batch)
        c = state['combat']
        if state['mode'] != 'combat' or not c or data.get('combat_id') != c['id']:
            raise Conflict('没有对应的进行中战斗')
        control_id = ident(data.get('id'))
        signature = digest(encode(data))
        old = state['receipts'].get(control_id)
        if old:
            if old['signature'] != signature:
                raise Conflict('暂停请求ID已用于其他内容')
            return old
        if data.get('paused') not in (True, False):
            raise ValueError('暂停值无效')
        c['paused'] = data['paused']
        receipt = dict(id=control_id, signature=signature, status='written', paused=c['paused'])
        state['receipts'][control_id] = receipt
        state['events'].append(dict(id=control_id, at=now(), action='pause',
                                    narration='NPC行动已暂停，可回 Claude Code 对话。' if c['paused'] else 'NPC 将从已保存的位置继续行动。', rolls=[]))
        save(batch, state)
        batch.commit()
        return receipt


class Adjudication:
    def __init__(self, batch, state, event):
        self.batch, self.s, self.e = batch, state, event
        self.rolls, self.details = [], []

    def roll(self, count, label, dn=None, policy='sum'):
        expr = f'{max(1, int(count))}d8' + (f' vs DN{dn}' if dn is not None else '') + f' | {label}'
        result = dice.roll_from_pool(expr)
        if policy == 'lowest':
            result['evaluated_total'] = min(result['rolls'])
        else:
            result['evaluated_total'] = result['total']
        result['policy'] = policy
        self.rolls.append(result)
        return result

    def numeric(self, uid, changes):
        unit = self.s['units'][uid]
        text, results = dice.stat_changes(self.batch.text(unit['path']), changes)
        self.batch.write(unit['path'], text)
        unit.update(card(self.batch, unit['path']))
        self.details.extend(dict(entity=uid, **r) for r in results)

    def fields(self, uid, changes):
        unit = self.s['units'][uid]
        def merge(existing, incoming):
            if isinstance(existing,dict) and isinstance(incoming,dict):
                result=copy.deepcopy(existing)
                for k,v in incoming.items(): result[k]=merge(result.get(k),v)
                return result
            return incoming
        fm=parse_card(self.batch.text(unit['path']))
        changes={field:merge(dice._get_nested(fm,field),value) for field,value in changes.items()}
        self.batch.write(unit['path'], dice.patch_fields(self.batch.text(unit['path']), changes))
        unit.update(card(self.batch, unit['path']))

    def current(self, actor):
        c = self.s['combat']
        if self.s['mode'] != 'combat' or not c or actor != c['order'][c['cursor']]:
            raise ValueError('不属于当前行动单位')
        unit = self.s['units'][actor]
        if unit['type'] != 'player' and c['paused']:
            raise Conflict('NPC行动已暂停；先由网页继续，游标未前进')
        if not alive(unit):
            raise ValueError('当前单位失去行动能力；请 DM 用 advance 明确推进')
        return unit

    def spend(self, unit, cost):
        if cost == 'free':
            return
        if cost not in ('main', 'sub', 'reaction') or unit['actions'].get(cost, 0) < 1:
            raise ValueError('行动次数不足')
        unit['actions'][cost] -= 1
        if cost == 'sub' and not unit['actions']['move_started']:
            unit['actions']['movement'] = 0

    def policy(self, unit, skill):
        if unit.get('skills', {}).get(skill, 0) == 0:
            policy = self.s['rules'].get('untrained')
            if policy not in ('sum', 'lowest'):
                raise ValueError('未受训取低/总和规则冲突；请 DM 在 scene.rules.untrained 显式裁定')
            return policy
        return 'sum'

    def register(self, specs):
        registered = {}
        for spec in specs:
            u = card(self.batch, spec['path'])
            if u['id'] in registered:
                raise ValueError('实体ID重复')
            if spec['type'] not in ('player', 'npc', 'enemy') or spec['side'] not in ('party', 'enemy', 'neutral'):
                raise ValueError('角色阵营或控制类型无效')
            u.update({k: spec[k] for k in ('type', 'side')})
            u.update(position=list(rules.pos(spec.get('position', [0, 0]))),
                     disclose=spec.get('disclose', []), known_info=spec.get('known_info', ''),
                     group=spec.get('group'), speed=spec.get('speed', 3), removed=spec.get('removed', False))
            if type(u['speed']) is not int or not 0 <= u['speed'] <= 12:
                raise ValueError('移动力无效')
            registered[u['id']] = u
        return registered

    def positions(self):
        valid, occupied = rules.cells(self.s['board']), set()
        for u in self.s['units'].values():
            p = rules.pos(u['position'])
            if p not in valid or (not u.get('removed') and p in occupied):
                raise ValueError('单位坐标超出地图或重叠')
            if not u.get('removed'):
                occupied.add(p)

    def execute(self):
        s, e = self.s, self.e
        action = e['action']
        if action == 'scene':
            if s['mode'] == 'combat':
                raise ValueError('必须先结算战斗才能重新绑定场景')
            s['units'] = self.register(e['units'])
            s['viewer'] = e.get('viewer')
            if s['viewer'] is not None and (s['viewer'] not in s['units'] or s['units'][s['viewer']]['type'] != 'player'):
                raise ValueError('viewer 必须是场景中的玩家角色')
            s['board'] = e.get('board', dict(cols=17, rows=13, terrain={}))
            rules.validate_board(s['board'])
            self.positions()
            s['scene'], s['rules'] = e['scene'], dict(e.get('rules', {}))
            s['rules'].setdefault('firearms', firearms.VERSION)
            if s['rules']['firearms'] not in (firearms.VERSION, 'legacy'):
                raise ValueError('未知枪械伤害规则版本')
            s['combat'], s['handoff'] = None, None
        elif action == 'start':
            if s['mode'] == 'combat':
                raise ValueError('已有进行中的战斗')
            if len({u['side'] for u in s['units'].values() if alive(u)}) < 2:
                raise ValueError('需至少两个仍可行动的阵营；不会复活现存敌人')
            self.positions()
            groups, ordering = {}, []
            for uid, u in s['units'].items():
                if not alive(u):
                    continue
                group = u.get('group') if u['type'] == 'enemy' else None
                group_key = (group, u['tier']) if group else (uid,)
                if group_key not in groups:
                    count = u['stats']['agi'] + max(0, u['skills'].get('evade', 0)-1) + e.get('initiative_context', {}).get(uid, 0)
                    groups[group_key] = self.roll(count, f'{uid} 先攻')['total']
                u['initiative'] = groups[group_key]
                u['actions'] = fresh_actions(u)
                ordering.append(uid)
            # A monster group is one initiative entry. Preserve declared member order.
            members_by_key = {}
            for uid in ordering:
                u = s['units'][uid]
                k = (u['group'], u['tier']) if u['type']=='enemy' and u.get('group') else (uid,)
                members_by_key.setdefault(k, []).append(uid)
            member_lists = {members[0]: members for members in members_by_key.values()}
            ordering = list(member_lists)
            # Random tie rolls are persisted alongside initiative, never browser random.
            ties = {}
            for uid in ordering:
                u = s['units'][uid]
                k = (u['initiative'], u['type'] == 'player', u['stats']['agi'] if u['type'] == 'player' else 0)
                ties.setdefault(k, []).append(uid)
            tie_values = {uid: () for uid in ordering}
            for same in ties.values():
                if len(same) > 1:
                    unresolved = [same]
                    rounds = 0
                    while unresolved:
                        rounds += 1
                        if rounds > 100:
                            raise ValueError('先攻重复同值异常，未写入战斗，请检查骰子工具')
                        group = unresolved.pop()
                        buckets = {}
                        for uid in group:
                            tie_values[uid] += (self.roll(1, f'{uid} 先攻同值排序')['total'],)
                            buckets.setdefault(tie_values[uid], []).append(uid)
                        unresolved.extend(v for v in buckets.values() if len(v)>1)
            ordering.sort(key=lambda uid: (s['units'][uid]['initiative'], s['units'][uid]['type']=='player',
                          s['units'][uid]['stats']['agi'] if s['units'][uid]['type']=='player' else 0, tie_values[uid]), reverse=True)
            grouped = [member for uid in ordering for member in member_lists[uid]]
            s['combat'] = dict(id=e['id'], order=grouped, cursor=0, round=1, turn=1,
                               paused=True, pending_effects=[], attackers={},zones=[])
            s['mode'], s['handoff'] = 'combat', None
        elif action == 'sync':
            hydrate(self.batch, s)
        elif action == 'reply':
            pass
        elif action == 'roll':
            if s['mode']=='combat' and s['combat']['paused'] and e.get('actor') and s['units'][e['actor']]['type'] != 'player':
                raise Conflict('NPC暂停期间不能投行动骰')
            if not re.fullmatch(r'[0-9+()\-\s]+d8(?:\s+vs\s+DN\d+)?(?:\s*\|.*)?', e['expr']):
                raise ValueError('桥接骰式使用已换算的整数 d8；实体值请从 context 读取')
            self.rolls.append(dice.roll_from_pool(e['expr']))
        elif action == 'move':
            u = self.current(e['actor'])
            route = rules.movement(s['board'], s['units'], e['actor'], e['destination'])
            if route['warnings'] and not e.get('resolved_warnings'):
                raise ValueError('路径涉及尚未自动执行的检定或效果；DM须先裁决并填写 resolved_warnings')
            base, extra = rules.move_budget(u)
            if 'sub' in route['costs']: self.spend(u, 'sub')
            if route['use_main']:
                self.spend(u, 'main'); base += extra
            u['actions'].update(movement=base, move_started=True)
            u['actions']['movement'] -= route['cost']
            u['position'] = list(rules.pos(e['destination']))
            self.details.append(route)
        elif action == 'attack':
            self.attack()
        elif action == 'sprint':
            u = self.current(e['actor'])
            if not rules.speed(u): raise ValueError('当前状态无法移动或冲刺')
            self.spend(u, 'main')
            u['actions']['movement'] += rules.speed(u)
            if u['actions']['sub'] == 0:
                u['actions']['move_started'] = True
        elif action == 'stand':
            u = self.current(e['actor'])
            if '跌倒' not in rules.status_names(u):
                raise ValueError('单位没有跌倒')
            self.spend(u, 'sub')
            self.fields(e['actor'], {'web_status': [v for v in u['status'] if (v if isinstance(v,str) else v.get('name')) != '跌倒']})
            u['actions'].update(movement=1, move_started=True)
        elif action == 'convert':
            u = self.current(e['actor'])
            self.spend(u, 'main')
            u['actions']['sub'] += 1
        elif action == 'reload':
            u = self.current(e['actor'])
            ammo = firearms.magazine(u['equipment'], e['magazine'])
            mags = ammo.get('magazines')
            if not isinstance(mags, list):
                raise ValueError('请 DM 先将备用弹匣扩展为 magazines:[剩余弹数,...]，不能假定每个弹匣都是满的')
            index = e['magazine']
            if type(index) is not int or not 0 <= index < len(mags) or mags[index] <= 0:
                raise ValueError('所选弹匣无弹药')
            cost = e.get('cost', 'sub')
            if cost not in ('sub', 'main'):
                raise ValueError('换弹须消耗主或副行动')
            self.spend(u, cost)
            new_mags = list(mags)
            next_ammo, new_mags[index] = new_mags[index], ammo['current_mag']
            new_ammo = dict(ammo, current_mag=next_ammo, magazines=new_mags, spare_mags=len(new_mags))
            self.fields(e['actor'], {'equipment.ammo': new_ammo})
        elif action in ('advance', 'end_turn'):
            self.end_turn(action == 'advance')
        elif action == 'patch':
            self.patch()
        elif action == 'item':
            self.item()
        elif action == 'end':
            if s['mode'] != 'combat':
                raise ValueError('没有进行中的战斗')
            if s['combat']['pending_effects']:
                raise ValueError('仍有待裁决效果，先用 patch 结清')
            if e.get('outcome') not in ('victory', 'retreat', 'defeat', 'dm_end'):
                raise ValueError('必须由 DM 指定战斗结束方式')
            if e['outcome']=='victory' and any(alive(u) and u['side']=='enemy' for u in s['units'].values()):
                raise ValueError('仍有可行动敌人；投降/逃跑需先由 DM 标记 removed')
            s['mode'] = 'story'
            for unit in s['units'].values():
                unit.pop('summon', None)
                unit.pop('effects', None)
            s['combat']['ended_at'] = now()
            s['handoff'] = dict(event=e['id'], battle=s['combat']['id'], outcome=e['outcome'],
                                 text=e['narration'], status='awaiting_dm_story')
            self.batch.write(f'runtime/web/handoffs/{s["combat"]["id"]}.json', encode(dict(
                **s['handoff'], units=s['units'], requests=[r for r in s['requests'].values() if r['status'] not in TERMINAL])))
            self.batch.append('logs/session/web_story.md', f'\n## 战斗交回剧情 · {e["id"]}\n{e["narration"]}\n')
        elif action == 'story':
            if s['mode'] != 'story':
                raise ValueError('仍处于战斗')
            if s['handoff']:
                s['handoff']['status'] = 'acknowledged'
            self.batch.append('logs/session/web_story.md', f'\n## {e["id"]}\n{e["narration"]}\n')
        else:
            raise ValueError('未知裁决类型')
        s['narration'] = e['narration']

    def attack(self):
        s, e = self.s, self.e
        uid, target = e['actor'], e['target']
        a = self.current(uid)
        held = ability_runtime.effective_equipment(a)
        b = s['units'][target]
        kind = e.get('kind', 'melee')
        if kind not in ('melee', 'pistol', 'rifle'):
            raise ValueError('投掷/构式请使用 roll + patch 明确裁决范围与特殊效果')
        g = rules.attack_geometry(s['board'], s['units'], uid, target, kind)
        skill, attribute = ('melee', 'str') if kind == 'melee' else ('shoot', 'per')
        defense = e.get('defense')
        if defense not in ('evade', 'tank', 'block'):
            raise ValueError('DM须确认防御方的防御选择')
        if b['type'] == 'player' and not e.get('defense_confirmed'):
            raise ValueError('玩家防御选择需要先在对话或网页请求中确认')
        if defense == 'block' and (not e.get('block_rule') or 'block_reduction' not in e):
            raise ValueError('格挡减免差值未精确定义，需 DM 明确 block_rule / block_reduction')
        attack_policy = self.policy(a, skill)
        defense_policy = self.policy(b, defense) if defense in ('evade', 'block') else 'sum'
        if kind != 'melee':
            shot = firearms.mode(held, e)
            firearms.ready(held, shot)
            spent = shot['rounds']
        if defense == 'block' and b['equipment'].get('weapon') in (None, '', '无') and not b['equipment'].get('shield'):
            raise ValueError('格挡需要武器或盾')
        self.spend(a, 'main')
        if kind != 'melee':
            if 'sub' in shot['costs']: self.spend(a, 'sub')
            self.numeric(uid, {'equipment.ammo.current_mag': -spent})
            if shot['mechanism'] == 'bolt':
                self.fields(uid, {'equipment': {'firearm': {'needs_cycle': True}}})
            self.details.append(dict(fire_mode=shot['id'], rounds=spent, costs=shot['costs'],
                                     damage_policy=s['rules'].get('firearms', 'legacy')))
        ratio = a['stats']['hp']/max(1, a['stats']['hp_max'])
        wound = 2 if ratio < .25 else 1 if ratio < .5 else 0
        bonus = max(0, a['skills'].get(skill,0)-1)
        high_hit = int(g['high'] and kind != 'melee')
        count = a['stats'][attribute]+bonus+e.get('attack_context',0)-wound-g['range_penalty']+high_hit+(shot['hit'] if kind != 'melee' else 0)
        count += active_effects.bonus(a, 'attack_dice')
        count += int(kind!='melee' and '跌倒' in rules.status_names(b))
        count -= int('武器冲击' in rules.status_names(a))
        if kind != 'melee' and attack_policy == 'lowest' and s['rules'].get('firearms') == firearms.VERSION:
            # Rule 01's untrained restriction applies to attribute dice. Taking
            # the minimum of bonus dice made burst/high ground lower accuracy.
            attack = dict(self.roll(a['stats'][attribute], f'{uid}→{target} 未受训属性', policy='lowest'))
            modifier = count-a['stats'][attribute]
            if modifier:
                context_roll = self.roll(abs(modifier), f'{uid}→{target} 命中情境（{"加" if modifier>0 else "减"}）')
                attack['evaluated_total'] += context_roll['total'] * (1 if modifier>0 else -1)
                if modifier>0:
                    attack['crits_count'] += context_roll['crits_count']
                    attack['fumbles_count'] += context_roll['fumbles_count']
        else:
            attack = self.roll(count, f'{uid}→{target} 命中', policy=attack_policy)
        if defense == 'tank':
            defended = b['stats']['con']+ability_runtime.armor_of(b)*4.5
            defend_roll = None
        else:
            attr = 'agi' if defense=='evade' else 'str'
            count = b['stats'][attr]+max(0,b['skills'].get(defense,0)-1)+e.get('defense_context',0)
            count += g['cover'] if defense=='evade' else 0
            count += active_effects.bonus(b, 'evade_dice') if defense=='evade' else 0
            if '跌倒' in rules.status_names(b) and kind=='melee': count -= 1
            if '锁定' in rules.status_names(b): count -= 2
            # Guard bonuses must improve even an untrained lowest-die defense.
            guard_bonus = e.get('defense_context', 0) if b.get('guarding') and defense=='evade' else 0
            if defense_policy == 'lowest' and guard_bonus > 0:
                defend_roll = dict(self.roll(count-guard_bonus, f'{target} {defense}', policy=defense_policy))
                guard_roll = self.roll(guard_bonus, f'{target} 防御姿态')
                defend_roll['evaluated_total'] += guard_roll['total']
            else:
                defend_roll = self.roll(count, f'{target} {defense}', policy=defense_policy)
            defended = defend_roll['evaluated_total']+g['rubble_dn']
        hit = attack['evaluated_total'] > defended and attack['fumbles_count'] < 2
        critical = hit and attack['crits_count'] >= 2
        damage = 0
        if hit:
            attackers = s['combat']['attackers'].setdefault(target, [])
            if uid not in attackers: attackers.append(uid)
            surround = min(3,len(attackers)-1) if g['surround_positions'] >= 3 else 0
            if kind == 'melee':
                fixed = a.get('combat_rules',{}).get('melee_damage_dice')
                if fixed is not None:
                    if type(fixed) is not int or fixed < 1:
                        raise ValueError('角色固定近战伤害骰必须为正整数')
                    count = max(1,fixed-ability_runtime.armor_of(b))
                else:
                    count = held.get('base_dmg',1)+a['stats'][attribute]+bonus+e.get('damage_context',0)-ability_runtime.armor_of(b)-wound
                    count += int(g['high'])+surround
            else:
                count = firearms.damage_dice(held, a['stats'], bonus, ability_runtime.armor_of(b),
                                             shot, critical, s['rules'].get('firearms','legacy'),
                                             e.get('damage_context',0)+active_effects.bonus(a, 'firearm_damage_dice'), wound)
            damage = self.roll(count, f'{uid}→{target} 伤害')['total']
            if defense=='block': damage = max(0, damage-max(0,e['block_reduction']))
            self.numeric(target, {'hp': -damage})
        pending = s['combat']['pending_effects']
        if critical:
            pending.append(dict(event=e['id'], type='attack_critical', actor=uid, target=target,
                                note='DM确认击倒/武器冲击/要害减速；本次伤害未翻倍'))
        if attack['fumbles_count'] >= 2:
            pending.append(dict(event=e['id'], type='fumble', actor=uid, note='DM裁定负面效果'))
        if defend_roll and defend_roll['crits_count'] >= 2 and defended >= attack['evaluated_total']:
            pending.append(dict(event=e['id'], type='defense_critical', actor=target, target=uid,
                                note='DM处理绊倒/武器脱手'))
        if e.get('infection_risk') and hit:
            pending.append(dict(event=e['id'], type='infection', actor=target, note='DM以全局d8裁定感染检定和污染'))
        self.details.append(dict(hit=hit, damage=damage, attack=attack['evaluated_total'], defense=defended, geometry=g))
        if kind != 'melee':
            e['narration'] = f"{a['name']} · {shot['label']} → {b['name']}；消耗 {spent} 发，检定 {attack['evaluated_total']} / 防御 {defended}，" + (f'命中，伤害 {damage}' if hit else '未命中')

    def patch(self):
        s, e = self.s, self.e
        c = s['combat'] if s['mode']=='combat' else None
        if c and c['paused'] and e.get('actor') and s['units'][e['actor']]['type']!='player':
            raise Conflict('NPC暂停期间不能执行其行动 patch')
        for uid, changes in e.get('numbers', {}).items():
            self.numeric(uid, changes)
        for uid, changes in e.get('fields', {}).items():
            if any(k not in ('web_status','equipment','equipment.ammo','equipment.weapon','equipment.sidearm') for k in changes):
                raise ValueError('fields 只修改明确的状态/装备字段')
            self.fields(uid, changes)
        for uid, changes in e.get('units', {}).items():
            if any(k not in ('position','removed','disclose','known_info','speed') for k in changes):
                raise ValueError('不允许直接覆盖单位数据或行动次数')
            s['units'][uid].update(changes)
        if 'terrain' in e:
            s['board']['terrain'].update(e['terrain'])
            rules.validate_board(s['board'])
        if e.get('reinforcements'):
            new = self.register(e['reinforcements'])
            if set(new) & set(s['units']): raise ValueError('增援ID已存在')
            for uid, u in new.items():
                s['units'][uid] = u
                if c and alive(u):
                    u['initiative'] = self.roll(u['stats']['agi']+max(0,u['skills'].get('evade',0)-1), f'{uid} 增援先攻')['total']
                    u['actions'] = fresh_actions(u)
                    c['order'].append(uid)  # DM explicit arrival at end; no cursor displacement.
        if e.get('cost'):
            self.spend(self.current(e['actor']), e['cost'])
        if c and e.get('resolve_effects'):
            resolved = set(e['resolve_effects'])
            c['pending_effects'] = [p for p in c['pending_effects'] if p['event'] not in resolved]
        for edit in e.get('markdown', []):
            rel = edit['path']
            if not (rel.startswith('characters/active/') or rel.startswith('assets/active_enemies/') or rel.startswith('scenes/')) or not rel.endswith('.md'):
                raise ValueError('Markdown补丁仅限角色/敌人/场景文件')
            old = self.batch.read(rel)
            if digest(old) != edit['sha256']: raise Conflict('Markdown文件版本冲突')
            text = old.decode('utf-8-sig')
            if not edit['find'] or text.count(edit['find']) != 1: raise ValueError('文本补丁必须唯一匹配')
            self.batch.write(rel, text.replace(edit['find'], edit['replace'], 1))
        hydrate(self.batch,s)
        self.positions()

    def item(self):
        s, e = self.s, self.e
        uid = e['actor']
        u = s['units'][uid]
        request = s['requests'].get(e.get('request_id'))
        if request and (request['viewer'] != uid or request['kind'] != 'item'):
            raise ValueError('物品裁决必须关联该角色的物品申请')
        if request:
            requested = request.get('payload') or {}
            if requested.get('item_id') != e['item_id'] or abs(e.get('delta',0)) > requested.get('quantity',0):
                raise ValueError('物品裁决超出该申请的物品或数量；请重新确认')
        if e.get('cost') and s['mode']=='combat': self.spend(self.current(uid), e['cost'])
        delta = e.get('delta',0)
        if type(delta) is not int: raise ValueError('物品变动数量必须为整数')
        text = change_inventory(self.batch.text(u['path']), e['item_id'], delta)
        self.batch.write(u['path'], text)
        u.update(card(self.batch,u['path']))
        if e.get('transfer'):
            dest = e['transfer']
            if delta >= 0: raise ValueError('交易源物品须减少')
            target = s['units'][dest['actor']]
            self.batch.write(target['path'], change_inventory(self.batch.text(target['path']),dest['item_id'],-delta))
            target.update(card(self.batch,target['path']))
        if e.get('numbers'): self.numeric(uid,e['numbers'])
        if e.get('equipment'): self.fields(uid,{'equipment':e['equipment']})

    def fire_damage(self, unit, count, phase):
        damage = self.roll(count, unit['name'] + (' 进入火区灼伤' if phase == 'enter' else ' 火区回合末灼伤'))['total']
        self.numeric(unit['id'], {'hp': -damage})
        self.details.append(dict(environment_hits=[dict(target=unit['id'], target_name=unit['name'],
            damage=damage, effect='fire', phase=phase, position=list(unit['position']))]))

    def end_turn(self, advance):
        s, e, c = self.s, self.e, self.s['combat']
        if s['mode']!='combat' or not c: raise ValueError('没有进行中的战斗')
        uid = c['order'][c['cursor']]
        if e['actor'] != uid: raise ValueError('不是当前单位')
        if s['units'][uid]['type']!='player' and c['paused']: raise Conflict('NPC行动已暂停')
        if not advance: self.current(uid)
        if c['pending_effects']: raise ValueError('请先裁决待处理效果，再推进回合')
        u = s['units'][uid]
        expired = active_effects.end_turn(u)
        if expired:
            self.details.append(dict(effects_expired=expired, entity=uid))
            e['narration'] += '；'+ '、'.join(expired)+'结束'
        summon = u.get('summon')
        if summon and c['turn'] > summon['created_turn']:
            summon['remaining'] -= 1
            if summon['remaining'] <= 0:
                u.pop('summon')
        # End-of-turn effects are resolved in one event with the cursor advance.
        names = rules.status_names(u)
        if names & {'中毒','自定义'} and not e.get('special_effects_resolved'):
            raise ValueError('持续效果需 DM 先以全局 d8 裁定')
        if any(isinstance(v,dict) and 'remaining' in v for v in u['status']) and not e.get('durations_resolved'):
            raise ValueError('限时状态在轮末由 DM patch 减时/结束，须先确认 durations_resolved')
        kind = rules.terrain(s['board'],u['position'])['type']
        count = (2 if '燃烧' in names else 0)+(1 if '出血' in names else 0)+(1 if kind == 'danger' else 0)
        if count: self.numeric(uid,{'hp':-self.roll(count,f'{uid} 回合末持续伤害')['total']})
        if alive(u) and ability_runtime.in_fire(s, u['position']):
            self.fire_damage(u, 1, 'end_turn')
        if u['stats']['hp']<=0 and u['stats']['hp']>-2*u['stats']['con']:
            dying = self.roll(u['stats']['con'],f'{uid} 濒死',12)
            if dying['total']<12: self.numeric(uid,{'hp':-1})
        c['cursor'] += 1
        c['turn'] += 1
        if c['cursor'] >= len(c['order']):
            c['cursor'], c['round'] = 0, c['round']+1
            c['attackers'] = {}
        next_unit = s['units'][c['order'][c['cursor']]]
        next_unit['actions'] = fresh_actions(next_unit)
        # Never skip a dead/retreated NPC silently; DM advances the exact cursor.
        if not alive(next_unit):
            self.details.append(dict(note='下一单位失去行动能力；等待DM advance确认，不会自动跳过'))


def apply_event(root, event):
    store = Store(root)
    event_id = ident(event.get('id'))
    signature = digest(encode(event))
    with store.locked():
        batch = Batch(store)
        state = read_state(batch)
        return apply_locked(batch, state, event)


def apply_locked(batch, state, event, judge_class=Adjudication):
    event = copy.deepcopy(event)  # Narration/results must not mutate a caller's retry envelope.
    event_id = ident(event.get("id"))
    signature = digest(encode(event))
    old = state['receipts'].get(event_id)
    if old:
        if old['signature'] != signature: raise Conflict('裁决ID已用于其他内容')
        return old
    if event.get('expected_revision') != state['revision']:
        raise Conflict(f'网页版本冲突：当前 revision={state["revision"]}；请 context 后重新裁决')
    if not event.get('reason') or not isinstance(event.get('narration'),str):
        raise ValueError('裁决需要 reason（DM内部理由）与 narration（玩家可见叙述）')
    request = state['requests'].get(event.get('request_id'))
    if event.get('request_id') and not request: raise ValueError('没有对应的请求')
    if request and request['status'] in TERMINAL: raise Conflict('请求已结案，不能重复消费')
    if request and event['action'] not in ('reply', 'patch'):
        if event.get('actor') != request['viewer']: raise ValueError('裁决角色与请求不匹配')
        if request.get('card_revision') and state['units'][request['viewer']]['revision'] != request['card_revision'] and not event.get('revalidate_request'):
            raise Conflict('申请提交后角色卡变化；DM须重读并明确 revalidate_request，或用reply驳回后重新提交')
        if request['kind']=='action' and (not state['combat'] or request['combat_id']!=state['combat']['id'] or request['turn']!=state['combat']['turn']):
            raise Conflict('申请对应的战斗或回合已变化')
    if event['action'] not in ('scene','reply'):
        hydrate(batch,state,strict=event['action'] != 'sync')
    judge = judge_class(batch,state,event)
    event_round = (state.get('combat') or {}).get('round')
    event_turn = (state.get('combat') or {}).get('turn')
    if event.get('decision') in ('rejected','cancelled'):
        if not request or event['action']!='reply': raise ValueError('驳回/取消只适用于 reply 请求')
    else:
        judge.execute()
    for unit in state['units'].values():
        if state['mode'] != 'combat' or not alive(unit):
            unit.pop('summon', None)
            unit.pop('effects', None)
    receipt = dict(id=event_id, signature=signature, status='written', at=now(),
                   action=event['action'], narration=event['narration'], rolls=judge.rolls,
                   details=judge.details)
    if event.get('_input_signature'):
        receipt['input_signature'] = event['_input_signature']
    if request:
        request.update(status=event.get('decision','written'), reply=event['narration'], event_id=event_id)
        if request['status'] not in TERMINAL: raise ValueError('请求裁决状态无效')
        batch.write(f'runtime/web/inbox/{request["id"]}.json',encode(request))
    state['receipts'][event_id] = receipt
    # Publish narration and dice only. Internal reasons, card paths and patches stay local to DM.
    published={k:receipt[k] for k in ('id','at','action','narration','rolls')}
    published.update(round=event_round, turn=event_turn)
    for detail in judge.details:
        if detail.get('environment_hits'):
            published.setdefault('environment_hits',[]).extend(copy.deepcopy(detail['environment_hits']))
        for field in ('damage','hit','defense','costs','undo_of','intended_destination','intended_path','expected_cost','stopped','cost'):
            if field in detail: published[field] = detail[field]
        if 'ability' in detail or 'zone_expired' in detail or 'throwable' in detail:
            for field in ('ability','ability_label','throwable','animation','trajectory','hits','targets','cells','center','duration_rounds','zone_id','zone_expired','effect','cost','sp','uncertain_by_viewer','distance','scatter','armed','pulled','teleport','summoned'):
                if field in detail: published[field]=detail[field]
    for k in ('actor','target','kind','fire_mode','defense'):
        if k in event: published[k]=event[k]
    path=next((d['path'] for d in judge.details if 'path' in d),None)
    if path: published['path']=path
    if hasattr(judge,'event_visibility'): published['visibility']=judge.event_visibility
    state['events'].append(published)
    batch.write(f'runtime/web/receipts/{event_id}.json',encode(dict(event=event,receipt=receipt)))
    line = f'\n## {event_id} · {now()} · {event["action"]}\n{event["narration"]}\n'
    for roll in judge.rolls: line += f'\n- {roll["label"]}: {roll["expr_resolved"]}；{roll["breakdown"]}\n'
    battle = state['combat']['id'] if state['combat'] else 'story'
    batch.append(f'logs/combat/web_{battle}.md',line)
    batch.append('logs/system/web_events.md',line+'\nDM理由：'+event['reason']+'\n'+json.dumps(judge.details,ensure_ascii=False)+'\n')
    if state['mode']=='story':
        batch.write('saves/save_web_current.md',f'# 网页叙事检查点\n\n裁决：{event_id}\n场景：{state["scene"]}\n\n{state["narration"]}\n\n完整状态：runtime/web/state.json\n')
    save(batch,state)
    batch.commit()
    return receipt


def mark_failure(root,event,error):
    """Only non-committed failures. A durable journal is recovered, never replaced."""
    if safe_path(root,'runtime/web/transaction.json').exists(): return
    store = Store(root)
    with store.locked():
        batch=Batch(store); state=read_state(batch)
        request=state['requests'].get(event.get('request_id'))
        if request and request['status'] not in TERMINAL:
            request.update(status='write_failed',reply='裁决未写入，请回 Claude Code 检查版本或文件错误。')
            batch.write(f'runtime/web/inbox/{request["id"]}.json',encode(request))
            save(batch,state); batch.commit()


def serve(root,port,viewer):
    token=secrets.token_urlsafe(24)
    import mimetypes, threading
    import dynamic_game
    web_root=ROOT/'web-client'
    stop=threading.Event()
    def npc_loop():
        while not stop.wait(1.2):
            try: dynamic_game.npc_step(root)
            except Exception as exc: print('NPC暂停/存档检查: '+str(exc), file=sys.stderr, flush=True)
    threading.Thread(target=npc_loop,daemon=True).start()
    class Handler(BaseHTTPRequestHandler):
        def log_message(self,*args): pass
        def send(self,status,body,ctype='application/json; charset=utf-8'):
            data=encode(body) if isinstance(body,(dict,list)) else body
            self.send_response(status)
            self.send_header('Content-Type',ctype)
            self.send_header('Content-Length',str(len(data)))
            self.send_header('Cache-Control','no-store')
            self.send_header('X-Content-Type-Options','nosniff')
            self.send_header('Referrer-Policy','no-referrer')
            self.send_header('Content-Security-Policy',"default-src 'self'; script-src 'self' 'sha256-0oes0JdSEHHr6JakNio6x6hDoV5wEurL4mfr3Mt+spU='; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; frame-ancestors 'none'")
            try:
                self.end_headers(); self.wfile.write(data)
            except (BrokenPipeError,ConnectionResetError,ConnectionAbortedError):
                pass  # Client refreshed after commit; receipt remains available.
        def allowed(self):
            return self.headers.get('Host') == f'127.0.0.1:{self.server.server_port}'
        def do_GET(self):
            if not self.allowed(): return self.send(403,{'error':'仅允许本机地址'})
            path=urlparse(self.path).path
            try:
                if path=='/api/state':
                    result=dynamic_game.snapshot(root,viewer); result['csrf']=token
                    result['client_revision']=digest(b''.join(p.read_bytes() for p in sorted((web_root/'src').glob('*')) if p.suffix in ('.js','.css'))+(web_root/'index.html').read_bytes())
                    return self.send(200,result)
                relative='index.html' if path=='/' else path.lstrip('/')
                if relative=='index.html' or relative.startswith(('src/','vendor/','public/')):
                    asset=safe_path(web_root,relative)
                    if asset.is_file() and asset.suffix in ('.html','.js','.css','.svg','.png','.woff2'):
                        ctype={'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml'}.get(asset.suffix,mimetypes.guess_type(str(asset))[0] or 'application/octet-stream')
                        return self.send(200,asset.read_bytes(),ctype)
                return self.send(404,{'error':'没有此资源'})
            except (ValueError,OSError,KeyError):
                return self.send(409,{'error':'本地状态读取失败或事务冲突。未重置存档；请在 Claude Code 运行 context 检查。'})
        def do_POST(self):
            origin=f'http://127.0.0.1:{self.server.server_port}'
            if not self.allowed() or self.headers.get('Origin')!=origin or self.headers.get('X-TRPG-Token')!=token:
                return self.send(403,{'error':'来源或会话校验失败，请刷新本机网页'})
            try:
                size=int(self.headers.get('Content-Length','0'))
                if not 0<size<=32768: raise ValueError('请求过大或为空')
                data=json.loads(self.rfile.read(size))
                if not isinstance(data,dict): raise ValueError('请求正文必须是对象')
                path=urlparse(self.path).path
                if path=='/api/request': result=submit(root,data,viewer)
                elif path=='/api/pause': result=pause(root,data)
                elif path=='/api/action': result=dynamic_game.action(root,data,viewer)
                else: return self.send(404,{'error':'没有此操作'})
                return self.send(200,result)
            except (ValueError,KeyError,TypeError) as exc:
                return self.send(409,{'error':str(exc),'retry_same_id':safe_path(root,'runtime/web/transaction.json').exists()})
            except OSError:
                return self.send(503,{'error':'本地写入失败；保留相同请求ID重试，不会重复消费'})
    server=ThreadingHTTPServer(('127.0.0.1',port),Handler)
    server.daemon_threads=True
    url=f'http://127.0.0.1:{server.server_port}'
    atomic_write(safe_path(root,'runtime/web/server.json'),encode(dict(url=url,pid=__import__('os').getpid(),started_at=now())))
    print(url,flush=True)
    print('AI DM：在 Claude Code 运行 python tools/web_bridge.py context；网页暂停后直接回原对话。',flush=True)
    try: server.serve_forever()
    except KeyboardInterrupt: pass
    finally: stop.set(); server.server_close()


def main(argv=None):
    try: sys.stdout.reconfigure(encoding='utf-8'); sys.stderr.reconfigure(encoding='utf-8')
    except AttributeError: pass
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root',type=Path,default=ROOT,help='隔离测试/复制项目根；默认本项目')
    sub=parser.add_subparsers(dest='cmd',required=True)
    server=sub.add_parser('serve'); server.add_argument('--port',type=int,default=0); server.add_argument('--player')
    sub.add_parser('context'); sub.add_parser('pending'); sub.add_parser('catalog')
    apply=sub.add_parser('apply'); apply.add_argument('file',help='项目内的裁决JSON相对路径')
    args=parser.parse_args(argv)
    root=args.root.resolve()
    try:
        if args.cmd=='serve': serve(root,args.port,args.player); return 0
        if args.cmd=='apply':
            event=json.loads(safe_path(root,args.file).read_text(encoding='utf-8-sig'))
            try: result=apply_event(root,event)
            except (ValueError,OSError,KeyError,TypeError) as exc:
                mark_failure(root,event,str(exc)); raise
        else:
            store=Store(root)
            with store.locked():
                batch=Batch(store); state=read_state(batch)
                if args.cmd=='pending': result=[r for r in state['requests'].values() if r['status'] not in TERMINAL]
                elif args.cmd=='catalog':
                    result=[]
                    for folder in ('characters/active','assets/active_enemies'):
                        for path in sorted(safe_path(root,folder).glob('*.md')):
                            result.append(card(batch,path.relative_to(root).as_posix()))
                else:
                    result=state
                    result['instructions']='私有DM上下文。阅读 tools/WEB_BRIDGE.md；expected_revision 必须匹配。暂停时不得推进NPC。reason私有，narration公开。'
                    result['disk_cards']={uid:card(batch,u['path']) for uid,u in state['units'].items()}
        print(json.dumps(result,ensure_ascii=False,indent=2)); return 0
    except (ValueError,OSError,KeyError,TypeError) as exc:
        print('ERROR: '+str(exc),file=sys.stderr); return 1


if __name__=='__main__': sys.exit(main())
