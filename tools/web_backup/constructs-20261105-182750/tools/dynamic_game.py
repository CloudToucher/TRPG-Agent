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
from web_model import card, change_inventory
from web_store import Store, Batch, Conflict, digest, encode


def undo_fingerprint(state):
    c = state.get('combat') or {}
    return digest(encode([state['units'], state.get('ground_items', []),
                          c.get('id'), c.get('turn'), state['mode'], state.get('rules')]))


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
    if module.API_VERSION != 1:
        raise ValueError('能力扩展版本不兼容；暂停后在 Claude Code 修复')
    return module.ACTIONS, digest(source)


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
            return result
        actions, revision=extensions(batch)
        own=state['units'].get(result['viewer'])
        result['engine']='dynamic-1'
        result['code_revision']=revision
        if own:
            stack = undo_stack(state, own['id'], revision)
            result['undo'] = dict(available=bool(stack), count=len(stack), label=stack[-1]['label'] if stack else '',
                                 reason='' if stack else '仅可撤回本回合未投骰的操作；攻击、受伤、回合结束或外部修改后锁定')
            result['exits'] = state['rules'].get('exits', [])
            result['defense'] = dict(mode=own.get('defense_mode', 'evade'), guard=bool(own.get('guarding')), guard_bonus=2)
            for uid, public in result['units'].items():
                unit = state['units'][uid]
                public['guarding'] = bool(unit.get('guarding'))
                public['visible_status'] = sorted(rules.status_names(unit) & {'眩晕','锁定','无法移动','定身','燃烧','出血','跌倒','减速'})
            result['gear']=[{k:v for k,v in g.items() if k!='equipment'} for g in gear(own)]
            for public, entry in zip(result['gear'],gear(own)):
                eq=entry['equipment'];kind=weapon_kind(eq)
                effective,maximum,_=rules.attack_range(state['board'],own,kind)
                public['summary']=dict(kind=kind,base_damage=eq.get('base_dmg',1),effective=effective,maximum=maximum)
                if kind!='melee':
                    public['summary']['mechanism']=firearms.mechanism(eq)
                    public['summary']['ammo']=eq.get('ammo',{}).get('current_mag',0)
            result['item_actions']={i['item_id']: list(own.get('item_rules',{}).get(i['name'],{}).get('actions',{})) or (['止血'] if i['name']=='绷带' else []) for i in own['inventory']}
            result['item_costs']={i['item_id']: {op: own.get('item_rules',{}).get(i['name'],{}).get('actions',{}).get(op,{}).get('cost','sub')
                for op in result['item_actions'][i['item_id']]} for i in own['inventory']}
            result['abilities']=[dict(id=k,label=actions[k]['label'],target=actions[k].get('target','self'),cost=actions[k].get('cost','main')) for k in own.get('abilities',[]) if k in actions]
            result['missing_abilities']=[k for k in own.get('abilities',[]) if k not in actions]
            result['attack_kind']=weapon_kind(own['equipment'])
            result['attack_area']=rules.attack_area(state['board'],own,result['attack_kind'])
            result['speed']=rules.speed(own)
            result['firearm'] = None
            if result['attack_kind'] != 'melee':
                try:
                    result['firearm'] = firearms.summary(own['equipment'], own.get('actions', {}),
                        state['rules'].get('firearms', 'legacy'), state['mode']=='combat')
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
        uid = self.e.get('actor')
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
        elif action=='game_item': self.use_item()
        elif action=='game_pickup': self.pickup()
        elif action=='game_ability':
            available,_=extensions(self.batch)
            key=self.e['ability']; u=self.current(self.e['actor'])
            if key not in u.get('abilities',[]) or key not in available: raise ValueError('当前角色没有这个已实现能力')
            handler=available[key]['handler']
            handler(self,u,self.e.get('payload',{}))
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
        self.s['narration']=self.e['narration']
        self.finish_if_over()
        reversible = action in {'move','sprint','stand','reload','game_equip','game_cycle','game_clear_jam',
                                'game_pickup','game_guard','game_defense_mode'} or (action=='game_item' and self.e.get('operation')=='drop')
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
        route=rules.movement(self.s['board'],self.s['units'],uid,self.e['destination'])
        if any('special' in w for w in route['warnings']): raise ValueError('特殊地形尚需定义进入效果')
        base, extra = rules.move_budget(u)
        if 'sub' in route['costs']:
            self.spend(u,'sub')
        if route['use_main']:
            self.spend(u,'main')
            base += extra
            self.e['narration'] += '；使用主行动增加移动'
        u['actions'].update(movement=base, move_started=True)
        origin=list(u['position']);traversed=[]
        for point in route['path'][1:]:
            terrain=rules.terrain(self.s['board'],point)['type']
            step=2 if terrain in ('difficult','high','water','cover','rubble','collapse') else rules.terrain(self.s['board'],point).get('cost',1)
            if '跌倒' in rules.status_names(u): step*=2
            u['actions']['movement']-=step
            if terrain in ('rubble','collapse'):
                dn=8 if terrain=='rubble' else 10
                if self.roll(u['stats']['agi'],uid+' 翻越',dn)['total']<dn: break
            u['position']=list(point);traversed.append(point)
            if terrain=='fire': self.numeric(uid,{'hp':-self.roll(2,uid+' 进入燃烧区域')['total']})
            if terrain=='water' and self.roll(u['stats']['agi'],uid+' 水面失足',12)['total']<12:
                self.fields(uid,{'web_status':u['status']+['跌倒']});u['actions']['movement']=0;break
            if not bridge.alive(u): break
        self.details.append(dict(actor=uid,path=[origin]+traversed,cost=route['cost'],costs=route['costs']))

    def attack(self):
        e=self.e; actor=self.s['units'][e['actor']];target=self.s['units'][e['target']]
        if target['type']=='player':
            e['defense']=target.get('defense_mode', 'evade')
            e['defense_confirmed']=True
        if target.get('guarding') and e.get('defense')=='evade':
            e['defense_context']=e.get('defense_context', 0)+2
        if actor['side']==target['side']: raise ValueError('常规攻击目标必须是敌对单位；特殊要求请暂停')
        if e.get('defense')=='block':
            raise ValueError('格挡差值公式尚未定义；请在 Claude Code 明确并扩展')
        super().attack()
        c=self.s['combat']; new=[]
        for effect in c['pending_effects']:
            if effect['event']!=e['id']: new.append(effect);continue
            if effect['type']=='attack_critical':
                status='减速' if e['kind']!='melee' else '跌倒' if actor['equipment'].get('weapon') in ('扑击','爪击','徒手') else '武器冲击'
                effect_status=status if status=='跌倒' else dict(name=status,remaining=1)
                self.fields(target['id'],{'web_status':target['status']+[effect_status]})
            elif effect['type']=='fumble' and e['kind']!='melee':
                self.fields(actor['id'], {'equipment': {'firearm': {'jammed': True}}})
                self.e['narration'] += '；枪械卡壳，需清障'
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
        if any(isinstance(v,dict) and v.get('name') not in ('跌倒','减速','武器冲击','眩晕','锁定','出血','燃烧','强化') for v in u['status']): raise ValueError('自定义持续状态需要先实现规则')
        timed=[]
        for v in u['status']:
            if not isinstance(v,dict) or 'remaining' not in v: timed.append(v);continue
            v=copy.deepcopy(v);v['remaining']-=1
            if v['remaining']>0: timed.append(v)
        self.e['durations_resolved']=True
        super().end_turn(advance)
        c = self.s['combat']
        self.s['units'][c['order'][c['cursor']]].pop('guarding', None)
        if timed!=u['status']: self.fields(u['id'],{'web_status':timed})

    def finish_if_over(self):
        s=self.s;c=s['combat']
        if s['mode']!='combat' or not c or c['pending_effects']: return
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
            return {k:v for k,v in old.items() if k not in ('signature','input_signature')}
        if record_sync(batch,s): raise Conflict('已同步外部修改；草稿保留，请检查后再次确认')
        uid=viewer or s['viewer'];u=s['units'].get(uid)
        if not u or u['type']!='player': raise ValueError('当前没有绑定玩家角色')
        if data.get('expected_revision')!=s['revision'] or data.get('card_revision')!=u['revision']: raise Conflict('现场已变化，请检查后重新确认；未消耗资源')
        allowed={'move','attack','end_turn','sprint','stand','reload','equip','item','ability','defend','retreat','pickup','cycle','clear_jam','guard','undo','defense_mode'}
        operation=data.get('action')
        if operation not in allowed: raise ValueError('未知游戏操作')
        c=s['combat'] if s['mode']=='combat' else None
        if c and (data.get('combat_id')!=c['id'] or data.get('turn')!=c['turn']): raise Conflict('回合已变化')
        if c and c['pending_effects']: raise ValueError('特殊效果等待 Claude Code 处理；已保存并暂停')
        p=data.get('payload',{})
        if not isinstance(p,dict): raise ValueError('操作参数必须为对象')
        labels={'move':'移动','attack':'攻击','end_turn':'结束回合','sprint':'冲刺','stand':'起身','reload':'换弹','equip':'选择装备','item':'操作物品','ability':'使用能力','defend':'防御','retreat':'撤退','pickup':'拾取物品','cycle':'操作枪栓','clear_jam':'清除卡壳','guard':'防御姿态','undo':'撤回','defense_mode':'被动防御设置'}
        e=dict(id=eid,expected_revision=s['revision'],action=operation,actor=uid,_input_signature=signature,reason='网页玩家操作；按已实现规则执行',narration=u['name']+' · '+labels[operation])
        keys={'move':['destination'],'attack':['target','burst','aim','fire_mode'],'reload':['magazine','cost'],'equip':['gear','use_main'],'item':['item_id','operation','quantity','target','use_main'],'cycle':['use_main'],'clear_jam':['use_main'],'stand':['use_main'],'pickup':['ground_id','quantity','use_main'],'ability':['ability','payload']}.get(operation,[])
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
            e.update(kind=weapon_kind(u['equipment']),defense=target.get('combat_rules',{}).get('defense','evade'))
        elif operation in ('equip','item','ability','retreat','pickup','cycle','clear_jam','guard','undo','defense_mode'):e['action']='game_'+operation
        if c and operation!='defend' and c.get('pending_attack'): raise Conflict('先处理当前防御选择')
        receipt=bridge.apply_locked(batch,s,e,GameJudge)
        # Input identity must be part of the same durable commit as the game event.
        return {k:v for k,v in receipt.items() if k not in ('signature','input_signature')}


