import * as THREE from 'three';
import { M, stone, prism, hexPrism, box, cyl, cone, grad, put, seeded } from './style-lab.kit.js';
import { SCENES } from './style-lab.scene.kit.js';
import { TAU, smooth, lerp, pick, irregular, flat, landOf, facetStone, drift, steamAt, flock, stage } from './style-lab.scene.board.js';

// ============================================================================
// STYLE LAB · S6 — 巨木林
// 在一片巨木林里打仗应该是什么样？——树就是地形。
//   · 活着的巨树：树干二十米粗，往上直接出了画面；板根像山脊一样铺开几十米，根与根之间是洼地，顺着根脊能一路走到树干脚下。
//   · 巨树桩：一座年轮铺成的高台（绕着它的一条粗根是上去的坡道）；一座空心的，缺口进去，里面积着一潭水，桩沿是一圈环形高地。
//   · 倒木：一根倒下的巨木横跨整张图，在中段架过河谷——上面是一条高高在上的长桥，底下的河照样流。
//   · 河谷：河从左后方的高地流下来，中途一道瀑布，切出一条两岸陡峭的谷；只有两处浅滩和倒木能过。
//   · 层孔菌：最大那棵树的树干上，一圈圈菌盖盘旋而上，是通往高处的台阶。
// 整片林地都是地图（约 150 米 × 115 米）：格线常态隐藏，地形网格直接取每格的格心与顶点；坡缓的地方都能站，陡坡与树干不行。
// 微动态：瀑布与水雾、河面顺流的白沫与落叶、漂浮的孢子与落叶、林间的鸟。
// ============================================================================

const C={
  bark:stone(0x4f4338,.74), barkDark:stone(0x3a312a,.74), barkHi:stone(0x6b5a49,.72), wood:stone(0xcdbb9c,.7), woodDark:stone(0xa99673,.72),
  cap:stone(0xe9e3d3,.68), capUnder:stone(0xb98a62,.7), stem:stone(0xd8d1c0,.7), fern:stone(0x5f8f62,.7), fernHi:stone(0x7fae78,.68), fernDark:stone(0x3f6a4c,.72),
  rock:stone(0x5c615e,.72), foam:stone(0xeef6f3,.55), mist:stone(0xe6efec,.6), leaf:stone(0x9cc48a,.66), spore:stone(0xf2ecd8,.62), bird:M.orange, land:facetStone(.74),
};
const col=h=>new THREE.Color(h), K={low:col(0x26332c),mid:col(0x3b4d3d),high:col(0x56684c),moss:col(0x6c8658),earth:col(0x2a2e29),bark:col(0x54463a),barkHi:col(0x76634f),
  wood:col(0xd3c2a3),ring:col(0xa48f6c),water:col(0x93cbc2),deep:col(0x5fa59d),foam:col(0xeaf4f1),path:col(0x8a7862)};
// —— 河：一条折线，带累计长度 ——
const RV=[[-42,-28],[-30,-22],[-21,-14],[-12,-9],[-4,-3],[4,2],[11,9],[21,14],[30,17],[44,23]],RL=[0];
for(let i=1;i<RV.length;i++)RL.push(RL[i-1]+Math.hypot(RV[i][0]-RV[i-1][0],RV[i][1]-RV[i-1][1]));
function river(x,z){let bd=1e9,bt=0;for(let i=1;i<RV.length;i++){const [x0,z0]=RV[i-1],[x1,z1]=RV[i],dx=x1-x0,dz=z1-z0,L=dx*dx+dz*dz,u=Math.min(1,Math.max(0,((x-x0)*dx+(z-z0)*dz)/L)),d=Math.hypot(x-x0-dx*u,z-z0-dz*u);
  if(d<bd){bd=d;bt=(RL[i-1]+u*Math.sqrt(L))/RL[RL.length-1];}}return [bd,bt];}
