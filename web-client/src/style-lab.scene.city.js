import * as THREE from 'three';
import { M, stone, prism, hexPrism, box, cone, octa, grad, put, seeded } from './style-lab.kit.js';
import { SCENES, DIRS } from './style-lab.scene.kit.js';
import { TAU, GT, smooth, pick, fullPoly, flat, fieldOf, buildBoard, barPoly, barCells, waterLife, plume, flock, placeUnits, stage, cellXZ, offToAxial, cellSeed, AP, S } from './style-lab.scene.board.js';

// ============================================================================
// S3 — 余风城街口（对照 scenarios/S01/03-场景-街道.md）
// 大灾变第三日，街道遭遇战场景。场景只保留会影响行动的体量。
//   · 中央急救站：整格厚的楼体（barPoly），前门有 Oracle S-7 守区（标记）
//   · 急救站侧巷：绕到后门的路线（侧面小道）
//   · 对面便利店废墟：玻璃门碎，可搜索；部分商品架是掩体
//   · 停车场：三辆车作掩体（整格），车之间有间隙
//   · 路面：水泥地面，车道有黄线，人行道是浅色边带
//   · 布景：一台 Oracle S-7（哨位，不是棋子），远侧一道黑烟柱，废弃街道背景
// ============================================================================

const C={
  void:stone(0x1c1e20,.62), sub:stone(0x2a2d2f,.7), road:stone(0x4b5054,.72), road2:stone(0x44494d,.72), walk:stone(0xcfcfca,.7),
  g1:stone(0x5e6265,.72), g2:stone(0x565a5d,.72), line:stone(0xd9d6c8,.6),
  w1:stone(0xbbbfbf,.7), w2:stone(0xa8adad,.72), roof:stone(0x9a9fa1,.72),
  ink:stone(0x2e3235,.7), dark:stone(0x44484b,.72), glass:stone(0x3b464d,.55),
  orange:M.orange, ochre:M.ochre, pale:M.pale, grey:M.grey,
  car0:stone(0x5a6163,.7), car1:stone(0x2b2f30,.72), car2:stone(0xbbbfbf,.7),
};
const WIND=[Math.cos(-.3),Math.sin(-.3)];
const T={
  void:C.void, sub:C.sub, ground:[C.road,C.road,C.road2],
  rough:[C.g1,C.g2,C.sub,C.g1],
  high:[C.sub,C.walk,C.w1,C.w2],
  liq:{},
  wall(){}  ,
  cover(st,c,y,ran){const{x,z}=c;
    if(c.car){  // 车：一格掩体，低矮硬角
      const mat=[C.car0,C.car1,C.car2][c.car%3],len=1.3+ran()*.1;
      put(st,box(len,.4,.58),mat,x,y+.2,z,0,c.carRy||0,0);
      put(st,box(len*.58,.26,.54),C.glass,x,y+.44,z,0,c.carRy||0,0).castShadow=false;
      for(const sx of [-1,1])for(const sz of [-1,1])put(st,box(.07,.12,.14),C.dark,x+sx*(len/2-.06),y+.08,z+sz*.21,Math.PI/2,0,0);
      return;}
    if(c.shelf){  // 商品架：掩体
      put(st,box(1.0,.62,.22),C.w1,x,y+.31,z,0,c.shelfRy||0,0);
      put(st,box(.96,.04,.18),C.pale,x,y+.62,z,0,c.shelfRy||0,0).castShadow=false;
      for(let k=0;k<3;k++)put(st,box(.12,.1,.16),pick(ran,[C.orange,C.pale,C.grey]),x+Math.cos(c.shelfRy||0)*(k-1)*.3,y+.42,z+Math.sin(c.shelfRy||0)*(k-1)*.3).castShadow=false;
      return;}
    // 通用掩体：废墟碎块
    put(st,box(.8+ran()*.2,.34,.56),C.g2,x,y+.17,z,0,ran(),0);
    put(st,box(.4,.22,.3),C.sub,x+(ran()-.5)*.3,y+.4,z+(ran()-.5)*.2,0,ran()*2,0);},
  deco(st,c,y,ran){
    if(c.line)flat(st,box(.7,.012,.085),C.line,c.x,y+.004,c.z,c.lineRy||0);
    else if(ran()<.08)flat(st,box(.3,.012,.3),C.line,c.x+(ran()-.5)*.5,y+.004,c.z+(ran()-.5)*.5,ran());}
};

