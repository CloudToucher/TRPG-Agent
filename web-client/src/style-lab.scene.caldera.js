import * as THREE from 'three';
import { stone, ownStone, prism, hexPrism, hexPts, box, cyl, octa, tetra, dodeca, wedge, grad, put, seeded, HEX_R as R, HEX_S as S } from './style-lab.kit.js';
import { SCENES, SQ3, AP, DIRS, cellXZ, offToAxial, uniform, cellSeed, cellPoly, edgeStrip, edgeNormal, shrink, HexField, mergeStatic } from './style-lab.scene.kit.js';
import { createPiece } from './style-lab.pieces.js';
import './style-lab.pieces.sanctuary.js';   // B7 圣所骑士

// ============================================================================
// STYLE LAB · S2 — 破火山口 · 镜湖
// S1 的火山口只有六格宽。这一张把它放大成一座真正的山：口沿直径约 27（比整张 S1 棋盘还宽），
// 背面高 15，朝棋盘的一侧塌出一道缺口，两条山臂把棋盘上半部抱在怀里。
//   · 山体是低多边形折面（三角网格，按海拔分层设色），不再拘泥于六边形；
//   · 棋盘与山体之间没有接缝：同一套六边格顺着山脚一圈圈垫高成玄武岩柱（不可进入），越往上越稀，最后让位给折面；
//   · 口内是直径 16 的熔岩湖，从缺口呈马蹄形三面跌落，再逐级落到棋盘上汇成熔岩河，支流在镜湖边冷却成壳；
//   · 镜湖越过棋盘边继续铺开，浅滩看得见水下的石头。
// 动态只有位置 / 大小 / 颜色的缓慢变化，没有发光、没有透明。
// ============================================================================

const TAU=Math.PI*2, GT=.31, BANK=.97*R*SQ3/2;
const smooth=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
const lerp=(a,b,t)=>a+(b-a)*t, clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const pick=(ran,arr)=>arr[Math.min(arr.length-1,Math.floor(ran()*arr.length))];

const C={
  void:stone(0x191b1d,.62), basalt:stone(0x24272a,.7), ink:stone(0x2e3235,.7), coal:stone(0x3d4246,.68),
  ash:stone(0x5a6166,.7), ashHi:stone(0x737a7f,.7), pumice:stone(0x8d9397,.72), pale:stone(0xb9bdbe,.72),
  shallow:stone(0xcbe0ea,.5), midw:stone(0xadcbdc,.5), deep:stone(0x8fb1c6,.5), abyss:stone(0x7a9db6,.5), wet:stone(0xa9c5d4,.55), foam:stone(0xf5f8f9,.55), steam:stone(0xe4e9eb,.6),
  hot:stone(0xf2793a,.58), chill:stone(0x6f2a1b,.62), terrain:new THREE.MeshStandardMaterial({color:0xffffff,roughness:.72,metalness:0,flatShading:true,vertexColors:true}),
};
// 四块“会呼吸”的熔岩平涂：只改颜色明暗，相位沿流向错开，亮带顺流而下。
const LAVA=[0,1,2,3].map(()=>ownStone(0xa8432b,.6)), LAVA_LO=new THREE.Color(0x8a3520), LAVA_HI=new THREE.Color(0xe4622d);
const WIND=[Math.cos(-.36),Math.sin(-.36)], PERP=[-WIND[1],WIND[0]];   // 风向（x,z）

// 棋盘 17 × 13（奇数列下移半格）。^ 交给山体；熔岩与支流由下面的路径盖章，保证格格相邻。
// . 地面  r 崎岖  h/H 高台  # 石柱墙  c 掩体  v 喷气孔  w 浅水  W 深水
const MAP=[
  '^^^^r....r..hH^^^',
  '^^^.v.......chH^^',
  '^^r....r....c.hH^',
  '^r..c.......r.hh#',
  'r.##...r..r..c..#',
  '..#..c.......r..v',
  '.c...r....r......',
  'r.......c.......h',
  'wwww..r..##.r..hH',
  'wWWWww...#.....h.',
  'wWWWWwwr....c....',
  'wWWWWww..c.hh.r..',
  'wwwwwww....hH....',
];
const COLS=17, ROWS=13;
// 火山口：中心、熔岩湖半径与湖面高度。缺口朝 +z（棋盘）。口沿半径约 17、背面高约 18，整座山比棋盘宽三倍。
const CX=9.5, CZ=-19.3, RL=10.6, LAKE=5.0, LIPZ=-8.6;
// 熔岩瀑：[列,行,液面高]。上两级五格宽（约 8 米的一道帘子），往下 3 → 3 → 1 收成单格水道；每一级都从三面围住下一级。
const CASCADE=[[5,-6,LAKE],[6,-5,LAKE],[7,-6,LAKE],[8,-5,LAKE],[9,-6,LAKE],
  [5,-5,3.3],[6,-4,3.3],[7,-5,3.3],[8,-4,3.3],[9,-5,3.3],
  [6,-3,2.3],[7,-4,2.3],[8,-3,2.3],
  [7,-3,1.5],[6,-2,1.5],[8,-2,1.5],
  [7,-2,.85],[7,-1,.46]];
const RIVER=[[7,0],[7,1],[8,2],[8,3],[9,3],[9,4],[10,5],[11,5],[12,6],[12,7],[13,7],[14,8],[14,9],[15,9],[16,10],[16,11],[16,12]];
const POOL=[[13,6],[11,6],[13,8]];                                   // 河道中段摊开的熔岩池
const BRANCH=[[8,3],[7,3],[6,4],[6,5],[5,5],[5,6],[4,7]];            // 流向镜湖的支流
const CRUST=[[9,4],[14,8],[6,5]];                                    // 熔壳桥（可走，下面仍有熔岩）
const COOLED=[[4,8],[3,7],[5,7]];                                    // 支流尽头冷却成的熔壳扇
const UNITS=[['gunner','party',3,6],['shield','party',4,5],['healer','party',2,6],
  ['warlock','enemy',13,1],['boss','enemy',12,4],['beast','enemy',10,3],['beast','enemy',14,5]];

// ------------------------------------------------------------------ 山体高度场 ---
const tri=x=>{const u=x/TAU-Math.floor(x/TAU);return u<.5?4*u-1:3-4*u;};       // 周期 2π 的三角波（折纸褶）
const wob=th=>Math.sin(3*th+1.3)*.5+Math.sin(7*th+.4)*.3+Math.sin(13*th+2.1)*.2;
/** 口沿：给定方位角（0 = 缺口方向），返回 [口沿半径, 口沿高度]。背面最高，向两臂渐低。 */
function crestOf(th){const back=.5-.5*Math.cos(th);return [16.8+wob(th+2)*1.1+tri(th*11)*.4,8.6+9.8*Math.pow(back,.75)+wob(th)*.8];}
/** 未压平的山体高度：口内湖床 → 内壁（陡坎 + 一道台地 + 陡坎）→ 口沿 → 带褶的外坡；缺口处换成一条通向棋盘的坡道。 */
function rawH(x,z){
  const dx=x-CX,dz=z-CZ,r=Math.hypot(dx,dz),th=Math.atan2(dx,dz),a=Math.abs(th),[crestR,crestH]=crestOf(th);
  const arm=Math.exp(-Math.pow((a-.72)/.2,2));                               // 缺口两侧的山臂：外坡拉长，伸向棋盘两侧
  const outR=crestR+17+6.5*arm+wob(th*.5+4)*1.8;
  let wall;
  if(r<=RL)wall=LAKE-.8;
  else if(r<crestR){const u=(r-RL)/(crestR-RL),w=u<.3?u/.3*.56:u<.55?.56+(u-.3)/.25*.07:.63+(u-.55)/.45*.37;wall=LAKE-.8+(crestH-LAKE+.8)*w;}
  else{const v=clamp((r-crestR)/(outR-crestR),0,1);wall=crestH*Math.pow(1-v,1.55)*(1+.15*tri(th*9+r*.12)*smooth(0,.25,v));}
  // 缺口：一条从湖面降到棋盘的坡道，比熔岩瀑各级略低，两侧由石柱夹住。口内一侧的“门”收得更窄，把熔岩湖关在里面。
  const ramp=clamp(lerp(LAKE-.9,0,(r-RL)/10.5),0,LAKE-.8), open=r<crestR?smooth(.36,.44,a):smooth(.36,.68,a);
  return lerp(Math.min(ramp,wall),wall,open);
}

