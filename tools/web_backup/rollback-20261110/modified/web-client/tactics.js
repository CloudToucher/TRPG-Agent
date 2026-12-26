import { Battlefield } from './scene.js';
import { sfx } from './audio.js';
import { esc, icon, paintHealth, statuses, costText, moveHint, activity, movementHint, skillName, unitIdentity, affiliation, abilityAimHint, movementResult, abilitySummary, eventSummary } from './tactical-ui.js';

// This shell owns presentation only. The transaction service owns all rules, dice and saves.
const $ = id => document.getElementById(id);
const rendered=new Map();
const html = (id, value) => { const el=$(id); if(el && rendered.get(id)!==value){const health=[...el.querySelectorAll('.hp-pips[id]')],opened=new Set([...el.querySelectorAll('details[data-fold][open]')].map(d=>d.dataset.fold));el.innerHTML=value;for(const d of el.querySelectorAll('details[data-fold]'))d.open=opened.has(d.dataset.fold);for(const node of health){const replacement=document.getElementById(node.id);if(replacement&&el.contains(replacement))replacement.replaceWith(node);}rendered.set(id,value);} };
const button = (label, action, value='', extra='') => `<button type="button" data-do="${action}" data-value="${esc(value)}" ${extra}>${label}</button>`;
const close = target => button(icon('close'), 'close', target, 'class="icon-button" aria-label="关闭"');
const command = (id, label, glyph, key, subtitle) => `<button id="${id}" class="action-button" type="button"><kbd>${key}</kbd><span>${icon(glyph)}${label}</span><small>${subtitle}</small></button>`;
$('app').innerHTML=`<main class="tactical-app">
  <header class="topbar"><div class="brand">${icon('skill')}<div><div class="brand-name">破碎向量</div><div class="brand-en">FRACTURED VECTOR / TACTICS</div></div></div><span id="sceneTitle" class="scene-title"></span><nav class="toolbar"><span id="saveState" class="save-state" role="status">读取存档</span><button id="pauseButton" class="inline-button text-tool">暂停行动</button><div class="audio-control"><button id="audioButton" class="icon-button" title="音效 (点击静音/取消)" aria-label="音效开关">${icon('sound')}</button><input id="audioVolume" type="range" min="0" max="1" step="0.05" aria-label="音量"></div><button id="logButton" class="icon-button" title="本轮行动记录 L" aria-label="行动记录">${icon('log')}</button><a class="icon-button" href="/src/fx-lab.html" target="_blank" rel="noopener" title="特效实验室" aria-label="特效实验室">${icon('spike')}</a><button id="helpButton" class="icon-button" title="操作与规则" aria-label="操作与规则">${icon('info')}</button></nav></header>
  <section class="round-strip" aria-label="行动顺序"><div class="round-block"><b id="round">—</b><span>ROUND</span></div><div id="initiative" class="initiative"></div><div id="phase" class="phase"></div></section>
  <section id="battlefield" class="battlefield" aria-label="战术地图"><div id="scene" class="scene"><div class="scene-labels"></div><div class="hover-tooltip" hidden></div></div>
    <div class="map-caption"><span class="eyebrow">TACTICAL FIELD</span><h1 id="mapTitle"></h1><p id="mapSubtitle">白色地面 / 灰色阴影 / 六边形每格约 2 米</p></div>
    <div class="map-tools"><button id="zoomOut" class="icon-button" aria-label="缩小地图" title="缩小地图">−</button><button id="zoomIn" class="icon-button" aria-label="放大地图" title="放大地图">+</button><button id="rotateLeft" class="icon-button rotate" aria-label="左转视角">Q</button><button id="rotateRight" class="icon-button rotate" aria-label="右转视角">E</button><button id="homeButton" class="icon-button" aria-label="重置视角" title="重置视角">${icon('home')}</button></div>
    <aside id="inspectCard" class="inspect-card" hidden></aside>
    <aside id="logPanel" class="log-panel" hidden><header><div><span class="eyebrow">ACTION JOURNAL</span><h3>战场记录</h3></div>${close('logPanel')}</header><div id="logContents"></div></aside>
    <aside id="skillPanel" class="popup-actions" hidden></aside>
    <aside id="tacticalConfirm" class="popup-actions" hidden></aside>
    <aside id="aimConfirm" class="aim-confirm" hidden></aside>
    <div id="shootingModes" class="shooting-modes" hidden></div>
    <div id="toast" class="toast" role="status" hidden></div>
    <aside id="recovery" class="connection-recovery" hidden><p id="recoveryText"></p><button id="retryButton">检查并重试原操作</button></aside>
    <div id="emptyState" class="empty-state" hidden>${icon('home')}<h2>等待角色进入战场</h2><p>当前存档未绑定玩家。创建或恢复角色并绑定场景后，地图会在这里展开。</p></div>
    <footer class="command-zone"><div class="command-top"><div class="actor-summary"><button id="actorName" title="查看完整角色卡">—</button><div class="actor-health"><small id="actorHpText"></small><div id="actorHp" class="hp-pips"></div></div></div><div id="actionResources" class="action-resources"></div><p id="contextHint" class="context-hint"></p></div>
      <div class="command-dock"><div class="action-group">${command('moveButton','移动','move','M','悬停预览成本')}${command('attackButton','攻击','attack','A','主行动')}${command('guardButton','守势','guard','G','主行动 · 闪避+2d8')}${command('sprintButton','冲刺','sprint','R','主行动 · +3移动')}${command('bagButton','背包','bag','B','装备 / 物品')}${command('skillButton','技能','skill','K','已掌握构式')}${command('undoButton','撤回','undo','Z','上一步')}${command('retreatButton','撤离','retreat','','出口 · 主行动')}</div><button id="endTurnButton" class="end-turn">结束回合<small>Enter</small></button></div>
      <div class="dock-footer"><span id="storyStatus"></span></div>
    </footer>
  </section>
</main><div id="loading" class="loading"><h2>破碎向量</h2><p>读取战术现场…</p></div>
<dialog id="bagDialog" aria-labelledby="bagTitle"><header class="dialog-header"><div><span class="eyebrow">FIELD INVENTORY</span><h2 id="bagTitle">背包与装备</h2><p id="bagSubtitle"></p></div>${close('bagDialog')}</header><div class="dialog-body"><nav id="bagTabs" class="bag-tabs"></nav><div id="bagContents"></div></div></dialog>
<dialog id="detailDialog" class="detail-sheet" aria-labelledby="detailTitle"><header class="dialog-header"><div><span class="eyebrow">PERSONNEL FILE</span><h2 id="detailTitle">角色信息</h2></div>${close('detailDialog')}</header><div id="detailContents" class="dialog-body"></div></dialog>
<dialog id="helpDialog" aria-labelledby="helpTitle"><header class="dialog-header"><div><span class="eyebrow">FIELD GUIDE</span><h2 id="helpTitle">操作与规则</h2></div>${close('helpDialog')}</header><div class="dialog-body help-grid"><section><h3>01 / 地图优先</h3><p>左键选中单位；信息浮在棋子旁。M 移动、A 攻击，悬停查看路径或射程，点击目标执行。触屏先点选预览，再按出现的行动按钮执行。Esc 取消模式。右键拖动、滚轮缩放、Q/E 转向。</p></section><section><h3>02 / 行动成本</h3><p>首次标准移动消耗副行动，剩余移动可分段使用。副行动用完，或路径超出剩余移动时，可消耗主行动获得额外移动。橙色路径标记主行动成本；虚线路段视野不明。未知移动遇阻停下，按实际路程结算，进入延长路段才消耗主行动。</p></section><section><h3>03 / 被动防御</h3><p>普通受击默认自动闪避。守势消耗 1 主行动，被动闪避 +2d8，持续到自己下一回合开始。无需为每次受击点击确认。</p></section><section><h3>04 / 撤回边界</h3><p>Z 撤回当前回合最近的无检定操作，恢复位置、行动与装备。攻击、地形检定、受伤、揭露新视野、回合推进或外部修改会锁定此前撤回；骰点和原事件保留。</p></section><section><h3>05 / 生命与状态</h3><p>每格最多 2 HP。红色：满格；灰橙：该格受伤；灰黑：该格耗空。出现耗空格时标记重伤。头顶图标显示眩晕、无法移动、燃烧等已公开状态。</p></section><section><h3>06 / 射程与遮挡</h3><p>橙色浅面为有效射程；虚线边界为远射程（命中 −2d8）；灰斜线为视线被阻挡。深橙框是可选敌人。未定义特殊效果会暂停保存，可返回游戏对话处理。</p></section></div></dialog>`;

