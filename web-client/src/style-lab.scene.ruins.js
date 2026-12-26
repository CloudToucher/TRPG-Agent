import * as THREE from 'three';
import { M, stone, ownStone, prism, hexPrism, box, cyl, tetra, grad, put, seeded } from './style-lab.kit.js';
import { SCENES, DIRS } from './style-lab.scene.kit.js';
import { TAU, GT, smooth, pick, fullPoly, irregular, flat, fieldOf, buildBoard, pit, column, waterLife, drift, plume, flock, placeUnits, stage, cellXZ, offToAxial, cellSeed, cellPoly, uniform, shrink, AP } from './style-lab.scene.board.js';

// ============================================================================
// STYLE LAB · S5 — 末日废墟（被轰炸过的城区）
// 还是一张战棋地图：地形只有几种，每种一格一种形体——
//   混凝土地面 / 瓦砾（崎岖）/ 弹坑（下沉两级的坑格，有的积了水）/ 断墙（整格占满的墙体，顶上参差）/ 塌落的楼板（高台）/ 倒伏的板（掩体）。
// 布景是从棋盘长出去的大块：左上角一只吞掉街角的巨型弹坑（同一套六边格一圈圈下沉，坑底插着一枚未爆弹），
// 远侧一道被炸断的高架桥（一跨塌落下来，落点就是棋盘上的高台），桥后是只剩骨架的残楼。
// 微动态：两股烟柱、随风的灰烬与纸屑、弹坑积水的涟漪、盘旋的乌鸦、吊在断桥上的一块板。
// ============================================================================

