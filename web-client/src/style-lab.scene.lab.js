import * as THREE from 'three';
import { M, stone, ownStone, prism, hexPrism, hexRing, box, octa, grad, put, seeded } from './style-lab.kit.js';
import { SCENES, HexField } from './style-lab.scene.kit.js';
import { TAU, GT, smooth, pick, fullPoly, flat, buildBoard, barPoly, pathOf, flow, waterLife, steamAt, stage, cellXZ, cellSeed, edgeNormal, DIRS, AP, S } from './style-lab.scene.board.js';

// ============================================================================
// STYLE LAB · S10 — 实验设施（多房间）
// 六边格里只有三个方向能画出贯穿一排格子顶点的直线，所以这座设施整个顺着这三个方向盖：平面是一层套一层的正六边形。
//   墙永远是“沿某条轴线的一排整格”，墙面落在隔点连线上——直、平滑、整整一格厚；拐角全是 120°。
//   · 正中：反应大厅（半径 4 格），反应芯立在中央，一圈冷却池，三条液槽顺着三条轴线流向墙角的储罐。
//   · 第 5 圈是内墙（三道门），第 6–7 圈是环形走廊，第 8 圈是外墙（每个房间一道门），
//     第 9–11 圈被六道辐射状的隔墙分成六个房间：培养舱室 / 机房 / 仓库 / 控制室 / 隔离间 / 门厅；第 12 圈是围墙。
// 墙都只留齐腰高（像建筑剖面模型），靠里半圈的围墙留高，六角的塔柱与拱肋在反应芯上方合拢成一副骨架穹顶。
// 微动态：反应芯的环上下滑动、样本沉浮、机柜指示灯、液槽亮条、冷却池涟漪、通风口的汽、门楣警示灯。
// ============================================================================

