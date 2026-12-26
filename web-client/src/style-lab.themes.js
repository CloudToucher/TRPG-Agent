import * as THREE from 'three';
import { M, ownStone, hexPts, hexPrism, ngon, prism, box, wedge, octa, volume, grad, put, inlay, seeded, HEX_R as R } from './style-lab.kit.js';
import { TILE_STYLES, slabTile, strataTile } from './style-lab.tiles.js';

// ============================================================================
// STYLE LAB · A — 主题变体：同一套地形，怎样让一张地图“有地方感”。
// 每个主题 = 地块本身的纹样（裂缝 / 熔岩缝 / 风蚀棱）+ 地图范围之外的构筑。
// 这里把 T1–T3 登记进 TILE_STYLES，所以 D 合成图也能直接选主题。
// ============================================================================

/** 贴在石面上的折线裂缝：几段细条首尾相接，平涂。 */
function crack(g,y,ran,mat,width=.04,segs=4){
  const grp=new THREE.Group();grp.rotation.y=ran()*Math.PI;g.add(grp);let x=-R*.6,z=(ran()-.5)*.4;
  for(let i=0;i<segs;i++){const nx=x+R*1.2/segs,nz=Math.max(-.3,Math.min(.3,z+(ran()-.5)*.38));
    inlay(grp,box(Math.hypot(nx-x,nz-z)+width*.6,.012,width),mat,(x+nx)/2,y,(z+nz)/2,-Math.atan2(nz-z,nx-x));x=nx;z=nz;}
}
/** 棋盘外一圈的随机落点：d0–d1 为离最外圈格心的距离。 */
function around(b,ran,d0=1.3,d1=2.8){
  const w=b.maxX-b.minX,h=b.maxZ-b.minZ,p=ran()*(w+h)*2,d=d0+ran()*(d1-d0);
  if(p<w)return [b.minX+p,b.minZ-d,true];if(p<w+h)return [b.maxX+d,b.minZ+p-w,false];
  if(p<2*w+h)return [b.minX+p-w-h,b.maxZ+d,false];return [b.minX-d,b.minZ+p-2*w-h,true];   // 第三项：是否在远侧（可以做高）
}

// ---------------------------------------------------------------- T1 废墟 ---
function splitSlab(g,ran){   // 裂成两半的石板：一半略微下沉、倾斜
  const H=.3,c=.03,h=hexPts(R-c/Math.cos(Math.PI/6)),sub=new THREE.Group();sub.rotation.y=Math.floor(ran()*3)*Math.PI/3;g.add(sub);
  put(sub,grad(prism(h.slice(0,4).map(([x,z])=>[x,z+.055]),H,c),.8,1),M.white);
  put(sub,grad(prism([h[3],h[4],h[5],h[0]].map(([x,z])=>[x,z-.055]),H,c),.8,1),M.pale,0,-.035,0,.025,0,0);
  return {top:H,ticks:[]};
}
function ruinsTile(g,tile,ran){
  if(tile.type==='normal'&&ran()<.28)return splitSlab(g,ran);
  const out=slabTile(g,tile,ran);
  if(tile.type==='normal'){
    if(ran()<.5)crack(g,out.top,ran,M.slate,.035);
    if(ran()<.24){const s=.13+ran()*.1;put(g,box(s,s,s),M.pale,R*.68*(ran()<.5?1:-1),out.top+s/2,(ran()-.5)*.4,0,ran()*1.5,0);}
  }
  return out;
}
function ruinsSurround(root,b){
  const ran=seeded(97);
  // 边缘残垣：远侧一道断墙，墙头参差，偶尔塌成矮基
  for(let x=b.minX-1.3;x<b.maxX+.6;){const w=.8+ran()*.45,h=ran()<.22?.25+ran()*.2:.7+ran()*1.3;
    put(root,grad(box(w,h,.44),.78,1),h<.5?M.pale:M.white,x+w/2,h/2,b.minZ-1.8);
    if(h>1.5)put(root,box(w+.08,.1,.52),M.pale,x+w/2,h+.05,b.minZ-1.8);x+=w+.02;}
  // 石柱列：左侧远边。高的带柱头，矮的是断柱
  for(let z=b.minZ+.2,i=0;z<b.maxZ;z+=2.3,i++){const x=b.minX-1.9,h=[2.7,1.15,.55,1.9][i%4];
    put(root,box(.92,.16,.92),M.pale,x,.08,z);put(root,grad(ngon(8,.31,h),.8,1),M.white,x,.16,z);
    if(h>1.8){put(root,box(.74,.1,.74),M.pale,x,.16+h+.05,z);put(root,box(.9,.14,.9),M.white,x,.16+h+.17,z);}}
  // 倒下的石柱：三节鼓石躺在近侧
  let dx=(b.minX+b.maxX)/2+1.6;for(const [len,ry] of [[1.15,.05],[.9,-.12],[.7,.3]]){put(root,ngon(8,.32,len),M.white,dx,.32,b.maxZ+1.95+ry*1.2,0,ry,Math.PI/2);dx-=len+.16;}
  // 劈开的大石板
  put(root,box(1.5,.2,1.1),M.white,b.maxX+2.0,.16,b.minZ+1.4,0,.3,.1);put(root,box(1.0,.2,1.05),M.pale,b.maxX+2.15,.09,b.minZ+2.75,0,.12,-.06);
  // 散落方块
  for(let i=0;i<Math.round(((b.maxX-b.minX)+(b.maxZ-b.minZ))*1.5);i++){const [x,z]=around(b,ran,1.25,2.9),s=.14+ran()*.3;put(root,box(s,s*(.6+ran()*.4),s),ran()<.3?M.grey:ran()<.5?M.pale:M.white,x,s*.3,z,0,ran()*3,0);}
}

