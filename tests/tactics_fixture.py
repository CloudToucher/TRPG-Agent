"""Create a separate tactical review scene from preserved real-card copies."""
import json,sys,shutil
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'tools'))
import web_bridge as bridge
import dynamic_game
import dice_engine

def main():
    source=ROOT/'saves/playtests/shooting-20261105/ready'
    target=ROOT/'saves/playtests/tactics-20261105/ready'
    if target.exists():raise SystemExit('Existing fixture retained; no reset performed.')
    original=json.loads((source/'runtime/web/state.json').read_text(encoding='utf8'))
    ids=[original['viewer'],'感染者靶位1','感染者靶位2','感染者靶位3']
    positions=[[4,3],[6,2],[9,1],[10,4]]
    specs=[]
    for uid,position in zip(ids,positions):
        u=original['units'][uid];dest=target/u['path'];dest.parent.mkdir(parents=True,exist_ok=True)
        shutil.copy2(source/u['path'],dest)
        if uid!=original['viewer']:
            dest.write_text(dice_engine.patch_fields(dest.read_text(encoding='utf8'),{'ai_behavior':'aggressive_nearest'}),encoding='utf8')
        specs.append(dict(path=u['path'],type=u['type'],side=u['side'],position=position,
            disclose=['hp','status'] if uid!=original['viewer'] else [],
            behavior='manual' if uid==original['viewer'] else 'aggressive_nearest',group='tactical-infected' if uid!=original['viewer'] else ''))
    bridge.apply_event(target,dict(id='tactics-scene-20261105',expected_revision=0,action='scene',reason='隔离战术交互验收，真实卡片副本；训练枪械不进入正式战役',narration='白垩街区 · 训练与交互验收。角色与敌人为副本。',scene='白垩街区 · 隔离试玩',viewer=original['viewer'],rules={'untrained':'lowest','firearms':'firearms-v1','exits':['3,4']},board={'cols':13,'rows':10,'terrain':{'5,1':{'type':'cover'},'7,1':{'type':'wall'},'7,2':{'type':'wall'},'8,2':{'type':'cover'},'5,5':{'type':'high'},'10,1':{'type':'rubble'},'9,5':{'type':'fire'}}},units=specs))
    bridge.apply_event(target,dict(id='tactics-start-20261105',expected_revision=1,action='start',reason='隔离UI验证先手情境，非正式剧情',narration='玩家先手交互验收；NPC 初始暂停。',initiative_context={original['viewer']:12}))
    target.joinpath('TEST_FIXTURE.md').write_text('隔离试玩；复制坤哥真实属性及既有训练装备，3个敌人由此前感染者卡副本组成。先手情境仅用于交互验收；不修改正式人物。',encoding='utf8')
    played=target.parent/'browser-played'
    shutil.copytree(target,played)
    print(played)

if __name__=='__main__':main()
