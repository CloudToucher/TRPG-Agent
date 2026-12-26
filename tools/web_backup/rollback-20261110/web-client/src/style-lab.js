import * as THREE from 'three';
import { TONE, M, configureRenderer, rig, ground, world, rowToAxial, hexDistance, put, hexPrism, HEX_R } from './stone-kit.js';
import { TILE_STYLES, SAMPLE_5x5, sampleTiles, buildStyledBoard } from './style-lab-tiles.js';
import { PIECE_STYLES, ARCHETYPES, ARCHETYPE_NAMES, createLabPiece } from './style-lab-pieces.js';
import { STATE_STYLES, STATES, STATE_NAMES, demoStates } from './style-lab-states.js';
import { FX, FX_HANDLERS, PALETTE } from './fx-library.js';
import { sfx } from './audio.js';

// ============================================================================
// STYLE LAB v3 — many live views, one renderer.
// A single full-window WebGL canvas sits behind the page; each card owns a
// Scene + OrthographicCamera and is rendered into its on-screen rectangle via
// scissor. Cards can be rotated (drag) and zoomed (wheel). `?only=KEY` shows a
// single card full-size (used for screenshots); `?A=&B=&C=&theme=` picks the
// composition for part D.
// ============================================================================

const $=s=>document.querySelector(s);
const params=new URLSearchParams(location.search);
const ONLY=params.get('only');
const PICK={A:params.get('A')||'A1-slab',B:params.get('B')||'B1-statue',C:params.get('C')||'C1-inlay',theme:params.get('theme')||''};

const renderer=new THREE.WebGLRenderer({canvas:$('#gl'),antialias:true,alpha:false,powerPreference:'high-performance'});
configureRenderer(renderer);renderer.setScissorTest(true);renderer.autoClear=false;
const views=[];const clock=new THREE.Clock();

// ------------------------------------------------------------------ views ---
function fitHalf(bounds,aspect,pad=1.6){const w=(bounds.maxX-bounds.minX)+pad*2,d=(bounds.maxZ-bounds.minZ)+pad*2;
  // ortho from ~35° elevation at 45° azimuth: footprint rotates, approximate with the diagonal.
  const diag=Math.hypot(w,d)*.5;return Math.max(diag*.62,(diag*.78)/aspect);}