const C={
  void:stone(0x1c1e20,.62), sub:stone(0x2a2d2f,.7), soot:stone(0x232527,.7), g1:stone(0x5e6265,.72), g2:stone(0x565a5d,.72), dark:stone(0x44484b,.72),
  wallLo:stone(0x6c7073,.72), wall:stone(0x8d9092,.72), wallHi:stone(0xa8aaab,.72), pale:stone(0xc2c3c2,.72), rust:M.ochre, ember:M.orange,
  pool:stone(0x6d979b,.5), poolDeep:stone(0x4f7a80,.5), foam:stone(0xdfe9ea,.55),
};
const T={void:C.void,sub:C.sub,ground:[C.g1,C.g1,C.g2],rough:[C.dark,C.g2,C.sub,C.dark],high:[C.dark,C.wallLo,C.wall,C.wallHi],
  liq:{pool:{tone:L=>L.deep?C.poolDeep:C.pool,bank:C.dark,bed:C.sub}},
  // 断墙：整格占满的墙身 + 顶上三块高低不一的残段（有的整块缺失），偶尔露出两根锈钢筋。相邻墙格贴边连成一道墙。
  wall(st,c,ran){const {x,z}=c,J=[(ran()-.5)*.3,(ran()-.5)*.3],a=ran()<.5?0:1;let peak=1;
    put(st,grad(prism(fullPoly,1,0),.62,1),C.wallLo,x,0,z);
    for(let i=0;i<3;i++){const k=a+i*2,h=ran()<.22?0:.3+ran()*1.5;if(!h)continue;
      put(st,grad(prism(shrink([J,fullPoly[k%6],fullPoly[(k+1)%6],fullPoly[(k+2)%6]],.02),h,0),.82,1),pick(ran,[C.wall,C.wall,C.wallHi]),x,1,z);
      if(h>1.1&&ran()<.5)for(const o of [-.1,.12])put(st,box(.03,.34,.03),C.rust,x+fullPoly[(k+1)%6][0]*.55+o,1+h+.15,z+fullPoly[(k+1)%6][1]*.55,0,0,o);
      peak=Math.max(peak,1+h);}
    c.peak=peak;},
  // 掩体：一块斜靠在碎块上的楼板。
  cover(st,c,y,ran){const a=ran()*TAU;put(st,box(.98,.1,.64),C.wallHi,c.x,y+.26,c.z,0,a,.48);put(st,box(.42,.34,.5),C.wall,c.x+Math.cos(a)*.3,y+.17,c.z-Math.sin(a)*.3,0,a,0);put(st,box(.2,.14,.2),C.wallLo,c.x-Math.cos(a)*.42,y+.07,c.z+Math.sin(a)*.42,0,a+.6,0);},
  deco(st,c,y,ran){const {x,z}=c;
    if(c.vent){flat(st,prism(irregular(ran,7,.62,.2),.008,0),C.soot,x,y+.002,z);for(let i=0;i<4;i++){const a=ran()*TAU,d=.15+ran()*.3;put(st,box(.12+ran()*.1,.07+ran()*.08,.1),i%2?C.soot:C.ember,x+Math.cos(a)*d,y+.05,z+Math.sin(a)*d,0,a,0);}return;}
    if(ran()<.3){let px=-.5,pz=(ran()-.5)*.4;const rot=ran()*Math.PI,cs=Math.cos(rot),sn=Math.sin(rot);   // 折线裂缝
      for(let i=0;i<4;i++){const nx=px+.25,nz=Math.max(-.3,Math.min(.3,pz+(ran()-.5)*.4)),mx=(px+nx)/2,mz=(pz+nz)/2,an=Math.atan2(nz-pz,nx-px);flat(st,box(Math.hypot(nx-px,nz-pz)+.02,.012,.04),C.sub,x+mx*cs-mz*sn,y+.004,z+mx*sn+mz*cs,-(an+rot));px=nx;pz=nz;}}
    else if(ran()<.22){const s=.07+ran()*.08;put(st,box(s*1.4,s,s),pick(ran,[C.wallLo,C.dark]),x+(ran()-.5)*.8,y+s/2,z+(ran()-.5)*.8,0,ran()*3,0);}},
  roughDeco(st,c,ran){for(let i=0;i<3;i++){const a=ran()*TAU,d=.2+ran()*.4,s=.08+ran()*.1;put(st,box(s*1.5,s,s),pick(ran,[C.wallLo,C.wall,C.dark]),c.x+Math.cos(a)*d,.36+s*.3,c.z+Math.sin(a)*d,ran()*.5,a,0);}},
};
// . 地面  r 瓦砾  o/O 弹坑（浅 / 深）  w/W 积水的弹坑  # 断墙  c 掩体  h/H 塌落的楼板  v 余烬
const LEGEND={'.':{t:'ground'},r:{t:'rough'},o:{t:'pit',top:.17},O:{t:'pit',top:.05},'#':{t:'wall'},c:{t:'cover'},h:{t:'high',lv:1},H:{t:'high',lv:2},v:{t:'ground',vent:true},
  w:{liq:{kind:'pool',level:.15}},W:{liq:{kind:'pool',level:.15,deep:true}}};
const MAP=[
  '^^^..#..r....hHH^',
  '^^..c#.....r.hH.^',
  '^...##r..oo....c.',
  '.r.....ooOoo.##..',
  '..c...r.oOOo..#.r',
  '##.##..rooo.c.#v.',
  '#....c........r..',
  '#.r......##.##...',
  '..#..www.#....c.#',
  '.c#.wwWww...r..##',
  '..v.wwWWw.c......',
  'r.##.www..#.#.r..',
  '....r.....#.#....',
];
const UNITS=[['gunner','party',1,7],['shield','party',3,6],['healer','party',1,8],['warlock','enemy',14,1],['boss','enemy',12,3],['beast','enemy',11,6],['beast','enemy',15,6]];
const WIND=[Math.cos(-.3),Math.sin(-.3)];

