import * as THREE from 'three';
import { TONE, M, stone, paint, hexPts, hexPrism, ngonPrism, box, wedge, plate, face, ringFace, ringPrism, bar, cone, cyl, octa, tetra, put, inlay, world, rowToAxial, seeded, HEX_R } from './stone-kit.js';

// ============================================================================
// STYLE LAB · A — tile languages
// Every candidate builds the same 7 terrain types (normal / wall / cover /
// high / rubble / water / darkness) from hard-edged white stone. Each builder
// receives (group, tile, ctx) and returns {surfaceY, animate?}. The themes
// re-use a base language and add map-edge constructs + per-tile motifs.
// ============================================================================

const R=HEX_R;
export const SAMPLE_5x5=[
  ['normal','normal','wall','normal','normal'],
  ['normal','high','high','cover','normal'],
  ['darkness','darkness','normal','normal','rubble'],
  ['normal','water','water','normal','rubble'],
  ['normal','water','normal','cover','wall'],
];
export function sampleTiles(layout=SAMPLE_5x5){const out=[];layout.forEach((row,ri)=>row.forEach((type,ci)=>{const {q,r}=rowToAxial(ci,ri);out.push({q,r,key:q+','+r,type,blocked:type==='wall'});}));return out;}

const WALL_H=1.6, COVER_H=.55, HIGH_H=.28;
const rnd=seeded(7);
const scatter=(g,count,maker,spread=.5,ran=rnd)=>{for(let i=0;i<count;i++){const a=ran()*Math.PI*2,d=Math.sqrt(ran())*spread;maker(Math.cos(a)*d,Math.sin(a)*d,ran);}};

// ---------------------------------------------------------------- A1 slab ---
// 整块白石板：厚石板 + 硬倒角；地形靠高度与顶面雕刻凹线。
export function slabTile(g,tile,ctx={}){
  const H=.3,c=.05;const ran=seeded(tile.q*31+tile.r*17+3);
  const base=put(g,hexPrism(R,H,c),ctx.base||M.white);base.userData.tileKey=tile.key;
  let y=H;const anim=[];
  if(tile.type==='wall'){const w=put(g,hexPrism(R*.86,WALL_H,.06),M.white,0,y);w.userData.tileKey=tile.key;
    // carved cross groove on the cap and one horizontal groove band
    inlay(g,bar(R*1.1,.05),paint(TONE.ink),0,y+WALL_H,0,Math.PI/6);inlay(g,bar(R*1.1,.05),paint(TONE.ink),0,y+WALL_H,0,-Math.PI/6);
    y+=WALL_H;}
  else if(tile.type==='cover'){const b=put(g,hexPrism(R*.62,COVER_H,.06,Math.PI/6),M.pale,0,y);b.userData.tileKey=tile.key;inlay(g,face(hexPts(R*.3,Math.PI/6)),paint(TONE.ink),0,y+COVER_H);y+=COVER_H;}
  else if(tile.type==='high'){const h=put(g,hexPrism(R*.97,HIGH_H,.05),M.white,0,y);h.userData.tileKey=tile.key;y+=HIGH_H;inlay(g,ringFace(hexPts(R*.62),hexPts(R*.56)),paint(TONE.slate),0,y);}
  else if(tile.type==='rubble'){scatter(g,6,(x,z,r)=>{const s=.1+r()*.14;put(g,box(s,s*.7,s*1.2,.015),r()<.3?M.grey:M.pale,x,y+s*.35,z,0,r()*Math.PI,0);},.5,ran);y+=.08;}
  else if(tile.type==='water'){base.geometry=hexPrism(R,H-.08,c);y=H-.08;inlay(g,face(hexPts(R*.9)),paint(TONE.ice),0,y);
    const ripples=[0,1,2].map(i=>inlay(g,bar(R*(.9-i*.25),.03),paint(TONE.white),(i-1)*.1,y+.002,(i-1)*.36,.2));anim.push(t=>ripples.forEach((m,i)=>{m.position.x=(i-1)*.1+Math.sin(t*.6+i*2)*.08;}));}
  else if(tile.type==='darkness'){inlay(g,face(hexPts(R*.88)),paint(TONE.black),0,y);const shards=[0,1,2].map(i=>put(g,tetra(.12),M.black,Math.cos(i*2.1)*.35,y+.1,Math.sin(i*2.1)*.35,0,i,0));anim.push(t=>shards.forEach((s,i)=>{s.rotation.y=t*.15+i;}));}
  return {surfaceY:y,animate:anim};
}

