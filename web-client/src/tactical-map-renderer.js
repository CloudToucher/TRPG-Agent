import * as THREE from 'three';
import { stone, prism, box, cone, hexPrism, octa, put, configureRenderer, rig, fitShadow, ground, inspectMesh, seeded } from './style-lab.kit.js';
import { mergeStatic } from './style-lab.scene.kit.js';
import { createPiece } from './style-lab.pieces.js';
import './style-lab.pieces.sanctuary.js';
import { HEX_SIZE, cellAt, neighbors, walkable, canStep, findPath, auditMap, keyOf } from './tactical-map-model.js';

const C={ivory:0xe5e4dc,pale:0xcbd0cb,white:0xf8f7ef,ink:0x30393c,dark:0x202c31,grey:0x879390,road:0x626e70,road2:0x6a7576,teal:0x56858a,cyan:0x2aa9bd,orange:0xda713f,red:0xa64c39,sea:0x36565b,brine:0x86afb0,salt:0xe3e2d5};
const MAT=Object.fromEntries(Object.entries(C).map(([k,v])=>[k,stone(v,.69)]));
const hex=(r)=>Array.from({length:6},(_,i)=>[Math.cos(i*Math.PI/3)*r,Math.sin(i*Math.PI/3)*r]);
function block(parent,w,h,d,mat,x,y,z,ry=0){return put(parent,box(w,h,d),mat,x,y+h/2,z,0,ry);}
function line(parent,a,b,width,mat,y) {
  const dx=b.x-a.x,dz=b.z-a.z;
  return block(parent,width,.025,Math.hypot(dx,dz),mat,(a.x+b.x)/2,y??Math.max(a.height,b.height)+.03,(a.z+b.z)/2,Math.atan2(dx,dz));
}
function rim(parent,cell,mat,width=.035,radius=.88,y=cell.height+.035) {
  const p=hex(radius).map(([x,z])=>({x:cell.x+x,z:cell.z+z}));
  for(let i=0;i<6;i++)line(parent,p[i],p[(i+1)%6],width,mat,y);
}
function footprint(map,o) {
  const a=cellAt(map,o.a,o.c),b=cellAt(map,o.b,o.d);
  const cs=map.cells.filter(c=>c.col>=o.a&&c.col<=o.b&&c.row>=o.c&&c.row<=o.d);
  const minX=Math.min(...cs.map(c=>c.x))-.76,maxX=Math.max(...cs.map(c=>c.x))+.76;
  const minZ=Math.min(...cs.map(c=>c.z))-.65,maxZ=Math.max(...cs.map(c=>c.z))+.65;
  return {x:(minX+maxX)/2,z:(minZ+maxZ)/2,w:maxX-minX,d:maxZ-minZ,y:a.height,front:maxZ,cells:cs};
}
function cross(parent,x,y,z,mat,size=.65){block(parent,size,.14,.035,mat,x,y-size*.07,z);block(parent,.14,size,.04,mat,x,y-size/2,z+.006);}
function crate(parent,x,y,z,w=1.05,d=.9,mat=MAT.grey) {
  block(parent,w,.67,d,mat,x,y,z);block(parent,w+.025,.055,d+.025,MAT.pale,x,y+.67,z);
  for(const q of [-.31,.31])block(parent,.075,.68,d+.03,MAT.dark,x+q*w,y,z);
}
function car(parent,c,tone) {
  const m=[MAT.pale,MAT.teal,MAT.ivory][tone%3];
  block(parent,1.44,.38,.79,m,c.x,c.height+.10,c.z);
  block(parent,.77,.35,.73,MAT.dark,c.x-.05,c.height+.48,c.z);
  block(parent,.75,.045,.72,m,c.x-.05,c.height+.83,c.z);
  for(const x of [-.48,.48])for(const z of [-.38,.38])block(parent,.24,.23,.10,MAT.ink,c.x+x,c.height+.015,c.z+z);
  for(const z of [-.27,.27])block(parent,.025,.09,.14,MAT.ivory,c.x+.73,c.height+.24,c.z+z);
  block(parent,.12,.035,.64,MAT.orange,c.x+.42,c.height+.485,c.z);
}
function building(parent,detail,cut,map,o) {
  const f=footprint(map,o),{x,z,w,d,y,front}=f,h=o.height;
  const m=o.kind==='clinic'?MAT.ivory:MAT.pale;
  block(parent,w,h,d,m,x,y,z);
  block(parent,w+.05,.18,d+.05,MAT.ink,x,y,z);
  // Recessed facade band, split by concrete piers. Every detail stays inside the blocked footprint.
  block(parent,w-.26,.79,.025,MAT.dark,x,y+.92,front+.017);
  for(let k=-w/2+.52;k<w/2;k+=1.04)block(parent,.10,1.04,.055,MAT.pale,x+k,y+.82,front+.04);
  block(parent,.025,.74,d-.4,MAT.dark,x+w/2+.018,y+1.0,z);
  for(let k=-d/2+.5;k<d/2;k+=.85)block(parent,.04,.85,.09,MAT.pale,x+w/2+.035,y+.95,z+k);
  const roofY=y+h;
  block(cut,w+.18,.16,d+.18,MAT.white,x,roofY,z);
  block(cut,w-.36,.06,d-.36,MAT.grey,x,roofY+.17,z);
  for(const dz of [-d/2,d/2])block(cut,w+.1,.17,.12,MAT.ivory,x,roofY+.18,z+dz);
  for(const dx of [-w/2,w/2])block(cut,.12,.17,d,MAT.ivory,x+dx,roofY+.18,z);
  for(let i=0;i<(o.kind==='clinic'?3:1);i++) {
    const xx=x+(i-1)*1.6;
    block(detail,1.1,.38,.85,MAT.pale,xx,roofY+.23,z-.42);
    for(let j=0;j<5;j++)block(detail,.7,.025,.045,MAT.ink,xx,roofY+.62,z-.68+j*.12);
    block(detail,.32,.18,.36,MAT.grey,xx+.48,roofY+.24,z+.30);
  }
  if(o.kind==='clinic') {
    const entry=cellAt(map,8,3).x;
    block(parent,2.05,1.85,.035,MAT.teal,entry,y+.05,front+.04);
    for(const dx of [-.94,.94])block(parent,.095,1.9,.12,MAT.white,entry+dx,y+.05,front+.08);
    block(parent,.035,1.8,.07,MAT.pale,entry,y+.07,front+.08);
    for(const dx of [-.15,.15])block(parent,.035,.30,.07,MAT.ivory,entry+dx,y+.75,front+.13);
    block(parent,4.2,.17,.90,MAT.teal,entry,y+2.12,front+.31);
    block(parent,3.7,.15,.87,MAT.white,entry,y+2.29,front+.31);
    block(parent,1.8,.72,.09,MAT.teal,x-w*.31,y+2.12,front+.06);
    cross(parent,x-w*.31,y+2.48,front+.12,MAT.white,.50);
    for(const dx of [-1.48,1.48]){block(parent,.095,.83,.095,MAT.ink,entry+dx,y,front+.63);block(parent,.11,.12,.11,MAT.orange,entry+dx,y+.69,front+.63);}
    // Short service door faces the west alley.
    block(parent,.035,1.65,.94,MAT.teal,x-w/2-.025,y+.04,z-.55);
    block(parent,.09,1.8,1.1,MAT.pale,x-w/2-.07,y,z-.55);
    block(parent,.10,1.55,.76,MAT.dark,x-w/2-.13,y+.03,z-.55);
    block(detail,.12,1.0,.12,MAT.ink,x+w*.38,roofY+.2,z-d*.3);
    block(detail,.95,.8,.95,MAT.pale,x+w*.38,roofY+.68,z-d*.3);
    put(detail,cone(.65,.3,6),MAT.grey,x+w*.38,roofY+1.63,z-d*.3);
  } else {
    block(parent,w-.1,.60,.12,MAT.teal,x,y+h-.75,front+.06);
    for(let i=0;i<5;i++)block(parent,.10,.25,.035,MAT.ivory,x+(i-2)*.43,y+h-.57,front+.13);
    block(parent,1.20,1.70,.04,MAT.dark,x+w*.20,y+.04,front+.07);
    for(let i=0;i<3;i++)crate(detail,x-w*.27+i*.45,y,front-.32,.36,.39,MAT.pale);
  }
}
function container(parent,f,o) {
  const tones=[MAT.teal,MAT.grey,MAT.ivory],m=tones[o.tone%3],h=1.25*(o.tiers||1);
  block(parent,f.w-.12,h,f.d-.18,m,f.x,f.y,f.z);
  for(const dz of [-f.d/2+.07,f.d/2-.07]) {
    for(let i=-f.w/2+.22;i<f.w/2-.12;i+=.36)block(parent,.055,h-.16,.055,MAT.pale,f.x+i,f.y+.08,f.z+dz);
    block(parent,f.w-.12,.09,.06,MAT.ink,f.x,f.y+.04,f.z+dz);
    block(parent,f.w-.12,.08,.075,MAT.pale,f.x,f.y+h-.08,f.z+dz);
  }
  for(const dx of [-f.w/2+.07,f.w/2-.07])for(const dz of [-f.d/2+.06,f.d/2-.06])block(parent,.12,h,.12,MAT.ink,f.x+dx,f.y,f.z+dz);
  for(let t=1;t<(o.tiers||1);t++)block(parent,f.w+.02,.08,f.d-.1,MAT.ink,f.x,f.y+1.25*t,f.z);
  const end=f.x+f.w/2-.045;
  for(const zz of [-.24,.24])block(parent,.065,h-.22,.035,MAT.ink,end,f.y+.11,f.z+zz);
  block(parent,.065,.23,.42,MAT.orange,end+.02,f.y+.48,f.z);
}
function crane(parent,detail,map) {
  const p=cellAt(map,9,0),x=p.x,z=p.z-1.8,y=.34,h=8.6;
  for(const dx of [-3.6,3.6])for(const dz of [-1.3,1.3]) {
    block(parent,.34,h,.34,MAT.pale,x+dx,y,z+dz);
    block(parent,.75,.32,.85,MAT.ink,x+dx,y,z+dz);
  }
  for(const dz of [-1.3,1.3])block(parent,8,.45,.42,MAT.teal,x,y+h,z+dz);
  block(parent,.42,.45,20,MAT.teal,x+3.8,y+h,z+7.4);
  block(parent,.42,.45,20,MAT.teal,x+5.7,y+h,z+7.4);
  for(let i=0;i<8;i++)block(parent,2.2,.13,.12,MAT.grey,x+4.75,y+h-.15,z-2+i*2.5);
  block(parent,1.9,1.2,1.8,MAT.ivory,x+1.8,y+h+.42,z);
  block(parent,1.3,.49,.035,MAT.dark,x+1.8,y+h+.72,z+.92);
  block(parent,2.2,.28,1.2,MAT.orange,x+4.75,y+h+.12,z+9.5);
  for(const dx of [-.55,.55])for(const dz of [-.35,.35])block(detail,.023,3.2,.023,MAT.ink,x+4.75+dx,y+h-3.2,z+9.5+dz);
  block(detail,1.8,.16,1.1,MAT.ink,x+4.75,y+h-3.30,z+9.5);
}
function harbor(parent,detail,map) {
  const p=cellAt(map,17,6),{x,z}=p;
  const hull=[[-2.8,-10],[1.8,-10],[2.8,-7.5],[2.8,8.2],[1.1,10.4],[-2.8,9.3]];
  put(parent,prism(hull,1.8),MAT.dark,x,-.19,z);
  put(parent,prism(hull,.24),MAT.red,x,.12,z);
  // Bridge stays outside the walkable deck.
  block(parent,4.0,2.5,2.45,MAT.ivory,x,2.02,z-10.2);
  block(parent,4.15,.13,2.65,MAT.pale,x,4.52,z-10.2);
  block(parent,3.55,.66,.045,MAT.dark,x,3.46,z-8.95);
  for(const dx of [-1.24,-.42,.42,1.24])block(parent,.095,.7,.08,MAT.ivory,x+dx,3.44,z-8.91);
  block(parent,.8,1.65,.8,MAT.ink,x-1.05,4.65,z-10.2);
  block(parent,.83,.37,.83,MAT.orange,x-1.05,5.75,z-10.2);
  block(parent,.07,1.55,.07,MAT.pale,x+1.2,4.67,z-10.2);
  block(parent,1.4,.065,.065,MAT.pale,x+1.2,6.0,z-10.2);
  // Deck rail follows the outer edge. The gangway opening remains clear.
  for(const c of map.cells.filter(c=>c.zone==='deck')) {
    if(c.col===16&&c.row!==7)block(detail,.055,.49,1.32,MAT.pale,c.x-.84,c.height,c.z);
    if(c.col===18)block(detail,.055,.49,1.32,MAT.pale,c.x+.84,c.height,c.z);
  }
  for(const col of [14,15]) {
    const c=cellAt(map,col,7);
    for(const dz of [-.60,.60])block(detail,1.55,.45,.055,MAT.pale,c.x,c.height,c.z+dz);
    for(let j=0;j<4;j++)block(detail,.045,.026,1.12,MAT.ivory,c.x+(j-1.5)*.25,c.height+.01,c.z);
  }
  crane(parent,detail,map);
  const seaR=seeded(map.seed+7);
  for(let i=0;i<70;i++) {
    const xx=12+seaR()*16,zz=-21+seaR()*43;
    block(detail,.35+seaR()*1.2,.013,.04,MAT.teal,xx,-.03,zz);
  }
}
function relay(parent,detail,f) {
  block(parent,f.w-.1,1.55,f.d-.1,MAT.ivory,f.x,f.y,f.z);
  block(parent,f.w,.12,f.d,MAT.ink,f.x,f.y+1.55,f.z);
  block(parent,1.2,1.2,.05,MAT.teal,f.x,f.y+.05,f.z+f.d/2);
  block(parent,.16,2.8,.16,MAT.ink,f.x+.8,f.y+1.7,f.z);
  for(const dy of [2.3,3.5,4.3])block(parent,1.4,.10,.10,MAT.pale,f.x+.8,f.y+dy,f.z);
  put(detail,octa(.30),MAT.orange,f.x+.8,f.y+4.7,f.z);
  block(parent,1.1,.10,1.1,MAT.teal,f.x-1.1,f.y+1.7,f.z,Math.PI/10);
}
function natural(parent,detail,map,ran) {
  for(const [x,z,h] of [[-13,-12,4],[-8,-13,2.6],[11,-12,3.7],[15,-10,2.7],[-14,8,2.2],[13,12,2.9]]) {
    put(parent,hexPrism(2.4,h,.03),MAT.pale,x,-.4,z,0,ran()*2,0);
    put(parent,hexPrism(2.5,.16),MAT.ivory,x,h-.4,z,0,0,0);
  }
  const p=cellAt(map,4,10);
  block(parent,1.6,.42,.8,MAT.grey,p.x,.34,p.z);
  block(parent,.85,.18,.9,MAT.ivory,p.x-.3,.76,p.z);
  for(let i=0;i<5;i++)block(detail,.06,.035,.42,MAT.ink,p.x-.7+i*.18,.96,p.z);
  for(let i=0;i<6;i++){const c=cellAt(map,7+i,11);block(detail,.10,.27,.10,MAT.ink,c.x,c.height,c.z);block(detail,.2,.06,.2,MAT.orange,c.x,c.height+.27,c.z);}
}
function disposeObject3D(root) {
  if (!root) return;
  root.traverse(o => {
    if (o.isMesh && o.geometry) o.geometry.dispose();
  });
}
function clearDisposableGroup(group) {
  if (!group) return;
  for (const child of [...group.children]) {
    group.remove(child);
    disposeObject3D(child);
  }
}
function buildWorld(map) {
  const root=new THREE.Group(),src=new THREE.Group(),details=new THREE.Group(),roof=new THREE.Group();
  const pickMeshes=[],ran=seeded(map.seed),heightMaterials=[MAT.ivory,MAT.pale,MAT.white,MAT.ivory];
  // A solid exhibit base gives the map a readable edge without adding playable cells.
  block(src,28,.52,23,MAT.dark,0,-.57,0);
  block(src,28.10,.065,23.10,MAT.pale,0,-.05,0);
  for(const x of [-10,-6,-2,2,6,10])block(src,.65,.08,.035,MAT.orange,x,-.26,11.53);
  if(map.id==='harbor')block(src,20,.08,48,MAT.sea,19,-.18,0);
  const bases=new THREE.Group(),tops=new THREE.Group();
  for(const c of map.cells) {
    let material=map.id==='salt'?heightMaterials[c.variant]:c.zone==='road'?[MAT.road,MAT.road2][c.variant%2]:MAT.ivory;
    if(c.terrain==='water')material=c.zone==='brine'?MAT.brine:MAT.sea;
    if(c.zone==='deck'||c.zone==='ramp')material=MAT.grey;
    if(c.terrain==='wall'||c.terrain==='cover')material=c.zone==='road'?MAT.road:map.id==='salt'?MAT.ivory:MAT.pale;
    if(c.terrain==='high'&&map.id==='salt')material=MAT.white;
    const base=put(bases,prism(hex(.931),Math.max(.07,c.height+.06)),MAT.grey,c.x,-.06,c.z);
    base.castShadow=false;
    const tile=put(tops,prism(hex(.924),.045),material,c.x,c.height-.045,c.z);
    tile.castShadow=false;tile.userData.cell=c.key;pickMeshes.push(tile);
    if(c.terrain==='rough')for(let i=0;i<6;i++) {
      const xx=c.x+(ran()-.5)*.95,zz=c.z+(ran()-.5)*.9;
      block(details,.16+ran()*.26,.07+ran()*.13,.1+ran()*.22,i%2?MAT.pale:MAT.grey,xx,c.height,zz,ran()*3);
    }
    if(c.zone==='road'&&c.row===7&&c.col%2===0)block(details,.77,.012,.075,MAT.pale,c.x,c.height+.006,c.z);
    if(map.id==='clinic'&&c.zone==='road'&&[5,8].includes(c.row))block(details,1.0,.012,.055,MAT.pale,c.x,c.height+.008,c.z+(c.row===5?-.49:.49));
    if(map.id==='harbor'&&c.zone==='dock'&&c.col===13)block(details,.065,.012,.88,MAT.orange,c.x+.58,c.height+.009,c.z);
    if(map.id==='harbor'&&c.zone==='dock'&&c.row===8&&c.col<13)block(details,.48,.012,.055,MAT.pale,c.x,c.height+.009,c.z);
    if(c.terrain==='water')for(const n of neighbors(map,c)) {
      if(n.terrain==='water')continue;
      const mid={x:(n.x+c.x)/2,z:(n.z+c.z)/2},dx=n.z-c.z,dz=-(n.x-c.x),len=Math.hypot(dx,dz);
      line(details,{x:mid.x-dx/len*.42,z:mid.z-dz/len*.42},{x:mid.x+dx/len*.42,z:mid.z+dz/len*.42},.055,MAT.pale,c.height+.02);
    }
  }
  root.add(mergeStatic(bases));root.add(tops);
  for(const o of map.objects) {
    const f=footprint(map,o),c=f.cells[0];
    if(o.kind==='clinic'||o.kind==='store')building(src,details,roof,map,o);
    else if(o.kind==='car')car(src,c,o.tone);
    else if(o.kind==='container')container(src,f,o);
    else if(o.kind==='relay')relay(src,details,f);
    else if(o.kind==='crystal') {
      for(let i=0;i<4;i++){const h=o.height*(.5+ran()*.5),xx=c.x+(ran()-.5)*.75,zz=c.z+(ran()-.5)*.6;put(src,hexPrism(.20+ran()*.12,h,.012),i%2?MAT.pale:MAT.white,xx,c.height,zz);put(src,cone(.30,.44,6),MAT.white,xx,c.height+h+.20,zz);}
    } else if(o.kind==='ruin') {
      block(src,f.w,.85,.45,MAT.grey,f.x,f.y,f.z);
      for(let i=0;i<6;i++)block(src,.70,.6+ran()*1.1,.8,MAT.pale,f.x+(i-2.5)*.82,f.y,f.z+.1,ran()*.2);
      for(let i=0;i<4;i++)block(src,.05,1.7,.05,MAT.ink,f.x+(i-1.5)*1.2,f.y,f.z);
    } else {
      block(src,1.05,.70,.60,MAT.pale,c.x,c.height,c.z);
      block(src,1.12,.11,.65,MAT.ink,c.x,c.height+.7,c.z);
      for(const xx of [-.32,0,.32])block(src,.15,.17,.035,MAT.orange,c.x+xx,c.height+.37,c.z+.32,0);
    }
  }
  if(map.id==='harbor')harbor(src,details,map);
  if(map.id==='salt')natural(src,details,map,ran);
  if(map.id==='clinic') {
    const c=cellAt(map,1,10);
    block(src,1.6,.15,1,MAT.pale,c.x,c.height,c.z);
    block(src,.18,3.2,.18,MAT.ink,c.x,c.height,c.z);
    block(src,1.3,.12,.14,MAT.ink,c.x+.53,c.height+3.2,c.z);
    block(src,.45,.10,.28,MAT.ivory,c.x+1.02,c.height+3.10,c.z);
    for(let i=0;i<5;i++){const p=cellAt(map,13+i,12);block(details,.2,.08,.32,MAT.grey,p.x,p.height,p.z,ran()*3);}
    // Crosswalks and parking-bay lines are ground-level geometry.
    for(const col of [1,16])for(const row of [5,6,7,8]){const p=cellAt(map,col,row);block(details,.65,.012,.5,MAT.pale,p.x,p.height+.011,p.z);}
    for(const col of [3,5,7,9]){const p=cellAt(map,col,10);block(details,.055,.012,1.15,MAT.grey,p.x,p.height+.01,p.z);}
  }
  root.add(mergeStatic(src));
  const detailMerged=mergeStatic(details),roofMerged=mergeStatic(roof);
  disposeObject3D(details);disposeObject3D(roof);
  root.add(detailMerged,roofMerged);
  const overlay=new THREE.Group(),pathGroup=new THREE.Group(),hazards=new THREE.Group(),units=new THREE.Group();root.add(overlay,pathGroup,hazards,units);
  for(const c of map.cells) {
    if(c.hazard){rim(hazards,c,MAT.orange,.065,.82);block(hazards,.42,.025,.09,MAT.orange,c.x,c.height+.045,c.z,Math.PI/4);}
    if(c.terrain==='wall'||c.terrain==='cover')rim(overlay,c,MAT.ink,.025,.865,c.height+.02);
    else if(c.terrain==='water')rim(overlay,c,MAT.teal,.025,.865,c.height+.02);
  }
  const goal=cellAt(map,...map.spec.goal);rim(root,goal,MAT.cyan,.095,.80);rim(root,goal,MAT.white,.035,.65);
  const beacon=put(root,octa(.21),MAT.cyan,goal.x,goal.height+.45,goal.z);beacon.scale.y=1.5;
  const pieces=map.units.map(u=>{
    const c=cellAt(map,...u.at),g=createPiece('B7',u.archetype,u.side);g.position.set(c.x,c.height+.035,c.z);units.add(g);return {spec:u,mesh:g};
  });
  return {root,tops,pickMeshes,details:detailMerged,roof:roofMerged,overlay,pathGroup,hazards,pieces,beacon,goal};
}
export function createMapViewer(canvas,onSelect=()=>{}) {
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});configureRenderer(renderer);
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));
  const scene=new THREE.Scene();scene.background=new THREE.Color(0xd3d4cd);
  const camera=new THREE.OrthographicCamera(-20,20,15,-15,.1,240);
  const key=rig(scene,{ambient:1.0,key:3.5,rim:.8,floor:0xa0aba7,keyColor:0xfffaf1});key.shadow.mapSize.set(2048,2048);
  let world=null,map=null,mode='scene',az=.63,el=.83,zoom=1,target=new THREE.Vector3(0,1.0,0),down=null,frame=0,raf,route=[],selected=null,phase=0,dirty=true;
  const floor=ground(scene,0xd3d4cd,new THREE.Vector3(),22,-.67);
  const ray=new THREE.Raycaster(),pointer=new THREE.Vector2();
  const selection=new THREE.Group();scene.add(selection);
  function size() { const r=canvas.getBoundingClientRect();renderer.setSize(r.width,r.height,false);dirty=true; }
  const observer=new ResizeObserver(size);observer.observe(canvas);
  function cameraUpdate() {
    const aspect=canvas.clientWidth/canvas.clientHeight,half=15.8/zoom;
    camera.left=-half*aspect;camera.right=half*aspect;camera.top=half;camera.bottom=-half;
    camera.position.set(target.x+Math.sin(az)*55*Math.cos(el),target.y+Math.sin(el)*55,target.z+Math.cos(az)*55*Math.cos(el));
    camera.lookAt(target);camera.updateProjectionMatrix();camera.updateMatrixWorld();
  }
  function refreshPath(path=map?.route||[]) {
    route=path;clearDisposableGroup(world.pathGroup);
    for(let i=0;i<path.length;i++) {
      const c=path[i];rim(world.pathGroup,c,MAT.cyan,.042,.52);
      if(i)line(world.pathGroup,path[i-1],c,.065,MAT.cyan,Math.max(path[i-1].height,c.height)+.055);
    }
    dirty=true;
  }
  function applyMode() {
    world.overlay.visible=mode==='tactical';world.pathGroup.visible=mode==='tactical';
    world.roof.visible=mode==='scene';world.details.visible=mode==='scene';
    world.hazards.visible=mode==='tactical'||phase>0;
    scene.background.setHex(mode==='tactical'?0xb9c4c1:0xd3d4cd);
    floor.material.color.setHex(mode==='tactical'?0xb9c4c1:0xd3d4cd);dirty=true;
  }
  function showSelection(c) {
    clearDisposableGroup(selection);
    if(c)rim(selection,c,MAT.white,.075,.86);
    dirty=true;
  }
  function audit() {
    const style=[];let triangles=0,meshes=0;const mergedGroups=new Set();
    scene.traverse(o=>{
      if(!o.userData?.merged)return;
      const info=o.userData.merged;
      mergedGroups.add(o);meshes+=info.meshes;triangles+=info.tris;style.push(...info.issues);
    });
    scene.traverse(o=>{
      if(!o.isMesh)return;
      let parent=o.parent,insideMerged=false;
      while(parent){if(mergedGroups.has(parent)){insideMerged=true;break;}parent=parent.parent;}
      if(insideMerged)return;
      const report=inspectMesh(o);triangles+=report.tris;meshes++;style.push(...report.issues);
    });
    const model=auditMap(map),geometryViolations=[...new Set(style)];
    return {...model,mode,meshes,triangles,drawCalls:renderer.info.render.calls,geometryViolations,violations:[...model.violations,...geometryViolations]};
  }
  function load(next) {
    if(world){scene.remove(world.root);disposeObject3D(world.root);}
    clearDisposableGroup(selection);
    map=next;world=buildWorld(map);scene.add(world.root);phase=0;selected=null;
    ({az,el,zoom}=map.spec.camera);target.set(0,map.id==='harbor'?1.4:1.0,0);
    fitShadow(key,new THREE.Vector3(0,1,0),27);refreshPath();applyMode();dirty=true;
  }
  function view(preset) {
    if(preset==='overview'){({az,el,zoom}=map.spec.camera);target.set(0,map.id==='harbor'?1.4:1,0);}
    if(preset==='top'){az=0;el=1.48;zoom=1.04;target.set(0,.5,0);}
    if(preset==='detail'){const c=cellAt(map,...map.spec.focus);target.set(c.x,c.height+.8,c.z);zoom=1.8;az=map.id==='harbor'?.8:.33;el=.70;}
    dirty=true;
  }
  function setPhase(n) {
    phase=Math.max(0,Math.min(2,n));
    const step=phase===0?0:phase===1?Math.floor((map.route.length-1)*.5):map.route.length-1;
    const c=map.route[step];if(c)world.pieces[0].mesh.position.set(c.x,c.height+.035,c.z);
    applyMode();dirty=true;
  }
  function pick(clientX,clientY) {
    const b=canvas.getBoundingClientRect();pointer.set((clientX-b.left)/b.width*2-1,-(clientY-b.top)/b.height*2+1);ray.setFromCamera(pointer,camera);
    const hit=ray.intersectObjects(world.pickMeshes,false)[0];return hit?map.index.get(hit.object.userData.cell):null;
  }
  canvas.addEventListener('contextmenu',e=>e.preventDefault());
  canvas.addEventListener('pointerdown',e=>{down={x:e.clientX,y:e.clientY,az,el,tx:target.x,tz:target.z,pan:e.button===2||e.shiftKey};canvas.setPointerCapture(e.pointerId);});
  canvas.addEventListener('pointermove',e=>{if(!down)return;const dx=e.clientX-down.x,dy=e.clientY-down.y;
    if(down.pan){const u=31.6/(canvas.clientHeight*zoom),ca=Math.cos(az),sa=Math.sin(az);target.x=down.tx-(dx*ca+dy*sa)*u;target.z=down.tz-(-dx*sa+dy*ca)*u;}
    else {az=down.az-dx*.006;el=Math.max(.38,Math.min(1.49,down.el+dy*.004));}dirty=true;
  });
  canvas.addEventListener('pointerup',e=>{if(down&&Math.hypot(e.clientX-down.x,e.clientY-down.y)<5&&e.button===0){selected=pick(e.clientX,e.clientY);showSelection(selected);onSelect(selected,selected?findPath(map,map.spec.start,selected,{safe:true}):[]);}down=null;});
  canvas.addEventListener('pointercancel',()=>{down=null;});
  canvas.addEventListener('wheel',e=>{e.preventDefault();zoom=Math.max(.65,Math.min(3.8,zoom*Math.exp(-e.deltaY*.001)));dirty=true;},{passive:false});
  const labelPositions=()=>{
    cameraUpdate();return map.landmarks.map(l=>{const c=cellAt(map,l.col,l.row),y=l.kind==='objective'?c.height+.6:l.row<=4?c.height+3.7:c.height+.4;
      const p=new THREE.Vector3(c.x,y,c.z).project(camera);return {...l,x:(p.x*.5+.5)*canvas.clientWidth,y:(-.5*p.y+.5)*canvas.clientHeight,visible:p.z>=-1&&p.z<=1&&Math.abs(p.x)<.94&&Math.abs(p.y)<.9};});
  };
  let onFrame=()=>{};
  function animate() {
    raf=requestAnimationFrame(animate);
    if(!dirty)return;
    cameraUpdate();renderer.render(scene,camera);frame++;dirty=false;onFrame();
  }
  animate();
  return {load,view,audit,labelPositions,refreshPath,setPhase,setMode(next){mode=next;applyMode();},setCamera(p){if(p.az!==undefined)az=p.az;if(p.el!==undefined)el=p.el;if(p.zoom!==undefined)zoom=p.zoom;if(p.target)target.fromArray(p.target);dirty=true;},onFrame(fn){onFrame=fn;},get frames(){return frame;},get map(){return map;},get mode(){return mode;},get phase(){return phase;},screenshot(){dirty=true;cameraUpdate();renderer.render(scene,camera);return canvas.toDataURL('image/png');},dispose(){cancelAnimationFrame(raf);observer.disconnect();if(world){scene.remove(world.root);disposeObject3D(world.root);}clearDisposableGroup(selection);renderer.dispose();}};
}
