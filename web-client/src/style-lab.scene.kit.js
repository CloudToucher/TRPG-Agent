import * as THREE from 'three';
import { inspectMesh, HEX_S as S } from './style-lab.kit.js';

// ============================================================================
// STYLE LAB · scene kit — 展示场景（S 区）共用的三件事：
//   1. 逐边几何：平顶六边形格的六条边各自设定“离格心多远”。相邻的液面格把共用边
//      推到格界上，于是水 / 熔岩贴边无缝；朝向陆地的边单独收进去，留出岸沿。
//   2. HexField：按轴坐标存格子、查邻格。
//   3. mergeStatic：把不动的网格按材质合并成少数几个 draw call，并保留审计信息
//      （合并前逐只检查几何与材质，结果挂在合并组的 userData.merged 上）。
// ============================================================================

/** 场景登记表：各 style-lab.scene.*.js 往里登记 {title,note,bg,light,az,el,fit,build(scene)→{root,box,tags,tick}}。 */
export const SCENES={};

export const SQ3=Math.sqrt(3), AP=S*SQ3/2;                        // AP：格心到格界边的距离
export const DIRS=[[1,0],[0,1],[-1,1],[-1,0],[0,-1],[1,-1]];      // 第 k 条边朝向 30°+60°k（x→z 方向量角）
const EN=DIRS.map((_,k)=>{const a=Math.PI/6+k*Math.PI/3;return [Math.cos(a),Math.sin(a)];});
export const edgeNormal=k=>EN[((k%6)+6)%6];
export const cellXZ=(q,r)=>[1.5*S*q,SQ3*S*(r+q/2)];
export const offToAxial=(col,row)=>[col,row-Math.floor(col/2)];   // 奇数列整体下移半格
export const hexDist=(q1,r1,q2,r2)=>Math.max(Math.abs(q1-q2),Math.abs(r1-r2),Math.abs(q1+r1-q2-r2));
export const uniform=d=>[d,d,d,d,d,d];
export const cellSeed=(q,r,salt=0)=>(((q*73856093)^(r*19349663)^(salt*83492791)^0x5bd1e995)>>>0)||1;

/** 六条边各在 d[k] 处的格子多边形（相对格心的 [x,z]）；第 k 个顶点夹在边 k 与边 k+1 之间。 */
export function cellPoly(d){
  const out=[];
  for(let k=0;k<6;k++){const a=EN[k],b=EN[(k+1)%6],da=d[k],db=d[(k+1)%6],det=a[0]*b[1]-a[1]*b[0];
    out.push([(da*b[1]-db*a[1])/det,(a[0]*db-b[0]*da)/det]);}
  return out;
}
/** 沿第 k 条边的一条带子：外轮廓 dOut 与内轮廓 dIn 之间的四边形（相邻边的收放也会算进斜接）。 */
export function edgeStrip(dOut,dIn,k){const o=cellPoly(dOut),i=cellPoly(dIn),a=(k+5)%6;return [o[a],o[k],i[k],i[a]];}
/** 多边形向自身重心收缩 s（0–1），用来在相邻板块之间留缝。 */
export function shrink(pts,s){let cx=0,cz=0;for(const [x,z] of pts){cx+=x;cz+=z;}cx/=pts.length;cz/=pts.length;return pts.map(([x,z])=>[cx+(x-cx)*(1-s),cz+(z-cz)*(1-s)]);}

export class HexField{
  constructor(){this.cells=new Map();}
  set(q,r,props={}){const [x,z]=cellXZ(q,r),c={q,r,x,z,key:q+','+r,...props};this.cells.set(c.key,c);return c;}
  get(q,r){return this.cells.get(q+','+r);}
  has(q,r){return this.cells.has(q+','+r);}
  off(col,row){const [q,r]=offToAxial(col,row);return this.get(q,r);}
  nb(c,k){return this.cells.get((c.q+DIRS[k][0])+','+(c.r+DIRS[k][1]));}
  all(){return [...this.cells.values()];}
}

/** 把 src 下所有网格（世界矩阵烘进顶点）按“材质 + 投影标志”合并。返回一个新 Group；src 不再需要挂进场景。 */
export function mergeStatic(src){
  src.updateMatrixWorld(true);
  const base=new THREE.Matrix4().copy(src.matrixWorld).invert(),m4=new THREE.Matrix4(),v=new THREE.Vector3(),buckets=new Map();
  const info={meshes:0,tris:0,kinds:{},issues:[]};
  src.traverse(o=>{
    if(!o.isMesh)return;
    const rep=inspectMesh(o);info.meshes++;info.tris+=rep.tris;info.kinds[rep.kind]=(info.kinds[rep.kind]||0)+1;
    for(const s of rep.issues)if(!info.issues.includes(s))info.issues.push(s);
    const mat=o.material,key=mat.uuid+(o.castShadow?'c':'-')+(o.receiveShadow?'r':'-');
    let b=buckets.get(key);if(!b){b={mat,cast:o.castShadow,recv:o.receiveShadow,pos:[],col:mat.vertexColors?[]:null};buckets.set(key,b);}
    const g=o.geometry,p=g.attributes.position,c=g.attributes.color,idx=g.index,n=idx?idx.count:p.count;
    m4.multiplyMatrices(base,o.matrixWorld);
    for(let i=0;i<n;i++){const j=idx?idx.getX(i):i;v.fromBufferAttribute(p,j).applyMatrix4(m4);b.pos.push(v.x,v.y,v.z);
      if(b.col){if(c)b.col.push(c.getX(j),c.getY(j),c.getZ(j));else b.col.push(1,1,1);}}
  });
  const out=new THREE.Group();out.name='merged-static';
  for(const b of buckets.values()){
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(b.pos,3));
    if(b.col)g.setAttribute('color',new THREE.Float32BufferAttribute(b.col,3));
    g.computeVertexNormals();g.userData.kind='merged';
    const m=new THREE.Mesh(g,b.mat);m.castShadow=b.cast;m.receiveShadow=b.recv;out.add(m);
  }
  out.userData.merged=info;return out;
}