function build(scene){
  const f=fieldOf(MAP,LEGEND),{st,dyn,ticks,tags,tag,frame,finish}=stage(scene),ran=seeded(20261114);
  // —— 巨型弹坑：吞掉左上街角。同一套六边格，离坑心越近越低；坑沿一圈翻起的土石。——
  const [bx,bz]=cellXZ(...offToAxial(-3,-2)),RC=7.4;
  for(let col=-9;col<=4;col++)for(let row=-8;row<=5;row++){const [q,r]=offToAxial(col,row);if(f.has(q,r))continue;const [x,z]=cellXZ(q,r),d=Math.hypot(x-bx,z-bz);if(d>RC)continue;
    const j=seeded(cellSeed(q,r,7));
    if(d<1.9)f.set(q,r,{zone:'crater',liq:{kind:'pool',level:.06,deep:d<1}});
    else f.set(q,r,{zone:'crater',full:true,top:d<5.6?.1+Math.pow((d-1.9)/3.7,1.5)*.52+(j()-.5)*.05:.62+smooth(RC,5.6,d)*.5+(j()-.5)*.2,rim:d>=5.6});}
  // 外沿：棋盘往外两圈压低的碎石板
  const seen=new Set(f.all().map(c=>c.key));let ring=f.all();
  for(let d=1;d<=2;d++){const next=[];for(const c of ring)for(const [dq,dr] of DIRS){const q=c.q+dq,r=c.r+dr,k=q+','+r;if(seen.has(k))continue;seen.add(k);const j=seeded(cellSeed(q,r,11)),n={q,r};next.push(n);
      if(j()<[0,.9,.4][d])f.set(q,r,{zone:'fringe',full:true,top:[0,.19,.1][d]+(j()-.5)*.06});}ring=next;}
  buildBoard(st,f,{...T,cell(st,c,ran){
    if(c.zone==='board'){if(c.t!=='pit')return false;   // 弹坑：坑底熏黑，朝平地的一侧翻起一道土石坑沿
      pit(st,c,T,ran,c.top<.1?C.void:C.soot);const O=cellPoly(uniform(AP*.9995)),I=cellPoly(uniform(AP-.24));
      for(let k=0;k<6;k++){const n=f.nb(c,k);if(n&&(n.t==='pit'||n.liq))continue;const a=(k+5)%6;put(st,prism([O[a],O[k],I[k],I[a]],GT+.07+ran()*.12,0),pick(ran,[C.dark,C.g2,C.wallLo]),c.x,0,c.z);}
      return true;}
    if(c.zone==='fringe'){put(st,prism(fullPoly,c.top,0),ran()<.5?C.void:C.sub,c.x,0,c.z);if(ran()<.25){const s=.1+ran()*.14;put(st,box(s*1.5,s,s),C.dark,c.x+(ran()-.5)*.8,c.top+s/2,c.z+(ran()-.5)*.8,0,ran()*3,0);}return true;}
    column(st,c,C.sub,c.rim?pick(ran,[C.dark,C.g2,C.wallLo]):pick(ran,[C.soot,C.sub,C.dark]),.1);
    if(c.rim&&ran()<.5){const s=.14+ran()*.2;put(st,box(s*1.4,s,s),pick(ran,[C.wallLo,C.dark]),c.x+(ran()-.5)*.7,c.top+s/2,c.z+(ran()-.5)*.7,ran()*.4,ran()*3,0);}return true;}});
  // 未爆弹：斜插在坑底
  {const g=new THREE.Group();g.position.set(bx+.3,.1,bz-.2);g.rotation.set(.34,.6,.2);st.add(g);
    put(g,cyl(.62,.62,2.6,8),C.dark,0,1.5,0);put(g,cyl(.62,.3,.7,8),C.sub,0,.0,0);put(g,cyl(.36,.62,.6,8),C.dark,0,3.1,0);put(g,cyl(.64,.64,.16,8),C.rust,0,2.3,0);
    for(let i=0;i<4;i++)put(g,box(.05,.9,.66),C.wallLo,Math.cos(i*TAU/4)*.5,3.5,Math.sin(i*TAU/4)*.5,0,-i*TAU/4,0);put(g,cyl(.7,.7,.1,8),C.wallLo,0,3.95,0);}
  // —— 断掉的高架桥：沿棋盘远侧。桥墩 + 桥面；中间一跨塌下来，落在棋盘右上的高台上。——
  const DZ=-7.4,DY=3.4,deck=(A,B)=>{const dx=B[0]-A[0],dy=B[1]-A[1],dz=B[2]-A[2],hl=Math.hypot(dx,dz),L=Math.hypot(hl,dy),g=new THREE.Group();
    g.position.set((A[0]+B[0])/2,(A[1]+B[1])/2,(A[2]+B[2])/2);g.rotation.order='YZX';g.rotation.set(0,Math.atan2(-dz,dx),Math.atan2(dy,hl));st.add(g);
    put(g,grad(box(L,.4,3),.8,1),C.wallLo,0,0,0);for(const s of [-1.42,1.42])put(g,box(L,.3,.14),C.wall,0,.35,s);return g;};
  for(const x of [-6.5,-.5,5.5,24.5])for(const s of [-.9,.9])put(st,grad(box(.8,DY-.2,.8),.6,1),C.dark,x,(DY-.2)/2,DZ+s);
  for(const x of [-6.5,-.5,5.5,24.5])put(st,box(1.2,.34,3.2),C.wallLo,x,DY-.2+.17,DZ);
  deck([-11,DY+.35,DZ],[6.6,DY+.35,DZ]);deck([23.4,DY+.35,DZ],[29,DY+.35,DZ]);
  deck([8.4,DY-.3,DZ+.5],[19.6,1.22,.3]).rotation.x=-.08;                                                    // 塌落的一跨：一头还搭在桥墩旁，一头扭过来砸在棋盘右上的高台上
  for(const [x,y] of [[6.7,DY+.35],[23.3,DY+.35]])for(let i=0;i<5;i++)put(st,box(.5+ran()*.5,.03,.03),C.rust,x+(x<10?.25:-.25),y-.1+ran()*.2,DZ-1.2+i*.6,0,0,(ran()-.5)*.8);
  for(const x of [11,15,19])put(st,grad(box(.8,1.2+ran()*1.4,.8),.6,1),C.dark,x,.9,DZ-.9+ran()*1.8,0,ran(),(ran()-.5)*.3);      // 断墩
  const hang=new THREE.Group();hang.position.set(6.4,DY+.1,DZ+.9);dyn.add(hang);put(hang,box(.03,1.1,.03),C.rust,0,-.55,0);put(hang,box(.9,.12,.7),C.wall,0,-1.16,0);
  ticks.push(t=>{hang.rotation.z=Math.sin(t*.9)*.09;hang.rotation.x=Math.sin(t*.6+1)*.05;});
  // —— 骨架残楼：桥后一排，只剩柱子和几层楼板，越靠上越残 ——
  for(const [x,z,w,d,n,lean] of [[-4,-15,4.2,3.6,6,0],[3.2,-14.2,3.6,3.4,9,.05],[10.5,-15.4,4.6,3.8,7,0],[17.6,-14.4,3.8,3.4,11,-.04],[25,-15,4.4,3.6,5,0]]){
    const g=new THREE.Group(),j=seeded(x*7+31);g.position.set(x,0,z);g.rotation.z=lean;st.add(g);
    for(const sx of [-1,1])for(const sz of [-1,1])put(g,grad(box(.34,n*1.3,.34),.55,1),C.dark,sx*(w/2-.2),n*.65,sz*(d/2-.2));
    for(let k=1;k<=n;k++){const full=k<n-2||j()<.4,ww=full?w:w*(.4+j()*.4),dd=full?d:d*(.5+j()*.4);put(g,box(ww,.16,dd),k%2?C.g2:C.dark,full?0:(j()-.5)*(w-ww),k*1.3,full?0:(j()-.5)*(d-dd));}}
  // 右侧：棋盘外再立一排更高的断墙
  for(const [col,row,h] of [[17,7,2.6],[17,8,3.8],[18,8,2.2],[17,9,4.6],[18,9,3.2],[17,10,2.0],[17,3,1.8],[17,4,3.0],[18,4,1.6]]){const [q,r]=offToAxial(col,row),[x,z]=cellXZ(q,r);
    put(st,grad(prism(fullPoly,h,0),.5,1),C.wallLo,x,0,z);const J=[0,0];for(let i=0;i<3;i++)if(ran()<.7)put(st,prism(shrink([J,fullPoly[i*2],fullPoly[i*2+1],fullPoly[(i*2+2)%6]],.02),.3+ran()*1.2,0),C.wall,x,h,z);}
  placeUnits(st,f,UNITS,{enemy:[12,3],party:[3,6]});
  // —— 微动态 ——
  const vents=f.all().filter(c=>c.vent);vents.forEach((c,i)=>plume(dyn,ticks,ran,{x:c.x,y:GT+.5,z:c.z,n:7,rise:6,drift:5,size:[.05,.62],period:26+i*5,wind:WIND}));
  plume(dyn,ticks,ran,{x:18,y:9,z:-14.4,n:12,rise:8,drift:9,size:[.4,2.4],period:44,wind:WIND});
  for(const c of vents)for(let i=0;i<5;i++){const m=flat(dyn,box(.05,.02,.05),C.ember,0,0,0),u0=ran(),ph=ran()*TAU,ox=(ran()-.5)*.5;ticks.push(t=>{const u=(u0+t*.12)%1;m.position.set(c.x+ox+WIND[0]*u*1.4,GT+.1+u*1.8,c.z+WIND[1]*u*1.4+Math.sin(t+ph)*.1);m.rotation.set(t+ph,ph,t);m.scale.setScalar(Math.max(.001,smooth(0,.1,u)*(1-u)));});}
  drift(dyn,ticks,ran,{n:70,mats:[C.wallHi,C.pale,C.soot,C.g1],center:[11,9],W:44,B:16,y:[.6,5],wind:WIND});
  drift(dyn,ticks,ran,{n:16,mats:[C.pale],center:[11,9],W:44,B:13,y:[.5,1.6],size:[.05,.09],v:[1.2,2],wind:WIND,geo:s=>box(s*2,.004,s*1.4)});
  waterLife(dyn,ticks,f.all().filter(c=>c.liq),ran,{wind:WIND,foam:C.foam,rings:9,streak:.25,lap:.3});
  flock(dyn,ticks,ran,{n:9,x:10,z:-10,y:10,r:[4,8],mats:[C.soot,C.void],speed:.22,size:.11});
  // 标注
  const T2=(text,col,row,dy)=>tag(text,f.off(col,row),dy);
  T2('弹坑 · 低地',9,4);T2('积水的弹坑',6,10);T2('断墙',4,5);T2('瓦砾 · 崎岖',7,5);T2('塌落的楼板 · 高台',14,0);T2('掩体',5,6);T2('余烬',15,5,.5);
  tags.push({text:'巨型弹坑 · 未爆弹',at:new THREE.Vector3(bx,3,bz)},{text:'断桥',at:new THREE.Vector3(0,DY+1,DZ)},{text:'骨架残楼',at:new THREE.Vector3(10.5,10,-15.4)});
  return finish(frame(f.all().filter(c=>c.zone==='board'),[[-9,0,-9],[26,11,-15]]));
}

