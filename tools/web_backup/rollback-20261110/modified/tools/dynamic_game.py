"""The game's ordinary rules run locally. AI intervenes only at explicit exceptions.

One transaction per input or NPC step. No client RNG or client supplied damage.
The same journal fixes dice, character writes, cursor, log and acknowledgement.
"""
from __future__ import annotations
import copy
import math
import types
import uuid
from pathlib import Path

import web_bridge as bridge
import web_rules as rules
import firearms
import ability_runtime
import active_effects
from web_model import card, change_inventory
from web_store import Store, Batch, Conflict, digest, encode


THROWABLES = {
    '手雷': dict(range=5, radius=1, center_dice=5, edge_dice=3, delay=True,
                 animation='grenade-throw'),
    '燃烧瓶': dict(range=4, radius=2, center_dice=2, edge_dice=0, delay=False,
                   duration_rounds=3, animation='molotov-impact'),
}


def throwable_spec(item):
    return THROWABLES.get(item['name'])


def blast_cells(board, center, radius):
    return sorted(rules.key(cell) for cell in rules.cells(board)
                  if rules.distance(center, cell) <= radius
                  and rules.terrain(board, cell)['type'] != 'wall'
                  and not any(rules.terrain(board, p)['type'] == 'wall'
                              for p in rules.sight_line(center, cell)))


def throwable_footprint(state, actor, spec, destination):
    try:
        point = rules.pos(destination)
    except (ValueError, KeyError, TypeError):
        raise ValueError('请选择有效的投掷落点') from None
    board = state['board']
    if point not in rules.cells(board) or rules.terrain(board, point)['type'] == 'wall':
        raise ValueError('落点必须在可投掷的地图格内')
    distance = rules.distance(actor['position'], point)
    if not 1 <= distance <= spec['range']:
        raise ValueError('落点超出投掷范围')
    if any(rules.terrain(board, cell)['type'] == 'wall'
           for cell in rules.sight_line(actor['position'], point)):
        raise ValueError('墙体挡住了投掷路线')
    cells = blast_cells(board, point, spec['radius'])
    return dict(center=list(point), cells=cells, distance=distance)


def throwable_previews(state, actor):
    result = {}
    for item in actor['inventory']:
        spec = throwable_spec(item)
        if not spec or item['quantity'] <= 0:
            continue
        targets = {}
        for point in sorted(rules.cells(state['board'])):
            try:
                targets[rules.key(point)] = throwable_footprint(state, actor, spec, point)
            except ValueError:
                pass
        result[item['item_id']] = dict(name=item['name'], spec=copy.deepcopy(spec), targets=targets)
    return result


def undo_fingerprint(state):
    c = state.get('combat') or {}
    return digest(encode([state['units'], state.get('ground_items', []),
                          c.get('id'), c.get('turn'), c.get('zones', []), state['mode'], state.get('rules')]))


def undo_stack(state, uid, code_revision):
    saved = state.get('tactical_undo', {}).get(uid, {})
    if saved.get('fingerprint') != undo_fingerprint(state) or saved.get('code') != code_revision:
        return []
    return saved.get('steps', [])


def extensions(batch):
    source = batch.read('tools/game_extensions.py')
    if source is None:
        return {}, 'none'
    module = types.ModuleType('game_extensions_live')
    try:
        exec(compile(source, 'tools/game_extensions.py', 'exec'), module.__dict__)
    except Exception as exc:
        raise ValueError('能力扩展加载失败；存档保留，请在 Claude Code 检查 game_extensions.py') from exc
    if module.API_VERSION not in (1,2):
        raise ValueError('能力扩展版本不兼容；暂停后在 Claude Code 修复')
    actions=module.ACTIONS
    if not isinstance(actions,dict): raise ValueError('能力注册表必须是对象')
    for key,spec in actions.items():
        if not isinstance(key,str) or not isinstance(spec,dict) or not callable(spec.get('handler')):
            raise ValueError('能力定义缺少唯一键或处理函数')
        if not isinstance(spec.get('label'),str) or not spec['label'].strip(): raise ValueError('能力缺少显示名称')
        if spec.get('target','self') not in ('self','unit','tile','line','area'): raise ValueError('能力目标模式无效')
        if spec.get('target_side','any') not in ('any','ally','enemy'): raise ValueError('能力目标阵营过滤无效')
        if 'requires_los' in spec and type(spec['requires_los']) is not bool: raise ValueError('能力视线设置必须为布尔值')
        if 'fixed_length' in spec and (type(spec['fixed_length']) is not bool or spec.get('target') != 'line'):
            raise ValueError('固定长度仅适用于直线能力，须为布尔值')
        if spec.get('cost','main') not in ('main','sub','free'): raise ValueError('能力行动成本无效')
        for field in ('sp','range','radius','duration_rounds','damage_dice'):
            if field in spec and (type(spec[field]) is not int or spec[field]<0): raise ValueError('能力数值参数必须为非负整数：'+field)
        if not isinstance(spec.get('animation',''),str) or not isinstance(spec.get('description',''),str):
            raise ValueError('能力动画键或说明无效')
    return actions, digest(source)


def fog_cells(state):
    return ability_runtime.fog_cells(state)


def can_see_position(state, observer, point):
    return ability_runtime.can_see_position(state, observer, point)


def can_see(state, observer, target):
    return ability_runtime.can_see(state, observer, target)


def ability_previews(state, actor, abilities):
    return ability_runtime.previews(state,actor,{a['id']:a['spec'] for a in abilities})


def weapon_kind(equipment):
    explicit = equipment.get('kind')
    if explicit in ('melee', 'pistol', 'rifle'):
        return explicit
    name = str(equipment.get('weapon', ''))
    if '手枪' in name: return 'pistol'
    if any(k in name for k in ('步枪', '散弹枪', '霰弹枪')): return 'rifle'
    if equipment.get('ammo'): raise ValueError('该枪械需要 equipment.kind 标明射程类别')
    return 'melee'


def gear(unit):
    eq = unit['equipment']
    result = []
    if eq.get('weapon') not in (None, '', '无'):
        result.append(dict(id='held', name=eq['weapon'], equipped=True,
                           equipment={k:copy.deepcopy(eq[k]) for k in firearms.HELD_FIELDS if k in eq}))
    for name, value in eq.get('stowed', {}).items():
        result.append(dict(id='stored:'+name, name=name, equipped=False, equipment=copy.deepcopy(value)))
    if eq.get('sidearm', {}).get('weapon') not in (None, '', '无'):
        value=eq['sidearm']
        result.append(dict(id='sidearm',name=value['weapon'],equipped=False,equipment=copy.deepcopy(value)))
    for item in unit['inventory']:
        spec=unit.get('item_rules', {}).get(item['name'], {})
        if item['quantity'] and spec.get('equipment'):
            result.append(dict(id=item['item_id'],name=item['name'],equipped=False,equipment=copy.deepcopy(spec['equipment']),inventory=True))
    return result


def record_sync(batch, state):
    """Adopt completed external card edits without ever resetting actions/position."""
    changed=[]
    for uid, unit in state['units'].items():
        current=card(batch,unit['path'])
        if uid != current['id']: raise Conflict('角色 ID 改变；请重新绑定场景，不会串卡')
        if current['revision'] != unit['revision']:
            changed.append(unit['name']); unit.update(current)
            if not bridge.alive(unit):
                unit.pop('summon',None)
                unit.pop('effects',None)
    if changed:
        state.pop('tactical_undo', None)
        c=state['combat']
        if state['mode']=='combat' and c:
            c['paused']=True
        eid='external-'+uuid.uuid4().hex
        msg='已同步角色文件：'+ '、'.join(changed)+'。动作与位置保留；NPC 已暂停。'
        state['events'].append(dict(id=eid,at=bridge.now(),action='sync',narration=msg,rolls=[]))
        batch.append('logs/system/web_external.md',f'\n## {eid}\n{msg}\n')
        bridge.save(batch,state); batch.commit()
    return bool(changed)