function build(scene){
  const f=fieldOf(Array(16).fill('.'.repeat(21)),{'.':{t:'ground'}}),
        {st,dyn,ticks,tags,tag,frame,finish}=stage(scene),ran=seeded(20261125);
  const set=(q,r,o)=>{const c=f.get(q,r);if(c)Object.assign(c,o);};
  const sq=(col,row,o)=>set(...offToAxial(col,row),o);

  // 路面与人行道
  for(const c of f.all()){
    const[x,z]=[c.x,c.z];
    if(Math.abs(z)<3.4){c.t='ground';c.top=GT;}          // 主路
    else{c.t='high';c.lv=1;c.top=GT+.14;}                 // 人行道（稍高）
  }
  // 车道中线
  for(let col=0;col<=20;col+=2){const c=f.off?.(col,8);if(c){c.line=true;c.lineRy=Math.PI/6;}}
  for(let col=0;col<=20;col+=2){const c=f.off?.(col,7);if(c){c.line=true;c.lineRy=Math.PI/6;}}

  // —— 急救站（建筑体）：barPoly 整格厚直墙 ——
  const clinic=[
    [[-5,-3,-7,-5,-99,99],3.6,'front'],    // 正面（左段）
    [[3,5,-7,-5,-99,99],3.6,'front'],      // 正面（右段）
    [[-5,-5,-9,-7,-99,99],3.6,'side'],
    [[5,5,-9,-7,-99,99],3.6,'side'],
    [[-5,5,-9,-9,-99,99],3.6,'back'],
  ];
  clinic.forEach(([b,h,face])=>{
    barCells(b).forEach(([q,r])=>{const c=f.get(q,r);if(c){c.t='wall';c.full=true;c.top=GT+h;c.peak=GT+h;}});
    const P=barPoly(b).poly;
    put(st,grad(prism(P,h-.12,0),.86,1),C.w1,0,GT+.12,0);
    flat(st,prism(barPoly(b,.06).poly,.06,0),C.roof,0,GT+h,0);
    // 玻璃窗嵌片（侧面）
    if(face==='front'){const[x0,,z0]=cellXZ(...barCells(b)[0]);
      flat(st,box(.02,.8,Math.abs(b[1]-b[0])*1.5*S-.3),C.glass,barPoly(b).poly.reduce((a,p)=>a[0]+p[0]<0?a:p,[[-99,0]])[0],GT+.9,barPoly(b).poly.reduce((a,p)=>a[1]+p[1]<0?a:p,[[-99,-99]])[1]).castShadow=false;}
  });
  // 屋顶设备
  for(let i=0;i<3;i++){const a=ran()*TAU,d=1.5+ran()*1.5,by=GT+3.6+.1;
    put(st,box(.4+ran()*.2,.18+ran()*.14,.3),C.w2,Math.cos(a)*d,by+.09,Math.sin(a)*d-.6*S);put(st,box(.06,.24,.06),C.dark,Math.cos(a)*d,by,Math.sin(a)*d-.6*S);}

  // —— Oracle S-7 哨位标记：门前守区的一格有橙色六边形 ——
  {const grd=f.get(...offToAxial(0,6));if(grd){flat(st,hexPrism(.68,.006,0),C.orange,grd.x,grd.top+.004,grd.z);
    // S-7 外形：双足机械，简化版
    const bot=GT+.15;put(st,box(.6,1.1,.46),C.g1,grd.x,bot+.55,grd.z);
    put(st,box(.52,.72,.4),C.dark,grd.x,bot+1.44,grd.z);put(st,box(.56,.14,.44),C.g2,grd.x,bot+1.84,grd.z);
    for(const sx of [-1,1]){put(st,box(.14,.96,.14),C.g1,grd.x+sx*.24,bot+.48,grd.z);put(st,box(.22,.18,.18),C.g2,grd.x+sx*.24,bot-.01,grd.z);}
    for(const sx of [-1,1])put(st,box(.08,.44,.08),C.dark,grd.x+sx*.16,bot+1.72,grd.z);  // 臂
    flat(st,hexPrism(.12,.006,0),C.cyan,grd.x,bot+1.4,grd.z-.22).castShadow=false;  // 传感器
    tags.push({text:'Oracle S-7 · 守区',at:new THREE.Vector3(grd.x,bot+2.3,grd.z)});}}

  // —— 便利店废墟（对面）——
  barCells([-3,3,3,5,-99,99]).forEach(([q,r])=>{const c=f.get(q,r);if(c){c.t='wall';c.full=true;c.top=GT+2.8;}});
  put(st,grad(prism(barPoly([-3,3,3,5,-99,99]).poly,2.68,0),.86,1),C.w2,0,GT+.12,0);
  flat(st,prism(barPoly([-3,3,3,5,-99,99],.06).poly,.06,0),C.g2,0,GT+2.8,0);
  flat(st,box(.02,.7,3*1.5*S-.2),C.glass,barPoly([-3,3,3,5,-99,99]).edges[0].a[0],GT+.9,barPoly([-3,3,3,5,-99,99]).edges[0].a[1]).castShadow=false;
  // 玻璃门碎（前面两格）：摆破碎玻璃片
  for(let i=0;i<6;i++){const a=ran()*TAU,d=.4+ran()*.5;flat(st,box(.3+ran()*.2,.006,.2+ran()*.15),C.glass,Math.cos(a)*d,GT+.003,Math.sin(a)*d+4.5*S,ran());}
  // 商品架掩体
  for(const[col,row] of [[0,4],[2,4],[-1,4]]){sq(col,row,{t:'cover',shelf:true,shelfRy:ran()<.5?0:Math.PI/6});}

  // —— 停车场（路旁）——
  for(const[col,row,carRy] of [[6,2,Math.PI/6],[8,2,0],[-2,12,.2],[-4,11,Math.PI/6+.1]]){
    sq(col,row,{t:'cover',car:true,carRy});}

  // —— 侧巷（后门路线）——
  for(let col=5;col<=8;col++){sq(col,9,{t:'high',lv:1,top:GT+.14});}  // 巷口人行道降回路面
  for(let col=5;col<=8;col++){sq(col,10,{t:'high',lv:1,top:GT+.14});}

  // —— 外围建筑体量（不细画，只做体块）——
  for(const[b,h] of [
    [[-9,-7,2,6,-99,99],3.2],     // 左楼
    [[7,9,2,6,-99,99],2.8],       // 右楼
    [[-9,-7,9,13,-99,99],2.6],    // 左后楼
    [[7,9,9,13,-99,99],3.0],      // 右后楼
  ]){
    barCells(b).forEach(([q,r])=>{const c=f.get(q,r);if(c){c.t='wall';c.full=true;c.top=GT+h;}});
    put(st,grad(prism(barPoly(b).poly,h-.12,0),.84,1),C.w2,0,GT+.12,0);
    flat(st,prism(barPoly(b,.06).poly,.04,0),C.roof,0,GT+h,0);}

  buildBoard(st,f,T);

  // —— 布景：烟柱 + 乌鸦 ——
  plume(dyn,ticks,ran,{x:14,y:GT+.2,z:-16,n:12,rise:8,drift:9,size:[.4,2.4],c0:0x2b2e31,c1:0x9aa0a3,period:44,wind:WIND});
  plume(dyn,ticks,ran,{x:-8,y:GT+.2,z:14,n:7,rise:5,drift:7,size:[.2,1.2],c0:0x2b2e31,c1:0x9aa0a3,period:30,wind:WIND});
  flock(dyn,ticks,ran,{n:7,x:4,z:-8,y:8,r:[4,8],mats:[C.dark,C.sub],speed:.22,size:.11});

  placeUnits(st,f,[
    ['gunner','party',3,8],['shield','party',4,9],['healer','party',3,11],
    ['warlock','enemy',10,2],['beast','enemy',11,6]
  ],{enemy:[10,2],party:[4,9]});

  const T2=(text,col,row,dy)=>tag(text,f.get(...offToAxial(col,row)),dy);
  T2('急救站',0,-6,.5);T2('前门守区（S-7）',0,6,.2);T2('侧巷 · 通往后门',6,9,.3);T2('便利店废墟',0,4,.5);T2('停车场 · 车作掩体',7,2,.3);T2('人行道',0,10,.2);
  tags.push({text:'后门',at:new THREE.Vector3(cellXZ(...offToAxial(0,-10))[0],GT+1.5,cellXZ(...offToAxial(0,-10))[1])});
  return finish(frame(f.all().filter(c=>c.zone==='board'),[[-12,0,-14],[14,4,-14]]));
}

SCENES.S3={title:'余风城街口',bg:0x62676a,az:.5,el:.7,fit:.74,light:{ambient:.6,key:3.2,rim:1.1,floor:0x4a4744},build,
  shots:[['全景',{az:.5,el:.7,zoom:1}],['急救站前门',{az:.5,el:.74,zoom:2.6,at:[0,0,.5]}],['侧巷后门',{az:-.3,el:.6,zoom:3.2,at:[5,-9,.5]}],['便利店',{az:.8,el:.6,zoom:3.4,at:[0,5,.5]}]],
  note:'余风城街口。对准 S01 场景03：急救站入口正面（Oracle S-7 守区标记）、侧巷通往后门、对面便利店废墟（玻璃碎、商品架掩体）、路旁停车场（车作掩体）。楼体全用 barPoly 整格厚直墙，只建体量不堆细节。布景：两道黑烟柱、乌鸦盘旋。'};
