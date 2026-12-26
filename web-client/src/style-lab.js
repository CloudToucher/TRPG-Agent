import * as THREE from 'three';
import { configureRenderer, rig, fitShadow, ground, inspectMesh } from './style-lab.kit.js';
import { TILE_STYLES, TERRAIN_NAMES, sampleTiles, buildBoard } from './style-lab.tiles.js';
import './style-lab.themes.js';
import './style-lab.tiles.seamless.js';
import { PIECE_STYLES, ARCHETYPES, ARCHETYPE_NAMES, createPiece } from './style-lab.pieces.js';
import './style-lab.pieces.paper.js';
import './style-lab.pieces.stele.js';
import './style-lab.pieces.block.js';
import './style-lab.pieces.variants.js';
import './style-lab.pieces.sanctuary.js';
import { STATE_STYLES, STATE_NAMES, stateDemo } from './style-lab.states.js';
import { buildComposite } from './style-lab.compose.js';
import { SCENES } from './style-lab.scene.kit.js';
import './style-lab.scene.volcano.js';   // S1 火山镜湖
import './style-lab.scene.caldera.js';   // S2 破火山口 · 镜湖
import './style-lab.scene.city.js';      // S3 白石城 · 十字路口
import './style-lab.scene.summit.js';    // S4 火山全图 · 可抵达
import './style-lab.scene.ruins.js';     // S5 末日废墟
import './style-lab.scene.jungle.js';    // S6 丛林
import './style-lab.scene.skyisle.js';   // S7 浮空岛
import './style-lab.scene.saltlake.js';  // S8 盐湖
import './style-lab.scene.port.js';      // S9 集装箱港口
import './style-lab.scene.lab.js';       // S10 实验室 · 室内

// ============================================================================
// STYLE LAB — 白石雕塑打样页。只新增 style-lab.*，不引用也不修改正式战场代码。
// 一块铺满窗口的 WebGL 画布垫在页面下面；每张卡片有自己的 Scene + 正交相机，
// 用 scissor 画进卡片所在的矩形。拖动旋转、滚轮缩放。
//   ?only=KEY      只建这一张卡片并放大（截图用）
//   ?t=秒          冻结动画时间（截图可复现）
//   ?az= ?el= ?zoom=  覆盖相机；  ?A= ?B= ?C=  选择 D 合成图的组合；  ?tags=0  隐藏场景标注
// ============================================================================

const $=s=>document.querySelector(s);
const Q=new URLSearchParams(location.search);
const ONLY=Q.get('only'),FROZEN=Q.has('t')?Number(Q.get('t')):null,num=(k,d)=>Q.has(k)?Number(Q.get(k)):d;
const views=[];let renderer=null;

