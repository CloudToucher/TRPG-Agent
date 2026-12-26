import * as THREE from 'three';

// ============================================================================
// STYLE LAB · kit — 白石雕塑的共用词汇（仅供 style-lab.* 使用，不被正式战场引用）
// 材质：白 / 灰 / 黑三阶哑光石材 + 橙 / 青 / 赭红三种小面积平涂。
//       全部 MeshStandardMaterial + flatShading，粗糙度 .5–.75，无金属、无 emissive。
// 几何：只有 Box、Cone(≤6)、Cylinder(≤8)、Octa/Tetra/Dodeca、Extrude（硬倒角 1 段）
//       以及 volume()（多层截面）——没有任何曲面。
// 光：  一盏强方向主光 + 低环境光 + 冷轮廓光，PCF 阴影。没有 bloom / 雾 / 环境贴图。
// ============================================================================

export const TONE={
  white:0xf8f7f3, pale:0xdeddd7, grey:0xa9aeaf, slate:0x6b7074, ink:0x2e3235, black:0x191b1d,
  orange:0xef6a2c, cyan:0x2aa9bd, ochre:0xa8432b,
  ice:0xc9d6dd, frost:0xe3ebef, snowShade:0xb9c8d2, basalt:0x24272a,
};
const cache=new Map();
/** 哑光石材（按颜色+粗糙度缓存，方便统计与复用）。 */
export function stone(color,roughness=.66){
  const k=color+'/'+roughness;
  if(!cache.has(k))cache.set(k,new THREE.MeshStandardMaterial({color,roughness,metalness:0,flatShading:true}));
  return cache.get(k);
}
/** 不共享的石材实例：用于需要缓慢改变颜色（明暗呼吸）的平涂面。 */
export const ownStone=(color,roughness=.66)=>new THREE.MeshStandardMaterial({color,roughness,metalness:0,flatShading:true});
export const M={
  white:stone(TONE.white,.62), pale:stone(TONE.pale,.66), grey:stone(TONE.grey,.7), slate:stone(TONE.slate,.72),
  ink:stone(TONE.ink,.7), black:stone(TONE.black,.62), basalt:stone(TONE.basalt,.7),
  orange:stone(TONE.orange,.58), cyan:stone(TONE.cyan,.58), ochre:stone(TONE.ochre,.6),
  ice:stone(TONE.ice,.5), frost:stone(TONE.frost,.55), snowShade:stone(TONE.snowShade,.6),
};
export const FACTION={party:M.cyan,enemy:M.ochre,neutral:M.slate};

// ------------------------------------------------------------- 轮廓 ---
export const regPts=(n,r,rot=0)=>Array.from({length:n},(_,i)=>{const a=rot+Math.PI*2/n*i;return [Math.cos(a)*r,Math.sin(a)*r];});
export const hexPts=(r,rot=0)=>regPts(6,r,rot);
export const rectPts=(w,d)=>[[-w/2,-d/2],[w/2,-d/2],[w/2,d/2],[-w/2,d/2]];
// 轮廓一律整理成逆时针：ExtrudeGeometry 只在“外轮廓被它翻转”时才顺带校正孔的绕向，
// 否则带孔的环（hexRing / 开窗的板）内壁会朝里、倒角方向也会反。
const shapeOf=(pts,flip=false)=>{
  const p=pts.map(([x,y])=>[x,flip?-y:y]);let area=0;
  for(let i=0;i<p.length;i++){const [x1,y1]=p[i],[x2,y2]=p[(i+1)%p.length];area+=x1*y2-x2*y1;}
  if(area<0)p.reverse();
  const s=new THREE.Shape();p.forEach(([x,y],i)=>i?s.lineTo(x,y):s.moveTo(x,y));s.closePath();return s;
};
const addHoles=(s,hole,flip)=>{if(hole)for(const h of (Array.isArray(hole[0][0])?hole:[hole]))s.holes.push(shapeOf(h,flip));};
const extrude=(shape,depth,c)=>new THREE.ExtrudeGeometry(shape,{depth,steps:1,curveSegments:1,bevelEnabled:c>0,bevelSegments:1,bevelSize:c,bevelThickness:c});

