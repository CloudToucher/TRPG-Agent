import * as THREE from 'three';
import { M, stone, prism, hexPrism, hexRing, box, cyl, cone, octa, grad, put, seeded } from './style-lab.kit.js';
import { SCENES, HexField, mergeStatic } from './style-lab.scene.kit.js';
import { TAU, GT, smooth, pick, fullPoly, flat, buildBoard, waterLife, drift, steamAt, flock, placeUnits, stage, cellXZ, cellSeed, edgeNormal, offToAxial, fieldOf, AP, S } from './style-lab.scene.board.js';

// ============================================================================
// S7 — 浮空岛 · 观者基地
// 棋盘就是岛面。四座岛高低错落，主岛直径 22 格。
// 主岛上是观者的白石建筑群：六边形穹顶大厅（中央）、两条柱廊、观测塔（整格柱）、
//   环形廊桥（连接主岛各区）、花园水渠与水池。
// 每一格往下垂一根石柱，越靠岛心越长，合起来是一座倒悬的山。
// 两座小岛各由两块悬空石板连着，可以走过去。孤岛够不着。
// 下方是海：一整张缓缓起伏的折面。
// 微动态：各岛各自沉浮、海面起伏、云带漂移、瀑布与水雾、涟漪、花瓣、白鸟、岛底碎石。
// ============================================================================

const Y0=15, WIND=[Math.cos(-.25),Math.sin(-.25)];
const C={
  void:stone(0x4a4541,.7), sub:stone(0x6a6058,.72), g1:stone(0x93b58a,.7), g2:stone(0x88ab81,.7), g3:stone(0x9dbd92,.7), dark:stone(0x6f8f6c,.72),
  rock:stone(0x77706a,.72), rockDark:stone(0x5c5752,.72),
  t0:stone(0xa7aaa5,.72), t1:stone(0xc9cbc5,.7), t2:stone(0xe2e2dc,.68), t3:M.white,
  pink:stone(0xe9a9bb,.66), pinkHi:stone(0xf4cdd6,.64), trunk:stone(0x4a403b,.72),
  water:stone(0xa6dde0,.5), deep:stone(0x74bfca,.5), foam:stone(0xf6fafa,.55), mist:stone(0xf0f5f6,.6),
  cloud:stone(0xf3f5f6,.7), sea:stone(0x5d97b8,.55), seaFoam:stone(0xd6e8ef,.55),
};

// ---- 地形主题（T）：用于 fieldOf + buildBoard ----
const T={
  void:C.void, sub:C.sub, ground:[C.g1,C.g2,C.g3], rough:[C.g2,C.dark,C.g1,C.dark],
  high:[C.t0,C.t1,C.t2,C.t3],
  liq:{pond:{tone:L=>L.deep?C.deep:C.water, bank:C.t1, bed:C.sub, fall:C.foam,
    deco(st,c,{ran}){if(!c.liq.deep&&ran()<.4){const a=ran()*TAU,d=.15+ran()*.3;
      put(st,hexPrism(.09+ran()*.07,.1,.01,ran()),C.t1,c.x+Math.cos(a)*d,c.liq.level-.05,c.z+Math.sin(a)*d);}}}},
  wall(st,c,ran){const{x,z}=c;
    if(c.tree){
      put(st,grad(prism(fullPoly,.3,0),.7,1),C.sub,x,0,z);
      put(st,hexRing(.8,.56,.14,0,.02),C.t1,x,.3,z);
      const H=1.0+ran()*.5;put(st,hexPrism(.17,H,.02,ran()),C.trunk,x,.3,z);
      const a=put(st,octa(.74),C.pink,x,.3+H+.34,z,0,ran()*3,0);a.scale.y=.72;
      const b=put(st,octa(.46),C.pinkHi,x+(ran()-.5)*.2,.3+H+.86,z+(ran()-.5)*.2,0,ran()*3,0);b.scale.y=.8;
      c.peak=H+1.6;return;}
    // 白石残垣
    put(st,grad(prism(fullPoly,1,0),.72,1),C.t1,x,0,z);let peak=1;
    for(let i=0;i<3;i++){if(ran()<.3)continue;const a=i*TAU/3+ran(),h=.3+ran()*1.1,px=x+Math.cos(a)*.42,pz=z+Math.sin(a)*.42;
      put(st,hexPrism(.3,h,.03,ran()),C.t3,px,1,pz);put(st,hexPrism(.36,.07,.01,ran()),C.t2,px,1+h,pz);peak=Math.max(peak,1.07+h);}
    c.peak=peak;},
  cover(st,c,y,ran){const a=ran()*TAU;
    put(st,cyl(.26,.26,1.1,8),C.t3,c.x,y+.26,c.z,Math.PI/2,0,a);
    put(st,hexPrism(.3,.2,.03,ran()),C.t2,c.x+Math.cos(a+1.6)*.5,y,c.z+Math.sin(a+1.6)*.5);},
  deco(st,c,y,ran){
    if(ran()<.25)for(let i=0;i<2;i++){const m=put(st,octa(.05+ran()*.03),pick(ran,[C.pinkHi,C.t3,C.pink]),c.x+(ran()-.5)*.9,y+.05,c.z+(ran()-.5)*.9);m.castShadow=false;}
    else if(ran()<.18)flat(st,hexPrism(.12+ran()*.1,.006,0,ran()),C.g3,c.x+(ran()-.5)*.8,y+.002,c.z+(ran()-.5)*.8);},
  roughDeco(st,c,ran){for(let i=0;i<5;i++){const a=ran()*TAU,d=.15+ran()*.45;
    const m=put(st,octa(.06+ran()*.04),pick(ran,[C.pink,C.pinkHi,C.t3]),c.x+Math.cos(a)*d,.4+ran()*.1,c.z+Math.sin(a)*d);m.castShadow=false;}},
};