def public_event(event, viewer, currently_visible):
    public=copy.deepcopy(event)
    seen=set(public.pop('visibility',{}).get(viewer,currently_visible))
    if 'environment_hits' in public:
        public['environment_hits'] = [h for h in public['environment_hits'] if h['target'] in seen]
    if public.get('throwable') and public.get('actor') in seen:
        public['hits'] = [h for h in public.get('hits', []) if h['target'] in seen]
        public['rolls'] = []
        public['narration'] = public['throwable'] + (' · 落地待爆' if public.get('armed') else ' · 已结算')
        return public
    if public.get('ability') and public.get('actor') in seen:
        # Empty space and unseen hits produce the same public feedback.
        public['targets'] = [uid for uid in public.get('targets', []) if uid in seen]
        public['hits'] = [{k:h[k] for k in ('target','target_name','hit','damage','status','heal') if k in h}
                          for h in public.get('hits', []) if h['target'] in seen]
        if 'pulled' in public: public['pulled']=[p for p in public['pulled'] if p['target'] in seen]
        if 'summoned' in public: public['summoned']=[p for p in public['summoned'] if p['target'] in seen]
        if 'teleport' in public and public['teleport'].get('actor') not in seen: public.pop('teleport')
        public['rolls'] = []
        public['narration'] = public.get('ability_label', '施放构式')+' · 已施放'
        outcomes = [(h.get('target_name') or h['target'])+(' +'+str(h['heal'])+' HP' if h.get('heal') is not None else ' −'+str(h['damage'])+' HP' if h['hit'] and h['damage'] else ' '+h['status'] if h.get('status') else '' if h['hit'] else ' 闪避')
                    for h in public['hits']]
        if public.get('trajectory'):
            uncertain = public.pop('uncertain_by_viewer',{})
            public['narration'] += '；'+('、'.join(outcomes) if outcomes else '沿所选方向释放')
            if uncertain.get(viewer, False):
                public['narration'] += '；未知区域的命中情况无法确认'
            elif not outcomes and uncertain:
                public['narration'] += '；范围内没有敌对目标'
        else:
            public.pop('uncertain_by_viewer',None)
            if outcomes: public['narration'] += '；'+'、'.join(outcomes)
        return public
    involved={public[k] for k in ('actor','target') if public.get(k)} | set(public.get('targets',[]))
    if involved-seen:
        return {k:public[k] for k in ('id','at','round','turn') if k in public} | dict(action='unseen',narration='视野外的行动已结算',rolls=[])
    return public


def public_receipt(state, receipt, viewer):
    event = next((e for e in state['events'] if e['id']==receipt['id']), None)
    if event and (event.get('ability') or event.get('throwable') or event.get('visibility')):
        public = public_event(event, viewer, set())
        if not (event.get('ability') or event.get('throwable')) and public['action'] != 'unseen':
            return {k:v for k,v in receipt.items() if k not in ('signature','input_signature')}
        # Raw details include private numeric patches, target names and dice labels.
        return dict(id=receipt['id'], status=receipt['status'], at=receipt['at'],
                    action=public['action'], narration=public['narration'],
                    rolls=public.get('rolls', []), details=[])
    return {k:v for k,v in receipt.items() if k not in ('signature','input_signature')}