function makeView({key,title,note,part,setup,footer,azimuth=.62,elevation=.62,groundColor=0x9aa1a5,light={}}){
  const card=document.createElement('article');card.className='card';card.dataset.key=key;
  card.innerHTML=`<header><code>${key}</code><b>${title}</b><div class="tools"><button data-act="rotL" title="左转">⟲</button><button data-act="rotR" title="右转">⟳</button><button data-act="zoomIn" title="放大">+</button><button data-act="zoomOut" title="缩小">−</button><button data-act="home" title="复位">⌂</button></div></header><div class="view"><div class="labels"></div></div><footer><p>${note}</p>${footer||''}</footer>`;
  $(`.cards[data-part="${part}"]`).append(card);
  const el=card.querySelector('.view'),labels=card.querySelector('.labels');
  const scene=new THREE.Scene();const camera=new THREE.OrthographicCamera(-1,1,1,-1,.1,200);
  const keyLight=rig(scene,{extent:14,...light});ground(scene,groundColor,160,-.01);
  const v={key,card,el,labels,scene,camera,keyLight,azimuth,elevation,zoom:1,target:new THREE.Vector3(),half:5,groundColor,animate:null,home:{azimuth,elevation},shake:null,onFrame:null};
  const out=setup(v)||{};if(out.bounds){v.target.set((out.bounds.minX+out.bounds.maxX)/2,0,(out.bounds.minZ+out.bounds.maxZ)/2);v.bounds=out.bounds;const ex=Math.max(8,Math.hypot(out.bounds.maxX-out.bounds.minX,out.bounds.maxZ-out.bounds.minZ)/2+4);Object.assign(keyLight.shadow.camera,{left:-ex,right:ex,top:ex,bottom:-ex});keyLight.shadow.camera.updateProjectionMatrix();keyLight.target.position.copy(v.target);scene.add(keyLight.target);}
  v.animate=out.animate||null;v.onFrame=out.onFrame||null;v.halfScale=out.halfScale||1;v.field=out.field||null;
  // interaction
  let down=null;el.addEventListener('pointerdown',e=>{down={x:e.clientX,y:e.clientY,az:v.azimuth,el:v.elevation};el.setPointerCapture(e.pointerId);});
  el.addEventListener('pointermove',e=>{if(!down)return;v.azimuth=down.az-(e.clientX-down.x)*.008;v.elevation=THREE.MathUtils.clamp(down.el+(e.clientY-down.y)*.005,.18,1.3);});
  el.addEventListener('pointerup',()=>{down=null;});el.addEventListener('pointercancel',()=>{down=null;});
  el.addEventListener('wheel',e=>{e.preventDefault();v.zoom=THREE.MathUtils.clamp(v.zoom-e.deltaY*.0012,.45,3);},{passive:false});
  card.querySelector('header').addEventListener('click',e=>{const b=e.target.closest('button[data-act]');if(!b)return;const a=b.dataset.act;if(a==='rotL')v.azimuth-=Math.PI/6;if(a==='rotR')v.azimuth+=Math.PI/6;if(a==='zoomIn')v.zoom=Math.min(3,v.zoom*1.2);if(a==='zoomOut')v.zoom=Math.max(.45,v.zoom/1.2);if(a==='home'){v.azimuth=v.home.azimuth;v.elevation=v.home.elevation;v.zoom=1;}});
  views.push(v);return v;
}
function renderView(v,t){
  const r=v.el.getBoundingClientRect();if(r.bottom<0||r.top>innerHeight||r.width<10||r.height<10)return;
  const w=Math.round(r.width),h=Math.round(r.height),aspect=w/h;const pr=renderer.getPixelRatio();
  const half=(v.bounds?fitHalf(v.bounds,aspect):5)*v.halfScale/v.zoom;v.camera.left=-half*aspect;v.camera.right=half*aspect;v.camera.top=half;v.camera.bottom=-half;v.camera.updateProjectionMatrix();
  const d=40;v.camera.position.set(v.target.x+Math.sin(v.azimuth)*Math.cos(v.elevation)*d,v.target.y+Math.sin(v.elevation)*d,v.target.z+Math.cos(v.azimuth)*Math.cos(v.elevation)*d);
  if(v.shake){const k=1-Math.min(1,(performance.now()-v.shake.start)/v.shake.ms);if(k<=0)v.shake=null;else{const a=v.shake.amp*k*k;v.camera.position.x+=(Math.random()-.5)*a*2;v.camera.position.y+=(Math.random()-.5)*a;v.camera.position.z+=(Math.random()-.5)*a*2;}}
  v.camera.lookAt(v.target.x,v.target.y+.2,v.target.z);v.camera.updateMatrixWorld();
  v.animate?.(t);v.onFrame?.(t);
  const left=Math.round(r.left),bottom=Math.round(innerHeight-r.bottom);
  renderer.setViewport(left,bottom,w,h);renderer.setScissor(left,bottom,w,h);renderer.setClearColor(v.groundColor,1);renderer.clear();renderer.render(v.scene,v.camera);
}
function project(v,p){const r=v.el.getBoundingClientRect();const q=p.clone().project(v.camera);return {x:(q.x*.5+.5)*r.width,y:(-q.y*.5+.5)*r.height,visible:q.z<1};}
function miniLabel(v,text,cls=''){const el=document.createElement('div');el.className='mini-label '+cls;el.textContent=text;v.labels.append(el);return el;}

