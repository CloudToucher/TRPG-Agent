import * as THREE from 'three';
import { box, prism, put, hexPrism, ownStone, dodeca } from './style-lab.kit.js';
import { fullPoly, smooth, TAU } from './style-lab.scene.board.js';

// Shared hard-edged construction for S3/S7/S8/S9. Heights are world units;
// a ramp is still an ExtrudeGeometry, with both faces sheared to one plane.
export const distance=(q,r)=>Math.max(Math.abs(q),Math.abs(r),Math.abs(q+r));
export function rampGeometry(poly,thickness,sx=0,sz=0){
  const g=prism(poly,thickness,0),p=g.attributes.position;
  for(let i=0;i<p.count;i++)p.setY(i,p.getY(i)+p.getX(i)*sx+p.getZ(i)*sz);
  p.needsUpdate=true;g.computeVertexNormals();return g;
}
export function beam(st,a,b,width,mat,depth=width){
  const A=new THREE.Vector3(...a),B=new THREE.Vector3(...b),d=B.clone().sub(A);
  const m=put(st,box(width,d.length(),depth),mat,...A.add(B).multiplyScalar(.5).toArray());
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());return m;
}
export function cellSurface(st,c,mat,thickness=.16,inset=.985){
  return put(st,rampGeometry(fullPoly.map(([x,z])=>[x*inset,z*inset]),thickness,c.sx||0,c.sz||0),mat,c.x,c.top-thickness,c.z);
}
export function gridOf(cells,{color=0x6b7074,lift=.035,walkOnly=false}={}){
  const p=[];
  for(const c of cells){if(walkOnly&&(c.t==='wall'||c.t==='liquid'))continue;
    for(let i=0;i<6;i++)for(const [x,z] of [fullPoly[i],fullPoly[(i+1)%6]])p.push(c.x+x,c.top+lift+x*(c.sx||0)+z*(c.sz||0),c.z+z);
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  const lines=new THREE.LineSegments(g,new THREE.LineBasicMaterial({color}));lines.visible=false;return lines;
}
export function marker(st,c,mat){put(st,hexPrism(.72,.016,0),mat,c.x,c.top+.006,c.z);}
// Smoke has a fixed faceted silhouette; only translation, scale and color vary.
export function slowSmoke(dyn,ticks,{x,y,z,grey=0x2e3235,height=10,spread=3,n=10}){
  const dark=new THREE.Color(grey),light=new THREE.Color(0x6b7074);
  for(let i=0;i<n;i++){
    const mat=ownStone(grey,.72),m=put(dyn,dodeca(1),mat,0,0,0,.3,i*1.7,.2);m.castShadow=false;
    ticks.push(t=>{const u=(i/n+t/65)%1,s=(.45+u*1.5)*smooth(0,.06,u)*smooth(1,.8,u);
      m.position.set(x+spread*u,y+height*u,z-.5*u);m.scale.set(s,s*1.4,s);mat.color.copy(dark).lerp(light,u*.7);});
  }
}
// Opaque, planar water marks; no vertex animation, rotation or glow.
export function waterMarks(dyn,ticks,cells,mat){
  cells.filter((_,i)=>i%11===0).forEach((c,i)=>{const m=put(dyn,box(.6,.008,.045),mat,c.x,c.top+.012,c.z,0,Math.PI/6,0);m.castShadow=false;
    ticks.push(t=>{m.position.x=c.x+Math.sin(t*.22+i)*.12;m.scale.x=.7+.25*Math.sin(t*.18+i*TAU/7);});});
}
