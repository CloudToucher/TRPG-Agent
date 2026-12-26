import * as THREE from 'three';
import { M, stone, ownStone, prism, hexPrism, box, cone, octa, grad, put, seeded } from './style-lab.kit.js';
import { SCENES, DIRS } from './style-lab.scene.kit.js';
import { TAU, GT, smooth, pick, fullPoly, flat, fieldOf, buildBoard, facets, facetStone, waterLife, drift, flock, placeUnits, stage, cellXZ, offToAxial, cellSeed, edgeNormal, AP } from './style-lab.scene.board.js';

// ============================================================================
// S8 — 盐湖
// 盐壳天然龟裂成多边形，六边格就是盐壳本身，格间偶尔拱起一道白色盐棱。
// 地形：盐壳地面 / 碎盐板（崎岖）/ 石盐晶簇（整格障碍）/ 盐晶与盐堆（掩体）/
//   黑岩岛（高台）/ 两种卤水浅池（粉色·嗜盐藻，青色），越过棋盘边继续铺开。
// 布景：远侧一排晒盐池（白→粉→青大色块）、左边收盐堆、地平线淡紫平顶山。
// 微动态：贴地盐尘与阵风、卤水涟漪、晒盐池缓缓变色、粉池里的火烈鸟、飞鸟。
// ============================================================================

const C={
  void:stone(0x8e979c,.7), sub:stone(0xaab2b6,.72), s1:stone(0xe1e5e6,.68), s2:stone(0xd7dcde,.68), s3:stone(0xcdd3d6,.7),
  ridge:M.white, ice:stone(0xc9dde6,.55),
  r0:stone(0x4a4744,.72), r1:stone(0x5c5853,.72), r2:stone(0x6f6a64,.72), r3:stone(0x827c75,.72),
  pink:stone(0xecbcc6,.5), pinkDeep:stone(0xdd94a5,.5), teal:stone(0xa4dad6,.5), tealDeep:stone(0x72c1c1,.5),
  foam:stone(0xfbfbfa,.55), bird:stone(0xea9aa8,.6), birdDark:stone(0x3a3f43,.7),
  mesa:facetStone(.72),
};
const brine=(lo,hi)=>({tone:L=>L.deep?hi:lo, bank:C.s3, bed:C.sub});
const T={
  void:C.void, sub:C.sub, ground:[C.s1,C.s1,C.s2], rough:[C.s2,C.s3,C.s1,C.s3],
  high:[C.r0,C.r1,C.r2,C.r3],
  liq:{pink:brine(C.pink,C.pinkDeep), teal:brine(C.teal,C.tealDeep)},
  wall(st,c,ran){const{x,z}=c;
    put(st,grad(prism(fullPoly,1,0),.8,1),C.s3,x,0,z);
    let peak=1;
    for(let i=0;i<4;i++){const a=i*TAU/4+ran(),s=.46+ran()*.34,d=i?.36:0;
      put(st,box(s,s,s),i%2?C.ridge:C.ice,x+Math.cos(a)*d,1+s*.42,z+Math.sin(a)*d,(ran()-.5)*.5,ran()*1.5,(ran()-.5)*.5);
      peak=Math.max(peak,1+s);}
    c.peak=peak;},
  cover(st,c,y,ran){const{x,z}=c;
    if(c.mound){put(st,cone(.62,.78,6),C.ridge,x,y+.39,z,0,ran(),0);put(st,cone(.3,.36,6),C.s1,x+.5,y+.18,z+.3,0,ran(),0);return;}
    for(let i=0;i<3;i++){const a=ran()*TAU,d=i?.3:0,s=.2-i*.04;
      const m=put(st,octa(s),i?C.ice:C.ridge,x+Math.cos(a)*d,y+s*1.5,z+Math.sin(a)*d,(ran()-.5)*.4,ran()*3,(ran()-.5)*.4);m.scale.y=1.9;}},
  deco(st,c,y,ran,f){
    for(let k=0;k<3;k++){const n=f.nb(c,k);if(!n||n.liq||n.t==='wall'||n.t==='high'||ran()>.5)continue;
      const[nx,nz]=edgeNormal(k);flat(st,box(.74+ran()*.14,.045,.075),C.ridge,c.x+nx*AP,y+.012,c.z+nz*AP,Math.atan2(-nx,-nz));}
    if(ran()<.14)flat(st,hexPrism(.12+ran()*.1,.006,0,ran()),C.s3,c.x+(ran()-.5)*.7,y+.002,c.z+(ran()-.5)*.7);},
  highDeco(st,c,ran){if(ran()<.4)flat(st,prism([[-.2,-.2],[.2,-.2],[.2,.2],[-.2,.2]],.008,0),C.s1,c.x+(ran()-.5)*.6,c.top+.002,c.z+(ran()-.5)*.6);},
};

