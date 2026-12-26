import * as THREE from 'three';
import { box, put, seeded, HEX_S as S } from './style-lab.kit.js';
import { SCENES, SQ3, cellXZ } from './style-lab.scene.kit.js';
import { createPiece } from './style-lab.pieces.js';
import { C, WARM, ROCK, tone, crestOf, cheeks, build as buildCaldera, CX, CZ, RL, LAKE, GT } from './style-lab.scene.caldera.js';

// ============================================================================
// STYLE LAB · S4 — 火山全图 · 可抵达
// 在 S2 的同一座山上再走一步：整座山都是地图。
//   · 山体不再是“布景 + 石柱”，而是和棋盘同一套六边格——只是格线常态隐藏。
//     做法：山体三角网的顶点就取每一格的格心和六个顶点（合起来正好是一张边长 S 的正三角网），高度统一从一个连续的
//     高度函数取样，所以看上去只是一座低多边形的山，看不出六边形；打开“格线”开关，描出来的六边形正好落在网格的棱上。
//   · 几层能站人的地方：山脚缓坡、一层台地（海拔 3）、二层台地（海拔 7）、口沿环路、口内的熔岩湖岸；
//     层与层之间是顺着山势斜着上去的之字形小路（每格升降不超过半米），路面被削平成浅色的一条，不开格线也看得出走向。
//   · 陡坡仍然不可进入。熔岩湖、熔岩瀑、熔岩河、镜湖与全部动态沿用 S2。
// ============================================================================

const smooth=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
const key=(q,r)=>q+','+r, PATH=new THREE.Color(0xc9cccb), TINT={trail:.62,rim:.42,shore:.34,terrace:.2,plain:0};
const CORN=Array.from({length:6},(_,k)=>[S*Math.cos(k*Math.PI/3),S*Math.sin(k*Math.PI/3)]);

/** 连续的“整形后高度”：在 S2 的山体上压出湖岸、口沿和两层台地（台地之间的坡相应变陡）。返回 [高度, 平台种类 | null]。 */
function shaped(f,x,z){
  const dc=Math.hypot(x-CX,z-CZ),th=Math.atan2(x-CX,z-CZ),a=Math.abs(th),[cr,ch]=crestOf(th),h0=f.hAt(x,z);
  if(dc<cr-.95){if(dc<RL+2.3&&a>.38)return [LAKE+.4,'shore'];return [a>.38?Math.max(h0,LAKE+.4):h0,null];}
  if(dc<cr+.95&&a>.5)return [ch-.35,'rim'];
  const w=smooth(2.2,4.2,f.dFlat(x,z));let g=h0,kind=null;
  if(h0<2.2)g=h0*3/2.2;else if(h0<3.8){g=3;kind='terrace';}else if(h0<6.2)g=3+(h0-3.8)*4/2.4;else if(h0<7.8){g=7;kind='terrace';}else g=7+(h0-7.8)*(ch-7.35)/Math.max(.5,ch-7.8);
  const h=h0+(g-h0)*w;return [h,kind&&w>.98?kind:h<.62?'plain':null];
}
/** 山上每一格：格心处的高度与能否站人。 */
function shape(f){
  const land=new Map();
  for(let q=-30;q<=42;q++)for(let r=-62;r<=40;r++){if(f.has(q,r))continue;
    const [x,z]=cellXZ(q,r),dc=Math.hypot(x-CX,z-CZ);if(dc<RL-.2||!(dc<38.5||f.dFlat(x,z)<5.6))continue;
    const [h,walk]=shaped(f,x,z);land.set(key(q,r),{q,r,x,z,h:Math.max(h,.1),walk});}
  return land;
}
function cellAt(land,x,z){const q0=Math.round(x/(1.5*S));let best=null,bd=1e9;
  for(let q=q0-1;q<=q0+1;q++){const r0=Math.round(z/(SQ3*S)-q/2);for(let r=r0-1;r<=r0+1;r++){const c=land.get(key(q,r));if(!c)continue;const d=(c.x-x)**2+(c.z-z)**2;if(d<bd){bd=d;best=c;}}}
  return bd<1.2?best:null;}