// ------------------------------------------------------------------ 布局 ---
function layout(){
  const f=new HexField();
  MAP.forEach((line,row)=>[...line].forEach((ch,col)=>{if(ch==='^')return;const [q,r]=offToAxial(col,row);
    const c=f.set(q,r,{zone:'board',ch,col,row});
    if(ch==='w'||ch==='W')c.liq={kind:'water',level:.24,deep:ch==='W'};
    else{c.top=ch==='h'?.65:ch==='H'?1.0:ch==='#'?1.0:GT;c.full=ch==='#';}}));
  const lava=(col,row,level,extra={})=>{const [q,r]=offToAxial(col,row),old=f.get(q,r);
    return f.set(q,r,{zone:old?.zone||'crater',ch:'L',col,row,kind:'cascade',liq:{kind:'lava',level,...extra}});};
  CASCADE.forEach(([col,row,level],i)=>lava(col,row,level,{band:i,lip:level===LAKE}));
  RIVER.forEach(([col,row],i)=>lava(col,row,.25,{band:i+1}));
  BRANCH.forEach(([col,row],i)=>{const c=f.off(col,row);if(!c?.liq)lava(col,row,.25,{band:i+3});});
  POOL.forEach(([col,row],i)=>lava(col,row,.25,{band:i+2}));
  CRUST.forEach(([col,row])=>{f.off(col,row).liq.crust=true;});
  COOLED.forEach(([col,row])=>{const c=f.off(col,row);c.ch='k';delete c.liq;c.top=GT;c.full=false;});
  // 镜湖越过棋盘边继续铺开：一只椭圆，中间深、四周浅。
  const lakeD=(x,z)=>Math.hypot((x-2.2)/9.2,(z-17.6)/6.6);
  for(let col=-6;col<10;col++)for(let row=6;row<18;row++){const [q,r]=offToAxial(col,row);if(f.has(q,r))continue;const [x,z]=cellXZ(q,r),d=lakeD(x,z);
    if(d<1+(seeded(cellSeed(q,r,2))()-.5)*.16)f.set(q,r,{zone:'fringe',col,row,liq:{kind:'water',level:.24,deep:d<.55}});}
  // 水深分四阶设色：贴岸的浅滩最浅，往里一圈中水，再往里深水，四面都是深水的地方是湖心。
  for(const c of f.all()){if(c.liq?.kind!=='water')continue;const nb=DIRS.map((_,k)=>f.nb(c,k)),wet=nb.every(n=>n?.liq?.kind==='water');
    c.liq.depth=c.liq.deep?(nb.every(n=>n?.liq?.deep)?3:2):wet?1:0;}
  // 河口：主河道流出棋盘后再跌两级。
  [[17,12,.17],[18,13,.09]].forEach(([col,row,level],i)=>{lava(col,row,level,{band:i+2,spill:i===1?0:-1}).zone='fringe';});
  // 压平：棋盘与镜湖所在的地方山体让路；离得越远，山体越接近本来的高度。熔岩瀑各级的格子里，山体压到液面以下。
  const flat=f.all().filter(c=>c.zone==='board'||c.liq?.kind==='water'||c.zone==='fringe').map(c=>[c.x,c.z]);
  const carve=f.all().filter(c=>c.zone==='crater').map(c=>[c.x,c.z,c.liq.level-.4]);
  const dFlat=(x,z)=>{let m=1e9;for(const [px,pz] of flat){const d=(x-px)*(x-px)+(z-pz)*(z-pz);if(d<m)m=d;}return Math.sqrt(m)-.94;};
  f.dFlat=dFlat;
  f.hAt=(x,z)=>{const d=dFlat(x,z);if(d<=.15)return 0;let h=rawH(x,z)*smooth(.15,5.2,d);
    for(const [px,pz,lv] of carve)if(Math.hypot(x-px,z-pz)<1.3)h=Math.min(h,lv);return h;};
  return f;
}

// ------------------------------------------------------------------ 山体折面 ---
// 石色按海拔分层：山脚近黑，越高越浅，口沿接近白石。朝上的面落着灰（浅），陡面是裸岩（深）；口内贴近熔岩的一段偏暖。
const BANDS=[[0,0x23262a],[1.2,0x2c3033],[3,0x3b4044],[5.5,0x555b60],[8,0x70777c],[10.5,0x8d9397],[12.8,0xaeb3b5],[14.6,0xcfd2d1]].map(([y,c])=>[y,new THREE.Color(c)]);
const WARM=new THREE.Color(0x5b3024), ROCK=new THREE.Color(0x1d2023);
function tone(y,out){let i=0;while(i<BANDS.length-2&&y>BANDS[i+1][0])i++;const [y0,c0]=BANDS[i],[y1,c1]=BANDS[i+1];return out.copy(c0).lerp(c1,clamp((y-y0)/(y1-y0),0,1));}
/** 把高度场采成一张抖动过的三角网，逐面平涂。keep(x,z) 决定哪些面留下；边界向下垂一圈裙边，像切开的模型底座。 */
function buildTerrain(f,st){
  const s=1.9,x0=-44,z0=-62,nx=56,nz=57,ran=seeded(4107),P=[];
  for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){const x=x0+(i+(j%2)*.5)*s+(ran()-.5)*s*.62,z=z0+j*s*.866+(ran()-.5)*s*.5;P.push([x,f.hAt(x,z),z]);}
  const inLake=(x,z)=>Math.hypot(x-CX,z-CZ)<RL-1.2;
  const island=(x,z)=>Math.hypot(x-CX,z-CZ)<38.5||f.dFlat(x,z)<5.6;
  const pos=[],col=[],edges=new Map(),cA=new THREE.Color(),n=new THREE.Vector3(),a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3();
  const face=(i0,i1,i2)=>{const p=[P[i0],P[i1],P[i2]],cx=(p[0][0]+p[1][0]+p[2][0])/3,cz=(p[0][2]+p[1][2]+p[2][2])/3,cy=(p[0][1]+p[1][1]+p[2][1])/3;
    if(!island(cx,cz)||(p[0][1]<.12&&p[1][1]<.12&&p[2][1]<.12)||(inLake(p[0][0],p[0][2])&&inLake(p[1][0],p[1][2])&&inLake(p[2][0],p[2][2])))return;
    a.set(...p[0]);b.set(...p[1]);c.set(...p[2]);n.subVectors(b,a).cross(c.sub(a)).normalize();
    const up=Math.abs(n.y),r=Math.hypot(cx-CX,cz-CZ),k=.9+ran()*.2;
    tone(cy,cA).lerp(ROCK,(1-smooth(.45,.92,up))*.62);
    if(r<crestOf(Math.atan2(cx-CX,cz-CZ))[0]+1)cA.lerp(WARM,smooth(LAKE+3.6,LAKE,cy)*.55);
    cA.multiplyScalar(k);
    for(const q of p){pos.push(q[0],q[1],q[2]);col.push(cA.r,cA.g,cA.b);}
    for(const [u,v] of [[i0,i1],[i1,i2],[i2,i0]]){const key=u<v?u+'_'+v:v+'_'+u;edges.set(key,edges.has(key)?null:[u,v]);}};
  for(let j=0;j<nz-1;j++)for(let i=0;i<nx-1;i++){const p=j*nx+i,q=p+nx;
    if(j%2){face(p,q,q+1);face(p,q+1,p+1);}else{face(p,q,p+1);face(p+1,q,q+1);}}
  for(const e of edges.values()){if(!e)continue;const [u,v]=e,A=P[u],B=P[v];if(A[1]<.06&&B[1]<.06)continue;   // 裙边（正反两面都铺，不必关心朝向）
    cA.setHex(0x1b1d20);const T=[A[0],A[1],A[2]],U=[A[0],0,A[2]],V=[B[0],B[1],B[2]],W=[B[0],0,B[2]];
    for(const q of [T,U,V,V,U,W,T,V,U,V,W,U]){pos.push(...q);col.push(cA.r,cA.g,cA.b);}}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
  g.computeVertexNormals();g.userData.kind='terrain';
  const m=new THREE.Mesh(g,C.terrain);m.castShadow=true;m.receiveShadow=true;st.add(m);return m;
}

