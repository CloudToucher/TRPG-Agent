"""Check the new throwable transactions and this isolated horde's damage rule."""
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'tools'))
import create_sanjun_playtest as prep
import dynamic_game as game
import web_bridge as bridge
import dice_engine as dice


class Throwables(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = prep.create(Path(temp.name) / 'battle')
        self.serial = 0
        rng = patch.object(dice.random.SystemRandom, 'randint', return_value=4)
        rng.start()
        self.addCleanup(rng.stop)

    def raw(self):
        return json.loads((self.root / bridge.STATE).read_text(encoding='utf8'))

    def save(self, state):
        (self.root / bridge.STATE).write_text(json.dumps(state, ensure_ascii=False), encoding='utf8')

    def command(self, action, **payload):
        self.serial += 1
        state = game.snapshot(self.root)
        return dict(id=f'throwable-check-{self.serial:04}', action=action, payload=payload,
                    expected_revision=state['revision'], card_revision=state['units']['三军']['revision'],
                    combat_id=state['combat']['id'], turn=state['combat']['turn'])

    def throw(self, name, destination):
        item = next(i for i in game.snapshot(self.root)['units']['三军']['inventory'] if i['name'] == name)
        command = self.command('throw', item_id=item['item_id'], destination=destination)
        receipt = game.action(self.root, command)
        return command, receipt

    def test_grenade_delays_consumes_once_and_uses_distinct_damage_pools(self):
        command, receipt = self.throw('手雷', [6, 6])
        state = self.raw()
        self.assertEqual(state['units']['感染者01']['stats']['hp'], 17)
        self.assertEqual(state['units']['三军']['inventory'][0]['quantity'], 0)
        self.assertEqual(game.action(self.root, command), receipt)
        self.assertNotIn('pending_detonations', game.snapshot(self.root)['combat'])
        game.action(self.root, self.command('end_turn'))
        bridge.pause(self.root, dict(id='throwable-resume-0001', paused=False, combat_id=state['combat']['id']))
        game.npc_step(self.root)
        after = self.raw()
        self.assertEqual(after['units']['感染者01']['stats']['hp'], 1)  # (5 - armor 1) * 4
        self.assertEqual(after['units']['感染者02']['stats']['hp'], 9)  # (3 - armor 1) * 4
        self.assertEqual(after['combat']['pending_detonations'], [])
        self.assertEqual(after['combat']['zones'], [])

    def test_invalid_throw_is_atomic_and_scatter_can_exceed_aim_range(self):
        before = (self.root / bridge.STATE).read_bytes()
        item = game.snapshot(self.root)['units']['三军']['inventory'][1]['item_id']
        with self.assertRaises(ValueError):
            game.action(self.root, self.command('throw', item_id=item, destination=[6, 3]))
        self.assertEqual(before, (self.root / bridge.STATE).read_bytes())
        # A failed four-hex throw scatters outward to [7,4], five hexes away.
        with patch.object(dice.random.SystemRandom, 'randint', return_value=2):
            self.throw('燃烧瓶', [6, 5])
        state = self.raw()
        self.assertEqual(state['units']['三军']['inventory'][1]['quantity'], 0)
        self.assertEqual(state['combat']['zones'][0]['center'], [7, 4])

    def test_fire_initial_damage_end_turn_damage_and_expiry(self):
        self.throw('燃烧瓶', [6, 6])
        state = self.raw()
        self.assertEqual(state['units']['感染者01']['stats']['hp'], 13)
        game.action(self.root, self.command('end_turn'))
        bridge.pause(self.root, dict(id='throwable-resume-0002', paused=False, combat_id=state['combat']['id']))
        state = self.raw()
        bridge.apply_event(self.root, dict(id='throwable-fire-end', expected_revision=state['revision'],
            action='end_turn', actor='感染者01', reason='isolated end-of-turn check', narration='火焰'))
        self.assertEqual(self.raw()['units']['感染者01']['stats']['hp'], 9)
        state = self.raw()
        state['combat']['cursor'] = 0
        state['combat']['turn'] = state['combat']['zones'][0]['expires_turn'] - 1
        self.save(state)
        game.action(self.root, self.command('end_turn'))
        self.assertEqual(self.raw()['combat']['zones'], [])

    def test_hidden_blast_targets_are_not_in_public_event_or_receipt(self):
        state = self.raw()
        state['rules']['sight_radius'] = 1
        self.save(state)
        _, receipt = self.throw('燃烧瓶', [6, 6])
        public = game.snapshot(self.root)['events'][-1]
        self.assertEqual(public['hits'], [])
        self.assertEqual(public['rolls'], [])
        self.assertEqual(receipt['details'], [])
        self.assertNotIn('感染者01', json.dumps([public, receipt], ensure_ascii=False))
        self.assertLess(self.raw()['units']['感染者01']['stats']['hp'], 17)

    def add_fire(self, cells, expires=64):
        state = self.raw()
        state['combat']['zones'] = [dict(id='fire-check', kind='fire', label='燃烧区域',
            cells=cells, center=list(map(int, cells[0].split(','))), expires_turn=expires)]
        self.save(state)

    def test_enter_overlap_split_movement_exit_and_retry(self):
        self.add_fire(['6,10', '6,11'])
        state = self.raw()
        state['combat']['zones'].append(dict(state['combat']['zones'][0], id='overlap'))
        self.save(state)
        self.assertTrue(any('火区' in warning for warning in
                            game.snapshot(self.root)['movement']['6,10']['warnings']))
        command = self.command('move', destination=[6, 10])
        receipt = game.action(self.root, command)
        self.assertEqual(self.raw()['units']['三军']['stats']['hp'], 15)
        self.assertEqual(game.action(self.root, command), receipt)
        hit = game.snapshot(self.root)['events'][-1]['environment_hits']
        self.assertEqual([(h['damage'], h['phase'], h['position']) for h in hit], [(8, 'enter', [6, 10])])
        self.assertFalse(game.snapshot(self.root)['undo']['available'])
        game.action(self.root, self.command('move', destination=[6, 11]))
        self.assertEqual(self.raw()['units']['三军']['stats']['hp'], 15)
        game.action(self.root, self.command('move', destination=[6, 12]))
        self.assertEqual(game.snapshot(self.root)['units']['三军']['environment'], [])
        game.action(self.root, self.command('end_turn'))
        self.assertEqual(self.raw()['units']['三军']['stats']['hp'], 15)

    def test_staying_in_fire_ticks_once_and_expiry_removes_status(self):
        self.add_fire(['6,9'], expires=2)
        state = self.raw()
        state['combat']['zones'].append(dict(state['combat']['zones'][0], id='overlap'))
        self.save(state)
        self.assertEqual(game.snapshot(self.root)['units']['三军']['environment'], ['fire'])
        command = self.command('end_turn')
        receipt = game.action(self.root, command)
        self.assertEqual(game.action(self.root, command), receipt)
        snapshot = game.snapshot(self.root)
        self.assertEqual(snapshot['units']['三军']['stats']['hp'], 19)
        self.assertEqual(snapshot['events'][-1]['environment_hits'][0]['damage'], 4)
        self.assertEqual(snapshot['events'][-1]['environment_hits'][0]['phase'], 'end_turn')
        self.assertEqual(snapshot['events'][-1]['effect'], 'fire')
        self.assertEqual(snapshot['zones'], [])
        self.assertEqual(snapshot['units']['三军']['environment'], [])

    def test_leaving_and_reentering_fire_causes_a_new_entry_hit(self):
        self.add_fire(['6,10'])
        for destination in ([6,10], [6,9], [6,10]):
            game.action(self.root, self.command('move', destination=destination))
        self.assertEqual(self.raw()['units']['三军']['stats']['hp'], 7)
        hits = [h for event in game.snapshot(self.root)['events']
                for h in event.get('environment_hits', [])]
        self.assertEqual([h['damage'] for h in hits], [8, 8])

    def test_fire_stops_lethal_movement_at_first_burning_hex(self):
        bridge.apply_event(self.root, dict(id='fire-low-health', expected_revision=self.raw()['revision'],
            action='patch', numbers={'三军': {'hp': -18}}, reason='isolated hazard check', narration=''))
        self.add_fire(['6,10', '6,11'])
        game.action(self.root, self.command('move', destination=[6, 12]))
        state = self.raw()
        self.assertEqual(state['units']['三军']['position'], [6, 10])
        self.assertEqual(state['units']['三军']['stats']['hp'], -3)
        self.assertEqual(state['events'][-1]['path'], [[6, 9], [6, 10]])

    def test_unseen_fire_damage_does_not_reveal_enemy(self):
        self.add_fire(['6,6'])
        state = self.raw()
        state['rules']['sight_radius'] = 1
        state['combat'].update(cursor=1, paused=False)
        state['units']['感染者01']['actions'].update(main=0, sub=0, movement=0, move_started=True)
        self.save(state)
        game.npc_step(self.root)
        self.assertEqual(self.raw()['units']['感染者01']['stats']['hp'], 13)
        public = game.snapshot(self.root)['events'][-1]
        self.assertNotIn('感染者01', json.dumps(public, ensure_ascii=False))
        self.assertNotIn('environment_hits', public)

    def test_infected_fixed_damage_and_defeated_units_release_corridor(self):
        state = self.raw()
        state['units']['感染者01']['position'] = [6, 8]
        state['units']['三军']['defense_mode'] = 'tank'
        state['combat'].update(cursor=1, paused=False)
        self.save(state)
        game.npc_step(self.root)
        state = self.raw()
        self.assertEqual(state['units']['三军']['stats']['hp'], 15)  # exactly 2d8 at 4 each
        state['combat']['cursor'] = 0
        state['units']['三军']['actions'] = bridge.fresh_actions(state['units']['三军'])
        state['units']['感染者01']['combat_rules']['defense'] = 'tank'
        self.save(state)
        game.action(self.root, self.command('attack', target='感染者01', fire_mode='aim'))
        after = game.snapshot(self.root)
        self.assertTrue(after['units']['感染者01']['removed'])
        self.assertIn('6,8', after['movement'])


if __name__ == '__main__':
    unittest.main()