const FALL=.27,level=t=>t<FALL?3.6-.3*t/FALL:1.65-1.2*(t-FALL)/(1-FALL),ford=t=>(t>.5&&t<.56)||(t>.8&&t<.86);
const riverAt=t=>{const s=t*RL[RL.length-1];let i=1;while(i<RV.length-1&&RL[i]<s)i++;const u=(s-RL[i-1])/(RL[i]-RL[i-1]);return [lerp(RV[i-1][0],RV[i][0],u),lerp(RV[i-1][1],RV[i][1],u)];};
// —— 树 ——  [x, z, 树干半径, 根脊条数, 相位, 根长, 根高, 树高(0=只算根，不立树干)]
const TREES=[[-27,-9,4.4,6,.4,12,4.4,38],[-3,-24,5.6,7,1.1,13,4.8,40],[19,-19,4.6,6,2.2,12,4.4,38],[34,-6,3.6,5,.9,9,3.6,34],[-36,3,3.4,5,2.9,8,3.4,32],
  [-14,-1,5.2,7,.2,5,1.7,0],[19,2,6.2,8,1.3,5,1.9,0]];
const STUMPS=[{x:-14,z:-1,R:5.2,H:3.2},{x:19,z:2,R:6.2,H:4.8,inner:3.9,gap:2.35}];
const TRUNKS=[[-38,-15,1.6,26],[-17,-26,1.8,28],[8,-28,1.5,24],[31,-23,1.9,28],[39,4,1.4,22],[27,-9,1.3,24],[-10,-15,1.4,26],[12,-14,1.6,26],[-21,-21,1.3,22],
  [-25,11,1.3,2.2],[1,15,1.5,3],[28,9,1.2,1.8],[-7,22,1.4,2.6],[15,21,1.2,2]];
const LOG={a:[-34,19],b:[11,-.7],y:3.5,r0:2.6,r1:2.35};
const base=(x,z)=>2.7+.7*Math.sin(x*.13+1)*Math.cos(z*.11)+.34*Math.sin(x*.31+z*.2)+2.3*smooth(-2,-22,z)*smooth(14,-18,x)+2.4*Math.exp(-((x-3)**2+(z-20)**2)/46)-1.3*Math.exp(-((x+9)**2+(z-12)**2)/30)+1.8*Math.exp(-((x-31)**2+(z-12)**2)/40);
const adiff=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));

function shape(x,z){
  for(const s of STUMPS){const d=Math.hypot(x-s.x,z-s.z);if(d>=s.R)continue;const b0=base(s.x,s.z),th=Math.atan2(z-s.z,x-s.x);
    if(!s.inner||(d>=s.inner&&adiff(th,s.gap)>.2))return {h:b0+s.H,kind:'wood',flat:true,walk:true,tag:{ring:d}};
    if(d<2.3)return {h:b0+.9,kind:'water',flat:true,walk:d>1.2,tag:{deep:d<1.2}};
    return {h:b0+.62+Math.max(0,d-2.3)*.12,kind:'moss',walk:true};}
  for(const [tx,tz,R,,,,Hr,H] of TREES)if(H&&Math.hypot(x-tx,z-tz)<R-.2)return {h:base(x,z)+Hr*.9,kind:'trunk',walk:false};
  for(const [tx,tz,R] of TRUNKS)if(Math.hypot(x-tx,z-tz)<R+.15)return {h:base(x,z)+.5,kind:'trunk',walk:false};
  let root=0;for(const [tx,tz,R,k,ph,len,Hr] of TREES){const d=Math.hypot(x-tx,z-tz);if(d>R+len)continue;
    root=Math.max(root,Hr*Math.pow(smooth(R+len,R+.4,d),1.25)*(.26+.74*Math.pow(Math.max(0,Math.cos(k*Math.atan2(z-tz,x-tx)+ph)),1.6)));}
  let h=base(x,z)+root;const [d,t]=river(x,z),lv=level(t),f=ford(t);
  if(d<1.25)return {h:lv,kind:'water',flat:true,walk:f||d>.6,tag:{deep:!f&&d<.6,t}};
  const hv=lv+.3+(d-1.25)*(f?.3:1.15);if(hv<h)return {h:hv,kind:f?'ford':'bank',tag:{root:0}};
  return {h,tag:{root:Math.min(1,root/2.2),bark:STUMPS.some(s=>Math.hypot(x-s.x,z-s.z)<s.R+1.4)}};
}