def snapshot(root, viewer=None):
    store=Store(root)
    with store.locked():
        batch=Batch(store); state=bridge.read_state(batch)
        record_sync(batch,state)
    result=bridge.snapshot(root,viewer)
    with store.locked():
        batch=Batch(store); state=bridge.read_state(batch)
        # The public and private projections must come from the same revision.
        if state['revision'] != result['revision']:
            raise Conflict('战场更新中，请重试读取')
        actions, revision=extensions(batch)
        own=state['units'].get(result['viewer'])
        result['engine']='dynamic-1'
        result['code_revision']=revision
        if own:
            visible_ids = ability_runtime.visible_ids(state,own)
            result['units'] = {uid: unit for uid, unit in result['units'].items() if uid in visible_ids}
            result['events'] = [public_event(event,own['id'],visible_ids) for event in result['events']]
            result['narration'] = result['events'][-1]['narration'] if result['events'] else ''
            result['zones'] = []
            for zone in ability_runtime.zones(state):
                public_zone = {k:copy.deepcopy(zone[k]) for k in ('id','kind','label','cells','center','expires_turn') if k in zone}
                if zone.get('kind') == 'fire':
                    public_zone['remaining_rounds'] = max(0, math.ceil((zone['expires_turn']-state['combat']['turn']) / len(state['combat']['order'])))
                result['zones'].append(public_zone)
            result['vision'] = dict(blinded=ability_runtime.blinded(state,own),
                tiles=[rules.key(p) for p in sorted(rules.cells(state['board'])) if can_see_position(state,own,p)])
            if result['movement']:
                result['movement'] = ability_runtime.movement_intent(state,own)
            c = result.get('combat')
            actual_order=(state.get('combat') or {}).get('order',[])
            actual_cursor=(state.get('combat') or {}).get('cursor',0)
            if c:
                c.pop('zones',None)
                c.pop('attackers',None)
                c.pop('pending_detonations',None)
                c.pop('pattern_cursor',None)
                c['active_unit']=actual_order[actual_cursor] if actual_order[actual_cursor] in visible_ids else None
                c['order']=[uid if uid in visible_ids else None for uid in actual_order]
                c['pending_effects']=[effect if all(effect.get(k,own['id']) in visible_ids for k in ('actor','target'))
                                      else dict(type='unseen',note='视野外的特殊效果等待处理') for effect in c.get('pending_effects',[])]
            result['initiative']=[dict(id=uid if uid in visible_ids else None,
                name=state['units'][uid]['name'] if uid in visible_ids else '视野外',
                current=i==actual_cursor,done=i<actual_cursor,action='' if uid in visible_ids else '无法观察')
                for i,uid in enumerate(actual_order)]
            stack = undo_stack(state, own['id'], revision)
            result['undo'] = dict(available=bool(stack), count=len(stack), label=stack[-1]['label'] if stack else '',
                                 reason='' if stack else '仅可撤回本回合未投骰且未获新信息的操作；攻击、揭露新视野、回合结束或外部修改后锁定')
            result['exits'] = state['rules'].get('exits', [])
            result['factions'] = state['rules'].get('factions', 'standard')
            result['defense'] = dict(mode=own.get('defense_mode', 'evade'), guard=bool(own.get('guarding')), guard_bonus=2)
            for uid, public in result['units'].items():
                unit = state['units'][uid]
                if uid == own['id']:
                    public['effects'] = active_effects.public(unit)
                if 'equipment' in public:
                    public['equipment'] = ability_runtime.effective_equipment(unit)
                summon_fields=('id','label','slot','stacking','remaining','animation','description','ends') if uid==own['id'] else ('id','label','animation')
                public['summon'] = ({k:copy.deepcopy(unit['summon'][k]) for k in summon_fields
                                    if k in unit['summon']} if unit.get('summon') else None)
                public['guarding'] = bool(unit.get('guarding'))
                public['visible_status'] = sorted(rules.status_names(unit) & {'眩晕','锁定','无法移动','定身','燃烧','出血','跌倒','减速','致盲'})
                public['environment'] = ['fire'] if bridge.alive(unit) and ability_runtime.in_fire(state, unit['position']) else []
                if ability_runtime.blinded(state,unit) and '致盲' not in public['visible_status']:
                    public['visible_status'].append('致盲')
            result['gear']=[{k:v for k,v in g.items() if k!='equipment'} for g in gear(own)]
            for public, entry in zip(result['gear'],gear(own)):
                eq=entry['equipment'];kind=weapon_kind(eq)
                effective,maximum,_=rules.attack_range(state['board'],own,kind)
                public['summary']=dict(kind=kind,base_damage=eq.get('base_dmg',1),effective=effective,maximum=maximum)
                if kind!='melee':
                    public['summary']['mechanism']=firearms.mechanism(eq)
                    public['summary']['ammo']=eq.get('ammo',{}).get('current_mag',0)
                if own.get('summon'):
                    public['equipped']=False
                    public['restores_after_summon']=entry['id']=='held'
            if own.get('summon'):
                eq=own['summon']['equipment']
                result['gear'].insert(0,dict(id='summon',name=eq['weapon'],equipped=True,temporary=True,
                    summary=dict(kind=eq['kind'],base_damage=eq['base_dmg'],effective=1,maximum=1)))
            result['item_actions']={i['item_id']: list(own.get('item_rules',{}).get(i['name'],{}).get('actions',{})) or (['止血'] if i['name']=='绷带' else []) for i in own['inventory']}
            for item in own['inventory']:
                if throwable_spec(item):
                    result['item_actions'][item['item_id']].append('投掷')
            result['item_costs']={i['item_id']: {op: own.get('item_rules',{}).get(i['name'],{}).get('actions',{}).get(op,{}).get('cost','sub')
                for op in result['item_actions'][i['item_id']]} for i in own['inventory']}
            result['throw_previews']=throwable_previews(state,own)
            result['abilities']=[ability_runtime.descriptor(state,own,k,actions[k])
                                 for k in own.get('abilities',[]) if k in actions]
            result['ability_previews']=ability_previews(state,own,[dict(id=k,spec=actions[k])
                                             for k in own.get('abilities',[]) if k in actions])
            result['missing_abilities']=[k for k in own.get('abilities',[]) if k not in actions]
            result['attack_kind']=weapon_kind(ability_runtime.effective_equipment(own))
            result['attack_area']=rules.attack_area(state['board'],own,result['attack_kind'])
            result['attack_area']['tiles']={k:v for k,v in result['attack_area']['tiles'].items()
                                            if v['blocked'] or can_see_position(state, own, tuple(map(int,k.split(','))))}
            for kind in result['targets']:
                perceived={uid:unit for uid,unit in state['units'].items() if uid in visible_ids}
                result['targets'][kind]={uid:rules.attack_geometry(state['board'],perceived,own['id'],uid,kind)
                                         for uid in result['targets'][kind] if uid in visible_ids}
            result['speed']=rules.speed(own)
            result['firearm'] = None
            if result['attack_kind'] != 'melee':
                try:
                    result['firearm'] = firearms.summary(own['equipment'], own.get('actions', {}),
                        state['rules'].get('firearms', 'legacy'), state['mode']=='combat')
                    extra = active_effects.bonus(own, 'firearm_damage_dice')
                    for mode in result['firearm']['modes']:
                        mode['damage_dice'] += extra
                except ValueError as exc:
                    result['notices'].append(str(exc))
        # Never ship pending private AI payloads or card paths to the browser.
        c=result.get('combat')
        if c:
            c.pop('npc_error',None)
            if c.get('pending_attack'):
                pending=c['pending_attack']; c['pending_attack']={k:pending[k] for k in ('id','actor','target','kind')}
            c['block_available']=False
        if own:
            result['ground_items']=[{k:v for k,v in item.items() if k in ('id','name','quantity','position','weight','note')}
                                    for item in state.get('ground_items',[]) if item['quantity']>0
                                    and rules.distance(item['position'],own['position'])<=1]
    return result