// 地图 (主岛 15×11)
const LEGEND={'.':{t:'ground'},r:{t:'rough'},'#':{t:'wall'},T:{t:'wall',tree:true},c:{t:'cover'},h:{t:'high',lv:1},H:{t:'high',lv:2},w:{liq:{kind:'pond',level:.24}},W:{liq:{kind:'pond',level:.24,deep:true}}};
const MAP=[
  '^^^^^..T..^^^^^',
  '^^^..r....hH^^^',
  '^^.T.....c.hH#^',
  '^..c..ww....h.^',
  '....wwWWw..T..^',
  '.r..wWWWww...c.',
  '^...wwWww..r...',
  '^.T..www..#....',
  '^^...c....#.T.^',
  '^^^.....r....^^',
  '^^^^^...T..^^^^',
];
const STREAMS=[[[7,8],[7,9],[7,10,1]],[[3,6],[2,6],[1,6,2]]];
const ISLES=[
  ['B',.9,.2,7.5,[[-4,1,'.'],[-3,1,'T'],[-5,2,'.'],[-4,2,'h'],[-3,2,'.'],[-4,3,'c'],[-3,3,'.']]],
  ['C',-1.5,.18,8.5,[[17,5,'.'],[18,5,'r'],[17,6,'.'],[18,6,'#'],[19,6,'.'],[17,7,'T'],[18,7,'.'],[19,7,'c']]],
  ['D',3.2,.28,6.5,[[19,-2,'T'],[20,-2,'.'],[20,-1,'.']]],
];
const BRIDGES=[[-1,3,.3],[-2,3,.6],[15,5,-.5],[16,5,-1]];
const UNITS=[['gunner','party',1,4],['shield','party',2,5],['healer','party',1,7],['warlock','enemy',11,1],['boss','enemy',11,5],['beast','enemy',9,8]];