function makeView({key,title,note,part,setup,az=.62,el=.7,bg=0x979ea2,light={},shadowSize=2048,fit=1,footer=''}){
  const card=document.createElement('article');card.className='card';card.dataset.key=key;
  card.innerHTML=`<header><code>${key}</code><b>${title}</b><div class="tools"><button data-act="l" title="左转">⟲</button><button data-act="r" title="右转">⟳</button><button data-act="in" title="放大">+</button><button data-act="out" title="缩小">−</button><button data-act="home" title="复位">⌂</button></div></header><div class="view"><div class="labels"></div></div><footer><p>${note}</p>${footer}</footer>`;
  $(`.cards[data-part="${part}"]`).append(card);
  const scene=new THREE.Scene(),camera=new THREE.OrthographicCamera(-1,1,1,-1,.1,200),keyLight=rig(scene,light);keyLight.shadow.mapSize.set(shadowSize,shadowSize);
  const v={key,card,el:card.querySelector('.view'),labels:card.querySelector('.labels'),scene,camera,keyLight,bg,fit,tags:[],tick:null,
    az:num('az',az),elev:num('el',el),zoom:num('zoom',1),home:{az,el}};
  const out=setup(v)||{};v.tick=out.tick||null;v.out=out;
  // 取景：按内容包围盒定中心与缩放（与旋转无关，拖动时不会忽大忽小）。场景可以自带 box，免得烟、灰这类动态件把取景撑大。
  const box=out.box||new THREE.Box3().setFromObject(out.root||scene.children.find(o=>o.isGroup)||scene),size=box.getSize(new THREE.Vector3());
  v.target=box.getCenter(new THREE.Vector3());v.radius=Math.hypot(size.x,size.z)/2;v.height=size.y;v.target.y=box.min.y+size.y*.4;
  fitShadow(keyLight,v.target,v.radius+3);ground(scene,bg,v.target,v.radius);
  v.home.tx=v.target.x;v.home.tz=v.target.z;v.home.ty=v.target.y;v.target.x+=num('fx',0);v.target.z+=num('fz',0);   // ?fx= ?fz=：平移取景中心（截图看局部用）
  for(const t of out.tags||[]){const d=document.createElement('div');d.className='tag '+(t.cls||'');d.textContent=t.text;v.labels.append(d);v.tags.push({d,at:t.at});}
  // 左键拖动旋转；右键（或 Shift+左键）拖动平移；滚轮缩放。
  let down=null;
  v.el.addEventListener('contextmenu',e=>e.preventDefault());
  v.el.addEventListener('pointerdown',e=>{down={x:e.clientX,y:e.clientY,az:v.az,el:v.elev,pan:e.button===2||e.shiftKey,tx:v.target.x,tz:v.target.z};v.el.setPointerCapture(e.pointerId);});
  v.el.addEventListener('pointermove',e=>{if(!down)return;const dx=e.clientX-down.x,dy=e.clientY-down.y;
    if(down.pan){const u=v.upp||.02,ca=Math.cos(v.az),sa=Math.sin(v.az),k=1/Math.max(.25,Math.sin(v.elev));v.target.x=down.tx-(dx*ca+dy*k*sa)*u;v.target.z=down.tz-(-dx*sa+dy*k*ca)*u;return;}
    v.az=down.az-dx*.008;v.elev=THREE.MathUtils.clamp(down.el+dy*.005,.15,1.35);});
  for(const n of ['pointerup','pointercancel'])v.el.addEventListener(n,()=>{down=null;});
  v.el.addEventListener('wheel',e=>{e.preventDefault();v.zoom=THREE.MathUtils.clamp(v.zoom*Math.exp(-e.deltaY*.0012),.4,6);},{passive:false});
  card.querySelector('.tools').addEventListener('click',e=>{const a=e.target.closest('button')?.dataset.act;if(!a)return;
    if(a==='l')v.az-=Math.PI/6;if(a==='r')v.az+=Math.PI/6;if(a==='in')v.zoom=Math.min(6,v.zoom*1.25);if(a==='out')v.zoom=Math.max(.4,v.zoom/1.25);
    if(a==='home'){v.flight=null;v.az=v.home.az;v.elev=v.home.el;v.zoom=1;v.target.x=v.home.tx;v.target.z=v.home.tz;v.target.y=v.home.ty;}});
  views.push(v);return v;
}
const P=new THREE.Vector3();
function renderView(v,t){
  const r=v.el.getBoundingClientRect();if(r.bottom<0||r.top>innerHeight||r.width<8||r.height<8)return;
  const w=Math.round(r.width),h=Math.round(r.height),aspect=w/h;
  const half=Math.max(v.radius*Math.sin(v.home.el)+v.height*Math.cos(v.home.el)*.5,v.radius/aspect)*1.12*v.fit/v.zoom;v.upp=2*half/h;
  Object.assign(v.camera,{left:-half*aspect,right:half*aspect,top:half,bottom:-half});v.camera.updateProjectionMatrix();
  v.camera.position.set(Math.sin(v.az)*Math.cos(v.elev),Math.sin(v.elev),Math.cos(v.az)*Math.cos(v.elev)).multiplyScalar(60).add(v.target);
  v.camera.lookAt(v.target);v.camera.updateMatrixWorld();v.tick?.(t);
  const left=Math.round(r.left),bottom=Math.round(innerHeight-r.bottom);
  renderer.setViewport(left,bottom,w,h);renderer.setScissor(left,bottom,w,h);renderer.setClearColor(v.bg,1);renderer.clear();renderer.render(v.scene,v.camera);
  for(const {d,at} of v.tags){P.copy(at).project(v.camera);d.style.left=((P.x*.5+.5)*r.width)+'px';d.style.top=((-P.y*.5+.5)*r.height)+'px';}
}

// ------------------------------------------------------------------ 卡片 ---
const firstOfType=(entries,pick)=>{const seen=new Set(),out=[];for(const e of entries){const k=pick(e);if(k&&!seen.has(k)){seen.add(k);out.push([k,e]);}}return out;};
function tileCard(key,part){const s=TILE_STYLES[key];
  makeView({key,title:s.title,note:s.note,part,bg:s.bg,light:s.light,fit:part==='T'?.92:1,setup:v=>{
    const board=buildBoard(v.scene,sampleTiles(),key);
    const tags=firstOfType([...board.map.values()],e=>e.tile.type).map(([type,e])=>({text:TERRAIN_NAMES[type],at:new THREE.Vector3(e.x,e.top+.1,e.z)}));
    return {root:board.root,tick:board.tick,tags};}});}