const N=12,dist=(q,r)=>Math.max(Math.abs(q),Math.abs(r),Math.abs(q+r));
const C={
  void:stone(0x6f767a,.7), sub:stone(0x9aa1a4,.72), f1:stone(0xe4e6e6,.66), f2:stone(0xdadddd,.66), c1:stone(0xc3c8ca,.68), c2:stone(0xb9bec1,.68), grate:stone(0x6b7074,.72), slot:stone(0x2e3235,.7),
  wall:stone(0xd3d6d7,.7), wallCut:stone(0x3d4246,.7), trim:stone(0x9aa0a3,.72), ink:stone(0x2e3235,.7), dark:stone(0x3d4246,.7), steel:stone(0xb4b9bb,.7), wood:stone(0xa9977c,.72),
  cyan:M.cyan, orange:M.orange, white:M.white, coolant:stone(0x8fd6de,.5), coolDeep:stone(0x54b7c6,.5), foam:stone(0xf2fbfc,.55), steam:stone(0xeef1f2,.6), apron:stone(0x565c60,.72),
};
const lights=[],tanks=[];
const T={void:C.void,sub:C.sub,ground:[C.f1,C.f1,C.f2],rough:[C.grate],high:[C.trim,C.steel,C.f2,C.white],
  liq:{coolant:{tone:L=>L.deep?C.coolDeep:C.coolant,bank:C.steel,bed:C.dark,
    deco(st,c){if(c.liq.grate){for(const o of [-.36,-.12,.12,.36])put(st,box(1.5,.05,.13),C.grate,c.x,GT-.025,c.z+o);}}}},
  cell(st,c,ran){
    if(c.t==='wallcell'){put(st,prism(fullPoly,.16,0),C.void,c.x,0,c.z);return true;}          // 墙体本身按整段另建，这里只垫个底
    if(c.t==='apron'){put(st,prism(fullPoly,c.top,0),ran()<.5?C.apron:C.dark,c.x,0,c.z);return true;}
    if(c.t==='rough'){put(st,prism(fullPoly,.16,0),C.void,c.x,0,c.z);put(st,hexPrism(.83,.15,.012),C.grate,c.x,.16,c.z);for(const o of [-.3,0,.3])flat(st,box(1.1,.012,.1),C.slot,c.x,.314,c.z+o);c.top=GT;return true;}
    if(c.t==='tank'){put(st,grad(prism(fullPoly,.34,0),.8,1),C.trim,c.x,0,c.z);flat(st,hexPrism(.66,.03,0),C.coolant,c.x,.34,c.z);for(let k=0;k<6;k++)put(st,box(.06,1.5,.06),C.ink,c.x+Math.cos(k*TAU/6)*.7,1.09,c.z+Math.sin(k*TAU/6)*.7);
      put(st,hexPrism(.8,.16,.03),C.ink,c.x,1.84,c.z);tanks.push(c);c.top=1;c.peak=2;return true;}
    if(c.t==='rack'){put(st,grad(prism(fullPoly,1.6,0),.8,1),C.ink,c.x,0,c.z);put(st,prism(fullPoly,.06,0),C.trim,c.x,1.6,c.z);
      for(const e of [0,1]){const [nx,nz]=edgeNormal(e);for(let k=0;k<3;k++){const m=ownStone(0x2aa9bd,.58);flat(st,box(.2,.07,.03),m,c.x+nx*(AP+.01)-nz*(k-1)*.26,1.25,c.z+nz*(AP+.01)+nx*(k-1)*.26,Math.atan2(nx,nz));lights.push([m,ran()*TAU,ran()<.25]);}}c.top=1;c.peak=1.66;return true;}
    return false;},
  wall(){},
  cover(st,c,y,ran){const a=ran()<.5?0:TAU/6;
    if(c.crate){put(st,box(.8,.56,.7),C.wood,c.x,y+.28,c.z,0,ran(),0);put(st,box(.46,.4,.46),C.wood,c.x+.12,y+.76,c.z-.06,0,ran()*2,0);return;}
    put(st,box(1.2,.46,.56),C.wall,c.x,y+.23,c.z,0,a,0);put(st,box(1.28,.06,.62),C.ink,c.x,y+.49,c.z,0,a,0);put(st,box(.2,.24,.2),pick(ran,[C.cyan,C.orange,C.steel]),c.x+Math.cos(a)*.3,y+.64,c.z-Math.sin(a)*.3,0,a+.4,0);},
  deco(st,c,y,ran){if(c.corr)flat(st,hexPrism(.5,.006,0),C.c2,c.x,y+.002,c.z);if(c.vent){flat(st,hexPrism(.44,.01,0),C.slot,c.x,y+.003,c.z);for(const o of [-.2,0,.2])flat(st,box(.6,.012,.06),C.grate,c.x,y+.014,c.z+o);}
    else if(c.hazard)for(const o of [-.3,0,.3])flat(st,box(.5,.012,.1),C.orange,c.x+o,y+.004,c.z,.7);},
};
const key=(q,r)=>q+','+r;
const DOORS=new Set([[5,-2],[5,-3],[-2,5],[-3,5],[-3,-2],[-2,-3],  [8,-4],[8,-3],[4,4],[5,3],[-4,8],[-5,8],[-8,4],[-8,3],[-4,-4],[-5,-3],[4,-8],[3,-8],  [6,6],[7,5],  [0,10],[-10,0],[10,-10]].map(([q,r])=>key(q,r)));
const isWall=(q,r)=>{const d=dist(q,r);if(DOORS.has(key(q,r)))return false;return d===5||d===8||d===12||(d>8&&(q===0||r===0||q+r===0));};
/** 房间编号：0–5，从 +x 方向起顺时针（x→z）。 */
const sector=(q,r)=>{const [x,z]=cellXZ(q,r);return Math.floor(((Math.atan2(z,x)+TAU+Math.PI/6)%TAU)/(TAU/6));};

