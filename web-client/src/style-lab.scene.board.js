import * as THREE from 'three';
import { ownStone, prism, hexPrism, hexPts, box, octa, tetra, dodeca, grad, put, seeded, HEX_R as R, HEX_S as S } from './style-lab.kit.js';
import { SQ3, AP, DIRS, cellXZ, offToAxial, uniform, cellSeed, cellPoly, edgeStrip, edgeNormal, shrink, HexField, mergeStatic } from './style-lab.scene.kit.js';
import { createPiece } from './style-lab.pieces.js';
import './style-lab.pieces.sanctuary.js';   // B7 圣所骑士

// ============================================================================
// STYLE LAB · scene board — S2 火山那套“先是战棋地图”的棋盘语言，抽成可换主题色的公用件（S5 起的场景共用）。
//   地形词汇只有这几种，每种一格只用一种简单形体：地面石板 / 崎岖（碎成六块的楔板）/ 高台（叠层，越高越浅）/
//   整格障碍（各主题自己给）/ 掩体（各主题自己给，不占满格）/ 液面（同类相邻贴边无缝，朝陆地立岸沿，朝低处挂跌落面）。
//   主题 T = { void, sub, ground:[..], rough:[..], high:[..], liq:{ 种类:{ tone(L,c), bank, bed, deco? } }, wall(st,c,ran), cover(st,c,y,ran), deco?(st,c,y,ran) }
// 另有一组只做“位置 / 大小 / 颜色”变化的微动态：顺流漂移、涟漪、风纹、岸沫、随风粒子、烟柱、蒸汽、盘旋的鸟群。
// ============================================================================

export const TAU=Math.PI*2, GT=.31, BANK=.97*R*SQ3/2;
export const smooth=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
export const lerp=(a,b,t)=>a+(b-a)*t, clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
export const pick=(ran,arr)=>arr[Math.min(arr.length-1,Math.floor(ran()*arr.length))];
export const fullPoly=cellPoly(uniform(AP*.9995));
const geo=new Map();
export const hexG=(k,h,c=0)=>{const key=`${k}/${h.toFixed(3)}/${c}`;let g=geo.get(key);if(!g){g=hexPrism(R*k,h,c);geo.set(key,g);}return g;};
export function irregular(ran,n,r,j=.26){return Array.from({length:n},(_,i)=>{const a=TAU*i/n+(ran()-.5)*.5,k=r*(1+(ran()-.5)*2*j);return [Math.cos(a)*k,Math.sin(a)*k];});}
export const flat=(st,g,mat,x,y,z,ry=0)=>{const m=put(st,g,mat,x,y,z,0,ry,0);m.castShadow=false;return m;};

/** 字符地图（奇数列下移半格）→ HexField。legend[ch]={t:'ground'|'rough'|'high'|'wall'|'cover'|'pit', lv, top, liq:{kind,level,..}, ..}；没登记的字符不建格。 */
export function fieldOf(MAP,legend){
  const f=new HexField();
  MAP.forEach((line,row)=>[...line].forEach((ch,col)=>{const L=legend[ch];if(!L)return;const [q,r]=offToAxial(col,row),c=f.set(q,r,{zone:'board',ch,col,row,...L});
    if(L.liq)c.liq={...L.liq};else{c.top=L.top??(L.t==='high'?[0,.65,1,1.35][L.lv||1]:L.t==='wall'?1:GT);c.full=L.t==='wall';}}));
  return f;
}
const under=(st,c,T)=>{put(st,hexG(.985,.09),T.void,c.x,0,c.z);put(st,hexG(1,.07),T.sub,c.x,.09,c.z);};
/** 地面石板。返回顶高（≈ GT）。 */
export function slab(st,c,T,ran,tone){under(st,c,T);put(st,hexG(.97,.15+(ran()-.5)*.02,.012),tone||pick(ran,T.ground),c.x,.16,c.z);return c.top=GT;}
/** 崎岖：顶层碎成六块高低错落的楔形板。 */
export function roughTop(st,c,T,ran){under(st,c,T);const V=cellPoly(uniform(BANK)),J=[(ran()-.5)*.22,(ran()-.5)*.22];
  for(let k=0;k<6;k++)put(st,prism(shrink([J,V[k],V[(k+1)%6]],.07),.09+ran()*.17,0),pick(ran,T.rough||T.ground),c.x,.16,c.z);return c.top=GT;}