// The dock can grow when costs wrap on a narrow screen; keep the map above it.
const dockObserver=new ResizeObserver(entries=>{
  const height=entries[0].target.getBoundingClientRect().height;
  $('battlefield').style.setProperty('--command-height',Math.ceil(height)+'px');
});
dockObserver.observe(document.querySelector('.command-zone'));

let state=null, scene=null, model=null, boardKey='', loaded=false, busy=false, offline=false, fetching=null, storageKey='', toastTimer, hover=null, detailId=null, retreatIntent=null;
let draft={version:3,selected:null,mode:'inspect',view:null,bag:false,bagTab:'gear',fireModes:{},outbox:null};
const own=()=>state?.units[state.viewer];
const combat=()=>state?.mode==='combat'?state.combat:null;
const current=()=>combat()?.active_unit??combat()?.order[combat().cursor];
const myTurn=()=>Boolean(combat()&&current()===state.viewer&&!combat().pending_effects?.length&&!combat().pending_attack);
const subCost=()=>state?.mode!=='combat'?'free':own()?.actions?.sub?'sub':'main';
const actionReady=cost=>Boolean(own()&&!busy&&!draft.outbox&&(state.mode!=='combat'||myTurn()&&(cost==='free'||own().actions?.[cost])));
const selectedShot=()=>state?.firearm?.modes.find(m=>m.id===draft.fireModes[own()?.equipment?.weapon])||state?.firearm?.modes[0];
const canAttack=()=>myTurn()&&!busy&&!draft.outbox&&Boolean(own()?.actions?.main)&&(!state.firearm||selectedShot()?.available);
const attackUnavailable=()=>!myTurn()?'当前不是可攻击回合':!own()?.actions?.main?'主行动已用完':selectedShot()?.reason||'当前不可攻击';
const statusNames=u=>(u?.status||[]).map(s=>typeof s==='string'?s:s.name);
// In a free-for-all scene every other side is a legal target, including neutrals.
const hostileUnit=u=>{if(!u)return false;const a=affiliation(u,own()?.side);return a.style==='enemy'||(a.style==='neutral'&&state?.factions==='free_for_all');};
const abilityCost=a=>a.actual_cost||a.cost;
const canUseAbility=a=>Boolean(a.available!==false&&myTurn()&&!busy&&!draft.outbox&&(own()?.stats?.sp??0)>=(a.sp||0)&&
  (abilityCost(a)==='free'||(abilityCost(a)==='main'?own()?.actions?.main:own()?.actions?.sub)));
let abilityArea={}, touchAim=null;
const activeAbility=()=>state?.abilities?.find(a=>'ability:'+a.id===draft.mode);
function updateAbilityArea(){const a=activeAbility(),throwId=draft.mode.startsWith('throw:')?draft.mode.slice(6):null,throwPreview=throwId?state?.throw_previews?.[throwId]:null,targets=throwPreview?.targets||state?.ability_previews?.[a?.id]?.targets||{},kind=throwPreview?.name==='燃烧瓶'?'fire':throwPreview?'grenade':a?.target==='area'?'mist':'line';abilityArea=Object.fromEntries(Object.keys(targets).map(k=>[k,{kind,affected:false}]));const preview=targets[hover?.key];for(const k of preview?.cells||[])abilityArea[k]={kind,affected:true};if(preview?.center)abilityArea[preview.center.join(',')]={kind,affected:true,center:true};}

function notice(message, duration=6000){$('toast').textContent=message;$('toast').hidden=!message;clearTimeout(toastTimer);if(duration)toastTimer=setTimeout(()=>$('toast').hidden=true,duration);if(message)sfx.play(/阻挡|暂停|无法|不可|不足|用完|失败|未完成/.test(message)?'ui.deny':'ui.toast');}
function banner(title,subtitle='',kind='round'){const el=document.createElement('div');el.className='round-notice '+kind;el.innerHTML=`<span class="banner-line"></span><b>${esc(title)}</b>${subtitle?`<small>${esc(subtitle)}</small>`:''}<span class="banner-line"></span>`;$('battlefield').append(el);setTimeout(()=>el.remove(),kind==='outcome'?3600:2200);
  sfx.play(kind==='turn'?'turn.yours':kind==='outcome'?(/VICTORY/.test(title)?'turn.victory':'turn.defeat'):'turn.round');}
