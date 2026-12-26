import * as THREE from 'three';
import { M, stone, ownStone, prism, hexPrism, box, cyl, grad, put, seeded } from './style-lab.kit.js';
import { SCENES, HexField } from './style-lab.scene.kit.js';
import { TAU, GT, smooth, pick, fullPoly, flat, fieldOf, buildBoard, pathOf, flow, waterLife, plume, flock, placeUnits, stage, offToAxial, cellXZ, AP, S } from './style-lab.scene.board.js';

// ============================================================================
// S9 — 集装箱港口
// 集装箱横跨 2–3 格，宽 = 六边格隔点连线宽度 S，侧壁落在连线上。
// 单层箱顶可站人（高台），叠层是墙；油桶/货箱为掩体。
// 货轮甲板纳入棋盘：右侧一段甲板比码头高 3m（top=3.9），舷梯三格斜坡连接两层。
// 岸桥四腿立在棋盘，大梁伸向货轮上方，小车吊着箱子来回走。
// 微动态：小车往返+吊箱轻晃、海面起伏、岸边白沫、烟囱烟柱、警示灯、海鸥。
// ============================================================================

const C={
  void:stone(0x23282a,.62), sub:stone(0x33393c,.7), a1:stone(0x4d5458,.72), a2:stone(0x475054,.72), line:stone(0xd9d6c8,.6),
  pale:stone(0xdcdcd6,.66), grey:stone(0x8d9396,.7), ink:stone(0x2e3235,.7),
  steel:stone(0xc7cbcd,.68), steelDark:stone(0x9aa0a3,.7), hull:stone(0x2b3033,.66),
  orange:M.orange, cyan:M.cyan, ochre:M.ochre, sea:stone(0x4f8391,.52), foam:stone(0xe6eff0,.55),
  wood:stone(0x8a7a66,.72),
};
const BOX=[C.orange,C.cyan,C.ochre,C.pale,C.grey,C.orange,C.ink,C.cyan,C.ochre,C.pale];
const TH=.95, WIND=[Math.cos(-.5),Math.sin(-.5)];
const QUAY=GT, DECK=3.9;

function crate(parent,x,y,z,ry,L,mat,detail=true){
  const g=new THREE.Group();g.position.set(x,y,z);g.rotation.y=ry;parent.add(g);
  put(g,box(L,TH-.03,S*.98),mat,0,TH/2,0);
  if(detail){
    for(const sx of [-1,1])for(const sy of [0,1])for(const sz of [-1,1])
      put(g,box(.1,.09,.1),C.ink,sx*(L/2-.04),sy*(TH-.1)+.045,sz*(S*.49-.04)).castShadow=false;
    for(const o of [-.2,.2])
      put(g,box(.02,TH-.2,.035),mat===C.pale?C.grey:C.pale,L/2+.006,TH/2,o).castShadow=false;
  }
  return g;
}

const T={
  void:C.void, sub:C.sub, ground:[C.a1,C.a1,C.a2], rough:[C.a2,C.sub],
  high:[C.sub,C.wood,C.wood,C.wood],
  liq:{sea:{tone:()=>C.sea, bank:C.a2, bed:C.sub}},
  wall(st,c){
    put(st,grad(prism(fullPoly,.5,0),.8,1),C.steelDark,c.x,0,c.z);
    for(const o of [-.3,.3])flat(st,box(.5,.02,.16),C.orange,c.x+o,.501,c.z+.5,.6);
    c.peak=11;
  },
  cover(st,c,y,ran){const{x,z}=c;
    if(ran()<.5){
      put(st,hexPrism(.27,.62,.03),C.cyan,x-.2,y,z-.12);
      put(st,hexPrism(.27,.62,.03,.4),C.grey,x+.3,y,z+.1);
      put(st,hexPrism(.27,.62,.03,.2),C.ink,x+.02,y,z+.42);
      put(st,hexPrism(.2,.03,0),C.pale,x-.2,y+.62,z-.12);
    } else {
      put(st,box(.72,.5,.6),C.wood,x,y+.25,z,0,ran(),0);
      put(st,box(.44,.36,.44),C.wood,x+.1,y+.68,z-.05,0,ran()*2,0);
    }
  },
  deco(st,c,y,ran){
    if(c.lane)flat(st,box(.7,.012,.09),C.line,c.x,y+.004,c.z,Math.PI/2);
    else if(ran()<.07)flat(st,box(.3,.012,.3),C.line,c.x+(ran()-.5)*.6,y+.004,c.z+(ran()-.5)*.6,ran());
  },
  highDeco(st,c){for(const o of [-.3,0,.3])flat(st,box(1.2,.012,.05),C.sub,c.x,c.top+.004,c.z+o);},
};