/** 高台：1–3 级，越高越浅。 */
export function highTop(st,c,T,ran){const {x,z}=c,lv=c.lv||1,H=T.high;let y=.16;const lay=(m,h,k,cf=0)=>{put(st,hexG(k,h,cf),m,x,y,z);y+=h;};
  under(st,c,T);lay(H[0],.15,.97);lay(T.sub,.09,.985);
  if(lv===1)lay(H[1],.25,.955,.012);else{lay(H[1],.25,.955);lay(T.sub,.09,.97);lay(H[2],.26,lv>2?.93:.93,.012);if(lv>2){lay(T.sub,.09,.95);lay(H[3]||H[2],.26,.9,.012);}}
  return c.top=y;}
/** 下沉格（弹坑、基坑）：顶面压到 top（< GT），四周是内收的斜壁。 */
export function pit(st,c,T,ran,tone){const {x,z}=c,t=Math.max(.05,c.top);put(st,prism(fullPoly,t-.04,0),T.sub,x,0,z);put(st,hexG(.985,.04,0),tone||pick(ran,T.rough||T.ground),x,t-.04,z);return c.top=t;}

/** 液面格：共用边推到格界（无缝）；朝陆地的边收进去立岸沿；朝更低液面的边挂一道跌落面。 */
export function liquidCell(st,f,c,T){
  const L=c.liq,K=T.liq[L.kind],ran=seeded(cellSeed(c.q,c.r,9)),{x,z}=c,full=c.zone!=='board',outer=full?AP*.9995:BANK,bw=full?.16:.13,yb=L.level-.04;
  const cls=[],bedD=[],plateD=[],innerD=[];
  for(let k=0;k<6;k++){const n=f.nb(c,k);let t;
    if(L.spill===k)t='fall';else if(L.open?.includes(k))t='open';
    else if(n?.liq&&n.liq.kind===L.kind){const dl=n.liq.level-L.level;t=Math.abs(dl)<.02?'open':dl<0?'fall':'under';}
    else if(n&&!n.liq&&n.full&&n.top>=L.level+.04)t='wall';else t='shore';
    cls.push(t);bedD.push(t==='shore'?outer:t==='fall'?AP-.05:AP);plateD.push(t==='shore'?outer-.012:AP);innerD.push(t==='shore'?outer-bw:t==='fall'?AP-.05:AP);}
  const mat=K.tone(L,c);L.tone=mat;
  if(full)put(st,grad(prism(cellPoly(bedD),yb,0),.5,1),K.bed||T.sub,x,0,z);
  else{const vb=Math.min(.09,Math.max(.01,yb-.01));put(st,prism(cellPoly(bedD),vb,0),T.void,x,0,z);if(yb>vb+.01)put(st,prism(cellPoly(bedD),yb-vb,0),K.bed||T.sub,x,vb,z);}
  flat(st,prism(cellPoly(plateD),.04,0),mat,x,yb,z);
  flat(st,prism(cellPoly(plateD.map((d,k)=>cls[k]==='open'?AP+.03:d)),.02,0),mat,x,yb,z);   // 垫片：相邻两块板之间即使有发丝缝，缝里露出的也是同色
  const PO=cellPoly(bedD),PI=cellPoly(innerD),bankTop=full?L.level+.11:Math.max(GT,L.level+.06);
  for(let k=0;k<6;k++){const a=(k+5)%6;
    if(cls[k]==='shore')put(st,prism([PO[a],PO[k],PI[k],PI[a]],bankTop-yb,0),K.bank||T.ground[0],x,yb,z);
    else if(cls[k]==='fall'){const n=f.nb(c,k),low=n?.liq?n.liq.level-.03:(L.drop??0),dA=bedD.slice();dA[k]=AP;
      put(st,prism(edgeStrip(dA,bedD,k),yb-low,0),K.fall||mat,x,low,z);(c.falls||(c.falls=[])).push({k,top:yb,low:low+.03});}}
  c.shore=cls.map((t,k)=>t==='shore'?k:-1).filter(k=>k>=0);c.cls=cls;
  K.deco?.(st,c,{PI,cls,ran,innerD});
  return c.top=L.walk??L.level;
}
/** 把整张棋盘建出来：液面格、各类地面；整格障碍与掩体交给主题。 */
export function buildBoard(st,f,T){
  for(const c of f.all()){if(c.skip)continue;const ran=seeded(cellSeed(c.q,c.r,3));
    if(c.liq){liquidCell(st,f,c,T);continue;}
    if(T.cell?.(st,c,ran,f))continue;
    if(c.t==='wall'){T.wall(st,c,ran,f);continue;}
    if(c.t==='rough'){roughTop(st,c,T,ran);T.roughDeco?.(st,c,ran);continue;}
    if(c.t==='high'){highTop(st,c,T,ran);T.highDeco?.(st,c,ran);continue;}
    if(c.t==='pit'){pit(st,c,T,ran);continue;}
    const y=slab(st,c,T,ran);if(c.t==='cover')T.cover(st,c,y,ran,f);else T.deco?.(st,c,y,ran,f);}
}
/** 整格实心柱（外沿、山脚、悬崖）：柱身由底到顶渐亮，顶上一块收边的柱帽。 */
export function column(st,c,body,cap,capH=.16){put(st,grad(prism(fullPoly,Math.max(.02,c.top-capH),0),.45,1),body,c.x,0,c.z);put(st,prism(cellPoly(uniform(AP*.955-.02)),capH,.02),cap,c.x,c.top-capH,c.z);}