// Button press feedback: a ripple from the pointer and a short haptic-style scale.
document.addEventListener('pointerdown',event=>{const b=event.target.closest('button');if(!b||b.disabled)return;const r=b.getBoundingClientRect(),ripple=document.createElement('i');ripple.className='ripple';const size=Math.max(r.width,r.height)*1.6;ripple.style.cssText=`width:${size}px;height:${size}px;left:${event.clientX-r.left-size/2}px;top:${event.clientY-r.top-size/2}px`;b.append(ripple);setTimeout(()=>ripple.remove(),650);sfx.play(b.classList.contains('end-turn')||b.classList.contains('accent')?'ui.confirm':'ui.click');},{passive:true});
document.addEventListener('pointerover',event=>{const b=event.target.closest('button:not(:disabled),.initiative button');if(b&&!b.disabled&&event.pointerType!=='touch')sfx.play('ui.hover');},{passive:true});
// Audio control: icon toggles mute, slider sets volume; both persist via audio.js.
function renderAudio(){$('audioButton').classList.toggle('muted',sfx.muted);$('audioButton').title=sfx.muted?'音效已静音 · 点击开启':'音效开启 · 点击静音';$('audioVolume').value=sfx.volume;}
$('audioButton').onclick=()=>{sfx.muted=!sfx.muted;renderAudio();if(!sfx.muted)sfx.play('ui.confirm');};
$('audioVolume').oninput=e=>{sfx.volume=Number(e.target.value);if(sfx.muted){sfx.muted=false;}renderAudio();};
$('audioVolume').onchange=()=>sfx.play('ui.click');
renderAudio();sfx.ambient(true);
function persist(){if(!storageKey)return true;try{localStorage.setItem(storageKey,JSON.stringify(draft));return true;}catch{notice('浏览器暂存失败，操作未发送。请释放存储空间后重试。',0);return false;}}
function restore(){storageKey='trpg_tactics_v3_'+state.scope;try{const raw=localStorage.getItem(storageKey);if(raw){const d=JSON.parse(raw);if(d.version===3)draft={...draft,...d};}else{const old=JSON.parse(localStorage.getItem('trpg_dynamic_v2_'+state.scope)||'null');if(old){draft.selected=old.selected;draft.view=old.view;if(old.outbox?.path==='/api/action'||old.outbox?.path==='/api/pause')draft.outbox=old.outbox;}}}catch{notice('浏览器暂存无法读取；已从项目存档恢复。');}if(!state.units[draft.selected])draft.selected=null;}
function saveView(){if(scene){draft.view={rotation:scene.targetRotation,zoom:scene.zoom,pan:{x:scene.pan.x,z:scene.pan.z}};persist();}}
window.addEventListener('pagehide',saveView);
function setMode(mode){clearAim();const changed=draft.mode!==mode;draft.mode=mode;hover=null;updateAbilityArea();$('skillPanel').hidden=true;$('tacticalConfirm').hidden=true;retreatIntent=null;persist();scene?.setMode(mode,true);render();if(changed)sfx.play(mode==='move'?'ui.mode.move':mode==='inspect'?'ui.cancel':'ui.mode.attack');}
function select(uid){draft.selected=state.units[uid]?uid:null;persist();renderSelection();}
function shortEvent(uid){return state.events.filter(e=>e.actor===uid&&e.round===combat()?.round&&!e.undone&&activity(e)).at(-1);}
function roundActivity(uid){if(!uid)return'雾中行动';const all=state.events.filter(e=>e.actor===uid&&!e.undone&&!['end_turn','advance','game_undo'].includes(e.action)&&activity(e)),round=combat()?.round;let events=all.filter(e=>e.round===round),prefix='';if(!events.length&&all.at(-1)?.round===round-1){events=all.filter(e=>e.round===round-1);prefix='上轮 · ';}const slot=state.initiative?.find(v=>v.id===uid);return prefix+events.slice(-2).map(activity).join(' / ')||(slot?.current?'正在行动':slot?.done?'已结束':'待行动');}
function describe(hit){
  const fire=state.zones?.find(z=>z.kind==='fire'&&z.cells.includes(hit.key));
  const fireHint=fire?`火区 · 进入时灼伤 / 停留持续受伤 · 余 ${fire.remaining_rounds??'?'} 轮`:'';
  if(draft.mode==='move'){const r=state.movement?.[hit.key];if(r?.cost)return `${r.available===false?'不可执行 · ':''}${moveHint(r)}`;}
  if(draft.mode==='attack'){const area=state.attack_area?.tiles?.[hit.key];const g=hit.unit&&state.targets?.[state.attack_kind]?.[hit.unit];if(area)return `${hit.unit?state.units[hit.unit].name+' · ':''}${area.distance} 格 · ${area.blocked?'视线被阻挡':area.range_penalty?'远射程 · 命中 −2d8':'有效射程'}${g?.cover?' · 掩体 +'+g.cover+'d8':''} · ${costText(selectedShot()?.costs||['main'])}${selectedShot()?' / '+selectedShot().rounds+' 发':''}`;}
  if(draft.mode.startsWith('throw:')){const preview=state.throw_previews?.[draft.mode.slice(6)],area=preview?.targets?.[hit.key];if(area)return `${preview.name} · ${area.distance} 格 · 覆盖 ${area.cells.length} 格 · ${preview.name==='手雷'?'中心5d8 / 外圈3d8 · 延迟引爆':'初始2d8 · 燃烧3轮'}`;}
  if(draft.mode.startsWith('ability:')){const a=state.abilities.find(v=>v.id===draft.mode.slice(8)),p=state.ability_previews?.[a?.id]?.targets?.[hit.key];if(p)return abilityAimHint(a,p);}
  if(hit.unit){const u=state.units[hit.unit];return `${u.name} · ${u.stats?Math.max(0,u.stats.hp)+'/'+u.stats.hp_max+' HP':'生命未知'}${fireHint?' · '+fireHint:''}`;}
  return fireHint||(hit.tile.blocked?'障碍物 · 不可通行':'');
}
function onHover(hit){hover=hit;updateAbilityArea();scene?.updateHighlights();for(const [uid,e]of scene?.units||[])e.label.classList.toggle('focused',uid===hit?.unit);renderHint();}