// 地图 17×13（码头），加上货轮甲板区 col 15–24 row 2–10 单独注册
const MAP=[
  '...c.........ww.',
  '..#.c.......#www',
  '...c.........www',
  '.c..........cwww',
  '...c.c......wwww',
  '...........cwwww',
  'c..c........wwww',
  '..c.c.c.....wwww',
  '...c.........www',
  '..c.c.......#www',
  '...c........#www',
  '..c.c.c......www',
  '...c........cwww',
];
const LEGEND={'.':{t:'ground'},c:{t:'cover'},'#':{t:'wall',full:true,top:.5},w:{liq:{kind:'sea',level:.1}}};
const STACKS=[[1,3,3,2],[2,3,3,3],[3,3,3,1],[1,8,3,1],[2,8,3,2],[6,5,2,2],[7,5,2,1],[8,4,3,3],[6,9,3,1],[7,9,3,2],[8,9,3,2],[12,4,3,3],[13,4,3,2],[14,4,3,1],[12,9,2,2],[13,9,2,1]];
const COVER=[[4,1],[9,2],[15,3],[4,7],[10,7],[4,11],[9,11]], STEPS=[[4,4],[7,7],[15,5],[5,10],[0,9],[14,10]], LEGS=[[5,0],[5,2],[11,0],[11,2]];
const UNITS=[['gunner','party',0,6],['shield','party',1,7],['healer','party',0,11],['warlock','enemy',14,5],['boss','enemy',10,5],['beast','enemy',9,8],['beast','enemy',15,1]];

