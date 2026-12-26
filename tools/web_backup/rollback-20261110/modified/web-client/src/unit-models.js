import * as THREE from 'three';

// ============================================================================
// PIECE LANGUAGE v2 — "alabaster & ember"
// A piece is: a floating plinth disc · a porcelain body · graphite accents ·
// one glowing core · optional floating parts. Every piece exposes an idle()
// so it breathes. Materials are shared; emissive values exceed 1.0 so the
// bloom pass makes cores actually glow on the pale field.
// ============================================================================

export const MATERIALS={
  porcelain:new THREE.MeshPhysicalMaterial({color:0xf4f3ee,roughness:.32,metalness:0,clearcoat:.55,clearcoatRoughness:.3,sheen:.4,sheenColor:new THREE.Color(0xffffff)}),
  bone:new THREE.MeshPhysicalMaterial({color:0xe6e2d8,roughness:.5,metalness:0,clearcoat:.2}),
  graphite:new THREE.MeshStandardMaterial({color:0x2d3236,roughness:.35,metalness:.55}),
  slate:new THREE.MeshStandardMaterial({color:0x5c666c,roughness:.6,metalness:.2}),
  rust:new THREE.MeshStandardMaterial({color:0x8d4634,roughness:.55,metalness:.15}),
  glass:new THREE.MeshPhysicalMaterial({color:0xdfe9ee,roughness:.05,metalness:0,transmission:.85,thickness:.6,ior:1.4,transparent:true,opacity:.9}),
};
const CORES={
  ember:0xff7a2f, azure:0x4fb6ff, verdant:0x5fe09a, violet:0xb57bff, gold:0xffc85a, crimson:0xff3b3b, rift:0xd34dff, frost:0x9fe8ff,
};
export function core(color,intensity=2.6){return new THREE.MeshStandardMaterial({color:0xffffff,emissive:new THREE.Color(color),emissiveIntensity:intensity,roughness:.2,metalness:0,toneMapped:false});}

function add(g,geometry,material,at=[0,0,0],rot=[0,0,0]){const m=new THREE.Mesh(geometry,material);m.position.set(...at);m.rotation.set(...rot);m.castShadow=true;m.receiveShadow=true;g.add(m);return m;}
function lathe(g,profile,material=MATERIALS.porcelain,at=[0,0,0],segments=48){return add(g,new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),segments),material,at);}
function capsule(g,r,len,material,at,rot){return add(g,new THREE.CapsuleGeometry(r,len,6,16),material,at,rot);}
function slab(g,w,h,d,material,at,rot,bevel=.03){const s=new THREE.Shape();const x=w/2,y=h/2;s.moveTo(-x+bevel,-y);s.lineTo(x-bevel,-y);s.quadraticCurveTo(x,-y,x,-y+bevel);s.lineTo(x,y-bevel);s.quadraticCurveTo(x,y,x-bevel,y);s.lineTo(-x+bevel,y);s.quadraticCurveTo(-x,y,-x,y-bevel);s.lineTo(-x,-y+bevel);s.quadraticCurveTo(-x,-y,-x+bevel,-y);const geo=new THREE.ExtrudeGeometry(s,{depth:d,bevelEnabled:true,bevelSize:bevel*.6,bevelThickness:bevel*.6,bevelSegments:2,curveSegments:6});geo.translate(0,0,-d/2);return add(g,geo,material,at,rot);}
function blade(g,len,w,material,at,rot){const s=new THREE.Shape();s.moveTo(-w/2,0);s.lineTo(w/2,0);s.lineTo(w*.35,len*.78);s.lineTo(0,len);s.lineTo(-w*.35,len*.78);s.closePath();const geo=new THREE.ExtrudeGeometry(s,{depth:w*.3,bevelEnabled:true,bevelSize:w*.12,bevelThickness:w*.1,bevelSegments:2});geo.translate(0,0,-w*.15);return add(g,geo,material,at,rot);}
function halo(g,r,color,at=[0,0,0],thickness=.025){const m=add(g,new THREE.TorusGeometry(r,thickness,10,72),core(color,2.2),at,[Math.PI/2,0,0]);m.castShadow=false;return m;}
function orb(g,r,color,at,intensity=3){const m=add(g,new THREE.SphereGeometry(r,24,18),core(color,intensity),at);m.castShadow=false;return m;}
function floating(mesh,amp=.06,speed=1,phase=0,spin=0){mesh.userData.float={y:mesh.position.y,amp,speed,phase,spin};return mesh;}