function clearAim(){touchAim=null;$('aimConfirm').hidden=true;if(scene)scene.keepPreview=false;}
function previewTouch(hit,input,label){
  if(input!=='touch')return false;
  touchAim={hit,mode:draft.mode,revision:state.revision};scene.keepPreview=true;scene.tooltip.hidden=true;
  html('aimConfirm',`<p>${esc(describe(hit))}</p><div>${button(label,'aim-confirm','','class="accent"')}${button('取消','aim-cancel')}</div>`);
  $('aimConfirm').hidden=false;renderHint();return true;
}
async function onMap(hit,input){
  if(busy||fetching||draft.outbox)return;
  if(draft.mode.startsWith('throw:')&&myTurn()){
    const itemId=draft.mode.slice(6),preview=state.throw_previews?.[itemId]?.targets?.[hit.key];
    if(!preview){notice('请选择亮起范围内且未被墙体挡住的落点。');return;}
    if(previewTouch(hit,input,'投掷'))return;
    const receipt=await send('throw',{item_id:itemId,destination:hit.key.split(',').map(Number),use_main:subCost()==='main'});
    if(receipt)setMode('inspect');return;
  }
  if(draft.mode==='move'&&!hit.unit){const r=state.movement?.[hit.key];if(!myTurn()||!r?.cost){notice('目的地不可达或当前无法移动。');return;}if(r.available===false){notice(r.warnings.join('；'));return;}if(previewTouch(hit,input,'前往'))return;await send('move',{destination:hit.key.split(',').map(Number)});return;}
  if(draft.mode==='attack'&&hit.unit&&hostileUnit(state.units[hit.unit])){if(!canAttack()){notice(selectedShot()?.reason||'当前没有可用的攻击行动。');return;}if(!state.targets?.[state.attack_kind]?.[hit.unit]){notice('目标超出射程或视线被遮挡。');return;}if(previewTouch(hit,input,'攻击'))return;await send('attack',{target:hit.unit,...(selectedShot()?{fire_mode:selectedShot().id}:{})});return;}
  if(draft.mode.startsWith('ability:')&&myTurn()){
    const a=state.abilities.find(a=>a.id===draft.mode.slice(8));
    if(a&&!canUseAbility(a)){notice(a.reason||'当前无法施放');return;}
    if(a&&['line','area','tile'].includes(a.target)){
      const destination=state.ability_previews?.[a.id]?.targets?.[hit.key];
      if(!destination){notice(a.target==='line'?'沿亮起的直线选择方向。':'请选择亮起的格子。');return;}
      if(previewTouch(hit,input,'施放'))return;
      const receipt=await send('ability',{ability:a.id,use_main:abilityCost(a)==='main'&&a.cost==='sub',payload:{destination:hit.key.split(',').map(Number)}});if(receipt)setMode('inspect');return;
    }
    if(a&&a.target==='unit'){const preview=state.ability_previews?.[a.id]?.targets?.[hit.key];if(!hit.unit||!preview?.targets?.includes(hit.unit)){notice('请选择范围内当前可见的有效单位。');return;}if(previewTouch(hit,input,'施放'))return;await send('ability',{ability:a.id,use_main:abilityCost(a)==='main'&&a.cost==='sub',payload:{target:hit.unit}});return;}
    if(a&&a.target==='self'){await send('ability',{ability:a.id,payload:{}});return;}
  }
  clearAim();select(hit.unit||null);
}
function adapt(s){
  const units=Object.values(s.units).map(u=>{return{id:u.id,name:u.name,q:u.position[0],r:u.position[1],hp:u.stats?.hp??(u.incapacitated?0:1),hpKnown:!!u.stats,maxHp:u.stats?.hp_max||0,removed:u.removed,source:u,active:u.id===current(),selected:u.id===draft.selected};});
  const hero=units.find(u=>u.id===s.viewer);if(!hero)return null;
  const tiles=[];for(let q=0;q<s.board.cols;q++)for(let row=0;row<s.board.rows;row++){const r=row-Math.floor(q/2),key=q+','+r,t=s.board.terrain[key]||{};tiles.push({q,r,key,type:t.type||'normal',isExit:s.exits?.includes(key),blocked:t.type==='wall',height:({wall:1.65,cover:.55,rubble:.4,collapse:.4,high:.25})[t.type]||0});}
  return {hero,enemies:units.filter(u=>u!==hero),tiles,board:new Map(tiles.map(t=>[t.key,t])),get alive(){return this.enemies.filter(u=>u.hp>0&&!u.removed);},get moves(){return new Map(Object.entries(state.movement||{}).filter(([,v])=>v.cost>0&&v.available!==false&&myTurn()).map(([k,v])=>[k,v.path.slice(1).map(([q,r])=>({q,r}))]));},get targets(){return Object.keys(state.targets?.[state.attack_kind]||{}).map(id=>this.enemies.find(u=>u.id===id&&hostileUnit(u.source))).filter(Boolean);},get attackArea(){return state.attack_area?.tiles||{};},get visibleTiles(){return new Set(state.vision?.tiles||[]);},get abilityArea(){return abilityArea;},get abilityTargets(){const a=activeAbility();if(a?.target!=='unit')return new Set();return new Set(Object.values(state.ability_previews?.[a.id]?.targets||{}).flatMap(p=>p.targets||[]));},get movementCosts(){return state.movement||{};}};
}
function renderHint(){
  let message='';
  if(!own())message='等待角色进入';
  else if(!combat())message=state.handoff?'战斗结束 · 已保存':'';
  else if(!myTurn())message=combat().pending_effects?.length?'战局暂停 · 等待裁定':combat().paused?'已暂停 · 右上继续':`${state.units[current()]?.name||'其他角色'}正在行动`;
  else if(hover&&describe(hover))message='';
  else if(draft.mode==='move')message=movementHint(own().actions,state.movement,state.speed);
  else if(draft.mode==='attack')message=canAttack()?'选择攻击目标':attackUnavailable();
  else if(draft.mode.startsWith('throw:')){const item=state.throw_previews?.[draft.mode.slice(6)];message=item?`选择${item.name}落点 · 范围 ${item.spec.range} 格 · 副行动`:'投掷物已不可用';}
  else if(activeAbility())message=abilityAimHint(activeAbility());
  if(touchAim)message='';
  $('battlefield').dataset.mode=draft.mode.startsWith('ability:')?'ability':draft.mode;
  $('contextHint').textContent=message;$('contextHint').classList.toggle('warning',/阻挡|暂停|无法|不可|不足|用完/.test(message));
}
function resourceHtml(u){return ['sp','ep','pp'].filter(k=>k in (u.stats||{})).map(k=>`<div><small>${k.toUpperCase()}</small><strong>${u.stats[k]} / ${u.stats[k+'_max']??100}</strong></div>`).join('');}
function renderSelection(){
  const u=state.units[draft.selected];$('inspectCard').hidden=!u;
  if(u){const hp=u.stats,rank=u.monster_rank?({elite:'精英',boss:'Boss'}[u.monster_rank]||''):'';html('inspectCard',`<header><div>${rank?`<span class="eyebrow">${rank}</span>`:''}<h2>${esc(u.name)}</h2><p class="muted">${esc(unitIdentity(u))}</p></div>${button(icon('close'),'select','', 'class="icon-button" aria-label="取消选中"')}</header>${hp?`<div class="card-health"><div class="resource-heading"><span>生命</span><strong>${Math.max(0,hp.hp)} / ${hp.hp_max}</strong></div><div id="inspectHp" class="hp-pips"></div></div>`:'<p class="muted">生命情报未公开</p>'}<div class="inspect-statuses">${statuses(u)}</div>${u.equipment?`<p>${esc(u.equipment.weapon)}</p>`:''}<p class="muted">${esc(roundActivity(u.id))}</p><div class="inspect-actions">${button('详细资料','detail',u.id,'class="inline-button"')}${u.id===state.viewer?button('打开背包','bag','','class="inline-button"'):''}</div>`);if(hp)paintHealth($('inspectHp'),hp.hp,hp.hp_max);}
  for(const [uid,e] of scene?.units||[]){e.label.classList.toggle('selected',uid===draft.selected);e.label.classList.toggle('active',uid===current());}
  positionInspector();
}
function positionInspector(){if(!scene||$('inspectCard').hidden||!scene.units.has(draft.selected))return;const p=scene.projectUnit(draft.selected),b=$('battlefield').getBoundingClientRect(),card=$('inspectCard'),width=card.offsetWidth,availableHeight=$('scene').clientHeight;const x=p.x-b.left;card.style.left=Math.max(12,Math.min(b.width-width-12,x+width+35>b.width?x-width-28:x+28))+'px';card.style.top=Math.max(66,Math.min(availableHeight-card.offsetHeight-10,p.y-b.top-90))+'px';}
function openDetail(uid){clearAim();scene?.clearHover();detailId=uid;renderDetail();if(!$('detailDialog').open){$('detailDialog').showModal();sfx.play('ui.open');}}
function renderDetail(){const u=state.units[detailId];if(!u)return;$('detailTitle').textContent=u.name;html('detailContents',`<p class="muted">${esc(unitIdentity(u))}</p>${u.stats?`<section><div class="resource-heading"><span>生命</span><strong>${Math.max(0,u.stats.hp)} / ${u.stats.hp_max}</strong></div><div id="detailHp" class="hp-pips"></div><div class="resource-grid">${resourceHtml(u)}</div><div class="stat-grid">${[['str','力量'],['agi','敏捷'],['con','体质'],['per','感知'],['int','智力'],['wil','意志']].filter(([k])=>k in u.stats).map(([k,n])=>`<span>${n}<b>${u.stats[k]}</b></span>`).join('')}</div></section>`:'<p>数值情报未公开</p>'}<section><h3>状态</h3><div class="inspect-statuses">${statuses(u)||'无已知异常状态'}</div>${u.summon?.description?`<details class="rule-detail" data-fold="summon"><summary>持续与解除</summary><p>${esc(u.summon.description)}</p><p>${esc(u.summon.ends)}</p></details>`:''}</section>${u.equipment?`<section><h3>当前装备</h3><p>${esc(u.equipment.weapon||'徒手')} · 护甲 ${esc(u.equipment.armor??0)}</p>${u.equipment.ammo?`<p>弹药 ${u.equipment.ammo.current_mag} / ${u.equipment.ammo.mag_capacity}</p>`:''}</section>`:''}${u.own?`<section><h3>已掌握构式</h3>${(state.abilities||[]).map(a=>`<details class="rule-detail" data-fold="ability-${esc(a.id)}"><summary><strong>${esc(a.label)}</strong><small>${costText([a.cost])} · ${a.sp||0} SP</small></summary><p>${esc(a.description)}</p></details>`).join('')||'<p>暂无已掌握构式</p>'}</section>`:''}${u.type!=='player'&&u.known_info?`<section><h3>已知情报</h3><p>${esc(u.known_info)}</p></section>`:''}${u.skills?`<section><h3>已训练技能</h3><div class="skill-chips">${Object.entries(u.skills).filter(([,n])=>n>0).map(([k,n])=>`<span>${esc(skillName(k))} ${n}</span>`).join('')||'无已训练技能'}</div></section>`:''}<section><h3>本轮行动</h3><p>${state.events.filter(e=>e.actor===u.id&&e.round===combat()?.round).map(e=>`${e.undone?'已撤回 · ':''}${esc(eventSummary(e))}`).join('<br>')||'本轮尚未行动'}</p></section>`);if(u.stats)paintHealth($('detailHp'),u.stats.hp,u.stats.hp_max);}
function costLabel(cost){return state.mode!=='combat'?'剧情整理':cost==='free'?'自由行动':cost==='main'&&!own().actions.sub?'主行动代用 · 副行动不足':costText([cost]);}
function itemButton(label,action,value,cost){const ok=actionReady(cost);return button(`${esc(label)}<small>${esc(costLabel(cost))}</small>`,action,value,`title="${esc(costLabel(cost))}" ${ok?'':'disabled'} `);}
function openBag(){if(!own())return;clearAim();scene?.clearHover();draft.bag=true;persist();renderBag();if(!$('bagDialog').open){$('bagDialog').showModal();sfx.play('ui.open');}}
function renderBag(){
  const u=own();if(!u)return;const eq=u.equipment||{},ammo=eq.ammo,cost=subCost();$('bagSubtitle').textContent=`${u.name} · 负重上限 ${u.load_limit??'未记录'} kg · ${state.mode==='combat'?costLabel(cost):'剧情整理'}`;
  html('bagTabs',[['gear','装备'],['items','物品'],['ammo','弹匣'],['ground','附近地面']].map(([id,label])=>button(label,'bag-tab',id,`aria-pressed="${draft.bagTab===id}"`)).join(''));
  let content='';
  if(draft.bagTab==='gear')content=(state.gear||[]).map(g=>`<article class="item-card ${g.equipped?'equipped':''}"><header>${icon('attack')}<div><h3>${esc(g.name)}</h3><p>${g.temporary?'临时召唤 · 不叠加':g.restores_after_summon?'召唤结束后恢复':g.equipped?'当前手持':'已收纳'}</p></div></header><p>${g.summary?esc((({melee:'近战',pistol:'手枪',rifle:'步枪'})[g.summary.kind]||g.summary.kind)+' · 基础 '+g.summary.base_damage+'d8 · 射程 '+g.summary.effective+(g.summary.maximum!==g.summary.effective?'/'+g.summary.maximum:'')+' 格'):''}${g.summary?.mechanism?' · '+esc(({semi:'半自动',auto:'全自动',bolt:'栓动'})[g.summary.mechanism]||''):''} </p><div class="item-actions">${g.temporary?itemButton('解除召唤','dismiss','','free'):itemButton(g.equipped?'收纳':'装备','equip',g.id,g.equipped?'free':cost)}</div></article>`).join('');
  if(draft.bagTab==='items')content=(u.inventory||[]).filter(i=>i.quantity>0).map(i=>`<article class="item-card"><header>${icon('bag')}<div><h3>${esc(i.name)}</h3><p>${esc(i.weight||'重量未记录')}</p></div><strong class="item-count">${i.quantity}</strong></header><p>${esc(i.note||'')}</p><div class="item-actions">${(state.item_actions?.[i.item_id]||[]).map(op=>op==='投掷'?itemButton(op,'throw-aim',i.item_id,cost):itemButton(op,'use',JSON.stringify([i.item_id,op]),state.item_costs?.[i.item_id]?.[op]==='main'?'main':state.item_costs?.[i.item_id]?.[op]==='free'?'free':cost)).join('')}${itemButton('丢下 1 件','drop',i.item_id,'free')}</div>${(state.item_actions?.[i.item_id]||[]).length?'':'<p>暂无已定义使用效果</p>'}</article>`).join('');
  if(draft.bagTab==='ammo')content=ammo?`<article class="item-card equipped"><h3>当前弹匣</h3><strong class="item-count">${ammo.current_mag}<small> / ${ammo.mag_capacity}</small></strong><p>${state.firearm?.jammed?'卡壳 · 需清障':state.firearm?.needs_cycle?'待操作枪栓':'可击发'}</p><div class="item-actions">${state.firearm?.jammed?itemButton('清障','clear_jam','',cost):state.firearm?.needs_cycle?itemButton('操作枪栓','cycle','',cost):''}</div></article>`+(Array.isArray(ammo.magazines)?ammo.magazines.map((n,i)=>`<article class="item-card"><h3>备用弹匣 ${i+1}</h3><strong class="item-count">${n}<small> / ${ammo.mag_capacity}</small></strong><div class="ammo-pips">${Array.from({length:Math.min(30,ammo.mag_capacity)},(_,j)=>`<i class="${j<n?'':'empty'}"></i>`).join('')}</div><div class="item-actions">${n?itemButton('换入','reload',i,cost):'<p>空弹匣</p>'}</div></article>`).join(''):'<p>备用弹匣未记录逐枚余弹。</p>'):'';
  if(draft.bagTab==='ground')content=(state.ground_items||[]).map(i=>`<article class="item-card"><h3>${esc(i.name)} × ${i.quantity}</h3><p>${esc(i.note||'当前位置或相邻格')}</p><div class="item-actions">${itemButton('拾取 1 件','pickup',i.id,cost)}</div></article>`).join('');
  html('bagContents',`<div class="bag-grid">${content||'<p class="empty-copy">此分类暂无物品</p>'}</div>`);
}
function renderSkills(){html('skillPanel',`<header><h3>构式</h3>${close('skillPanel')}</header>${statusNames(own()).includes('跌倒')?button('起身<small>'+esc(costLabel(subCost()))+'</small>','stand','','class="choice" '+(actionReady(subCost())?'':'disabled')):''}${(state.abilities||[]).map(a=>`<article class="ability-entry">${button(`<span class="ability-mark">${icon(a.icon||'skill')}</span><span class="ability-copy"><strong>${esc(a.label)}</strong><small>${esc(a.cost==='sub'&&a.actual_cost==='main'?'主行动代用':costText([a.actual_cost||a.cost]))} · ${a.sp||0} SP</small><span>${esc(abilitySummary(a))}</span>${a.reason?'<em>'+esc(a.reason)+'</em>':''}</span>`,'ability',a.id,`class="choice ability-card" ${canUseAbility(a)?'':'disabled'}`)}<details class="rule-detail" data-fold="skill-${esc(a.id)}"><summary>规则详情</summary><p>${esc(a.description||'暂无补充规则')}</p></details></article>`).join('')}${state.abilities?.length?'':'<p class="empty-copy">尚未掌握构式</p>'}${state.missing_abilities?.length?'<p class="muted">部分构式暂不可用</p>':''}`);}
function render(){
  if(!state)return;const u=own(),c=combat();$('sceneTitle').textContent='';$('mapTitle').textContent=state.scene||'等待角色';$('mapSubtitle').textContent=state.vision?.blinded?'视野受限':'';$('emptyState').hidden=!!u;$('round').textContent=c?String(c.round).padStart(2,'0'):'—';$('phase').textContent=c?c.pending_effects?.length?'效果待处理':myTurn()?'玩家回合':c.paused?'NPC 已暂停':!state.units[current()]?'视野外行动':affiliation(state.units[current()],u?.side).label+'行动':state.handoff?'战斗结束':'剧情阶段';
  html('initiative',c?(state.initiative||c.order.map((id,i)=>({id,name:state.units[id]?.name||'未识别目标',current:id===current(),done:i<c.cursor}))).map((slot,i)=>button(`<span class="order-no">${String(i+1).padStart(2,'0')}</span>${esc(slot.name)}`,'select',slot.id||'',`title="${esc(slot.id?roundActivity(slot.id):'无法观察')}" class="${slot.current?'active':slot.done?'done':''}" ${slot.current?'aria-current="step"':''} ${slot.id?'':'disabled'}`)).join(''):'<span class="muted">场景状态持续保存</span>');
  $('saveState').textContent=offline?'连接中断':busy?'保存中…':'已保存';$('pauseButton').disabled=!c||busy||!!draft.outbox;$('pauseButton').textContent=c?.paused?'继续行动':'暂停行动';
  $('actorName').textContent=u?.name||'尚无玩家';$('actorName').disabled=!u;$('actorHpText').textContent=u?`${Math.max(0,u.stats.hp)} / ${u.stats.hp_max} HP`:'';paintHealth($('actorHp'),u?.stats?.hp||0,u?.stats?.hp_max||0);
  html('actionResources',u&&c?`<span class="${u.actions.main?'':'spent'}">主 ${u.actions.main}</span><span class="${u.actions.sub?'':'spent'}">副 ${u.actions.sub}</span><span class="${u.actions.movement?'':'spent'}">移 ${u.actions.movement}</span><span class="sp-resource">SP ${u.stats.sp??0}/${u.stats.sp_max??0}</span>`:'');
  const hasMove=myTurn()&&Object.values(state.movement||{}).some(r=>r.cost&&r.available!==false);
  $('moveButton').disabled=!hasMove||busy||!!draft.outbox;$('attackButton').disabled=!u||!c||busy;$('guardButton').disabled=!actionReady('main')||!c||u?.guarding;$('sprintButton').disabled=!actionReady('main')||!c||!hasMove;
  $('moveButton').title=!myTurn()?'当前不是可行动的玩家回合':!state.speed?'当前状态无法移动':!hasMove?movementHint(u?.actions,state.movement,state.speed):'悬停格子查看路径、实际成本与风险';
  $('guardButton').title=u?.guarding?'守势已生效，持续到自己下回合开始':!myTurn()?'当前不可行动':!u?.actions?.main?'主行动已用完':'消耗主行动，被动闪避+2d8';
  $('sprintButton').title=!myTurn()?'当前不可行动':!u?.actions?.main?'主行动已用完':!hasMove?'没有可通行路径，无法冲刺':'消耗主行动增加当前速度的移动力';
  $('bagButton').disabled=!u;$('skillButton').disabled=!u;$('undoButton').disabled=!myTurn()||busy||!state.undo?.available||!!draft.outbox;$('undoButton').title=state.undo?.available?'撤回 '+state.undo.label:state.undo?.reason||'没有可撤回的操作';
  $('retreatButton').disabled=!myTurn()||busy||!u?.actions?.main||!state.exits?.includes(u.position.join(','));$('retreatButton').title=state.exits?.length?'地图虚线标记处为撤离点，到达后消耗主行动':'当前场景未定义出口';$('endTurnButton').disabled=!myTurn()||busy||!!draft.outbox;
  for(const [id,mode] of [['moveButton','move'],['attackButton','attack']])$(id).setAttribute('aria-pressed',draft.mode===mode);$('guardButton').setAttribute('aria-pressed',!!u?.guarding);
  $('moveButton').querySelector('small').textContent=u?.actions?.move_started&&u.actions.movement?'剩余 '+u.actions.movement+' 格':u?.actions?.sub?'副行动':'主行动代用';
  $('attackButton').querySelector('small').textContent=state.firearm?`${selectedShot()?.label||'射击'} · ${selectedShot()?.rounds||0} 发`:'主行动 · 近战';
  $('guardButton').querySelector('small').textContent=u?.guarding?'已生效 · 闪避+2d8':'主行动 · 闪避+2d8';
  $('storyStatus').textContent=state.handoff?({victory:'战斗胜利',defeat:'队伍失能',retreat:'已撤离',dm_end:'战斗结束'})[state.handoff.outcome]||'战斗结束':c?.pending_effects?.length?'特殊效果待处理':'';
  $('shootingModes').hidden=!(draft.mode==='attack'&&state.firearm);if(state.firearm){html('shootingModes',state.firearm.modes.map(m=>button(esc(m.label)+`<small>${costText(m.costs)} / ${m.rounds}发${m.available?'':' · '+esc(m.reason)}</small>`,'fire-mode',m.id,`aria-pressed="${m.id===selectedShot()?.id}" title="${esc(m.reason||'命中 '+(m.hit>=0?'+':'')+m.hit+'d8')}"`)).join(''));}
  if(touchAim&&touchAim.revision!==state.revision){clearAim();scene?.clearHover();}
  $('recovery').hidden=!draft.outbox&&!offline&&!c?.pending_effects?.length;$('retryButton').hidden=!draft.outbox;$('recoveryText').textContent=draft.outbox?'一次操作尚未确认。重试使用原操作 ID，不会重复扣除资源。':offline?'服务连接中断，项目存档保留，正在重新连接。':(c?.pending_effects||[]).map(e=>e.note||e.type).join('；')+'。战局已暂停保存，请返回游戏对话处理特殊效果。';
  html('logContents',state.events.slice().reverse().map(e=>`<article class="${e.undone?'undone':''}"><small>R${e.round??'—'} · ${esc(state.units[e.actor]?.name||'战场')}${e.undone?' · 已撤回':''}</small><details data-fold="event-${esc(e.id)}"><summary>${esc(eventSummary(e))}${e.action==='attack'?` · ${e.hit===false?'闪避成功':(e.damage??0)+' 伤害'}`:''}</summary>${movementResult(e)?`<p>${esc(movementResult(e))}</p>`:''}${(e.rolls||[]).map(r=>`<p>${esc(r.label)} · ${esc(r.breakdown)} = ${r.evaluated_total??r.total}</p>`).join('')}</details></article>`).join(''));
  $('sprintButton').querySelector('small').textContent='主行动 · +'+(state.speed??3)+'移动';
  for(const [uid,e] of scene?.units||[]){let a=e.label.querySelector('.unit-activity');if(!a){a=document.createElement('div');a.className='unit-activity';e.label.append(a);}a.textContent=roundActivity(uid);a.title=a.textContent;a.hidden=['正在行动','已结束','待行动'].includes(a.textContent);}
  renderHint();renderSelection();if($('bagDialog').open)renderBag();if($('detailDialog').open)renderDetail();if(!$('skillPanel').hidden)renderSkills();
  if(scene&&(scene.mode!==draft.mode||scene.interactive===busy))scene.setMode(draft.mode,!busy);
}
async function refresh(animate=true){
  if(fetching)return fetching;
  fetching=(async()=>{const response=await fetch('/api/state',{cache:'no-store'});if(!response.ok)throw Error('服务未就绪');const next=await response.json(),previous=state;state=next;offline=false;if(!loaded){restore();loaded=true;}
    if(draft.outbox&&(state.events.some(e=>e.id===draft.outbox.data.id)||state.requests?.some(e=>e.id===draft.outbox.data.id))){draft.outbox=null;persist();}
    if(!state.units[draft.selected])draft.selected=null;
    if(detailId&&!state.units[detailId])closePanel('detailDialog');
    if(draft.mode.startsWith('ability:')&&!state.abilities?.some(a=>'ability:'+a.id===draft.mode)){draft.mode='inspect';abilityArea={};}
    if(draft.mode.startsWith('throw:')&&!state.throw_previews?.[draft.mode.slice(6)]){draft.mode='inspect';abilityArea={};}
    const nextModel=adapt(state);
    if(nextModel){const key=JSON.stringify({board:state.board,exits:state.exits});if(!scene){model=nextModel;scene=new Battlefield($('scene'),model,{click:onMap,hover:onHover,describe,view:saveView});if(draft.view){scene.targetRotation=draft.view.rotation;scene.zoom=draft.view.zoom;scene.pan.set(draft.view.pan?.x||0,0,draft.view.pan?.z||0);scene.resize();}scene.setMode(draft.mode,!busy);}
      else{if(previous&&animate){const known=new Set(previous.events.map(e=>e.id));const events=state.events.filter(e=>!known.has(e.id));for(const event of events){if(event.animation)await scene.playAbility(event);if(event.path&&event.actor)await scene.move(event.actor,event.path.slice(1).map(([q,r])=>({q,r})),event.environment_hits||[]);if(event.environment_hits?.length)await scene.environmentDamage(event.environment_hits.filter(h=>event.action!=='move'||h.phase!=='enter'));if(event.action==='attack'&&event.actor&&event.target){const critical=(event.damage??0)>=12;if(event.kind&&event.kind!=='melee')await scene.shoot(event.actor,event.target,event.hit!==false,event.rounds||({rapid:3,burst:3,auto:6})[event.fire_mode]||1);else if(event.hit!==false)await scene.strike(event.actor,event.target,critical);else await scene.evade(event.target);scene.float(event.target,event.hit===false?'闪避':'−'+(event.damage??0),event.hit===false?'':critical?'crit':'',event.hit===false?'被动防御':critical?'重击':'');const victim=state.units[event.target];if(victim&&victim.incapacitated&&!previous.units[event.target]?.incapacitated)await scene.collapse(event.target);}else if(event.action==='game_guard')scene.float(event.actor,'+2d8','status-number','防御姿态');else if(event.action==='end'){banner(({victory:'VICTORY',defeat:'DEFEAT',retreat:'RETREAT'})[event.outcome]||'BATTLE OVER',({victory:'战斗胜利',defeat:'队伍失能',retreat:'已撤离'})[event.outcome]||'战斗结束','outcome');}}
          if(combat()?.round!==previous.combat?.round&&combat())banner('ROUND '+String(combat().round).padStart(2,'0'),'第 '+combat().round+' 轮','round');
          else if(combat()&&current()===state.viewer&&previous.combat&&(previous.combat.active_unit??previous.combat.order?.[previous.combat.cursor])!==state.viewer)banner('YOUR TURN','轮到你行动','turn');}
        for(const k of ['hero','enemies','tiles','board'])model[k]=nextModel[k];scene.game=model;if(boardKey!==key)scene.rebuildBoard();else scene.syncUnits();}
      updateAbilityArea();scene.setZones(state.zones||[]);scene.effects.syncWeapons(combat()?Object.values(state.units):[]);scene.updateHighlights();boardKey=key;
    }
    $('loading').hidden=true;render();if(!previous&&draft.bag)openBag();
  })();try{await fetching;}finally{fetching=null;}
}
async function transmit(envelope){
  try{const response=await fetch(envelope.path,{method:'POST',headers:{'Content-Type':'application/json','X-TRPG-Token':state.csrf},body:JSON.stringify(envelope.data)});const receipt=await response.json();
    if(!response.ok){if(response.status<500&&!receipt.retry_same_id){draft.outbox=null;persist();}notice(receipt.error||'操作未完成',8000);await refresh(false);return;}
    draft.outbox=null;persist();clearAim();await refresh(true);if(envelope.data.action==='move'){const e=state.events.find(e=>e.id===receipt.id);if(e?.stopped)scene?.float(state.viewer,'受阻');}if(envelope.data.action==='reload')sfx.play('reload');return receipt;
  }catch{offline=true;notice('结果尚未确认，原操作已暂存。连接恢复后可安全重试。',0);}
}
async function send(action,payload={}){
  if(busy||draft.outbox)return;busy=true;render();try{if(fetching)await fetching;if(!own())return;const data={id:crypto.randomUUID(),expected_revision:state.revision,card_revision:own().revision,combat_id:combat()?.id,turn:combat()?.turn,action,payload};draft.outbox={path:'/api/action',data};if(!persist()){draft.outbox=null;return;}return await transmit(draft.outbox);}finally{busy=false;render();}
}
async function pause(){if(!combat()||busy||draft.outbox)return;busy=true;try{if(fetching)await fetching;draft.outbox={path:'/api/pause',data:{id:crypto.randomUUID(),combat_id:combat().id,paused:!combat().paused}};if(!persist()){draft.outbox=null;return;}await transmit(draft.outbox);}finally{busy=false;render();}}
async function retry(){if(busy)return;busy=true;try{await refresh(false);if(draft.outbox)await transmit(draft.outbox);}catch{offline=true;}finally{busy=false;render();}}
function closePanel(id){const el=$(id);if(el?.tagName==='DIALOG'){if(el.open)sfx.play('ui.close');el.close();}else if(el)el.hidden=true;if(id==='bagDialog'){draft.bag=false;persist();}if(id==='tacticalConfirm')retreatIntent=null;}
$('moveButton').onclick=()=>setMode(draft.mode==='move'?'inspect':'move');$('attackButton').onclick=()=>setMode(draft.mode==='attack'?'inspect':'attack');$('guardButton').onclick=()=>send('guard');$('sprintButton').onclick=async()=>{await send('sprint');setMode('move');};$('undoButton').onclick=()=>send('undo');$('endTurnButton').onclick=()=>send('end_turn');$('bagButton').onclick=openBag;$('actorName').onclick=()=>openDetail(state.viewer);$('pauseButton').onclick=pause;$('retryButton').onclick=retry;
$('skillButton').onclick=()=>{clearAim();scene?.clearHover();renderSkills();$('skillPanel').hidden=!$('skillPanel').hidden;};$('logButton').onclick=()=>$('logPanel').hidden=!$('logPanel').hidden;$('helpButton').onclick=()=>$('helpDialog').showModal();
$('retreatButton').onclick=()=>{retreatIntent={revision:state.revision};html('tacticalConfirm',`<header><h3>从当前出口撤离？</h3>${close('tacticalConfirm')}</header><p>消耗主行动，离开本场战斗。此操作不可撤回。</p>${button('撤离战场','retreat-confirm','','class="choice accent"')}`);$('tacticalConfirm').hidden=false;};
$('zoomIn').onclick=()=>scene?.zoomBy(.18);$('zoomOut').onclick=()=>scene?.zoomBy(-.18);$('homeButton').onclick=()=>{scene?.home();saveView();};$('rotateLeft').onclick=()=>{if(scene){scene.targetRotation-=Math.PI/3;saveView();}};$('rotateRight').onclick=()=>{if(scene){scene.targetRotation+=Math.PI/3;saveView();}};
document.addEventListener('click',async event=>{const b=event.target.closest('[data-do]');if(!b||b.disabled)return;const op=b.dataset.do,value=b.dataset.value;if(op==='close')closePanel(value);else if(op==='aim-cancel'){clearAim();scene?.clearHover();}else if(op==='aim-confirm'){const aim=touchAim;if(aim&&aim.revision===state.revision&&aim.mode===draft.mode){clearAim();await onMap(aim.hit,'confirmed');}}else if(op==='select')select(value);else if(op==='detail')openDetail(value);else if(op==='bag')openBag();else if(op==='bag-tab'){draft.bagTab=value;persist();renderBag();}else if(op==='fire-mode'){draft.fireModes[own().equipment.weapon]=value;persist();render();}else if(op==='equip')await send('equip',{gear:value,use_main:subCost()==='main'});else if(op==='reload')await send('reload',{magazine:Number(value),cost:subCost()==='main'?'main':'sub'});else if(op==='drop')await send('item',{item_id:value,operation:'drop',quantity:1});else if(op==='throw-aim'){closePanel('bagDialog');setMode('throw:'+value);}else if(op==='use'){const [id,operation]=JSON.parse(value);await send('item',{item_id:id,operation,quantity:1,use_main:subCost()==='main'});}else if(op==='pickup')await send('pickup',{ground_id:value,quantity:1,use_main:subCost()==='main'});else if(['stand','cycle','clear_jam','dismiss'].includes(op))await send(op,{use_main:subCost()==='main'});else if(op==='ability'){const a=state.abilities.find(a=>a.id===value);if(!a)return;if(!canUseAbility(a)){notice(a.reason||'当前无法施放');return;}if(a.target==='self')await send('ability',{ability:value,use_main:abilityCost(a)==='main'&&a.cost==='sub',payload:{}});else setMode('ability:'+value);}else if(op==='retreat-confirm'){if(retreatIntent?.revision===state.revision)await send('retreat');else notice('战场已变化，请重新选择撤离。');closePanel('tacticalConfirm');}});
document.addEventListener('keydown',e=>{if(e.repeat||e.ctrlKey||e.metaKey||e.altKey||/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return;if(e.key==='Escape'){if(document.querySelector('dialog[open]'))return;setMode('inspect');select(null);$('logPanel').hidden=true;return;}if(document.querySelector('dialog[open]'))return;const id={m:'moveButton',a:'attackButton',g:'guardButton',r:'sprintButton',b:'bagButton',k:'skillButton',z:'undoButton',l:'logButton',q:'rotateLeft',e:'rotateRight',Enter:'endTurnButton'}[e.key.length===1?e.key.toLowerCase():e.key];if(id){e.preventDefault();$(id).click();}});
for(const d of document.querySelectorAll('dialog')){d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closePanel(d.id);}});d.addEventListener('close',()=>{if(d.id==='bagDialog'){draft.bag=false;persist();}});}
async function poll(){if(busy||fetching)return;try{await refresh();}catch(error){offline=true;$('loading').hidden=true;if(state)render();else notice('本地服务暂不可用，正在重连。',0);}}
setInterval(positionInspector,80);await poll();setInterval(poll,900);
