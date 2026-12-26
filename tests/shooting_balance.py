"""Measure the actual attack/formula engine without writing campaign files."""
import argparse
import copy
import json
from pathlib import Path
import sys
import time

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'tools'))
import web_bridge as bridge
import firearms


class Probe(bridge.Adjudication):
    def numeric(self, uid, changes):
        u=self.s['units'][uid]
        for k,v in changes.items():
            if k=='equipment.ammo.current_mag':u['equipment']['ammo']['current_mag']+=v
            else:u['stats'][k]+=v

    def fields(self, uid, changes):
        self.s['units'][uid]['equipment'].setdefault('firearm',{}).update(changes['equipment']['firearm'])


def sample(n):
    cases=[('旧步枪单发','auto',4,'single','legacy'),('半自动单发','semi',3,'single',firearms.VERSION),
           ('半自动快速连射','semi',3,'rapid',firearms.VERSION),('半自动精准','semi',3,'aim',firearms.VERSION),
           ('自动步枪单发','auto',4,'single',firearms.VERSION),('自动步枪三发点射','auto',4,'burst',firearms.VERSION),
           ('自动步枪扫射','auto',4,'auto',firearms.VERSION),('大口径栓动单发','bolt',5,'single',firearms.VERSION),
           ('大口径栓动精准','bolt',5,'aim',firearms.VERSION)]
    rows=[]
    for target_name,hp,armor,agi,evade,cover,per,shoot in [('受训角色',23,1,3,2,False,3,2),('半掩体角色',23,1,3,2,True,3,2),('一级感染者',13,0,2,0,False,3,2),('未训练坤哥→感染者',13,0,2,0,False,2,0)]:
        for label,action,base,mode,policy in cases:
            attacker=dict(id='shooter',name='shooter',type='player',side='party',position=[1,2],
                stats=dict(hp=23,hp_max=23,per=per,agi=3,con=3,str=3),skills={'shoot':shoot},status=[],
                equipment=dict(weapon=label,base_dmg=base,kind='rifle',firearm={'action':action},
                               ammo={'current_mag':20,'mag_capacity':20}),actions={'main':1,'sub':1,'movement':3,'move_started':False})
            target=dict(id='target',name='target',type='enemy',side='enemy',position=[5,2],
                stats=dict(hp=hp,hp_max=hp,agi=agi,con=3),skills={'evade':evade},status=[],equipment={'armor':armor})
            template=dict(mode='combat',rules={'untrained':'lowest','firearms':policy},units={'shooter':attacker,'target':target},
                board={'cols':17,'rows':13,'terrain':{'4,2':{'type':'cover'}} if cover else {}},
                combat={'order':['shooter','target'],'cursor':0,'paused':False,'pending_effects':[],'attackers':{}})
            hits=kills=total=hit_total=fumbles=0
            for i in range(n):
                state=copy.deepcopy(template)
                e=dict(id=f'probe-{i}',actor='shooter',target='target',kind='rifle',defense='evade',fire_mode=mode)
                judge=Probe(None,state,e);judge.attack();result=judge.details[-1]
                hits+=result['hit'];kills+=result['damage']>=hp;total+=result['damage'];hit_total+=result['damage']
                fumbles+=any(x['type']=='fumble' for x in state['combat']['pending_effects'])
            shot=firearms.mode(attacker['equipment'],{'fire_mode':mode})
            rows.append(dict(target=target_name,mode=label,trials=n,hit_rate=round(hits/n,4),kill_rate=round(kills/n,4),
                mean_damage=round(total/n,2),mean_on_hit=round(hit_total/max(1,hits),2),jam_rate=round(fumbles/n,4),
                ammo=shot['rounds'],costs=shot['costs'],cycle_cost='sub per follow-up shot' if action=='bolt' else None))
            print(target_name,label,rows[-1]['mean_damage'],flush=True)
    return rows


def main():
    parser=argparse.ArgumentParser();parser.add_argument('--trials',type=int,default=4000);parser.add_argument('--output',required=True)
    args=parser.parse_args();out=Path(args.output);out.mkdir(parents=True,exist_ok=True);started=time.time();rows=sample(args.trials)
    (out/'balance.json').write_text(json.dumps({'trials_per_case':args.trials,'seconds':round(time.time()-started,2),'rows':rows},ensure_ascii=False,indent=2),encoding='utf-8')
    lines=['# 射击伤害平衡实测','',f'每组 {args.trials} 次，实际 Adjudication.attack + 本地 d8 公式解析器，SystemRandom，无预设骰点。纯内存统计，不写任何角色卡。',
        '', '射手 PER3 / 射击等级2；目标分别为 HP23/护甲1/AGI3/闪避2、同数值半掩体、真实一级感染者数值 HP13/护甲0/AGI2/闪避0（未受训取低）。无伤情、无高地。末组改用真实坤哥 PER2 / 射击0，检验未受训射击。',
        '', '命中率含大失败强制未命中；击倒率为一次宣告把满血目标降到0的概率；期望伤害包含未命中0伤害。按命中后伤害统计时包括要害+1d8。全自动6发仅一次伤害，不是6次独立攻击。',
        '', '| 目标 | 模式 | 命中率 | 满血击倒率 | 期望伤害/宣告 | 命中后均伤 | 弹耗 |', '|---|---|---:|---:|---:|---:|---:|']
    for r in rows:lines.append(f"| {r['target']} | {r['mode']} | {r['hit_rate']:.1%} | {r['kill_rate']:.1%} | {r['mean_damage']} | {r['mean_on_hit']} | {r['ammo']} |")
    lines.extend(['','行动成本：单发/连射/点射/精准均1主；扫射1主+1副，失去常规移动/换弹机会。栓动每次射后另需1副操作枪栓，可留到下回合；无副时可明确花主行动。',
        '', '样本装备：半自动手枪3d8、自动步枪4d8、大口径栓动5d8。5d8来自这个测试武器的口径设定，不是“栓动”自动增加伤害；同弹药同base_dmg不因枪机不同而增伤。',
        '', '限制：这是单次攻击统计，没有模拟整场走位、逐弹匣补给、卡壳清障所损失的后续回合或团队配合。每组4000次的概率抽样误差最坏约±1.6个百分点（95%）；不能把微小差别视为定论。近战伤害仍沿用现有规则，未在本轮全局重平衡。',
        '', '仍保留原规则“最低1d8”和8追骰，因此重甲不是免疫、低概率高伤仍存在。平衡版技能0只对属性骰取最低，情境骰另外加减；修复了原实现把连射加骰也取最低而降低命中、远距离减骰反而提高命中的问题。legacy保留旧计算。'])
    (out/'balance.md').write_text('\n'.join(lines)+'\n',encoding='utf-8')


if __name__=='__main__':main()