// Plinth: a thin levitating disc of pale stone over a graphite ring; the ring's
// colour is the only faction cue — azure for the player's side, rust for hostile,
// slate for a third party. The disc hovers a few centimetres above the tile.
function plinth(g,r,side){
  const ring=side==='enemy'?MATERIALS.rust:side==='neutral'?MATERIALS.slate:MATERIALS.graphite;
  const disc=lathe(g,[[0,.06],[r*.9,.06],[r,.09],[r,.15],[r*.96,.17],[0,.17]],MATERIALS.porcelain,[0,0,0],6*(side==='party'?8:1));
  if(side!=='party')disc.rotation.y=Math.PI/6;
  const base=add(g,new THREE.CylinderGeometry(r*.8,r*.92,.05,side==='party'?48:6),ring,[0,.01,0]);if(side!=='party')base.rotation.y=Math.PI/6;
  base.castShadow=false;
  const glow=add(g,new THREE.RingGeometry(r*.82,r*.95,48),core(side==='enemy'?CORES.crimson:side==='neutral'?CORES.violet:CORES.azure,1.3),[0,.035,0],[-Math.PI/2,0,0]);glow.castShadow=false;glow.material.transparent=true;glow.material.opacity=.7;glow.name='plinth-glow';
  return disc;
}

// ----------------------------------------------------------------- pieces ---
// Each sculpt receives the group and returns {height, core:THREE.Color, idle(t)}.

function person(g){
  lathe(g,[[0,.17],[.25,.17],[.27,.24],[.2,.34],[.15,.9],[.2,1.02],[.12,1.1],[0,1.1]]);
  add(g,new THREE.SphereGeometry(.17,24,18),MATERIALS.porcelain,[0,1.28,0]);
  const c=orb(g,.05,CORES.azure,[0,.78,.17]);
  return {height:1.45,core:CORES.azure,idle:t=>{c.material.emissiveIntensity=2.4+Math.sin(t*2)*.5;}};
}

// 凛：修长直立，短斗篷拆成两片飘起的石片，步枪是一根有枪口辉光的黑曜石条。
function rin(g){
  lathe(g,[[0,.17],[.25,.17],[.27,.24],[.2,.33],[.14,.62],[.15,.9],[.21,1.0],[.13,1.08],[0,1.08]]);
  add(g,new THREE.SphereGeometry(.16,24,18),MATERIALS.porcelain,[0,1.26,.01]);
  const capeL=floating(slab(g,.22,.5,.03,MATERIALS.bone,[-.2,.78,-.14],[.1,0,.28]),.02,1.4,0);
  const capeR=floating(slab(g,.22,.5,.03,MATERIALS.bone,[.2,.78,-.14],[.1,0,-.28]),.02,1.4,1.2);
  const rifle=add(g,new THREE.BoxGeometry(.07,.95,.07),MATERIALS.graphite,[.26,.86,.2],[.3,0,-.55]);
  const muzzle=orb(g,.035,CORES.azure,[.26+.95*.5*Math.sin(.55),.86+.95*.5*Math.cos(.55)*.95,.2+.12],2.5);
  const c=orb(g,.06,CORES.azure,[0,.82,.16],3);
  halo(g,.42,CORES.azure,[0,.25,0],.012);
  return {height:1.45,core:CORES.azure,idle:t=>{c.material.emissiveIntensity=2.6+Math.sin(t*2.2)*.6;muzzle.material.emissiveIntensity=1.8+Math.sin(t*5)*.8;capeL.rotation.z=.28+Math.sin(t*1.4)*.06;capeR.rotation.z=-.28-Math.sin(t*1.4+.6)*.06;}};
}