function build(scene){
  const {st,dyn,ticks,tags,frame,finish}=stage(scene),ran=seeded(20261120);
  const L=landOf({cols:[-30,30],rows:[-21,20],shape,inside:(x,z)=>Math.pow(Math.abs(x)/40,4)+Math.pow(Math.abs(z+1)/30,4)<1+.14*Math.sin(x*.4)*Math.cos(z*.33)});
  // 上树桩 / 上倒木的坡道：绕着树桩盘上去的一条粗根
  const spiral=(s,a0,a1,h1,rr=1.1)=>{const b0=base(s.x,s.z),pts=[];for(let k=0;k<=14;k++){const a=lerp(a0,a1,k/14),r=s.R+rr;pts.push([s.x+Math.cos(a)*r,s.z+Math.sin(a)*r,lerp(base(s.x+Math.cos(a0)*r,s.z+Math.sin(a0)*r),b0+h1,k/14)]);}return L.carve(pts,'ramp');};
  spiral(STUMPS[0],2.9,.9,3.2);spiral(STUMPS[1],-.5,1.15,4.8);
  // 顺着一条根脊走到树干脚下（每棵活树各一条）
  for(const [i,n] of [[0,1],[1,1],[2,1]]){const [x,z,R,k,ph,len,Hr]=TREES[i],th=(TAU*n-ph)/k,pts=[];for(let j=0;j<=10;j++){const r=lerp(R+len,R+1.1,j/10),px=x+Math.cos(th)*r,pz=z+Math.sin(th)*r;pts.push([px,pz,base(px,pz)+Hr*Math.pow(j/10,1.25)*.98]);}L.carve(pts,'ramp');}
  const topY=LOG.y+2.5;L.carve([[19,-9,base(19,-9)],[16,-7.5,4],[13.2,-5,5],[11.6,-2,topY]],'ramp');L.carve([[-29,26,base(-29,26)],[-32,24.5,4],[-34,22.5,5],[-34.2,19.8,topY]],'ramp');
  const grid=L.mesh(st,{mat:C.land,skirtColor:0x1a201c,noise:.3,color:(c,y,ny,out)=>{
    if(c.kind==='water'){if(ny<.9)out.copy(K.foam);else out.copy(c.tag.deep?K.deep:K.water);return;}
    if(c.kind==='wood'){out.copy(K.wood).lerp(K.ring,(.5+.5*Math.sin(c.tag.ring*5.2))*.55);if(ny<.8)out.copy(K.bark);return;}
    if(c.kind==='ramp'){out.copy(K.path);return;}
    if(c.tag?.bark&&ny<.86){out.copy(K.bark);return;}                                           // 树桩的侧壁是树皮
    out.copy(y<2.2?K.low:K.mid).lerp(K.high,smooth(2.6,5.6,y));if(c.kind==='moss'||(c.walk&&ny>.97))out.lerp(K.moss,.4);
    const rt=c.tag?.root||0;if(rt>.05)out.lerp(ny>.8?K.barkHi:K.bark,Math.min(1,rt*1.3));else out.lerp(K.earth,(1-smooth(.5,.92,ny))*.7);}});
  dyn.add(grid);
  // —— 活着的巨树：十边的树干直接出画面；树干上几道竖脊 ——
  for(const [x,z,R,,,,Hr,H] of TREES){if(!H)continue;const j=seeded(x*31+z*17+3),y0=base(x,z)+Hr*.5;put(st,grad(prism(irregular(j,10,R,.07),H,0),.5,1),C.bark,x,y0,z);
    for(let k=0;k<5;k++){const a=j()*TAU;put(st,box(.5,H*.7,.9),C.barkDark,x+Math.cos(a)*(R-.15),y0+H*.35,z+Math.sin(a)*(R-.15),0,-a,0);}}
  for(const [x,z,R,H] of TRUNKS){const j=seeded(x*13+z*7+1),y0=base(x,z);put(st,grad(prism(irregular(j,8,R,.1),H,0),.5,1),H>10?C.bark:C.barkDark,x,y0,z);if(H<10)flat(st,prism(irregular(j,8,R*.86,.1),.05,0),C.woodDark,x,y0+H,z);}
  // —— 层孔菌：绕着最大那棵树盘旋而上的菌盖台阶 ——
  {const [x,z,R]=TREES[1],b0=base(x,z)+2;for(let k=0;k<8;k++){const a=.25+k*.38,r=R+1.1,py=b0+1.6+k*1.15,j=seeded(k+5);
    put(st,prism(irregular(j,6,1.9-k*.06,.14),.42,.06),C.cap,x+Math.cos(a)*r,py,z+Math.sin(a)*r,0,-a,0);put(st,prism(irregular(j,6,1.5,.14),.3,0),C.capUnder,x+Math.cos(a)*(r-.2),py-.3,z+Math.sin(a)*(r-.2),0,-a,0);}
    tags.push({text:'层孔菌台阶',at:new THREE.Vector3(x+3,b0+6,z+6)});}
  // —— 倒木：横跨全图的一座长桥，中段架过河谷 ——
  {const {a,b,y,r0,r1}=LOG,dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz),yaw=Math.atan2(-dz,dx),mx=(a[0]+b[0])/2,mz=(a[1]+b[1])/2,ux=dx/len,uz=dz/len;
    put(st,cyl(r1,r0,len,8),C.bark,mx,y,mz,0,yaw,-Math.PI/2);put(st,box(len-1,.14,2.5),C.wood,mx,topY-.07,mz,0,yaw,0);                    // 树身 + 顶上磨平的一条桥面
    for(let k=0;k<7;k++)flat(st,box(.08,.02,2.4),C.woodDark,a[0]+ux*(4+k*6.2),topY+.01,a[1]+uz*(4+k*6.2),yaw);
    const rp=put(st,prism(irregular(seeded(8),9,5.4,.22),1.3,0),C.barkDark,a[0]-ux*.9,y,a[1]-uz*.9,0,yaw,Math.PI/2);                       // 翻起的根盘
    for(let k=0;k<7;k++){const an=k*TAU/7+.3,m=put(st,box(.5,3.4,.5),C.bark,a[0]-ux*1.4-uz*Math.cos(an)*4.6,y+Math.sin(an)*4.6,a[1]-uz*1.4+ux*Math.cos(an)*4.6);m.rotation.order='YXZ';m.rotation.set(Math.PI/2-an,yaw,0);}
    for(const [u,s,h] of [[.3,1,3.2],[.55,-1,2.6],[.72,1,2.2]])put(st,cyl(.5,.8,h,6),C.barkDark,a[0]+dx*u-uz*s*1.8,y+2,a[1]+dz*u+ux*s*1.8,s*.5*uz,0,-s*.5*ux);   // 断枝
    tags.push({text:'倒木长桥',at:new THREE.Vector3(mx,topY+.4,mz)},{text:'翻起的根盘',at:new THREE.Vector3(a[0]-2,y+5.6,a[1])});}
  // —— 巨型蘑菇：三朵一丛，高低错落 ——
  for(const [x,z] of [[-22,23],[4,12],[28,5],[-36,-12]]){const j=seeded(x*5+z*3);for(let k=0;k<3;k++){const a=k*2.1+j(),d=k?2.3:0,px=x+Math.cos(a)*d,pz=z+Math.sin(a)*d,h=1.1+k*.85,b0=base(px,pz);
    put(st,hexPrism(.42,h,.03,j()),C.stem,px,b0,pz);put(st,prism(irregular(j,7,1.9-k*.3,.12),.4,.08),C.cap,px,b0+h,pz);put(st,prism(irregular(j,7,1.3,.12),.22,0),C.capUnder,px,b0+h-.22,pz);}}
  // 蕨丛与石头：只长在能站人的缓地上
  const cells=[...L.land.values()];
  for(const c of cells){if(!c.walk||c.kind||(c.tag?.root||0)>.12)continue;const j=seeded((c.q*928371+c.r*1237)>>>0),n=Math.sin(c.x*.37+1.3)*Math.cos(c.z*.41);
    if(n>.35&&j()<.75)for(let i=0;i<2+Math.floor(j()*2);i++){const a=j()*TAU,d=j()*.5,m=put(st,cone(.2+j()*.14,.6+j()*.45,4),pick(j,[C.fern,C.fernHi,C.fernDark]),c.x+Math.cos(a)*d,c.y+.3,c.z+Math.sin(a)*d,(j()-.5)*.5,j()*3,(j()-.5)*.5);m.castShadow=false;}
    else if(j()<.025){put(st,hexPrism(.4+j()*.3,.4+j()*.5,.04,j()),C.rock,c.x,c.y-.05,c.z);}}
  // —— 微动态：瀑布、河面、孢子与落叶、鸟 ——
  const [fx,fz]=riverAt(FALL),[gx,gz]=riverAt(FALL+.012),fdx=gx-fx,fdz=gz-fz,fl=Math.hypot(fdx,fdz),ry=Math.atan2(fdx,fdz);
  for(let i=0;i<14;i++){const m=flat(dyn,box(.1+ran()*.14,.5+ran()*.5,.02),ran()<.6?C.foam:C.mist,0,0,0,ry),o=(ran()-.5)*2,y0=ran(),v=.5+ran()*.3;
    ticks.push(t=>{const u=(y0+v*t)%1,e=smooth(0,.2,u)*smooth(1,.8,u);m.position.set(fx+fdx/fl*(u*1.7)-fdz/fl*o,level(FALL-.01)-u*1.7+.1,fz+fdz/fl*(u*1.7)+fdx/fl*o);m.scale.set(1,Math.max(.001,e),1);});}
  steamAt(dyn,ticks,ran,gx+fdx/fl*1.6,level(FALL+.02),gz+fdz/fl*1.6,{n:4,h:2,k:2.2,mat:C.mist,wind:[.5,.3],period:5});
  for(let i=0;i<70;i++){const leaf=i%4===0,m=flat(dyn,leaf?prism(irregular(ran,5,.12,.3),.02,0):box(.26+ran()*.2,.012,.035),leaf?C.leaf:C.foam,0,0,0),t0=ran(),v=.012+ran()*.008,lat=(ran()-.5)*1.5,sp=ran()*3;
    ticks.push(t=>{const u=(t0+t*v)%1,[x,z]=riverAt(u),[x2,z2]=riverAt(Math.min(1,u+.004)),dx=x2-x,dz=z2-z,d=Math.hypot(dx,dz)||1;
      m.position.set(x-dz/d*lat,level(u)+.03,z+dx/d*lat);m.rotation.y=leaf?sp+t*.2:Math.atan2(-dz,dx);m.scale.setScalar(Math.max(.001,smooth(0,.03,u)*smooth(1,.97,u)));});}
  drift(dyn,ticks,ran,{n:110,mats:[C.spore,C.leaf,C.fernHi],center:[0,-2],W:80,B:30,y:[3.5,11],size:[.03,.07],v:[.25,.6],wind:[.8,.6],fall:1.4});
  flock(dyn,ticks,ran,{n:9,x:4,z:-6,y:11,r:[7,13],mats:[C.bird],speed:.2,size:.12});
  // 标注与取景
  const T=(text,x,z,dy=.4)=>{const c=L.at(x,z);tags.push({text,at:new THREE.Vector3(x,(c?c.y:base(x,z))+dy,z)});};
  T('巨树 · 板根成脊',-27,-2,1.2);T('巨树桩 · 年轮高台',-14,-1);T('绕桩而上的粗根',-19.5,2.5,.3);T('空心树桩 · 环形桩沿',23.5,5.5);T('桩内水潭',19,2,.3);T('缺口',14.6,6.4,.3);
  T('瀑布',...riverAt(FALL+.01),.8);T('河谷 · 两岸陡',...riverAt(.4),.3);T('浅滩',...riverAt(.53),.3);T('浅滩',...riverAt(.83),.3);T('巨型蘑菇',4,12,2.6);T('林间缓地 · 可站',-3,8,.2);
  const out=finish(frame([],[[-40,0,-30],[40,11,29]]));out.toggles=[['格线 显 / 隐',on=>{grid.visible=on;}]];return out;
}

