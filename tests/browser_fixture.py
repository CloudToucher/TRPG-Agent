"""Create an explicitly isolated browser QA save, never the campaign runtime."""
import json
from pathlib import Path
import sys
from test_web_bridge import make_fixture, ROOT
sys.path.insert(0,str(ROOT/'tools'))
import web_bridge as bridge

def main():
    target=ROOT/'tests/.browser-check'
    if target.exists():
        raise SystemExit('Fixture already exists; use the saved QA state, do not reset it.')
    target.mkdir()
    make_fixture(target)
    (target/'TEST_FIXTURE.md').write_text('# 仅用于浏览器验证\n玩家由模板派生，敌人从原文件复制。不是正式游戏存档。\n',encoding='utf-8')
    scene=dict(id='browser-scene-0001',expected_revision=0,action='scene',
        reason='隔离浏览器验证；不改变正式剧情',narration='【隔离验证】模板角色与真实敌人卡副本。此场景仅测试网页操作。',
        scene='隔离验证 · 街道战术桌',viewer='验证角色',rules={'untrained':'sum'},
        board=dict(cols=17,rows=13,terrain={'5,3':{'type':'cover'},'5,4':{'type':'wall'},
                    '6,4':{'type':'rubble'},'3,2':{'type':'high'},'4,5':{'type':'difficult'},'9,3':{'type':'fire'}}),
        units=[dict(path='characters/active/验证角色.md',type='player',side='party',position=[3,4]),
               dict(path='assets/active_enemies/村民感染者F.md',type='enemy',side='enemy',position=[6,3],disclose=['hp'],group='村民感染者'),
               dict(path='assets/active_enemies/村民感染者G.md',type='enemy',side='enemy',position=[8,4],group='村民感染者')])
    bridge.apply_event(target,scene)
    bridge.apply_event(target,dict(id='browser-start-0001',expected_revision=1,action='start',
        reason='仅UI验证给予先攻情境，确保玩家操作可检验；非剧情裁决',narration='【隔离验证】选择移动或攻击，随后提交给 DM。',
        initiative_context={'验证角色':20}))
    print(target)

if __name__=='__main__':main()