// ---------------------------------------------------------- A2 paper fold ---
// 纸模折板：薄板 + 可见侧壁，像卡纸折出来的层叠。
export function paperTile(g,tile,ctx={}){
  const T=.045,LIFT=.22;const ran=seeded(tile.q*13+tile.r*29+5);const anim=[];
  const layer=(r,yb,h,mat=M.white,rot=0)=>{const wall=put(g,ringPrism(hexPts(r,rot),hexPts(r-T,rot),h),mat,0,yb);wall.userData.tileKey=tile.key;const top=put(g,hexPrism(r,T,0,rot),mat,0,yb+h-T);top.userData.tileKey=tile.key;return top;};
  layer(R*.985,0,LIFT);let y=LIFT;
  // fold tabs: tiny wedges at three edges hint at the glued flaps
  for(let i=0;i<3;i++){const a=Math.PI/3*(i*2)+Math.PI/6;put(g,wedge(.14,.07,.22),M.pale,Math.cos(a)*R*.82,.001,Math.sin(a)*R*.82,0,-a+Math.PI/2,0);}
  if(tile.type==='wall'){for(let i=0;i<4;i++){layer(R*(.84-i*.1),y,WALL_H/4,i%2?M.pale:M.white,i*.12);y+=WALL_H/4;}}
  else if(tile.type==='cover'){layer(R*.6,y,COVER_H,M.pale,Math.PI/6);y+=COVER_H;}
  else if(tile.type==='high'){layer(R*.92,y,HIGH_H,M.white,.1);y+=HIGH_H;}
  else if(tile.type==='rubble'){scatter(g,5,(x,z,r)=>{put(g,plate([[-.12,0],[.12,0],[0,.2]],T),r()<.5?M.pale:M.white,x,y+.1,z,r()*.6-.3,r()*Math.PI,r()*.4);put(g,tetra(.07),M.grey,x*.6,y+.05,z*.6);},.5,ran);y+=.06;}
  else if(tile.type==='water'){y=LIFT-.1;const sheet=inlay(g,face(hexPts(R*.9)),paint(TONE.ice),0,y);
    // zig-zag folded strip = ripple
    const strips=[0,1].map(i=>{const s=new THREE.Group();s.position.set(0,y+.01,(i-.5)*.5);g.add(s);for(let k=-3;k<=3;k++)put(s,wedge(.2,.05,.1),M.white,k*.2,0,0,0,0,k%2?0:Math.PI);return s;});
    anim.push(t=>strips.forEach((s,i)=>{s.position.x=Math.sin(t*.5+i*1.7)*.07;}));}
  else if(tile.type==='darkness'){const hole=put(g,ringPrism(hexPts(R*.86),hexPts(R*.7),.05),M.black,0,y);inlay(g,face(hexPts(R*.7)),paint(TONE.black),0,y-.12);const flaps=[0,1,2].map(i=>put(g,plate([[-.18,0],[.18,0],[0,.3]],T),M.ink,Math.cos(i*2.1)*.4,y+.03,Math.sin(i*2.1)*.4,-1.1,-i*2.1+Math.PI/2,0));anim.push(t=>flaps.forEach((f,i)=>{f.rotation.x=-1.1+Math.sin(t*.4+i)*.1;}));}
  return {surfaceY:y,animate:anim};
}

