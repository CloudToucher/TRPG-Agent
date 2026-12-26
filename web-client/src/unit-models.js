import * as THREE from 'three';

// Stone chess sculptures: a grounded plinth, broad carved planes, few defining cuts.
// Add a concrete sculpt when a new creature appears; these keys are not character classes.
function part(g, geometry, at, color=0xf6f6f4) {
  const m=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color,roughness:.56,metalness:0}));
  m.position.set(...at);m.castShadow=true;m.receiveShadow=true;g.add(m);return m;
}
function turned(g, profile, at=[0,0,0], color) {
  return part(g,new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),32),at,color);
}
function oval(g,size,at,color) {
  const m=part(g,new THREE.SphereGeometry(1,24,16),at,color);m.scale.set(...size);return m;
}
function relief(g,points,depth,at) {
  const shape=new THREE.Shape();points.forEach(([x,y],i)=>i?shape.lineTo(x,y):shape.moveTo(x,y));shape.closePath();
  const geo=new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:true,bevelSegments:2,steps:1,bevelSize:.035,bevelThickness:.035});geo.translate(0,0,-depth/2);
  return part(g,geo,at);
}
function plinth(g,r=.43,hostile=false) {
  if(hostile){
    const base=part(g,new THREE.CylinderGeometry(r+.045,r+.045,.09,6),[0,.045,0],0x633b34);
    base.rotation.y=Math.PI/6;
  }else turned(g,[[0,0],[r-.025,0],[r,.025],[r,.065],[r-.01,.08],[0,.08]], [0,0,0],0x526b78);
  turned(g,[[0,.08],[r-.01,.08],[r-.03,.12],[r-.065,.12],
    [r-.065,.16],[r-.10,.20],[0,.20]]);
}

// A handful of horizontal sections makes one solid, tapered stone volume.
// Each row: [height, half-width, half-depth, centre-x, centre-z]. No limb/role system.
function volume(g,rows,sides=8) {
  const vertices=[],indices=[];
  for(const [y,rx,rz,x=0,z=0] of rows)for(let i=0;i<sides;i++){
    const angle=(i+.5)*Math.PI*2/sides;
    vertices.push(x+Math.sin(angle)*rx,y,z+Math.cos(angle)*rz);
  }
  for(let j=0;j<rows.length-1;j++)for(let i=0;i<sides;i++){
    const a=j*sides+i,b=j*sides+(i+1)%sides,c=b+sides,d=a+sides;
    indices.push(a,b,d,b,c,d);
  }
  for(const [j,top] of [[0,false],[rows.length-1,true]]){
    const [y,,,x=0,z=0]=rows[j],centre=vertices.length/3;vertices.push(x,y,z);
    for(let i=0;i<sides;i++){
      const a=j*sides+i,b=j*sides+(i+1)%sides;
      indices.push(...(top?[centre,a,b]:[centre,b,a]));
    }
  }
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  const m=part(g,geometry,[0,0,0]);m.material.flatShading=true;return m;
}
function carving(g,outline,depth,at=[0,0,0],bevel=.025,holes=[]) {
  const shape=new THREE.Shape(outline.map(p=>new THREE.Vector2(...p)));
  for(const points of holes)shape.holes.push(new THREE.Path(points.map(p=>new THREE.Vector2(...p))));
  const geometry=new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:true,bevelSegments:1,
    steps:1,bevelSize:bevel,bevelThickness:bevel,curveSegments:1});
  geometry.translate(0,0,-depth/2);
  const m=part(g,geometry,at);m.material.flatShading=true;return m;
}
function person(g) {
  turned(g,[[0,.17],[.27,.17],[.29,.23],[.23,.31],[.12,.88],[.19,1.02],[.12,1.10],[0,1.10]]);
  oval(g,[.16,.19,.16],[0,1.25,0]);
}

// 坤哥：宽肩短领的半身雕像，收腰；背包被概括为背部的一块浅浮雕。
function kun(g) {
  turned(g,[[0,.17],[.28,.17],[.30,.23],[.27,.30],[.18,.48],[.16,.78],[.22,.94],[.24,1.00],[0,1.00]]);
  oval(g,[.35,.19,.23],[0,1.02,0]);
  turned(g,[[0,0],[.15,0],[.18,.045],[.15,.105],[0,.105]],[0,1.13,0],0x626b70);
  oval(g,[.18,.22,.175],[0,1.42,.015]);
  oval(g,[.23,.27,.115],[0,.98,-.20]);
  relief(g,[[-.21,.06],[-.075,-.17],[0,.025],[.075,-.17],[.21,.06]],.035,[0,1.12,.195]).material.color.setHex(0xb65b40);
}

// 沈雾：连续收窄的长衣、前倾兜帽与一片侧垂围巾，整体更高更纤细。
function shen(g) {
  turned(g,[[0,.17],[.30,.17],[.31,.24],[.27,.30],[.20,.67],[.16,1.04],[.23,1.17],[.14,1.28],[0,1.28]]);
  oval(g,[.225,.28,.235],[0,1.43,-.015]);
  oval(g,[.125,.17,.065],[0,1.43,.19],0x555f65);
  relief(g,[[-.08,.16],[.08,.10],[.13,-.39],[-.02,-.55],[-.07,-.22]],.06,[-.22,1.22,.10]).material.color.setHex(0x989fa1);
}