function build(scene){
  const f=new HexField(),{st,dyn,ticks,tags,tag,frame,finish}=stage(scene),ran=seeded(20261121);
  for(let q=-N-3;q<=N+3;q++)for(let r=-N-3;r<=N+3;r++){const d=dist(q,r);if(d>N+3)continue;const j=seeded(cellSeed(q,r,31)),s=sector(q,r);let o={t:'ground'};
    if(d>N){const road=s===1&&Math.abs(q-r)<=2;if(!road&&j()>[.9,.55,.25][d-N-1])continue;o={t:'apron',top:road?.2:[.2,.13,.07][d-N-1]+(j()-.5)*.04,full:true};}
    else if(isWall(q,r))o={t:'wallcell',full:true,top:1.2};
    else if(d===0)o={t:'wallcell',full:true,top:1,core:true};
    else if(d<=4){const ch=(r===0&&q>1)||(q===-(r)&&r>1&&q<0)||(q===0&&r<-1);   // 三条液槽：(k,0)、(-k,k)、(0,-k)
      if(d===1)o={liq:{kind:'coolant',level:.25,deep:true}};else if(ch)o={liq:{kind:'coolant',level:.25,...(d===3?{grate:true,walk:GT+.01}:{})}};
      else if(d===2)o={t:'rough'};else if(d===4&&j()<.22)o={t:'cover'};else if(d===3&&j()<.3)o={t:'ground',hazard:true};}
    else if(d===6||d===7){o={t:'ground',corr:true};if(j()<.07)o={t:'cover',crate:true};else if(j()<.05)o.vent=true;}
    else{   // 六个房间
      const a=d===10,odd=((q-r)%2+2)%2===1;
      if(s===0){if(a&&odd)o={t:'tank',full:true};else if(d===9&&j()<.3)o={t:'cover'};}                       // 培养舱室
      else if(s===1){if(d===10&&j()<.5)o={t:'cover',crate:true};else if(d===9)o={t:'rough'};}                  // 门厅：消洗格栅 + 路障
      else if(s===2){if(d!==10&&odd)o={t:'rack',full:true};}                                                    // 机房
      else if(s===3){if(d>=10)o={t:'high',lv:d===11?2:1};else if(j()<.4)o={t:'cover'};}                        // 控制室：两级台
      else if(s===4){if(a&&odd)o={t:'cover'};else if(d===11&&j()<.35)o={t:'tank',full:true};}                  // 隔离间
      else{if(j()<.42)o={t:'cover',crate:true};else if(j()<.2)o={t:'high',lv:1};}}                             // 仓库
    const c=f.set(q,r,{zone:'board',...o});if(o.liq)c.liq={...o.liq};else if(c.top===undefined)c.top=o.t==='high'?(o.lv===2?1:.65):GT;}
  buildBoard(st,f,T);
  // —— 墙：把同一条轴线上连着的墙格合成一段，按隔点连线建成一整条直墙 ——
  const AX=[[0,1],[1,0],[1,-1]],W=(q,r)=>{const n=f.get(q,r);return !!n&&n.t==='wallcell'&&!n.core;},far=c=>c.x*.48+c.z*.88<-1;
  for(const c of f.all()){if(!W(c.q,c.r))continue;
    AX.forEach(([dq,dr],ai)=>{if(W(c.q-dq,c.r-dr))return;                                                   // 只从一段的起点出发
      const run=[c];for(let q=c.q+dq,r=c.r+dr;W(q,r);q+=dq,r+=dr)run.push(f.get(q,r));
      if(run.length<2&&AX.some(([eq,er],o)=>o!==ai&&(W(c.q+eq,c.r+er)||W(c.q-eq,c.r-er))))return;           // 单格，且已经被别的方向的墙段包含
      const qs=run.map(m=>m.q),rs=run.map(m=>m.r),ss=run.map(m=>m.q+m.r),b=[Math.min(...qs),Math.max(...qs),Math.min(...rs),Math.max(...rs),Math.min(...ss),Math.max(...ss)];
      const outer=dist(c.q,c.r)===N,h=outer&&run.every(far)?3.4:1.2;
      put(st,grad(prism(barPoly(b).poly,h-.16,0),.86,1),C.wall,0,.16,0);flat(st,prism(barPoly(b,.07).poly,.03,0),outer&&h>2?C.trim:C.wallCut,0,h,0);});}
  // 门楣警示灯（每道门一盏）、门槛
  const bOn=new THREE.Color(0xef6a2c),bOff=new THREE.Color(0x4a3a34);
  for(const k of DOORS){const [q,r]=k.split(',').map(Number),c=f.get(q,r);if(!c)continue;flat(st,hexPrism(.7,.008,0),C.trim,c.x,GT+.003,c.z);
    if((q+r*3)%2===0){const m=ownStone(0xef6a2c,.58),ph=(q*7+r*3)%5;put(st,box(.16,.16,.16),m,c.x,1.5,c.z);put(st,box(.05,1.2,.05),C.ink,c.x,.9,c.z).castShadow=false;ticks.push(t=>m.color.copy(Math.sin(t*2.6+ph)>.2?bOn:bOff));}}
  // —— 反应芯 + 骨架穹顶：六角塔柱与拱肋在反应芯上方合拢 ——
  const CH=7.5;put(st,grad(prism(fullPoly,1,0),.7,1),C.dark,0,0,0);put(st,grad(hexPrism(.6,CH,.04),.7,1),C.ink,0,1,0);put(st,hexPrism(.85,.3,.04),C.steel,0,1,0);put(st,hexPrism(1.1,.4,.05),C.steel,0,1+CH,0);
  for(let k=0;k<3;k++){const m=put(dyn,hexRing(.98,.72,.18,0,.02),C.cyan,0,0,0);ticks.push(t=>{const u=(t*.1+k/3)%1;m.position.y=1.6+(CH-1.2)*(.5-.5*Math.cos(u*TAU));m.rotation.y=t*.2+k;});}
  [[N,0],[0,N],[-N,N],[-N,0],[0,-N],[N,-N]].forEach(([q,r],i)=>{const [x,z]=cellXZ(q,r),ph=7.4,g=[x*.52,z*.52],top=[x*.07,z*.07];
    put(st,grad(hexPrism(.8,ph,.05),.7,1),C.steel,x,0,z);put(st,hexPrism(.95,.3,.04),C.trim,x,ph,z);
    for(const [a,b,ya,yb] of [[[x,z],g,ph+.2,10.2],[g,top,10.2,1+CH+.5]]){const dx=b[0]-a[0],dz=b[1]-a[1],hl=Math.hypot(dx,dz),m=put(st,box(Math.hypot(hl,yb-ya),.26,.26),i%2?C.steel:C.trim,(a[0]+b[0])/2,(ya+yb)/2,(a[1]+b[1])/2);m.rotation.order='YZX';m.rotation.set(0,Math.atan2(-dz,dx),Math.atan2(yb-ya,hl));}});
  // 样本、指示灯
  for(const c of tanks){const m=put(dyn,octa(.24),C.white,c.x,1.1,c.z),ph=ran()*TAU;m.scale.y=1.5;ticks.push(t=>{m.position.y=1.1+Math.sin(t*.7+ph)*.12;m.rotation.y=t*.4+ph;});}
  const cy=new THREE.Color(0x2aa9bd),or=new THREE.Color(0xef6a2c),off=new THREE.Color(0x3d4246);ticks.push(t=>{for(const [m,ph,warn] of lights)m.color.copy(Math.sin(t*(warn?2.2:.9)+ph)>-.2?(warn?or:cy):off);});
  // 液槽亮条、冷却池涟漪、通风口的汽
  for(const [dq,dr] of [[1,0],[-1,1],[0,-1]]){const P=[1,2,3,4,4.6].map(k=>{const [x,z]=cellXZ(dq*k,dr*k);return [x,z];});flow(dyn,ticks,pathOf(P),ran,{plates:0,streaks:7,y:.262,lat:.3,v:.5,streakMat:C.foam,plateMats:[C.foam]});}
  waterLife(dyn,ticks,f.all().filter(c=>c.liq&&c.liq.deep),ran,{wind:[1,0],foam:C.foam,rings:6,streak:0,lap:0});
  for(const c of f.all())if(c.vent)steamAt(dyn,ticks,ran,c.x,GT,c.z,{n:3,h:1.6,k:1.1,mat:C.steam,wind:[.3,.2]});
  // 标注
  const at=(text,q,r,dy=.3)=>tag(text,f.get(q,r),dy);
  at('反应大厅',2,2);at('冷却池',1,0);at('液槽 · 格栅桥',3,0);at('环形走廊',6,1);at('内墙 · 整格厚',5,0,1.3);at('门',5,-2,.2);at('培养舱室',10,-1);at('门厅 · 出入口',5,5);at('机房',-5,10);at('控制室 · 两级台',-10,5);at('隔离间',-5,-5);at('仓库',5,-10);at('围墙',0,-12,3.5);
  tags.push({text:'反应芯 · 骨架穹顶',at:new THREE.Vector3(0,CH+2.4,0)});
  const out=finish(frame(f.all(),[[0,10.5,0]]));return out;
}