// 铁岸：盾在前。盾是一整片悬浮在身前的厚石板，中央一条发光脊；身后扛锤。
function bulwark(g){
  lathe(g,[[0,.17],[.32,.17],[.34,.26],[.3,.4],[.27,.9],[.24,1.1],[.14,1.2],[0,1.2]]);
  add(g,new THREE.SphereGeometry(.15,24,18),MATERIALS.slate,[0,1.32,0]);
  const shield=floating(slab(g,.78,1.1,.1,MATERIALS.porcelain,[0,.72,.36],[0,0,0],.08),.03,1.1,0);
  const ridge=add(g,new THREE.BoxGeometry(.06,.82,.03),core(CORES.gold,2.2),[0,.72,.42]);ridge.castShadow=false;
  const hammerShaft=add(g,new THREE.CylinderGeometry(.035,.035,.9,10),MATERIALS.graphite,[.46,.8,-.1],[0,0,-.12]);
  const hammerHead=add(g,new THREE.BoxGeometry(.34,.22,.22),MATERIALS.slate,[.52,1.26,-.1]);
  orb(g,.05,CORES.gold,[.52,1.26,.02],2.6);
  return {height:1.5,core:CORES.gold,idle:t=>{ridge.material.emissiveIntensity=2+Math.sin(t*1.8)*.5;shield.position.y=.72+Math.sin(t*1.1)*.03;}};
}

// 医者：斗篷连成钟形，三枚光珠围着她缓慢公转。
function healer(g){
  lathe(g,[[0,.17],[.34,.17],[.35,.25],[.28,.36],[.18,.82],[.15,1.02],[.21,1.1],[.13,1.18],[0,1.18]]);
  add(g,new THREE.SphereGeometry(.15,24,18),MATERIALS.porcelain,[0,1.34,0]);
  add(g,new THREE.SphereGeometry(.17,24,18),MATERIALS.bone,[0,1.34,-.04]).scale.set(1.1,1.05,.9);
  const orbs=[0,1,2].map(i=>orb(g,.045,CORES.verdant,[Math.cos(i*2.1)*.42,.95,Math.sin(i*2.1)*.42],2.8));
  const c=orb(g,.07,CORES.verdant,[0,.86,.15],2.4);
  return {height:1.5,core:CORES.verdant,idle:t=>{orbs.forEach((o,i)=>{const a=t*.9+i*2.1;o.position.set(Math.cos(a)*.42,.95+Math.sin(a*2)*.08,Math.sin(a)*.42);});c.material.emissiveIntensity=2.2+Math.sin(t*1.6)*.5;}};
}

// 佣兵队长：宽肩、钉刺护肩、双手重剑扛肩；血色核心在胸口。
function mercenary(g){
  lathe(g,[[0,.17],[.3,.17],[.32,.25],[.26,.36],[.24,.78],[.36,1.0],[.34,1.14],[.16,1.24],[0,1.24]]);
  add(g,new THREE.SphereGeometry(.16,24,18),MATERIALS.graphite,[0,1.4,.02]);
  for(const x of [-.34,.34]){add(g,new THREE.ConeGeometry(.07,.2,6),MATERIALS.graphite,[x,1.2,.06],[0,0,x>0?-.5:.5]);add(g,new THREE.ConeGeometry(.05,.16,6),MATERIALS.rust,[x*1.05,1.08,.14],[.4,0,x>0?-.9:.9]);}
  const sword=blade(g,1.25,.14,MATERIALS.graphite,[.38,1.0,-.14],[.25,0,.8]);
  const edge=add(g,new THREE.BoxGeometry(.02,.9,.01),core(CORES.crimson,2.4),[.38+.9*.5*Math.sin(.8)*.98,1.0+.9*.5*Math.cos(.8)*.98,-.1],[.25,0,.8]);edge.castShadow=false;
  const c=orb(g,.06,CORES.crimson,[0,.9,.24],3);
  return {height:1.6,core:CORES.crimson,idle:t=>{c.material.emissiveIntensity=2.6+Math.sin(t*3)*.8;edge.material.emissiveIntensity=2+Math.sin(t*4.1)*.6;}};
}

