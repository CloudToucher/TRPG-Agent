import * as THREE from 'three';
import { M, stone, ownStone, prism, hexPrism, hexPts, box, cyl, octa, tetra, dodeca, wedge, grad, put, seeded, HEX_R as R, HEX_S as S } from './style-lab.kit.js';
import { SCENES, SQ3, AP, DIRS, cellXZ, offToAxial, hexDist, uniform, cellSeed, cellPoly, edgeStrip, edgeNormal, shrink, HexField, mergeStatic } from './style-lab.scene.kit.js';
import { createPiece } from './style-lab.pieces.js';
import './style-lab.pieces.sanctuary.js';   // B7 圣所骑士

// ============================================================================
// STYLE LAB · S1 — 火山镜湖
// 火山口不是摆在地图外面的布景，而是棋盘本身长出去的一部分：同一套六边格，
// 只是那些格子是不可进入的玄武岩柱，一圈圈垫高成口沿；口内是熔岩湖，从朝向棋盘的
// 缺口一级级跌落，汇成横穿战场的熔岩河（相邻熔岩格贴边无缝），一条支流在镜湖边冷却成壳。
// 动态都只做“位置 / 大小 / 颜色”的缓慢变化，没有发光、没有透明：
//   熔岩明暗顺流传递 · 熔壳板块顺流漂移 · 口内对流板块 · 烟柱随风 · 灰烬与火星随风 · 湖面涟漪与风纹 · 蒸汽
// ============================================================================

const TAU=Math.PI*2, GT=.31;                 // GT：普通地面顶高
const BANK=.97*R*SQ3/2;                      // 普通地块侧壁所在的边距（与 A3 顶层同宽，格间留缝）
const smooth=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
const pick=(ran,arr)=>arr[Math.min(arr.length-1,Math.floor(ran()*arr.length))];

// 石色：越高越浅（分层设色），熔岩与湖水是仅有的两种“颜色”。
const C={
  void:stone(0x191b1d,.62), basalt:stone(0x24272a,.7), ink:stone(0x2e3235,.7), coal:stone(0x3d4246,.68),
  ash:stone(0x5a6166,.7), ashHi:stone(0x737a7f,.7), pumice:stone(0x8d9397,.72),
  shallow:stone(0xc4dbe7,.5), deep:stone(0x8fb1c6,.5), wet:stone(0xa9c5d4,.55), foam:stone(0xf5f8f9,.55), steam:stone(0xe4e9eb,.6),
  hot:stone(0xf2793a,.58),
};
// 四块“会呼吸”的熔岩平涂：只改颜色明暗，相位沿流向错开，亮带顺流而下。
const LAVA=[0,1,2,3].map(()=>ownStone(0xa8432b,.6)), LAVA_LO=new THREE.Color(0x8a3520), LAVA_HI=new THREE.Color(0xe4622d);
const WIND=[Math.cos(-.36),Math.sin(-.36)], PERP=[-WIND[1],WIND[0]];   // 风向（x,z）

// 棋盘（列 × 行，奇数列下移半格）。^ 由火山口程序生成。
// . 地面  r 崎岖  h/H 高台  # 石柱墙  c 掩体  v 喷气孔  L 熔岩  K 熔壳桥（下面仍有熔岩流过）  k 冷却熔壳  w 浅水  W 深水
const MAP=[
  '^^^^^^r..hHH#h.',
  '^^^^^^r.chH#Hh.',
  '^^^^^^.v..hhh.r',
  '^^^^^r^Lr..c...',
  'rv^rr..rL....c.',
  '..r.##.LLK.r...',
  '.c...r.K..LLr..',
  '.r.c.kL...LLL.h',
  'wwwwwwkr.c..LLh',
  'wWWWww..##.r..L',
  'wWWWWwr..#..c..',
  'wwwwww..c..hh..',
];
const CRATER=[2,0], LAKE_LEVEL=2.6;                                   // 火山口中心（轴坐标）与口内熔岩面高度
const RIVER=[[7,3],[8,4],[8,5],[9,5],[10,6],[11,6],[12,7],[12,8],[13,8],[14,9]];   // 主河道（列,行），顺流
const BRANCH=[[8,5],[7,5],[7,6],[6,7]];                               // 流向镜湖的支流
const UNITS=[['gunner','party',3,6],['shield','party',4,6],['healer','party',2,6],
  ['warlock','enemy',10,1],['boss','enemy',11,4],['beast','enemy',9,4],['beast','enemy',12,5]];