// ------------------------------------------------------------------ 布景 ---
/** 低多边形折面：把高度函数 h(x,z)（返回 null 表示这里没有地）采成抖动过的三角网，逐面平涂 color(y,ny,x,z,out)；边界垂一圈裙边到 skirt。 */
export function facets(st,mat,{x0,z0,nx,nz,s=1.9,h,color,skirt=0,skirtColor=0x1b1d20,seed=4107,jitter=.62}){
  const ran=seeded(seed),P=[];
  for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){const x=x0+(i+(j%2)*.5)*s+(ran()-.5)*s*jitter,z=z0+j*s*.866+(ran()-.5)*s*jitter*.8;P.push([x,h(x,z),z]);}
  const pos=[],col=[],edges=new Map(),cA=new THREE.Color(),n=new THREE.Vector3(),a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3();
  const face=(i0,i1,i2)=>{const p=[P[i0],P[i1],P[i2]];if(p[0][1]===null||p[1][1]===null||p[2][1]===null)return;
    a.set(...p[0]);b.set(...p[1]);c.set(...p[2]);n.subVectors(b,a).cross(c.sub(a)).normalize();
    color((p[0][1]+p[1][1]+p[2][1])/3,Math.abs(n.y),(p[0][0]+p[1][0]+p[2][0])/3,(p[0][2]+p[1][2]+p[2][2])/3,cA);cA.multiplyScalar(.93+ran()*.14);
    for(const q of p){pos.push(q[0],q[1],q[2]);col.push(cA.r,cA.g,cA.b);}
    for(const [u,v] of [[i0,i1],[i1,i2],[i2,i0]]){const key=u<v?u+'_'+v:v+'_'+u;edges.set(key,edges.has(key)?null:[u,v]);}};
  for(let j=0;j<nz-1;j++)for(let i=0;i<nx-1;i++){const p=j*nx+i,q=p+nx;if(j%2){face(p,q,q+1);face(p,q+1,p+1);}else{face(p,q,p+1);face(p+1,q,q+1);}}
  if(skirt!==null)for(const e of edges.values()){if(!e)continue;const A=P[e[0]],B=P[e[1]];if(A[1]<skirt+.06&&B[1]<skirt+.06)continue;
    cA.setHex(skirtColor);const T=[A[0],A[1],A[2]],U=[A[0],skirt,A[2]],V=[B[0],B[1],B[2]],W=[B[0],skirt,B[2]];for(const q of [T,U,V,V,U,W,T,V,U,V,W,U]){pos.push(...q);col.push(cA.r,cA.g,cA.b);}}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g.computeVertexNormals();g.userData.kind='terrain';
  const m=new THREE.Mesh(g,mat);m.castShadow=true;m.receiveShadow=true;st.add(m);return m;
}
/** 顶点色石材（折面用）。 */
export const facetStone=(roughness=.72)=>new THREE.MeshStandardMaterial({color:0xffffff,roughness,metalness:0,flatShading:true,vertexColors:true});
/** 到一组点的最近距离（给高度函数做“棋盘附近让路”的遮罩）。 */
export const nearest=pts=>(x,z)=>{let m=1e9;for(const [px,pz] of pts){const d=(x-px)*(x-px)+(z-pz)*(z-pz);if(d<m)m=d;}return Math.sqrt(m);};