// -------------------------------------------------------------- A3 strata ---
// 石灰岩断面：侧面露出分层肌理（2–3 层不同灰度薄片叠出）。
export function strataTile(g,tile,ctx={}){
  const ran=seeded(tile.q*41+tile.r*7+11);const anim=[];
  const layers=ctx.layers||[[M.slate,.1,.985],[M.grey,.07,1.0],[M.white,.14,.975]];
  let y=0;const stack=(ls,rScale=1,rotJ=0)=>{for(const [mat,h,rr] of ls){const m=put(g,hexPrism(R*rr*rScale,h,.012,(ran()-.5)*rotJ),mat,0,y);m.userData.tileKey=tile.key;y+=h;}};
  stack(layers);
  if(tile.type==='wall'){const seq=[M.white,M.pale,M.grey,M.white,M.pale,M.white,M.grey,M.white];let i=0;let acc=0;while(acc<WALL_H){const h=.14+ran()*.14;const rr=.78+ran()*.1;const m=put(g,hexPrism(R*rr,h,.012,(ran()-.5)*.25),seq[i++%seq.length],0,y);m.userData.tileKey=tile.key;y+=h;acc+=h;}}
  else if(tile.type==='cover'){for(const [mat,h] of [[M.grey,.12],[M.white,.22],[M.pale,.21]]){const m=put(g,hexPrism(R*(.56+ran()*.08),h,.012,(ran()-.5)*.3),mat,0,y);m.userData.tileKey=tile.key;y+=h;}}
  else if(tile.type==='high'){for(const [mat,h] of [[M.grey,.08],[M.white,.2]]){const m=put(g,hexPrism(R*.96,h,.012),mat,0,y);m.userData.tileKey=tile.key;y+=h;}}
  else if(tile.type==='rubble'){scatter(g,6,(x,z,r)=>{put(g,hexPrism(.1+r()*.1,.05,0),r()<.5?M.white:M.pale,x,y+.02,z,(r()-.5)*.9,r()*3,(r()-.5)*.6);},.5,ran);y+=.06;}
  else if(tile.type==='water'){y-=.14;const pit=put(g,ringPrism(hexPts(R*.975),hexPts(R*.82),.14),M.white,0,y);pit.userData.tileKey=tile.key;inlay(g,face(hexPts(R*.82)),paint(TONE.ice),0,y+.02);const bars=[0,1].map(i=>inlay(g,bar(R*.9,.03),paint(TONE.white),0,y+.025,(i-.5)*.4,.35));anim.push(t=>bars.forEach((b,i)=>{b.position.x=Math.sin(t*.5+i*2)*.1;}));}
  else if(tile.type==='darkness'){y-=.14;const pit=put(g,ringPrism(hexPts(R*.975),hexPts(R*.78),.14),M.white,0,y);pit.userData.tileKey=tile.key;inlay(g,face(hexPts(R*.78)),paint(TONE.black),0,y-.06);const st=put(g,hexPrism(.16,.3,0),M.black,.2,y-.06,.1);anim.push(t=>{st.rotation.y=t*.1;});}
  return {surfaceY:y,animate:anim};
}

// --------------------------------------------------------------- A4 inlaid ---
// 棋盘嵌格：顶面内嵌一圈深灰细槽，战术高亮填进槽里。
export function grooveTile(g,tile,ctx={}){
  const H=.28,c=.03;const ran=seeded(tile.q*3+tile.r*101+1);const anim=[];
  const base=put(g,hexPrism(R,H,c),M.white);base.userData.tileKey=tile.key;let y=H;
  const groove=(yy,ro=R*.86,ri=R*.8)=>inlay(g,ringFace(hexPts(ro),hexPts(ri)),paint(TONE.ink),0,yy);
  if(tile.type==='wall'){let yy=y;for(let i=0;i<3;i++){const seg=put(g,hexPrism(R*.84,WALL_H/3-.03,.04),M.white,0,yy);seg.userData.tileKey=tile.key;const gap=put(g,hexPrism(R*.74,.03,0),M.ink,0,yy+WALL_H/3-.03);gap.userData.tileKey=tile.key;yy+=WALL_H/3;}y+=WALL_H;groove(y,R*.7,R*.64);}
  else if(tile.type==='cover'){const b=put(g,hexPrism(R*.62,COVER_H,.04,Math.PI/6),M.white,0,y);b.userData.tileKey=tile.key;y+=COVER_H;groove(y,R*.5,R*.44);return {surfaceY:y,animate:anim,groove:null};}
  else if(tile.type==='high'){const h=put(g,hexPrism(R*.98,HIGH_H,.03),M.white,0,y);h.userData.tileKey=tile.key;y+=HIGH_H;groove(y,R*.86,R*.8);groove(y,R*.7,R*.66);return {surfaceY:y,animate:anim,groove:[R*.86,R*.8]};}
  else if(tile.type==='rubble'){scatter(g,5,(x,z,r)=>{const s=.12+r()*.12;put(g,box(s,s*.6,s,.012),r()<.4?M.pale:M.white,x,y+s*.3,z,0,r()*Math.PI,(r()-.5)*.3);},.45,ran);y+=.06;}
  else if(tile.type==='water'){inlay(g,ringFace(hexPts(R*.86),hexPts(R*.8)),paint(TONE.cyan),0,y);inlay(g,face(hexPts(R*.8)),paint(TONE.ice),0,y);const dots=[0,1,2].map(i=>inlay(g,bar(.18,.03),paint(TONE.white),Math.cos(i*2.1)*.3,y+.002,Math.sin(i*2.1)*.3,i));anim.push(t=>dots.forEach((d,i)=>{d.rotation.y=i+t*.3;}));return {surfaceY:y,animate:anim,groove:null};}
  else if(tile.type==='darkness'){inlay(g,ringFace(hexPts(R*.86),hexPts(R*.8)),paint(TONE.black),0,y);inlay(g,face(hexPts(R*.8)),paint(TONE.black),0,y);const mark=inlay(g,face(hexPts(R*.18)),paint(TONE.slate),0,y+.002);anim.push(t=>{mark.material.color.setHex(TONE.slate).lerp(new THREE.Color(TONE.black),.5+Math.sin(t*.7)*.5);});return {surfaceY:y,animate:anim,groove:null};}
  groove(y);
  return {surfaceY:y,animate:anim,groove:[R*.86,R*.8]};
}