function hexLine(a,b){const n=Math.max(Math.abs(a.q-b.q),Math.abs(a.r-b.r),Math.abs(a.q+a.r-b.q-b.r)),out=[];
  for(let i=1;i<n;i++){const t=i/n,q=a.q+(b.q-a.q)*t,r=a.r+(b.r-a.r)*t,s=-q-r;let rq=Math.round(q),rr=Math.round(r);const rs=Math.round(s),dq=Math.abs(rq-q),dr=Math.abs(rr-r),ds=Math.abs(rs-s);
    if(dq>dr&&dq>ds)rq=-rr-rs;else if(dr>ds)rr=-rq-rs;out.push([rq,rr]);}
  return out;}
/** 一段盘山小路：方位角从 th0 转到 th1 的同时，路面高度从 H0 匀速升到 H1；每一步都落在“山体本来就差不多这么高”的那一格上，再把那一格削平到路面高度。 */
function spiral(land,f,th0,th1,H0,H1,inner=false){
  const steps=Math.ceil(Math.max(Math.abs(H1-H0)/.2,Math.abs(th1-th0)*50)),seq=[];
  for(let i=0;i<=steps;i++){const t=i/steps,th=th0+(th1-th0)*t,H=H0+(H1-H0)*t,[cr]=crestOf(th);let bx=0,bz=0,bd=1e9;
    for(let r=inner?RL+1.4:cr+.3;r<(inner?cr-.3:cr+27);r+=.2){const x=CX+Math.sin(th)*r,z=CZ+Math.cos(th)*r,d=Math.abs(shaped(f,x,z)[0]-H);if(d<bd-1e-6){bd=d;bx=x;bz=z;}}
    const c=cellAt(land,bx,bz);if(c&&(!seq.length||seq[seq.length-1][0]!==c))seq.push([c,H]);}
  const path=[];
  seq.forEach(([c,H],i)=>{if(i){const [p,PH]=seq[i-1],mid=hexLine(p,c);mid.forEach(([q,r],k)=>{const m=land.get(key(q,r));if(m)path.push([m,PH+(H-PH)*(k+1)/(mid.length+1)]);});}path.push([c,H]);});
  for(const [c,H] of path)if(!c.walk||c.walk==='plain'){c.walk='trail';c.h=H;}
  return path.map(p=>p[0]);
}

