"""Meaningful integration checks; only temporary copies are mutated."""
import copy
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import time
import unittest
import urllib.request
import urllib.error
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'tools'))
import dice_engine as dice
import web_bridge as bridge
import web_model as model
import web_rules as rules
import web_store as store


def make_fixture(root):
    """Template-derived player is expressly a test fixture, never a real save."""
    (root/'characters/active').mkdir(parents=True,exist_ok=True)
    (root/'assets/active_enemies').mkdir(parents=True,exist_ok=True)
    text=(ROOT/'characters/templates/角色卡模板.md').read_text(encoding='utf-8')
    stats=dict(str=4,agi=5,con=4,per=4,int=1,wil=1,hp=29,hp_max=29,sp=4,sp_max=4,ep=20,ep_max=20,pp=0)
    text=dice.patch_fields(text,dict(id='验证角色',stats=stats,
        skills=dict(melee=2,shoot=2,evade=1,block=1,first_aid=1,construct=0),
        equipment=dict(weapon='.45ACP手枪',base_dmg=3,armor=0,
            ammo=dict(current_mag=3,mag_capacity=8,spare_mags=2,magazines=[2,8])),
        dm_secret='SECRET_FRONTMATTER_KEEP',web_status=[]))
    text+='\n## DM秘密\nSECRET_BODY_NEVER_PUBLIC\n'
    (root/'characters/active/验证角色.md').write_text(text,encoding='utf-8')
    for p in (ROOT/'tests'/'fixtures'/'active_enemies').glob('*.md'):
        shutil.copy2(p,root/'assets/active_enemies'/p.name)
    return text


