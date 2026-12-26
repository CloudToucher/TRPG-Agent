import * as THREE from 'three';

// ============================================================================
// STONE KIT v3 — "白石雕塑"
// Shared vocabulary for the v3 visual language: three tiers of matte stone
// (white / grey / black), three small flat accents (orange / cyan / ochre),
// and only hard-edged geometry. No spheres, capsules, lathes, tori or tubes;
// cones ≤ 6 sides, cylinders ≤ 8 sides, extrusions use a single hard chamfer.
// Lighting is one strong key + low ambient + a cold rim, PCF shadows, no bloom.
// ============================================================================

export const TONE={
  white:0xf4f3ee, pale:0xdcdbd4, grey:0xaab0b1, slate:0x6c7175, ink:0x2c3033, black:0x17191b,
  orange:0xf0662a, cyan:0x2ab0c3, ochre:0xa33a25,
  orangePale:0xf7bf9c, cyanPale:0xa6dce4, ochrePale:0xd9a08f,
  ice:0xcddde6, lava:0xff6a1e, snowShadow:0xb5c6d2,
};

/** Matte stone: flat-shaded, no metal, roughness .5–.75. */
export function stone(color,roughness=.66){return new THREE.MeshStandardMaterial({color,roughness,metalness:0,flatShading:true});}
/** Flat paint inlay: unlit, exact colour, never glows. */
export function paint(color,opacity=1){return new THREE.MeshBasicMaterial({color,transparent:opacity<1,opacity,depthWrite:opacity>=1});}

export const M={
  white:stone(TONE.white,.62), pale:stone(TONE.pale,.66), grey:stone(TONE.grey,.7), slate:stone(TONE.slate,.72),
  ink:stone(TONE.ink,.7), black:stone(TONE.black,.6),
  orange:stone(TONE.orange,.55), cyan:stone(TONE.cyan,.55), ochre:stone(TONE.ochre,.6), ice:stone(TONE.ice,.5),
};
export const FACTION={party:TONE.cyan,enemy:TONE.ochre,neutral:TONE.slate};

// ------------------------------------------------------------- outlines ---
export function polyShape(pts){const s=new THREE.Shape();pts.forEach(([x,y],i)=>i?s.lineTo(x,y):s.moveTo(x,y));s.closePath();return s;}
export function regPts(n,r,rot=0){return Array.from({length:n},(_,i)=>{const a=rot+Math.PI*2/n*i;return [Math.cos(a)*r,Math.sin(a)*r];});}
export const hexPts=(r,rot=0)=>regPts(6,r,rot);
export const rectPts=(w,d)=>[[-w/2,-d/2],[w/2,-d/2],[w/2,d/2],[-w/2,d/2]];

// ------------------------------------------------------------- geometry ---
/** Upright prism from an outline in the xz-plane, bottom at y=0. One hard 45° chamfer of size `chamfer`. The outline is grown by `chamfer`. */
export function prism(outline,height,chamfer=0){
  const c=Math.max(0,Math.min(chamfer,height/2-.002));
  const g=new THREE.ExtrudeGeometry(polyShape(outline.map(([x,z])=>[x,-z])),{depth:Math.max(.001,height-2*c),bevelEnabled:c>0,bevelSegments:1,bevelSize:c,bevelThickness:c,curveSegments:1,steps:1});
  g.rotateX(-Math.PI/2);g.translate(0,c,0);return g;
}
/** Hex prism with exact outer radius r (chamfer accounted for), bottom at y=0. */
export function hexPrism(r,h,c=.04,rot=0){return prism(hexPts(c?r-c/Math.cos(Math.PI/6):r,rot),h,c);}
/** Regular n-gon prism (n ≤ 8), exact radius. */
export function ngonPrism(n,r,h,c=0,rot=0){return prism(regPts(n,c?r-c/Math.cos(Math.PI/n):r,rot),h,c);}
/** Chamfered box centred at the origin (like BoxGeometry). */
export function box(w,h,d,c=0){if(!c)return new THREE.BoxGeometry(w,h,d);const g=prism(rectPts(w-2*c,d-2*c),h,c);g.translate(0,-h/2,0);return g;}
/** Triangular prism: profile rises from +x (y=0) to -x (y=h); depth along z; centred in x/z, bottom at y=0. */
export function wedge(w,h,d){const g=new THREE.ExtrudeGeometry(polyShape([[-w/2,0],[w/2,0],[-w/2,h]]),{depth:d,bevelEnabled:false,curveSegments:1});g.translate(0,0,-d/2);return g;}
/** Upright plate (outline in xy, facing +z), centred in z. Chamfer grows the outline. */
export function plate(outline,depth,chamfer=0){const c=Math.max(0,Math.min(chamfer,depth/2-.002));const g=new THREE.ExtrudeGeometry(polyShape(outline),{depth:Math.max(.001,depth-2*c),bevelEnabled:c>0,bevelSegments:1,bevelSize:c,bevelThickness:c,curveSegments:1});g.translate(0,0,-(depth-2*c)/2);return g;}
/** Upright plate with a hole. */
export function platRing(outer,inner,depth){const s=polyShape(outer);s.holes.push(polyShape(inner));const g=new THREE.ExtrudeGeometry(s,{depth,bevelEnabled:false,curveSegments:1});g.translate(0,0,-depth/2);return g;}
/** Horizontal face polygon at y=0 facing up (for flat inlays). */
export function face(outline){const g=new THREE.ShapeGeometry(polyShape(outline.map(([x,z])=>[x,-z])),1);g.rotateX(-Math.PI/2);return g;}
/** Horizontal ring face (outline minus hole). */
export function ringFace(outer,inner){const s=polyShape(outer.map(([x,z])=>[x,-z]));s.holes.push(polyShape(inner.map(([x,z])=>[x,-z])));const g=new THREE.ShapeGeometry(s,1);g.rotateX(-Math.PI/2);return g;}
/** Raised ring prism (relief frame), bottom at y=0. */
export function ringPrism(outer,inner,h){const s=polyShape(outer.map(([x,z])=>[x,-z]));s.holes.push(polyShape(inner.map(([x,z])=>[x,-z])));const g=new THREE.ExtrudeGeometry(s,{depth:h,bevelEnabled:false,curveSegments:1});g.rotateX(-Math.PI/2);return g;}
/** Thin bar lying flat on a face: length along x, width along z. */
export function bar(len,w,h=.012){return new THREE.BoxGeometry(len,h,w);}
export const cone=(r,h,n=4)=>new THREE.ConeGeometry(r,h,Math.min(6,n));
export const cyl=(rt,rb,h,n=6)=>new THREE.CylinderGeometry(rt,rb,h,Math.min(8,n));
export const octa=(r)=>new THREE.OctahedronGeometry(r,0);
export const tetra=(r)=>new THREE.TetrahedronGeometry(r,0);
export const dodeca=(r)=>new THREE.DodecahedronGeometry(r,0);

