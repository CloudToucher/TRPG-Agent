"""Real HTTP shooting drill, original cards copied first; no computer use."""
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.request
import uuid

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'tools'))
import web_bridge as bridge
import dice_engine as dice

SESSION=ROOT/'saves/playtests/shooting-20261105'
PLAYED=SESSION/'played'
READY=SESSION/'ready'
SOURCE=Path('D:/TRPG_PLAYCC/trpg_run/characters/active/坤哥.md')


def write(path,value):
    path.parent.mkdir(parents=True,exist_ok=True)
    path.write_text(json.dumps(value,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')


def dm(root,action,**fields):
    e=dict(id='shooting-'+uuid.uuid4().hex,expected_revision=bridge.snapshot(root)['revision'],
        action=action,reason='用户授权的隔离射击验证，不写回正式战役',narration='隔离射击训练 · '+action,**fields)
    write(root/f"runtime/web/decisions/{e['id']}.json",e)
    return bridge.apply_event(root,e)


def weapon(name,mechanism,base,capacity):
    return dict(weapon=name,kind='pistol' if mechanism=='semi' else 'rifle',base_dmg=base,
                firearm={'action':mechanism,'needs_cycle':False,'jammed':False},
                ammo={'current_mag':capacity,'mag_capacity':capacity,'spare_mags':2,'magazines':[capacity,capacity//2]})


def prepare():
    if PLAYED.exists() or READY.exists():raise RuntimeError('已有试玩，不覆盖或重掷')
    manifest=[]
    for source,rel in [(SOURCE,'characters/active/坤哥.md'),(ROOT/'tests'/'fixtures'/'active_enemies'/'村民感染者F.md','assets/active_enemies/村民感染者F.md')]:
        dest=SESSION/'originals'/rel;dest.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(source,dest)
        manifest.append(dict(source=str(source),relative=rel,sha256=hashlib.sha256(source.read_bytes()).hexdigest()))
    write(SESSION/'source-manifest.json',manifest)
    dest=PLAYED/'characters/active/坤哥.md';dest.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(SOURCE,dest)
    enemies=[]
    for i,p in enumerate(([4,2],[4,3],[4,4],[5,1],[5,2],[5,3],[5,4],[6,2]),1):
        uid=f'感染者靶位{i}';rel=f'assets/active_enemies/{uid}.md';dest=PLAYED/rel;dest.parent.mkdir(parents=True,exist_ok=True)
        shutil.copy2(ROOT/'tests'/'fixtures'/'active_enemies'/'村民感染者F.md',dest)
        # Drill clones retain the source's stats/skills; identity and stationary behavior are explicit fixtures.
        dest.write_text(dice.patch_fields(dest.read_text(encoding='utf-8'),{'id':uid,'ai_behavior':'guard_position'}),encoding='utf-8')
        enemies.append(dict(path=rel,type='enemy',side='enemy',position=p,disclose=['hp','status'],group='drill'))
    dm(PLAYED,'scene',scene='坤哥 · 射击训练（隔离副本）',viewer='坤哥',rules={'untrained':'lowest','exits':['0,3']},
        board={'cols':17,'rows':13,'terrain':{'3,1':{'type':'cover'},'7,0':{'type':'wall'}}},
        units=[dict(path='characters/active/坤哥.md',type='player',side='party',position=[1,3])]+enemies)
    guns=[weapon('训练半自动手枪','semi',3,8),weapon('训练自动步枪','auto',4,20),weapon('训练大口径栓动步枪','bolt',5,5)]
    dm(PLAYED,'patch',fields={'坤哥':{'equipment':{'stowed':{g['weapon']:g for g in guns}}}})


def start_server(root,port=0):
    out=open(SESSION/(root.name+'-server.stdout.log'),'ab',buffering=0)
    err=open(SESSION/(root.name+'-server.stderr.log'),'ab',buffering=0)
    process=subprocess.Popen([sys.executable,'-X','utf8',str(ROOT/'tools/web_bridge.py'),'--root',str(root),'serve','--port',str(port)],
        cwd=ROOT,stdout=out,stderr=err,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
    out.close();err.close()
    for _ in range(100):
        if process.poll() is not None:raise RuntimeError('服务启动失败，见 stderr')
        try:
            info=json.loads((root/'runtime/web/server.json').read_text(encoding='utf-8'))
            if info['pid']==process.pid:
                with urllib.request.urlopen(info['url']+'/api/state',timeout=1):pass
                return process,info['url']
        except (FileNotFoundError,ValueError,OSError):pass
        time.sleep(.1)
    raise RuntimeError('服务未响应')


class Play:
    def __init__(self,url):self.url=url;self.lines=[];self.shots=[]
    def state(self):
        with urllib.request.urlopen(self.url+'/api/state',timeout=10) as r:return json.load(r)
    def log(self,text):
        print(text,flush=True);self.lines.append(text)
        (SESSION/'playthrough.md').write_text('# 坤哥射击实测\n\n真实卡副本，临时训练枪；原属性/技能不变。HTTP操作、真实SystemRandom d8，无 computer use。\n\n'+'\n'.join(self.lines)+'\n',encoding='utf-8')
    def post(self,path,data):
        req=urllib.request.Request(self.url+path,json.dumps(data).encode(),method='POST',
            headers={'Content-Type':'application/json','Origin':self.url,'X-TRPG-Token':self.state()['csrf']})
        with urllib.request.urlopen(req,timeout=10) as r:return json.load(r)
    def command(self,action,**payload):
        s=self.state();c=s['combat'];u=s['units'][s['viewer']]
        return dict(id='input-'+uuid.uuid4().hex,expected_revision=s['revision'],card_revision=u['revision'],
                    combat_id=c['id'] if c else None,turn=c['turn'] if c else None,action=action,payload=payload)
    def do(self,action,**payload):
        data=self.command(action,**payload);r=self.post('/api/action',data)
        assert r==self.post('/api/action',data),'重复操作结果变化'
        self.log('- '+r['narration'])
        for roll in r['rolls']:self.log('  - '+roll['label']+'：'+roll['breakdown']+'；采用 '+str(roll['evaluated_total']))
        return r
    def control(self,paused):
        return self.post('/api/pause',dict(id='pause-'+uuid.uuid4().hex,combat_id=self.state()['combat']['id'],paused=paused))
    def turn(self):
        self.control(False)
        for _ in range(200):
            s=self.state();c=s['combat']
            if s['mode']!='combat':raise RuntimeError('战斗已结束')
            if c['pending_effects'] or c.get('pending_attack'):raise RuntimeError('靶场出现意外待处理事件；保留现场')
            if c['order'][c['cursor']]==s['viewer']:
                self.control(True);return
            time.sleep(.1)
        raise RuntimeError('NPC未推进至玩家阶段')
    def next(self):self.do('end_turn');self.turn()
    def clear(self):
        if self.state()['firearm']['jammed']:
            self.do('clear_jam');self.next()
    def shot(self,mode):
        self.clear();s=self.state();u=s['units'][s['viewer']]
        target=next(uid for uid in s['targets'][s['attack_kind']] if s['units'][uid]['side']=='enemy')
        before=u['equipment']['ammo']['current_mag'];r=self.do('attack',target=target,fire_mode=mode)
        after=self.state()['units']['坤哥']['equipment']['ammo']['current_mag']
        details=next(d for d in r['details'] if 'rounds' in d)
        assert before-after==details['rounds']
        result=next(d for d in r['details'] if 'hit' in d)
        self.shots.append(dict(mode=mode,weapon=u['equipment']['weapon'],ammo_before=before,ammo_after=after,
                               hit=result['hit'],damage=result['damage'],event=r['id']))
        return r
    def reject(self,action,**payload):
        before=self.state()
        try:self.post('/api/action',self.command(action,**payload))
        except urllib.error.HTTPError as exc:
            assert exc.code in (400,409)
            self.log('- 预期拒绝：'+json.load(exc)['error'])
        else:raise AssertionError('非法操作未拒绝')
        assert before['revision']==self.state()['revision']


def main():
    prepare();process,url=start_server(PLAYED);p=Play(url)
    p.do('equip',gear='stored:训练半自动手枪')
    dm(PLAYED,'start');p.turn()
    shutil.copytree(PLAYED,READY,ignore=shutil.ignore_patterns('server.json','.web.lock'))
    p.log('- 开局副本已保存；先攻不重掷，原卡射击等级0保留，训练装备只属于本副本。')
    p.shot('single');p.next();p.shot('rapid');p.next();p.shot('aim');p.next()
    p.do('reload',magazine=1);p.next()
    p.do('equip',gear='stored:训练自动步枪');p.next()
    p.shot('burst');p.next();p.shot('auto');p.next()
    p.do('move',destination=[2,3]);p.reject('attack',target='感染者靶位8',fire_mode='auto');p.shot('single');p.next()
    p.do('equip',gear='stored:训练大口径栓动步枪');p.shot('single')
    before=p.state();process.terminate();process.wait(timeout=10)
    process,url=start_server(PLAYED,int(url.rsplit(':',1)[1]));p.url=url;after=p.state()
    assert before['revision']==after['revision'] and before['combat']==after['combat']
    assert after['units']['坤哥']['equipment']['firearm']['needs_cycle']
    p.log('- 射后停止并重启本局服务，同端口恢复；骰点、弹数、动作、待上膛状态完全保留。')
    p.next();p.clear()
    p.reject('attack',target='感染者靶位8',fire_mode='single')
    p.do('reload',magazine=1)
    assert p.state()['units']['坤哥']['equipment']['firearm']['needs_cycle']
    p.do('cycle',use_main=True);p.next();p.shot('aim')
    p.clear()
    dm(PLAYED,'end',outcome='dm_end')
    dm(PLAYED,'story')
    manifest=json.loads((SESSION/'source-manifest.json').read_text(encoding='utf-8'))
    assert all(hashlib.sha256(Path(x['source']).read_bytes()).hexdigest()==x['sha256'] for x in manifest)
    ready_process,ready_url=start_server(READY)
    s=p.state();write(SESSION/'result.json',dict(shots=p.shots,final_mode=s['mode'],handoff=s['handoff'],hp=s['units']['坤哥']['stats']['hp'],
        played_url=url,ready_url=ready_url,ready_pid=ready_process.pid,source_cards_unchanged=True,restart_checked=True))
    p.log('- 射击训练结束并返回剧情；源角色/敌人文件哈希未变。可玩开局：'+ready_url)


if __name__=='__main__':main()