/** 山体三角网：每格六片（格心 + 六个顶点）。陡坡上的顶点带一点随机起伏；能站人的格子不抖动，小路经过的顶点压到路面高度。 */
function buildMesh(land,f,st){
  const corners=new Map(),ck=(x,z)=>Math.round(x*40)+'_'+Math.round(z*40),jr=seeded(9051);let id=0;
  for(const c of land.values())c.cor=CORN.map(([dx,dz])=>{const k=ck(c.x+dx,c.z+dz);let o=corners.get(k);if(!o){o={id:id++,x:c.x+dx,z:c.z+dz,n:0,walk:0,ts:0,tn:0,flush:false};corners.set(k,o);}
    o.n++;if(c.walk)o.walk++;if(c.walk==='trail'){o.ts+=c.h;o.tn++;}return o;});
  for(const c of f.all()){if(c.zone==='col'||c.zone==='crater')continue;for(const [dx,dz] of CORN){const o=corners.get(ck(c.x+dx,c.z+dz));if(o)o.flush=true;}}   // 贴着棋盘 / 镜湖的顶点与棋盘面齐平
  for(const o of corners.values()){
    if(o.flush){o.y=GT+.01;continue;}
    o.y=o.tn?o.ts/o.tn:Math.max(.1,shaped(f,o.x,o.z)[0])+(o.walk?0:(jr()-.5)*.3);
    if(!o.walk||o.n<3){const k=o.n<3?.36:.24;o.x+=(jr()-.5)*k;o.z+=(jr()-.5)*k;}}   // 陡坡与地图外缘的顶点在平面上也抖一抖，外轮廓不露出整齐的六边锯齿
  const pos=[],col=[],line=[],edges=new Map(),cA=new THREE.Color(),n=new THREE.Vector3(),u=new THREE.Vector3(),v=new THREE.Vector3();
  for(const c of land.values()){
    const wild=!c.walk,cx=c.x+(wild?(jr()-.5)*.26:0),cz=c.z+(wild?(jr()-.5)*.26:0),cy=c.h+(wild?(jr()-.5)*.3:0),tint=TINT[c.walk]||0;c.y=cy;
    const wth=Math.atan2(cx-CX,cz-CZ),warm=Math.abs(wth)>.38&&Math.hypot(cx-CX,cz-CZ)<crestOf(wth)[0]-.4;   // 只有口内贴近熔岩的岩壁偏暖
    for(let k=0;k<6;k++){const A=c.cor[(k+1)%6],B=c.cor[k],my=(cy+A.y+B.y)/3;
      u.set(A.x-cx,A.y-cy,A.z-cz);v.set(B.x-cx,B.y-cy,B.z-cz);n.crossVectors(u,v).normalize();
      tone(my,cA).lerp(ROCK,(1-smooth(.45,.92,Math.abs(n.y)))*.62);if(warm)cA.lerp(WARM,smooth(LAKE+3.6,LAKE,my)*.5);
      cA.lerp(PATH,tint).multiplyScalar(.94+jr()*.12);
      pos.push(cx,cy,cz,A.x,A.y,A.z,B.x,B.y,B.z);for(let i=0;i<3;i++)col.push(cA.r,cA.g,cA.b);
      const ek=A.id<B.id?A.id+'_'+B.id:B.id+'_'+A.id;edges.set(ek,edges.has(ek)?null:[A,B]);
      if(c.walk)line.push(A.x,A.y+.05,A.z,B.x,B.y+.05,B.z);}
  }
  for(const e of edges.values()){if(!e)continue;const [A,B]=e;if(A.y<.4&&B.y<.4)continue;   // 裙边（外缘与熔岩湖一侧）
    cA.setHex(0x1b1d20);const T=[A.x,A.y,A.z],U=[A.x,0,A.z],V=[B.x,B.y,B.z],W=[B.x,0,B.z];for(const q of [T,U,V,V,U,W,T,V,U,V,W,U]){pos.push(...q);col.push(cA.r,cA.g,cA.b);}}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g.computeVertexNormals();g.userData.kind='terrain';
  const m=new THREE.Mesh(g,C.terrain);m.castShadow=true;m.receiveShadow=true;st.add(m);
  const lg=new THREE.BufferGeometry();lg.setAttribute('position',new THREE.Float32BufferAttribute(line,3));
  const grid=new THREE.LineSegments(lg,new THREE.LineBasicMaterial({color:0xf5f8f9}));grid.visible=false;return grid;
}