SCENES.S10={title:'实验设施',bg:0x8f979b,az:.5,el:.74,fit:.66,build,
  shots:[['全景',{az:.5,el:.74,zoom:1}],['反应大厅',{az:.7,el:.6,zoom:2.6,at:[0,0,1.5]}],['走廊与门',{az:.3,el:.7,zoom:3.4,at:[8.5,-3,.6]}],['机房',{az:.9,el:.6,zoom:3,at:[-7,16,.8]}],['控制室',{az:1.1,el:.6,zoom:3,at:[-14,5,.8]}],['出入口',{az:.4,el:.55,zoom:2.6,at:[9.5,12,.6]}]],
  note:'六边格里只有三个方向能画出贯穿一排格子顶点的直线，这座设施整个顺着这三个方向盖：平面是一层套一层的正六边形，墙永远是沿某条轴线的一排整格（墙面落在隔点连线上，直、平滑、一格厚，拐角全是 120°）。正中是反应大厅（反应芯、一圈冷却池、三条液槽），第 5 圈内墙三道门，第 6–7 圈环形走廊，第 8 圈墙每个房间一道门，第 9–11 圈被六道辐射隔墙分成培养舱室 / 门厅 / 机房 / 控制室 / 隔离间 / 仓库，第 12 圈是围墙。墙只留齐腰高，六角塔柱与拱肋在反应芯上方合拢成骨架穹顶。'};