// ------------------------------------------------------------------ 山脚的玄武岩柱 ---
/** 棋盘往外一圈圈长出去的整格石柱：柱顶略高于所在处的山体折面。离棋盘越远越稀，最后只剩零星几丛立在山坡上。 */
/** 颊石：熔岩瀑两侧必须有比液面高的石柱夹住（朝口内熔岩湖的一侧敞开）。S4 只要这一步。 */
function cheeks(f){
  const inLava=(x,z)=>Math.hypot(x-CX,z-CZ)<RL+.35;
  const hMax=(x,z)=>{let h=f.hAt(x,z);for(let i=0;i<6;i++)h=Math.max(h,f.hAt(x+Math.cos(i*Math.PI/3)*S,z+Math.sin(i*Math.PI/3)*S));return h;};
  const kindOf=top=>top<.9?'talus':top<2.1?'foot':top<4.4?'flank':'rim';
  // 颊石：熔岩瀑两侧必须有比液面高的石柱夹住（朝口内熔岩湖的一侧敞开）。
  for(const c of f.all().filter(c=>c.zone==='crater'))for(let k=0;k<6;k++){
    const q=c.q+DIRS[k][0],r=c.r+DIRS[k][1],[x,z]=cellXZ(q,r),n=f.get(q,r),j=seeded(cellSeed(q,r,17));
    if(n){if(!n.liq&&n.zone!=='board')n.top=Math.max(n.top,c.liq.level+.5);continue;}
    if(inLava(x,z)){(c.liq.open||(c.liq.open=[])).push(k);continue;}
    const top=Math.max(hMax(x,z)+.1,c.liq.level+.5+j()*.55);f.set(q,r,{zone:'col',kind:kindOf(top),top,full:true,dist:1,cheek:true});}
  return {inLava,hMax,kindOf};
}
function grow(f){
  const {inLava,hMax,kindOf}=cheeks(f);
  // 离棋盘的圈数
  const dist=new Map(f.all().filter(c=>c.zone==='board'||c.zone==='fringe').map(c=>[c.key,0]));let ring=[...dist.keys()];
  for(let d=1;d<=7;d++){const next=[];for(const key of ring){const [q,r]=key.split(',').map(Number);
    for(const [dq,dr] of DIRS){const k=(q+dq)+','+(r+dr);if(!dist.has(k)){dist.set(k,d);next.push(k);}}}ring=next;}
  const mouth=f.off(18,13),skip=new Set([0,1,5].map(k=>(mouth.q+DIRS[k][0])+','+(mouth.r+DIRS[k][1])));
  const P=[1,1,.92,.66,.42,.24,.13],seeds=[];
  for(let q=-30;q<=42;q++)for(let r=-62;r<=40;r++){const key=q+','+r;if(f.cells.has(key)||skip.has(key))continue;
    const [x,z]=cellXZ(q,r);if(x<-40||x>58||z<-60||z>29||inLava(x,z))continue;
    const d=dist.get(key)??99,j=seeded(cellSeed(q,r,11)),h=hMax(x,z),roll=j();
    if(h<.22){if(d<=3&&roll<[1,.7,.34][d-1])f.set(q,r,{zone:'fringe',top:[.2,.12,.06][d-1]+h+(j()-.5)*.06,full:true,dist:d});continue;}
    if(roll>(d<=7?P[d-1]:h>1.2&&h<11?.012:0))continue;
    const top=h+.1+j()*.22+(d>=4?j()*.8:0);f.set(q,r,{zone:'col',kind:kindOf(top),top,full:true,dist:d});if(d>7)seeds.push([q,r]);}
  // 远处山坡上不留孤零零的单根石柱：每个落点长成三五根高低不一的一丛。
  for(const [q0,r0] of seeds){const j=seeded(cellSeed(q0,r0,23));for(const [dq,dr] of DIRS){const q=q0+dq,r=r0+dr,[x,z]=cellXZ(q,r);
    if(j()<.45||f.has(q,r)||inLava(x,z))continue;const top=hMax(x,z)+.1+j()*.9;f.set(q,r,{zone:'col',kind:kindOf(top),top,full:true,dist:99});}}
}

// ------------------------------------------------------------------ 静态几何 ---
const geo=new Map();
const G=(key,make)=>{let g=geo.get(key);if(!g){g=make();geo.set(key,g);}return g;};
const hexG=(k,h,c=0)=>G(`h/${k}/${h.toFixed(3)}/${c}`,()=>hexPrism(R*k,h,c));
const fullPoly=cellPoly(uniform(AP*.9995));
function irregular(ran,n,r,j=.26){return Array.from({length:n},(_,i)=>{const a=TAU*i/n+(ran()-.5)*.5,k=r*(1+(ran()-.5)*2*j);return [Math.cos(a)*k,Math.sin(a)*k];});}
/** 贴在石面上的折线裂缝（熔岩色平涂）。 */
function crack(st,c,y,ran,mat,w=.045){
  let px=-R*.55,pz=(ran()-.5)*.4;const rot=ran()*Math.PI,cs=Math.cos(rot),sn=Math.sin(rot);
  for(let i=0;i<4;i++){const nx=px+R*1.1/4,nz=Math.max(-.3,Math.min(.3,pz+(ran()-.5)*.42)),mx=(px+nx)/2,mz=(pz+nz)/2,a=Math.atan2(nz-pz,nx-px);
    put(st,box(Math.hypot(nx-px,nz-pz)+w*.5,.012,w),mat,c.x+mx*cs-mz*sn,y+.004,c.z+mx*sn+mz*cs,0,-(a+rot),0).castShadow=false;px=nx;pz=nz;}
}
/** 熔壳：把一个六边形劈成三块留缝的板，缝里露出下面的熔岩。 */
function crust(st,c,poly,y,ran,h=.06,mats=[C.void,C.basalt]){
  const J=[(ran()-.5)*.26,(ran()-.5)*.26],a=ran()<.5?0:1;
  for(let i=0;i<3;i++){const k=a+i*2,pl=shrink([J,poly[k%6],poly[(k+1)%6],poly[(k+2)%6]],.075);
    put(st,prism(pl,h-ran()*.014,0),pick(ran,mats),c.x,y,c.z);}
}
/** 按等高线分层的石柱：每 0.62 一层，层间一道内收的暗缝；越往上石色越浅。 */
const BAND=.62, TONES=[C.basalt,C.ink,C.ink,C.coal,C.coal,C.ash,C.ash,C.ashHi,C.ashHi,C.pumice];
function strata(st,d,x,z,top,ran){
  const body=cellPoly(d),joint=cellPoly(d.map(v=>v-.035));let y=0,n=0;
  while(y<top-1e-3){let y1=(n+1)*BAND+(ran()-.5)*.05;if(top-y1<.16)y1=top;const last=y1>=top,h=y1-y;
    put(st,grad(prism(body,last?h:h-.05,0),.76,1),TONES[Math.min(n,TONES.length-1)],x,y,z);
    if(!last)put(st,prism(joint,.05,0),C.void,x,y1-.05,z);
    y=y1;n++;}
}