// . 盐壳  r 碎盐板  # 石盐晶簇  c 盐晶  m 盐堆  h/H 黑岩岛  b/B 粉卤水  t/Q 青卤水
const LEGEND={
  '.':{t:'ground'}, r:{t:'rough'}, '#':{t:'wall'}, c:{t:'cover'}, m:{t:'cover',mound:true},
  h:{t:'high',lv:1}, H:{t:'high',lv:2},
  b:{liq:{kind:'pink',level:.26}}, B:{liq:{kind:'pink',level:.26,deep:true}},
  t:{liq:{kind:'teal',level:.26}}, Q:{liq:{kind:'teal',level:.26,deep:true}},
};
const MAP=[
  '....r...#....hH..',
  '.c......#...hHHh.',
  '...bbb.......hH.c',
  '..bbBBb..m.r.....',
  '.rbBBBbb.m.....#.',
  '..bbBbb..m..c..#.',
  '...bb.r......tt..',
  'c.........#.ttQt.',
  '....m.m.m.#tQQQt.',
  '.#........ttQQt.r',
  '.#..c.....tttt...',
  '....r..c.....c..#',
  '.........r.......',
];
const UNITS=[['gunner','party',1,8],['shield','party',3,7],['healer','party',2,10],['warlock','enemy',14,1],['boss','enemy',12,4],['beast','enemy',9,6],['beast','enemy',15,6]];
const WIND=[Math.cos(.2),Math.sin(.2)];