// 裂臂：向前压下的整块胸背；一侧落地重臂留出楔形负空间。
function splitArm(g) {
  volume(g,[[.19,.28,.25,0,-.05],[.30,.28,.24,0,-.06],[.62,.18,.19,0,-.08],
    [.96,.30,.25,-.015,.015],[1.16,.29,.24,-.02,.10],[1.27,.17,.18,0,.14]]);
  carving(g,[[-.15,1.21],[-.37,1.17],[-.47,.94],[-.47,.18],[-.29,.18],
    [-.32,.41],[-.30,.83],[-.17,.95]],.25,[0,0,.11],.03).material.color.setHex(0x8d9497);
  volume(g,[[1.05,.13,.16,.035,.25],[1.28,.17,.20,.035,.26],[1.39,.12,.14,.025,.20]]);
  carving(g,[[.20,1.16],[.36,1.02],[.32,.86],[.20,.94]],.24,[0,0,.07]);
}

// 骨冠：横向低伏的石兽；两侧厚实足架、楔形裂颚、三片宽骨板。
function boneBeast(g) {
  volume(g,[[.39,.26,.36,0,-.06],[.63,.34,.40,0,-.04],[.82,.23,.30,0,-.07]]);
  for(const x of [-.23,.23]){
    const flank=carving(g,[[-.37,.20],[-.19,.20],[-.14,.41],[.17,.41],[.23,.20],
      [.42,.20],[.33,.62],[.16,.72],[-.26,.67],[-.39,.46]],.15,[x,0,0]);
    flank.rotation.y=-Math.PI/2;
  }
  // The notch is part of the muzzle outline, so the split jaw also reads in silhouette.
  const head=carving(g,[[.17,.56],[.46,.43],[.66,.46],[.69,.52],[.45,.56],
    [.72,.59],[.72,.70],[.43,.90],[.20,.84]],.34,[0,0,0],.02);head.rotation.y=-Math.PI/2;
  for(const [z,y,h] of [[-.29,.74,.29],[-.04,.80,.38],[.19,.78,.29]]){
    const plate=carving(g,[[-.12,0],[.11,0],[.035,h],[-.10,h*.78]],.075,[0,y,z],.012);
    plate.rotation.y=-Math.PI/2;plate.material.color.setHex(0xad513e);
  }
  const tail=carving(g,[[-.27,.54],[-.50,.53],[-.66,.68],[-.65,.89],
    [-.56,.86],[-.54,.70],[-.33,.69]],.11,[0,0,0],.018);tail.rotation.y=-Math.PI/2;
}

// 钟壳：八面钟身直接收进棋座；胸口一道深拱洞，头埋在壳内。
function bellShell(g) {
  // A thick carved facade and tapered rear mass give the cavity real depth from side views.
  volume(g,[[.20,.44,.24,0,-.09],[.38,.46,.25,0,-.10],[1.16,.34,.25,0,-.10],
    [1.53,.24,.18,0,-.08],[1.66,.13,.11,0,-.06]]).material.color.setHex(0x737d81);
  carving(g,[[-.44,.23],[.44,.23],[.44,.39],[.34,1.28],[.22,1.55],[.12,1.65],
    [-.12,1.65],[-.22,1.55],[-.34,1.28]],.29,[0,0,.15],.035,
    [[[-.23,.43],[-.21,1.01],[-.15,1.19],[0,1.27],[.15,1.19],[.21,1.01],[.23,.43]]]);
  volume(g,[[.78,.11,.09,0,.18],[1.01,.14,.11,0,.18],[1.11,.08,.08,0,.16]]);
}

// A complete infection leans forward on a heavy shoulder mass, both hands raised.
function completeInfected(g) {
  volume(g,[[.20,.28,.27,0,-.08],[.38,.31,.28,0,-.09],[.76,.24,.23,0,-.13],
    [1.05,.34,.29,0,.01],[1.25,.30,.26,0,.11],[1.34,.16,.19,0,.18]]);
  volume(g,[[.54,.105,.12,-.30,.22],[.74,.12,.14,-.36,.36],[.91,.10,.12,-.30,.44]]);
  volume(g,[[.54,.105,.12,.30,.22],[.74,.12,.14,.36,.36],[.91,.10,.12,.30,.44]]);
  volume(g,[[.30,.13,.14,-.17,-.01],[.47,.15,.16,-.19,0],[.69,.12,.13,-.15,.03]]);
  volume(g,[[.30,.13,.14,.17,-.01],[.47,.15,.16,.19,0],[.69,.12,.13,.15,.03]]);
  oval(g,[.17,.15,.18],[0,1.18,.23],0x747c80);
  carving(g,[[-.10,1.14],[.10,1.14],[.075,.99],[.035,.94],[-.035,.94],[-.075,.99]],.12,[0,0,.39],.015).material.color.setHex(0x6a2f2c);
}

const models={kun,shen,'split-arm':splitArm,'bone-beast':boneBeast,'bell-shell':bellShell,'complete-infected':completeInfected};
export function createPiece(visual={},side='party') {
  const group=new THREE.Group();plinth(group,visual.model==='bell-shell'?.55:visual.model==='bone-beast'?.54:visual.model==='split-arm'?.52:.43,side==='enemy');
  (Object.hasOwn(models,visual.model)?models[visual.model]:person)(group);
  // Quiet lines on hard turns only; no triangle wireframe or heavy black outline.
  for(const m of [...group.children])if(m.isMesh){
    const edges=new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry,50),
      new THREE.LineBasicMaterial({color:0x444e53,transparent:true,opacity:.19,depthWrite:false}));
    edges.name='carved-edges';m.add(edges);
  }
  group.rotation.y=-.30;group.userData.model=visual.model||'';
  const bounds=new THREE.Box3().setFromObject(group);
  group.userData.height=bounds.max.y;
  group.userData.sculptBounds={min:bounds.min.toArray(),max:bounds.max.toArray()};return group;
}
