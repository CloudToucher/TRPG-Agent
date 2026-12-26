import * as THREE from 'three';
import { Battlefield } from './scene.js';
import { FX_HANDLERS, PALETTE } from './fx-library.js';
import { esc, icon } from './tactical-ui.js';
import { sfx, SOUND_NAMES } from './audio.js';

// Stand-alone spectacle lab. Renders the real Battlefield with a fixed sample
// board and pieces, then lets you trigger every registered animation key plus
// the core strike / shoot / move / collapse演出. No service calls, no rules.

const $=id=>document.getElementById(id);
const COLS=13,ROWS=11;
const terrain={'6,2':{type:'high'},'7,1':{type:'high'},'6,3':{type:'high'},'3,4':{type:'cover'},'9,1':{type:'cover'},'2,7':{type:'wall'},'10,-2':{type:'wall'},'4,6':{type:'rubble'},'8,0':{type:'water'}};
const tiles=[];for(let q=0;q<COLS;q++)for(let row=0;row<ROWS;row++){const r=row-Math.floor(q/2),key=q+','+r,t=terrain[key]||{};tiles.push({q,r,key,type:t.type||'normal',isExit:false,blocked:t.type==='wall',height:({wall:1.65,cover:.55,rubble:.4,collapse:.4,high:.25})[t.type]||0});}
const mk=(id,name,q,r,side,model,hp,own=false,rank='')=>({id,name,q,r,hp,maxHp:hp,hpKnown:true,removed:false,active:false,selected:false,source:{id,name,side,own,type:own?'player':side==='party'?'npc':'enemy',visual:{model},monster_rank:rank,stats:{hp,hp_max:hp},status:[]}});
const units={
  hero:mk('hero','凛',3,3,'party','rin',26,true),
  bulwark:mk('bulwark','铁岸',4,2,'party','bulwark',34),
  healer:mk('healer','薇尔',2,5,'party','healer',22),
  merc:mk('merc','黑棘·克罗',9,0,'enemy','mercenary',32,false,'elite'),
  warlock:mk('warlock','黑棘·术士',10,0,'enemy','warlock',22),
  sniper:mk('sniper','黑棘·狙手',11,-1,'enemy','sniper',20),
  boss:mk('boss','泯灭者',7,2,'neutral','annihilator',120,false,'boss'),
  spawn:mk('spawn','裂隙爪牙',8,3,'neutral','rift-spawn',16),
};
units.hero.active=true;
const game={hero:units.hero,enemies:Object.values(units).filter(u=>u!==units.hero),tiles,board:new Map(tiles.map(t=>[t.key,t])),
  get alive(){return this.enemies.filter(u=>u.hp>0&&!u.removed);},moves:new Map(),targets:[],attackArea:{},visibleTiles:null,abilityArea:{},abilityTargets:new Set(),movementCosts:{}};

const field=new Battlefield($('scene'),game,{click:hit=>{if(hit?.unit)select(hit.unit);},hover:()=>{},describe:hit=>hit?.unit?units[hit.unit].name:''});
window.__battlefield=field; // debug hook for the lab only
field.setMode('inspect',true);
const fx=field.effects.fx;
let selected='boss';
function select(id){selected=id;for(const [uid,e] of field.units)e.label.classList.toggle('selected',uid===id);$('target').textContent=units[id]?.name||id;}
select(selected);

const pos=id=>({q:units[id].q,r:units[id].r});
const line=(from,to,len)=>{const a=pos(from),b=pos(to);const dq=Math.sign(b.q-a.q),dr=Math.sign(b.r-a.r);const d=[dq,dr];const path=[[a.q,a.r]];for(let i=1;i<=len;i++)path.push([a.q+d[0]*i,a.r+d[1]*i]);return path;};
const ring=(center,radius)=>{const out=[];for(const t of tiles){const dq=t.q-center[0],dr=t.r-center[1];if(Math.max(Math.abs(dq),Math.abs(dr),Math.abs(dq+dr))<=radius&&!t.blocked)out.push(t.key);}return out;};
const hit=(id,damage,extra={})=>({target:id,target_name:units[id].name,hit:true,damage,...extra});

