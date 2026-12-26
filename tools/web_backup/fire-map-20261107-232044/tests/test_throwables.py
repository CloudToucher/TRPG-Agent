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