class GameJudge(bridge.Adjudication):
    def execute(self):
        action=self.e['action']
        self.event_visibility={uid:sorted(ability_runtime.visible_ids(self.s,unit)) for uid,unit in self.s['units'].items() if unit['type']=='player'}
        uid = self.e.get('actor')
        if action in ('reload','game_cycle','game_clear_jam') and self.s['units'].get(uid,{}).get('summon'):
            raise ValueError('召唤武器正占用手持位；先解除召唤或切回原武器')
        _, code = extensions(self.batch)
        steps = copy.deepcopy(undo_stack(self.s, uid, code))
        before = copy.deepcopy(self.s['units'].get(uid))
        before_card = self.batch.text(before['path']) if before else None
        ground = copy.deepcopy(self.s.get('ground_items', []))
        turn = (self.s.get('combat') or {}).get('turn')
        if action=='game_undo':
            self.current(uid)
            if not steps: raise ValueError('此操作已不能撤回；已发生检定、回合变化或外部修改')
            step = steps.pop()
            self.s['units'][uid] = step['unit']
            self.s['ground_items'] = step['ground']
            self.batch.write(step['unit']['path'], step['card'])
            self.s['units'][uid].update(card(self.batch, step['unit']['path']))
            self.e['narration'] = before['name']+' · 撤回 '+step['label']
            self.details.append(dict(undo_of=step['event']))
            if before['position'] != step['unit']['position']:
                self.details.append(dict(path=[before['position'], step['unit']['position']]))
            for event in self.s['events']:
                if event['id'] == step['event']: event['undone'] = True
        elif action=='game_guard':
            u = self.current(uid)
            if u.get('guarding'): raise ValueError('已处于防御姿态')
            self.spend(u, 'main'); u['guarding'] = True
            self.e['narration'] += '；到下回合开始前闪避 +2d8'
        elif action=='game_defense_mode':
            u = self.s['units'][uid]
            if self.e.get('mode') not in ('evade', 'tank'): raise ValueError('未支持的被动防御方式')
            u['defense_mode'] = self.e['mode']
        elif action=='game_cycle': self.cycle()
        elif action=='game_clear_jam': self.clear_jam()
        elif action=='game_equip': self.equip()
        elif action=='game_dismiss':
            u=self.current(uid)
            if not u.get('summon'): raise ValueError('当前没有召唤武器')
            u.pop('summon')
            self.e['narration']=u['name']+' · 解除召唤，恢复原手持装备'
        elif action=='game_item': self.use_item()
        elif action=='game_throw': self.throw_item()
        elif action=='game_detonate': self.detonate_grenade()
        elif action=='game_pickup': self.pickup()
        elif action=='game_ability':
            available,_=extensions(self.batch)
            key=self.e['ability']; u=self.current(self.e['actor'])
            if key not in u.get('abilities',[]) or key not in available: raise ValueError('当前角色没有这个已实现能力')
            spec=available[key]; payload=self.e.get('payload',{})
            if not isinstance(payload,dict): raise ValueError('能力参数必须是对象')
            if spec.get('managed_costs'):
                status=ability_runtime.descriptor(self.s,u,key,spec)
                if not status['available']: raise ValueError(status['reason'])
                if spec.get('target') in ('unit','tile','line','area'):
                    ability_runtime.footprint(self.s,u,spec,payload.get('destination'),payload.get('target'))
                cost=spec.get('cost','main')
                if cost not in ('main','sub','free'): raise ValueError('能力行动成本必须为主、副或自由行动')
                if cost=='sub' and not u['actions']['sub'] and (payload.get('use_main') or self.e.get('use_main')):
                    cost='main'
                sp=spec.get('sp',0)
                if type(sp) is not int or sp<0 or u['stats'].get('sp',0)<sp:
                    raise ValueError('源能不足或能力消耗配置无效')
                if cost != 'free': self.spend(u,cost)
                if sp: self.numeric(u['id'],{'sp':-sp})
                self.details.append(dict(ability=key,cost=cost,sp=sp))
            available[key]['handler'](self,u,payload)
            for detail in reversed(self.details):
                if detail.get('ability') == key:
                    detail.setdefault('ability_label',spec['label'])
                    break
        elif action=='game_wait_defense':
            self.current(self.e['actor'])
            self.s['combat']['pending_attack']={k:self.e[k] for k in ('id','actor','target','kind','fire_mode') if k in self.e}
            self.s['combat']['pending_attack']['weapon_revision']=digest(encode(self.s['units'][self.e['actor']]['equipment']))
        elif action=='game_retreat':
            u=self.current(self.e['actor'])
            if rules.key(u['position']) not in self.s['rules'].get('exits',[]): raise ValueError('先移动到场景已定义的撤退格')
            self.spend(u,'main');u['removed']=True
            if any(bridge.alive(v) and v['side']=='party' for v in self.s['units'].values()):
                self.e['actor']=u['id']; self.end_turn(True)
        elif action=='game_pause':
            self.s['combat']['paused']=True
            self.s['combat']['npc_error']=self.e['narration']
        elif action=='move': self.move()
        elif action=='stand':
            u=self.current(uid)
            if '跌倒' not in rules.status_names(u): raise ValueError('单位没有跌倒')
            self.spend_for_item(u,'sub')
            self.fields(uid,{'web_status':[v for v in u['status'] if (v if isinstance(v,str) else v.get('name')) != '跌倒']})
            u['actions'].update(movement=1,move_started=True)
        elif action=='reload' and self.s['mode']=='story':
            self.reload_story()
        else: super().execute()
        if self.s.get('rules',{}).get('remove_incapacitated_enemies'):
            for unit in self.s['units'].values():
                if unit['side']!='party' and unit['type']!='player' and unit['stats']['hp']<=0:
                    unit['removed']=True
        self.s['narration']=self.e['narration']
        self.finish_if_over()
        reversible = action in {'move','sprint','stand','reload','game_equip','game_cycle','game_clear_jam',
                                'game_pickup','game_guard','game_defense_mode'} or (action=='game_item' and self.e.get('operation')=='drop')
        if action=='move' and (getattr(self,'movement_uncertain',False) or ability_runtime.zones(self.s)
                               or (before and ability_runtime.blinded(self.s,before))): reversible=False
        same_turn = self.s['mode']=='combat' and (self.s.get('combat') or {}).get('turn') == turn
        if action != 'game_undo':
            if reversible and same_turn and not self.rolls and before and before['type']=='player':
                steps.append(dict(unit=before, card=before_card, ground=ground, event=self.e['id'], label=self.e['narration']))
            else:
                steps = []
        if uid:
            self.s['tactical_undo'] = {uid: dict(steps=steps, fingerprint=undo_fingerprint(self.s), code=code)}

    def spend_for_item(self, unit, cost):
        if self.s['mode']=='combat':
            self.current(unit['id'])
            # Pick the actual item first; substituting a main action is a cost option.
            if cost=='sub' and unit['actions']['sub']==0 and self.e.get('use_main'):
                cost='main'
            self.spend(unit,cost)

    def equip(self):
        uid=self.e['actor'];u=self.s['units'][uid];eq=copy.deepcopy(u['equipment'])
        selected=next((x for x in gear(u) if x['id']==self.e['gear']),None)
        if not selected: raise ValueError('装备已变化，请重新打开背包')
        if u.get('summon'):
            self.spend_for_item(u,'sub')
            u.pop('summon')
            if selected['equipped']:
                return
        else:
            self.spend_for_item(u,'free' if selected['equipped'] else 'sub')
        held={k:copy.deepcopy(eq[k]) for k in firearms.HELD_FIELDS if k in eq}
        stowed=eq.setdefault('stowed',{})
        if held.get('weapon') not in (None,'','无'): stowed[held['weapon']]=held
        for k in firearms.HELD_FIELDS: eq.pop(k,None)
        if selected['equipped']:
            eq.update(weapon='无',base_dmg=1)
        else:
            value=copy.deepcopy(selected['equipment']);eq.update(value)
            stowed.pop(selected['name'],None)
            if selected['id']=='sidearm': eq.pop('sidearm',None)
            if selected.get('inventory'):
                self.batch.write(u['path'],change_inventory(self.batch.text(u['path']),selected['id'],-1))
        # Full equipment replacement intentionally removes the previous ammo field.
        self.batch.write(u['path'],bridge.dice.patch_fields(self.batch.text(u['path']),{'equipment':eq}))
        u.update(card(self.batch,u['path']))

    def reload_story(self):
        u=self.s['units'][self.e['actor']];i=self.e['magazine']; ammo=copy.deepcopy(firearms.magazine(u['equipment'],i)); mags=ammo['magazines']
        if type(i)!=int or not 0<=i<len(mags) or mags[i]<=0: raise ValueError('所选弹匣不可用')
        ammo['current_mag'],mags[i]=mags[i],ammo.get('current_mag',0)
        self.fields(u['id'],{'equipment.ammo':ammo})

    def cycle(self):
        u=self.s['units'][self.e['actor']]; eq=u['equipment']
        if firearms.mechanism(eq)!='bolt' or not eq.get('firearm',{}).get('needs_cycle'):
            raise ValueError('当前枪械无需操作枪栓')
        if eq.get('firearm',{}).get('jammed'): raise ValueError('先清除卡壳')
        if firearms.ammo(eq)['current_mag']<1: raise ValueError('先装入有弹的弹匣，再操作枪栓')
        self.spend_for_item(u, 'sub')
        self.fields(u['id'], {'equipment': {'firearm': {'needs_cycle': False}}})

    def clear_jam(self):
        u=self.s['units'][self.e['actor']]
        if not u['equipment'].get('firearm',{}).get('jammed'): raise ValueError('当前枪械没有卡壳')
        self.spend_for_item(u, 'sub')
        self.fields(u['id'], {'equipment': {'firearm': {'jammed': False}}})

    def use_item(self):
        uid=self.e['actor'];u=self.s['units'][uid]
        item=next((i for i in u['inventory'] if i['item_id']==self.e['item_id']),None)
        qty=self.e.get('quantity',1)
        if not item or type(qty)!=int or not 1<=qty<=item['quantity']: raise ValueError('物品数量不足或物品已变化')
        operation=self.e['operation']
        if operation=='drop':
            self.spend_for_item(u,'free')
            self.s.setdefault('ground_items',[]).append(dict(id=self.e['id'],name=item['name'],quantity=qty,position=list(u['position']),from_actor=uid,weight=item['weight'],note=item['note']))
        elif operation=='transfer':
            target=self.s['units'].get(self.e.get('target'))
            if not target or target['side']!=u['side'] or rules.distance(u['position'],target['position'])>1: raise ValueError('只能递交给相邻的同阵营角色')
            self.spend_for_item(u,'sub')
            # Existing rows only; never guess a card's inventory section.
            dest=next((i for i in target['inventory'] if i['name']==item['name'] and i['note']==item['note']),None)
            if not dest: raise ValueError('接收者没有对应物品行；暂停后让 AI 补全物品记录')
            self.batch.write(target['path'],change_inventory(self.batch.text(target['path']),dest['item_id'],qty))
            target.update(card(self.batch,target['path']))
        else:
            spec=u.get('item_rules',{}).get(item['name'],{}).get('actions',{}).get(operation)
            if spec is None and item['name']=='绷带' and operation=='止血':
                spec=dict(cost='sub',remove_status=['出血'],consume=1)
            if not spec: raise ValueError('此物品效果尚未定义；暂停后请 Claude Code 按实际需求补充规则')
            if qty!=1: raise ValueError('一次使用一件，避免重复消耗')
            remove=set(spec.get('remove_status',[]))
            if remove and not rules.status_names(u)&remove: raise ValueError('没有需要处理的状态')
            self.spend_for_item(u,spec.get('cost','sub'))
            for resource,delta in spec.get('numbers',{}).items():
                if resource not in ('hp','sp','ep','pp') or type(delta)!=int: raise ValueError('物品数值规则无效')
                maximum=u['stats'].get(resource+'_max',100 if resource=='pp' else math.inf)
                self.numeric(uid,{resource:min(delta,maximum-u['stats'].get(resource,0)) if delta>0 else delta})
            if remove: self.fields(uid,{'web_status':[v for v in u['status'] if (v if isinstance(v,str) else v.get('name')) not in remove]})
            qty=spec.get('consume',1)
            if type(qty)!=int or qty<0 or qty>item['quantity']: raise ValueError('物品规则消耗无效')
        self.batch.write(u['path'],change_inventory(self.batch.text(u['path']),item['item_id'],-qty))
        u.update(card(self.batch,u['path']))

    def throw_item(self):
        actor=self.current(self.e['actor'])
        item=next((i for i in actor['inventory'] if i['item_id']==self.e.get('item_id')),None)
        spec=throwable_spec(item) if item else None
        if not item or item['quantity']<1 or not spec:
            raise ValueError('投掷物已变化或没有可用数量')
        area=throwable_footprint(self.s,actor,spec,self.e.get('destination'))
        combat=self.s['combat']
        if not combat:
            raise ValueError('投掷物只能在战斗中使用')
        self.spend_for_item(actor,'sub')
        dn={1:8,2:8,3:12,4:18,5:25}[area['distance']]
        throw_count=actor['stats']['agi']+max(0,actor['skills'].get('survive',0)-1)
        check=self.roll(throw_count,actor['name']+' 投掷 '+item['name'],dn,
                        policy=self.policy(actor,'survive'))
        landing=tuple(area['center'])
        scatter=None
        if check['evaluated_total']<dn:
            distance_roll=self.roll(1,actor['name']+' 投掷偏移距离')
            direction_roll=self.roll(1,actor['name']+' 投掷偏移方向')
            distance=((distance_roll['total']-1)%3)+1
            direction=rules.DIRECTIONS[(direction_roll['total']-1)%6]
            current=landing
            for _ in range(distance):
                nxt=(current[0]+direction[0],current[1]+direction[1])
                if nxt not in rules.cells(self.s['board']) or rules.terrain(self.s['board'],nxt)['type']=='wall':
                    break
                current=nxt
            landing=current
            scatter=dict(distance=distance,direction=rules.key(direction),landing=list(landing))
        # Range constrains the intended throw; a missed throw may land at our
        # feet or beyond that range without cancelling its cost or consumption.
        area['center']=list(landing)
        area['cells']=blast_cells(self.s['board'],landing,spec['radius'])
        item['quantity']-=1
        self.batch.write(actor['path'],change_inventory(self.batch.text(actor['path']),item['item_id'],-1))
        actor.update(card(self.batch,actor['path']))
        if spec['delay']:
            zone=dict(id='grenade:'+self.e['id'],kind='grenade',label='待爆手雷',cells=area['cells'],
                      center=list(landing),actor=actor['id'],expires_turn=10**12)
            combat.setdefault('zones',[]).append(zone)
            combat.setdefault('pending_detonations',[]).append(dict(id=zone['id'],event=self.e['id'],
                actor=actor['id'],center=list(landing),cells=area['cells'],radius=spec['radius'],
                center_dice=spec['center_dice'],edge_dice=spec['edge_dice']))
            self.e['narration']=actor['name']+' · 手雷落地，下一名单位行动前爆炸'
            self.details.append(dict(throwable=item['name'],animation=spec['animation'],center=list(landing),
                cells=area['cells'],distance=area['distance'],scatter=scatter,armed=True,zone_id=zone['id']))
            return
        cells=set(area['cells'])
        # Only connected, overlapping fires merge. Separate fires retain their
        # own expiry; multiple overlaps never multiply end-of-turn damage.
        merging=True
        while merging:
            merging=False
            for existing in list(combat.setdefault('zones',[])):
                if existing.get('kind')=='fire' and cells.intersection(existing['cells']):
                    cells.update(existing['cells'])
                    combat['zones'].remove(existing)
                    merging=True
        zone=dict(id='fire:'+self.e['id'],kind='fire',label='燃烧区域',cells=sorted(cells),
                  center=list(landing),actor=actor['id'],
                  expires_turn=combat['turn']+spec['duration_rounds']*len(combat['order']))
        combat['zones'].append(zone)
        hits=self.apply_blast(actor,landing,area['cells'],spec['center_dice'],spec['center_dice'])
        self.e['narration']=actor['name']+' · 燃烧瓶碎裂，火焰铺开；'+(str(len(hits))+' 个目标受初始灼伤' if hits else '火区暂时空着')
        self.details.append(dict(throwable=item['name'],animation=spec['animation'],center=list(landing),
            cells=area['cells'],hits=hits,distance=area['distance'],scatter=scatter,
            duration_rounds=spec['duration_rounds'],zone_id=zone['id']))

    def apply_blast(self,actor,center,cells,center_dice,edge_dice):
        cell_set=set(cells);hits=[]
        for target in sorted(self.s['units'].values(),key=lambda unit:unit['id']):
            if target.get('removed') or target['stats']['hp']<=0 or rules.key(target['position']) not in cell_set:
                continue
            distance=rules.distance(center,target['position'])
            raw=center_dice if distance==0 else edge_dice
            damage=0
            if raw:
                count=max(1,raw-target['equipment'].get('armor',0))
                damage=self.roll(count,actor['name']+' → '+target['name']+' 爆炸伤害')['total']
                self.numeric(target['id'],{'hp':-damage})
            hits.append(dict(target=target['id'],target_name=target['name'],hit=True,damage=damage,
                             damage_dice=max(1,raw-target['equipment'].get('armor',0)) if raw else 0))
        return hits

    def detonate_grenade(self):
        combat=self.s['combat'];pending=combat.get('pending_detonations',[])
        grenade=next((item for item in pending if item['id']==self.e.get('zone_id')),None)
        if not grenade:
            raise ValueError('待爆手雷已经结算')
        actor=self.s['units'][grenade['actor']]
        hits=self.apply_blast(actor,tuple(grenade['center']),grenade['cells'],
                              grenade['center_dice'],grenade['edge_dice'])
        combat['pending_detonations']=[item for item in pending if item['id']!=grenade['id']]
        combat['zones']=[zone for zone in combat.get('zones',[]) if zone['id']!=grenade['id']]
        self.e['narration']='手雷爆炸；'+(str(len(hits))+' 个目标受到爆炸伤害' if hits else '爆心周围没有单位')
        self.details.append(dict(throwable='手雷',animation='grenade-detonate',center=grenade['center'],
            cells=grenade['cells'],hits=hits,zone_id=grenade['id']))

    def pickup(self):
        u=self.s['units'][self.e['actor']]
        item=next((x for x in self.s.get('ground_items',[]) if x.get('id')==self.e['ground_id']),None)
        qty=self.e.get('quantity',1)
        if not item or type(qty)!=int or not 1<=qty<=item['quantity'] or rules.distance(item['position'],u['position'])>1:
            raise ValueError('地面物品数量或距离已变化')
        dest=next((x for x in u['inventory'] if x['name']==item['name'] and x['note']==item.get('note','')),None)
        if not dest: raise ValueError('角色尚无对应物品记录；暂停后让 Claude Code 补全')
        self.spend_for_item(u,'sub')
        self.batch.write(u['path'],change_inventory(self.batch.text(u['path']),dest['item_id'],qty))
        u.update(card(self.batch,u['path']));item['quantity']-=qty

    def move(self):
        u=self.current(self.e['actor']); uid=u['id']
        route=ability_runtime.movement_intent(self.s,u,self.e['destination'])
        self.movement_uncertain=route['uncertain']
        if any('special' in w for w in route['warnings']): raise ValueError('特殊地形尚需定义进入效果')
        base, extra = rules.move_budget(u)
        spent=[]; actual_cost=0; stopped=''
        if 'sub' in route['costs']:
            self.spend(u,'sub');spent.append('sub')
        u['actions'].update(movement=base, move_started=True)
        origin=list(u['position']);traversed=[]
        original_view={p for p in rules.cells(self.s['board']) if can_see_position(self.s,u,p)}
        for point in route['path'][1:]:
            if any(v['id']!=uid and not v.get('removed') and rules.pos(v['position'])==rules.pos(point)
                   for v in self.s['units'].values()):
                stopped='前方无法通行，停在当前格'
                self.movement_uncertain=True
                break
            terrain=rules.terrain(self.s['board'],point)['type']
            step=2 if terrain in ('difficult','high','water','cover','rubble','collapse') else rules.terrain(self.s['board'],point).get('cost',1)
            if '跌倒' in rules.status_names(u): step*=2
            if u['actions']['movement']<step:
                self.spend(u,'main');spent.append('main')
                u['actions']['movement']+=extra
            actual_cost+=step
            u['actions']['movement']-=step
            if terrain in ('rubble','collapse'):
                dn=8 if terrain=='rubble' else 10
                if self.roll(u['stats']['agi'],uid+' 翻越',dn)['total']<dn:
                    stopped='翻越失败，停在当前格';break
            was_in_fire=ability_runtime.in_fire(self.s,u['position'])
            u['position']=list(point);traversed.append(list(point))
            if any(p not in original_view and can_see_position(self.s,u,p) for p in rules.cells(self.s['board'])):
                self.movement_uncertain=True
            if not was_in_fire and ability_runtime.in_fire(self.s,point):
                self.fire_damage(u,max(1,2-u['equipment'].get('armor',0)),'enter')
            if terrain=='water' and self.roll(u['stats']['agi'],uid+' 水面失足',12)['total']<12:
                self.fields(uid,{'web_status':u['status']+['跌倒']});u['actions']['movement']=0;stopped='水面失足，移动结束';break
            if not bridge.alive(u): stopped='失去行动能力，移动结束';break
        self.e['narration']=u['name']+f' · 尝试移动，实际前进 {len(traversed)} 格'+('；'+stopped if stopped else '')
        self.details.append(dict(actor=uid,path=[origin]+traversed,cost=actual_cost,costs=spent,
            intended_destination=list(self.e['destination']),stopped=stopped,
            intended_path=[list(p) for p in route['path']],expected_cost=route['cost']))

    def attack(self):
        e=self.e; actor=self.s['units'][e['actor']];target=self.s['units'][e['target']]
        if not can_see(self.s,actor,target): raise ValueError('目视范围受雾限制；雾中仅能攻击相邻单位')
        if target['type']=='player':
            e['defense']=target.get('defense_mode', 'evade')
            e['defense_confirmed']=True
        if target.get('guarding') and e.get('defense')=='evade':
            e['defense_context']=e.get('defense_context', 0)+2
        if not ability_runtime.hostile(self.s,actor,target): raise ValueError('常规攻击目标必须是敌对单位；特殊要求请暂停')
        if e.get('defense')=='block':
            raise ValueError('格挡差值公式尚未定义；请在 Claude Code 明确并扩展')
        super().attack()
        c=self.s['combat']; new=[]
        for effect in c['pending_effects']:
            if effect['event']!=e['id']: new.append(effect);continue
            if effect['type']=='attack_critical':
                status='减速' if e['kind']!='melee' else '跌倒' if ability_runtime.effective_equipment(actor).get('weapon') in ('扑击','爪击','徒手') else '武器冲击'
                effect_status=status if status=='跌倒' else dict(name=status,remaining=1)
                self.fields(target['id'],{'web_status':target['status']+[effect_status]})
            elif effect['type']=='fumble' and e['kind']!='melee':
                self.fields(actor['id'], {'equipment': {'firearm': {'jammed': True}}})
                self.e['narration'] += '；枪械卡壳，需清障'
            elif effect['type']=='fumble' and actor.get('combat_rules',{}).get('fumble_status')=='跌倒':
                if '跌倒' not in rules.status_names(actor):
                    self.fields(actor['id'],{'web_status':actor['status']+['跌倒']})
                self.e['narration'] += '；扑空失衡，跌倒'
            elif effect['type']=='defense_critical' and e['defense']=='evade':
                # Rule 01 §5: successful critical evasion trips the attacker.
                if '跌倒' not in rules.status_names(actor):
                    self.fields(actor['id'],{'web_status':actor['status']+['跌倒']})
                self.details.append(dict(effect='反击绊摔',actor=target['id'],target=actor['id']))
            else: new.append(effect)
        c['pending_effects']=new
        if new: c['paused']=True
        c.pop('pending_attack',None)

    def end_turn(self, advance):
        u=self.s['units'][self.e['actor']]
        if '中毒' in rules.status_names(u): raise ValueError('中毒骰式与全局 d8 冲突，需先在 Claude Code 明确该状态规则')
        if any(isinstance(v,dict) and v.get('name') not in ('跌倒','减速','武器冲击','眩晕','锁定','出血','燃烧','强化','致盲') for v in u['status']): raise ValueError('自定义持续状态需要先实现规则')
        timed=[]
        for v in u['status']:
            if not isinstance(v,dict) or 'remaining' not in v: timed.append(v);continue
            v=copy.deepcopy(v);v['remaining']-=1
            if v['remaining']>0: timed.append(v)
        self.e['durations_resolved']=True
        super().end_turn(advance)
        c = self.s['combat']
        expired={zone['id']:zone.get('kind') for zone in c.get('zones',[]) if c['turn']>=zone.get('expires_turn',10**12)}
        if expired:
            c['zones']=[zone for zone in c.get('zones',[]) if zone['id'] not in expired]
            for zone_id in sorted(expired): self.details.append(dict(zone_expired=zone_id,effect=expired[zone_id]))
        self.s['units'][c['order'][c['cursor']]].pop('guarding', None)
        for unit in self.s['units'].values():
            statuses=timed if unit['id']==u['id'] else unit['status']
            statuses=[v for v in statuses if not (isinstance(v,dict) and v.get('name')=='致盲' and v.get('source') in expired)]
            if statuses != unit['status']:
                self.fields(unit['id'],{'web_status':statuses})

    def finish_if_over(self):
        s=self.s;c=s['combat']
        if s['mode']!='combat' or not c or c['pending_effects']: return
        if ability_runtime.free_for_all(s):
            # Three-way battle: it ends when at most one side still stands, or the party is gone.
            standing={u['side'] for u in s['units'].values() if bridge.alive(u)}
            party='party' in standing
            if party and len(standing)>1: return
            outcome='victory' if party else 'retreat' if any(u.get('removed') and u['side']=='party' for u in s['units'].values()) else 'defeat'
        else:
            enemies=any(bridge.alive(u) and u['side']=='enemy' for u in s['units'].values())
            party=any(bridge.alive(u) and u['side']=='party' for u in s['units'].values())
            if enemies and party: return
            outcome='victory' if not enemies else 'retreat' if any(u.get('removed') and u['side']=='party' for u in s['units'].values()) else 'defeat'
        saved=self.e
        self.e=dict(saved,action='end',outcome=outcome,narration={'victory':'敌方已失去行动能力。战斗结果已保存，返回剧情。','retreat':'队伍已退出战场。结果已保存，返回剧情。','defeat':'队伍已失去行动能力。结果已保存，交回当前剧情。'}[outcome])
        bridge.Adjudication.execute(self)
        saved['narration']=self.e['narration']
        self.details.append(dict(outcome=outcome));self.e=saved


