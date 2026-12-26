"""Build one disposable scene from current code, without historical save fixtures."""
import argparse
from pathlib import Path
import shutil
import web_bridge as bridge
import yaml


def create(destination):
    root=Path(destination).resolve()
    if root.exists(): raise ValueError('目标已存在；请用新的隔离目录，不能覆盖试玩记录')
    project=Path(__file__).resolve().parents[1]
    specs=[]
    entries=[
        ('坤哥','player','kun',[2,2],'宽肩短夹克，方背包，露出前臂，站姿展开。',''),
        ('沈雾','npc','shen',[2,4],'窄身长雨衣，大兜帽，斜挎包和长围巾。',''),
        ('裂臂感染者','enemy','split-arm',[4,2],'躯干前倾，左侧长臂垂地，另一侧只剩残臂。',''),
        ('钟壳巨躯','enemy','bell-shell',[5,2],'宽大的空心骨壳，头缩在胸腔前，粗短双腿。','boss'),
        ('骨冠畸兽','enemy','bone-beast',[7,0],'低矮四足，宽裂颚，背部长出三块骨板和弯尾。','elite'),
    ]
    for name,kind,model,position,appearance,rank in entries:
        hp=23 if kind!='enemy' else 40
        data=dict(id=name,stats=dict(str=3,agi=3,con=3,per=3,int=3,wil=3,
            hp=hp,hp_max=hp,sp=12,sp_max=12,ep=15,ep_max=15,pp=0),
            skills=dict(melee=1,evade=1,construct=1),equipment=dict(weapon='徒手',base_dmg=1,armor=0),
            tier=1,web_visual=dict(model=model),web_status=[],ai_behavior='guard_position')
        if kind=='player':data['web_abilities']=['weapon_manifest_preview','shadow_assault','mist_lock']
        if rank:data['monster_rank']=rank
        path=f'{"assets/active_enemies" if kind=="enemy" else "characters/active"}/{name}.md'
        target=root/path;target.parent.mkdir(parents=True,exist_ok=True)
        target.write_text('---\n'+yaml.safe_dump(data,allow_unicode=True,sort_keys=False)+'---\n\n'
            f'# {name}\n\n## 基本信息\n\n| 项目 | 内容 |\n|---|---|\n| 姓名 | {name} |\n| 外貌简述 | {appearance} |\n'
            '\n> 隔离试玩人物；未写入正式战役。\n',encoding='utf8')
        specs.append(dict(path=path,type=kind,side='enemy' if kind=='enemy' else 'party',position=position,
                          disclose=['hp','status'],known_info=appearance))
    (root/'tools').mkdir(parents=True)
    shutil.copy2(project/'tools/game_extensions.py',root/'tools/game_extensions.py')
    bridge.apply_event(root,dict(id='construct-demo-scene',expected_revision=0,action='scene',reason='isolated example rule playtest',
        narration='先看人物与怪物外形，按 K 试用构式。',scene='白垩街区 · 构式与形体试玩',viewer='坤哥',
        rules={'untrained':'lowest','firearms':'firearms-v1','exits':['1,2']},
        board={'cols':10,'rows':7,'terrain':{'6,0':{'type':'cover'},'3,4':{'type':'cover'}}},units=specs))
    bridge.apply_event(root,dict(id='construct-demo-start',expected_revision=1,action='start',reason='playtest first turn bonus',narration='K 打开技能：可先试红潮显现，再试暗影箭和雾锁。',initiative_context={'坤哥':100}))
    return root

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('destination');args=parser.parse_args();print(create(args.destination))