// ---------------------------------------------------------------- themes ---
// 废墟：A1 石板 + 裂缝凹线；地图外倒塌石柱、断柱、裂板、散落方块。
export function ruinsTile(g,tile,ctx){
  const out=slabTile(g,tile,ctx);const ran=seeded(tile.q*5+tile.r*3+77);
  if(tile.type==='normal'&&ran()<.45){const pts=[];let x=-.5,z=(ran()-.5)*.6;for(let i=0;i<4;i++){const nx=x+.25,nz=z+(ran()-.5)*.3;inlay(g,bar(Math.hypot(nx-x,nz-z)+.02,.03),paint(TONE.slate),(x+nx)/2,out.surfaceY,(z+nz)/2,-Math.atan2(nz-z,nx-x));x=nx;z=nz;}}
  if(tile.type==='normal'&&ran()<.2){put(g,box(.2,.2,.2,.02),M.pale,(ran()-.5)*.8,out.surfaceY+.1,(ran()-.5)*.8,0,ran(),0);}
  return out;
}
export function ruinsSurround(scene,bounds){
  const ran=seeded(99);const {minX,maxX,minZ,maxZ}=bounds;const g=new THREE.Group();scene.add(g);
  // fallen column (8-sided) lying across the far edge
  put(g,ngonPrism(8,.3,3.2,.02),M.white,minX-1.6,.3,(minZ+maxZ)/2-1,Math.PI/2,0,.3).rotation.z=Math.PI/2;
  put(g,ngonPrism(8,.3,1.1,.02),M.pale,minX-2.6,.3,(minZ+maxZ)/2+1.3,Math.PI/2,0,0).rotation.z=Math.PI/2+.3;
  // column stumps of different heights
  [[maxX+1.5,minZ-.5,1.4],[maxX+2.4,minZ+1.2,.7],[maxX+1.8,maxZ+.8,2.2]].forEach(([x,z,h])=>{put(g,ngonPrism(8,.32,h,.02),M.white,x,0,z);put(g,box(.9,.12,.9,.02),M.pale,x,h+.06,z,0,.2,0);});
  // cracked slab split in two, tilted
  put(g,box(1.4,.18,1.0,.03),M.white,(minX+maxX)/2-1,.12,maxZ+1.6,0,.1,.12);put(g,box(1.0,.18,1.0,.03),M.pale,(minX+maxX)/2+.5,.06,maxZ+1.8,0,-.15,-.06);
  // scattered cubes
  for(let i=0;i<14;i++){const s=.12+ran()*.3;put(g,box(s,s,s,.015),ran()<.3?M.grey:M.white,minX-2+ran()*(maxX-minX+4),s/2,ran()<.5?minZ-1.2-ran()*1.5:maxZ+1.2+ran()*1.5,0,ran()*3,0);}
  // standing broken wall segment
  put(g,box(2.6,1.6,.35,.04),M.white,(minX+maxX)/2+1.2,.8,minZ-2.4,0,.08,0);put(g,wedge(.35,.9,1.2),M.pale,(minX+maxX)/2+2.9,1.6,minZ-2.4,0,0,0);
  return g;
}
// 火山熔岩：黑石分层 + 赭红平涂裂缝（缓慢明暗呼吸）；地图外玄武岩柱群。
export function lavaTile(g,tile,ctx){
  const out=strataTile(g,tile,{...ctx,layers:[[M.black,.1,.985],[M.ink,.07,1.0],[M.slate,.14,.975]]});const ran=seeded(tile.q*9+tile.r*13+5);
  if(tile.type==='water'){g.traverse(o=>{if(o.material?.isMeshBasicMaterial&&o.material.color.getHex()===TONE.ice)o.material.color.setHex(TONE.lava);});}
  if((tile.type==='normal'||tile.type==='high')&&ran()<.6){const mats=[];let x=-.55,z=(ran()-.5)*.5;for(let i=0;i<4;i++){const nx=x+.28,nz=z+(ran()-.5)*.35;const m=inlay(g,bar(Math.hypot(nx-x,nz-z)+.03,.05),paint(TONE.ochre),(x+nx)/2,out.surfaceY,(z+nz)/2,-Math.atan2(nz-z,nx-x));mats.push(m.material);x=nx;z=nz;}
    const ph=ran()*6;out.animate.push(t=>{const k=.5+.5*Math.sin(t*.35+ph);for(const m of mats)m.color.setHex(TONE.ochre).lerp(new THREE.Color(TONE.lava),k*.8);});}
  return out;
}
export function lavaSurround(scene,bounds){
  const ran=seeded(31);const {minX,maxX,minZ,maxZ}=bounds;const g=new THREE.Group();scene.add(g);
  // basalt column cluster, varying heights
  for(let i=0;i<26;i++){const side=ran()<.5;const x=side?minX-1.1-ran()*2.6:maxX+1.1+ran()*2.6;const z=minZ-1+ran()*(maxZ-minZ+2);const h=.4+ran()*2.4;put(g,hexPrism(.42,h,.02,ran()<.5?0:Math.PI/6),ran()<.3?M.ink:M.black,x,0,z);if(ran()<.4)inlay(g,face(hexPts(.3)),paint(TONE.ochre),x,h,z);}
  // lava strip along the far edge
  const strip=inlay(g,face([[minX-3,minZ-2.6],[maxX+3,minZ-2.4],[maxX+3,minZ-1.8],[minX-3,minZ-2.0]]),paint(TONE.lava),0,.01,0);
  put(g,box(maxX-minX+6,.3,.2,.02),M.black,(minX+maxX)/2,.15,minZ-1.75);
  g.userData.animate=t=>{strip.material.color.setHex(TONE.lava).lerp(new THREE.Color(TONE.ochre),.5+.5*Math.sin(t*.4));};
  return g;
}
// 雪原/盐湖：纯白 + 极淡蓝阴影；地图外盐晶、远处石碑群。
export function snowTile(g,tile,ctx){
  const out=slabTile(g,tile,{...ctx,base:M.white});
  g.traverse(o=>{if(o.isMesh&&o.material===M.pale)o.material=M.white;if(o.isMesh&&o.material===M.grey)o.material=M.ice;if(o.material?.isMeshBasicMaterial){const h=o.material.color.getHex();if(h===TONE.ice)o.material.color.setHex(0xe4eef3);if(h===TONE.slate)o.material.color.setHex(TONE.snowShadow);if(h===TONE.ink)o.material.color.setHex(TONE.slate);}});
  return out;
}
export function snowSurround(scene,bounds){
  const ran=seeded(12);const {minX,maxX,minZ,maxZ}=bounds;const g=new THREE.Group();scene.add(g);
  for(let i=0;i<18;i++){const s=.15+ran()*.4;const x=minX-1+ran()*(maxX-minX+2);const z=ran()<.5?minZ-1.2-ran()*2:maxZ+1.2+ran()*2;put(g,octa(s),ran()<.5?M.white:M.ice,x,s*.6,z,ran()*.4,ran()*3,ran()*.4);}
  // salt crust plates
  for(let i=0;i<8;i++){put(g,hexPrism(.4+ran()*.5,.06,0,ran()*2),M.white,minX-2.5+ran()*(maxX-minX+5),0,ran()<.5?minZ-3:maxZ+3,0,0,0);}
  // distant stele group (far side)
  [[-2.6,2.3],[-1.6,2.8],[-.4,2.5],[1.1,3.1],[2.4,2.6],[3.5,2.2]].forEach(([dx,h],i)=>{const x=(minX+maxX)/2+dx*1.2;const z=minZ-4-(i%2)*.8;put(g,box(.5,h,.28,.03),i%3?M.white:M.ice,x,h/2,z,0,(i-3)*.08,0);put(g,wedge(.5,.3,.28),M.white,x,h,z,0,i%2?0:Math.PI,0);});
  return g;
}