// ------------------------------------------------------------------ 微动态 ---
export function pathOf(points){
  const seg=[];let L=0;for(let i=1;i<points.length;i++){const [x0,z0]=points[i-1],[x1,z1]=points[i],d=Math.hypot(x1-x0,z1-z0);seg.push({x0,z0,dx:(x1-x0)/d,dz:(z1-z0)/d,d,s:L});L+=d;}
  const raw=s=>{s=Math.min(L-1e-4,Math.max(0,s));let g=seg[seg.length-1];for(const e of seg)if(s<e.s+e.d){g=e;break;}const u=s-g.s;return [g.x0+g.dx*u,g.z0+g.dz*u];};
  return {L,at(s){const a=raw(s-.35),b=raw(s+.35),d=Math.hypot(b[0]-a[0],b[1]-a[1])||1;return [(a[0]+b[0])/2,(a[1]+b[1])/2,(b[0]-a[0])/d,(b[1]-a[1])/d];}};
}
/** 顺着路径漂的板块与短条；两端缩到零。 */
export function flow(dyn,ticks,path,ran,{plates=0,streaks=0,y,lat=.36,v=.16,size=1,plateMats,streakMat}){
  const items=[];
  for(let i=0;i<plates;i++){const m=flat(dyn,prism(irregular(ran,5+Math.floor(ran()*2),(.08+ran()*.12)*size),.022,0),pick(ran,plateMats),0,y,0);items.push({m,s0:ran()*path.L,lat:(ran()-.5)*2*lat,spin:(ran()-.5)*.22,ph:ran()*TAU,v:v*(.8+ran()*.4),plate:true});}
  for(let i=0;i<streaks;i++){const m=flat(dyn,box(.2+ran()*.14,.012,.03),streakMat,0,y,0);items.push({m,s0:ran()*path.L,lat:(ran()-.5)*1.6*lat,v:v*(1.5+ran()*.5)});}
  ticks.push(t=>{for(const it of items){const s=(it.s0+it.v*t)%path.L,[px,pz,dx,dz]=path.at(s),e=smooth(0,.7,s)*smooth(0,.7,path.L-s);
    it.m.position.set(px-dz*it.lat,y+(it.plate?0:.004),pz+dx*it.lat);it.m.rotation.y=it.plate?it.ph+it.spin*t:Math.atan2(-dz,dx);it.m.scale.setScalar(Math.max(.001,e));}});
}
/** 水面：六边涟漪 + 垂直于风向的浪纹 + 岸边一进一退的白沫。 */
export function waterLife(dyn,ticks,cells,ran,{wind=[.94,-.35],foam,rings=14,streak=.5,lap=.65}){
  if(!cells.length)return;const perp=[-wind[1],wind[0]],fc=foam.color,ringG=prism(hexPts(1,Math.PI/6),.005,0,hexPts(.9,Math.PI/6));
  for(let i=0;i<rings;i++){const mat=ownStone(fc.getHex(),.55),m=flat(dyn,ringG,mat,0,0,0),off=ran()*5,P=4.2+ran()*1.4;
    ticks.push(t=>{const k=Math.floor((t+off)/P),u=(t+off)/P-k,c=cells[(i*7+k*13)%cells.length],j=seeded(i*131+k*17+1),r=.1+u*.52;
      m.position.set(c.x+(j()-.5)*.3,c.liq.level+.003,c.z+(j()-.5)*.3);m.scale.set(r,1,r);mat.color.copy(fc).lerp(c.liq.tone.color,smooth(.1,1,u));});}
  for(const c of cells){const j=seeded(cellSeed(c.q,c.r,21));
    if(j()<streak)for(const o of [-.22,.2]){const m=flat(dyn,box(.3+j()*.3,.008,.03),foam,c.x,c.liq.level+.004,c.z,Math.atan2(-perp[1],perp[0])),bx=c.x+wind[0]*o+perp[0]*(j()-.5)*.3,bz=c.z+wind[1]*o+perp[1]*(j()-.5)*.3,ph=(bx*wind[0]+bz*wind[1])*.9;
      ticks.push(t=>{const d=Math.sin(t*.6-ph)*.11;m.position.set(bx+wind[0]*d,c.liq.level+.004,bz+wind[1]*d);m.scale.x=.75+.25*Math.cos(t*.6-ph);});}
    for(const k of c.shore||[]){if(j()>lap)continue;const [nx,nz]=edgeNormal(k),d0=(c.zone==='board'?BANK-.13:AP-.16)-.05,ph=j()*TAU,m=flat(dyn,box(.62+j()*.2,.008,.035),foam,0,c.liq.level+.004,0,Math.atan2(nx,nz));
      ticks.push(t=>{const d=d0-.035-.035*Math.sin(t*.8+ph);m.position.set(c.x+nx*d,c.liq.level+.004,c.z+nz*d);m.scale.x=.82+.18*Math.sin(t*.8+ph);});}}
}
/** 随风横穿全场的小碎片（灰烬、叶子、盐粒、纸屑）。 */
export function drift(dyn,ticks,ran,{n,mats,center,W=40,B=16,y=[.7,4],size=[.03,.07],v=[.6,1.3],wind=[.94,-.35],geo=tetra,fall=0}){
  const perp=[-wind[1],wind[0]];
  for(let i=0;i<n;i++){const m=put(dyn,geo(size[0]+ran()*(size[1]-size[0])),pick(ran,mats),0,0,0),a0=ran()*W,b=(ran()-.5)*2*B,y0=y[0]+ran()*(y[1]-y[0]),sp=v[0]+ran()*(v[1]-v[0]),fq=.4+ran()*.5,ph=ran()*TAU;m.castShadow=false;m.receiveShadow=false;
    ticks.push(t=>{const u=((a0+sp*t)%W)/W,a=u*W-W/2;m.position.set(center[0]+wind[0]*a+perp[0]*b,y0-fall*u+Math.sin(t*fq+ph)*.25,center[1]+wind[1]*a+perp[1]*b);m.rotation.set(t*fq*2+ph,ph,t*fq*1.3);});}
}
/** 烟柱 / 云柱：一团团多面体升起、随风斜向一侧，越高越浅越大。 */
export function plume(dyn,ticks,ran,{x,y,z,n=14,rise=9,drift:dr=8,size=[.3,2.2],c0=0x2b2e31,c1=0xb4b9bb,period=40,wind=[.94,-.35]}){
  const a=new THREE.Color(c0),b=new THREE.Color(c1);
  for(let i=0;i<n;i++){const g=new THREE.Group(),mat=ownStone(c0,.72),sp=(ran()-.5)*.2,wb=ran()*TAU;dyn.add(g);
    for(let k=0;k<3;k++){const m=put(g,dodeca(k?.5+ran()*.3:1),mat,k?(ran()-.5)*1.5:0,k?(ran()-.5):0,k?(ran()-.5)*1.5:0,ran()*3,ran()*3,0);m.castShadow=false;m.receiveShadow=false;}
    ticks.push(t=>{const u=(i/n+t/period)%1,s=(size[0]+size[1]*u)*smooth(0,.05,u)*smooth(1,.7,u),d=dr*Math.pow(u,1.45);
      g.position.set(x+wind[0]*d+Math.sin(t*.2+wb)*.4*u,y+rise*Math.pow(u,.8),z+wind[1]*d+Math.cos(t*.17+wb)*.4*u);g.rotation.y=wb+sp*t;g.scale.setScalar(Math.max(.001,s));mat.color.copy(a).lerp(b,Math.pow(u,.7));});}
}
/** 一小股蒸汽 / 水雾。 */
export function steamAt(dyn,ticks,ran,x,y,z,{n=3,h=1.4,k=1,mat,wind=[.94,-.35],period=6}){
  for(let i=0;i<n;i++){const m=put(dyn,i%2?octa(1):dodeca(1),mat,x,y,z,ran()*3,ran()*3,0),ph=ran(),ox=(ran()-.5)*.3,oz=(ran()-.5)*.3;m.castShadow=false;m.receiveShadow=false;
    ticks.push(t=>{const u=(i/n+ph*.3+t/period)%1,s=(.06+.2*u)*k*smooth(0,.1,u)*smooth(1,.55,u);m.position.set(x+ox+wind[0]*u*.7*k,y+u*h,z+oz+wind[1]*u*.7*k);m.rotation.y=t*.3+ph*6;m.scale.setScalar(Math.max(.001,s));});}
}
/** 盘旋的鸟群。 */
export function flock(dyn,ticks,ran,{n=12,x=0,z=0,y=5,r=[3,6],mats,speed=.32,size=.07}){
  for(let i=0;i<n;i++){const m=put(dyn,tetra(size),pick(ran,mats),0,0,0),ph=ran()*TAU,rr=r[0]+ran()*(r[1]-r[0]),hh=y+ran()*1.6,sp=speed*(1+ran()*.25);m.castShadow=false;
    ticks.push(t=>{const a=t*sp+ph*.35+i*.06;m.position.set(x+Math.cos(a)*rr*1.25,hh+Math.sin(t*.8+ph)*.3,z+Math.sin(a)*rr);m.rotation.set(0,-a,Math.sin(t*9+ph)*.5);m.scale.set(1.5,.6+.4*Math.abs(Math.sin(t*9+ph)),.8);});}
}