function build(scene){
  const f=fieldOf(MAP,LEGEND),root=new THREE.Group(),dyn=new THREE.Group(),ticks=[],tags=[],ran=seeded(20261116);
  scene.add(root);root.add(dyn);

  for(const c of f.all())c.isle='A';
  for(const[id,,,,cells] of ISLES)for(const[col,row,ch] of cells){
    const[q,r]=offToAxial(col,row),c=f.set(q,r,{zone:'board',isle:id,ch,col,row,...LEGEND[ch]});
    c.top=c.t==='high'?.65:c.t==='wall'?1:GT;c.full=c.t==='wall';}

  STREAMS.forEach(s=>s.forEach(([col,row,spill])=>{const[q,r]=offToAxial(col,row);
    f.set(q,r,{zone:'board',isle:'A',col,row,liq:{kind:'pond',level:.24,...(spill!==undefined?{spill,drop:-(Y0-1.4)}:{})}});}));

  // 每格往下垂石柱
  const depth=c=>{let d=1;for(;d<7;d++){let edge=false;for(let q=-d;q<=d&&!edge;q++)for(let r=Math.max(-d,-q-d);r<=Math.min(d,-q+d);r++){const n=f.get(c.q+q,c.r+r);if(!n||n.isle!==c.isle){edge=true;break;}}if(edge)break;}return d;};
  const isleGroups={},altOf={A:0};

  for(const id of ['A',...ISLES.map(i=>i[0])]){
    const spec=ISLES.find(i=>i[0]===id),alt=spec?spec[1]:0,g=new THREE.Group(),st=new THREE.Group(),dy=new THREE.Group();
    altOf[id]=alt;
    for(const c of f.all()){c.skip=c.isle!==id;if(c.skip)continue;
      const j=seeded(cellSeed(c.q,c.r,5)),len=(id==='A'?.7:.5)+(id==='A'?1.25:1)*Math.pow(depth(c),1.35)+j()*1.4;
      put(st,grad(prism(fullPoly,.5,0),.8,1),C.sub,c.x,-.5,c.z);
      put(st,grad(prism(fullPoly,len-.5,0),.5,1),j()<.3?C.rockDark:C.rock,c.x,-len,c.z);c.len=len;}
    buildBoard(st,f,T);
    if(id==='A')placeUnits(st,f,UNITS,{enemy:[11,5],party:[2,5]});
    if(id==='C')placeUnits(st,f,[['beast','enemy',19,6]],{enemy:[19,6],party:[14,5]});
    g.add(mergeStatic(st),dy);g.position.y=Y0+alt;root.add(g);
    isleGroups[id]={g,dy,alt,amp:spec?spec[2]:.12,P:spec?spec[3]:10};}

  for(const c of f.all())c.skip=false;
  Object.values(isleGroups).forEach((o,i)=>ticks.push(t=>{o.g.position.y=Y0+o.alt+Math.sin(t*TAU/o.P+i*1.7)*o.amp;}));

  // 悬空石板
  BRIDGES.forEach(([col,row,alt],i)=>{const[x,z]=cellXZ(...offToAxial(col,row)),g=new THREE.Group();
    g.position.set(x,Y0+alt,z);dyn.add(g);
    put(g,grad(hexPrism(.9,.26,.03),.8,1),C.t1,0,GT-.26,0);
    put(g,hexPrism(.6,.5,.03,.4),C.rock,0,GT-.76,0);
    put(g,hexPrism(.3,.4,.03),C.rockDark,.1,GT-1.16,.05);
    ticks.push(t=>{g.position.y=Y0+alt+Math.sin(t*.8+i*2.1)*.07;});});

  // —— 建筑群（主岛）——
  // 六边形穹顶大厅：中央环形柱廊 + 顶部六角拱
  {const[cx,cz]=cellXZ(...offToAxial(7,5)),by=Y0+GT;
    for(let k=0;k<6;k++){const a=k*TAU/6+Math.PI/6;put(isleGroups.A.g.children[0],grad(hexPrism(.55,2.8,.04),.7,1),C.t2,cx+Math.cos(a)*2.4,by,cz+Math.sin(a)*2.4);
      const[ax,az]=[cx+Math.cos(a)*2.4,cz+Math.sin(a)*2.4],[bx,bz]=[cx+Math.cos(a+TAU/6)*2.4,cz+Math.sin(a+TAU/6)*2.4];
      const G=isleGroups.A.g.children[0],m=put(G,box(Math.hypot(bx-ax,bz-az)*.72,.12,.24),C.t3,(ax+bx)/2,by+2.8,(az+bz)/2);m.rotation.y=Math.atan2(bz-az,bx-ax);}
    put(isleGroups.A.g.children[0],hexPrism(1.4,.18,.04),C.t3,cx,by+2.8,cz);
    flat(isleGroups.A.g.children[0],hexPrism(2.6,.06,0),C.t2,cx,by-.01,cz);}
  // 观测塔（主岛右上角）
  {const[tx,tz]=cellXZ(...offToAxial(12,2)),by=Y0+GT;
    const G=isleGroups.A.g.children[0];
    put(G,grad(hexPrism(.7,4.5,.04),.72,1),C.t1,tx,by,tz);put(G,hexPrism(.9,.2,.03),C.t3,tx,by+4.5,tz);
    put(G,hexPrism(.5,1.2,.04),C.t2,tx,by+4.7,tz);put(G,hexPrism(.3,.06,0),C.t3,tx,by+5.9,tz);
    put(G,cone(.12,.5,4),C.t3,tx,by+6,tz);}

  // —— 海面 ——
  const ctr=[cellXZ(...offToAxial(7,5))[0],cellXZ(...offToAxial(7,5))[1]];
  const sp=3.2,NX=44,NZ=50,pos=[],idx=[];
  for(let j=0;j<NZ;j++)for(let i=0;i<NX;i++)pos.push(ctr[0]+(i-NX/2+(j%2)*.5)*sp+(ran()-.5)*1.2,0,ctr[1]+(j-NZ/2)*sp*.866+(ran()-.5)*1.2);
  for(let j=0;j<NZ-1;j++)for(let i=0;i<NX-1;i++){const p=j*NX+i,q=p+NX;if(j%2)idx.push(p,q,q+1,p,q+1,p+1);else idx.push(p,q,p+1,p+1,q,q+1);}
  const sg=new THREE.BufferGeometry(),sa=new THREE.Float32BufferAttribute(pos,3);sg.setAttribute('position',sa);sg.setIndex(idx);sg.computeVertexNormals();sg.userData.kind='sea';
  const sea=new THREE.Mesh(sg,C.sea);sea.receiveShadow=true;dyn.add(sea);
  ticks.push(t=>{for(let i=0;i<sa.count;i++){const x=sa.getX(i),z=sa.getZ(i);sa.setY(i,.7+.34*Math.sin(x*.21+t*.7)+.26*Math.sin(z*.27-t*.55+x*.11)+.14*Math.sin((x+z)*.5+t*1.1));}sa.needsUpdate=true;});

  // 云
  for(let i=0;i<9;i++){const g=new THREE.Group(),y=2+ran()*5,b=(ran()-.5)*70,a0=ran()*120,v=.25+ran()*.3,s=1+ran()*1.1;dyn.add(g);
    for(let k=0;k<5;k++){const m=put(g,octa(1),C.cloud,(k-2)*1.5*s*.7+(ran()-.5),(ran()-.5)*.3,(ran()-.5)*1.6*s,ran()*3,ran()*3,0);m.scale.set(s*(1.1+ran()*.5),s*.42,s*(.8+ran()*.4));m.receiveShadow=false;}
    ticks.push(t=>{const a=((a0+v*t)%120)-60;g.position.set(ctr[0]+WIND[0]*a-WIND[1]*b,y,ctr[1]+WIND[1]*a+WIND[0]*b);});}

  // 瀑布
  const A=isleGroups.A;
  for(const c of f.all()){if(!c.falls)continue;const o=isleGroups[c.isle];
    for(const fl of c.falls){const[nx,nz]=edgeNormal(fl.k),ex=c.x+nx*AP,ez=c.z+nz*AP,drop=fl.top-fl.low,ry=Math.atan2(nx,nz);
      for(let i=0;i<16;i++){const m=flat(o.dy,box(.07+ran()*.1,.5+ran()*.9,.014),ran()<.6?C.water:C.mist,0,0,0,ry),off=(ran()-.5)*.8,y0=ran()*drop,v=2.2+ran()*1.4;
        ticks.push(t=>{const d=(y0+v*t)%drop,e=smooth(0,.6,d)*smooth(0,1.2,drop-d);m.position.set(ex+nx*.02-nz*off,fl.top-d,ez+nz*.02+nx*off);m.scale.set(1,Math.max(.001,e),1);});}
      steamAt(dyn,ticks,ran,ex+nx*.2,1.2,ez+nz*.2,{n:5,h:2.4,k:3.2,mat:C.mist,wind:WIND,period:5});
      const ring=flat(dyn,prism([[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]],.03,0),C.seaFoam,ex+nx*.2,1.15,ez+nz*.2);
      ticks.push(t=>{const k=.8+.2*Math.sin(t*1.4);ring.scale.set(k,1,k);ring.rotation.y=t*.1;});}}

  waterLife(A.dy,ticks,f.all().filter(c=>c.liq),ran,{wind:WIND,foam:C.foam,rings:10,streak:.3,lap:.6});
  drift(dyn,ticks,ran,{n:70,mats:[C.pink,C.pinkHi,C.t3],center:ctr,W:44,B:14,y:[Y0+.6,Y0+4.5],size:[.03,.06],v:[.4,.9],wind:WIND,fall:1.6});
  flock(dyn,ticks,ran,{n:10,x:ctr[0]+2,z:ctr[1],y:Y0+5.5,r:[5,9],mats:[C.t3,C.t2],speed:.26,size:.09});
  for(let i=0;i<14;i++){const m=put(dyn,prism([[-.25,-.25],[.25,-.25],[.25,.25],[-.25,.25]],.3+ran()*.7,0),ran()<.5?C.rock:C.rockDark,0,0,0);m.castShadow=false;
    const a0=ran()*TAU,rr=9+ran()*7,y=Y0-2.5-ran()*5.5,sp2=(.03+ran()*.04)*(ran()<.5?1:-1),ph=ran()*TAU;
    ticks.push(t=>{const a=a0+t*sp2;m.position.set(ctr[0]+Math.cos(a)*rr*1.2,y+Math.sin(t*.5+ph)*.3,ctr[1]+Math.sin(a)*rr);m.rotation.set(ph+t*.1,t*.07+ph,ph);});}

  // 标注
  const tag=(text,col,row,dy=.12)=>{const c=f.off(col,row);tags.push({text,at:new THREE.Vector3(c.x,Y0+altOf[c.isle]+(c.peak||c.top)+dy,c.z)});};
  tag('草甸',2,4);tag('花丛',1,5);tag('花树',3,2);tag('白石残垣',10,7);tag('倒柱 · 掩体',3,3,.5);tag('神殿石阶',11,2);tag('池水',6,5);tag('溪流坠向海面',7,10);
  tag('小岛 · 高处',-4,2,.3);tag('小岛 · 低处',18,6,.3);tag('孤岛 · 够不着',20,-2,.4);
  tags.push({text:'悬空石板',at:new THREE.Vector3(...cellXZ(...offToAxial(-1,3)).flatMap((v,i)=>i?[Y0+.8,v]:[v]))},{text:'穹顶大厅',at:new THREE.Vector3(ctr[0],Y0+6.5,ctr[1])},{text:'观测塔',at:new THREE.Vector3(...cellXZ(...offToAxial(12,2)).flatMap((v,i)=>i?[Y0+8,v]:[v]))},{text:'海',at:new THREE.Vector3(ctr[0]+9,1.4,ctr[1]+13)});

  const frame2=new THREE.Box3();for(const c of f.all())frame2.expandByPoint(new THREE.Vector3(c.x-S,Y0-c.len,c.z-AP)).expandByPoint(new THREE.Vector3(c.x+S,Y0+2.6,c.z+AP));frame2.expandByPoint(new THREE.Vector3(ctr[0],1,ctr[1]+4));
  return {root,box:frame2,tags,tick:t=>{for(const fn of ticks)fn(t);}};
}

SCENES.S7={title:'浮空岛 · 观者基地',bg:0x5d97b8,az:.5,el:.44,fit:.74,light:{ambient:.72,key:3.3,rim:1.1,rimColor:0xcfe6f5,floor:0x7fb0cc,sky:0xffffff},build,
  shots:[['全景',{az:.5,el:.44,zoom:1}],['基地岛面',{az:.5,el:.74,zoom:1.9,at:[10,8,Y0]}],['岛底',{az:.9,el:.16,zoom:1.5,at:[10,8,Y0-4]}],['穹顶大厅',{az:.7,el:.6,zoom:3.2,at:[10,8,Y0+2]}],['小岛与石板',{az:.9,el:.5,zoom:3.6,at:[-2,6,Y0]}]],
  note:'四座浮空岛高低错落，每一格往下垂一根石柱，越靠岛心越长，合起来是倒悬的山。主岛上是观者的白石建筑群：六边形穹顶大厅、环形柱廊、观测塔；水渠在岛沿汇成两道溪流垂向海面。两座小岛各由两块悬空石板连接，孤岛够不着。下方是起伏的海面和漂移的云。'};
