"""Play a copied real character through the actual local HTTP game API.

No browser automation, no patched RNG, no changes to the source character.
Run prepare once, start the service with --root printed-path, then play --url.
"""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import sys
import time
import urllib.error
import urllib.request
import uuid

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'tools'))
import web_bridge as bridge
import web_rules as rules

SESSION=ROOT/'saves/playtests/kunge-20261105'
PLAYED=SESSION/'played'
READY=SESSION/'ready'
SOURCE=Path('D:/TRPG_PLAYCC/trpg_run/characters/active/坤哥.md')


def write(path, value):
    path.parent.mkdir(parents=True,exist_ok=True)
    path.write_text(json.dumps(value,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')


def prepare():
    if SESSION.exists():raise RuntimeError('试玩目录已存在，不覆盖已有进度')
    origins=[(SOURCE,'characters/active/坤哥.md')]+[(ROOT/'tests'/'fixtures'/'active_enemies'/f'村民感染者{k}.md',f'assets/active_enemies/村民感染者{k}.md') for k in ('F','G')]
    provenance=[]
    for source,relative in origins:
        dest=PLAYED/relative;dest.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(source,dest)
        assert source.read_bytes()==dest.read_bytes()
        archive=SESSION/'originals'/relative;archive.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(source,archive)
        provenance.append(dict(source=str(source),relative=relative,sha256=hashlib.sha256(source.read_bytes()).hexdigest()))
    write(SESSION/'source-manifest.json',provenance)
    event=dict(id='kunge-scene-20261105',expected_revision=0,action='scene',
        reason='用户授权单角色试玩。复制现成角色和敌人卡，仅建立隔离试演，不改变正式剧情。未受训采用规则01取低。',
        narration='单角色试玩：坤哥握着检修锤，隔着矮墙观察两名感染者。此场景不计入正式剧情。',
        scene='坤哥 · 单角色试玩',viewer='坤哥',rules={'untrained':'lowest','exits':['0,3','0,4']},
        board={'cols':17,'rows':13,'terrain':{'4,1':{'type':'wall'},'4,2':{'type':'cover'},'3,3':{'type':'difficult'},'7,1':{'type':'rubble'}}},
        units=[dict(path='characters/active/坤哥.md',type='player',side='party',position=[2,3]),
               dict(path='assets/active_enemies/村民感染者F.md',type='enemy',side='enemy',position=[6,2],disclose=['hp','status'],group='infected'),
               dict(path='assets/active_enemies/村民感染者G.md',type='enemy',side='enemy',position=[7,3],disclose=['hp','status'],group='infected')])
    write(PLAYED/'runtime/web/decisions/setup.json',event);bridge.apply_event(PLAYED,event)
    print(str(PLAYED))


class Session:
    def __init__(self,url):self.url=url.rstrip('/');self.lines=[];self.last_event=None;self.pause_checked=False
    def state(self):
        with urllib.request.urlopen(self.url+'/api/state',timeout=10) as response:return json.load(response)
    def post(self,path,data):
        s=self.state();headers={'Content-Type':'application/json','Origin':self.url,'X-TRPG-Token':s['csrf']}
        request=urllib.request.Request(self.url+path,data=json.dumps(data).encode(),headers=headers,method='POST')
        with urllib.request.urlopen(request,timeout=10) as response:return json.load(response)
    def line(self,text):
        self.lines.append(text);print(text,flush=True)
        (SESSION/'playthrough.md').write_text('# 坤哥实卡试玩 · 2026-11-05\n\n全程 HTTP/CLI，无 computer use，无固定骰点。\n\n'+'\n'.join(self.lines)+'\n',encoding='utf-8')
    def action(self,name,**payload):
        s=self.state();c=s.get('combat');u=s['units'][s['viewer']]
        command=dict(id=str(uuid.uuid4()),expected_revision=s['revision'],card_revision=u['revision'],combat_id=c['id'] if c else None,turn=c['turn'] if c else None,action=name,payload=payload)
        response=self.post('/api/action',command)
        repeated=self.post('/api/action',command)
        assert response==repeated,'同一事件重试不一致'
        self.line('- 玩家操作：'+name+' '+json.dumps(payload,ensure_ascii=False))
        for roll in response.get('rolls',[]):self.line('  - '+roll['label']+'：'+roll['breakdown']+'；采用值 '+str(roll.get('evaluated_total',roll['total'])))
        return response
    def control(self,paused):
        return self.post('/api/pause',dict(id=str(uuid.uuid4()),combat_id=self.state()['combat']['id'],paused=paused))
    def record_events(self,s):
        previous=[e['id'] for e in s['events']]
        index=previous.index(self.last_event)+1 if self.last_event in previous else 0
        for event in s['events'][index:]:
            if event['id'].startswith('npc-'):
                self.line('- NPC：'+event['narration'])
                for r in event['rolls']:self.line('  - '+r['label']+'：'+r['breakdown'])
        if previous:self.last_event=previous[-1]

    def play(self):
        s=self.state();assert s['viewer']=='坤哥' and s['scene']=='坤哥 · 单角色试玩'
        if s['mode']!='story' or s['combat']:raise RuntimeError('已有战斗，不自动重开')
        u=s['units']['坤哥'];assert u['name']=='黄坤（坤哥）' and u['controller']=='玩家'
        assert len(u['inventory'])==7
        self.line('- 已载入原卡：'+u['name']+'，HP 23/23，SP 7/7，EP 17/17；检修锤、护甲1；背包7行。')
        self.action('equip',gear='held')
        s=self.state();assert s['units']['坤哥']['equipment']['weapon']=='无'
        choice=next(g for g in s['gear'] if g['name']=='检修锤')
        self.action('equip',gear=choice['id'])
        water=next(i for i in self.state()['units']['坤哥']['inventory'] if i['name']=='瓶装水')
        self.action('item',item_id=water['item_id'],operation='drop',quantity=1)
        ground=self.state()['ground_items'][0];self.action('pickup',ground_id=ground['id'],quantity=1)
        assert next(i for i in self.state()['units']['坤哥']['inventory'] if i['name']=='瓶装水')['quantity']==2
        s=self.state();event=dict(id='kunge-start-20261105',expected_revision=s['revision'],action='start',reason='隔离实卡试玩，真实本地 d8，无修改骰点。',narration='单角色试玩开始：所有单位投先攻。')
        write(PLAYED/'runtime/web/decisions/start.json',event);receipt=bridge.apply_event(PLAYED,event)
        self.line('- 先攻：'+'；'.join(r['label']+' '+r['breakdown'] for r in receipt['rolls']))
        if READY.exists():raise RuntimeError('开局副本已存在，拒绝覆盖')
        shutil.copytree(PLAYED,READY,ignore=shutil.ignore_patterns('server.json','.web.lock'))
        self.line('- 已保存独立开局副本；相同先攻，不重掷，NPC 初始暂停，供用户接手。')
        self.control(False)
        self.continue_battle()

    def resume(self):
        saved=(SESSION/'playthrough.md').read_text(encoding='utf-8')
        self.lines=saved.split('无固定骰点。\n\n',1)[1].rstrip().splitlines()
        s=self.state();self.last_event=s['events'][-1]['id'];self.pause_checked=True
        self.line('- 从当前已保存战斗继续；不重开或重投先攻。')
        self.control(False);self.continue_battle()

    def continue_battle(self):
        for tick in range(160):
            s=self.state();self.record_events(s);c=s['combat'];u=s['units']['坤哥']
            if s['mode']=='story':break
            if c['pending_effects']:
                self.line('- 特殊裁决待处理：'+json.dumps(c['pending_effects'],ensure_ascii=False))
                break
            pending=c.get('pending_attack')
            if pending:
                if not self.pause_checked:
                    self.control(True);before=self.state();time.sleep(1.5);after=self.state()
                    assert before['revision']==after['revision'] and before['combat']==after['combat']
                    self.line('- NPC 攻击等待防御时暂停，跨后台调度周期游标/骰点/HP不变。')
                    self.control(False);self.pause_checked=True
                self.action('defend',attack_id=pending['id'],defense='evade');continue
            current=c['order'][c['cursor']]
            if current!='坤哥':
                if c['paused']:
                    self.line('- NPC 已暂停：'+s['narration']);break
                time.sleep(.4);continue
            if '跌倒' in {v if isinstance(v,str) else v['name'] for v in u['status']} and u['actions']['sub']:
                self.action('stand');continue
            enemies=[v for v in s['units'].values() if v['side']=='enemy' and not v['incapacitated']]
            legal=[uid for uid in s['targets'].get('melee',{}) if any(v['id']==uid for v in enemies)]
            if legal and u['actions']['main']:
                self.action('attack',target=legal[0]);continue
            if enemies and (u['actions']['sub'] or u['actions']['move_started']) and u['actions']['movement']:
                target=min(enemies,key=lambda v:rules.distance(u['position'],v['position']))
                paths=[route for route in s['movement'].values() if route['cost']>0 and not route['warnings']]
                paths.sort(key=lambda route:(rules.distance(route['path'][-1],target['position']),route['cost'],route['path'][-1]))
                if paths and rules.distance(paths[0]['path'][-1],target['position'])<rules.distance(u['position'],target['position']):
                    self.action('move',destination=paths[0]['path'][-1]);continue
            self.action('end_turn')
        s=self.state();self.record_events(s)
        if s['mode']=='combat':self.control(True);s=self.state()
        else:
            e=dict(id='kunge-story-20261105',expected_revision=s['revision'],action='story',reason='确认隔离试玩结果交回；不发奖励，不改变原战役。',narration='本次坤哥试玩已结束，结果和角色变化保存在独立副本。')
            bridge.apply_event(PLAYED,e);s=self.state()
        self.finish(s)

    def finish(self,s):
        for entry in json.loads((SESSION/'source-manifest.json').read_text(encoding='utf-8')):
            assert hashlib.sha256(Path(entry['source']).read_bytes()).hexdigest()==entry['sha256'],'源卡被改变'
        u=s['units']['坤哥']
        result=dict(character=u['name'],mode=s['mode'],round=s['combat']['round'],hp=u['stats']['hp'],hp_max=u['stats']['hp_max'],sp=u['stats']['sp'],ep=u['stats']['ep'],weapon=u['equipment']['weapon'],inventory=u['inventory'],handoff=s['handoff'],pending=s['combat']['pending_effects'],pause_checked=self.pause_checked,source_cards_unchanged=True,events=len(s['events']))
        write(SESSION/'result.json',result)
        self.line('- 当前结果：'+json.dumps({k:v for k,v in result.items() if k not in ('inventory',)},ensure_ascii=False))


if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('command',choices=['prepare','play','resume']);parser.add_argument('--url');args=parser.parse_args()
    if args.command=='prepare':prepare()
    elif args.command=='play':Session(args.url).play()
    else:Session(args.url).resume()