// ---------------------------------------------------------------- T2 火山熔岩 ---
// 四块“会呼吸”的赭红平涂：只改变颜色的明暗，不发光；相位错开，约 18 秒一个来回。
const LAVA=[0,1,2,3].map(()=>ownStone(0xa8432b,.6)),LAVA_LO=new THREE.Color(0x86331f),LAVA_HI=new THREE.Color(0xdd5a2c);
const breathe=t=>LAVA.forEach((m,i)=>m.color.copy(LAVA_LO).lerp(LAVA_HI,.5+.5*Math.sin(t*.35+i*1.6)));
function lavaTile(g,tile,ran){
  const out=strataTile(g,tile,ran,{layers:[[M.black,.09,.985],[M.basalt,.07,1],[M.ink,.15,.97]],seq:[M.ink,M.basalt,M.black],water:LAVA[1],ripple:M.basalt});
  if((tile.type==='normal'||tile.type==='high')&&ran()<.62)crack(g,out.top,ran,LAVA[Math.floor(ran()*4)],.055);
  return out;
}
function lavaSurround(root,b){
  const ran=seeded(31);
  // 远处石碑群：收分的方碑，碑面一道赭红平涂
  const stele=(x,z,h,ry)=>{const s=new THREE.Group(),w=.62+ran()*.3;s.position.set(x,0,z);s.rotation.y=ry;root.add(s);
    put(s,grad(volume([[0,w,.34],[h*.88,w*.8,.27],[h,w*.3,.14]],4),.62,1),M.ink);
    put(s,box(w*.36,h*.22,.03),LAVA[Math.floor(ran()*4)],0,h*.6,.2).castShadow=false;};
  for(let x=b.minX-1.4,i=0;x<b.maxX+1.4;x+=1.25+ran()*.5,i++)stele(x,b.minZ-2.9-(i%2)*1.1-ran()*.4,1.7+ran()*2.3,(ran()-.5)*.5);
  for(let z=b.minZ-.6,i=0;z<b.maxZ;z+=1.6+ran()*.7,i++)stele(b.minX-3.0-(i%2)*1.0,z,1.5+ran()*1.9,Math.PI/2+(ran()-.5)*.5);
  // 熔岩带：贴着远侧两条边的平涂带，上面压几块黑石
  put(root,box(b.maxX-b.minX+4.4,.02,.62),LAVA[0],(b.minX+b.maxX)/2-.3,0,b.minZ-1.62).castShadow=false;
  put(root,box(.62,.02,b.maxZ-b.minZ+2.2),LAVA[2],b.minX-1.72,0,(b.minZ+b.maxZ)/2+.1).castShadow=false;
  for(let i=0;i<7;i++){const far=i%2===0,t=ran();put(root,hexPrism(.24+ran()*.14,.07,0,ran()),M.basalt,far?b.minX-1+t*(b.maxX-b.minX+2):b.minX-1.72,0,far?b.minZ-1.62:b.minZ+t*(b.maxZ-b.minZ));}
  // 玄武岩柱：近侧压低，不挡棋盘
  for(let i=0;i<Math.round(((b.maxX-b.minX)+(b.maxZ-b.minZ))*1.6);i++){const [x,z,far]=around(b,ran,1.3,2.5);if(far)continue;put(root,hexPrism(.3+ran()*.16,.1+ran()*.5,.02,ran()<.5?0:Math.PI/6),ran()<.35?M.ink:M.basalt,x,0,z);}
  return breathe;
}