function build(scene){
  let land,grid;const trails={};
  const out=buildCaldera(scene,{
    grow:f=>{cheeks(f);},
    terrain:(f,st)=>{land=shape(f);
      const rimL=crestOf(-.82)[1]-.35,rimR=crestOf(.82)[1]-.35;
      trails.L1=spiral(land,f,-.5,-1.05,.5,3);trails.L2=spiral(land,f,-1.05,-1.55,3,7);trails.L3=spiral(land,f,-1.55,-.82,7,rimL);
      trails.R1=spiral(land,f,.5,1.05,.5,3);trails.R2=spiral(land,f,1.05,1.55,3,7);trails.R3=spiral(land,f,1.55,.82,7,rimR);
      trails.IN=spiral(land,f,-.82,-2.1,rimL,LAKE+.4,true);
      grid=buildMesh(land,f,st);},
    extra:({st,dyn,tags,ran})=>{
      dyn.add(grid);
      // 路标：小路每隔几格垒一堆白石；每段路的两头立一根石桩
      for(const p of Object.values(trails)){p.forEach((c,i)=>{if(c.walk!=='trail'||i%4!==2)return;const a=ran()*6.28,x=c.x+Math.cos(a)*.52,z=c.z+Math.sin(a)*.52;
          put(st,box(.2,.1,.18),C.pale,x,c.y+.05,z,0,a,0);put(st,box(.14,.09,.13),C.steam,x,c.y+.145,z,0,a+.7,0);put(st,box(.08,.07,.08),C.pale,x,c.y+.22,z,0,a+.2,0);});
        for(const c of [p[0],p[p.length-1]]){if(!c)continue;put(st,box(.13,.56,.13),C.steam,c.x+.5,c.y+.28,c.z-.3);put(st,box(.17,.05,.17),C.hot,c.x+.5,c.y+.5,c.z-.3).castShadow=false;}}
      // 山上的棋子：证明这些地方站得住
      const stand=(arch,side,c,face)=>{if(!c)return;const p=createPiece('B7',arch,side);p.position.set(c.x,c.y,c.z);p.rotation.y=face;st.add(p);};
      stand('gunner','party',trails.L1[trails.L1.length-3],2.2);stand('beast','enemy',trails.L3[Math.floor(trails.L3.length*.55)],1.2);
      stand('warlock','enemy',trails.R2[Math.floor(trails.R2.length*.5)],-1.9);stand('shield','party',trails.IN[trails.IN.length-2],1.6);
      const tag=(text,c,dy=.3)=>{if(c)tags.push({text,at:new THREE.Vector3(c.x,c.y+dy,c.z)});},mid=p=>p[Math.floor(p.length/2)],pickCell=(kind,x,z)=>{let b=null,bd=1e9;for(const c of land.values()){if(c.walk!==kind)continue;const d=(c.x-x)**2+(c.z-z)**2;if(d<bd){bd=d;b=c;}}return b;};
      tag('登山小路 · 之字形',mid(trails.L2));tag('登山小路',mid(trails.R1));tag('下到湖岸的小路',mid(trails.IN));
      tag('一层台地 · 海拔 3',pickCell('terrace',-13,2));tag('二层台地 · 海拔 7',pickCell('terrace',-15,-16));tag('口沿环路',pickCell('rim',CX,CZ-17),.5);tag('熔岩湖岸',pickCell('shore',CX+11,CZ-4));tag('山脚缓坡',pickCell('plain',24,14));},
  });
  out.tags=out.tags.filter(t=>!t.text.includes('不可进入'));   // S2 里“不可进入”的标注在这张图上不再成立
  out.toggles=[['格线 显 / 隐',on=>{grid.visible=on;}]];
  return out;
}

SCENES.S4={title:'火山全图 · 可抵达',bg:0x45484b,az:.46,el:.55,fit:.8,light:{ambient:.66,key:3.4,rim:1.6,floor:0x3d3634},build,
  shots:[['全景',{az:.46,el:.55,zoom:1}],['左坡小路',{az:1.1,el:.6,zoom:2.3,at:[-9,-9,5]}],['右坡小路',{az:-.5,el:.6,zoom:2.3,at:[28,-9,5]}],['口沿与湖岸',{az:.2,el:.8,zoom:2,at:[CX,CZ,LAKE]}],['战场',{az:.5,el:.74,zoom:2.5,at:[11.3,9.6]}]],
  note:'S2 的同一座山，整座山都是地图。山体三角网的顶点直接取每一格的格心与六个顶点，高度从同一个连续函数取样，所以平时看到的只是一座低多边形的山；点卡片底部的“格线”，可站立的格子才描出六边形（线正好落在网格的棱上）。能站人的地方分几层：山脚缓坡、一层台地、二层台地、口沿环路、口内熔岩湖岸，层与层之间是顺着山势斜上去的之字形小路（削平的浅色路面 + 白石路标），陡坡不可进入。熔岩、镜湖与全部动态沿用 S2。'};