// ------------------------------------------------------------------ 收尾 ---
/** 棋子（B7）：[职业, 阵营, 列, 行]；己方朝 look.enemy，敌方朝 look.party（都是 [列,行]）。 */
export function placeUnits(st,f,units,look){
  for(const [arch,side,col,row] of units){const c=f.off(col,row),tg=f.off(...(side==='party'?look.enemy:look.party)),p=createPiece('B7',arch,side);
    p.position.set(c.x,c.top,c.z);p.rotation.y=Math.atan2(tg.x-c.x,tg.z-c.z);st.add(p);}
}
export function stage(scene){
  const root=new THREE.Group(),st=new THREE.Group(),dyn=new THREE.Group(),ticks=[],tags=[];scene.add(root);
  return {root,st,dyn,ticks,tags,
    tag:(text,c,dy=.12)=>{if(c)tags.push({text,at:new THREE.Vector3(c.x,(c.peak||c.top||0)+dy,c.z)});},
    frame:(cells,pts=[])=>{const b=new THREE.Box3();for(const c of cells)b.expandByPoint(new THREE.Vector3(c.x-S,0,c.z-AP)).expandByPoint(new THREE.Vector3(c.x+S,c.peak||c.top||0,c.z+AP));for(const p of pts)b.expandByPoint(new THREE.Vector3(...p));return b;},
    finish:box=>{root.add(mergeStatic(st),dyn);return {root,box,tags,tick:t=>{for(const fn of ticks)fn(t);}};}};
}
// ------------------------------------------------------------------ 大地形（格线常态隐藏）---
/** S4 的做法做成公用件：山野这类“看不出格子”的大地形，整片都是地图。
 *  shape(x,z) → {h, kind?, flat?, walk?, tag?}（返回 null 表示这里没有地）。网格顶点取每格的格心 + 六个顶点（合起来是边长 S 的正三角网），
 *  高度统一从 shape 连续取样，所以平时只是一片低多边形地形；可站立的格子另描一份六边形格线（默认隐藏，线正好落在网格的棱上）。
 *  flat 的格子（路、平台、水面）把自己的高度压到周围顶点上；没指定 walk 的格子按与邻格的高差自动判定（坡缓可站）。 */