function pieceCard(key){const s=PIECE_STYLES[key],sides=['party','party','party','enemy','neutral','enemy'],xs=[-5.1,-3.2,-1.3,.6,2.6,5.0];
  makeView({key,title:s.title,note:s.note,part:'B',az:.42,el:.42,fit:.74,setup:v=>{
    const root=new THREE.Group();v.scene.add(root);const board=buildBoard(root,xs.map((x,i)=>({q:i,r:0,key:'p'+i,type:'normal',at:[x,0]})),'A1'),pieces=[],tags=[];
    ARCHETYPES.forEach((a,i)=>{const p=createPiece(key,a,sides[i]),e=board.map.get('p'+i);p.position.y=e.top;p.rotation.y=-.32;e.group.add(p);pieces.push(p);
      tags.push({text:s.names?.[a]||ARCHETYPE_NAMES[a],cls:sides[i],at:new THREE.Vector3(e.x,e.top+p.userData.height+.22,e.z)});});
    return {root,tags,tick:t=>{for(const p of pieces)p.userData.idle(t);}};}});}
function stateCard(key){const s=STATE_STYLES[key];
  makeView({key,title:s.title,note:s.note,part:'C',setup:v=>{
    const demo=stateDemo(),board=buildBoard(v.scene,demo.tiles,demo.tileStyle),marks=[];
    for(const e of board.map.values()){if(e.tile.type==='wall')continue;const m=s.make(e);m.set(demo.states.get(e.tile.key)||null,demo.hover===e.tile.key);marks.push(m);}
    const pieces=demo.units.map(u=>{const p=createPiece('B1',u.arch,u.side),e=board.map.get(u.key);p.position.y=e.top;p.rotation.y=u.face;e.group.add(p);return p;});
    const tags=firstOfType([...board.map.values()],e=>demo.states.get(e.tile.key)).map(([st,e])=>({text:STATE_NAMES[st],cls:'state',at:new THREE.Vector3(e.x,e.top+.02,e.z+.62)}));
    const h=board.map.get(demo.hover);tags.push({text:STATE_NAMES.hover,cls:'state',at:new THREE.Vector3(h.x,h.top+.02,h.z+.62)});
    return {root:board.root,tags,tick:t=>{board.tick(t);for(const m of marks)m.tick?.(t);for(const p of pieces)p.userData.idle(t);}};}});}
function compositeCard(){
  const pick={A:Q.get('A')||'A1',B:Q.get('B')||'B1',C:Q.get('C')||'C1'};if(!TILE_STYLES[pick.A])pick.A='A1';if(!PIECE_STYLES[pick.B])pick.B='B1';if(!STATE_STYLES[pick.C])pick.C='C1';
  const sel=(id,all)=>`<select data-pick="${id}">${Object.entries(all).map(([k,s])=>`<option value="${k}"${k===pick[id]?' selected':''}>${k} · ${s.title}</option>`).join('')}</select>`;
  const s=TILE_STYLES[pick.A];
  const v=makeView({key:'D',title:`整体合成 · ${pick.A} + ${pick.B} + ${pick.C}`,note:'13×11 战场、8 枚棋子、一整套战术状态。换一种组合：',part:'D',bg:s.bg,light:s.light,shadowSize:4096,fit:.8,az:.54,el:.74,
    footer:sel('A',TILE_STYLES)+sel('B',PIECE_STYLES)+sel('C',STATE_STYLES),setup:v=>buildComposite(v.scene,pick)});
  v.card.querySelector('footer').addEventListener('change',e=>{const p=e.target.dataset.pick;if(!p)return;const q=new URLSearchParams(location.search);q.set(p,e.target.value);location.search=q.toString();});
}
function sceneCard(key){const s=SCENES[key];
  // 机位：场景可以自带一组 [名称,{az,el,zoom,at:[x,z,y]}]，点一下相机平滑飞过去（看局部用）。at 是画面中心对准的点，y 缺省为贴地。
  const shots=(s.shots||[]).map(([name],i)=>`<button data-shot="${i}" style="padding:4px 10px">${name}</button>`).join('');
  const v=makeView({key,title:s.title,note:s.note,part:'S',bg:s.bg,light:s.light,shadowSize:4096,fit:s.fit??.8,az:s.az??.54,el:s.el??.74,
    footer:(shots&&`<span style="display:flex;gap:4px;flex-wrap:wrap;align-items:center">机位 ${shots}</span>`)+'<button data-tags style="padding:4px 10px">标注 开 / 关</button>',setup:v=>s.build(v.scene)});
  if(Q.get('tags')==='0')v.labels.hidden=true;
  v.card.querySelector('[data-tags]').addEventListener('click',()=>{v.labels.hidden=!v.labels.hidden;});
  // 可选第三项为 URL 参数名；默认 grid。屋顶等开关不会被 ?grid=1 意外触发。
  for(const [name,fn,param='grid'] of v.out.toggles||[]){const b=document.createElement('button');b.style.padding='4px 10px';b.textContent=name;let on=Q.get(param)==='1';
    const apply=()=>{fn(on);b.style.borderColor=on?'var(--orange)':'';b.style.color=on?'var(--orange)':'';};apply();b.addEventListener('click',()=>{on=!on;apply();});v.card.querySelector('footer').append(b);}
  const goal=c=>({az:c.az??v.home.az,el:c.el??v.home.el,zoom:c.zoom??1,x:c.at?c.at[0]:v.home.tx,z:c.at?c.at[1]:v.home.tz,y:c.at?c.at[2]??.4:v.home.ty});
  const fly=i=>{const from={az:v.az,el:v.elev,zoom:v.zoom,x:v.target.x,z:v.target.z,y:v.target.y},to=goal(s.shots[i][1]),t0=performance.now();
    const id=v.flight=Symbol();(function step(){if(v.flight!==id)return;const u=Math.min(1,(performance.now()-t0)/900),e=u*u*(3-2*u),L=(a,b)=>a+(b-a)*e;
      v.az=L(from.az,to.az);v.elev=L(from.el,to.el);v.zoom=Math.exp(L(Math.log(from.zoom),Math.log(to.zoom)));v.target.set(L(from.x,to.x),L(from.y,to.y),L(from.z,to.z));if(u<1)requestAnimationFrame(step);})();};
  v.card.querySelector('footer').addEventListener('click',e=>{const i=e.target.closest('[data-shot]')?.dataset.shot;if(i!==undefined)fly(Number(i));});
  v.el.addEventListener('pointerdown',()=>{v.flight=null;});
  if(Q.has('shot')&&s.shots?.[Number(Q.get('shot'))]){const to=goal(s.shots[Number(Q.get('shot'))][1]);v.az=to.az;v.elev=to.el;v.zoom=to.zoom;v.target.set(to.x,to.y,to.z);}
}