function buildLand(st,c){
  const ran=seeded(cellSeed(c.q,c.r,3)),{x,z,ch}=c;let y=0;
  const lay=(mat,h,k,cf=0)=>{put(st,hexG(k,h,cf),mat,x,y,z);y+=h;};
  if(ch==='#'){   // 石柱墙：整格占满的底 + 一束高低不一的六棱柱。相邻墙格贴边连成山脊。
    strata(st,uniform(AP*.9995),x,z,1.0,ran);
    const a0=ran()<.5?0:Math.PI/3;
    for(let i=0;i<3;i++){const a=a0+i*TAU/3,h=.38+ran()*.62,px=x+Math.cos(a)*.42,pz=z+Math.sin(a)*.42;
      put(st,hexPrism(.46,h,.02),pick(ran,[C.ink,C.coal,C.basalt]),px,1.0,pz);
      if(h>.7)put(st,hexPrism(.36,.05,0),C.ash,px,1.0+h,pz);}
    const hc=.7+ran()*.5;put(st,hexPrism(.3,hc,.02),C.coal,x,1.0,z);put(st,hexPrism(.22,.05,0),C.ashHi,x,1.0+hc,z);
    c.peak=1.0+hc;return;
  }
  lay(C.void,.09,.985);lay(C.basalt,.07,1);
  if(ch==='r'){   // 崎岖：顶层碎成六块高低错落的楔形板，再压两三块熔渣。
    const V=cellPoly(uniform(BANK)),J=[(ran()-.5)*.22,(ran()-.5)*.22];
    for(let k=0;k<6;k++)put(st,prism(shrink([J,V[k],V[(k+1)%6]],.07),.09+ran()*.17,0),pick(ran,[C.coal,C.ink,C.coal,C.basalt]),x,y,z);
    for(let i=0;i<3;i++){const a=ran()*TAU,d=.2+ran()*.4,s=.07+ran()*.07;put(st,tetra(s),pick(ran,[C.basalt,C.void]),x+Math.cos(a)*d,y+.2+s*.3,z+Math.sin(a)*d,ran()*3,ran()*3,0);}
    return;
  }
  if(ch==='k'){   // 冷却熔壳（不流动）：薄薄一层熔岩上压着裂开的黑壳。
    put(st,hexG(.97,.09),LAVA[(c.q+c.r*2+40)%4],x,y,z);crust(st,c,cellPoly(uniform(BANK)),y+.09,ran);return;
  }
  if(ch==='h'||ch==='H'){   // 高台：多垫几层，顶面逐级变浅。
    lay(C.ink,.15,.97);lay(C.basalt,.09,.985);
    if(ch==='h'){lay(C.ash,.25,.955,.012);}
    else{lay(C.coal,.25,.955);lay(C.basalt,.09,.97);lay(C.ashHi,.26,.93,.012);}
    if(ran()<.3)put(st,hexPrism(.1+ran()*.08,.006,0),C.pumice,x+(ran()-.5)*.7,y+.002,z+(ran()-.5)*.7).castShadow=false;
    return;
  }
  lay(ran()<.72?C.coal:C.ink,.15+(ran()-.5)*.02,.97,.012);c.top=y;
  if(ch==='c'){   // 掩体：半人高的矮石柱丛，不占满格。
    put(st,hexPrism(.36,.62,.03,Math.PI/6),C.ink,x-.14,y,z+.05);put(st,hexPrism(.27,.42,.02),C.coal,x+.28,y,z-.13);put(st,hexPrism(.19,.24,.02),C.basalt,x+.04,y,z+.36);
    put(st,hexPrism(.28,.04,0,Math.PI/6),C.ash,x-.14,y+.62,z+.05);
  }else if(ch==='v'){   // 喷气孔：一只矮的六棱锥台，口里是黑的。
    put(st,cyl(.11,.28,.26,6),C.ash,x,y+.13,z);put(st,hexPrism(.095,.02,0),C.void,x,y+.25,z).castShadow=false;
    for(let i=0;i<4;i++){const a=ran()*TAU,d=.34+ran()*.2,s=.05+ran()*.05;put(st,tetra(s),C.pumice,x+Math.cos(a)*d,y+s*.3,z+Math.sin(a)*d,ran()*3,ran()*3,0);}
  }else{
    if(c.hot&&ran()<.4)crack(st,c,y,ran,LAVA[(c.q+c.r+40)%4]);
    else if(ran()<.2)put(st,hexPrism(.1+ran()*.1,.006,0,ran()),C.ash,x+(ran()-.5)*.8,y+.002,z+(ran()-.5)*.8).castShadow=false;
    else if(ran()<.14){const s=.06+ran()*.06;put(st,tetra(s),C.basalt,x+(ran()-.5)*.9,y+s*.3,z+(ran()-.5)*.9,ran()*3,ran()*3,0);}
    else if(ran()<.12)put(st,wedge(.18+ran()*.08,.045+ran()*.025,.5+ran()*.3),C.ash,x+(ran()-.5)*.5,y,z+(ran()-.5)*.4,0,Math.atan2(WIND[0],WIND[1])+(ran()-.5)*.2,0);   // 顺风堆起的一道灰脊
  }
}

/** 山脚 / 山坡上的整格石柱：柱身由底到顶渐亮，顶上一块收边的柱帽；柱帽的石色跟着海拔走，与山体折面的分层设色一致。 */
const capTone=top=>top<1?C.ink:top<2.2?C.coal:top<4.2?C.ash:top<6.6?C.ashHi:top<9.5?C.pumice:C.pale;
const bodyTone=top=>top<2.2?C.basalt:top<4.2?C.ink:top<6.6?C.coal:C.ash;
function buildColumn(st,c){
  const ran=seeded(cellSeed(c.q,c.r,5)),{x,z,top}=c;
  if(c.zone==='fringe'){put(st,prism(fullPoly,Math.max(.02,top),0),ran()<.5?C.void:C.basalt,x,0,z);return;}
  const capH=c.kind==='talus'?.08:.16;
  put(st,grad(prism(fullPoly,top-capH,0),.42,1),bodyTone(top),x,0,z);
  put(st,prism(cellPoly(uniform(AP*.955-.02)),capH,.02),ran()<.3?capTone(top+1.4):capTone(top),x,top-capH,z);
  if(top>1.3&&ran()<(c.cheek?.2:.12)){   // 偶尔在柱顶再立一截细柱
    const a=ran()*TAU,h=.3+ran()*.6;put(st,hexPrism(.5,h,.02,ran()),bodyTone(top+2.4),x+Math.cos(a)*.22,top,z+Math.sin(a)*.22);put(st,hexPrism(.38,.05,0),capTone(top+2.4),x+Math.cos(a)*.22,top+h,z+Math.sin(a)*.22);c.peak=top+h;}
  if(c.hotCol&&ran()<.5)put(st,hexPrism(.3,.012,0,ran()),LAVA[(c.q+c.r+40)%4],x,top+.002,z).castShadow=false;
}