/** Add a mesh with shadows. */
export function put(parent,geometry,material,x=0,y=0,z=0,rx=0,ry=0,rz=0){const m=new THREE.Mesh(geometry,material);m.position.set(x,y,z);m.rotation.set(rx,ry,rz);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
/** Add a flat inlay (no shadow casting, tiny lift to avoid z-fighting). */
export function inlay(parent,geometry,material,x=0,y=0,z=0,ry=0){const m=new THREE.Mesh(geometry,material);m.position.set(x,y+.004,z);m.rotation.y=ry;m.castShadow=false;m.receiveShadow=true;parent.add(m);return m;}

// ------------------------------------------------------------ hex board ---
export const HEX_R=.887, HEX_S=.94;
export const world=(q,r)=>new THREE.Vector3(1.5*HEX_S*q,0,Math.sqrt(3)*HEX_S*(r+q/2));
export const rowToAxial=(col,row)=>({q:col,r:row-Math.floor(col/2)});
export const NEIGHBOURS=[[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]];
export function hexDistance(a,b){const dq=a.q-b.q,dr=a.r-b.r;return Math.max(Math.abs(dq),Math.abs(dr),Math.abs(dq+dr));}

/** Deterministic pseudo-random so every reload shows the same rubble. */
export function seeded(seed=1){let s=seed>>>0||1;return()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296;};}

// -------------------------------------------------------------- lighting ---
export function configureRenderer(renderer){
  renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;
  renderer.toneMapping=THREE.NeutralToneMapping;renderer.toneMappingExposure=1.0;renderer.outputColorSpace=THREE.SRGBColorSpace;
}
/** One strong warm key, low hemisphere ambient, one cold rim. Returns the key light (for shadow extent updates). */
export function rig(scene,{key=3.1,ambient=.42,rim=.9,rimColor=0xb7d2ee,skyColor=0xffffff,groundColor=0x7d8386,extent=12}={}){
  scene.add(new THREE.HemisphereLight(skyColor,groundColor,ambient));
  const k=new THREE.DirectionalLight(0xfff4e2,key);k.name='key';k.position.set(-9,15,6);k.castShadow=true;k.shadow.mapSize.set(2048,2048);
  Object.assign(k.shadow.camera,{left:-extent,right:extent,top:extent,bottom:-extent,near:1,far:60});k.shadow.bias=-.00035;k.shadow.normalBias=.025;k.shadow.radius=2;scene.add(k);
  const r=new THREE.DirectionalLight(rimColor,rim);r.position.set(8,5,-10);scene.add(r);
  return k;
}
/** Matte ground that receives the big soft shadow gradient. */
export function ground(scene,color=0x8f969a,size=120,y=0){const m=new THREE.Mesh(new THREE.PlaneGeometry(size,size),new THREE.MeshStandardMaterial({color,roughness:.95,metalness:0}));m.rotation.x=-Math.PI/2;m.position.y=y;m.receiveShadow=true;scene.add(m);return m;}
