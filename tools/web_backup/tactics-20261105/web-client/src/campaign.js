import { Battlefield, Portrait } from './scene.js';
import { mountShell } from './shell.js';

// The original copied shell/renderer stay in use; authoritative gameplay lives
// in the local service. Every confirmed input is saved before it is transmitted.
mountShell();
const $=id=>document.getElementById(id);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const btn=(label,action,value='')=>`<button type="button" data-do="${action}" data-value="${esc(value)}">${esc(label)}</button>`;
let state,scene,portrait,busy=false,polling=false,storageKey,storageOK=true,model,loaded=false,lastBoard='',lastCode='',offline=false;
let draft={version:2,selected:null,mode:'inspect',intent:null,text:'',outbox:null,view:null,bag:false,fireModes:{}};
document.querySelector('.brand-name').textContent='破碎向量';
document.querySelector('.brand-en').textContent='LOCAL CAMPAIGN';
document.querySelector('.brand').setAttribute('aria-label','破碎向量');
document.querySelector('.header-center').textContent='本地游戏 · 实时保存';
document.querySelector('.section-label').textContent='当前角色';
document.querySelector('.card-top').textContent='角色卡 · 运行态';
document.querySelector('.portrait-caption').textContent='当前操控角色';
document.querySelector('.card-trait').innerHTML='<div id="resources"></div>';
document.querySelector('.side-note').textContent='特殊需求：暂停后直接回 Claude Code 对话。';
$('portrait').setAttribute('aria-label','当前角色棋子');document.querySelector('.battlefield').setAttribute('aria-label','当前场景六边形战场');
document.querySelector('.scene-chapter').textContent='当前场景';
document.querySelector('.scene-corner').textContent='六边形 · 每格约 2 米';
document.querySelector('.scene-legend').innerHTML='<span>绿色：可移动</span><span>橙色：可攻击</span>';
document.querySelector('.dock-hint').textContent='右键拖动 · 滚轮缩放 · Q/E 转向 · B 背包 · Esc 检视';
document.querySelector('.footer').innerHTML='<span>破碎向量</span><span id="saveState" role="status">正在读取本地存档</span>';
$('soundButton').hidden=true;$('tutorialButton').textContent='操作说明';
$('tutorialButton').onclick=()=>notice('选择移动后点格子预览并确认；装备、物品和弹匣从背包选择。普通操作直接保存。特殊需求可暂停后回 Claude Code。');
$('moveButton').innerHTML='<span>移动</span>';
$('attackButton').innerHTML='<span>攻击</span>';
$('guardButton').innerHTML='<span>背包 / 装备</span>';$('guardButton').id='bagButton';
document.querySelector('.battle-subtitle').id='initiative';
document.querySelector('.battle-bottom').insertAdjacentHTML('afterbegin','<div id="confirmAction" class="confirm-action" hidden></div><div id="reaction" class="reaction" hidden></div>');
document.querySelector('.toolbar').insertAdjacentHTML('afterbegin','<button id="pauseButton">暂停 NPC 行动</button>');
document.querySelector('.workspace').insertAdjacentHTML('afterend',`<section class="campaign-panel"><div id="notices" role="status"></div><div id="shootingControls" class="shooting-controls"></div><div id="extraActions"></div><details id="handoffPanel"><summary>剧情 / 给 AI 的便条</summary><p>暂停后可以直接在 Claude Code 里说。这里的便条不会自动唤醒 AI，也不消耗行动。</p><textarea id="freeText" rows="3" placeholder="随时记录想法；点击发送才交给 AI"></textarea><div>${btn('发送便条','free')}${btn('重试未确认发送','retry')}${btn('放弃未执行草稿','discard')}</div><div id="requestList"></div></details></section>`);
document.body.insertAdjacentHTML('beforeend','<dialog id="bagDialog"><header><h2>背包与装备</h2><button id="closeBag">关闭</button></header><div id="bagContents"></div></dialog><dialog id="inspectDialog"><header><h2>人物检视</h2><button id="closeInspect">关闭</button></header><div id="inspectContents"></div></dialog>');
$('closeBag').onclick=()=>{draft.bag=false;persist();$('bagDialog').close();};
$('closeInspect').onclick=()=>$('inspectDialog').close();
$('freeText').oninput=()=>{draft.text=$('freeText').value;persist();};
$('bagButton').onclick=()=>openBag();
$('moveButton').onclick=()=>setMode('move');
$('attackButton').onclick=()=>setMode('attack');
$('endTurnButton').onclick=()=>prepare('end_turn',{},'结束当前回合');
$('pauseButton').onclick=()=>sendControl();
$('logButton').onclick=$('logToggle').onclick=()=>{$('battleLog').hidden=!$('battleLog').hidden;};
document.querySelector('.character-card').addEventListener('dblclick',()=>inspect(state?.viewer));
document.querySelector('.character-heading').addEventListener('click',()=>inspect(state?.viewer));
document.addEventListener('keydown',e=>{
  if(/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return;
  if(e.key.toLowerCase()==='b')openBag();
  if(e.key==='Escape')setMode('inspect');
  if(e.key.toLowerCase()==='q'&&scene){scene.targetRotation-=Math.PI/3;saveView();}
  if(e.key.toLowerCase()==='e'&&scene){scene.targetRotation+=Math.PI/3;saveView();}
});

function notice(message){$('notices').textContent=message;}
function persist(){
  if(!storageKey)return false;
  try{localStorage.setItem(storageKey,JSON.stringify(draft));storageOK=true;return true;}
  catch{storageOK=false;notice('浏览器暂存失败。未发送的新操作已保留在页面；请释放浏览器存储空间后重试。项目存档未删除。');return false;}
}
function restore(){
  storageKey='trpg_dynamic_v2_'+state.scope;
  try{
    const raw=localStorage.getItem(storageKey);if(raw){const parsed=JSON.parse(raw);if(parsed.version!==2)throw Error('version');draft={...draft,...parsed};}
  }catch{notice('浏览器草稿损坏或版本变化，已保留原始内容；从项目存档恢复。');try{localStorage.setItem(storageKey+'.recovery.'+Date.now(),localStorage.getItem(storageKey)||'');}catch{storageOK=false;}}
  if(draft.selected&&!state.units[draft.selected])draft.selected=state.viewer;
  $('freeText').value=draft.text||'';
  if(draft.outbox)notice('有一次发送尚未确认。可用原操作 ID 重试；不会重复扣除资源。');
}
function saveView(){if(scene){draft.view={rotation:scene.targetRotation,zoom:scene.zoom,pan:{x:scene.pan.x,z:scene.pan.z}};persist();}}
window.addEventListener('pagehide',()=>{saveView();persist();});
function setMode(mode){draft.mode=mode;persist();scene?.setMode(mode,true);render();}
function current(){return state?.combat?.order[state.combat.cursor];}
function own(){return state?.units[state.viewer];}
function myTurn(){return state?.mode==='combat'&&current()===state.viewer&&!state.combat.pending_attack&&!state.combat.pending_effects.length;}
function cardHtml(u){
  if(!u)return '<p>当前没有绑定玩家角色。请在原游戏对话恢复或创建角色，再由 Claude Code 绑定实际场景。</p>';
  const s=u.stats||{};
  return `<h2>${esc(u.name)}</h2><p>${esc(({player:'玩家角色',enemy:'敌对单位',npc:'DM 托管角色'})[u.type])} · ${esc(u.controller||'控制者未公开')}</p><p>${esc(u.known_info||u.role||'')}</p><div class="resource-grid">${['hp','sp','ep','pp'].filter(k=>k in s).map(k=>`<div><span>${k.toUpperCase()}</span><b>${s[k]} / ${s[k+'_max']??(k==='pp'?100:'?')}</b></div>`).join('')}</div><div class="stat-grid">${['str','agi','con','per','int','wil'].filter(k=>k in s).map(k=>`<span>${k.toUpperCase()} <b>${s[k]}</b></span>`).join('')}</div>${u.skills?`<p>技能：${Object.entries(u.skills).filter(([,v])=>v>0).map(([k,v])=>esc(k)+' '+v).join(' · ')||'无已训练技能'}</p>`:''}${u.equipment?`<p>手持：${esc(u.equipment.weapon||'无')} · 护甲 ${esc(u.equipment.armor??0)}</p>`:''}<p>状态：${esc((u.status||[]).map(x=>typeof x==='string'?x:x.name+(x.remaining?'（'+x.remaining+'回合）':'')).join('、')||'无已公开状态')}</p>${u.status_rows?`<p>${u.status_rows.map(r=>r.map(esc).join(' · ')).join('<br>')}</p>`:''}`;
}
function inspect(uid){if(!state.units[uid])return;draft.selected=uid;persist();$('inspectContents').innerHTML=cardHtml(state.units[uid]);if(!$('inspectDialog').open)$('inspectDialog').showModal();}
function openBag(){draft.bag=true;persist();renderBag();if(!$('bagDialog').open)$('bagDialog').showModal();}
function chosenFireMode(){
  const f=state.firearm;if(!f)return null;
  return f.modes.find(m=>m.id===draft.fireModes?.[own()?.equipment?.weapon])||f.modes[0];
}
function gunService(){
  const f=state.firearm;if(!f)return '';
  return (f.jammed?btn('清障 · 副行动','clear_jam')+(own()?.actions?.sub===0?btn('清障 · 用主行动','clear_jam-main'):''):'')+
    (f.needs_cycle&&!f.jammed?btn('操作枪栓 · 副行动','cycle')+(own()?.actions?.sub===0?btn('操作枪栓 · 用主行动','cycle-main'):''):'');
}
function prepareAttack(target){
  const shot=chosenFireMode();if(shot&&!shot.available){notice(shot.reason);return;}
  const payload={target};if(shot)payload.fire_mode=shot.id;
  prepare('attack',payload,'使用 '+own().equipment.weapon+' · '+(shot?shot.label+'，'+shot.costs.map(x=>x==='main'?'主行动':'副行动').join('+')+' / '+shot.rounds+' 发；':'')+'目标 '+state.units[target].name);
}
function renderShooting(){
  const f=state.firearm,u=own(),selected=chosenFireMode();
  $('shootingControls').innerHTML=!f?'':`<strong>${esc(u.equipment.weapon)} · ${esc(f.label)} · ${u.equipment.ammo.current_mag}/${u.equipment.ammo.mag_capacity} 发</strong><p>${f.jammed?'卡壳 · 需清障':f.needs_cycle?'射后待操作枪栓':'可击发'} · ${f.policy==='legacy'?'本战局沿用旧伤害公式':'枪械伤害平衡 v1：属性和技能只加命中'}</p><div class="fire-modes">${f.modes.map(m=>`<button type="button" data-do="fire-mode" data-value="${m.id}" aria-pressed="${m.id===selected.id}">${esc(m.label)} · ${m.rounds} 发<br><small>${m.costs.map(x=>x==='main'?'主':'副').join('+')}行动 · 命中 ${m.hit>=0?'+':''}${m.hit}d8${m.available?'':' · '+esc(m.reason)}</small></button>`).join('')}</div><p>选中：${esc(selected.label)} · ${f.policy==='legacy'?'伤害按旧战局公式':`裸伤 ${selected.damage_dice}d8（护甲减骰，要害另加1d8）`}。连射/扫射只结算一次伤害。</p>${gunService()}`;
}
function renderBag(){
  const u=own();if(!u){$('bagContents').innerHTML=cardHtml(null);return;}
  const eq=u.equipment||{},ammo=eq.ammo||{};
  $('bagContents').innerHTML=`<p>${esc(u.name)} · 负重上限 ${u.load_limit} kg。重量空白表示原卡未填写。</p><h3>装备</h3>${(state.gear||[]).map(g=>`<div class="bag-row"><strong>${esc(g.name)}</strong><span>${g.equipped?'手持':'收纳'}</span>${btn(g.equipped?'收纳':'装备','equip',g.id)}${!g.equipped&&u.actions?.sub===0&&u.actions?.main?btn('装备 · 用主行动','equip-main',g.id):''}</div>`).join('')||'<p>无装备</p>'}<h3>枪械操作</h3>${gunService()}<h3>弹匣</h3>${eq.ammo?`<p>当前：${ammo.current_mag} / ${ammo.mag_capacity}</p>${Array.isArray(ammo.magazines)?ammo.magazines.map((n,i)=>`<div class="bag-row"><span>弹匣 ${i+1}：${n} / ${ammo.mag_capacity}</span>${btn('换入 · 副行动','reload',i)}${btn('紧急换入 · 主行动','reload-main',i)}</div>`).join(''):'备用弹匣还没有逐枚记录余弹，请暂停后补全。'}`:'<p>当前武器没有弹匣</p>'}<h3>物品</h3>${(u.inventory||[]).map(i=>`<div class="bag-row"><strong>${esc(i.name)} × ${i.quantity}</strong><span>${esc(i.weight||'重量未填写')} · ${esc(i.note)}</span><div>${(state.item_actions?.[i.item_id]||[]).map(op=>btn(op,'use',i.item_id+'|'+op)).join('')}${btn('丢弃 1 件','drop',i.item_id)}${btn('特殊用法 / 交易','ask-item',i.item_id)}</div></div>`).join('')}<h3>附近地面</h3>${(state.ground_items||[]).map(i=>`<div class="bag-row"><span>${esc(i.name)} × ${i.quantity}</span>${btn('拾取 1 件','pickup',i.id)}</div>`).join('')||'<p>无已记录物品</p>'}<p>未定义效果的物品不会被猜测消耗。暂停后让 Claude Code 按当前需求实现用法。</p>`;
}

function adapt(s){
  const units=Object.values(s.units).map(u=>({id:u.id,name:u.name,q:u.position[0],r:u.position[1],hp:u.stats?.hp??(u.incapacitated?0:1),hpKnown:!!u.stats,maxHp:u.stats?.hp_max||0,removed:u.removed,kind:u.type==='enemy'?'strider':'hero'}));
  const hero=units.find(u=>u.id===s.viewer);if(!hero)return null;
  const tiles=[];for(let q=0;q<s.board.cols;q++)for(let row=0;row<s.board.rows;row++){const r=row-Math.floor(q/2),key=q+','+r,t=s.board.terrain[key]||{};tiles.push({q,r,key,type:t.type||'normal',blocked:t.type==='wall',height:({wall:1.65,cover:.55,rubble:.4,collapse:.4,high:.25})[t.type]||0});}
  const value={hero,enemies:units.filter(u=>u!==hero),tiles,board:new Map(tiles.map(t=>[t.key,t])),get alive(){return this.enemies.filter(u=>u.hp>0&&!u.removed);},get moves(){return new Map(Object.entries(state.movement||{}).filter(([,v])=>v.cost>0).map(([k,v])=>[k,v.path.slice(1).map(([q,r])=>({q,r}))]));},get targets(){return Object.keys(state.targets?.[state.attack_kind]||{}).map(id=>this.enemies.find(u=>u.id===id)).filter(Boolean);}};
  return value;
}
function onMap(hit){
  if(draft.mode==='attack'&&hit.unit&&state.targets?.[state.attack_kind]?.[hit.unit]){prepareAttack(hit.unit);return;}
  if(draft.mode==='move'&&state.movement?.[hit.key]?.cost){const r=state.movement[hit.key];prepare('move',{destination:hit.key.split(',').map(Number)},'移动 '+r.cost+' 格'+(r.warnings.length?' · '+r.warnings.join('；'):''));return;}
  if(draft.mode.startsWith('ability:')){const id=draft.mode.slice(8),a=state.abilities.find(a=>a.id===id);prepare('ability',{ability:id,payload:a.target==='tile'?{destination:hit.key.split(',').map(Number)}:{target:hit.unit}},a.label);return;}
  if(hit.unit)inspect(hit.unit);
}
function prepare(action,payload,label){
  if(busy||draft.outbox){notice('请先确认或重试上一次发送。');return;}
  draft.intent={action,payload,label,revision:state.revision,card:own()?.revision};persist();render();
  if($('bagDialog').open){draft.bag=false;persist();$('bagDialog').close();}
  $('confirmAction').scrollIntoView({block:'nearest',behavior:'smooth'});
}
function render(){
  if(!state)return;
  const u=own(),c=state.mode==='combat'?state.combat:null;
  document.querySelector('.battle-heading h1').textContent=state.scene||'等待当前剧情';
  $('roundNumber').textContent=c?String(c.round).padStart(2,'0'):'—';
  $('phaseLabel').textContent=!c?'剧情':c.pending_effects.length?'特殊效果待处理':c.pending_attack?(c.paused?'NPC 已暂停 · 待防御':'选择防御'):myTurn()?(c.paused?'玩家阶段 · NPC 已暂停':'玩家阶段'):c.paused?'NPC 已暂停':'NPC 阶段';
  $('initiative').textContent=c?c.order.map(id=>(id===current()?'▶ ':'')+(state.units[id]?.name||id)).join(' → '):state.handoff?('战斗已结束 · '+({victory:'胜利',defeat:'队伍失能',retreat:'撤退',dm_end:'剧情结束'})[state.handoff.outcome]+' · '+(state.handoff.status==='acknowledged'?'已接回剧情':'等待 AI 继续叙事')):u?'当前剧情 · 可查看角色与背包':'从原游戏对话绑定当前角色与场景';
  document.querySelector('.character-heading h2').textContent=u?.name||'尚无玩家角色';
  document.querySelector('.class-badge').textContent=u?.role||'玩家';
  document.querySelector('.character-sub').textContent=u?.controller||'未绑定';
  $('healthText').textContent=u?`${u.stats.hp} / ${u.stats.hp_max}`:'—';
  const hp=u?.stats.hp||0,max=u?.stats.hp_max||1;$('healthBar').innerHTML=Array.from({length:Math.min(16,max)},(_,i)=>`<i class="health-slot ${i>=Math.ceil(Math.min(16,max)*hp/max)?'empty':''}"></i>`).join('');
  $('healthBar').setAttribute('aria-label',(u?.name||'角色')+'生命值');$('healthBar').setAttribute('aria-valuenow',hp);$('healthBar').setAttribute('aria-valuemax',max);
  document.querySelector('.stats-row').innerHTML=`<div>主行动 <b>${c?u?.actions?.main??'—':'—'}</b></div><div>副行动 <b>${c?u?.actions?.sub??'—':'—'}</b></div><div>移动 <b>${c?u?.actions?.movement??'—':'—'}</b></div>`;
  $('resources').innerHTML=u?['sp','ep','pp'].map(k=>`<span>${k.toUpperCase()} ${u.stats[k]??'—'}/${u.stats[k+'_max']??(k==='pp'?100:'—')}</span>`).join(' · ')+'<br>'+btn('完整角色卡','inspect',u.id):'请在 Claude Code 创建或恢复角色卡。';
  $('enemyList').innerHTML=Object.values(state.units).filter(x=>x.id!==state.viewer).map(x=>`<button class="enemy-card" data-do="inspect" data-value="${esc(x.id)}"><span>${esc(x.name)}</span><small>${esc(x.type)} · ${x.stats?x.stats.hp+'/'+x.stats.hp_max:'情报未公开'}</small></button>`).join('');
  $('enemyCount').textContent=String(Object.keys(state.units).length);$('enemyDetails').textContent='点击人物检视目前公开的情报。';
  $('statusMessage').textContent=c?.pending_effects.length?'已暂停：'+c.pending_effects.map(e=>e.note).join('；')+'。请回 Claude Code 处理。':state.narration||state.notices.join(' ');
  $('pauseButton').disabled=!c||busy;$('pauseButton').textContent=c?.paused?'继续 NPC 行动':'暂停 NPC 行动';
  $('moveButton').setAttribute('aria-pressed',String(draft.mode==='move'));$('attackButton').setAttribute('aria-pressed',String(draft.mode==='attack'));
  $('moveButton').disabled=busy||!myTurn();$('attackButton').disabled=busy||!myTurn()||!u?.actions?.main;$('endTurnButton').disabled=busy||!myTurn();
  $('bagButton').disabled=!u;$('endTurnTitle').textContent='结束回合';$('endTurnSub').textContent='实时保存';
  $('saveState').textContent=offline?'连接中断 · 已保存状态保留':busy?'正在保存…':`项目已保存 · v${state.revision}${draft.outbox?' · 有待确认发送':''}`;
  $('confirmAction').hidden=!draft.intent;
  if(draft.intent)$('confirmAction').innerHTML=`<span>${esc(draft.intent.label)}${draft.intent.revision!==state.revision?'（现场已更新，请重新选择）':''}</span>${btn('确认操作','confirm')}${btn('取消草稿','cancel')}`;
  const pending=c?.pending_attack;
  $('reaction').hidden=!pending||pending.target!==state.viewer;
  if(pending)$('reaction').innerHTML=`<strong>${esc(state.units[pending.actor]?.name)} 正在攻击，选择本次防御</strong>${c.paused?'<span>先继续 NPC 行动，再确认防御</span>':btn('闪避','defend','evade')+btn('硬扛','defend','tank')}${c.block_available?btn('格挡','defend','block'):''}`;
  $('extraActions').innerHTML=(draft.mode==='attack'&&myTurn()?Object.keys(state.targets?.[state.attack_kind]||{}).filter(id=>state.units[id]?.side!==u.side).map(id=>btn('攻击 '+state.units[id].name,'attack-target',id)).join(''):'')+(myTurn()?btn('冲刺','sprint')+((u.status||[]).some(x=>(x.name||x)==='跌倒')?btn('起身','stand'):'')+btn('从出口撤退','retreat'):'')+(state.abilities||[]).map(a=>btn(a.label,'ability',a.id)).join('');
  renderShooting();
  $('battleLog').innerHTML=state.events.slice().reverse().map(e=>`<p><b>${esc(e.narration)}</b>${e.rolls.map(r=>`<small>${esc(r.label)} · ${esc(r.breakdown)} = ${r.evaluated_total??r.total}</small>`).join('')}</p>`).join('');
  $('logCount').textContent=state.events.length;
  $('requestList').innerHTML=state.requests.map(r=>`<p>${esc(r.text)} · ${esc(({waiting_dm:'等待 AI',written:'已回复并写入',rejected:'驳回',cancelled:'已取消',write_failed:'写入失败'})[r.status]||r.status)} ${esc(r.reply||'')}</p>`).join('');
  if($('inspectDialog').open)$('inspectContents').innerHTML=cardHtml(state.units[draft.selected]);
  if($('bagDialog').open)renderBag();
  if(scene)scene.setMode(draft.mode,true);
}

async function refresh(animate=false){
  const response=await fetch('/api/state',{cache:'no-store'});const next=await response.json();if(!response.ok)throw Error(next.error);
  const previous=state;state=next;offline=false;
  if(!loaded){restore();loaded=true;lastCode=state.client_revision;}
  if(!busy&&draft.outbox){
    const received=state.events.some(e=>e.id===draft.outbox.data.id)||state.requests.some(e=>e.id===draft.outbox.data.id);
    if(received){draft.outbox=null;draft.intent=null;persist();notice('上一次发送已确认保存。');}
  }
  const newModel=adapt(state);
  if(newModel){
    const board=JSON.stringify(state.board);
    if(!scene){model=newModel;scene=new Battlefield($('scene'),model,{click:onMap,view:saveView});portrait=new Portrait($('portrait'));if(draft.view){scene.targetRotation=draft.view.rotation;scene.zoom=draft.view.zoom;scene.pan.set(draft.view.pan?.x||0,0,draft.view.pan?.z||0);scene.resize();}}
    else{
      if(animate&&previous){
        const event=state.events.at(-1);
        for(const u of Object.values(state.units)){const old=previous.units[u.id];if(old&&old.position.join(',')!==u.position.join(',')){const path=event?.actor===u.id&&event.path?event.path.slice(1):[u.position];await scene.move(u.id,path.map(([q,r])=>({q,r})));}}
        if(event?.action==='attack'&&event.id!==previous.events.at(-1)?.id){if(event.actor&&event.target)await scene.strike(event.actor,event.target);for(const u of Object.values(state.units)){const old=previous.units[u.id];if(old?.stats&&u.stats&&u.stats.hp<old.stats.hp){scene.impact(u.id);scene.float(u.id,String(u.stats.hp-old.stats.hp));}}}
      }
      for(const k of ['hero','enemies','tiles','board'])model[k]=newModel[k];scene.game=model;if(lastBoard!==board)scene.rebuildBoard();else scene.syncUnits();
    }
    lastBoard=board;
  }
  $('loadScreen').hidden=true;$('loadScreen').style.display='none';
  render();
  if(!previous&&draft.bag)openBag();
}
async function transmit(envelope){
  if(busy)return;busy=true;render();
  try{
    const response=await fetch(envelope.path,{method:'POST',headers:{'Content-Type':'application/json','X-TRPG-Token':state.csrf},body:JSON.stringify(envelope.data)});
    const receipt=await response.json();if(!response.ok){notice(receipt.error);if(response.status===409&&!receipt.retry_same_id){draft.outbox=null;persist();}return;}
    draft.outbox=null;draft.intent=null;if(envelope.path==='/api/request'){draft.text='';$('freeText').value='';}persist();notice('已保存。');await refresh(true);
  }catch(error){offline=true;notice('发送结果尚未确认。草稿和原操作 ID 已保存；恢复连接后点击重试。');}
  finally{busy=false;render();}
}
async function queue(path,data){
  if(draft.outbox){notice('上一次操作尚未确认，请先重试。');return;}
  draft.outbox={path,data};if(!persist()){draft.outbox=null;return;}await transmit(draft.outbox);
}
async function confirm(){
  const i=draft.intent;if(!i)return;
  if(i.revision!==state.revision||i.card!==own()?.revision){notice('现场已变化；请重新选择操作，草稿没有自动执行。');return;}
  await queue('/api/action',{id:crypto.randomUUID(),expected_revision:state.revision,card_revision:own().revision,combat_id:state.combat?.id,turn:state.combat?.turn,action:i.action,payload:i.payload});
}
async function sendControl(){if(!state.combat)return;await queue('/api/pause',{id:crypto.randomUUID(),combat_id:state.combat.id,paused:!state.combat.paused});}
document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-do]');if(!b)return;const action=b.dataset.do,value=b.dataset.value;
  if(action==='inspect')inspect(value);
  else if(action==='confirm')await confirm();
  else if(action==='attack-target')prepareAttack(value);
  else if(action==='fire-mode'){draft.fireModes??={};draft.fireModes[own().equipment.weapon]=value;if(draft.intent?.action==='attack')draft.intent=null;persist();render();}
  else if(['cycle','cycle-main','clear_jam','clear_jam-main'].includes(action))prepare(action.replace('-main',''),{use_main:action.endsWith('-main')},b.textContent);
  else if(action==='cancel'){draft.intent=null;persist();render();}
  else if(action==='equip'||action==='equip-main')prepare('equip',{gear:value,use_main:action==='equip-main'},'选择此装备：'+state.gear.find(g=>g.id===value)?.name);
  else if(action.startsWith('reload'))prepare('reload',{magazine:Number(value),cost:action==='reload-main'?'main':'sub'},'换入弹匣 '+(Number(value)+1));
  else if(action==='pickup')prepare('pickup',{ground_id:value,quantity:1},'拾取这件地面物品');
  else if(action==='drop')prepare('item',{item_id:value,operation:'drop',quantity:1},'丢弃这件物品，数量 1');
  else if(action==='use'){const [id,operation]=value.split('|');prepare('item',{item_id:id,operation,quantity:1},operation+' · 1 件');}
  else if(action==='ask-item'){const item=own().inventory.find(i=>i.item_id===value);draft.text='我想使用 / 交易 '+item.name+'：';$('freeText').value=draft.text;persist();$('bagDialog').close();$('handoffPanel').open=true;notice('可暂停后直接回 Claude Code 说明需求，或补完这条便条。');}
  else if(['sprint','stand','retreat'].includes(action))prepare(action,{},b.textContent);
  else if(action==='ability'){const a=state.abilities.find(a=>a.id===value);if(a.target==='self')prepare('ability',{ability:value,payload:{}},a.label);else{setMode('ability:'+value);notice('点击地图选择能力目标。');}}
  else if(action==='defend')prepare('defend',{attack_id:state.combat.pending_attack.id,defense:value},'本次防御：'+b.textContent);
  else if(action==='free'){if(!draft.text.trim())return;await queue('/api/request',{id:crypto.randomUUID(),kind:'free',text:draft.text,payload:{},card_revision:own()?.revision,combat_id:state.combat?.id,turn:state.combat?.turn});}
  else if(action==='retry'){if(draft.outbox){await refresh();if(draft.outbox)await transmit(draft.outbox);}else notice('没有待确认发送。');}
  else if(action==='discard'){if(draft.outbox){notice('发送结果未知时不能直接丢弃；先重试原 ID 确认结果。');return;}draft.intent=null;persist();render();}
});
async function poll(){if(busy||polling)return;polling=true;try{await refresh(true);}catch(error){offline=true;$('loadScreen').style.display='none';notice('本地服务暂不可用：'+error.message+'。存档与浏览器草稿保留。');render();}finally{polling=false;}}
await poll();setInterval(poll,900);