// 术士：长袍拖地，兜帽深陷；一枚裂开的紫晶在双手之上悬浮旋转，脚边符环。
function warlock(g){
  lathe(g,[[0,.17],[.38,.17],[.39,.26],[.3,.44],[.2,.84],[.17,1.06],[.24,1.18],[.16,1.3],[0,1.3]]);
  const hood=add(g,new THREE.SphereGeometry(.22,24,18),MATERIALS.bone,[0,1.4,-.03]);hood.scale.set(1,1.15,1.05);
  add(g,new THREE.SphereGeometry(.14,16,12),MATERIALS.graphite,[0,1.38,.12]);
  const gem=floating(add(g,new THREE.OctahedronGeometry(.13,0),core(CORES.violet,2.8),[0,1.02,.34]),.05,1.3,0,.9);gem.castShadow=false;
  const shards=[0,1,2,3].map(i=>{const s=add(g,new THREE.TetrahedronGeometry(.04,0),core(CORES.violet,2),[0,1.02,.34]);s.castShadow=false;return s;});
  const ring=halo(g,.44,CORES.violet,[0,.2,0],.012);
  return {height:1.6,core:CORES.violet,idle:t=>{gem.rotation.y=t*.9;gem.rotation.x=Math.sin(t*.7)*.3;shards.forEach((s,i)=>{const a=t*1.6+i*1.57;s.position.set(Math.cos(a)*.24,1.02+Math.sin(a*1.3)*.1,.34+Math.sin(a)*.24);s.rotation.set(a,a*.7,0);});ring.rotation.z=t*.4;}};
}

// 狙手：趴伏的横向体块，长枪向前，瞄具一点冷光。
function sniper(g){
  const body=capsule(g,.24,.6,MATERIALS.porcelain,[0,.42,-.05],[Math.PI/2,0,0]);
  add(g,new THREE.SphereGeometry(.14,20,14),MATERIALS.porcelain,[0,.6,.42]);
  const rifle=add(g,new THREE.CylinderGeometry(.03,.035,1.3,10),MATERIALS.graphite,[.16,.56,.6],[Math.PI/2,0,0]);
  add(g,new THREE.CylinderGeometry(.04,.04,.18,10),MATERIALS.slate,[.16,.64,.45],[Math.PI/2,0,0]);
  const scope=orb(g,.03,CORES.frost,[.16,.64,.36],3);
  const laser=add(g,new THREE.CylinderGeometry(.004,.004,2.2,4),core(CORES.crimson,2),[.16,.56,1.25],[Math.PI/2,0,0]);laser.castShadow=false;laser.material.transparent=true;laser.material.opacity=.55;
  return {height:.8,core:CORES.frost,idle:t=>{scope.material.emissiveIntensity=2+Math.sin(t*6)*1.2;laser.material.opacity=.35+Math.sin(t*6)*.2;}};
}

// 泯灭者：两人高的瓷质巨躯，胸口裂开一道竖向深腔，腔内是炽红核心；三片骨板悬浮背后，双臂落地成柱。
function annihilator(g){
  lathe(g,[[0,.17],[.62,.17],[.66,.3],[.58,.6],[.46,1.3],[.6,1.95],[.52,2.3],[.26,2.5],[0,2.5]],MATERIALS.porcelain,[0,0,0],64);
  // Chest cavity: dark slot plus the core inside it.
  const cavity=add(g,new THREE.BoxGeometry(.3,1.3,.5),MATERIALS.graphite,[0,1.5,.32]);
  const heart=orb(g,.17,CORES.ember,[0,1.5,.4],3.4);
  const veins=[0,1,2,3,4].map(i=>{const v=add(g,new THREE.BoxGeometry(.025,.5+i*.08,.02),core(CORES.ember,1.8),[Math.cos(i*1.26)*.46,1.3+i*.12,Math.sin(i*1.26)*.3+.2],[0,0,Math.cos(i)*.4]);v.castShadow=false;return v;});
  for(const x of [-.78,.78]){capsule(g,.22,1.1,MATERIALS.porcelain,[x,.8,.08],[0,0,x>0?.12:-.12]);add(g,new THREE.CylinderGeometry(.3,.26,.3,8),MATERIALS.slate,[x*1.05,.3,.1]);}
  const plates=[-.3,0,.3].map((z,i)=>floating(slab(g,.26,.9+(i===1?.3:0),.08,MATERIALS.bone,[0,2.35,z-.45],[-.35,0,0],.04),.05,.8,i*1.2));
  const crown=halo(g,.55,CORES.ember,[0,2.62,0],.02);
  const head=add(g,new THREE.SphereGeometry(.22,24,18),MATERIALS.graphite,[0,2.56,.12]);head.scale.set(1.2,.8,1);
  return {height:2.9,core:CORES.ember,idle:t=>{heart.material.emissiveIntensity=3+Math.sin(t*1.3)*1;heart.scale.setScalar(1+Math.sin(t*1.3)*.08);veins.forEach((v,i)=>{v.material.emissiveIntensity=1.4+Math.sin(t*1.3+i)*.8;});crown.rotation.z=t*.25;plates.forEach((p,i)=>{p.rotation.x=-.35+Math.sin(t*.8+i)*.08;});}};
}

