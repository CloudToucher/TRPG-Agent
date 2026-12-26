"""Apply browser-QA decisions via the real Claude Code CLI contract, isolated root."""
import json
from pathlib import Path
import subprocess
import sys
import uuid
ROOT=Path(__file__).resolve().parents[1]
QA=ROOT/'tests/.browser-check'

def apply(action,**values):
    state=json.loads((QA/'runtime/web/state.json').read_text(encoding='utf-8'))
    ident='qa-'+uuid.uuid4().hex
    event=dict(id=ident,expected_revision=state['revision'],action=action,
               reason='隔离浏览器验收；不影响正式剧情',narration='【隔离验证】'+action+' 已由本地 DM 裁决。',**values)
    path=QA/'runtime/web/decisions'/f'{ident}.json';path.parent.mkdir(exist_ok=True)
    path.write_text(json.dumps(event,ensure_ascii=False),encoding='utf-8')
    run=subprocess.run([sys.executable,'-X','utf8',str(ROOT/'tools/web_bridge.py'),'--root',str(QA),
                        'apply',path.relative_to(QA).as_posix()],capture_output=True,text=True,encoding='utf-8')
    if run.returncode:raise RuntimeError(run.stderr)
    receipt=json.loads(run.stdout)
    print(json.dumps(dict(id=ident,action=action,status=receipt['status'],rolls=[r['breakdown'] for r in receipt['rolls']]),ensure_ascii=False))
    return receipt

def main():
    stage=sys.argv[1]
    state=json.loads((QA/'runtime/web/state.json').read_text(encoding='utf-8'))
    if stage=='pending':
        for req in list(state['requests'].values()):
            if req['status'] in ('written','rejected','cancelled'):continue
            payload=req.get('payload') or {}
            if req['kind']=='free':apply('reply',request_id=req['id'])
            elif req['kind']=='item':apply('item',request_id=req['id'],actor=req['viewer'],item_id=payload['item_id'],delta=-payload['quantity'],cost='free',revalidate_request=True)
            elif req['kind']=='action':
                op=payload['action'];args=dict(actor=req['viewer'],request_id=req['id'])
                if op=='move':args['destination']=payload['destination']
                if op=='attack':args.update(target=payload['target'],kind=payload['kind'],defense='tank',burst=payload.get('burst',False),aim=payload.get('aim',False))
                if op=='reload':args['magazine']=payload['magazine']
                apply(op,**args)
    elif stage=='clear-effects':
        effects=state['combat']['pending_effects']
        if effects:apply('patch',resolve_effects=list({e['event'] for e in effects}))
    elif stage=='reject-items':
        for req in state['requests'].values():
            if req['kind']=='item' and req['status'] not in ('written','rejected','cancelled'):
                apply('reply',request_id=req['id'],decision='rejected')
    elif stage=='end-player':apply('end_turn',actor='验证角色')
    elif stage=='npc':
        uid=state['combat']['order'][state['combat']['cursor']]
        if state['units'][uid]['stats']['hp']<=0:apply('advance',actor=uid)
        else:
            p=state['units'][uid]['position'];apply('move',actor=uid,destination=[p[0]-1,p[1]])
    elif stage=='end-npc':
        uid=state['combat']['order'][state['combat']['cursor']];apply('end_turn',actor=uid)
    elif stage=='end':apply('end',outcome='dm_end');apply('story')

if __name__=='__main__':main()