def action(root, data, viewer=None):
    store=Store(root)
    with store.locked():
        batch=Batch(store);s=bridge.read_state(batch)
        eid=bridge.ident(data.get('id'));signature=digest(encode(data));old=s['receipts'].get(eid)
        if old:
            if old.get('input_signature')!=signature: raise Conflict('同一操作 ID 内容变化')
            return public_receipt(s,old,viewer or s['viewer'])
        if record_sync(batch,s): raise Conflict('已同步外部修改；草稿保留，请检查后再次确认')
        uid=viewer or s['viewer'];u=s['units'].get(uid)
        if not u or u['type']!='player': raise ValueError('当前没有绑定玩家角色')
        if data.get('expected_revision')!=s['revision'] or data.get('card_revision')!=u['revision']: raise Conflict('现场已变化，请检查后重新确认；未消耗资源')
        allowed={'move','attack','throw','end_turn','sprint','stand','reload','equip','item','ability','dismiss','defend','retreat','pickup','cycle','clear_jam','guard','undo','defense_mode'}
        operation=data.get('action')
        if operation not in allowed: raise ValueError('未知游戏操作')
        c=s['combat'] if s['mode']=='combat' else None
        if c and (data.get('combat_id')!=c['id'] or data.get('turn')!=c['turn']): raise Conflict('回合已变化')
        if c and c['pending_effects']: raise ValueError('特殊效果等待 Claude Code 处理；已保存并暂停')
        p=data.get('payload',{})
        if not isinstance(p,dict): raise ValueError('操作参数必须为对象')
        labels={'move':'移动','attack':'攻击','throw':'投掷','end_turn':'结束回合','sprint':'冲刺','stand':'起身','reload':'换弹','equip':'选择装备','item':'操作物品','ability':'使用能力','defend':'防御','retreat':'撤退','pickup':'拾取物品','cycle':'操作枪栓','clear_jam':'清除卡壳','guard':'防御姿态','undo':'撤回','defense_mode':'被动防御设置'}
        labels['dismiss']='解除召唤'
        e=dict(id=eid,expected_revision=s['revision'],action=operation,actor=uid,_input_signature=signature,reason='网页玩家操作；按已实现规则执行',narration=u['name']+' · '+labels[operation])
        keys={'move':['destination'],'attack':['target','burst','aim','fire_mode'],'throw':['item_id','destination','use_main'],'reload':['magazine','cost'],'equip':['gear','use_main'],'item':['item_id','operation','quantity','target','use_main'],'cycle':['use_main'],'clear_jam':['use_main'],'stand':['use_main'],'pickup':['ground_id','quantity','use_main'],'ability':['ability','payload','use_main']}.get(operation,[])
        e.update({k:p[k] for k in keys if k in p})
        if operation=='defense_mode': e['mode']=p.get('mode')
        if operation=='defend':
            pending=c.get('pending_attack') if c else None
            if not pending or pending['target']!=uid or p.get('attack_id')!=pending['id']: raise Conflict('没有对应的待防御攻击')
            if p.get('defense') not in ('evade','tank','block'): raise ValueError('防御方式无效')
            if pending.get('weapon_revision') and pending['weapon_revision'] != digest(encode(s['units'][pending['actor']]['equipment'])):
                raise Conflict('待攻击者装备已被修改；请在 Claude Code 取消或重建待攻击，避免换枪后套用旧攻击')
            e.update(action='attack',actor=pending['actor'],target=uid,kind=pending['kind'],defense=p['defense'],defense_confirmed=True)
            if 'fire_mode' in pending: e['fire_mode']=pending['fire_mode']
        elif operation=='attack':
            target=s['units'].get(p.get('target'))
            if not target or target['type']=='player': raise ValueError('目标不可直接结算')
            e.update(kind=weapon_kind(ability_runtime.effective_equipment(u)),defense=target.get('combat_rules',{}).get('defense','evade'))
        elif operation in ('equip','item','ability','dismiss','retreat','pickup','cycle','clear_jam','guard','undo','defense_mode','throw'):e['action']='game_'+operation
        if c and operation!='defend' and c.get('pending_attack'): raise Conflict('先处理当前防御选择')
        receipt=bridge.apply_locked(batch,s,e,GameJudge)
        # Input identity must be part of the same durable commit as the game event.
        return public_receipt(s,receipt,uid)