// 裂隙爪牙：低矮四足，镂空胸腔里一点紫光，楔形头。
function riftSpawn(g){
  capsule(g,.22,.4,MATERIALS.bone,[0,.46,0],[Math.PI/2,0,0]);
  add(g,new THREE.BoxGeometry(.24,.3,.4),MATERIALS.graphite,[0,.46,.05]);
  const c=orb(g,.07,CORES.rift,[0,.46,.05],3);
  add(g,new THREE.ConeGeometry(.16,.45,5),MATERIALS.bone,[0,.5,.45],[Math.PI/2,0,0]);
  for(const [x,z] of [[-.22,.2],[.22,.2],[-.22,-.2],[.22,-.2]])add(g,new THREE.CylinderGeometry(.05,.07,.36,8),MATERIALS.slate,[x,.3,z],[0,0,x>0?-.2:.2]);
  return {height:.85,core:CORES.rift,idle:t=>{c.material.emissiveIntensity=2.6+Math.sin(t*4)*1;}};
}

// 既有模型重做为同一语言 ------------------------------------------------------
function kun(g){
  lathe(g,[[0,.17],[.28,.17],[.3,.24],[.26,.33],[.18,.5],[.16,.78],[.22,.94],[.24,1.0],[0,1.0]]);
  add(g,new THREE.SphereGeometry(.17,24,18),MATERIALS.porcelain,[0,1.2,.01]);
  add(g,new THREE.SphereGeometry(.26,20,14),MATERIALS.bone,[0,.98,-.2]).scale.set(.9,1.05,.5);
  const c=orb(g,.055,CORES.ember,[0,.8,.17],2.6);
  return {height:1.4,core:CORES.ember,idle:t=>{c.material.emissiveIntensity=2.4+Math.sin(t*2)*.5;}};
}
function shen(g){
  lathe(g,[[0,.17],[.3,.17],[.31,.25],[.26,.34],[.19,.7],[.15,1.06],[.22,1.18],[.13,1.28],[0,1.28]]);
  add(g,new THREE.SphereGeometry(.2,24,18),MATERIALS.bone,[0,1.42,-.02]).scale.set(1,1.2,1.1);
  const scarf=floating(slab(g,.16,.6,.03,MATERIALS.slate,[-.22,1.0,.08],[0,0,.25]),.02,1.2,0);
  const c=orb(g,.05,CORES.frost,[0,.86,.15],2.6);
  return {height:1.6,core:CORES.frost,idle:t=>{scarf.rotation.z=.25+Math.sin(t*1.3)*.08;c.material.emissiveIntensity=2.2+Math.sin(t*1.7)*.5;}};
}
function splitArm(g){
  lathe(g,[[0,.17],[.3,.17],[.32,.28],[.22,.6],[.3,1.0],[.26,1.2],[.14,1.3],[0,1.3]],MATERIALS.bone);
  capsule(g,.17,.7,MATERIALS.bone,[-.4,.6,.12],[0,0,.25]);
  add(g,new THREE.SphereGeometry(.15,18,12),MATERIALS.graphite,[0,1.4,.14]);
  const c=orb(g,.06,CORES.crimson,[0,.95,.22],2.6);
  return {height:1.55,core:CORES.crimson,idle:t=>{c.material.emissiveIntensity=2.2+Math.sin(t*2.5)*.7;}};
}
function boneBeast(g){
  capsule(g,.3,.6,MATERIALS.bone,[0,.56,0],[Math.PI/2,0,0]);
  add(g,new THREE.ConeGeometry(.22,.6,6),MATERIALS.bone,[0,.56,.55],[Math.PI/2,0,0]);
  const plates=[-.25,0,.25].map((z,i)=>floating(slab(g,.18,.4,.05,MATERIALS.rust,[0,.95,z],[-.3,0,0]),.03,1,i));
  for(const [x,z] of [[-.28,.25],[.28,.25],[-.28,-.25],[.28,-.25]])add(g,new THREE.CylinderGeometry(.06,.08,.4,8),MATERIALS.slate,[x,.3,z]);
  const c=orb(g,.06,CORES.rift,[0,.6,.3],2.6);
  return {height:1.2,core:CORES.rift,idle:t=>{c.material.emissiveIntensity=2.2+Math.sin(t*3)*.7;plates.forEach((p,i)=>p.rotation.x=-.3+Math.sin(t+i)*.08);}};
}
function bellShell(g){
  lathe(g,[[0,.17],[.46,.17],[.48,.3],[.4,1.1],[.28,1.55],[.14,1.66],[0,1.66]],MATERIALS.slate,[0,0,0],8);
  add(g,new THREE.BoxGeometry(.3,.9,.3),MATERIALS.graphite,[0,.9,.3]);
  const c=orb(g,.09,CORES.ember,[0,.9,.36],3);
  return {height:1.8,core:CORES.ember,idle:t=>{c.material.emissiveIntensity=2.6+Math.sin(t*1.1)*.9;}};
}
function completeInfected(g){
  lathe(g,[[0,.17],[.3,.17],[.32,.28],[.25,.7],[.36,1.0],[.3,1.25],[.16,1.34],[0,1.34]],MATERIALS.bone);
  for(const x of [-.3,.3])capsule(g,.1,.5,MATERIALS.bone,[x,.9,.3],[-.8,0,x>0?-.3:.3]);
  add(g,new THREE.SphereGeometry(.16,18,12),MATERIALS.slate,[0,1.2,.24]);
  const c=orb(g,.05,CORES.crimson,[0,1.2,.38],2.6);
  return {height:1.5,core:CORES.crimson,idle:t=>{c.material.emissiveIntensity=2+Math.sin(t*2.8)*.8;}};
}