SCENES.S5={title:'末日废墟',bg:0x62676a,az:.5,el:.68,fit:.66,light:{ambient:.6,key:3.2,rim:1.2,floor:0x4a4744},build,
  shots:[['全景',{az:.5,el:.68,zoom:1}],['战场',{az:.5,el:.74,zoom:1.9,at:[11.3,9.6]}],['巨型弹坑',{az:.9,el:.6,zoom:2.6,at:[-3.5,-1.5,1]}],['断桥',{az:.2,el:.45,zoom:2.2,at:[13,-3,2]}],['积水弹坑',{az:.7,el:.6,zoom:4,at:[8.6,15.5]}]],
  note:'被轰炸过的城区，仍然先是一张战棋地图：混凝土地面、瓦砾（崎岖）、下沉两级的弹坑（有的积了水）、整格占满的断墙、塌落的楼板作高台、斜靠的楼板作掩体。布景是从棋盘长出去的大块：左上角吞掉街角的巨型弹坑（同一套六边格一圈圈下沉，坑底斜插一枚未爆弹）、远侧被炸断的高架桥（塌下的一跨正好落在棋盘的高台上）、桥后只剩骨架的残楼。微动态：烟柱、余烬、随风的灰与纸屑、积水涟漪、乌鸦、吊在断桥上的一块板。'};