// ------------------------------------------------------------- part A / T ---
function tileCard(styleKey,part){const s=TILE_STYLES[styleKey];
  makeView({key:styleKey,title:s.title,note:s.note,part,groundColor:s.ground,light:{skyColor:s.sky,ambient:s.ambient,rimColor:s.rimColor},setup:v=>{
    const board=new THREE.Group();v.scene.add(board);const built=buildStyledBoard(board,sampleTiles(),styleKey);
    // name the terrain on the first frame via labels (static)
    const tags=[];for(const [k,e] of built.map){if(e.tile.type==='normal')continue;tags.push({e,el:miniLabel(v,({wall:'墙',cover:'掩体',high:'高台',rubble:'碎石',water:'水面',darkness:'黑暗'})[e.tile.type]||e.tile.type)});}
    return {bounds:built.bounds,animate:built.animate,halfScale:part==='T'?1.25:1,onFrame:()=>{for(const {e,el} of tags){const p=project(v,e.group.position.clone().setY(e.surfaceY+.1));el.style.left=p.x+'px';el.style.top=p.y+'px';}}};
  }});}

// ----------------------------------------------------------------- part B ---
function pieceCard(styleKey){const s=PIECE_STYLES[styleKey];
  makeView({key:styleKey,title:s.title,note:s.note,part:'B',elevation:.5,azimuth:.35,setup:v=>{
    const board=new THREE.Group();v.scene.add(board);const sides=['party','party','party','enemy','neutral','neutral'];const pieces=[];const tags=[];
    ARCHETYPES.forEach((arch,i)=>{const x=(i-2.5)*1.9;put(board,hexPrism(HEX_R,.3,.05),M.white,x,0,0).receiveShadow=true;const p=createLabPiece(styleKey,arch,sides[i]);p.position.set(x,.3,0);p.rotation.y=-.3;board.add(p);pieces.push(p);tags.push({p,el:miniLabel(v,ARCHETYPE_NAMES[arch],sides[i])});});
    return {bounds:{minX:-5.2,maxX:5.2,minZ:-1.2,maxZ:1.2},halfScale:.8,animate:t=>{for(const p of pieces)p.userData.idle(t);},onFrame:()=>{for(const {p,el} of tags){const q=project(v,p.position.clone().setY(p.position.y+p.userData.height+.25));el.style.left=q.x+'px';el.style.top=q.y+'px';}}};
  }});}

// ----------------------------------------------------------------- part C ---
function stateCard(styleKey){const s=STATE_STYLES[styleKey];
  makeView({key:styleKey,title:s.title,note:s.note,part:'C',setup:v=>{
    const board=new THREE.Group();v.scene.add(board);const tiles=[];for(let c=0;c<7;c++)for(let r=0;r<5;r++){const a=rowToAxial(c,r);tiles.push({q:a.q,r:a.r,key:a.q+','+a.r,type:'normal'});}
    const built=buildStyledBoard(board,tiles,'A1-slab');const demo=demoStates(tiles);const tags=[];
    for(const [k,e] of built.map){const marker=s.make(e);const st=demo.states.get(k)||null;marker.set(st,demo.hover===k);if(st||demo.hover===k){tags.push({e,el:miniLabel(v,(st?STATE_NAMES[st]:'')+(demo.hover===k?(st?' · 悬停':'悬停'):''))});}}
    const hero=createLabPiece('B1-statue','gunner','party');const he=built.map.get(demo.hero.q+','+demo.hero.r);hero.position.copy(he.group.position).setY(he.surfaceY);board.add(hero);
    const foe=createLabPiece('B1-statue','shield','enemy');const fe=built.map.get('6,-1');foe.position.copy(fe.group.position).setY(fe.surfaceY);foe.rotation.y=Math.PI*.8;board.add(foe);
    return {bounds:built.bounds,animate:t=>{hero.userData.idle(t);foe.userData.idle(t);built.animate(t);},onFrame:()=>{for(const {e,el} of tags){const p=project(v,e.group.position.clone().setY(e.surfaceY+.05));el.style.left=p.x+'px';el.style.top=(p.y+14)+'px';}}};
  }});}

