"""Firearm actions exercise real transactions; random boundaries are controlled here.
The separate HTTP playthrough uses unmodified SystemRandom and copied real cards.
"""
import copy
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT/'tools'))
from test_web_bridge import make_fixture
import dice_engine as dice
import web_bridge as b
import dynamic_game as game
import firearms
import web_store as store


class Shooting(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory(); self.addCleanup(temp.cleanup)
        self.root = Path(temp.name); make_fixture(self.root); self.n = 0
        self.path = self.root/'characters/active/验证角色.md'
        self.edit(self.path, {'equipment': self.equipment('semi', 3)})
        for name in ('F', 'G'):
            self.edit(self.root/f'assets/active_enemies/村民感染者{name}.md',
                      {'stats.hp': 100, 'stats.hp_max': 100, 'ai_behavior': 'guard_position',
                       'web_combat': {'defense': 'tank'}})
        rng = patch.object(dice.random.SystemRandom, 'randint', return_value=2)
        rng.start(); self.addCleanup(rng.stop)
        self.dm('scene', scene='射击事务验证', viewer='验证角色', rules={'untrained':'sum'},
                board={'cols':17, 'rows':13, 'terrain':{}}, units=[
                    dict(path='characters/active/验证角色.md', type='player', side='party', position=[1,2]),
                    dict(path='assets/active_enemies/村民感染者F.md', type='enemy', side='enemy', position=[5,2], disclose=['hp','status'],group='test'),
                    dict(path='assets/active_enemies/村民感染者G.md', type='enemy', side='enemy', position=[6,2],group='test')])
        self.dm('start')

    @staticmethod
    def equipment(action, base=4, count=12):
        return dict(weapon='测试枪'+action, kind='pistol' if action=='semi' else 'rifle', base_dmg=base,
                    armor=0, firearm={'action':action},
                    ammo={'current_mag':count, 'mag_capacity':20, 'magazines':[5,20], 'spare_mags':2})

    def edit(self, path, fields):
        path.write_text(dice.patch_fields(path.read_text(encoding='utf-8'), fields), encoding='utf-8')

    def state(self): return game.snapshot(self.root)
    def own(self): return self.state()['units']['验证角色']
    def dm(self, action, **kw):
        self.n+=1
        e=dict(id=f'shooting-dm-{self.n:04}', expected_revision=b.snapshot(self.root)['revision'],
               action=action, reason='isolated test', narration='测试 '+action, **kw)
        return b.apply_event(self.root,e)
    def command(self, action, **payload):
        self.n+=1;s=self.state();u=s['units'][s['viewer']];c=s['combat']
        return dict(id=f'shooting-input-{self.n:04}',action=action,payload=payload,
                    expected_revision=s['revision'],card_revision=u['revision'],combat_id=c['id'],turn=c['turn'])
    def do(self, action, **payload): return game.action(self.root,self.command(action,**payload))
    def equip(self, action, base=4, count=12):
        self.edit(self.path, {'equipment':self.equipment(action,base,count)})
        self.state()
    def pause(self, value):
        self.n+=1
        b.pause(self.root,dict(id=f'shooting-pause-{self.n:04}', combat_id=self.state()['combat']['id'],paused=value))
    def next_round(self):
        self.do('end_turn');self.pause(False)
        for _ in range(12):
            s=self.state();c=s['combat']
            if c['order'][c['cursor']]=='验证角色':return
            game.npc_step(self.root)
        self.fail('NPC did not finish')
    def rejection_unchanged(self, action, **payload):
        data=self.command(action,**payload);before=(self.root/'runtime/web/state.json').read_bytes();card=self.path.read_bytes()
        with patch.object(dice,'roll_from_pool',side_effect=AssertionError('invalid action rolled')):
            with self.assertRaises((ValueError,store.Conflict)):game.action(self.root,data)
        self.assertEqual(before,(self.root/'runtime/web/state.json').read_bytes());self.assertEqual(card,self.path.read_bytes())

    def test_semi_rapid_once_not_three_damage_rolls(self):
        data=self.command('attack',target='村民感染者F',fire_mode='rapid')
        first=game.action(self.root,data);self.assertEqual(first,game.action(self.root,data))
        self.assertEqual(self.own()['equipment']['ammo']['current_mag'],9)
        self.assertEqual(self.own()['actions']['main'],0);self.assertEqual(self.own()['actions']['sub'],1)
        damage=[r for r in first['rolls'] if '伤害' in r['label']]
        self.assertEqual(len(damage),1);self.assertEqual(damage[0]['dice_count'],3)
        self.rejection_unchanged('attack',target='村民感染者F',fire_mode='single')

    def test_mode_and_ammo_validation_before_any_roll(self):
        self.rejection_unchanged('attack',target='村民感染者F',fire_mode='auto')
        self.rejection_unchanged('attack',target='村民感染者F',aim=True,burst=True)
        self.rejection_unchanged('attack',target='村民感染者F',burst='true')
        self.equip('bolt');self.rejection_unchanged('attack',target='村民感染者F',burst=True)
        self.equip('auto',count=2);self.rejection_unchanged('attack',target='村民感染者F',fire_mode='burst')
        self.do('attack',target='村民感染者F',fire_mode='single')
        self.assertEqual(self.own()['equipment']['ammo']['current_mag'],1)

    def test_auto_costs_both_actions_and_six_rounds(self):
        self.equip('auto')
        first=self.do('attack',target='村民感染者F',fire_mode='auto')
        u=self.own();self.assertEqual(u['equipment']['ammo']['current_mag'],6)
        self.assertEqual((u['actions']['main'],u['actions']['sub'],u['actions']['movement']),(0,0,0))
        self.assertEqual(first['rolls'][0]['dice_count'],7)
        self.assertEqual(first['rolls'][-1]['dice_count'],5)
        self.next_round();self.do('move',destination=[2,2])
        self.rejection_unchanged('attack',target='村民感染者F',fire_mode='auto')

    def test_bolt_cycle_survives_reload_equip_and_round(self):
        self.equip('bolt',base=5,count=5)
        self.do('attack',target='村民感染者F')
        self.assertTrue(self.own()['equipment']['firearm']['needs_cycle'])
        self.do('reload',magazine=1)
        self.assertTrue(self.own()['equipment']['firearm']['needs_cycle'])
        self.next_round()
        self.do('equip',gear='held');self.do('equip',gear='stored:测试枪bolt')
        self.rejection_unchanged('attack',target='村民感染者F')
        self.do('cycle',use_main=True)
        self.assertFalse(self.own()['equipment']['firearm']['needs_cycle'])
        self.assertEqual(self.own()['equipment']['ammo']['current_mag'],20)
        self.next_round();self.do('attack',target='村民感染者F')
        data=self.command('cycle');first=game.action(self.root,data);self.assertEqual(first,game.action(self.root,data))
        self.assertFalse(self.own()['equipment']['firearm']['needs_cycle'])
        self.assertEqual(self.own()['equipment']['ammo']['current_mag'],19)

    def test_firearm_fumble_is_saved_jam_not_ai_gate(self):
        with patch.object(dice.random.SystemRandom,'randint',side_effect=[1,1,2,2,2]):
            self.do('attack',target='村民感染者F')
        self.assertTrue(self.own()['equipment']['firearm']['jammed'])
        self.assertEqual(self.state()['combat']['pending_effects'],[])
        self.assertEqual(self.own()['equipment']['ammo']['current_mag'],11)
        self.do('clear_jam');self.assertFalse(self.own()['equipment']['firearm']['jammed'])
        self.rejection_unchanged('clear_jam')

    def test_new_damage_ignores_per_skill_but_old_policy_preserved(self):
        eq=self.equipment('semi',base=3);shot=firearms.mode(eq,{})
        self.assertEqual(firearms.damage_dice(eq,{'per':6},4,1,shot),2)
        self.assertEqual(firearms.damage_dice(eq,{'per':6},4,1,shot,policy='legacy'),12)
        self.assertEqual(firearms.damage_dice(eq,{'per':6},4,99,shot),1)
        self.assertEqual(self.state()['firearm']['policy'],firearms.VERSION)
        self.assertIn('SECRET_BODY_NEVER_PUBLIC',self.path.read_text(encoding='utf-8'))

    def test_auto_transaction_recovery_never_rerolls(self):
        self.equip('auto');data=self.command('attack',target='村民感染者F',fire_mode='auto');original=store.atomic_write
        def fail(path,content):
            if path.name=='state.json':raise OSError('interrupted write')
            return original(path,content)
        with patch.object(store,'atomic_write',side_effect=fail):
            with self.assertRaises(OSError):game.action(self.root,data)
        with patch.object(dice,'roll_from_pool',side_effect=AssertionError('reroll')):
            result=game.action(self.root,data)
        self.assertEqual(result['status'],'written');self.assertEqual(self.own()['equipment']['ammo']['current_mag'],6)
        self.assertEqual(self.own()['actions']['main'],0);self.assertEqual(self.own()['actions']['sub'],0)

    def test_npc_reload_pending_pause_and_bolt_cycle(self):
        enemy=self.root/'assets/active_enemies/村民感染者F.md'
        self.edit(enemy,{'equipment':self.equipment('bolt',count=0)})
        self.state();self.do('end_turn');self.pause(False)
        game.npc_step(self.root)  # Reload first, preserving its main action.
        s=self.state();self.assertNotIn('pending_attack',s['combat'])
        self.pause(True);before=(self.root/'runtime/web/state.json').read_bytes()
        for _ in range(3):game.npc_step(self.root)
        self.assertEqual(before,(self.root/'runtime/web/state.json').read_bytes())
        self.pause(False);game.npc_step(self.root)
        self.assertNotIn('pending_attack',self.state()['combat'])
        self.assertTrue(b.parse_card(enemy.read_text(encoding='utf-8'))['equipment']['firearm']['needs_cycle'])
        for _ in range(5):game.npc_step(self.root)
        self.do('end_turn');game.npc_step(self.root)  # Bolt consumes next sub action.
        fm=b.parse_card(enemy.read_text(encoding='utf-8'))
        self.assertFalse(fm['equipment']['firearm']['needs_cycle'])
        result=game.npc_step(self.root);self.assertEqual(result['action'],'attack')
        self.assertNotIn('pending_attack',self.state()['combat'])

    def test_wall_and_long_range_preserve_shooting_rules(self):
        self.dm('patch',terrain={'3,2':{'type':'wall'}})
        self.rejection_unchanged('attack',target='村民感染者F')
        self.dm('patch',terrain={'3,2':{'type':'normal'}},units={'村民感染者F':{'position':[11,2]}})
        result=self.do('attack',target='村民感染者F',fire_mode='single')
        self.assertEqual(result['rolls'][0]['dice_count'],3)  # PER4 + skill1 - range2

    def test_cli_envelope_can_be_reused_without_mutation(self):
        self.n+=1;e=dict(id=f'shooting-cli-{self.n:04}', expected_revision=self.state()['revision'],action='attack',
            actor='验证角色',target='村民感染者F',kind='pistol',defense='tank',reason='test',narration='original')
        before=copy.deepcopy(e);first=b.apply_event(self.root,e)
        self.assertEqual(e,before);self.assertEqual(first,b.apply_event(self.root,e))

    def test_npc_auto_mode_is_frozen_and_deducted_once(self):
        enemy=self.root/'assets/active_enemies/村民感染者F.md'
        self.edit(enemy,{'equipment':self.equipment('auto'), 'web_combat':{'defense':'tank','fire_mode':'auto'}})
        self.state();self.do('end_turn');self.pause(False)
        before=b.parse_card(enemy.read_text(encoding='utf-8'))['equipment']['ammo']['current_mag']
        result=game.npc_step(self.root)
        self.assertNotIn('pending_attack',self.state()['combat'])
        self.assertEqual(b.parse_card(enemy.read_text(encoding='utf-8'))['equipment']['ammo']['current_mag'],before-6)
        npc=self.state()['units']['村民感染者F']
        self.assertEqual((npc['actions']['main'],npc['actions']['sub']),(0,0))
        self.assertEqual(next(d['fire_mode'] for d in result['details'] if 'fire_mode' in d),'auto')

    def test_precision_critical_adds_one_die_not_multiplier(self):
        # PER4 + skill1 - precise1 = 4; two exploding 8s trigger a critical.
        with patch.object(dice.random.SystemRandom,'randint',side_effect=[8,8,2,2]+[2]*12):
            result=self.do('attack',target='村民感染者F',fire_mode='aim')
        damage=[r for r in result['rolls'] if '伤害' in r['label']][0]
        self.assertEqual(damage['dice_count'],6)  # pistol3 + precise2 + critical1
        self.assertEqual(damage['total'],12)
        self.assertEqual(self.state()['combat']['pending_effects'],[])
        self.assertIn('减速',[v.get('name') if isinstance(v,dict) else v for v in self.state()['units']['村民感染者F']['status']])

    def test_old_save_without_version_stays_legacy(self):
        path=self.root/'runtime/web/state.json';s=json.loads(path.read_text(encoding='utf-8'))
        del s['rules']['firearms'];path.write_text(json.dumps(s,ensure_ascii=False),encoding='utf-8')
        self.assertEqual(self.state()['firearm']['policy'],'legacy')
        result=self.do('attack',target='村民感染者F')
        self.assertEqual(result['rolls'][-1]['dice_count'],8)  # base3 + PER4 + skill1

    def test_mode_cost_and_magazine_errors_do_not_change_weapon(self):
        self.rejection_unchanged('reload',magazine=True)
        self.rejection_unchanged('reload',magazine=0,cost='free')
        self.edit(self.path,{'equipment.ammo':{'current_mag':12,'mag_capacity':20,'magazines':[21]}})
        self.state();self.rejection_unchanged('reload',magazine=0)

    def test_untrained_firearm_bonus_dice_are_not_minimized(self):
        self.edit(self.path,{'skills.shoot':0})
        path=self.root/'runtime/web/state.json';s=json.loads(path.read_text(encoding='utf-8'))
        s['rules']['untrained']='lowest';path.write_text(json.dumps(s,ensure_ascii=False),encoding='utf-8');self.state()
        # Attribute [2,2,2,2] -> 2, rapid bonus [2] -> +2; beats CON3.
        result=self.do('attack',target='村民感染者F',fire_mode='rapid')
        attack=next(d for d in result['details'] if 'hit' in d)
        self.assertEqual(attack['attack'],4);self.assertTrue(attack['hit'])
        self.assertEqual([r['dice_count'] for r in result['rolls']],[4,1,3])
        self.next_round()
        # Aiming subtracts a die after the same minimum; it cannot improve a novice's hit.
        result=self.do('attack',target='村民感染者F',fire_mode='aim')
        attack=next(d for d in result['details'] if 'hit' in d)
        self.assertEqual(attack['attack'],0);self.assertFalse(attack['hit'])

    def test_untrained_long_range_is_a_penalty(self):
        self.edit(self.path,{'skills.shoot':0})
        path=self.root/'runtime/web/state.json';s=json.loads(path.read_text(encoding='utf-8'))
        s['rules']['untrained']='lowest';path.write_text(json.dumps(s,ensure_ascii=False),encoding='utf-8');self.state()
        self.dm('patch',units={'村民感染者F':{'position':[11,2]}})
        result=self.do('attack',target='村民感染者F',fire_mode='single')
        self.assertEqual(next(d['attack'] for d in result['details'] if 'hit' in d),-2)


if __name__=='__main__':unittest.main()