/** 液面格：共用边推到格界（无缝）；朝陆地的边收进去立岸沿；朝更低液面的边挂一道跌落面。 */
function buildLiquid(st,f,c){
  const L=c.liq,ran=seeded(cellSeed(c.q,c.r,9)),{x,z}=c,full=c.zone!=='board',outer=full?AP*.9995:BANK,bw=full?.16:.13,yb=L.level-.04;
  const cls=[],bedD=[],plateD=[],innerD=[];
  for(let k=0;k<6;k++){const n=f.nb(c,k);let t;
    if(L.spill===k)t='fall';
    else if(L.open?.includes(k))t='open';
    else if(n?.liq&&n.liq.kind===L.kind){const dl=n.liq.level-L.level;t=Math.abs(dl)<.02?'open':dl<0?'fall':'under';}
    else if(n&&!n.liq&&n.full&&n.top>=L.level+.04)t='wall';
    else t='shore';
    cls.push(t);bedD.push(t==='shore'?outer:t==='fall'?AP-.05:AP);plateD.push(t==='shore'?outer-.012:AP);innerD.push(t==='shore'?outer-bw:t==='fall'?AP-.05:AP);}
  const lava=L.kind==='lava',mat=lava?LAVA[L.band%4]:[C.shallow,C.midw,C.deep,C.abyss][L.depth];L.tone=mat;
  if(full)put(st,grad(prism(cellPoly(bedD),yb,0),.5,1),C.basalt,x,0,z);
  else{put(st,prism(cellPoly(bedD),.09,0),C.void,x,0,z);put(st,prism(cellPoly(bedD),yb-.09,0),lava?C.basalt:C.ink,x,.09,z);}
  put(st,prism(cellPoly(plateD),.04,0),mat,x,yb,z).castShadow=false;
  // 垫片：比液面板低 2cm、在共用边上多伸 3cm。相邻两块板之间即使有发丝缝，缝里露出的也是同色。
  put(st,prism(cellPoly(plateD.map((d,k)=>cls[k]==='open'?AP+.03:d)),.02,0),mat,x,yb,z).castShadow=false;
  const PO=cellPoly(bedD),PI=cellPoly(innerD),bankTop=full?L.level+.11:Math.max(GT,L.level+.06),bankMat=full?C.coal:lava?C.coal:C.ash;
  for(let k=0;k<6;k++){const a=(k+5)%6;
    if(cls[k]==='shore')put(st,prism([PO[a],PO[k],PI[k],PI[a]],bankTop-yb,0),bankMat,x,yb,z);
    else if(cls[k]==='fall'){const n=f.nb(c,k),low=n?.liq?n.liq.level-.03:0,dA=bedD.slice();dA[k]=AP;
      // 跌落面：落差大的劈成三条竖带，各用相位不同的熔岩平涂，明暗此起彼伏，像一幅垂下来的帘子。
      const [o0,o1,i1,i0]=edgeStrip(dA,bedD,k),ns=yb-low>.5?3:1,L2=(p,q,u)=>[lerp(p[0],q[0],u),lerp(p[1],q[1],u)];
      for(let s=0;s<ns;s++)put(st,prism([L2(o0,o1,s/ns),L2(o0,o1,(s+1)/ns),L2(i0,i1,(s+1)/ns),L2(i0,i1,s/ns)],yb-low,0),ns>1?LAVA[(L.band+s+1)%4]:mat,x,low,z);
      (c.falls||(c.falls=[])).push({k,top:yb,low:low+.03});}}
  if(L.crust)crust(st,c,PI,L.level,ran,.07,[C.ink,C.coal,C.ink]);   // 熔壳桥：与地面同色、略高出地面，一看就能走
  if(lava){   // 冷边：熔岩贴着岸和石壁的一圈颜色更暗（先凉下来的地方），河心才是亮的。
    const PJ=cellPoly(innerD.map((d,k)=>cls[k]==='shore'||cls[k]==='wall'?d-.1:d));
    for(let k=0;k<6;k++)if(cls[k]==='shore'||cls[k]==='wall'){const a=(k+5)%6;put(st,prism([PI[a],PI[k],PJ[k],PJ[a]],.004,0),C.chill,x,L.level-.001,z).castShadow=false;}
  }else{
    c.shore=cls.map((t,k)=>t==='shore'?k:-1).filter(k=>k>=0);
    if(!L.deep){   // 浅水：看得见水下的石头，几块还露出水面。
      for(let i=0;i<3;i++){const a=ran()*TAU,d=.12+ran()*.4;put(st,hexPrism(.1+ran()*.12,.004,0,ran()),C.wet,x+Math.cos(a)*d,L.level+.001,z+Math.sin(a)*d).castShadow=false;}
      if(ran()<.5){const a=ran()*TAU,d=.15+ran()*.3;put(st,hexPrism(.08+ran()*.07,.09,.01,ran()),pick(ran,[C.coal,C.ink]),x+Math.cos(a)*d,L.level-.04,z+Math.sin(a)*d);}
      if(ran()<.16){   // 偶尔有一丛矮石柱立在水里
        const a=ran()*TAU;[[.2,.36,0,0],[.15,.22,.3,.6],[.11,.13,.3,-2.2]].forEach(([r,h,d,da],i)=>{const px=x+Math.cos(a+da)*d,pz=z+Math.sin(a+da)*d;
          put(st,hexPrism(r,h,.015,i*.5),i?C.ink:C.coal,px,L.level-.04,pz);if(!i)put(st,hexPrism(r*.74,.03,0),C.ash,px,L.level-.04+h,pz);});}}
  }
  c.top=L.crust?GT:L.level;
}

// ------------------------------------------------------------------ 动态 ---
function pathOf(points){
  const seg=[];let L=0;for(let i=1;i<points.length;i++){const [x0,z0]=points[i-1],[x1,z1]=points[i],d=Math.hypot(x1-x0,z1-z0);seg.push({x0,z0,dx:(x1-x0)/d,dz:(z1-z0)/d,d,s:L});L+=d;}
  const raw=s=>{s=Math.min(L-1e-4,Math.max(0,s));let g=seg[seg.length-1];for(const e of seg)if(s<e.s+e.d){g=e;break;}const u=s-g.s;return [g.x0+g.dx*u,g.z0+g.dz*u];};
  return {L,at(s){const a=raw(s-.35),b=raw(s+.35),d=Math.hypot(b[0]-a[0],b[1]-a[1])||1;return [(a[0]+b[0])/2,(a[1]+b[1])/2,(b[0]-a[0])/d,(b[1]-a[1])/d];}};
}
/** 顺着一条路径漂的熔壳板块与亮橙短条；两端缩小到零，像从上游冒出来、到下游沉下去。 */
function flow(dyn,path,ran,{plates,streaks,y,lat,v,size=1}){
  const items=[];
  for(let i=0;i<plates;i++){const m=put(dyn,prism(irregular(ran,5+Math.floor(ran()*2),(.08+ran()*.12)*size),.022,0),ran()<.6?C.void:C.basalt,0,y,0);m.castShadow=false;
    items.push({m,s0:ran()*path.L,lat:(ran()-.5)*2*lat,spin:(ran()-.5)*.22,ph:ran()*TAU,v:v*(.8+ran()*.4),plate:true});}
  for(let i=0;i<streaks;i++){const m=put(dyn,box(.2+ran()*.14,.012,.03),C.hot,0,y,0);m.castShadow=false;
    items.push({m,s0:ran()*path.L,lat:(ran()-.5)*1.6*lat,v:v*(1.5+ran()*.5)});}
  return t=>{for(const it of items){const s=(it.s0+it.v*t)%path.L,[px,pz,dx,dz]=path.at(s),e=smooth(0,.7,s)*smooth(0,.7,path.L-s);
    it.m.position.set(px-dz*it.lat,y+(it.plate?0:.004),pz+dx*it.lat);it.m.rotation.y=it.plate?it.ph+it.spin*t:Math.atan2(-dz,dx);it.m.scale.setScalar(Math.max(.001,e));}};
}