export function landOf({cols,rows,inside,shape}){
  const land=new Map(),key=(q,r)=>q+','+r;
  for(let col=cols[0];col<=cols[1];col++)for(let row=rows[0];row<=rows[1];row++){const [q,r]=offToAxial(col,row),[x,z]=cellXZ(q,r);if(inside&&!inside(x,z))continue;
    const s=shape(x,z);if(s)land.set(key(q,r),{q,r,x,z,h:s.h,kind:s.kind||null,flat:!!s.flat,walk:s.walk,tag:s.tag});}
  const at=(x,z)=>{const q0=Math.round(x/(1.5*S));let best=null,bd=1e9;for(let q=q0-1;q<=q0+1;q++){const r0=Math.round(z/(SQ3*S)-q/2);for(let r=r0-1;r<=r0+1;r++){const c=land.get(key(q,r));if(!c)continue;const d=(c.x-x)**2+(c.z-z)**2;if(d<bd){bd=d;best=c;}}}return bd<1.2?best:null;};
  /** 沿折线 [[x,z,h],…] 把经过的格子削平成路；返回经过的格子。 */
  const carve=(pts,kind='path',extra={})=>{const out=[];for(let i=1;i<pts.length;i++){const [x0,z0,h0]=pts[i-1],[x1,z1,h1]=pts[i],n=Math.ceil(Math.hypot(x1-x0,z1-z0)/.35);
    for(let k=0;k<=n;k++){const t=k/n,c=at(x0+(x1-x0)*t,z0+(z1-z0)*t);if(c&&out[out.length-1]!==c){Object.assign(c,{h:h0+(h1-h0)*t,kind,flat:true,walk:true,...extra});out.push(c);}}}return out;};
  /** 建网格。color(cell,y,ny,out) 逐面给色。返回格线（THREE.LineSegments，默认隐藏）。 */
  const mesh=(st,{mat,color,seed=9051,noise=.26,jitter=.24,shadeNoise=.12,skirt=0,skirtColor=0x1b1d20,lineColor=0xf5f8f9,lift=.05})=>{
    for(const c of land.values()){if(c.walk!==undefined)continue;let d=0;for(const [dq,dr] of DIRS){const n=land.get(key(c.q+dq,c.r+dr));d=Math.max(d,n?Math.abs(n.h-c.h):.2);}c.walk=d<.6;}
    const corners=new Map(),ck=(x,z)=>Math.round(x*40)+'_'+Math.round(z*40),jr=seeded(seed),CORN=Array.from({length:6},(_,k)=>[S*Math.cos(k*Math.PI/3),S*Math.sin(k*Math.PI/3)]);let id=0;
    for(const c of land.values())c.cor=CORN.map(([dx,dz])=>{const k=ck(c.x+dx,c.z+dz);let o=corners.get(k);if(!o){o={id:id++,x:c.x+dx,z:c.z+dz,n:0,walk:0,fs:0,fn:0};corners.set(k,o);}o.n++;if(c.walk)o.walk++;if(c.flat){o.fs+=c.h;o.fn++;if(c.kind==='water')o.wl=o.wl===undefined?c.h:Math.min(o.wl,c.h);}return o;});
    for(const o of corners.values()){const s=shape(o.x,o.z);o.y=o.wl!==undefined?o.wl:o.fn?o.fs/o.fn:(s?s.h:0)+(o.walk?0:(jr()-.5)*noise);if(!o.walk||o.n<3){const k=o.n<3?jitter*1.5:jitter;o.x+=(jr()-.5)*k;o.z+=(jr()-.5)*k;}}   // 水面永远是平的：贴水的顶点取水位
    const pos=[],col=[],line=[],edges=new Map(),cA=new THREE.Color(),n=new THREE.Vector3(),u=new THREE.Vector3(),v=new THREE.Vector3();
    for(const c of land.values()){const wild=!c.walk,cx=c.x+(wild?(jr()-.5)*jitter:0),cz=c.z+(wild?(jr()-.5)*jitter:0),cy=c.h+(wild?(jr()-.5)*noise:0);c.y=cy;
      for(let k=0;k<6;k++){const A=c.cor[(k+1)%6],B=c.cor[k];u.set(A.x-cx,A.y-cy,A.z-cz);v.set(B.x-cx,B.y-cy,B.z-cz);n.crossVectors(u,v).normalize();
        color(c,(cy+A.y+B.y)/3,Math.abs(n.y),cA);cA.multiplyScalar(1-shadeNoise/2+jr()*shadeNoise);pos.push(cx,cy,cz,A.x,A.y,A.z,B.x,B.y,B.z);for(let i=0;i<3;i++)col.push(cA.r,cA.g,cA.b);
        const ek=A.id<B.id?A.id+'_'+B.id:B.id+'_'+A.id;edges.set(ek,edges.has(ek)?null:[A,B]);if(c.walk)line.push(A.x,A.y+lift,A.z,B.x,B.y+lift,B.z);}}
    if(skirt!==null)for(const e of edges.values()){if(!e)continue;const [A,B]=e;if(A.y<skirt+.06&&B.y<skirt+.06)continue;cA.setHex(skirtColor);const T=[A.x,A.y,A.z],U=[A.x,skirt,A.z],V=[B.x,B.y,B.z],W=[B.x,skirt,B.z];for(const q of [T,U,V,V,U,W,T,V,U,V,W,U]){pos.push(...q);col.push(cA.r,cA.g,cA.b);}}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g.computeVertexNormals();g.userData.kind='terrain';
    const m=new THREE.Mesh(g,mat);m.castShadow=true;m.receiveShadow=true;st.add(m);
    const lg=new THREE.BufferGeometry();lg.setAttribute('position',new THREE.Float32BufferAttribute(line,3));const grid=new THREE.LineSegments(lg,new THREE.LineBasicMaterial({color:lineColor}));grid.visible=false;return grid;};
  return {land,at,carve,mesh,key};
}