// ------------------------------------------------------------- 几何 ---
/** 竖直棱柱：轮廓在 xz 平面，底面 y=0，总高 h；c 为一段 45° 硬倒角（轮廓外扩 c）。hole 可以是一个轮廓或一组轮廓。 */
export function prism(outline,h,c=0,hole=null){
  c=Math.max(0,Math.min(c,h/2-.002));const s=shapeOf(outline,true);addHoles(s,hole,true);
  const g=extrude(s,Math.max(.001,h-2*c),c);g.rotateX(-Math.PI/2);g.translate(0,c,0);return g;
}
/** 正 n 边形棱柱（n≤8），外接圆半径恰为 r。 */
export const ngon=(n,r,h,c=0,rot=0)=>prism(regPts(Math.min(8,n),c?r-c/Math.cos(Math.PI/n):r,rot),h,c);
export const hexPrism=(r,h,c=.04,rot=0)=>ngon(6,r,h,c,rot);
/** 六边环（浮雕框 / 折盒侧壁 / 留沿的池子），底面 y=0；c>0 时内外沿都带一段硬倒角，ro/ri 为最终尺寸。 */
export const hexRing=(ro,ri,h,rot=0,c=0)=>{const k=c/Math.cos(Math.PI/6);return prism(hexPts(ro-k,rot),h,c,hexPts(ri+k,rot));};
/** 立板：轮廓在 xy 平面、面朝 +z，厚度 depth 关于 z=0 居中；可带一个或多个孔（镂空雕刻）。 */
export function plate(outline,depth,c=0,hole=null){
  c=Math.max(0,Math.min(c,depth/2-.002));const s=shapeOf(outline);addHoles(s,hole,false);
  const g=extrude(s,Math.max(.001,depth-2*c),c);g.translate(0,0,-(depth-2*c)/2);return g;
}
export const box=(w,h,d)=>new THREE.BoxGeometry(w,h,d);
export const cone=(r,h,n=4)=>new THREE.ConeGeometry(r,h,Math.min(6,n),1);
export const cyl=(rt,rb,h,n=6)=>new THREE.CylinderGeometry(rt,rb,h,Math.min(8,n),1);
export const octa=r=>new THREE.OctahedronGeometry(r,0);
export const tetra=r=>new THREE.TetrahedronGeometry(r,0);
export const dodeca=r=>new THREE.DodecahedronGeometry(r,0);
/** 楔形（三棱柱）：截面是 [(-w/2,0),(w/2,0),(-w/2,h)]，沿 z 拉伸 d，关于 x/z 居中。 */
export function wedge(w,h,d){const g=extrude(shapeOf([[-w/2,0],[w/2,0],[-w/2,h]]),d,0);g.translate(0,0,-d/2);return g;}
/** 多层截面石体（与 unit-models.js 的 volume() 同一语法）：rows=[y, 半宽, 半深, cx, cz]，sides≤8。 */
export function volume(rows,sides=6,rot=.5){
  sides=Math.min(8,sides);const v=[],idx=[];
  for(const [y,rx,rz,x=0,z=0] of rows)for(let i=0;i<sides;i++){const a=(i+rot)*Math.PI*2/sides;v.push(x+Math.sin(a)*rx,y,z+Math.cos(a)*rz);}
  for(let j=0;j<rows.length-1;j++)for(let i=0;i<sides;i++){const a=j*sides+i,b=j*sides+(i+1)%sides,c=b+sides,d=a+sides;idx.push(a,b,d,b,c,d);}
  for(const [j,top] of [[0,false],[rows.length-1,true]]){const [y,,,x=0,z=0]=rows[j],ctr=v.length/3;v.push(x,y,z);
    for(let i=0;i<sides;i++){const a=j*sides+i,b=j*sides+(i+1)%sides;idx.push(...(top?[ctr,a,b]:[ctr,b,a]));}}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));g.setIndex(idx);g.computeVertexNormals();g.userData.kind='volume/'+sides;return g;
}

/** 放置一个投影/受影的网格。几何带顶点色（grad）时自动换用同款的顶点色石材。 */
const twins=new WeakMap();
function twin(m){if(!twins.has(m)){const c=m.clone();c.vertexColors=true;twins.set(m,c);}return twins.get(m);}
export function put(parent,geometry,material,x=0,y=0,z=0,rx=0,ry=0,rz=0){
  const m=new THREE.Mesh(geometry,geometry.attributes.color&&!material.vertexColors?twin(material):material);
  m.position.set(x,y,z);m.rotation.set(rx,ry,rz);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;
}
/** 贴在石面上的薄嵌片（平涂）：不投影，抬高 lift 防止 z-fighting。 */
export function inlay(parent,geometry,material,x=0,y=0,z=0,ry=0,lift=.004){const m=put(parent,geometry,material,x,y+lift,z,0,ry,0);m.castShadow=false;return m;}

// ------------------------------------------------------------- 六边形棋盘（与 scene.js 相同的布局） ---
export const HEX_R=.887, HEX_S=.94;
export const world=(q,r)=>new THREE.Vector3(1.5*HEX_S*q,0,Math.sqrt(3)*HEX_S*(r+q/2));
export const rowToAxial=(col,row)=>({q:col,r:row-Math.floor(col/2)});
export const hexDistance=(a,b)=>{const dq=a.q-b.q,dr=a.r-b.r;return Math.max(Math.abs(dq),Math.abs(dr),Math.abs(dq+dr));};
/** 固定种子的伪随机：每次刷新碎石位置不变。 */
export function seeded(seed=1){let s=(seed>>>0)||1;return()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296;};}

// ------------------------------------------------------------- 光 ---
export function configureRenderer(renderer){
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;
  renderer.toneMapping=THREE.NeutralToneMapping;renderer.toneMappingExposure=1;renderer.outputColorSpace=THREE.SRGBColorSpace;
}
/** 强主光（近白，投影）+ 低环境光 + 冷轮廓光。返回主光，供按场景范围调整阴影相机。
 *  2026-11-12：主光由暖黄 0xfff5e6 改为近白 0xfffaf1 并略提亮，白石顶面由 (233,227,218) 提到约 (240,238,234)。 */