/** opt 供别的场景复用这张图：grow(f) 换掉山脚石柱的生成，terrain(f,st) 换掉山体，extra(ctx) 在合并静态网格前追加内容。 */
function build(scene,opt={}){
  const f=layout();(opt.grow||grow)(f);
  const root=new THREE.Group(),st=new THREE.Group(),dyn=new THREE.Group(),ticks=[],ran=seeded(20261113);
  scene.add(root);
  // 靠近熔岩的地面才会有熔岩裂缝；靠近熔岩的石柱顶上偶尔有一小片熔岩。
  for(const c of f.all())if(c.liq?.kind==='lava')for(let k=0;k<6;k++){const n=f.nb(c,k);if(n&&!n.liq){if(n.zone==='board')n.hot=true;else if(n.top<c.liq.level+1.2)n.hotCol=true;}}
  (opt.terrain||buildTerrain)(f,st);
  for(const c of f.all()){if(c.liq)buildLiquid(st,f,c);else if(c.zone==='board')buildLand(st,c);else buildColumn(st,c);}
  // —— 口内熔岩湖：四圈同心的不规则多边形，各用一块“会呼吸”的平涂，亮带由中心向外一圈圈传开。缺口一侧收在出水口三格之内。
  const UP=[CX-2.4,CZ-2.2];                                                    // 涌口：熔岩从这里翻上来
  const rim=Array.from({length:22},(_,i)=>{const th=TAU*i/22+.07,a=Math.abs(Math.atan2(Math.sin(th),Math.cos(th))),far=RL+.9+(seeded(i+3)()-.5)*.3,
    r=lerp((LIPZ-CZ)/Math.cos(Math.min(a,.34)),far,smooth(.3,.4,a));return [CX+Math.sin(th)*r-UP[0],CZ+Math.cos(th)*r-UP[1]];});
  const rimAt=s=>{const i=Math.floor(s)%22,u=s-Math.floor(s),a=rim[i],b=rim[(i+1)%22];return [lerp(a[0],b[0],u),lerp(a[1],b[1],u)];};
  put(st,prism(rim,.05,0),LAVA[3],UP[0],LAKE-.062,UP[1]).castShadow=false;
  [[.74,2,11,.16],[.47,1,9,.2],[.22,0,7,.22]].forEach(([k,mi,n,j],i)=>{const jr=seeded(40+i),poly=Array.from({length:n},(_,q)=>{const [x,z]=rimAt(22*q/n+jr()*1.2),s=k*(1+(jr()-.5)*2*j);return [x*s,z*s];});
    put(st,prism(poly,.05,0),LAVA[mi],UP[0],LAKE-.062+.004*(i+1),UP[1]).castShadow=false;});
  // 河口：流出棋盘的熔岩在地面上摊成一滩，压着几块冷壳。
  const mouth=f.off(18,13),[mx,mz]=[mouth.x+1.9,mouth.z+.95];
  put(st,prism(irregular(seeded(77),8,1.55,.2),.016,0),LAVA[0],mx,0,mz).castShadow=false;
  for(let i=0;i<5;i++){const a=ran()*TAU,d=.3+ran()*.9;put(st,prism(irregular(ran,5,.14+ran()*.16),.03,0),C.void,mx+Math.cos(a)*d,.016,mz+Math.sin(a)*d);}
  // 棋子（B7）
  const tags=[],boss=f.off(12,4),hero=f.off(3,6),pieces=[];
  for(const [arch,side,col,row] of UNITS){const c=f.off(col,row),p=createPiece('B7',arch,side),tgt=side==='party'?boss:hero;
    p.position.set(c.x,c.top,c.z);p.rotation.y=Math.atan2(tgt.x-c.x,tgt.z-c.z);st.add(p);pieces.push(p);}
  opt.extra?.({f,st,dyn,ticks,tags,ran});
  const merged=mergeStatic(st),frame=new THREE.Box3();root.add(merged,dyn);
  // 取景：棋盘 + 镜湖 + 火山口本体（口沿一圈）。外坡、烟和灰不参与。
  for(const c of f.all()){if(c.zone!=='board'&&c.liq?.kind!=='water')continue;
    frame.expandByPoint(new THREE.Vector3(c.x-S,0,c.z-AP)).expandByPoint(new THREE.Vector3(c.x+S,c.peak||c.top||0,c.z+AP));}
  frame.expandByPoint(new THREE.Vector3(CX-18,0,CZ-18)).expandByPoint(new THREE.Vector3(CX+18,18,CZ+10));
  const board=new THREE.Box3();for(const c of f.all())if(c.zone==='board')board.expandByPoint(new THREE.Vector3(c.x,0,c.z));
  // —— 熔岩明暗：亮带顺流而下（口内则由涌口向四周传开）——
  ticks.push(t=>LAVA.forEach((m,i)=>m.color.copy(LAVA_LO).lerp(LAVA_HI,.5+.5*Math.sin(t*.5-i*Math.PI/2))));
  // —— 河道：熔壳顺流漂移 ——
  const pts=list=>list.map(([col,row])=>{const c=f.off(col,row);return [c.x,c.z];});
  const mid=(a,b)=>[(a.x+b.x)/2,(a.z+b.z)/2];
  ticks.push(flow(dyn,pathOf([mid(f.off(7,-1),f.off(7,0)),...pts(RIVER),mid(f.off(16,12),f.off(17,12))]),ran,{plates:36,streaks:16,y:.262,lat:.36,v:.16}));
  ticks.push(flow(dyn,pathOf(pts(BRANCH)),ran,{plates:10,streaks:5,y:.262,lat:.32,v:.11}));
  for(const [col,row] of POOL){const c=f.off(col,row),m=put(dyn,prism(irregular(ran,6,.3),.024,0),C.void,c.x,.262,c.z),ph=ran()*TAU;m.castShadow=false;
    ticks.push(t=>{m.position.set(c.x+Math.cos(t*.07+ph)*.18,.262,c.z+Math.sin(t*.07+ph)*.18);m.rotation.y=t*.05+ph;});}
  // —— 跌落：台面上的板块滑向下一级；跌落面上有亮条往下淌、碎壳往下掉。落差越大越多 ——
  for(const c of f.all()){if(!c.falls)continue;
    for(const fl of c.falls){const [nx,nz]=edgeNormal(fl.k),ex=c.x+nx*AP,ez=c.z+nz*AP,drop=fl.top-fl.low,ry=Math.atan2(nx,nz);
      if(c.liq.level>.3){const up=pathOf([[c.x-nx*AP*.9,c.z-nz*AP*.9],[c.x,c.z],[ex,ez]]);ticks.push(flow(dyn,up,ran,{plates:3,streaks:2,y:c.liq.level+.004,lat:.3,v:.2}));}
      if(drop<.25)continue;
      for(let i=0,n=3+Math.floor(drop*3);i<n;i++){const hot=i%3===2,m=put(dyn,hot?box(.05,.2+ran()*.16,.014):box(.07+ran()*.07,.05+ran()*.06,.03),hot?C.hot:ran()<.5?C.void:C.basalt,0,0,0,0,ry,0),o=(ran()-.5)*.9,y0=ran()*drop,v=(hot?.5:.3)+ran()*.14;m.castShadow=false;
        ticks.push(t=>{const d=(y0+v*t)%drop,e=smooth(0,.14,d)*smooth(0,.14,drop-d);m.position.set(ex+nx*.016-nz*o,fl.top-d,ez+nz*.016+nx*o);m.scale.set(1,Math.max(.001,e),1);});}
      if(drop>.7)for(let i=0;i<3;i++){   // 落点溅起的小块
        const m=put(dyn,tetra(.05+ran()*.03),C.hot,0,0,0),o=(ran()-.5)*.8,ph=ran()*3,P=1.5+ran();m.castShadow=false;
        ticks.push(t=>{const u=((t+ph)/P)%1,h=4*u*(1-u)*(.3+drop*.12);m.position.set(ex+nx*(.1+u*.45)-nz*o,fl.low+h,ez+nz*(.1+u*.45)+nx*o);m.rotation.set(t*3+ph,ph,t*2);m.scale.setScalar(Math.max(.001,1-u*.7));});}}}
  // —— 口内熔岩湖：冷壳板块从涌口漂向四周，贴近岸壁时沉下去；涌口处熔岩翻涌、抛起碎块 ——
  for(let i=0;i<120;i++){const big=i%3===0,m=put(dyn,prism(irregular(ran,5+i%3,(big?1.0:.4)+ran()*(big?.8:.4),.3),.03,0),ran()<.65?C.void:C.basalt,0,LAKE,0),s=ran()*22,u0=ran(),sp=(ran()-.5)*.12,v=.009+ran()*.006,[rx,rz]=rimAt(s),y=LAKE-.004+i*.0004;m.castShadow=false;
    ticks.push(t=>{const u=(u0+t*v)%1,k=.06+.92*Math.sqrt(u);m.position.set(UP[0]+rx*k,y,UP[1]+rz*k);m.rotation.y=s+sp*t;m.scale.setScalar(Math.max(.001,smooth(0,.45,u)*smooth(1,.86,u)));});}
  for(let i=0;i<14;i++){const s=ran()*22,[rx,rz]=rimAt(s),L=Math.hypot(rx,rz),m=put(dyn,box(.5+ran()*.5,.012,.05),C.hot,0,0,0,0,Math.atan2(-rz,rx),0),u0=ran(),v=.03+ran()*.02;m.castShadow=false;
    ticks.push(t=>{const u=(u0+t*v)%1,k=(.3+u*2.6)/L;m.position.set(UP[0]+rx*k,LAKE+.012,UP[1]+rz*k);m.scale.set(Math.max(.001,Math.sin(Math.PI*u)),1,1);});}
  const bulge=put(dyn,prism(irregular(seeded(9),7,.75,.12),.05,0),C.hot,UP[0],LAKE-.03,UP[1]);bulge.castShadow=false;
  ticks.push(t=>{const k=.8+.2*Math.sin(t*1.3)+.1*Math.sin(t*2.9);bulge.scale.set(k,1,k);bulge.rotation.y=t*.1;});
  for(let i=0;i<12;i++){const m=put(dyn,i%3?tetra(.08+ran()*.07):octa(.1),i%4?C.hot:C.void,0,0,0),a=ran()*TAU,d=.25+ran()*1.25,H=1.1+ran()*2.2,P=2+ran()*1.6,ph=ran()*P;m.castShadow=false;
    ticks.push(t=>{const u=((t+ph)/P)%1;m.position.set(UP[0]+Math.cos(a)*d*u,LAKE+4*u*(1-u)*H,UP[1]+Math.sin(a)*d*u);m.rotation.set(t*2.2+ph,ph,t*1.7);m.scale.setScalar(Math.max(.001,smooth(0,.08,u)*(1-.5*u)));});}
  // —— 烟柱：一团团多面体从涌口升起，随风斜向一侧，越高越浅、越大 ——
  const c0=new THREE.Color(0x2b2e31),c1=new THREE.Color(0xb4b9bb),N=24;
  for(let i=0;i<N;i++){const g=new THREE.Group(),mat=ownStone(0x2b2e31,.72),sp=(ran()-.5)*.2,wb=ran()*TAU;dyn.add(g);
    for(let k=0;k<4;k++){const m=put(g,dodeca(k?.5+ran()*.3:1),mat,k?(ran()-.5)*1.5:0,k?(ran()-.5)*1.0:0,k?(ran()-.5)*1.5:0,ran()*3,ran()*3,0);m.castShadow=false;m.receiveShadow=false;}
    ticks.push(t=>{const u=(i/N+t/52)%1,rise=19*Math.pow(u,.8),drift=22*Math.pow(u,1.45),s=(.6+4.4*u)*smooth(0,.05,u)*smooth(1,.7,u);
      g.position.set(UP[0]+WIND[0]*drift+Math.sin(t*.2+wb)*.5*u,LAKE+.5+rise,UP[1]+WIND[1]*drift+Math.cos(t*.17+wb)*.5*u);g.rotation.y=wb+sp*t;g.scale.setScalar(Math.max(.001,s));mat.color.copy(c0).lerp(c1,Math.pow(u,.7));});}
  // —— 风：灰烬贴着地形横穿全场；口沿上被风刮起的灰一缕缕飘向下风；火星从涌口被吹出一段 ——
  const ctr=board.getCenter(new THREE.Vector3()),W=46,B=17;
  for(let i=0;i<90;i++){const m=put(dyn,tetra(.03+ran()*.04),pick(ran,[C.ash,C.pumice,C.pumice,C.void]),0,0,0),a0=ran()*W,b=(ran()-.5)*2*B,y0=.7+ran()*4.6,v=.6+ran()*.7,fq=.4+ran()*.5,ph=ran()*TAU;m.castShadow=false;m.receiveShadow=false;
    ticks.push(t=>{const a=((a0+v*t)%W)-W/2;m.position.set(ctr.x+WIND[0]*a+PERP[0]*b,y0+Math.sin(t*fq+ph)*.25,ctr.z+WIND[1]*a+PERP[1]*b);m.rotation.set(t*fq*2+ph,ph,t*fq*1.3);});}
  // 阵风：贴着棋盘掠过的一道道浅色细条，出现、拉长、消失，静帧里也看得出风向。
  for(let i=0;i<30;i++){const m=put(dyn,box(.5+ran()*.6,.01,.028),pick(ran,[C.pumice,C.pale,C.ashHi]),0,0,0,0,Math.atan2(-WIND[1],WIND[0]),0),b=(ran()-.5)*26,y0=.6+ran()*1.5,P=2.6+ran()*2.6,ph=ran()*P;m.castShadow=false;m.receiveShadow=false;
    ticks.push(t=>{const k=Math.floor((t+ph)/P),u=(t+ph)/P-k,j=seeded(i*97+k*31+7),a=(j()-.5)*30+u*3.2,bb=b+(j()-.5)*5;
      m.position.set(ctr.x+WIND[0]*a+PERP[0]*bb,y0+Math.sin(u*Math.PI)*.12,ctr.z+WIND[1]*a+PERP[1]*bb);m.scale.set(Math.max(.001,Math.sin(Math.PI*u)),1,1);});}
  for(let i=0;i<70;i++){const th=1.2+ran()*3.9,[rr,hh]=crestOf(th),x0=CX+Math.sin(th)*rr,z0=CZ+Math.cos(th)*rr,y0=hh+.15,m=put(dyn,tetra(.05+ran()*.06),pick(ran,[C.pale,C.pumice,C.ashHi]),0,0,0),u0=ran(),v=.07+ran()*.05,len=4+ran()*5,ph=ran()*TAU;m.castShadow=false;m.receiveShadow=false;
    ticks.push(t=>{const u=(u0+t*v)%1;m.position.set(x0+WIND[0]*u*len,y0+Math.sin(u*Math.PI)*.9-u*u*1.6,z0+WIND[1]*u*len);m.rotation.set(t+ph,ph,t*.8);m.scale.setScalar(Math.max(.001,smooth(0,.12,u)*smooth(1,.5,u)));});}
  for(let i=0;i<16;i++){const m=put(dyn,box(.07,.02,.07),C.hot,0,0,0),u0=ran(),b=(ran()-.5)*4,ph=ran()*TAU;m.castShadow=false;m.receiveShadow=false;
    ticks.push(t=>{const u=(u0+t*.05)%1;m.position.set(UP[0]+WIND[0]*u*13+PERP[0]*b*(.3+u),LAKE+.8+u*5+Math.sin(t*.9+ph)*.2,UP[1]+WIND[1]*u*13+PERP[1]*b*(.3+u));m.rotation.set(t+ph,ph,t*.7);m.scale.setScalar(Math.max(.001,smooth(0,.1,u)*(1-u)));});}
  // —— 蒸汽：喷气孔，以及熔岩撞上湖水的地方 ——
  const steamAt=(x,y,z,n=3,h=1.4,k=1)=>{for(let i=0;i<n;i++){const m=put(dyn,i%2?octa(1):dodeca(1),C.steam,x,y,z,ran()*3,ran()*3,0),ph=ran(),ox=(ran()-.5)*.3,oz=(ran()-.5)*.3;m.castShadow=false;m.receiveShadow=false;
    ticks.push(t=>{const u=(i/n+ph*.3+t/6)%1,s=(.06+.2*u)*k*smooth(0,.1,u)*smooth(1,.55,u);m.position.set(x+ox+WIND[0]*u*.7*k,y+u*h,z+oz+WIND[1]*u*.7*k);m.rotation.y=t*.3+ph*6;m.scale.setScalar(Math.max(.001,s));});}};
  for(const c of f.all()){if(c.ch==='v')steamAt(c.x,GT+.28,c.z,3,1.5);
    if(c.ch==='k')for(let k=0;k<6;k++){const n=f.nb(c,k);if(n?.liq?.kind==='water'){const [nx,nz]=edgeNormal(k);steamAt(c.x+nx*AP*.8,GT,c.z+nz*AP*.8,3,1.6,1.15);}}}
  // —— 镜湖：六边涟漪一圈圈荡开；浪纹垂直于风向、顺风一拨拨推过去；岸边一道白沫贴着岸沿一进一退 ——
  const water=f.all().filter(c=>c.liq?.kind==='water'),foam=new THREE.Color(0xf5f8f9),ringG=prism(hexPts(1,Math.PI/6),.005,0,hexPts(.9,Math.PI/6));
  for(let i=0;i<22;i++){const mat=ownStone(0xf5f8f9,.55),m=put(dyn,ringG,mat,0,0,0),off=ran()*5,P=4.2+ran()*1.4;m.castShadow=false;
    ticks.push(t=>{const k=Math.floor((t+off)/P),u=(t+off)/P-k,c=water[(i*7+k*13)%water.length],j=seeded(i*131+k*17+1),r=.1+u*.52;
      m.position.set(c.x+(j()-.5)*.3,c.liq.level+.003,c.z+(j()-.5)*.3);m.scale.set(r,1,r);mat.color.copy(foam).lerp(c.liq.tone.color,smooth(.1,1,u));});}
  for(const c of water){const j=seeded(cellSeed(c.q,c.r,21));
    if(j()<.5)for(const o of [-.22,.2]){const m=put(dyn,box(.3+j()*.3,.008,.03),C.foam,c.x,c.liq.level+.004,c.z,0,Math.atan2(-PERP[1],PERP[0]),0),bx=c.x+WIND[0]*o+PERP[0]*(j()-.5)*.3,bz=c.z+WIND[1]*o+PERP[1]*(j()-.5)*.3,ph=(bx*WIND[0]+bz*WIND[1])*.9;m.castShadow=false;
      ticks.push(t=>{const d=Math.sin(t*.6-ph)*.11;m.position.set(bx+WIND[0]*d,c.liq.level+.004,bz+WIND[1]*d);m.scale.x=.75+.25*Math.cos(t*.6-ph);});}
    for(const k of c.shore||[]){if(j()<.35)continue;const [nx,nz]=edgeNormal(k),d0=(c.zone==='board'?BANK-.13:AP-.16)-.05,ph=j()*TAU,m=put(dyn,box(.62+j()*.2,.008,.035),C.foam,0,c.liq.level+.004,0,0,Math.atan2(nx,nz),0);m.castShadow=false;
      ticks.push(t=>{const d=d0-.035-.035*Math.sin(t*.8+ph);m.position.set(c.x+nx*d,c.liq.level+.004,c.z+nz*d);m.scale.x=.82+.18*Math.sin(t*.8+ph);});}}
  // 标注
  const at=(c,dy=.12)=>new THREE.Vector3(c.x,(c.peak||c.top)+dy,c.z),T=(text,col,row,dy)=>tags.push({text,at:at(f.off(col,row),dy)});
  const [bkR,bkH]=crestOf(Math.PI),[amR]=crestOf(-.55),amX=CX-Math.sin(.55)*(amR+6),amZ=CZ+Math.cos(.55)*(amR+6);
  tags.push({text:'火山口 · 不可进入',at:new THREE.Vector3(CX,bkH+.4,CZ-bkR)},{text:'熔岩湖',at:new THREE.Vector3(CX+3,LAKE+.2,CZ+1)},{text:'山臂 · 不可进入',at:new THREE.Vector3(amX,rawH(amX,amZ)+.3,amZ)});
  T('熔岩瀑',7,-4,.5);T('熔岩河',12,7);T('熔壳桥',9,4);T('冷却熔壳',4,8);T('浅水',1,8);T('深水',2,10);T('高台',14,1);T('石柱墙',3,4);T('崎岖',7,4);T('掩体',8,7);T('喷气孔',4,1,.4);
  return {root,box:frame,tags,f,tick:t=>{for(const fn of ticks)fn(t);}};
}
export {C,LAVA,WARM,ROCK,tone,rawH,crestOf,cheeks,build,CX,CZ,RL,LAKE,GT};