// ------------------------------------------------------------------ 轴向直墙 / 楼体 ---
// 六边格里只有三个方向能画出“贯穿一排格子顶点”的直线：竖直（q 恒定）与 ±30°（r 恒定、q+r 恒定）。
// 一段墙 / 一栋楼 = 轴坐标里的六个界 [q0,q1,r0,r1,s0,s1]（含端点，s=q+r；不用的界给 ±99）围出的凸多边形，
// 墙面落在最外一排格心线再外推 S/2 的连线上（隔一个顶点的连线），所以至少一整格厚、边是直的、可以横跨任意多格。
const NQ=[1,0],NR=[-.5,SQ3/2],NS=[.5,SQ3/2],neg=([x,z])=>[-x,-z];
export function barPoly(b,inset=0){
  const k=1.5*S,h=S/2-inset,pl=[[NQ,k*b[1]+h],[neg(NQ),-k*b[0]+h],[NR,k*b[3]+h],[neg(NR),-k*b[2]+h],[NS,k*b[5]+h],[neg(NS),-k*b[4]+h]];let poly=[[-199,-199],[199,-199],[199,199],[-199,199]];
  for(const [[nx,nz],c] of pl){const out=[];for(let i=0;i<poly.length;i++){const a=poly[i],d=poly[(i+1)%poly.length],da=nx*a[0]+nz*a[1]-c,db=nx*d[0]+nz*d[1]-c;
    if(da<=0)out.push(a);if(da*db<0){const t=da/(da-db);out.push([a[0]+(d[0]-a[0])*t,a[1]+(d[1]-a[1])*t]);}}poly=out;}
  poly=poly.filter((p,i)=>{const q=poly[(i+1)%poly.length];return Math.hypot(p[0]-q[0],p[1]-q[1])>1e-3;});
  const edges=poly.map((a,i)=>{const d=poly[(i+1)%poly.length],mx=(a[0]+d[0])/2,mz=(a[1]+d[1])/2,pi=pl.findIndex(([[nx,nz],c])=>Math.abs(nx*mx+nz*mz-c)<1e-3);return {a,b:d,n:pl[Math.max(0,pi)][0],len:Math.hypot(d[0]-a[0],d[1]-a[1]),pi};});
  return {poly,edges};
}
/** 界内的全部格子 [q,r]。 */
export function barCells(b){const out=[];for(let q=b[0];q<=b[1];q++)for(let r=b[2];r<=b[3];r++)if(q+r>=b[4]&&q+r<=b[5])out.push([q,r]);return out;}

export { cellXZ, offToAxial, cellSeed, cellPoly, uniform, shrink, edgeNormal, DIRS, AP, SQ3, S, R };