// ------------------------------------------------------------------ 构建 ---
const CARDS=[...Object.keys(SCENES).map(k=>[k,()=>sceneCard(k)]),
  ...Object.keys(TILE_STYLES).map(k=>[k,()=>tileCard(k,k[0]==='T'?'T':'A')]),...Object.keys(PIECE_STYLES).map(k=>[k,()=>pieceCard(k)]),
  ...Object.keys(STATE_STYLES).map(k=>[k,()=>stateCard(k)]),['D',compositeCard]];
const lab=window.__lab={keys:CARDS.map(c=>c[0]),ready:false,frames:0,views,audit};
function audit(){
  const out={meshes:0,lines:0,triangles:0,geometries:{},materials:{},lights:{},violations:[]},bad=m=>{if(!out.violations.includes(m)&&out.violations.length<24)out.violations.push(m);},inc=(o,k,n=1)=>{o[k]=(o[k]||0)+n;};
  for(const v of views){if(v.scene.fog)bad(v.key+': 有雾');if(v.scene.environment)bad(v.key+': 有环境贴图');
    v.scene.traverse(o=>{
      if(o.userData.merged){const m=o.userData.merged;out.meshes+=m.meshes;out.triangles+=m.tris;for(const [k,n] of Object.entries(m.kinds))inc(out.geometries,k,n);for(const s of m.issues)bad(v.key+': '+s);return;}
      if(o.isLight)return inc(out.lights,o.type);if(o.isLine)return void out.lines++;if(!o.isMesh)return;
      const rep=inspectMesh(o);if(rep.kind!=='merged'){out.meshes++;out.triangles+=rep.tris;inc(out.geometries,rep.kind);}
      for(const s of rep.issues)bad(v.key+': '+s);
      for(const m of [].concat(o.material))inc(out.materials,m.type);});}
  return out;
}
try{
  if(!Q.has('list')){
    renderer=new THREE.WebGLRenderer({canvas:$('#gl'),antialias:true,alpha:false,powerPreference:'high-performance'});configureRenderer(renderer);renderer.autoClear=false;
    for(const [k,build] of CARDS)if(!ONLY||ONLY===k)build();
    if(ONLY)document.body.classList.add('only');
    for(const s of document.querySelectorAll('section'))if(!s.querySelector('.card'))s.hidden=true;
    const resize=()=>renderer.setSize(innerWidth,innerHeight,false);addEventListener('resize',resize);resize();
    const t0=performance.now();
    (function loop(){requestAnimationFrame(loop);const t=lab.time??FROZEN??(performance.now()-t0)/1000;
      renderer.setScissorTest(false);renderer.setClearColor(0xf7f7f5,1);renderer.clear();renderer.setScissorTest(true);for(const v of views)renderView(v,t);lab.frames++;})();
  }
  lab.ready=true;
}catch(error){console.error(error);const d=document.createElement('div');d.id='fail';d.textContent='打样页载入失败：'+error.message;document.body.append(d);}