SCENES.S2={title:'破火山口 · 镜湖',bg:0x45484b,az:.46,el:.55,fit:.8,light:{ambient:.66,key:3.4,rim:1.6,floor:0x3d3634},build,
  shots:[['全景',{az:.46,el:.55,zoom:1}],['战场',{az:.5,el:.74,zoom:2.5,at:[11.3,9.6]}],['熔岩瀑',{az:.3,el:.5,zoom:3.6,at:[9.9,-5,2.6]}],['口内',{az:.2,el:.8,zoom:2.1,at:[CX,CZ,LAKE]}],
    ['熔岩河',{az:.62,el:.6,zoom:5,at:[12.6,7.4]}],['镜湖浅滩',{az:.9,el:.56,zoom:4.6,at:[2.4,15.6]}]],
  note:'S1 放大成一座真正的山：口沿直径约 27、背面高 15，朝棋盘塌出一道缺口，两条山臂把棋盘抱在怀里。山体是按海拔分层设色的低多边形折面；棋盘的六边格顺着山脚一圈圈垫高成玄武岩柱（不可进入），越往上越稀，最后让位给折面。口内熔岩湖从缺口呈马蹄形三面跌落，逐级落到棋盘汇成熔岩河，支流在镜湖边冷却成壳。动态只有位置 / 大小 / 颜色的缓慢变化：熔岩明暗顺流传递、冷壳漂移、涌口翻涌、熔岩瀑淌落、烟柱与灰烬随风、口沿扬灰、湖面涟漪风纹与岸边白沫、蒸汽。'};