// ------------------------------------------------------------------ 布局 ---
function layout(){
  const f=new HexField();
  MAP.forEach((line,row)=>[...line].forEach((ch,col)=>{if(ch===' '||ch==='^')return;const [q,r]=offToAxial(col,row);
    const c=f.set(q,r,{zone:'board',ch,col,row});
    if(ch==='L'||ch==='K')c.liq={kind:'lava',level:.25,crust:ch==='K'};
    else if(ch==='w'||ch==='W')c.liq={kind:'water',level:.24,deep:ch==='W'};
    else{c.top=ch==='h'?.65:ch==='H'?1.0:ch==='#'?1.0:GT;c.full=ch==='#';}}));
  // 火山口：按离中心的格距分圈。迎向棋盘（缺口）的一侧低，背面高，像一只朝观众张开的马蹄。
  const [CQ,CR]=CRATER,[ccx,ccz]=cellXZ(CQ,CR);
  for(let q=CQ-6;q<=CQ+6;q++)for(let r=CR-6;r<=CR+6;r++){
    const d=hexDist(q,r,CQ,CR);if(d>6||(d>=4&&f.has(q,r)))continue;
    const [x,z]=cellXZ(q,r),near=Math.cos(Math.atan2(z-ccz,x-ccx)-.6),j=seeded(cellSeed(q,r,7));
    if(d<=1){f.set(q,r,{zone:'crater',kind:'lake',liq:{kind:'lava',level:LAKE_LEVEL,band:d}});continue;}
    let top,kind;
    if(d===2){top=4.3-1.0*near+(j()-.5)*.44;kind='rim';}
    else if(d===3){top=2.75-.75*near+(j()-.5)*.44;kind='flank';}
    else if(d===4){top=1.45-.45*near+(j()-.5)*.4;kind='foot';}
    else if(d===5){if(j()>.8)continue;top=.7+(j()-.5)*.34;kind='talus';}
    else{if(j()>.5)continue;top=.26+(j()-.5)*.14;kind='talus';}
    f.set(q,r,{zone:'crater',kind,top,full:true,dist:d});
  }
  // 缺口与三级跌落：口沿一格降到湖面，往外两格逐级降低，最后落到棋盘上的河道。两侧各垫一块“颊石”拦住熔岩。
  [[4,0,LAKE_LEVEL],[5,0,1.75],[6,0,.95]].forEach(([q,r,level],i)=>f.set(q,r,{zone:'crater',kind:'cascade',liq:{kind:'lava',level,band:i+2}}));
  for(const [q,r] of [[4,1],[5,-1]])f.set(q,r,{zone:'crater',kind:'flank',top:3.06,full:true,dist:3});
  // 外沿：棋盘往外逐级下沉的残柱，越远越矮、越稀。
  const seen=new Set(f.all().map(c=>c.key));let ring=f.all().filter(c=>c.zone==='board');
  for(let d=1;d<=3;d++){const next=[];
    for(const c of ring)for(const [dq,dr] of DIRS){const q=c.q+dq,r=c.r+dr,k=q+','+r;if(seen.has(k))continue;seen.add(k);next.push({q,r});
      const j=seeded(cellSeed(q,r,11));if(j()<[0,1,.55,.12][d])f.set(q,r,{zone:'fringe',top:[0,.2,.12,.05][d]+(j()-.5)*.06,full:true,dist:d});}
    ring=next;}
  // 镜湖越过棋盘边继续铺开；主河道流出棋盘后再跌两级，在地面上摊成一滩。
  for(const [col,row] of [[-1,8],[-1,9],[-1,10],[-1,11],[-2,9],[-2,10],[0,12],[1,12],[2,12],[3,12],[4,12]]){const [q,r]=offToAxial(col,row);f.set(q,r,{zone:'fringe',liq:{kind:'water',level:.24,deep:false}});}
  [[15,9,.17],[16,10,.09]].forEach(([col,row,level],i)=>{const [q,r]=offToAxial(col,row);f.set(q,r,{zone:'fringe',liq:{kind:'lava',level,band:i+2,spill:i===1?0:-1}});});
  {const m=f.off(16,10);f.cells.delete((m.q+DIRS[0][0])+','+(m.r+DIRS[0][1]));}   // 河口正前方留空，给地面上的那一滩
  // 熔岩明暗的相位：沿流向依次 0→3 循环。
  RIVER.forEach(([col,row],i)=>{const c=f.off(col,row);if(c?.liq)c.liq.band=i+1;});
  BRANCH.forEach(([col,row],i)=>{const c=f.off(col,row);if(c?.liq&&c.liq.band===undefined)c.liq.band=i+3;});
  for(const c of f.all())if(c.liq?.kind==='lava'&&c.liq.band===undefined)c.liq.band=(c.q*3+c.r*5+60)%4;
  return f;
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
/** 按等高线分层的石柱：每 0.62 一层，层间一道内收的暗缝，像一层层叠起来的地形纸模；越往上石色越浅。 */
const BAND=.62, TONES=[C.basalt,C.ink,C.ink,C.coal,C.coal,C.ash,C.ash,C.ashHi,C.ashHi,C.pumice];
function strata(st,d,x,z,top,ran){
  const body=cellPoly(d),joint=cellPoly(d.map(v=>v-.035));let y=0,n=0;
  while(y<top-1e-3){let y1=(n+1)*BAND+(ran()-.5)*.05;if(top-y1<.16)y1=top;const last=y1>=top,h=y1-y;
    put(st,grad(prism(body,last?h:h-.05,0),.76,1),TONES[Math.min(n,TONES.length-1)],x,y,z);
    if(!last)put(st,prism(joint,.05,0),C.void,x,y1-.05,z);
    y=y1;n++;}
}
const capTone=top=>top<.9?C.coal:top<1.6?C.ash:top<2.8?C.ashHi:top<4?C.pumice:C.pale;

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
  if(ch==='r'){   // 崎岖：顶层碎成六块高低错落的楔形板，再压两三块熔渣——能走，但一眼看出不好走。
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

function buildColumn(st,c){   // 火山口 / 外沿的整格石柱：柱身由底到顶渐亮，顶上一块收边的柱帽。越高的圈越浅。
  const ran=seeded(cellSeed(c.q,c.r,5)),{x,z,top}=c;
  if(c.zone==='fringe'){put(st,prism(fullPoly,Math.max(.02,top),0),ran()<.5?C.void:C.basalt,x,0,z);return;}
  const capH=c.kind==='talus'?.08:.16,cap={rim:ran()<.35?C.ashHi:C.ash,flank:ran()<.3?C.ash:C.coal,foot:C.ink,talus:C.basalt}[c.kind];
  put(st,grad(prism(fullPoly,top-capH,0),.42,1),{rim:C.coal,flank:C.ink,foot:C.basalt,talus:C.basalt}[c.kind],x,0,z);
  put(st,prism(cellPoly(uniform(AP*.955-.02)),capH,.02),cap,x,top-capH,z);
  if(c.kind==='rim'&&ran()<.55){const a=ran()*TAU,h=.3+ran()*.55;put(st,hexPrism(.5,h,.02,ran()),C.coal,x+Math.cos(a)*.22,top,z+Math.sin(a)*.22);put(st,hexPrism(.38,.05,0),C.ashHi,x+Math.cos(a)*.22,top+h,z+Math.sin(a)*.22);c.peak=top+h;}
  if(c.kind==='flank'&&ran()<.2){put(st,hexPrism(.3,.012,0,ran()),LAVA[(c.q+c.r+40)%4],x,top+.002,z).castShadow=false;}
}

/** 液面格：共用边推到格界（无缝）；朝陆地的边收进去立岸沿；朝更低液面的边挂一道跌落面。 */
function buildLiquid(st,f,c){
  const L=c.liq,ran=seeded(cellSeed(c.q,c.r,9)),{x,z}=c,full=c.zone!=='board',outer=full?AP*.9995:BANK,bw=full?.16:.13,yb=L.level-.04;
  const cls=[],bedD=[],plateD=[],innerD=[];
  for(let k=0;k<6;k++){const n=f.nb(c,k);let t;
    if(L.spill===k)t='fall';
    else if(n?.liq&&n.liq.kind===L.kind){const dl=n.liq.level-L.level;t=Math.abs(dl)<.02?'open':dl<0?'fall':'under';}
    else if(n&&!n.liq&&n.full&&n.top>=L.level+.04)t='wall';
    else t='shore';
    cls.push(t);bedD.push(t==='shore'?outer:t==='fall'?AP-.05:AP);plateD.push(t==='shore'?outer-.012:AP);innerD.push(t==='shore'?outer-bw:t==='fall'?AP-.05:AP);}
  const lava=L.kind==='lava',mat=lava?LAVA[L.band%4]:L.deep?C.deep:C.shallow;
  if(full)put(st,grad(prism(cellPoly(bedD),yb,0),.5,1),C.basalt,x,0,z);
  else{put(st,prism(cellPoly(bedD),.09,0),C.void,x,0,z);put(st,prism(cellPoly(bedD),yb-.09,0),lava?C.basalt:C.ink,x,.09,z);}
  put(st,prism(cellPoly(plateD),.04,0),mat,x,yb,z).castShadow=false;
  // 垫片：比液面板低 2cm、在共用边上多伸 3cm。相邻两块板之间即使有发丝缝，缝里露出的也是同色，不是深色的底。
  put(st,prism(cellPoly(plateD.map((d,k)=>cls[k]==='open'?AP+.03:d)),.02,0),mat,x,yb,z).castShadow=false;
  const PO=cellPoly(bedD),PI=cellPoly(innerD),bankTop=full?L.level+.11:Math.max(GT,L.level+.06),bankMat=full?C.coal:lava?C.coal:C.ash;
  for(let k=0;k<6;k++){const a=(k+5)%6;
    if(cls[k]==='shore')put(st,prism([PO[a],PO[k],PI[k],PI[a]],bankTop-yb,0),bankMat,x,yb,z);
    else if(cls[k]==='fall'){const n=f.nb(c,k),low=n?.liq?n.liq.level-.03:0,dA=bedD.slice();dA[k]=AP;
      put(st,prism(edgeStrip(dA,bedD,k),yb-low,0),mat,x,low,z);
      (c.falls||(c.falls=[])).push({k,top:yb,low:low+.03});}}
  if(L.crust)crust(st,c,PI,L.level,ran,.07,[C.ink,C.coal,C.ink]);   // 熔壳桥：与地面同色、略高出地面，一看就能走
  if(!lava&&!L.deep){   // 浅水：看得见水下的石头，几块还露出水面。
    for(let i=0;i<3;i++){const a=ran()*TAU,d=.12+ran()*.4;put(st,hexPrism(.1+ran()*.12,.004,0,ran()),C.wet,x+Math.cos(a)*d,L.level+.001,z+Math.sin(a)*d).castShadow=false;}
    if(ran()<.5){const a=ran()*TAU,d=.15+ran()*.3;put(st,hexPrism(.08+ran()*.07,.09,.01,ran()),pick(ran,[C.coal,C.ink]),x+Math.cos(a)*d,L.level-.04,z+Math.sin(a)*d);}
    if(!full&&ran()<.16){   // 偶尔有一丛矮石柱立在水里
      const a=ran()*TAU;[[.2,.36,0,0],[.15,.22,.3,.6],[.11,.13,.3,-2.2]].forEach(([r,h,d,da],i)=>{const px=x+Math.cos(a+da)*d,pz=z+Math.sin(a+da)*d;
        put(st,hexPrism(r,h,.015,i*.5),i?C.ink:C.coal,px,L.level-.04,pz);if(!i)put(st,hexPrism(r*.74,.03,0),C.ash,px,L.level-.04+h,pz);});}
  }
  c.top=L.crust?GT:L.level;
}

// ------------------------------------------------------------------ 动态 ---
function pathOf(points){
  const seg=[];let L=0;for(let i=1;i<points.length;i++){const [x0,z0]=points[i-1],[x1,z1]=points[i],d=Math.hypot(x1-x0,z1-z0);seg.push({x0,z0,dx:(x1-x0)/d,dz:(z1-z0)/d,d,s:L});L+=d;}
  const raw=s=>{s=Math.min(L-1e-4,Math.max(0,s));let g=seg[seg.length-1];for(const e of seg)if(s<e.s+e.d){g=e;break;}const u=s-g.s;return [g.x0+g.dx*u,g.z0+g.dz*u];};
  // 取前后各 0.35 的弦：拐弯处自然抹成一段斜线，方向不突变。
  return {L,at(s){const a=raw(s-.35),b=raw(s+.35),d=Math.hypot(b[0]-a[0],b[1]-a[1])||1;return [(a[0]+b[0])/2,(a[1]+b[1])/2,(b[0]-a[0])/d,(b[1]-a[1])/d];}};
}
/** 顺着一条路径漂的熔壳板块与亮橙短条；两端缩小到零，像从上游冒出来、到下游沉下去。 */
function flow(dyn,path,ran,{plates,streaks,y,lat,v}){
  const items=[];
  for(let i=0;i<plates;i++){const m=put(dyn,prism(irregular(ran,5+Math.floor(ran()*2),.08+ran()*.12),.022,0),ran()<.6?C.void:C.basalt,0,y,0);m.castShadow=false;
    items.push({m,s0:ran()*path.L,lat:(ran()-.5)*2*lat,spin:(ran()-.5)*.22,ph:ran()*TAU,v:v*(.8+ran()*.4),plate:true});}
  for(let i=0;i<streaks;i++){const m=put(dyn,box(.2+ran()*.14,.012,.03),C.hot,0,y,0);m.castShadow=false;
    items.push({m,s0:ran()*path.L,lat:(ran()-.5)*1.6*lat,v:v*(1.5+ran()*.5)});}
  return t=>{for(const it of items){const s=(it.s0+it.v*t)%path.L,[px,pz,dx,dz]=path.at(s),e=smooth(0,.7,s)*smooth(0,.7,path.L-s);
    it.m.position.set(px-dz*it.lat,y+(it.plate?0:.004),pz+dx*it.lat);it.m.rotation.y=it.plate?it.ph+it.spin*t:Math.atan2(-dz,dx);it.m.scale.setScalar(Math.max(.001,e));}};
}

function build(scene){
  const f=layout(),root=new THREE.Group(),st=new THREE.Group(),dyn=new THREE.Group(),ticks=[],ran=seeded(20261112);
  scene.add(root);
  // 靠近熔岩的地面才会有熔岩裂缝
  for(const c of f.all())if(c.liq?.kind==='lava')for(let k=0;k<6;k++){const n=f.nb(c,k);if(n&&!n.liq)n.hot=true;}
  for(const c of f.all()){if(c.liq)buildLiquid(st,f,c);else if(c.zone==='board')buildLand(st,c);else buildColumn(st,c);}
  // 河口：流出棋盘的熔岩在地面上摊成一滩，压着几块冷壳。
  const mouth=f.off(16,10),[mx,mz]=[mouth.x+1.9,mouth.z+.95];
  put(st,prism(irregular(seeded(77),8,1.55,.2),.016,0),LAVA[0],mx,0,mz).castShadow=false;
  for(let i=0;i<5;i++){const a=ran()*TAU,d=.3+ran()*.9;put(st,prism(irregular(ran,5,.14+ran()*.16),.03,0),C.void,mx+Math.cos(a)*d,.016,mz+Math.sin(a)*d);}
  // 棋子（B7）
  const tags=[],boss=f.off(11,4),hero=f.off(3,6);
  for(const [arch,side,col,row] of UNITS){const c=f.off(col,row),p=createPiece('B7',arch,side),tgt=side==='party'?boss:hero;
    p.position.set(c.x,c.top,c.z);p.rotation.y=Math.atan2(tgt.x-c.x,tgt.z-c.z);st.add(p);}
  const merged=mergeStatic(st),frame=new THREE.Box3();root.add(merged,dyn);
  // 取景只算棋盘和火山口本体；远处零星的残柱、烟和灰不参与，免得把画面撑小。
  for(const c of f.all()){if((c.zone==='fringe'&&!c.liq)||(c.zone==='crater'&&c.dist>4))continue;
    frame.expandByPoint(new THREE.Vector3(c.x-S,0,c.z-AP)).expandByPoint(new THREE.Vector3(c.x+S,c.peak||c.top||0,c.z+AP));}

  // —— 熔岩明暗：亮带顺流而下 ——
  ticks.push(t=>LAVA.forEach((m,i)=>m.color.copy(LAVA_LO).lerp(LAVA_HI,.5+.5*Math.sin(t*.5-i*Math.PI/2))));
  // —— 河道：熔壳顺流漂移 ——
  const pts=list=>list.map(([col,row])=>{const c=f.off(col,row);return [c.x,c.z];});
  const mid=(a,b)=>[(a.x+b.x)/2,(a.z+b.z)/2];
  const main=pathOf([mid(f.off(6,3),f.off(7,3)),...pts(RIVER),mid(f.off(14,9),f.off(15,9))]);
  ticks.push(flow(dyn,main,ran,{plates:26,streaks:12,y:.262,lat:.36,v:.16}));
  ticks.push(flow(dyn,pathOf(pts(BRANCH)),ran,{plates:8,streaks:4,y:.262,lat:.32,v:.11}));
  // 熔岩池里另有几块原地打转的大板
  for(const [col,row] of [[10,7],[11,7]]){const c=f.off(col,row),m=put(dyn,prism(irregular(ran,6,.3),.024,0),C.void,c.x,.262,c.z),ph=ran()*TAU;m.castShadow=false;
    ticks.push(t=>{m.position.set(c.x+Math.cos(t*.07+ph)*.18,.262,c.z+Math.sin(t*.07+ph)*.18);m.rotation.y=t*.05+ph;});}
  // —— 跌落：每一级台面上的板块滑向下一级；跌落面上有碎块往下掉 ——
  for(const c of f.all()){if(!c.falls)continue;
    for(const fl of c.falls){const [nx,nz]=edgeNormal(fl.k),ex=c.x+nx*AP,ez=c.z+nz*AP,drop=fl.top-fl.low;
      if(c.liq.level>.3){const up=pathOf([[c.x-nx*AP*.9,c.z-nz*AP*.9],[c.x,c.z],[ex,ez]]);ticks.push(flow(dyn,up,ran,{plates:3,streaks:2,y:c.liq.level+.004,lat:.3,v:.2}));}
      if(drop>.25)for(let i=0;i<3;i++){const m=put(dyn,box(.07+ran()*.06,.05+ran()*.05,.03),ran()<.5?C.void:C.basalt,0,0,0,0,Math.atan2(nx,nz),0),o=(ran()-.5)*.9,y0=ran()*drop,v=.22+ran()*.12;m.castShadow=false;
        ticks.push(t=>{const d=(y0+v*t)%drop,e=smooth(0,.12,d)*smooth(0,.12,drop-d);m.position.set(ex+nx*.014-nz*o,fl.top-d,ez+nz*.014+nx*o);m.scale.setScalar(Math.max(.001,e));});}}}
  // —— 口内熔岩湖：板块从中心缓缓漂向四周，到口沿沉下去 ——
  const [ccx,ccz]=cellXZ(...CRATER);
  for(let i=0;i<10;i++){const m=put(dyn,prism(irregular(ran,5+i%2,.16+ran()*.16),.024,0),ran()<.6?C.void:C.basalt,ccx,LAKE_LEVEL+.004,ccz),a=ran()*TAU,u0=ran(),sp=(ran()-.5)*.2;m.castShadow=false;
    ticks.push(t=>{const u=(u0+t*.024)%1,r=.2+u*1.42;m.position.set(ccx+Math.cos(a)*r,LAKE_LEVEL+.004,ccz+Math.sin(a)*r);m.rotation.y=a+sp*t;m.scale.setScalar(Math.max(.001,Math.pow(Math.sin(Math.PI*u),.6)));});}
  // —— 烟柱：一团团多面体从口内升起，随风斜向一侧，越高越浅、越散 ——
  const c0=new THREE.Color(0x2b2e31),c1=new THREE.Color(0xa9aeb1),N=14;
  for(let i=0;i<N;i++){const g=new THREE.Group(),mat=ownStone(0x2b2e31,.72),sp=(ran()-.5)*.3,wob=ran()*TAU;dyn.add(g);
    for(let k=0;k<3;k++){const m=put(g,dodeca(k?.5+ran()*.25:1),mat,k?(ran()-.5)*1.4:0,k?(ran()-.5)*.9:0,k?(ran()-.5)*1.4:0,ran()*3,ran()*3,0);m.castShadow=false;m.receiveShadow=false;}
    ticks.push(t=>{const u=(i/N+t/32)%1,rise=7*Math.pow(u,.85),drift=6.5*Math.pow(u,1.5),s=(.15+.8*u)*smooth(0,.06,u)*smooth(1,.68,u);
      g.position.set(ccx+WIND[0]*drift+Math.sin(t*.25+wob)*.2*u,LAKE_LEVEL+.35+rise,ccz+WIND[1]*drift+Math.cos(t*.2+wob)*.2*u);g.rotation.y=wob+sp*t;g.scale.setScalar(Math.max(.001,s));mat.color.copy(c0).lerp(c1,u);});}
  // —— 风：灰烬贴着地形横穿全场；火星从口沿被吹出一小段 ——
  const ctr=frame.getCenter(new THREE.Vector3()),ext=frame.getSize(new THREE.Vector3()),W=Math.hypot(ext.x,ext.z)+4,B=Math.hypot(ext.x,ext.z)*.5;
  for(let i=0;i<46;i++){const m=put(dyn,tetra(.03+ran()*.035),pick(ran,[C.ash,C.pumice,C.pumice,C.void]),0,0,0),a0=ran()*W,b=(ran()-.5)*2*B,y0=.7+ran()*3.6,v=.55+ran()*.6,fq=.4+ran()*.5,ph=ran()*TAU;m.castShadow=false;m.receiveShadow=false;
    ticks.push(t=>{const a=((a0+v*t)%W)-W/2;m.position.set(ctr.x+WIND[0]*a+PERP[0]*b,y0+Math.sin(t*fq+ph)*.22,ctr.z+WIND[1]*a+PERP[1]*b);m.rotation.set(t*fq*2+ph,ph,t*fq*1.3);});}
  for(let i=0;i<9;i++){const m=put(dyn,box(.05,.014,.05),C.hot,0,0,0),u0=ran(),b=(ran()-.5)*2.6,ph=ran()*TAU;m.castShadow=false;m.receiveShadow=false;
    ticks.push(t=>{const u=(u0+t*.06)%1;m.position.set(ccx+WIND[0]*u*8+PERP[0]*b*(.4+u),LAKE_LEVEL+.5+u*2.4+Math.sin(t*.9+ph)*.15,ccz+WIND[1]*u*8+PERP[1]*b*(.4+u));m.rotation.set(t+ph,ph,t*.7);m.scale.setScalar(Math.max(.001,smooth(0,.1,u)*(1-u)));});}
  // —— 蒸汽：喷气孔，以及熔岩撞上湖水的地方 ——
  const steamAt=(x,y,z,n=3,h=1.4)=>{for(let k=0;k<n;k++){const m=put(dyn,k%2?octa(1):dodeca(1),C.steam,x,y,z,ran()*3,ran()*3,0),ph=ran(),ox=(ran()-.5)*.3,oz=(ran()-.5)*.3;m.castShadow=false;m.receiveShadow=false;
    ticks.push(t=>{const u=(k/n+ph*.3+t/6)%1,s=(.06+.2*u)*smooth(0,.1,u)*smooth(1,.55,u);m.position.set(x+ox+WIND[0]*u*.7,y+u*h,z+oz+WIND[1]*u*.7);m.rotation.y=t*.3+ph*6;m.scale.setScalar(Math.max(.001,s));});}};
  for(const c of f.all()){if(c.ch==='v')steamAt(c.x,GT+.28,c.z,3,1.5);
    if(c.ch==='k')for(let k=0;k<6;k++){const n=f.nb(c,k);if(n?.liq?.kind==='water'){const [nx,nz]=edgeNormal(k);steamAt(c.x+nx*AP*.8,GT,c.z+nz*AP*.8,2,1.1);}}}
  // —— 镜湖：六边涟漪一圈圈荡开（由白渐隐为水色）；浪纹垂直于风向、顺风一拨拨推过去 ——
  const water=f.all().filter(c=>c.liq?.kind==='water'),foam=new THREE.Color(0xf5f8f9),ringG=prism(hexPts(1,Math.PI/6),.005,0,hexPts(.9,Math.PI/6));
  for(let i=0;i<12;i++){const mat=ownStone(0xf5f8f9,.55),m=put(dyn,ringG,mat,0,0,0),off=ran()*5,P=4.2+ran()*1.4;m.castShadow=false;
    ticks.push(t=>{const k=Math.floor((t+off)/P),u=(t+off)/P-k,c=water[(i*7+k*13)%water.length],j=seeded(i*131+k*17+1),r=.1+u*.52;
      m.position.set(c.x+(j()-.5)*.3,c.liq.level+.003,c.z+(j()-.5)*.3);m.scale.set(r,1,r);mat.color.copy(foam).lerp((c.liq.deep?C.deep:C.shallow).color,smooth(.1,1,u));});}
  for(const c of water){const j=seeded(cellSeed(c.q,c.r,21));if(j()>.5)continue;
    for(const o of [-.22,.2]){const m=put(dyn,box(.3+j()*.3,.008,.03),C.foam,c.x,c.liq.level+.004,c.z,0,Math.atan2(-PERP[1],PERP[0]),0),bx=c.x+WIND[0]*o+PERP[0]*(j()-.5)*.3,bz=c.z+WIND[1]*o+PERP[1]*(j()-.5)*.3,ph=(bx*WIND[0]+bz*WIND[1])*.9;m.castShadow=false;
      ticks.push(t=>{const d=Math.sin(t*.6-ph)*.11;m.position.set(bx+WIND[0]*d,c.liq.level+.004,bz+WIND[1]*d);m.scale.x=.75+.25*Math.cos(t*.6-ph);});}}

  // 标注
  const at=(c,dy=.12)=>new THREE.Vector3(c.x,(c.peak||c.top)+dy,c.z),T=(text,col,row,dy)=>tags.push({text,at:at(f.off(col,row),dy)});
  tags.push({text:'火山口 · 不可进入',at:at(f.get(0,0),.3)});tags.push({text:'熔岩瀑',at:at(f.get(5,0),.2)});
  T('熔岩河',12,7);T('熔壳桥',9,5);T('冷却熔壳',6,8);T('浅水',2,8);T('深水',2,10);T('高台',11,0);T('石柱墙',4,5);T('崎岖',11,5);T('掩体',9,8);T('喷气孔',7,2,.4);
  return {root,box:frame,tags,tick:t=>{for(const fn of ticks)fn(t);}};
}

SCENES.S1={title:'火山镜湖',bg:0x45484b,az:.54,el:.72,fit:.72,light:{ambient:.66,key:3.4,rim:1.6,floor:0x3d3634},build,
  note:'火山口是棋盘自己长出去的一圈圈玄武岩柱（不可进入）；口内熔岩湖从缺口三级跌落，汇成横穿战场的熔岩河，相邻熔岩格贴边无缝，一条支流在镜湖边冷却成壳。动态只有位置 / 大小 / 颜色的缓慢变化：熔岩明暗顺流传递、熔壳漂移、口内对流、烟柱与灰烬随风、湖面涟漪与风纹、蒸汽。地形：高台越高越浅，崎岖是碎成六块的错落楔板，石柱墙占满整格。'};
