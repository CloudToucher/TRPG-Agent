"""Direct game integration against isolated real enemy cards, never live saves."""
import copy
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'tools'))
from test_web_bridge import make_fixture
import web_bridge as b
import dynamic_game as game
import web_store as store
import dice_engine as dice


def setup(root):
    make_fixture(root)
    b.apply_event(root,dict(id='dynamic-scene-001',expected_revision=0,action='scene',reason='isolated test',narration='隔离验证 · 当前真实敌人卡副本',scene='隔离验证战场',viewer='验证角色',rules={'untrained':'sum','firearms':'legacy'},board={'cols':9,'rows':7,'terrain':{'3,0':{'type':'wall'}}},units=[
        dict(path='characters/active/验证角色.md',type='player',side='party',position=[1,2]),
        dict(path='assets/active_enemies/村民感染者F.md',type='enemy',side='enemy',position=[5,2],disclose=['hp'],group='villagers'),
        dict(path='assets/active_enemies/村民感染者G.md',type='enemy',side='enemy',position=[6,2],group='villagers')]))


class Dynamic(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();self.addCleanup(self.temp.cleanup)
        self.root=Path(self.temp.name);setup(self.root);self.n=0
        rng=patch.object(dice.random.SystemRandom,'randint',return_value=2);rng.start();self.addCleanup(rng.stop)
        self.start()

    def state(self):return game.snapshot(self.root)
    def start(self):
        b.apply_event(self.root,dict(id='dynamic-start-001',expected_revision=b.snapshot(self.root)['revision'],action='start',reason='test',narration='进入战斗'))
    def command(self,action,**payload):
        self.n+=1;s=self.state()
        return dict(id='dynamic-input-'+str(self.n).zfill(4),action=action,payload=payload,expected_revision=s['revision'],card_revision=s['units'][s['viewer']]['revision'],combat_id=s['combat']['id'],turn=s['combat']['turn'])
    def do(self,action,**payload):return game.action(self.root,self.command(action,**payload))
    def pause(self,value):
        self.n+=1;return b.pause(self.root,dict(id='dynamic-pause-'+str(self.n),combat_id=self.state()['combat']['id'],paused=value))

    def test_direct_action_idempotency_and_ammo(self):
        move=self.command('move',destination=[2,2]);game.action(self.root,move);game.action(self.root,move)
        self.assertEqual(self.state()['units']['验证角色']['actions']['movement'],2)
        attack=self.command('attack',target='村民感染者F');first=game.action(self.root,attack)
        self.assertEqual(first,game.action(self.root,attack))
        self.assertEqual(self.state()['units']['验证角色']['equipment']['ammo']['current_mag'],2)
        self.assertEqual(self.state()['requests'],[])
        self.assertFalse(any('d6' in r['expr_resolved'] for r in first['rolls']))
        with self.assertRaises(store.Conflict):game.action(self.root,dict(attack,payload={'target':'村民感染者G'}))

    def test_saved_npc_cursor_pause_defense_and_return_to_story(self):
        self.do('attack',target='村民感染者F');self.do('end_turn')
        frozen=copy.deepcopy(self.state()['combat']);game.npc_step(self.root)
        self.assertEqual(frozen,self.state()['combat'])
        self.pause(False);game.npc_step(self.root) # incapacitated F
        self.assertEqual(self.state()['combat']['order'][self.state()['combat']['cursor']],'村民感染者G')
        game.npc_step(self.root) # G moves, state saved before animation
        self.pause(True);frozen=copy.deepcopy(self.state()['combat']);game.npc_step(self.root)
        request=dict(id='dynamic-note-001',kind='free',text='我想到一个办法',payload={})
        b.submit(self.root,request);b.submit(self.root,request)
        self.assertEqual(frozen,self.state()['combat']);self.pause(False)
        for _ in range(8):
            game.npc_step(self.root)
            if self.state()['combat'].get('pending_attack'):break
            if self.state()['combat']['order'][self.state()['combat']['cursor']]=='验证角色':
                self.do('end_turn')
        pending=self.state()['combat'].get('pending_attack');self.assertIsNotNone(pending)
        defense=self.command('defend',attack_id=pending['id'],defense='evade')
        result=game.action(self.root,defense);self.assertEqual(result,game.action(self.root,defense))
        self.assertNotIn('pending_attack',self.state()['combat']);game.npc_step(self.root)
        self.do('attack',target='村民感染者G')
        self.assertEqual(self.state()['mode'],'story')
        self.assertEqual(self.state()['handoff']['outcome'],'victory')
        self.assertTrue((self.root/'saves/save_web_current.md').exists())
        self.assertTrue((self.root/'logs/session/web_story.md').exists())

    def test_crash_recovery_direct_input_never_rerolls(self):
        data=self.command('attack',target='村民感染者F');original=store.atomic_write
        def fail(path,content):
            if path.name=='state.json':raise OSError('power cut')
            return original(path,content)
        with patch.object(store,'atomic_write',side_effect=fail):
            with self.assertRaises(OSError):game.action(self.root,data)
        with patch.object(dice,'roll_from_pool',side_effect=AssertionError('reroll')):receipt=game.action(self.root,data)
        self.assertEqual(receipt['status'],'written');self.assertEqual(self.state()['units']['验证角色']['equipment']['ammo']['current_mag'],2)

    def test_external_edit_preserves_actions_and_pauses(self):
        self.do('move',destination=[2,2]);before=self.state()['units']['验证角色']
        path=self.root/'characters/active/验证角色.md';path.write_text(path.read_text(encoding='utf-8')+'\nAI扩写的秘密，不得公开\n',encoding='utf-8')
        after=self.state();self.assertEqual(before['actions'],after['units']['验证角色']['actions'])
        self.assertEqual(before['position'],after['units']['验证角色']['position']);self.assertTrue(after['combat']['paused'])
        self.assertNotIn('AI扩写的秘密',json.dumps(after,ensure_ascii=False))

    def test_inventory_selection_keeps_individual_magazines(self):
        path=self.root/'characters/active/验证角色.md';text=path.read_text(encoding='utf-8')
        eq=b.parse_card(text)['equipment'];eq.update(sidearm={'weapon':'砍刀','base_dmg':2},private_mark='KEEP')
        text=dice.patch_fields(text,{'equipment':eq})
        path.write_text(text,encoding='utf-8');self.state()
        self.do('equip',gear='sidearm');s=self.state();eq=s['units']['验证角色']['equipment']
        self.assertEqual(eq['weapon'],'砍刀');self.assertNotIn('ammo',eq);self.assertEqual(eq['private_mark'],'KEEP')
        self.do('equip',gear='stored:.45ACP手枪',use_main=True)
        eq=self.state()['units']['验证角色']['equipment'];self.assertEqual(eq['ammo']['magazines'],[2,8]);self.assertEqual(eq['ammo']['current_mag'],3)
        with self.assertRaises(ValueError):self.do('reload',magazine=8)

    def test_no_browser_supplied_damage_or_npc_authority(self):
        data=self.command('attack',target='村民感染者F',damage_context=999,numbers={'hp':999},actor='村民感染者G')
        result=game.action(self.root,data)
        self.assertLess(max(len(r['rolls']) for r in result['rolls']),30)
        self.assertNotIn('SECRET',json.dumps(self.state()))
        with self.assertRaises(ValueError):self.do('patch',numbers={'验证角色':{'hp':100}})

    def test_extension_reloads_without_turn_reset(self):
        tools=self.root/'tools';tools.mkdir()
        extension=tools/'game_extensions.py'
        extension.write_text("API_VERSION=1\ndef mark(judge, actor, payload):\n    judge.spend(actor,'main')\n    judge.numeric(actor['id'],{'sp':-1})\nACTIONS={'test_focus':{'label':'验证专注','target':'self','cost':'main','handler':mark}}\n",encoding='utf-8')
        path=self.root/'characters/active/验证角色.md';path.write_text(dice.patch_fields(path.read_text(encoding='utf-8'),{'web_abilities':['test_focus']}),encoding='utf-8')
        self.assertEqual(self.state()['abilities'][0]['label'],'验证专注')
        self.do('ability',ability='test_focus',payload={})
        self.assertEqual(self.state()['units']['验证角色']['stats']['sp'],3)
        extension.write_text(extension.read_text(encoding='utf-8').replace('验证专注','修改后的能力名'),encoding='utf-8')
        self.assertEqual(self.state()['abilities'][0]['label'],'修改后的能力名')
        self.assertEqual(self.state()['units']['验证角色']['actions']['main'],0)

    def test_drop_pickup_and_sprint_keep_resource_accounts(self):
        item=self.state()['units']['验证角色']['inventory'][0]
        self.do('item',item_id=item['item_id'],operation='drop',quantity=1)
        ground=self.state()['ground_items'][0]
        command=self.command('pickup',ground_id=ground['id'],quantity=1)
        game.action(self.root,command);game.action(self.root,command)
        self.assertEqual(self.state()['units']['验证角色']['inventory'][0]['quantity'],2)
        self.assertEqual(self.state()['ground_items'],[])
        self.assertEqual(self.state()['units']['验证角色']['actions']['sub'],0)
        self.do('sprint');self.do('move',destination=[2,2])
        self.assertEqual(self.state()['units']['验证角色']['actions']['movement'],2)

    def test_sprint_before_first_move_preserves_extra_distance(self):
        self.do('sprint');self.do('move',destination=[2,2])
        self.assertEqual(self.state()['units']['验证角色']['actions']['movement'],5)

    def test_declared_item_effect_and_rejection_leave_cards_intact(self):
        path=self.root/'characters/active/验证角色.md'
        text=path.read_text(encoding='utf-8')
        text=dice.patch_fields(text,{'web_status':['出血']});path.write_text(text,encoding='utf-8')
        bandage=next(i for i in self.state()['units']['验证角色']['inventory'] if i['name']=='绷带')
        command=self.command('item',item_id=bandage['item_id'],operation='止血',quantity=1)
        game.action(self.root,command);game.action(self.root,command)
        s=self.state();self.assertNotIn('出血',s['units']['验证角色']['status'])
        self.assertEqual(next(i for i in s['units']['验证角色']['inventory'] if i['name']=='绷带')['quantity'],1)
        with self.assertRaises(ValueError):self.do('item',item_id=bandage['item_id'],operation='止血',quantity=1)
        self.assertIn('SECRET_BODY_NEVER_PUBLIC',path.read_text(encoding='utf-8'))

    def test_critical_evade_trips_attacker_without_dm_gate(self):
        s=self.state()
        b.apply_event(self.root,dict(id='critical-evade-setup',expected_revision=s['revision'],action='patch',reason='test',narration='test',units={'村民感染者F':{'position':[2,2],'disclose':['hp','status']}}))
        self.do('end_turn');self.pause(False);game.npc_step(self.root)
        pending=self.state()['combat']['pending_attack']
        with patch.object(dice.random.SystemRandom,'randint',side_effect=[2,2,2,8,8,2,2,2,2,2]):
            self.do('defend',attack_id=pending['id'],defense='evade')
        s=self.state();self.assertEqual(s['combat']['pending_effects'],[])
        self.assertIn('跌倒',s['units']['村民感染者F']['status'])
        self.assertFalse(s['combat']['paused'])
        game.npc_step(self.root)
        s=self.state();self.assertNotIn('跌倒',s['units']['村民感染者F']['status'])
        self.assertEqual(s['units']['村民感染者F']['actions']['sub'],0)
        self.assertEqual(s['units']['村民感染者F']['actions']['main'],0)


if __name__=='__main__':unittest.main()