def npc_step(root):
    store=Store(root)
    with store.locked():
        batch=Batch(store);s=bridge.read_state(batch)
        if record_sync(batch,s):return
        c=s['combat']
        if s['mode']!='combat' or not c or c['paused'] or c['pending_effects']:return
        u=s['units'][c['order'][c['cursor']]]
        if u['type']=='player' and bridge.alive(u):return
        e=dict(id='npc-'+uuid.uuid4().hex,expected_revision=s['revision'],actor=u['id'],reason='已声明 NPC 行为规则自动执行一个动作',narration=u['name']+' 行动')
        try:
            if c.get('pending_attack'):
                pending = c['pending_attack']
                if pending.get('weapon_revision') and pending['weapon_revision'] != digest(encode(s['units'][pending['actor']]['equipment'])):
                    raise ValueError('待攻击者装备已变化；需要取消或重新声明此攻击')
                e.update({k:pending[k] for k in ('actor','target','kind','fire_mode') if k in pending})
                e.update(action='attack', defense='evade', narration=u['name']+' 攻击；自动被动防御')
            elif not bridge.alive(u):e['action']='advance'
            elif u['behavior'] not in ('aggressive_nearest','guard_position','retreat_low_hp'): raise ValueError('该单位的策略尚需 Claude Code 指定或实现')
            elif '跌倒' in rules.status_names(u) and u['actions']['sub']:
                e.update(action='stand',narration=u['name']+' 起身，消耗副行动')
            elif u['behavior']=='retreat_low_hp' and u['stats']['hp']<u['stats']['hp_max']*.3: raise ValueError('撤退策略需要场景指定逃离路线')
            else:
                targets=[v for v in s['units'].values() if v['side']!=u['side'] and v['side']!='neutral' and bridge.alive(v)]
                targets.sort(key=lambda v:(rules.distance(u['position'],v['position']),v['id']))
                if not targets:e['action']='end_turn'
                else:
                    target=targets[0];kind=weapon_kind(u['equipment']);legal=False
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
                        options=[v for v in paths.values() if v['cost'] and not any('special' in w for w in v['warnings'])]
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