function build(scene){
  const f=fieldOf(MAP,LEGEND),{st,dyn,ticks,tags,tag,frame,finish}=stage(scene),ran=seeded(20261118);
  const set=(col,row,o)=>{const c=f.off(col,row);if(c)Object.assign(c,o);};
  COVER.forEach(([c,r])=>set(c,r,{t:'cover'}));
  STEPS.forEach(([c,r])=>set(c,r,{t:'high',lv:1,top:.65}));
  LEGS.forEach(([c,r])=>set(c,r,{t:'wall',full:true,top:.5}));
  for(const col of [4,10,16])for(let row=3;row<12;row+=2){const c=f.off(col,row);if(c&&c.t==='ground')c.lane=true;}
  STACKS.forEach(([col,r0,n,tiers],i)=>{
    for(let k=0;k<n;k++){const c=f.off(col,r0+k);if(c){c.t='box';c.full=tiers>1;c.top=GT+tiers*TH;c.peak=GT+tiers*TH;}}
  });
  // 货轮甲板：col 15–24, row 2–10，高台 top=DECK
  for(let col=16;col<=24;col++)for(let row=2;row<=10;row++){
    const [q,r]=offToAxial(col,row);
    if(!f.has(q,r))f.set(q,r,{zone:'board',col,row,t:'deck',top:DECK,full:false});
  }
  // 舷梯三格斜坡 col 15 row 3–5：top 从 QUAY 升到 DECK
  [[15,3,GT+1.3],[15,4,GT+2.6],[15,5,DECK]].forEach(([col,row,top])=>{
    const [q,r]=offToAxial(col,row);f.set(q,r,{zone:'board',col,row,t:'ramp',top,full:false});
  });
  buildBoard(st,f,{...T,
    cell(st,c,ran){
      if(c.t==='box'){put(st,grad(prism(fullPoly,GT,0),.7,1),C.sub,c.x,0,c.z);return true;}
      if(c.t==='deck'){put(st,grad(prism(fullPoly,DECK-.06,0),.7,1),C.sub,c.x,0,c.z);flat(st,prism(fullPoly,.06,0),C.steelDark,c.x,DECK-.06,c.z);return true;}
      if(c.t==='ramp'){const h=c.top;put(st,grad(prism(fullPoly,h-.06,0),.7,1),C.sub,c.x,0,c.z);flat(st,prism(fullPoly,.06,0),C.steelDark,c.x,h-.06,c.z);return true;}
      return false;
    }
  });
  // 集装箱
  STACKS.forEach(([col,r0,n,tiers],i)=>{
    const a=f.off(col,r0),b=f.off(col,r0+n-1);
    if(!a||!b)return;
    for(let k=0;k<tiers;k++)crate(st,a.x,GT+k*TH,(a.z+b.z)/2,Math.PI/2,n*2*AP-.08,BOX[(i*3+k*2)%BOX.length]);
  });
  // 货轮甲板上的集装箱（三排）
  for(const[col,r0,n,tiers] of [[17,3,3,2],[18,3,3,3],[19,3,3,1],[17,7,3,2],[18,7,3,1]]){
    const a=f.off(col,r0),b=f.off(col,r0+n-1);if(!a||!b)continue;
    for(let k=0;k<tiers;k++)crate(st,a.x,DECK+k*TH,(a.z+b.z)/2,Math.PI/2,n*2*AP-.08,BOX[(col*3+k*2)%BOX.length]);
  }
  // 棋盘两侧更高的箱垛
  for(const[col,r0,n,tiers] of [[-2,2,3,4],[-3,2,3,5],[-2,6,3,3],[-3,6,3,4],[18,3,3,5],[19,3,3,4]]){
    const [q0,r]=offToAxial(col,r0),[q1]=offToAxial(col,r0+n-1);const [x0,z0]=cellXZ(q0,r),[,z1]=cellXZ(q1,r);
    for(let k=0;k<tiers;k++)crate(st,x0,.02+k*TH,(z0+z1)/2,Math.PI/2,n*2*AP-.08,pick(ran,BOX),false);
  }

  // —— 岸桥 ——
  const L0=f.off(5,0),L1=f.off(11,2),HX=(L0.x+L1.x)/2,ZF=L0.z,ZB=L1.z,HY=11;
  for(const [c,r] of LEGS){const k=f.off(c,r);if(k)put(st,grad(box(.46,HY-.5,.46),.7,1),C.steel,k.x,.5+(HY-.5)/2,k.z);}
  for(const z of [ZF,ZB]){put(st,box(L1.x-L0.x+.5,.4,.4),C.steel,HX,HY-.2,z);put(st,box(L1.x-L0.x,.24,.24),C.steelDark,HX,4.2,z);}
  for(const x of [L0.x,L1.x])put(st,box(.36,.36,ZB-ZF),C.steel,x,HY-.2,(ZF+ZB)/2);
  const BZ0=ZB+2.6,BZ1=ZF-15.5;
  for(const x of [HX-1.1,HX+1.1])put(st,grad(box(.44,.7,BZ0-BZ1),.85,1),C.steel,x,HY+.4,(BZ0+BZ1)/2);
  for(let z=BZ1+.6;z<BZ0;z+=2.4)put(st,box(2.6,.14,.2),C.steelDark,HX,HY+.1,z);
  put(st,box(2.8,1.5,3.2),C.pale,HX,HY+1.5,ZB+.6);put(st,box(2.9,.2,3.3),C.orange,HX,HY+.86,ZB+.6);
  const lamp=ownStone(0xef6a2c,.58),hiC=new THREE.Color(0xef6a2c),loC=new THREE.Color(0x2e3235);
  put(st,box(.22,.22,.22),lamp,HX,HY+5.45,ZF+.3);ticks.push(t=>lamp.color.copy(Math.sin(t*2.4)>0?hiC:loC));
  // 小车 + 吊箱
  const tro=new THREE.Group();dyn.add(tro);put(tro,box(1.9,.36,1.3),C.orange,0,.05,0);put(tro,box(.7,.6,.7),C.pale,.9,-.42,0);
  const sw=new THREE.Group();tro.add(sw);
  for(const[sx,sz] of [[-.5,-.5],[.5,-.5],[-.5,.5],[.5,.5]])put(sw,box(.025,3,.025),C.ink,sx,-1.6,sz);
  put(sw,box(1.5,.14,1.7),C.ink,0,-3.14,0);crate(sw,0,-3.22-TH,0,Math.PI/2,2*2*AP-.08,C.cyan);
  ticks.push(t=>{const u=.5-.5*Math.cos(t*.16);tro.position.set(HX,HY+.1,BZ1+3+(ZB-BZ1-3)*u);sw.rotation.x=Math.sin(t*.9)*.03+Math.sin(t*.16)*.05;sw.rotation.z=Math.sin(t*.7+1)*.02;});

  // —— 货轮 ——
  const SZ=ZF-8.6,SX=HX-2;
  put(st,grad(prism([[-18,-3.9],[13,-3.9],[19,0],[13,3.9],[-18,3.9]],3.3,0),.75,1),C.hull,SX,.05,SZ);
  put(st,prism([[-18.05,-3.95],[13.05,-3.95],[19.1,0],[13.05,3.95],[-18.05,3.95]],.7,0),C.ochre,SX,.05,SZ);
  flat(st,prism([[-17.6,-3.5],[12.8,-3.5],[18,0],[12.8,3.5],[-17.6,3.5]],.06,0),C.grey,SX,3.35,SZ);
  put(st,box(4.2,2.6,6.4),C.pale,SX-15,4.7,SZ);put(st,box(3.4,1.5,5),C.pale,SX-15,6.75,SZ);
  put(st,box(3.8,.16,7.4),C.grey,SX-14.8,7.6,SZ);put(st,hexPrism(.7,2.2,.04),C.ink,SX-16.2,7.5,SZ);
  put(st,hexPrism(.73,.4,0),C.orange,SX-16.2,9.3,SZ);
  plume(dyn,ticks,ran,{x:SX-16.2,y:9.9,z:SZ,n:9,rise:5,drift:9,size:[.2,1.4],c0:0x6d7376,c1:0xc4c8ca,period:30,wind:WIND});

  // —— 海：折面起伏 ——
  const sp=3,NX=56,NZ=24,pos=[],idx=[];
  for(let j=0;j<NZ;j++)for(let i=0;i<NX;i++)pos.push(HX+(i-NX/2+(j%2)*.5)*sp+(ran()-.5),0,-1.2-j*sp*.866+(ran()-.5));
  for(let j=0;j<NZ-1;j++)for(let i=0;i<NX-1;i++){const p=j*NX+i,q=p+NX;if(j%2)idx.push(p,q+1,q,p,p+1,q+1);else idx.push(p,p+1,q,p+1,q+1,q);}
  const sg=new THREE.BufferGeometry(),sa=new THREE.Float32BufferAttribute(pos,3);sg.setAttribute('position',sa);sg.setIndex(idx);sg.computeVertexNormals();sg.userData.kind='sea';
  const sea=new THREE.Mesh(sg,C.sea);sea.receiveShadow=true;dyn.add(sea);
  ticks.push(t=>{for(let i=0;i<sa.count;i++){const x=sa.getX(i),z=sa.getZ(i);sa.setY(i,.035+.02*Math.sin(x*.3+t*.8)+.015*Math.sin(z*.4-t*.6+x*.13));}sa.needsUpdate=true;});

  placeUnits(st,f,UNITS,{enemy:[10,5],party:[1,7]});
  waterLife(dyn,ticks,f.all().filter(c=>c.liq),ran,{wind:WIND,foam:C.foam,rings:8,streak:.5,lap:.9});
  flock(dyn,ticks,ran,{n:10,x:HX,z:-4,y:8,r:[5,9],mats:[C.pale,C.steel],speed:.3,size:.09});

  const T2=(text,col,row,dy)=>tag(text,f.off(col,row),dy);
  T2('集装箱 · 单层可登',3,4,.2);T2('集装箱 · 叠层为墙',2,4,.2);T2('货盘高台',4,4);T2('掩体',10,7,.6);T2('岸桥腿',11,2,-9.5);T2('货轮甲板',19,6,.5);T2('舷梯',15,4,.3);
  tags.push({text:'岸桥',at:new THREE.Vector3(HX,HY+5.8,ZF)},{text:'货轮',at:new THREE.Vector3(SX+6,7.2,SZ)});
  return finish(frame(f.all().filter(c=>c.zone==='board'),[[HX-19,0,SZ-4],[HX+18,HY+5,SZ]]));
}

SCENES.S9={title:'集装箱港口',bg:0x5b6569,az:.5,el:.66,fit:.74,light:{ambient:.6,key:3.3,rim:1.1,floor:0x4a5357},build,
  shots:[['全景',{az:.5,el:.66,zoom:1}],['战场',{az:.5,el:.74,zoom:1.9,at:[11.3,9.6]}],['甲板与码头双层',{az:.8,el:.55,zoom:3.4,at:[20,8,2.2]}],['岸桥与货轮',{az:.15,el:.4,zoom:1.7,at:[11,-4,6]}]],
  note:'集装箱横跨 2–3 格，宽正好是六边格隔点连线宽度，侧壁落在连线上；单层可登，叠层为墙。货轮甲板纳入棋盘成为高台（比码头高 3m），三格舷梯坡道连接两层战场，甲板上也有箱垛。岸桥四条腿立在棋盘上，大梁伸向货轮，小车吊着箱子来回走。微动态：小车往返+吊箱轻晃、海面起伏、岸边白沫、烟囱烟柱、警示灯、海鸥。'};