// Each entry: label, group, and an event factory that mirrors what the server publishes.
const DEMOS=[
  ['核心演出','近战重击',()=>field.strike('hero',selected,true).then(()=>field.float(selected,'−14','crit','重击'))],
  ['核心演出','近战普通',()=>field.strike('bulwark',selected).then(()=>field.float(selected,'−6','',''))],
  ['核心演出','步枪点射 ×3',()=>field.shoot('hero',selected,true,3).then(()=>field.float(selected,'−9'))],
  ['核心演出','全自动扫射 ×6',()=>field.shoot('hero',selected,true,6).then(()=>field.float(selected,'−17','big'))],
  ['核心演出','狙击未命中',()=>field.shoot('sniper','hero',false,1).then(()=>field.float('hero','闪避','','被动防御'))],
  ['核心演出','闪避',()=>field.evade(selected)],
  ['核心演出','移动 4 格',async()=>{const u=units.healer;const path=[{q:u.q+1,r:u.r},{q:u.q+2,r:u.r-1},{q:u.q+3,r:u.r-1},{q:u.q+4,r:u.r-2}];await field.move('healer',path);u.q+=4;u.r-=2;field.syncUnits();}],
  ['核心演出','失能倒地',async()=>{await field.collapse(selected);setTimeout(()=>{const e=field.units.get(selected);e.group.scale.set(1,1,1);e.group.userData.collapsed=false;},2200);}],
  ['核心演出','回合横幅',()=>banner('ROUND 03','第 3 轮','round')],
  ['核心演出','轮到你',()=>banner('YOUR TURN','轮到你行动','turn')],
  ['核心演出','胜利横幅',()=>banner('VICTORY','战斗胜利','outcome')],
  ['核心演出','震屏 + 闪白',()=>{fx.shake(.35,600);fx.flash('#fff',.5,200);return fx.hitstop(90);}],
  ['玩家构式','雷链 thunder-chain',()=>play('thunder-chain',{actor:'hero',trajectory:[[units.hero.q,units.hero.r],[units.boss.q,units.boss.r],[units.spawn.q,units.spawn.r],[units.merc.q,units.merc.r]],hits:[hit('boss',11),hit('spawn',7),hit('merc',4)],center:[units.boss.q,units.boss.r]})],
  ['玩家构式','炎枪 flame-lance',()=>play('flame-lance',{actor:'hero',trajectory:line('hero','boss',5),hits:[hit('boss',12,{status:'燃烧'})]})],
  ['玩家构式','霜爆 frost-nova',()=>play('frost-nova',{actor:'bulwark',center:[units.bulwark.q,units.bulwark.r],cells:ring([units.bulwark.q,units.bulwark.r],2),hits:[hit('boss',6,{status:'减速'})]})],
  ['玩家构式','陨落 meteor-call',()=>play('meteor-call',{actor:'warlock',center:[units.boss.q,units.boss.r],cells:ring([units.boss.q,units.boss.r],1),hits:[hit('boss',21),hit('spawn',9)]})],
  ['玩家构式','愈雨 heal-rain',()=>play('heal-rain',{actor:'healer',center:[units.bulwark.q,units.bulwark.r],cells:ring([units.bulwark.q,units.bulwark.r],1),hits:[{target:'bulwark',target_name:'铁岸',hit:true,damage:0,heal:12},{target:'hero',target_name:'凛',hit:true,damage:0,heal:7}]})],
  ['玩家构式','圣盾 aegis-shield',()=>play('aegis-shield',{actor:'healer',targets:['hero'],center:[units.hero.q,units.hero.r],hits:[{target:'hero',hit:true,damage:0,status:'圣盾'}]})],
  ['玩家构式','虚空牵引 void-pull',()=>play('void-pull',{actor:'hero',center:[units.spawn.q,units.spawn.r+1],cells:ring([units.spawn.q,units.spawn.r+1],2),hits:[hit('spawn',8,{status:'锁定'}),hit('boss',8,{status:'锁定'})],pulled:[{target:'spawn',path:[[units.spawn.q,units.spawn.r],[units.spawn.q,units.spawn.r+1]]}]}).then(()=>{units.spawn.r+=1;field.syncUnits();})],
  ['玩家构式','闪步 blink-step',()=>play('blink-step',{actor:'hero',teleport:{actor:'hero',origin:[units.hero.q,units.hero.r],destination:[units.hero.q+2,units.hero.r+1]},center:[units.hero.q+2,units.hero.r+1]}).then(()=>{units.hero.q+=2;units.hero.r+=1;field.syncUnits();})],
  ['玩家构式','剑岚 blade-storm',()=>play('blade-storm',{actor:'bulwark',center:[units.bulwark.q,units.bulwark.r],hits:[hit('boss',10)]})],
  ['玩家构式','时隙 time-ripple',()=>play('time-ripple',{actor:'hero',targets:['hero'],center:[units.hero.q,units.hero.r]})],
  ['既有构式','暗影箭 shadow-assault',()=>field.playAbility({animation:'shadow-assault',ability:'shadow_assault',actor:'hero',trajectory:line('hero','boss',4),hits:[{target:'boss',hit:true,damage:9}]})],
  ['既有构式','雾锁 mist-lock',()=>field.playAbility({animation:'mist-lock',actor:'hero',cells:ring([units.boss.q,units.boss.r],1),center:[units.boss.q,units.boss.r]})],
  ['既有构式','手雷 grenade',async()=>{const c=[units.spawn.q,units.spawn.r];await field.playAbility({animation:'grenade-throw',actor:'hero',center:c,cells:ring(c,1)});await field.playAbility({animation:'grenade-detonate',actor:'hero',center:c,cells:ring(c,1),hits:[hit('spawn',14),hit('boss',8)]});}],
  ['既有构式','燃烧瓶 molotov',()=>field.playAbility({animation:'molotov-impact',actor:'hero',center:[units.merc.q,units.merc.r],cells:ring([units.merc.q,units.merc.r],1),hits:[hit('merc',7)]})],
  ['Boss 技能','地裂震击 quake',()=>play('quake',{actor:'boss',center:[units.boss.q,units.boss.r],cells:ring([units.boss.q,units.boss.r],2),hits:[hit('hero',11,{status:'跌倒'}),hit('bulwark',6),hit('merc',9)]})],
  ['Boss 技能','湮灭吐息 annihilation-breath',()=>play('annihilation-breath',{actor:'boss',trajectory:line('boss','hero',5),hits:[hit('hero',16,{status:'燃烧'}),hit('bulwark',12,{status:'燃烧'})]})],
  ['Boss 技能','威压咆哮 roar',()=>play('roar',{actor:'boss',center:[units.boss.q,units.boss.r],hits:[{target:'hero',hit:true,damage:0,status:'眩晕'},{target:'bulwark',hit:false,damage:0},{target:'merc',hit:true,damage:0,status:'眩晕'}]})],
  ['Boss 技能','吸髓 drain',()=>play('drain',{actor:'boss',trajectory:[[units.boss.q,units.boss.r],[units.bulwark.q,units.bulwark.r]],hits:[hit('bulwark',10),{target:'boss',target_name:'泯灭者',hit:true,damage:0,heal:10}]})],
  ['Boss 技能','虚化 phase-shift',()=>play('phase-shift',{actor:'boss',targets:['boss']})],
  ['Boss 技能','裂隙召唤 rift-summon',()=>play('rift-summon',{actor:'boss',center:[units.boss.q,units.boss.r],summoned:[{target:'spawn',target_name:'裂隙爪牙',position:[units.boss.q+1,units.boss.r-1]},{target:'x',target_name:'裂隙爪牙',position:[units.boss.q-1,units.boss.r+1]}]})],
  ['原语','冲击波',()=>fx.shockwave(fx.unitPos(selected),PALETTE.ember,2.6)],
  ['原语','符文阵',()=>fx.runeCircle(fx.unitPos(selected),PALETTE.void,1.3,1400,PALETTE.voidCore)],
  ['原语','光柱',()=>fx.pillar(fx.unitPos(selected),PALETTE.gold,5,1000,.45)],
  ['原语','火花',()=>fx.sparks(fx.unitPos(selected,.9),PALETTE.ember,40,800,4,7,.06)],
  ['原语','雷弧',async()=>{const b=fx.bolt(fx.unitPos('hero',.9),fx.unitPos(selected,.9));await fx.tween(250,t=>{b.core.material.opacity=1-t;b.glow.material.opacity=.35*(1-t);});fx.done(b.group);}],
  ['原语','投射物',()=>fx.projectile(fx.unitPos('hero',.9),fx.unitPos(selected,.9),PALETTE.frost,500,1.2)],
  ['原语','火焰',async()=>{const g=fx.flames(fx.unitPos(selected));await fx.tween(1500,t=>{g.traverse(o=>{if(o.material?.uniforms)o.material.uniforms.alpha.value=t>.7?1-(t-.7)/.3:1;});});fx.done(g);}],
  ['原语','陨石',()=>fx.meteor(fx.unitPos(selected))],
  ['原语','光束',()=>fx.beam(fx.unitPos('hero',.9),fx.unitPos(selected,.8),PALETTE.thunder,600,.3,PALETTE.white)],
  ['原语','剑气旋斩',()=>fx.slashes(fx.unitPos(selected),PALETTE.white,8,700,1.1)],
  ['原语','星云',async()=>{const n=fx.nebula(fx.unitPos(selected));await fx.tween(1800,t=>{n.mesh.material.uniforms.alpha.value=Math.sin(Math.PI*t);n.mesh.rotation.z-=.03;});fx.done(n.group);}],
  ['原语','治愈雨幕',async()=>{const g=fx.rain(fx.unitPos(selected));await fx.tween(1600,t=>{g.traverse(o=>{if(o.material?.uniforms)o.material.uniforms.alpha.value=Math.sin(Math.PI*t);});});fx.done(g);}],
  ['原语','冰晶地面',()=>fx.frostFloor(fx.unitPos(selected),2.6,900)],
  ['原语','冰晶柱',()=>fx.crystals(fx.unitPos(selected),14,900)],
  ['原语','护盾泡',()=>fx.bubble(fx.unitPos(selected),PALETTE.aegis,1400)],
  ['原语','地裂',()=>fx.cracks(fx.unitPos(selected),9,3,900)],
  ['原语','音波环',()=>fx.roarRings(fx.unitPos(selected),PALETTE.gold,4,1000,3.4)],
  ['原语','碎石',()=>fx.debris(fx.unitPos(selected),24,1000)],
  ['原语','残影',()=>fx.ghost(selected,PALETTE.time,900,new THREE.Vector3(.4,0,0))],
  ['原语','受击染色',()=>fx.tint(selected,0xff7842,500,.8)],
  ['原语','击退',()=>fx.recoil(selected,new THREE.Vector3(1,0,0),.4,300)],
  ['原语','跳跃',()=>fx.hop(selected,.5,360)],
  ...SOUND_NAMES.map(name=>['音效（程序合成）',name,()=>{sfx.play(name,{pan:field.panOf(selected)});return new Promise(r=>setTimeout(r,250));}]),
];
function play(key,event){return FX_HANDLERS[key](fx,{animation:key,...event});}
function banner(title,subtitle,kind){const el=document.createElement('div');el.className='round-notice '+kind;el.innerHTML=`<span class="banner-line"></span><b>${esc(title)}</b><small>${esc(subtitle)}</small><span class="banner-line"></span>`;$('battlefield').append(el);setTimeout(()=>el.remove(),kind==='outcome'?3600:2200);sfx.play(kind==='turn'?'turn.yours':kind==='outcome'?'turn.victory':'turn.round');}

