"""Isolated browser fixture for HP transitions, status labels and range rendering."""
import json
import shutil
import sys
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
import web_bridge as bridge

source = ROOT / 'saves/playtests/tactics-20261105/ready'
target = source.parent / 'visual-probe'
if target.exists():
    raise SystemExit('Existing visual probe retained; no reset performed.')
shutil.copytree(source, target)
state = json.loads((target / 'runtime/web/state.json').read_text(encoding='utf8'))
victim = state['units']['感染者靶位1']
bridge.apply_event(target, dict(id='visual-probe-statuses', expected_revision=state['revision'], action='patch',
    reason='Isolated visual fixture only: deliberately prescribed HP and status, no attack or dice result claimed.',
    narration='视觉验收副本：展示三态生命格与状态图标，不代表实战伤害。',
    numbers={'感染者靶位1':{'hp':7-victim['stats']['hp']}},
    fields={'感染者靶位1':{'web_status':['眩晕','无法移动','燃烧']}}))
target.joinpath('VISUAL_FIXTURE.md').write_text('仅供状态/血格视觉验收，HP7与眩晕、无法移动、燃烧为预设显示条件，并非战斗结果；不写回ready或正式角色。', encoding='utf8')
print(target)