def plan_pattern(state, unit, actions):
    """Choose the next castable ability from the card's declared rotation.

    `web_combat.pattern` lists ability keys in casting order; the cursor lives in
    the battle state. Returns an event fragment, or None to fall back to the
    ordinary attack/move policy. Never spends anything itself.
    """
    pattern = [k for k in unit.get('combat_rules', {}).get('pattern', []) if isinstance(k, str)]
    if not pattern:
        raise ValueError('boss_pattern 需要卡片 web_combat.pattern 列出技能轮转')
    owned = [k for k in pattern if k in unit.get('abilities', []) and k in actions]
    if not owned:
        raise ValueError('轮转中的技能未在 web_abilities 授权或未在 game_extensions 注册')
    cursors = state['combat'].setdefault('pattern_cursor', {})
    start = cursors.get(unit['id'], 0) % len(pattern)
    for offset in range(len(pattern)):
        index = (start+offset) % len(pattern)
        key = pattern[index]
        if key not in owned:
            continue
        spec = actions[key]
        status = ability_runtime.descriptor(state, unit, key, spec)
        if not status['available']:
            continue
        if spec.get('effect_key') and spec['effect_key'] in {e['id'] for e in active_effects.active(unit)}:
            continue
        payload = choose_payload(state, unit, key, spec)
        if payload is None:
            continue
        if spec.get('cost') == 'sub' and status['actual_cost'] == 'main':
            payload['use_main'] = True
        cursors[unit['id']] = index+1
        return dict(action='game_ability', ability=key, payload=payload,
                    narration=unit['name']+' · '+spec['label'])
    return None