class Integration(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory()
        self.root=Path(self.temp.name)
        self.original=make_fixture(self.root)
        self.counter=0
        self.rng=patch.object(dice.random.SystemRandom,'randint',return_value=2)
        self.rng.start()
        self.addCleanup(self.rng.stop)
        self.addCleanup(self.temp.cleanup)
        self.scene()

    def state(self):
        return bridge.snapshot(self.root)

    def event(self,action,**kw):
        self.counter+=1
        return dict(id=f'test-event-{self.counter:04}',expected_revision=self.state()['revision'],
                    action=action,reason='TEST_PRIVATE_REASON',narration='隔离验证：'+action,**kw)

    def apply(self,action,**kw):
        e=self.event(action,**kw)
        return bridge.apply_event(self.root,e)

    def scene(self):
        self.apply('scene',scene='隔离验证场景',viewer='验证角色',rules={'untrained':'sum','firearms':'legacy'},units=[
            dict(path='characters/active/验证角色.md',type='player',side='party',position=[1,2]),
            dict(path='assets/active_enemies/村民感染者F.md',type='enemy',side='enemy',position=[5,2],disclose=['hp'],group='villagers'),
            dict(path='assets/active_enemies/村民感染者G.md',type='enemy',side='enemy',position=[6,2],group='villagers')])

    def submit(self,kind='free',text='先暂停观察',payload=None):
        s=self.state(); self.counter+=1
        r=dict(id=f'request-test-{self.counter:04}',kind=kind,text=text,payload=payload or {},
               card_revision=s['units']['验证角色']['revision'],combat_id=s['combat']['id'] if s['combat'] else None,
               turn=s['combat']['turn'] if s['combat'] else None)
        return r,bridge.submit(self.root,r)

    def control(self,paused):
        self.counter+=1
        return bridge.pause(self.root,dict(id=f'control-test-{self.counter:04}',combat_id=self.state()['combat']['id'],paused=paused))

    def test_complete_flow_from_real_enemy_cards(self):
        e=self.event('start'); first=bridge.apply_event(self.root,e)
        self.assertEqual(first,bridge.apply_event(self.root,e))
        self.assertEqual(len(first['rolls']),2)  # player and one shared monster initiative
        s=self.state();self.assertEqual(s['combat']['order'][0],'验证角色')
        self.assertEqual(s['units']['村民感染者F']['stats']['hp'],13)
        r,_=self.submit('action','移动到选定格',{'action':'move','destination':[2,2]})
        self.assertEqual(bridge.submit(self.root,r)['id'],r['id'])
        self.apply('move',actor='验证角色',destination=[2,2],request_id=r['id'])
        self.assertEqual(self.state()['units']['验证角色']['actions']['movement'],2)
        attack=self.event('attack',actor='验证角色',target='村民感染者F',kind='pistol',defense='tank')
        result=bridge.apply_event(self.root,attack)
        self.assertEqual(result,bridge.apply_event(self.root,attack))
        s=self.state();self.assertEqual(s['units']['验证角色']['equipment']['ammo']['current_mag'],2)
        self.assertEqual(s['units']['验证角色']['actions']['main'],0)
        self.assertLessEqual(s['units']['村民感染者F']['stats']['hp'],0)
        self.apply('end_turn',actor='验证角色')
        self.control(True); cursor=copy.deepcopy(self.state()['combat'])
        r,_=self.submit()
        self.apply('reply',request_id=r['id'])
        self.assertEqual(cursor,self.state()['combat'])
        with self.assertRaises(store.Conflict): self.apply('advance',actor='村民感染者F')
        self.control(False)
        self.apply('advance',actor='村民感染者F')
        self.apply('move',actor='村民感染者G',destination=[5,3])
        self.control(True)
        frozen=self.state()['combat'];self.assertEqual(frozen['order'][frozen['cursor']],'村民感染者G')
        with self.assertRaises(store.Conflict): self.apply('end_turn',actor='村民感染者G')
        self.control(False);self.apply('end_turn',actor='村民感染者G')
        self.assertEqual(self.state()['combat']['round'],2)
        self.apply('reload',actor='验证角色',magazine=1)
        ammo=self.state()['units']['验证角色']['equipment']['ammo']
        self.assertEqual(ammo['current_mag'],8);self.assertEqual(ammo['magazines'],[2,2])
        self.apply('end',outcome='dm_end')
        self.assertEqual(self.state()['mode'],'story')
        self.assertEqual(self.state()['handoff']['status'],'awaiting_dm_story')
        self.apply('story')
        self.assertEqual(self.state()['handoff']['status'],'acknowledged')
        self.assertTrue((self.root/'logs/session/web_story.md').exists())
        self.assertTrue((self.root/'saves/save_web_current.md').exists())

    def test_private_projection(self):
        public=json.dumps(self.state(),ensure_ascii=False)
        for secret in ('SECRET_FRONTMATTER','SECRET_BODY','TEST_PRIVATE_REASON','aggressive_nearest','dm_secret'):
            self.assertNotIn(secret,public)
        f=self.state()['units']['村民感染者F'];g=self.state()['units']['村民感染者G']
        self.assertEqual(set(f['stats']),{'hp','hp_max'})
        self.assertNotIn('stats',g);self.assertNotIn('equipment',g)
        self.assertNotIn('path',f)

    def test_item_accept_reject_and_repeat(self):
        item=self.state()['units']['验证角色']['inventory'][0]
        payload=dict(item_id=item['item_id'],quantity=1,operation='使用')
        request,_=self.submit('item','申请使用水',payload)
        self.assertEqual(self.state()['units']['验证角色']['inventory'][0]['quantity'],2)
        with self.assertRaises(store.Conflict):self.submit('item','重复申请',payload)
        e=self.event('item',actor='验证角色',request_id=request['id'],item_id=item['item_id'],delta=-1)
        bridge.apply_event(self.root,e);bridge.apply_event(self.root,e)
        self.assertEqual(self.state()['units']['验证角色']['inventory'][0]['quantity'],1)
        request,_=self.submit('item','再次申请',payload)
        self.apply('reply',request_id=request['id'],decision='rejected')
        self.assertEqual(self.state()['units']['验证角色']['inventory'][0]['quantity'],1)
        with self.assertRaises(ValueError):self.submit('item','超量申请',dict(payload,quantity=99))
        text=(self.root/'characters/active/验证角色.md').read_text(encoding='utf-8')
        self.assertIn('SECRET_FRONTMATTER_KEEP',text);self.assertIn('SECRET_BODY_NEVER_PUBLIC',text)

    def test_conflict_no_partial_changes(self):
        self.apply('start');e=self.event('attack',actor='验证角色',target='村民感染者F',kind='pistol',defense='tank')
        path=self.root/'characters/active/验证角色.md'
        path.write_text(path.read_text(encoding='utf-8')+'\nExternal edit\n',encoding='utf-8')
        with self.assertRaises(store.Conflict):bridge.apply_event(self.root,e)
        self.assertEqual(model.parse_card(path.read_text(encoding='utf-8'))['equipment']['ammo']['current_mag'],3)
        self.apply('sync')
        stale=self.event('reply');self.submit()
        with self.assertRaises(store.Conflict):bridge.apply_event(self.root,stale)

    def test_crash_recovery_does_not_reroll(self):
        self.apply('start')
        e=self.event('attack',actor='验证角色',target='村民感染者F',kind='pistol',defense='tank')
        original=store.atomic_write
        def broken(path,data):
            if path.name=='state.json': raise OSError('simulated power interruption')
            original(path,data)
        with patch.object(store,'atomic_write',side_effect=broken):
            with self.assertRaises(OSError): bridge.apply_event(self.root,e)
        self.assertTrue((self.root/'runtime/web/transaction.json').exists())
        with patch.object(dice,'roll_from_pool',side_effect=AssertionError('must not reroll')):
            recovered=bridge.apply_event(self.root,e)
        self.assertEqual(recovered['status'],'written')
        self.assertEqual(self.state()['units']['验证角色']['equipment']['ammo']['current_mag'],2)
        self.assertFalse((self.root/'runtime/web/transaction.json').exists())
        logs=(self.root/'logs/system/web_events.md').read_text(encoding='utf-8')
        self.assertEqual(logs.count('## '+e['id']+' '),1)

    def test_recovery_refuses_third_party_edit(self):
        e=self.event('patch',numbers={'验证角色':{'hp':-1}})
        original=store.atomic_write
        def broken(path,data):
            if path.name=='state.json': raise OSError('interruption')
            original(path,data)
        with patch.object(store,'atomic_write',side_effect=broken):
            with self.assertRaises(OSError):bridge.apply_event(self.root,e)
        path=self.root/'characters/active/验证角色.md'
        path.write_text(path.read_text(encoding='utf-8')+'\nConcurrent edit\n',encoding='utf-8')
        with self.assertRaises(store.Conflict):self.state()
        self.assertIn('Concurrent edit',path.read_text(encoding='utf-8'))

    def test_pause_does_not_consume_or_advance(self):
        self.apply('start');self.apply('end_turn',actor='验证角色')
        before=json.dumps(self.state()['units'],ensure_ascii=False)
        for _ in range(3):self.state()
        with self.assertRaises(store.Conflict):self.apply('move',actor='村民感染者F',destination=[4,2])
        self.assertEqual(before,json.dumps(self.state()['units'],ensure_ascii=False))

    def test_corrupt_state_no_reset(self):
        path=self.root/'runtime/web/state.json';path.write_text('{broken',encoding='utf-8')
        with self.assertRaises(store.Conflict):self.state()
        self.assertEqual(path.read_text(),'{broken')

    def test_path_boundaries(self):
        for p in ('../escape','C:/outside','runtime/../../outside'):
            with self.assertRaises(ValueError):store.safe_path(self.root,p)
        with self.assertRaises(ValueError):self.apply('patch',markdown=[dict(path='.env',sha256=None,find='x',replace='y')])

    def test_failed_request_is_not_saved_or_consumed(self):
        item=self.state()['units']['验证角色']['inventory'][0]
        request,_=self.submit('item','使用一瓶水',dict(item_id=item['item_id'],quantity=1))
        e=self.event('item',actor='验证角色',request_id=request['id'],item_id=item['item_id'],delta=-2)
        with self.assertRaises(ValueError):bridge.apply_event(self.root,e)
        bridge.mark_failure(self.root,e,'rejected count')
        self.assertEqual(self.state()['requests'][-1]['status'],'write_failed')
        self.assertEqual(self.state()['units']['验证角色']['inventory'][0]['quantity'],2)

    def test_id_collision_and_action_budget(self):
        self.apply('start')
        e=self.event('sprint',actor='验证角色');bridge.apply_event(self.root,e)
        with self.assertRaises(store.Conflict):bridge.apply_event(self.root,dict(e,narration='different'))
        with self.assertRaises(ValueError):self.apply('attack',actor='验证角色',target='村民感染者F',kind='pistol',defense='tank')
        self.assertEqual(self.state()['units']['验证角色']['equipment']['ammo']['current_mag'],3)

    def test_resource_underflow_does_not_write(self):
        with self.assertRaises(ValueError):self.apply('patch',numbers={'验证角色':{'stats.sp':-99}})
        self.assertEqual(self.state()['units']['验证角色']['stats']['sp'],4)

    def test_inventory_id_survives_unrelated_edit_and_dm_revalidation(self):
        item=self.state()['units']['验证角色']['inventory'][0]
        req,_=self.submit('item','使用一瓶水',dict(item_id=item['item_id'],quantity=1))
        self.apply('patch',fields={'验证角色':{'web_status':['强化']}})
        self.assertEqual(self.state()['units']['验证角色']['inventory'][0]['item_id'],item['item_id'])
        self.apply('item',actor='验证角色',request_id=req['id'],item_id=item['item_id'],delta=-1,revalidate_request=True)
        self.assertEqual(self.state()['units']['验证角色']['inventory'][0]['quantity'],1)

    def test_equipment_patch_keeps_unknown_fields(self):
        self.apply('patch',fields={'验证角色':{'equipment':{'unknown_tag':'keep'}}})
        self.apply('patch',fields={'验证角色':{'equipment':{'weapon':'铁管'}}})
        self.assertEqual(self.state()['units']['验证角色']['equipment']['unknown_tag'],'keep')
        self.assertIn('ammo',self.state()['units']['验证角色']['equipment'])

    def test_existing_markdown_and_save_scope(self):
        import save_manager
        files=save_manager.collect_scope_files(self.root)
        relative={f.relative for f in files}
        self.assertIn('runtime/web/state.json',relative)
        self.assertIn('assets/active_enemies/村民感染者F.md',relative)
        self.assertNotIn('runtime/.web.lock',relative)


class HttpBoundary(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp=tempfile.TemporaryDirectory();cls.root=Path(cls.temp.name)
        cls.proc=subprocess.Popen([sys.executable,'-X','utf8',str(ROOT/'tools/web_bridge.py'),'--root',str(cls.root),'serve'],
            stdout=subprocess.PIPE,stderr=subprocess.PIPE,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
        marker=cls.root/'runtime/web/server.json'
        for _ in range(100):
            if marker.exists():break
            if cls.proc.poll() is not None:raise RuntimeError(cls.proc.stderr.read().decode())
            time.sleep(.05)
        cls.url=json.loads(marker.read_text())['url']
        cls.state=json.load(urllib.request.urlopen(cls.url+'/api/state'))

    @classmethod
    def tearDownClass(cls):
        cls.proc.terminate();cls.proc.communicate(timeout=5);cls.temp.cleanup()

    def post(self,path,body,origin=None,token=None):
        return urllib.request.urlopen(urllib.request.Request(self.url+path,data=json.dumps(body).encode(),
            headers={'Content-Type':'application/json','Origin':origin or self.url,'X-TRPG-Token':token or self.state['csrf']}))

    def test_no_raw_files_or_dm_endpoint(self):
        for path in ('/.env','/characters/active/private.md','/runtime/web/state.json','/../README.md'):
            with self.assertRaises(urllib.error.HTTPError) as err:urllib.request.urlopen(self.url+path)
            self.assertEqual(err.exception.code,404)
        with self.assertRaises(urllib.error.HTTPError) as err:self.post('/api/apply',{'action':'start'})
        self.assertEqual(err.exception.code,404)

    def test_origin_token_and_host(self):
        for origin,token in (('https://outside.invalid',None),(None,'wrong')):
            with self.assertRaises(urllib.error.HTTPError) as err:self.post('/api/request',{},origin,token)
            self.assertEqual(err.exception.code,403)
        req=urllib.request.Request(self.url+'/api/state',headers={'Host':'attacker.invalid'})
        with self.assertRaises(urllib.error.HTTPError) as err:urllib.request.urlopen(req)
        self.assertEqual(err.exception.code,403)

    def test_http_submit_retry_roundtrip(self):
        body=dict(id='http-request-0001',kind='free',text='HTTP isolated test',payload={})
        first=json.load(self.post('/api/request',body));second=json.load(self.post('/api/request',body))
        self.assertEqual(first,second)
        snapshot=json.load(urllib.request.urlopen(self.url+'/api/state'))
        self.assertEqual(len(snapshot['requests']),1)
        self.assertEqual(snapshot['mode'],'story')


class RulesAndAdapters(unittest.TestCase):
    def test_intro_metadata_table_without_section_heading(self):
        with tempfile.TemporaryDirectory() as directory:
            root=Path(directory); text=make_fixture(root)
            text=text.replace('## 基本信息\n\n| 项目 | 内容 |', '| 基本信息 | 内容 |')
            text=text.replace('| **姓名** | |', '| **姓名** | 黄坤（坤哥） |')
            text=text.replace('| **控制者** | [玩家名] |', '| **控制者** | 玩家 |')
            text+='\n## DM秘密\n\n| 基本信息 | 内容 |\n|---|---|\n| 姓名 | 不得覆盖公开姓名 |\n'
            path=root/'characters/active/验证角色.md';path.write_text(text,encoding='utf-8')
            unit=model.card(store.Batch(store.Store(root)),'characters/active/验证角色.md')
            self.assertEqual(unit['name'],'黄坤（坤哥）')
            self.assertEqual(unit['controller'],'玩家')
            self.assertEqual(len(unit['inventory']),3)
            self.assertEqual(path.read_text(encoding='utf-8'),text)

    def test_dice_explosion_and_crit_count(self):
        values=[8,2,3,7]
        result=dice.roll_from_pool('2d8 vs DN8',values)
        self.assertEqual(result['total'],13)
        self.assertEqual(result['crits_count'],1)
        self.assertFalse(result['is_crit'])
        self.assertEqual(values,[7])
        with self.assertRaises(ValueError):dice.roll_from_pool('1d6',[2])

    def test_legacy_pool_parsing_and_shortage_atomic(self):
        text='2026-11-03 21:17:26\nd8:\n  4, 8, 2\n共 3 个 d8。\n---\nd8:\n  5, 6\n'
        self.assertEqual(dice.parse_pool(text),[4,8,2,5,6])
        values=[8]
        with self.assertRaises(ValueError):dice.roll_from_pool('1d8',values)
        self.assertEqual(values,[8])

    def test_yaml_preserves_body_comments_unknown_fields(self):
        text='---\nid: x\nstats:\n  hp: 12 # note\n  hp_max: 20\nequipment:\n  ammo:\n    current_mag: 1\n    magazines: [4, 8]\nsecret: untouched\n---\n\nBODY KEEP\n'
        changed=dice.patch_fields(text,{'stats.hp':11,'equipment.ammo':dict(current_mag=4,magazines=[1,8])})
        self.assertIn('hp: 11 # note',changed)
        self.assertIn('secret: untouched',changed)
        self.assertTrue(changed.endswith('\n\nBODY KEEP\n'))

    def test_hex_range_cover_and_weighted_path(self):
        board=dict(cols=17,rows=13,terrain={'2,1':{'type':'wall'},'1,1':{'type':'difficult'}})
        u=dict(id='a',position=[0,1],side='party',stats={'hp':20,'hp_max':20},status=[],actions={'movement':3,'sub':1})
        v=dict(id='b',position=[3,1],side='enemy',stats={'hp':20},tier=1)
        units={'a':u,'b':v}
        self.assertEqual(rules.distance([0,0],[3,-2]),3)
        route=rules.movement(board,units,'a',[1,1]);self.assertEqual(route['cost'],2)
        with self.assertRaises(ValueError):rules.attack_geometry(board,units,'a','b','pistol')
        board['terrain']['2,1']={'type':'cover'}
        self.assertEqual(rules.attack_geometry(board,units,'a','b','pistol')['cover'],1)
        with self.assertRaises(ValueError):rules.attack_geometry(board,units,'a','b','melee')


if __name__=='__main__':unittest.main(verbosity=2)