export const TILE_STYLES={
  'A1-slab':{build:slabTile,title:'整块白石板',note:'厚石板 + 硬倒角，地形靠石板高度与顶面雕刻凹线；水面是下沉的冰色嵌面 + 白色波纹条。',ground:0x9aa1a5},
  'A2-paper':{build:paperTile,title:'纸模折板',note:'薄顶板 + 可见侧壁的空心折盒，边缘留有折页；地形靠层层套叠的折盒长高。',ground:0x9da3a6},
  'A3-strata':{build:strataTile,title:'石灰岩断面',note:'每块地是深灰 / 中灰 / 白三层薄片叠出来的断面，墙是随机厚薄的层叠；水与黑暗是挖掉顶层露出的凹坑。',ground:0x969c9f},
  'A4-groove':{build:grooveTile,title:'棋盘嵌格',note:'顶面内嵌一圈深灰细槽，墙体分三段用黑缝隔开；战术高亮直接填进槽里（见 C 部分）。',ground:0x9aa1a5},
  'T1-ruins':{build:ruinsTile,surround:ruinsSurround,title:'主题 · 废墟',note:'A1 石板 + 裂缝凹线与散落小方块；地图之外倒塌的八棱石柱、断柱、劈开的石板、残墙。',ground:0x8f9699},
  'T2-lava':{build:lavaTile,surround:lavaSurround,title:'主题 · 火山熔岩',note:'黑石断面分层 + 赭红平涂裂缝做极慢的明暗呼吸（颜色变化，不发光）；地图外玄武岩柱群与一条熔岩带。',ground:0x3a3d40},
  'T3-snow':{build:snowTile,surround:snowSurround,title:'主题 · 雪原 / 盐湖',note:'全部换成纯白与冰蓝灰，深色元素降为浅蓝灰；地图外盐晶八面体、盐壳板与远处一排石碑。',ground:0xd3dde3,sky:0xffffff,ambient:.6,rimColor:0x9fc4e6},
};

/** Build a board of `tiles` with a style; returns map key → {tile, group, surfaceY} and an animate(t). */
export function buildStyledBoard(parent,tiles,styleKey){
  const style=TILE_STYLES[styleKey];const map=new Map();const anims=[];
  for(const tile of tiles){const g=new THREE.Group();g.position.copy(world(tile.q,tile.r));parent.add(g);const out=style.build(g,tile,{});map.set(tile.key,{tile,group:g,surfaceY:out.surfaceY,groove:out.groove});for(const a of out.animate||[])anims.push(a);}
  const pts=[...map.values()].map(e=>e.group.position);
  const bounds={minX:Math.min(...pts.map(p=>p.x)),maxX:Math.max(...pts.map(p=>p.x)),minZ:Math.min(...pts.map(p=>p.z)),maxZ:Math.max(...pts.map(p=>p.z))};
  let surround=null;if(style.surround){surround=style.surround(parent,bounds);if(surround.userData.animate)anims.push(surround.userData.animate);}
  return {map,bounds,style,animate:t=>{for(const a of anims)a(t);}};
}