def choose_payload(state, unit, key, spec):
    affects = spec.get('affects', 'enemies')
    target = spec.get('target', 'self')
    if target == 'self':
        radius = spec.get('radius')
        if radius and affects == 'enemies' and not any(
                bridge.alive(v) and ability_runtime.hostile(state, unit, v)
                and rules.distance(unit['position'], v['position']) <= radius for v in state['units'].values()):
            return None
        return {}
    previews = ability_runtime.previews(state, unit, {key: spec}).get(key, {}).get('targets', {})
    if not previews:
        return None
    def worth(uid):
        other = state['units'][uid]
        if not bridge.alive(other):
            return 0
        if affects == 'enemies':
            return 2 if ability_runtime.hostile(state, unit, other) else 0
        if affects == 'allies':
            if other['side'] != unit['side']:
                return 0
            hurt = other['stats']['hp'] < other['stats']['hp_max']
            return 2 if hurt or spec.get('ally_any') else 0
        return 1
    def penalty(uid):
        other = state['units'][uid]
        if affects == 'enemies' and other['side'] == unit['side']:
            return 3
        return 0
    best, best_score = None, 0
    for cell, area in sorted(previews.items()):
        ids = area.get('targets', [])
        score = sum(worth(uid) for uid in ids) - sum(penalty(uid) for uid in ids)
        if target == 'unit':
            if len(ids) != 1 or score <= 0:
                continue
            other = state['units'][ids[0]]
            # Prefer the weakest visible hostile or the most wounded ally.
            ratio = other['stats']['hp']/max(1, other['stats']['hp_max'])
            score += (1-ratio)*5
        if score > best_score:
            best, best_score = (cell, ids), score
    if best is None:
        return None
    cell, ids = best
    if target == 'unit':
        return dict(target=ids[0])
    return dict(destination=[int(v) for v in cell.split(',')])