// ---------------------------------------------------------------- T3 雪原 / 盐湖 ---
const WIND=.55;   // 所有风蚀棱线朝同一个方向
function snowTile(g,tile,ran){
  const out=slabTile(g,tile,ran,{line:M.snowShade,dark:M.snowShade,block:M.frost,water:M.ice});
  if(tile.type==='normal'&&ran()<.55)put(g,wedge(.18+ran()*.1,.045+ran()*.045,.5+ran()*.3),M.white,R*.56*(ran()<.5?1:-1),out.top,(ran()-.5)*.24,0,WIND+(ran()-.5)*.2,0);
  return out;
}
function snowSurround(root,b){
  const ran=seeded(12),n=Math.round(((b.maxX-b.minX)+(b.maxZ-b.minZ))*2.2);
  // 盐壳：贴地的多边形薄板
  for(let i=0;i<n*1.4;i++){const [x,z]=around(b,ran,1.15,4.2);put(root,hexPrism(.34+ran()*.5,.022+ran()*.02,0,ran()*1.05),ran()<.25?M.frost:M.white,x,0,z);}
  // 风蚀棱线：一侧陡、一侧缓的长棱，远侧高、近侧低
  for(let i=0;i<n;i++){const [x,z,far]=around(b,ran,1.5,4.6);put(root,wedge(.5+ran()*.6,(far?.3:.1)+ran()*(far?.6:.22),1.3+ran()*2.6),M.white,x,0,z,0,WIND+(ran()-.5)*.16,0);}
  // 盐晶簇：竖长的八面体
  for(let i=0;i<Math.max(5,n/4);i++){const [x,z,far]=around(b,ran,1.4,3.4);for(let k=0;k<3;k++){const s=(far?.2:.12)+ran()*.2,m=put(root,octa(s),k?M.frost:M.ice,x+(ran()-.5)*.6,s*1.25,z+(ran()-.5)*.6,(ran()-.5)*.4,ran()*3,(ran()-.5)*.4);m.scale.y=1.7;}}
}

Object.assign(TILE_STYLES,{
  T1:{build:ruinsTile,surround:ruinsSurround,title:'主题 · 废墟',bg:0x949a9d,
    note:'A1 石板为底：部分石板裂成两半并下沉，顶面有折线裂缝和碎块。地图之外是参差的断墙、一列带柱头的八棱石柱与断柱、倒下的三节鼓石、劈开的大石板和散落方块。'},
  T2:{build:lavaTile,surround:lavaSurround,title:'主题 · 火山熔岩',bg:0x474a4d,light:{ambient:.66,key:3.3,rim:1.05,floor:0x3d3634},
    note:'A3 断面换成黑 / 玄武 / 墨三层；顶面嵌赭红平涂裂缝，做极慢的明暗呼吸（只变颜色，不发光）。水面变成熔岩池。地图之外是两条熔岩带、远处一群收分方碑和压低的玄武岩柱。'},
  T3:{build:snowTile,surround:snowSurround,title:'主题 · 雪原 / 盐湖',bg:0xdfe6ea,light:{ambient:.62,key:2.6,rim:.9,rimColor:0x9cc0ea,floor:0xa6bed4},
    note:'A1 石板全部提成纯白，刻线与碎块换成极淡的蓝灰，阴影偏冷。地块上有同一风向的小风蚀棱；地图之外是贴地的盐壳多边形、一侧陡一侧缓的长棱线和竖长的盐晶。'},
});