// Build the control deck.
const groups=new Map();for(const [group,label,run] of DEMOS){if(!groups.has(group))groups.set(group,[]);groups.get(group).push({label,run});}
let busy=false,loopTimer=null;
$('deck').innerHTML=[...groups].map(([group,items])=>`<section class="fx-group"><h3>${esc(group)}<small>${items.length}</small></h3><div class="fx-grid ${group.startsWith('音效')?'dense':''}">${items.map(i=>`<button class="fx-button" data-label="${esc(i.label)}"><span>${esc(i.label.split(' ')[0])}</span>${i.label.includes(' ')?`<code>${esc(i.label.split(' ').slice(1).join(' '))}</code>`:''}</button>`).join('')}</div></section>`).join('');
const runners=new Map(DEMOS.map(([,label,run])=>[label,run]));
async function trigger(label){if(busy)return;busy=true;document.body.classList.add('busy');$('status').textContent='播放：'+label;const start=performance.now();try{await runners.get(label)?.();}catch(e){console.error(e);$('status').textContent='出错：'+e.message;}finally{busy=false;document.body.classList.remove('busy');$('status').textContent=`完成：${label} · ${Math.round(performance.now()-start)} ms`;}}
$('deck').addEventListener('click',e=>{const b=e.target.closest('.fx-button');if(b)trigger(b.dataset.label);});
$('speed').addEventListener('input',e=>{fx.speed=Number(e.target.value);$('speedLabel').textContent=fx.speed.toFixed(2)+'×';});
$('loop').addEventListener('change',e=>{clearInterval(loopTimer);if(e.target.checked){const all=[...runners.keys()].filter(k=>!/横幅|轮到你|胜利|失能|移动|^(ui|turn)\./.test(k));let i=0;loopTimer=setInterval(()=>{if(!busy)trigger(all[i++%all.length]);},1600);}});
function renderAudio(){$('mute').checked=!sfx.muted;$('volume').value=sfx.volume;}
$('mute').addEventListener('change',e=>{sfx.muted=!e.target.checked;if(!sfx.muted)sfx.play('ui.confirm');});
$('volume').addEventListener('input',e=>{sfx.volume=Number(e.target.value);});
$('volume').addEventListener('change',()=>sfx.play('ui.click'));
renderAudio();sfx.ambient(true);
$('reset').addEventListener('click',()=>{fx.clear();for(const [id,e] of field.units){e.group.scale.set(1,1,1);e.group.userData.collapsed=false;e.group.rotation.set(0,-.30,0);}field.syncUnits();$('status').textContent='已重置';});
$('zoomIn').onclick=()=>field.zoomBy(.18);$('zoomOut').onclick=()=>field.zoomBy(-.18);$('rotL').onclick=()=>{field.targetRotation-=Math.PI/3;};$('rotR').onclick=()=>{field.targetRotation+=Math.PI/3;};$('home').onclick=()=>field.home();
document.addEventListener('keydown',e=>{if(e.key==='q')$('rotL').click();if(e.key==='e')$('rotR').click();if(e.key===' '){e.preventDefault();$('loop').click();}});
$('loading').hidden=true;