// ----------------------------------------------------------------- part D ---
// A tiny stand-in for Battlefield so the real fx-library choreographies run unchanged.
class MiniField{
  constructor(v,board){this.view=v;this.boardGroup=board;this.camera=v.camera;this.container=v.el;this.labels=v.labels;this.units=new Map();this.tiles=new Map();this.timeScale=1;this.animations=[];this.shake=null;this.fx=new FX(this);}
  tween(duration,update){return new Promise(resolve=>this.animations.push({start:performance.now(),duration,update,resolve}));}
  step(now){this.view.shake=this.shake;for(const a of [...this.animations]){const t=Math.min((now-a.start)/a.duration,1);a.update(t);if(t===1){this.animations.splice(this.animations.indexOf(a),1);a.resolve();}}this.fx.tick(now/1000);}
  panOf(){return 0;}
  float(id,text,cls='',subtitle=''){const e=this.units.get(id);if(!e)return;const p=project(this.view,e.group.position.clone().setY(e.group.position.y+1.6));const el=document.createElement('div');el.className=`float-number ${cls}`;el.style.left=p.x+'px';el.style.top=p.y+'px';el.innerHTML=`${subtitle?`<small>${subtitle}</small>`:''}<b>${text}</b>`;this.labels.append(el);setTimeout(()=>el.remove(),1600);}
  impact(id,critical=false){const e=this.units.get(id);if(!e)return;this.fx.sparks(e.group.position.clone().setY(e.group.position.y+.9),critical?PALETTE.gold:PALETTE.ember,critical?26:12,critical?650:420,critical?4:2.6,7,critical?.055:.04);this.fx.tint(id,critical?0xffd08a:0xff7842,320,critical?.6:.32);const base=e.group.position.clone(),rot=e.group.rotation.z;this.tween(260,t=>{const k=Math.sin(Math.PI*t);e.group.position.copy(base).add(new THREE.Vector3(0,k*.05,0));e.group.rotation.z=rot+k*.09;}).then(()=>{e.group.position.copy(base);e.group.rotation.z=rot;});if(critical)this.fx.shake(.22,380);else this.fx.shake(.07,180);}
  async evade(id){const e=this.units.get(id);if(!e)return;const base=e.group.position.clone();await this.tween(300,t=>{const k=Math.sin(t*Math.PI);e.group.position.copy(base).add(new THREE.Vector3(k*.28,k*.08,0));});e.group.position.copy(base);}
}
const D_TERRAIN={'6,2':'high','7,1':'high','6,3':'high','3,4':'cover','9,1':'cover','2,7':'wall','10,-2':'wall','4,6':'rubble','8,0':'water','1,8':'darkness','11,-3':'darkness','5,0':'rubble','9,3':'cover'};
const D_UNITS=[
  {id:'hero',name:'凛',q:3,r:3,side:'party',arch:'gunner'},{id:'bulwark',name:'铁岸',q:4,r:2,side:'party',arch:'shield'},{id:'healer',name:'薇尔',q:2,r:5,side:'party',arch:'healer'},
  {id:'merc',name:'黑棘·克罗',q:9,r:0,side:'enemy',arch:'shield'},{id:'warlock',name:'黑棘·术士',q:10,r:0,side:'enemy',arch:'warlock'},{id:'sniper',name:'黑棘·狙手',q:11,r:-1,side:'enemy',arch:'gunner'},
  {id:'boss',name:'泯灭者',q:7,r:2,side:'neutral',arch:'boss'},{id:'spawn',name:'裂隙爪牙',q:8,r:3,side:'neutral',arch:'beast'},
];
const D_SKILLS=[['thunder-chain','雷链'],['meteor-call','陨落'],['frost-nova','霜爆'],['flame-lance','炎枪'],['heal-rain','愈雨'],['blade-storm','剑岚'],['quake','地裂震击'],['annihilation-breath','湮灭吐息']];
function compositionCard(){
  const tileStyle=PICK.theme||PICK.A;const ts=TILE_STYLES[tileStyle]||TILE_STYLES['A1-slab'];const ps=PIECE_STYLES[PICK.B]?PICK.B:'B1-statue';const cs=STATE_STYLES[PICK.C]?PICK.C:'C1-inlay';
  const sel=(id,obj,cur)=>`<select data-pick="${id}">${Object.entries(obj).map(([k,v])=>`<option value="${k}" ${k===cur?'selected':''}>${k} · ${v.title}</option>`).join('')}</select>`;
  const footer=`<div class="fxbar">${D_SKILLS.map(([k,n])=>`<button data-skill="${k}">${n}</button>`).join('')}</div>`;
  const v=makeView({key:'D',title:`整体合成 · ${tileStyle} + ${ps} + ${cs}`,note:`13×11 战场、8 枚棋子、点右侧按钮释放一次技能（真实 fx-library 编排，无 bloom）。切换组合：地块 ${sel('A',Object.fromEntries(Object.entries(TILE_STYLES)),tileStyle)} 棋子 ${sel('B',PIECE_STYLES,ps)} 状态 ${sel('C',STATE_STYLES,cs)}`,part:'D',groundColor:ts.ground,light:{skyColor:ts.sky,ambient:ts.ambient,rimColor:ts.rimColor},footer,setup:v=>{
    const board=new THREE.Group();v.scene.add(board);const tiles=[];for(let c=0;c<13;c++)for(let r=0;r<11;r++){const a=rowToAxial(c,r);const key=a.q+','+a.r;tiles.push({q:a.q,r:a.r,key,type:D_TERRAIN[key]||'normal',blocked:D_TERRAIN[key]==='wall'});}
    const built=buildStyledBoard(board,tiles,tileStyle);const field=new MiniField(v,board);for(const [k,e] of built.map)field.tiles.set(k,{...e.tile,surfaceY:e.surfaceY,height:e.surfaceY-.365});
    const markers=new Map();for(const [k,e] of built.map)markers.set(k,STATE_STYLES[cs].make(e));
    const tags=[];for(const u of D_UNITS){const p=createLabPiece(ps,u.arch,u.side);const e=built.map.get(u.q+','+u.r);p.position.copy(e.group.position).setY(e.surfaceY);p.rotation.y=u.side==='party'?-.3:Math.PI-.3;board.add(p);p.traverse(o=>{if(o.isMesh)o.userData.unitId=u.id;});field.units.set(u.id,{group:p,unit:{...u,hp:20,maxHp:20},label:null});tags.push({p,el:miniLabel(v,u.name,u.side)});}
    // tactical demo: move ring (radius ≤2 around hero, radius 3 main), boss = target, ability area around spawn, hover one tile
    const hero=D_UNITS[0];const occupied=new Set(D_UNITS.map(u=>u.q+','+u.r));
    for(const t of tiles){const d=hexDistance(t,hero);let st=null;if(!t.blocked&&!occupied.has(t.key)){if(d>0&&d<=2)st='move';else if(d===3&&t.q>=hero.q)st='main';}if(t.key==='7,2')st='target';if(['8,4','9,3','7,4','9,4'].includes(t.key))st='ability';if(t.type==='wall'&&d<=4)st='blocked';markers.get(t.key).set(st,t.key==='5,2');}
    const play=async key=>{if(v.busy)return;v.busy=true;v.card.querySelectorAll('[data-skill]').forEach(b=>b.classList.toggle('on',b.dataset.skill===key));const U=Object.fromEntries(D_UNITS.map(u=>[u.id,u]));const ring=(c,rad)=>tiles.filter(t=>hexDistance(t,{q:c[0],r:c[1]})<=rad&&!t.blocked).map(t=>t.key);const hit=(id,damage,extra={})=>({target:id,target_name:U[id].name,hit:true,damage,...extra});const line=(a,b,len)=>{const dq=Math.sign(U[b].q-U[a].q),dr=Math.sign(U[b].r-U[a].r);const out=[[U[a].q,U[a].r]];for(let i=1;i<=len;i++)out.push([U[a].q+dq*i,U[a].r+dr*i]);return out;};
      const ev={
        'thunder-chain':{actor:'hero',trajectory:[[U.hero.q,U.hero.r],[U.boss.q,U.boss.r],[U.spawn.q,U.spawn.r],[U.merc.q,U.merc.r]],hits:[hit('boss',11),hit('spawn',7),hit('merc',4)],center:[U.boss.q,U.boss.r]},
        'meteor-call':{actor:'warlock',center:[U.boss.q,U.boss.r],cells:ring([U.boss.q,U.boss.r],1),hits:[hit('boss',21),hit('spawn',9)]},
        'frost-nova':{actor:'bulwark',center:[U.bulwark.q,U.bulwark.r],cells:ring([U.bulwark.q,U.bulwark.r],2),hits:[hit('boss',6,{status:'减速'})]},
        'flame-lance':{actor:'hero',trajectory:line('hero','boss',5),hits:[hit('boss',12,{status:'燃烧'})]},
        'heal-rain':{actor:'healer',center:[U.bulwark.q,U.bulwark.r],cells:ring([U.bulwark.q,U.bulwark.r],1),hits:[{target:'bulwark',hit:true,damage:0,heal:12},{target:'hero',hit:true,damage:0,heal:7}]},
        'blade-storm':{actor:'bulwark',center:[U.bulwark.q,U.bulwark.r],hits:[hit('boss',10)]},
        'quake':{actor:'boss',center:[U.boss.q,U.boss.r],cells:ring([U.boss.q,U.boss.r],2),hits:[hit('hero',11,{status:'跌倒'}),hit('bulwark',6),hit('merc',9)]},
        'annihilation-breath':{actor:'boss',trajectory:line('boss','hero',5),hits:[hit('hero',16,{status:'燃烧'}),hit('bulwark',12,{status:'燃烧'})]},
      }[key];
      try{await FX_HANDLERS[key](field.fx,{animation:key,...ev});}catch(e){console.error(e);}finally{v.busy=false;v.card.querySelectorAll('[data-skill]').forEach(b=>b.classList.remove('on'));}};
    v.card.querySelector('footer').addEventListener('click',e=>{const b=e.target.closest('[data-skill]');if(b)play(b.dataset.skill);});
    v.card.querySelector('footer').addEventListener('change',e=>{const s=e.target.closest('select[data-pick]');if(!s)return;const p=new URLSearchParams(location.search);if(s.dataset.pick==='A'){p.delete('theme');p.set('A',s.value);}else p.set(s.dataset.pick,s.value);location.search=p.toString();});
    window.__lab={play,field,view:v};
    return {bounds:built.bounds,field,animate:t=>{built.animate(t);for(const e of field.units.values())e.group.userData.idle?.(t);},onFrame:()=>{field.step(performance.now());for(const {p,el} of tags){const q=project(v,p.position.clone().setY(p.position.y+p.userData.height+.3));el.style.left=q.x+'px';el.style.top=q.y+'px';}}};
  }});
  return v;
}

// ------------------------------------------------------------------ build ---
for(const k of ['A1-slab','A2-paper','A3-strata','A4-groove'])tileCard(k,'A');
for(const k of ['T1-ruins','T2-lava','T3-snow'])tileCard(k,'T');
for(const k of Object.keys(PIECE_STYLES))pieceCard(k);
for(const k of Object.keys(STATE_STYLES))stateCard(k);
compositionCard();
if(ONLY){document.body.classList.add('only');const c=document.querySelector(`.card[data-key="${ONLY}"]`);if(c)c.classList.add('only');}
sfx.muted=true;

function resize(){renderer.setSize(innerWidth,innerHeight,false);}
addEventListener('resize',resize);resize();
function loop(){requestAnimationFrame(loop);const t=clock.getElapsedTime();renderer.setScissorTest(false);renderer.setClearColor(0xfbfbf9,1);renderer.clear();renderer.setScissorTest(true);for(const v of views)renderView(v,t);}
loop();
$('#loading').hidden=true;