const models={kun,shen,'split-arm':splitArm,'bone-beast':boneBeast,'bell-shell':bellShell,'complete-infected':completeInfected,
  rin,bulwark,healer,mercenary,warlock,sniper,annihilator,'rift-spawn':riftSpawn};
const PLINTH={annihilator:.9,bulwark:.52,sniper:.6,'rift-spawn':.5,'bell-shell':.58,'bone-beast':.56,'split-arm':.52};

export function createPiece(visual={},side='party'){
  const group=new THREE.Group();
  const sculpt=new THREE.Group();sculpt.name='sculpt';group.add(sculpt);
  plinth(group,PLINTH[visual.model] ?? 0.45,side);
  const spec=(Object.hasOwn(models,visual.model)?models[visual.model]:person)(sculpt);
  group.rotation.y=-.30;group.userData.model=visual.model||'';group.userData.coreColor=spec.core;
  // Idle: whole sculpt hovers a whisker above the plinth; parts tagged `float` drift and spin.
  const phase=Math.random()*Math.PI*2;
  group.userData.idle=t=>{sculpt.position.y=.02+Math.sin(t*1.2+phase)*.02;spec.idle?.(t+phase);sculpt.traverse(o=>{const f=o.userData.float;if(f){o.position.y=f.y+Math.sin(t*f.speed+f.phase+phase)*f.amp;if(f.spin)o.rotation.y+=f.spin*.016;}});};
  const bounds=new THREE.Box3().setFromObject(group);
  group.userData.height=spec.height??bounds.max.y;
  group.userData.sculptBounds={min:bounds.min.toArray(),max:bounds.max.toArray()};
  return group;
}
