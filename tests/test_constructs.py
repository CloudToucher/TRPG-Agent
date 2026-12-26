"""Ability transactions and fog perception across turns, reloads and retries."""
import copy
import json
from pathlib import Path
import unittest
from unittest.mock import patch
import test_dynamic_game as base
from test_dynamic_game import b, game, dice, store, ROOT
import ability_runtime as abilities
import web_rules as rules


class Constructs(unittest.TestCase):
    setUp=base.Dynamic.setUp
    state=base.Dynamic.state
    start=base.Dynamic.start
    command=base.Dynamic.command
    do=base.Dynamic.do
    pause=base.Dynamic.pause

    def enable(self):
        (self.root/'tools').mkdir(exist_ok=True)
        (self.root/'tools/game_extensions.py').write_bytes((ROOT/'tools/game_extensions.py').read_bytes())
        path=self.root/'characters/active/验证角色.md'
        path.write_text(dice.patch_fields(path.read_text(encoding='utf8'),{
            'web_abilities':['shadow_assault','mist_lock'],'skills.construct':1,'stats.sp':8,'stats.sp_max':8}),encoding='utf8')
        self.state()
        self.patch(units={'村民感染者F':{'position':[3,2],'disclose':['hp','status']},
                          '村民感染者G':{'position':[4,2],'disclose':['hp','status']}})

    def patch(self,**values):
        self.n+=1
        return b.apply_event(self.root,dict(id='construct-patch-'+str(self.n),expected_revision=self.state()['revision'],
            action='patch',reason='isolated fixture',narration='隔离场景设置',**values))

    def raw(self):
        return json.loads((self.root/'runtime/web/state.json').read_text(encoding='utf8'))

    def test_registry_does_not_grant_skills(self):
        (self.root/'tools').mkdir(exist_ok=True)
        (self.root/'tools/game_extensions.py').write_bytes((ROOT/'tools/game_extensions.py').read_bytes())
        self.assertEqual(self.state()['abilities'],[])
        before=self.raw()
        with self.assertRaises(ValueError):self.do('ability',ability='shadow_assault',payload={'destination':[5,2]})
        self.assertEqual(before,self.raw())

    def test_line_preview_pierces_in_order_once_and_keeps_position(self):
        self.enable()
        s=self.state();preview=s['ability_previews']['shadow_assault']['targets']['5,2']
        self.assertEqual(preview['targets'],['村民感染者F','村民感染者G'])
        command=self.command('ability',ability='shadow_assault',payload={'destination':[5,2],'damage':999})
        receipt=game.action(self.root,command)
        with patch.object(dice,'roll_from_pool',side_effect=AssertionError('reroll')):
            self.assertEqual(receipt,game.action(self.root,command))
        s=self.state();actor=s['units'][s['viewer']]
        self.assertEqual((actor['stats']['sp'],actor['actions']['main'],actor['position']),(5,0,[1,2]))
        self.assertEqual(s['events'][-1]['trajectory'],preview['path'])
        self.assertEqual(s['events'][-1]['ability_label'],'暗影箭')
        self.assertEqual(len(s['events'][-1]['hits']),2)
        self.assertTrue(all(h['damage']<999 for h in s['events'][-1]['hits']))
        self.assertFalse(s['undo']['available'])

    def test_invalid_line_wall_range_or_bad_payload_never_spends(self):
        self.enable()
        for destination in ([4,1],[9,2],None,[False,2],[-1,2]):
            before=self.raw()
            with self.assertRaises(ValueError):self.do('ability',ability='shadow_assault',payload={'destination':destination})
            self.assertEqual(before,self.raw())
        self.patch(terrain={'2,2':{'type':'wall'}})
        self.assertNotIn('5,2',self.state()['ability_previews']['shadow_assault']['targets'])
        before=self.raw()
        with self.assertRaises(ValueError):self.do('ability',ability='shadow_assault',payload={'destination':[5,2]})
        self.assertEqual(before,self.raw())

    def test_unit_and_tile_target_previews_share_server_validation(self):
        self.enable();state=self.raw();actor=state['units']['验证角色']
        unit_spec={'target':'unit','target_side':'enemy','requires_los':True,'range':3}
        preview=abilities.previews(state,actor,{'probe':unit_spec})['probe']['targets']
        self.assertIn('3,2',preview);self.assertIn('4,2',preview)
        with self.assertRaises(ValueError):abilities.footprint(state,actor,unit_spec,target_id=actor['id'])
        with self.assertRaises(ValueError):abilities.footprint(state,actor,unit_spec,target_id='not-a-unit')
        tile_spec={'target':'tile','requires_los':True,'range':3}
        self.assertEqual(abilities.footprint(state,actor,tile_spec,[4,2])['center'],[4,2])
        self.assertIn('4,2',abilities.previews(state,actor,{'tile':tile_spec})['tile']['targets'])
        state['combat']['zones']=[{'kind':'mist_lock','cells':['4,2']}]
        hidden_preview=abilities.previews(state,actor,{'probe':unit_spec})['probe']['targets']
        self.assertNotIn('4,2',hidden_preview)
        with self.assertRaises(ValueError):abilities.footprint(state,actor,unit_spec,target_id='村民感染者G')

    def test_mist_cost_main_substitution_and_retry(self):
        self.enable();self.do('reload',magazine=1,cost='sub')
        spec=next(a for a in self.state()['abilities'] if a['id']=='mist_lock')
        self.assertEqual(spec['actual_cost'],'main');self.assertTrue(spec['available'])
        before=self.raw()
        with self.assertRaises(ValueError):self.do('ability',ability='mist_lock',payload={'destination':[3,2]})
        self.assertEqual(before,self.raw())
        cmd=self.command('ability',ability='mist_lock',use_main=True,payload={'destination':[3,2]})
        receipt=game.action(self.root,cmd);self.assertEqual(receipt,game.action(self.root,cmd))
        s=self.state();self.assertEqual(s['units'][s['viewer']]['stats']['sp'],6)
        self.assertEqual(len(s['zones']),1);self.assertEqual(len(s['zones'][0]['cells']),7)
        self.assertEqual(s['units'][s['viewer']]['actions']['main'],0)

    def test_mist_hides_targets_and_npc_cannot_seek_outside_sight(self):
        self.enable();self.do('ability',ability='mist_lock',payload={'destination':[3,2]})
        s=self.state();self.assertNotIn('村民感染者F',s['units'])
        self.assertNotIn('村民感染者G',s['targets']['pistol'])
        self.assertNotIn('3,2',s['attack_area']['tiles'])
        with self.assertRaises(ValueError):self.do('attack',target='村民感染者F')
        self.do('end_turn');self.pause(False);r=game.npc_step(self.root)
        self.assertEqual(r['action'],'end_turn')
        public=self.state()['events'][-1]
        self.assertEqual(public['action'],'unseen');self.assertNotIn('村民感染者F',json.dumps(public,ensure_ascii=False))
        self.assertNotIn('attackers',self.state()['combat'])
        self.assertNotIn('caster',json.dumps(self.state()['zones']))

    def test_enter_leave_reveals_blindness_and_locks_undo(self):
        self.enable();self.do('ability',ability='mist_lock',payload={'destination':[3,2]})
        self.do('move',destination=[2,2])
        s=self.state();self.assertTrue(s['vision']['blinded'])
        self.assertIn('致盲',s['units'][s['viewer']]['visible_status'])
        self.assertIn('村民感染者F',s['units']);self.assertNotIn('村民感染者G',s['units'])
        self.assertFalse(s['undo']['available'])
        self.do('move',destination=[1,2]);s=self.state()
        self.assertFalse(s['vision']['blinded']);self.assertNotIn('致盲',s['units'][s['viewer']]['visible_status'])
        self.assertNotIn('致盲',(self.root/'characters/active/验证角色.md').read_text(encoding='utf8'))

    def test_mist_survives_reload_and_expires_on_second_caster_turn(self):
        self.enable();self.do('ability',ability='mist_lock',payload={'destination':[3,2]})
        zone=copy.deepcopy(self.state()['zones'][0]);self.assertEqual(zone,self.state()['zones'][0])
        self.pause(False)
        for turn in range(6):
            raw=self.raw();actor=raw['combat']['order'][raw['combat']['cursor']]
            if actor=='验证角色':self.do('end_turn')
            else:game.npc_step(self.root)
            if turn<5:self.assertEqual(len(self.state()['zones']),1)
        self.assertEqual(self.state()['zones'],[])
        self.assertIn('村民感染者F',self.state()['units'])

    def test_low_sp_and_abort_after_dice_are_atomic(self):
        self.enable();self.patch(numbers={'验证角色':{'sp':-6}})
        self.assertFalse(next(a for a in self.state()['abilities'] if a['id']=='shadow_assault')['available'])
        before=self.raw()
        with self.assertRaises(ValueError):self.do('ability',ability='shadow_assault',payload={'destination':[5,2]})
        self.assertEqual(before,self.raw())
        self.patch(numbers={'验证角色':{'sp':6}})
        data=self.command('ability',ability='shadow_assault',payload={'destination':[5,2]})
        original=store.atomic_write
        def fail(path,content):
            if path.name=='state.json':raise OSError('power cut')
            return original(path,content)
        with patch.object(store,'atomic_write',side_effect=fail):
            with self.assertRaises(OSError):game.action(self.root,data)
        with patch.object(dice,'roll_from_pool',side_effect=AssertionError('reroll')):
            self.assertEqual(game.action(self.root,data)['status'],'written')
        self.assertEqual(self.state()['units']['验证角色']['stats']['sp'],5)

    def test_fixed_length_empty_and_blind_aim_do_not_disclose_occupants(self):
        self.enable()
        before=self.raw();actor=before['units']['验证角色']
        import game_extensions
        spec=game_extensions.ACTIONS['shadow_assault']
        self.assertEqual(abilities.footprint(before,actor,spec,[2,2])['path'],
                         abilities.footprint(before,actor,spec,[5,2])['path'])
        before['board']['terrain']['4,2']={'type':'wall'}
        self.assertEqual(abilities.footprint(before,actor,spec,[2,2])['path'],[[1,2],[2,2],[3,2]])
        self.patch(terrain={'3,2':{'type':'darkness'},'4,2':{'type':'darkness'}})
        hidden=self.raw();empty=copy.deepcopy(hidden)
        for u in empty['units'].values():
            if u['side']=='enemy':u['removed']=True
        self.assertEqual(abilities.previews(hidden,hidden['units']['验证角色'],{'shadow':spec}),
                         abilities.previews(empty,empty['units']['验证角色'],{'shadow':spec}))
        self.assertEqual(abilities.movement_intent(hidden,hidden['units']['验证角色']),
                         abilities.movement_intent(empty,empty['units']['验证角色']))
        command=self.command('ability',ability='shadow_assault',payload={'destination':[2,2]})
        receipt=game.action(self.root,command)
        public=self.state()['events'][-1]
        self.assertEqual(public['trajectory'],[[1,2],[2,2],[3,2],[4,2],[5,2]])
        self.assertEqual(public['hits'],[])
        self.assertEqual(len(self.raw()['events'][-1]['hits']),2)
        for name in ('村民感染者F','村民感染者G'):
            self.assertNotIn(name,json.dumps([receipt,public],ensure_ascii=False))
        self.assertEqual(receipt,game.action(self.root,command))

    def test_empty_line_spends_and_commits_normally(self):
        self.enable()
        self.do('ability',ability='shadow_assault',payload={'destination':[1,1]})
        s=self.state();self.assertEqual(s['events'][-1]['hits'],[])
        self.assertEqual(s['units'][s['viewer']]['stats']['sp'],5)
        self.assertEqual(s['units'][s['viewer']]['actions']['main'],0)

    def test_unknown_movement_stops_on_real_blocker_without_buying_extra_movement(self):
        self.enable();self.patch(terrain={'3,2':{'type':'darkness'},'4,2':{'type':'darkness'}})
        route=self.state()['movement']['5,2']
        self.assertTrue(route['use_main']);self.assertTrue(route['uncertain'])
        command=self.command('move',destination=[5,2]);receipt=game.action(self.root,command)
        s=self.state();u=s['units'][s['viewer']]
        self.assertEqual(u['position'],[2,2]);self.assertEqual(u['actions']['main'],1)
        self.assertEqual(u['actions']['sub'],0);self.assertEqual(u['actions']['movement'],2)
        self.assertEqual(s['events'][-1]['intended_destination'],[5,2])
        self.assertEqual(s['events'][-1]['path'],[[1,2],[2,2]])
        self.assertEqual(s['events'][-1]['cost'],1);self.assertFalse(s['undo']['available'])
        self.assertEqual(receipt,game.action(self.root,command))

    def enable_summon(self):
        self.enable()
        path=self.root/'characters/active/验证角色.md'
        path.write_text(dice.patch_fields(path.read_text(encoding='utf8'),{
            'web_abilities':['weapon_manifest_preview'],'stats.sp':20,'stats.sp_max':20}),encoding='utf8')
        self.state()

    def next_player_turn(self):
        self.do('end_turn');self.pause(False)
        for _ in range(12):
            if self.raw()['combat']['order'][self.raw()['combat']['cursor']]=='验证角色':break
            game.npc_step(self.root)
        self.pause(True)

    def test_summon_replaces_refreshes_and_restores_original_magazine(self):
        self.enable_summon();original=copy.deepcopy(self.raw()['units']['验证角色']['equipment'])
        command=self.command('ability',ability='weapon_manifest_preview',payload={})
        receipt=game.action(self.root,command);self.assertEqual(receipt,game.action(self.root,command))
        s=self.state();u=s['units'][s['viewer']]
        self.assertEqual(u['equipment']['weapon'],'红潮巨剑');self.assertNotIn('ammo',u['equipment'])
        self.assertEqual(s['attack_kind'],'melee');self.assertIsNone(s['firearm'])
        self.assertEqual(self.raw()['units']['验证角色']['equipment'],original)
        self.do('ability',ability='weapon_manifest_preview',use_main=True,payload={})
        u=self.state()['units']['验证角色']
        self.assertEqual(u['summon']['remaining'],2);self.assertEqual(u['stats']['sp'],14)
        self.assertEqual(u['equipment']['base_dmg'],3)
        self.do('dismiss');self.assertEqual(self.state()['units']['验证角色']['equipment'],original)
        self.assertIsNone(self.state()['units']['验证角色']['summon'])

    def test_summon_damage_expiry_death_and_end_are_real(self):
        self.enable_summon()
        self.patch(units={'村民感染者F':{'position':[2,2]}})
        self.do('ability',ability='weapon_manifest_preview',payload={})
        result=self.do('attack',target='村民感染者F')
        damage_roll=next(r for r in result['rolls'] if r['label'].endswith('伤害'))
        # The summoned weapon replaces base damage; other dice follow the current card and armour.
        actor=self.raw()['units']['验证角色'];target=self.raw()['units']['村民感染者F']
        count=3+actor['stats']['str']+max(0,actor['skills'].get('melee',0)-1)-target['equipment'].get('armor',0)
        self.assertEqual(len(damage_roll['rolls']),count)
        self.next_player_turn();self.assertEqual(self.state()['units']['验证角色']['summon']['remaining'],2)
        self.next_player_turn();self.assertEqual(self.state()['units']['验证角色']['summon']['remaining'],1)
        self.next_player_turn();self.assertIsNone(self.state()['units']['验证角色']['summon'])
        self.do('ability',ability='weapon_manifest_preview',payload={})
        self.do('equip',gear='held',use_main=True)
        self.assertIsNone(self.state()['units']['验证角色']['summon'])
        self.next_player_turn();self.do('ability',ability='weapon_manifest_preview',payload={})
        self.patch(numbers={'验证角色':{'hp':-100}})
        self.assertIsNone(self.state()['units']['验证角色']['summon'])

    def test_player_card_does_not_publish_unrequested_prose(self):
        self.enable();self.patch(units={'验证角色':{'known_info':'模型擅自评价玩家性格'}})
        u=self.state()['units']['验证角色']
        self.assertNotIn('appearance',u);self.assertNotIn('known_info',u)

    def test_visible_route_cannot_be_undone_after_revealing_new_information(self):
        self.enable()
        self.patch(terrain={'2,2':{'type':'wall'}})
        self.assertNotIn('村民感染者G',self.state()['units'])
        self.assertFalse(self.state()['movement']['2,1']['uncertain'])
        self.do('move',destination=[2,1])
        self.assertIn('村民感染者G',self.state()['units'])
        self.assertFalse(self.state()['undo']['available'])

    def test_summon_holds_slot_against_stale_gun_commands_and_ends_with_battle(self):
        self.enable_summon()
        original=copy.deepcopy(self.raw()['units']['验证角色']['equipment'])
        self.do('ability',ability='weapon_manifest_preview',payload={})
        for operation,payload in [('reload',{'magazine':1,'cost':'main'}),('cycle',{}),('clear_jam',{})]:
            before=self.raw()
            with self.assertRaisesRegex(ValueError,'手持位'):self.do(operation,**payload)
            self.assertEqual(before,self.raw())
        s=self.state()
        b.apply_event(self.root,dict(id='end-summon-test',expected_revision=s['revision'],action='end',
            reason='isolated end lifecycle',narration='战斗结束',outcome='dm_end'))
        self.assertIsNone(self.state()['units']['验证角色']['summon'])
        self.assertEqual(self.state()['units']['验证角色']['equipment'],original)
        handoff=next((self.root/'runtime/web/handoffs').glob('*.json'))
        self.assertNotIn('summon',json.loads(handoff.read_text(encoding='utf8'))['units']['验证角色'])

    def test_visible_ability_feedback_reports_results_without_hidden_metadata(self):
        self.enable();self.do('ability',ability='shadow_assault',payload={'destination':[2,2]})
        event=self.state()['events'][-1]
        self.assertIn('村民感染者F',event['narration'])
        self.assertNotIn('未知区域',event['narration'])
        self.assertNotIn('uncertain_by_viewer',event)
        self.assertNotIn('attack',event['hits'][0])

    def test_neutral_is_not_a_default_attack_target(self):
        self.enable()
        # Fixture allegiance is setup data, not a player-controlled patch field.
        st=store.Store(self.root)
        with st.locked():
            batch=store.Batch(st);state=b.read_state(batch)
            state['units']['村民感染者F']['side']='neutral'
            b.save(batch,state);batch.commit()
        before=self.raw()
        with self.assertRaises(ValueError):self.do('attack',target='村民感染者F')
        self.assertEqual(before,self.raw())

if __name__=='__main__':unittest.main()
