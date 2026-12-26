"""Behavioral contracts for the rebuilt tactical client and service."""
import copy
import unittest
import test_dynamic_game as baseline
from test_dynamic_game import b, game
import web_rules as rules

class Tactics(unittest.TestCase):
    setUp=baseline.Dynamic.setUp
    state=baseline.Dynamic.state
    start=baseline.Dynamic.start
    command=baseline.Dynamic.command
    do=baseline.Dynamic.do
    pause=baseline.Dynamic.pause

    def dm(self, **values):
        self.n+=1
        return b.apply_event(self.root,dict(id='tactics-patch-'+str(self.n),expected_revision=self.state()['revision'],action='patch',reason='isolated test',narration='test patch',**values))

    def test_main_action_moves_after_sub_was_spent(self):
        self.dm(terrain={'3,0':{'type':'normal'}})  # Undo only while the whole route reveals no new view.
        self.do('reload',magazine=1,cost='sub')
        s=self.state();u=s['units'][s['viewer']]
        self.assertEqual(u['actions']['movement'],0)
        self.assertEqual(s['movement']['2,2']['costs'],['main'])
        self.do('move',destination=[2,2]);u=self.state()['units']['验证角色']
        self.assertEqual((u['actions']['main'],u['actions']['sub'],u['actions']['movement']),(0,0,2))
        self.do('undo');u=self.state()['units']['验证角色']
        self.assertEqual(u['position'],[1,2]);self.assertEqual((u['actions']['main'],u['actions']['sub']),(1,0))

    def test_can_move_away_from_an_adjacent_enemy_normally(self):
        self.do('move',destination=[4,2])
        s=self.state();u=s['units']['验证角色']
        self.assertEqual(rules.distance(u['position'],s['units']['村民感染者F']['position']),1)
        route=s['movement']['3,2']
        self.assertTrue(route['available'])
        self.assertEqual(route['costs'],['main'])
        self.assertEqual(route['warnings'],[])
        self.do('move',destination=[3,2])
        self.assertEqual(self.state()['units']['验证角色']['position'],[3,2])

    def test_split_movement_undo_restores_costs_and_retains_events(self):
        self.dm(terrain={'3,0':{'type':'normal'}})
        before=copy.deepcopy(self.state()['units']['验证角色'])
        first=self.command('move',destination=[2,2]);game.action(self.root,first)
        self.do('move',destination=[3,2]);self.assertEqual(self.state()['undo']['count'],2)
        undo=self.command('undo');receipt=game.action(self.root,undo)
        self.assertEqual(receipt,game.action(self.root,undo))
        self.do('undo');s=self.state();u=s['units']['验证角色']
        self.assertEqual(u['position'],before['position']);self.assertEqual(u['actions'],before['actions'])
        self.assertEqual(len([e for e in s['events'] if e.get('undone')]),2)
        self.assertFalse(s['undo']['available'])

    def test_extra_movement_spends_main_only_once(self):
        self.do('move',destination=[2,2]);plan=self.state()['movement']['4,3']
        self.assertEqual(plan['costs'],['main'])
        self.do('move',destination=[4,3]);u=self.state()['units']['验证角色']
        self.assertEqual((u['actions']['main'],u['actions']['sub']),(0,0))
        self.assertEqual(u['actions']['movement'],2)

    def test_attack_locks_undo_and_keeps_rolls(self):
        self.do('move',destination=[2,2]);receipt=self.do('attack',target='村民感染者F')
        self.assertTrue(receipt['rolls']);self.assertFalse(self.state()['undo']['available'])
        with self.assertRaises(ValueError):self.do('undo')
        self.assertEqual(self.state()['events'][-1]['rolls'],receipt['rolls'])

    def test_guard_passive_bonus_expires_at_own_turn(self):
        self.dm(units={'村民感染者F':{'position':[2,2],'disclose':['hp','status']}})
        self.do('guard');self.assertTrue(self.state()['defense']['guard'])
        self.assertEqual(self.state()['units']['验证角色']['actions']['main'],0)
        self.do('end_turn');self.pause(False);receipt=game.npc_step(self.root)
        self.assertEqual(receipt['action'],'attack');self.assertNotIn('pending_attack',self.state()['combat'])
        evade=next(r for r in receipt['rolls'] if r['label']=='验证角色 evade')
        player=self.state()['units']['验证角色']
        self.assertEqual(evade['dice_count'],player['stats']['agi']+max(0,player['skills'].get('evade',0)-1)+2)
        self.assertTrue(self.state()['defense']['guard'])
        for _ in range(12):
            s=self.state()
            if s['combat']['order'][s['combat']['cursor']]=='验证角色':break
            game.npc_step(self.root)
        self.assertEqual(self.state()['combat']['order'][self.state()['combat']['cursor']],'验证角色')
        self.assertFalse(self.state()['defense']['guard'])

    def test_guard_undo_and_external_changes_lock(self):
        self.do('guard');self.do('undo')
        self.assertFalse(self.state()['defense']['guard'])
        self.assertEqual(self.state()['units']['验证角色']['actions']['main'],1)
        self.do('move',destination=[2,2]);path=self.root/'characters/active/验证角色.md'
        path.write_text(path.read_text(encoding='utf8')+'\nExternal edit\n',encoding='utf8')
        self.assertFalse(self.state()['undo']['available'])

    def test_range_overlay_agrees_with_target_resolution(self):
        s=self.state();area=s['attack_area']
        self.assertEqual((area['effective'],area['maximum']),(8,15))
        for uid,geometry in s['targets']['pistol'].items():
            point=','.join(map(str,s['units'][uid]['position']))
            self.assertFalse(area['tiles'][point]['blocked'])
            self.assertEqual(area['tiles'][point]['range_penalty'],geometry['range_penalty'])
        self.dm(terrain={'3,2':{'type':'wall'}})
        s=self.state();self.assertTrue(s['attack_area']['tiles']['5,2']['blocked'])
        self.assertNotIn('村民感染者F',s['targets']['pistol'])

    def test_melee_and_long_range_have_distinct_footprints(self):
        board={'cols':20,'rows':13,'terrain':{}};u={'position':[1,2],'tier':1}
        melee=rules.attack_area(board,u,'melee')
        self.assertEqual(len(melee['tiles']),6)
        self.assertTrue(all(v['distance']==1 for v in melee['tiles'].values()))
        pistol=rules.attack_area(board,u,'pistol')
        self.assertEqual(pistol['tiles']['10,2']['range_penalty'],2)
        self.assertNotIn('18,2',pistol['tiles'])

    def test_immobilized_units_cannot_buy_movement(self):
        self.dm(fields={'验证角色':{'web_status':['无法移动']}})
        self.assertEqual(len(self.state()['movement']),1)
        with self.assertRaises(ValueError):self.do('sprint')
        self.assertEqual(self.state()['units']['验证角色']['actions']['main'],1)

if __name__=='__main__':unittest.main()