SCENES.S6={title:'巨木林',bg:0x1f2925,az:.5,el:.62,fit:.62,light:{ambient:.72,key:3.2,rim:1.1,rimColor:0xbfe6d0,floor:0x25332b},build,
  shots:[['全景',{az:.5,el:.62,zoom:1}],['倒木长桥',{az:.9,el:.5,zoom:2.4,at:[-4,5,4]}],['空心树桩',{az:.3,el:.7,zoom:3,at:[19,2,5]}],['年轮高台',{az:.7,el:.6,zoom:3,at:[-14,-1,5]}],['层孔菌台阶',{az:.15,el:.4,zoom:2.6,at:[-3,-19,9]}],['瀑布与河谷',{az:.8,el:.55,zoom:2.8,at:[-18,-12,3]}]],
  note:'树就是地形。活着的巨树树干二十米粗、直接出画面，板根像山脊一样铺开，顺着根脊能走到树干脚下；两座巨树桩，一座是年轮铺成的高台（绕桩而上的粗根是坡道），一座空心、从缺口进去里面有一潭水、桩沿是环形高地；一根倒木横跨全图，中段架过河谷成一座长桥；河从左后高地流下，中途一道瀑布，两岸陡峭，只有两处浅滩和倒木能过；最大那棵树上层孔菌盘旋而上。整片林地都是地图（约 150 × 115 米），格线常态隐藏，点“格线”显示可站立的格子。'};