export function rig(scene,{key=3.5,keyColor=0xfffaf1,ambient=.44,rim=.75,rimColor=0xb4cfee,sky=0xffffff,floor=0x80868a}={}){
  scene.add(new THREE.HemisphereLight(sky,floor,ambient));
  const k=new THREE.DirectionalLight(keyColor,key);k.name='key';k.position.set(-9,15,6);k.castShadow=true;k.shadow.mapSize.set(2048,2048);
  k.shadow.bias=-.0004;k.shadow.normalBias=.03;k.shadow.radius=3;scene.add(k);scene.add(k.target);
  const r=new THREE.DirectionalLight(rimColor,rim);r.name='rim';r.position.set(8,5,-10);scene.add(r);
  return k;
}
export function fitShadow(keyLight,center,radius){
  keyLight.target.position.copy(center);keyLight.position.copy(center).add(new THREE.Vector3(-9,15,6).multiplyScalar(Math.max(1,radius/12)));
  Object.assign(keyLight.shadow.camera,{left:-radius,right:radius,top:radius,bottom:-radius,near:1,far:Math.max(60,radius*5)});keyLight.shadow.camera.updateProjectionMatrix();
}
/** 审计一只网格：返回几何类别、三角形数，以及违反“白石雕塑”基准的条目（空数组 = 合规）。 */
export function inspectMesh(o){
  const g=o.geometry,p=g.parameters||{},kind=g.userData.kind||g.type.replace('Geometry',''),issues=[];
  const tris=Math.round((g.index?g.index.count:g.attributes.position.count)/3);
  if(/Sphere|Capsule|Lathe|Torus|Tube|Circle|Ring|Icosahedron/.test(g.type))issues.push('曲面几何 '+g.type);
  if(g.type==='CylinderGeometry'&&p.radialSegments>8)issues.push(`圆柱 ${p.radialSegments} 边`);
  if(g.type==='ConeGeometry'&&p.radialSegments>6)issues.push(`圆锥 ${p.radialSegments} 边`);
  if(g.type==='ExtrudeGeometry'){const x=p.options||{};if((x.bevelEnabled&&x.bevelSegments>1)||x.curveSegments>1)issues.push('挤出体有圆角/曲线分段');}
  if(/hedronGeometry$/.test(g.type)&&p.detail>0)issues.push('多面体细分 '+p.detail);
  for(const m of [].concat(o.material)){
    if(m.type!=='MeshStandardMaterial'){issues.push('非石材材质 '+m.type);continue;}
    if(!m.flatShading)issues.push('非 flatShading');if(m.metalness!==0)issues.push('金属度>0');if(m.roughness<.5||m.roughness>.75)issues.push('粗糙度 '+m.roughness);
    if(m.emissive.getHex()!==0)issues.push('emissive');if(m.transparent||m.opacity<1)issues.push('透明');if(m.blending!==THREE.NormalBlending)issues.push('非常规混合');if(m.envMap||m.map)issues.push('贴图');}
  return {kind,tris,issues};
}
/** 顶点色明暗渐变：让一块石头从底到顶由暗到亮平滑过渡（柔光渐变，不是辉光）。put() 会自动换用带顶点色的同款石材。 */
export function grad(geometry,lo=.78,hi=1){
  geometry.computeBoundingBox();const {min,max}=geometry.boundingBox,span=Math.max(1e-6,max.y-min.y),p=geometry.attributes.position,c=new Float32Array(p.count*3);
  for(let i=0;i<p.count;i++){const k=lo+(hi-lo)*((p.getY(i)-min.y)/span);c[i*3]=c[i*3+1]=c[i*3+2]=k;}
  geometry.setAttribute('color',new THREE.BufferAttribute(c,3));return geometry;
}
/** 哑光地面：承接大面积阴影；自身由中心向外平滑变暗（顶点色），像摄影棚的无缝背景纸。 */
export function ground(scene,color=0x979ea2,center=new THREE.Vector3(),radius=8,y=-.012){
  const size=220,seg=44,g=new THREE.PlaneGeometry(size,size,seg,seg);g.rotateX(-Math.PI/2);
  const p=g.attributes.position,c=new Float32Array(p.count*3);
  for(let i=0;i<p.count;i++){const d=Math.hypot(p.getX(i),p.getZ(i)),t=Math.min(1,Math.max(0,(d-radius*1.1)/(radius*3.2))),k=1-.34*t*t*(3-2*t);c[i*3]=c[i*3+1]=c[i*3+2]=k;}
  g.setAttribute('color',new THREE.BufferAttribute(c,3));
  const m=new THREE.Mesh(g,new THREE.MeshStandardMaterial({color,roughness:.75,metalness:0,flatShading:true,vertexColors:true}));
  m.position.set(center.x,y,center.z);m.receiveShadow=true;m.name='ground';scene.add(m);return m;
}