def npc_step(root):
    store=Store(root)
    with store.locked():
        batch=Batch(store);s=bridge.read_state(batch)
        if record_sync(batch,s):return
        c=s['combat']
        if s['mode']!='combat' or not c or c['paused'] or c['pending_effects']:return
        u=s['units'][c['order'][c['cursor']]]
        e=dict(id='npc-'+uuid.uuid4().hex,expected_revision=s['revision'],actor=u['id'],reason='已声明 NPC 行为规则自动执行一个动作',narration=u['name']+' 行动')
        try:
            pending_grenade=next(iter(c.get('pending_detonations',[])),None)
            if pending_grenade and pending_grenade['actor']!=u['id']:
                e.update(action='game_detonate',zone_id=pending_grenade['id'],
                         actor=pending_grenade['actor'],
                         narration='手雷引爆 · '+pending_grenade['id'])
                return bridge.apply_locked(batch,s,e,GameJudge)
            if u['type']=='player' and bridge.alive(u):return
            if c.get('pending_attack'):
                pending = c['pending_attack']
                if pending.get('weapon_revision') and pending['weapon_revision'] != digest(encode(s['units'][pending['actor']]['equipment'])):
                    raise ValueError('待攻击者装备已变化；需要取消或重新声明此攻击')
                e.update({k:pending[k] for k in ('actor','target','kind','fire_mode') if k in pending})
                e.update(action='attack', defense='evade', narration=u['name']+' 攻击；自动被动防御')
            elif not bridge.alive(u):e['action']='advance'
            elif u['behavior'] not in ('aggressive_nearest','guard_position','retreat_low_hp','boss_pattern','skill_pattern'): raise ValueError('该单位的策略尚需 Claude Code 指定或实现')
            elif '跌倒' in rules.status_names(u) and u['actions']['sub']:
                e.update(action='stand',narration=u['name']+' 起身，消耗副行动')
            elif u['behavior']=='retreat_low_hp' and u['stats']['hp']<u['stats']['hp_max']*.3: raise ValueError('撤退策略需要场景指定逃离路线')
            elif u['behavior'] in ('boss_pattern','skill_pattern') and (plan:=plan_pattern(s,u,extensions(batch)[0])):
                e.update(plan)
            else:
                targets=[v for v in s['units'].values() if ability_runtime.hostile(s,u,v) and bridge.alive(v) and can_see(s,u,v)]
                targets.sort(key=lambda v:(rules.distance(u['position'],v['position']),v['id']))
                if not targets:e['action']='end_turn'
                else:
                    target=targets[0];kind=weapon_kind(ability_runtime.effective_equipment(u));legal=False
                    try: rules.attack_geometry(s['board'],s['units'],u['id'],target['id'],kind);legal=True
                    except ValueError: pass
                    if legal and u['actions']['main']:
                        e.update(action='attack',target=target['id'],kind=kind,defense=target.get('combat_rules',{}).get('defense','evade'),narration=u['name']+' 攻击 '+target['name']+' · 自动防御')
                        if kind!='melee':
                            eq=u['equipment']; shot=firearms.mode(eq, {'fire_mode':u.get('combat_rules',{}).get('fire_mode','single')})
                            ammo=firearms.ammo(eq); cost='sub' if u['actions']['sub'] else 'main'
                            if eq.get('firearm',{}).get('jammed'):
                                e.update(action='game_clear_jam',use_main=cost=='main',narration=u['name']+' 清除卡壳')
                            elif ammo['current_mag']<shot['rounds']:
                                mags=ammo.get('magazines',[])
                                index=next((i for i,n in enumerate(mags) if n>=shot['rounds']),None)
                                if index is None:
                                    if ammo['current_mag']>0: shot=firearms.mode(eq, {'fire_mode':'single'})
                                    else: raise ValueError('NPC 已无可用弹药；请指定后续战术')
                                else: e.update(action='reload',magazine=index,cost=cost,narration=u['name']+' 换弹')
                            if e['action'] in ('game_wait_defense','attack'):
                                if shot['mechanism']=='bolt' and eq.get('firearm',{}).get('needs_cycle'):
                                    e.update(action='game_cycle',use_main=cost=='main',narration=u['name']+' 操作枪栓')
                                else:
                                    if 'sub' in shot['costs'] and not u['actions']['sub']:
                                        shot=firearms.mode(eq, {'fire_mode':'burst'})
                                    firearms.ready(eq,shot);e['fire_mode']=shot['id']
                    elif not legal and u['behavior']!='guard_position' and u['actions']['movement']>0:
                        paths=rules.movement(s['board'],s['units'],u['id'])
                        options=[v for v in paths.values() if v['cost'] and all(can_see_position(s,u,p) for p in v['path']) and not any('special' in w for w in v['warnings'])]
                        options.sort(key=lambda v:(rules.distance(v['path'][-1],target['position']),v['cost'],v['path'][-1]))
                        if options and rules.distance(options[0]['path'][-1],target['position'])<rules.distance(u['position'],target['position']):
                            e.update(action='move',destination=options[0]['path'][-1],narration=u['name']+' 移动')
                        else:e['action']='end_turn'
                    else:e['action']='end_turn'
            if e['action']=='end_turn':e['narration']=u['name']+' 结束回合'
            return bridge.apply_locked(batch,s,e,GameJudge)
        except ValueError as exc:
            # Discard all uncommitted dice/memory changes. Save only the pause.
            batch=Batch(store);s=bridge.read_state(batch)
            e=dict(id='hold-'+uuid.uuid4().hex,expected_revision=s['revision'],action='game_pause',reason='自动策略遇到未实现规则',narration='NPC 已暂停：'+str(exc)+'。可回 Claude Code 对话。')
            return bridge.apply_locked(batch,s,e,GameJudge)