function build(scene){
  const f=fieldOf(MAP,LEGEND),{st,dyn,ticks,tags,tag,frame,finish}=stage(scene),ran=seeded(20261117);

  // 卤水越过棋盘边继续铺开
  const spill=(kind,cx,cz,rx,rz,cols,rows)=>{
    for(let col=cols[0];col<=cols[1];col++)for(let row=rows[0];row<=rows[1];row++){
      const[q,r]=offToAxial(col,row);if(f.has(q,r))continue;
      const[x,z]=cellXZ(q,r),d=Math.hypot((x-cx)/rx,(z-cz)/rz);
      if(d<1+(seeded(cellSeed(q,r,2))()-.5)*.2)f.set(q,r,{zone:'fringe',liq:{kind,level:.26,deep:d<.5}});}};
  spill('pink',-3.5,6.5,5.2,4.2,[-7,-1],[0,8]);
  spill('teal',24.5,15.5,5,4.6,[17,22],[5,13]);

  // 外沿三圈压低的盐板
  const seen=new Set(f.all().map(c=>c.key));let ring=f.all();
  for(let d=1;d<=3;d++){const next=[];
    for(const c of ring)for(const[dq,dr] of DIRS){const q=c.q+dq,r=c.r+dr,k=q+','+r;if(seen.has(k))continue;
      seen.add(k);next.push({q,r});const j=seeded(cellSeed(q,r,13));
      if(j()<[0,.95,.6,.25][d])f.set(q,r,{zone:'fringe',full:true,top:[0,.21,.13,.07][d]+(j()-.5)*.05});}
    ring=next;}

  buildBoard(st,f,{...T,
    cell(st,c,ran){if(c.zone!=='fringe'||c.liq)return false;
      put(st,prism(fullPoly,c.top,0),ran()<.5?C.s2:C.s3,c.x,0,c.z);return true;}});

  // —— 晒盐池 ——
  const PX=-7,PZ=-15.5,PW=6.4,PD=5.2;
  const tints=[[0xf1eceb,0xf3cfd5,0xe7a3b1,0xd98498,0xa9dcd7,0x78c5c4],[0xf6dfe2,0xe9b0bc,0xdc8fa2,0xbfe3de,0x8fd0cd,0x5fb4b6]];
  put(st,grad(box(PW*6+.5,.34,PD*2+.5),.85,1),C.ridge,PX+PW*3,.17,PZ+PD);
  tints.forEach((row,j)=>row.forEach((hex,i)=>{
    const mat=ownStone(hex,.5),a=new THREE.Color(hex),b=a.clone().multiplyScalar(.9),ph=i*.9+j*1.7;
    flat(dyn,box(PW-.34,.05,PD-.34),mat,PX+PW*(i+.5),.345,PZ+PD*(j+.5));
    ticks.push(t=>mat.color.copy(a).lerp(b,.5+.5*Math.sin(t*.25+ph)));
  }));

  // —— 收盐堆 ——
  for(let i=0;i<6;i++){const h=2+ran()*1.6,x=-8.5-(i%2)*2.6,z=11+i*2.5;
    put(st,cone(h*.78,h,6),C.ridge,x,h/2,z,0,ran(),0);put(st,cone(h*.3,h*.36,6),C.s1,x+h*.7,h*.18,z+.6,0,ran(),0);}

  // —— 平顶山（地平线） ——
  const lo=new THREE.Color(0x8d8291),hi=new THREE.Color(0xc4bac3);
  facets(st,C.mesa,{x0:-40,z0:-35,nx:44,nz:8,s:2.3,seed:77,skirt:0,skirtColor:0x7d7381,
    h:(x,z)=>{const k=Math.exp(-Math.pow((z+27)/3.6,2))*(4+3.2*Math.sin(x*.13+1)+1.6*Math.sin(x*.31)),m=k>4.6?5.2:k>2.4?3:k;return m<.3?null:m;},
    color:(y,ny,x,z,out)=>out.copy(lo).lerp(hi,smooth(.5,5.2,y)*(.55+.45*ny))});

  // —— 火烈鸟 ——
  const reds=f.all().filter(c=>c.zone==='fringe'&&c.liq?.kind==='pink');
  for(let i=0;i<8&&reds.length;i++){
    const c=reds[(i*5+2)%reds.length],g=new THREE.Group(),ph=ran()*TAU;
    g.position.set(c.x+(ran()-.5)*.6,.26,c.z+(ran()-.5)*.6);g.rotation.y=ran()*TAU;dyn.add(g);
    for(const s of [-.05,.05])put(g,box(.025,.5,.025),C.birdDark,s,.25,0);
    const b=put(g,octa(.2),C.bird,0,.6,0);b.scale.set(.75,.7,1.25);
    const n=new THREE.Group();n.position.set(0,.66,.18);g.add(n);
    put(n,box(.045,.42,.045),C.bird,0,.19,.05,.3,0,0);put(n,octa(.07),C.bird,0,.42,.13);put(n,box(.03,.03,.1),C.birdDark,0,.4,.22);
    ticks.push(t=>{n.rotation.x=.15+Math.sin(t*.7+ph)*.25+(Math.sin(t*.23+ph*2)>.7?.9:0);});}

  placeUnits(st,f,UNITS,{enemy:[12,4],party:[3,7]});

  // —— 微动态 ——
  waterLife(dyn,ticks,f.all().filter(c=>c.liq),ran,{wind:WIND,foam:C.foam,rings:14,streak:.35,lap:.5});
  drift(dyn,ticks,ran,{n:80,mats:[C.ridge,C.s1,C.ice],center:[11,9],W:46,B:17,y:[.4,1.6],size:[.02,.045],v:[1.2,2.4],wind:WIND});
  for(let i=0;i<26;i++){
    const m=flat(dyn,box(.6+ran()*.7,.01,.03),C.ridge,0,0,0,Math.atan2(-WIND[1],WIND[0]));
    const b=(ran()-.5)*28,y0=.45+ran()*.5,P=2.4+ran()*2.4,ph=ran()*P;m.castShadow=false;
    ticks.push(t=>{const k=Math.floor((t+ph)/P),u=(t+ph)/P-k,j=seeded(i*97+k*31+7),a=(j()-.5)*32+u*4,bb=b+(j()-.5)*5;
      m.position.set(11+WIND[0]*a-WIND[1]*bb,y0,9+WIND[1]*a+WIND[0]*bb);m.scale.set(Math.max(.001,Math.sin(Math.PI*u)),1,1);});}
  flock(dyn,ticks,ran,{n:9,x:4,z:2,y:5,r:[6,10],mats:[C.bird],speed:.2,size:.1});

  const T2=(text,col,row,dy)=>tag(text,f.off(col,row),dy);
  T2('盐壳',6,1);T2('碎盐板 · 崎岖',4,0);T2('石盐晶簇',8,1);T2('盐晶 · 掩体',12,5,.4);T2('盐堆 · 掩体',9,4,.6);T2('黑岩岛 · 高台',14,1);T2('粉卤水',3,2);T2('青卤水',13,8);
  tags.push({text:'晒盐池',at:new THREE.Vector3(PX+PW*3,.8,PZ+PD)},{text:'平顶山',at:new THREE.Vector3(8,5.6,-27)},{text:'收盐堆',at:new THREE.Vector3(-9.5,3.6,16)});
  return finish(frame(f.all().filter(c=>c.zone==='board'),[[-12,0,-27],[30,5,-16]]));
}

SCENES.S8={title:'盐湖',bg:0xd9dee1,az:.5,el:.68,fit:.72,light:{ambient:.66,key:2.7,rim:.9,rimColor:0x9cc0ea,floor:0xa6bed4},build,
  shots:[['全景',{az:.5,el:.68,zoom:1}],['战场',{az:.5,el:.74,zoom:1.9,at:[11.3,9.6]}],['粉卤水与火烈鸟',{az:.95,el:.5,zoom:3.4,at:[-1.5,7]}],['晒盐池',{az:.3,el:.6,zoom:1.9,at:[11,-10]}],['青卤水',{az:.7,el:.6,zoom:3.4,at:[19,13]}]],
  note:'盐壳天然龟裂成多边形，六边格就是盐壳本身，格间偶尔拱起一道白色盐棱。地形：盐壳、碎盐板（崎岖）、石盐晶簇（整格障碍）、盐晶与盐堆（掩体）、黑岩岛（高台）、粉与青两种卤水浅池（越过棋盘边继续铺开）。布景：远侧晒盐池色块、收盐堆、地平线淡紫平顶山。微动态：盐尘阵风、涟漪、晒盐池变色、火烈鸟、飞鸟。'};
