import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { AbilityEffects } from './ability-effects.js';
import { key } from './game.js';
import { paintHealth, statuses, icon, unitIdentity, affiliation } from './tactical-ui.js';
import { createPiece, MATERIALS } from './unit-models.js';
import { Pipeline } from './render-pipeline.js';
import { sfx } from './audio.js';

// ============================================================================
// FIELD v2 — "alabaster & ember"
// Hex tiles are levitating slabs of pale stone with a graphite underside and a
// luminous seam that carries all tactical state (move / range / target / aim).
// Terrain reads through material, not colour: walls are tall fractured
// monoliths, cover is a low chamfered block, high ground is a lifted slab with
// a lit edge, rubble is tilted shards, water is a living shader, darkness is a
// sunken obsidian pit with drifting haze. Everything casts into one soft key
// light and is finished by the bloom/vignette pipeline.
// ============================================================================

const ACCENT=0xef542f, IVORY=0xffffff, INK=0x555b60, GREEN=0x808a92;
// Walkable plane of a flat slab (top of the lifted hex incl. bevel) and the piece seat.
export const SURFACE=.365, UNIT_Y=.37;
const ease=t=>1-Math.pow(1-t,3);
const world=(q,r)=>new THREE.Vector3(1.5*.94*q,0,Math.sqrt(3)*.94*(r+q/2));
function mat(color=IVORY,roughness=.7){return new THREE.MeshStandardMaterial({color,roughness,metalness:.02,flatShading:true});}
function mesh(geometry,material,parent,x=0,y=0,z=0){const m=new THREE.Mesh(geometry,material);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
function hexShape(radius){const s=new THREE.Shape();for(let i=0;i<6;i++){const a=Math.PI/3*i;const x=Math.cos(a)*radius,y=Math.sin(a)*radius;i?s.lineTo(x,y):s.moveTo(x,y);}s.closePath();return s;}
function hexGeo(radius,depth,bevel=.04){const g=new THREE.ExtrudeGeometry(hexShape(radius),{depth,bevelEnabled:true,bevelSegments:2,steps:1,bevelSize:bevel,bevelThickness:bevel,curveSegments:1});g.rotateX(-Math.PI/2);return g;}
// Shared tile materials -------------------------------------------------------
const TILE={
  top:new THREE.MeshPhysicalMaterial({color:0xdcdcd6,roughness:.55,metalness:0,clearcoat:.12,clearcoatRoughness:.6}),
  dimTop:new THREE.MeshPhysicalMaterial({color:0x9aa1a5,roughness:.7,metalness:0}),
  under:new THREE.MeshStandardMaterial({color:0x262c30,roughness:.6,metalness:.25}),
  wall:new THREE.MeshPhysicalMaterial({color:0xe7e4dc,roughness:.52,metalness:0,clearcoat:.1}),
  wallCore:new THREE.MeshStandardMaterial({color:0x1d2124,roughness:.45,metalness:.5}),
  cover:new THREE.MeshPhysicalMaterial({color:0xcfcdc4,roughness:.6,metalness:0}),
  high:new THREE.MeshPhysicalMaterial({color:0xfaf8f2,roughness:.36,metalness:0,clearcoat:.3}),
  rubble:new THREE.MeshStandardMaterial({color:0xaeb3b3,roughness:.9,metalness:0,flatShading:true}),
  dark:new THREE.MeshPhysicalMaterial({color:0x0e1113,roughness:.2,metalness:.6,clearcoat:.5}),
  seam:()=>new THREE.MeshBasicMaterial({color:0x4b6f84,transparent:true,opacity:0,depthWrite:false,toneMapped:false}),
  glow:color=>new THREE.MeshBasicMaterial({color,transparent:true,opacity:0,depthWrite:false,side:THREE.DoubleSide,toneMapped:false,blending:THREE.AdditiveBlending}),
};
function waterMaterial(){return new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{time:{value:0}},
  vertexShader:`varying vec2 vUv;varying vec3 vPos;void main(){vUv=uv;vPos=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec2 vUv;varying vec3 vPos;uniform float time;
    float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.)),f.x),f.y);}
    void main(){vec2 p=vPos.xz*2.2;float n=noise(p+time*.25)*.6+noise(p*2.3-time*.4)*.4;float caustic=pow(smoothstep(.45,.75,n),2.);
      vec3 deep=vec3(.62,.72,.76),shallow=vec3(.86,.92,.94);vec3 col=mix(deep,shallow,n)+caustic*.35;
      float r=length(vUv-.5)*2.;float a=.92*smoothstep(1.,.85,r);gl_FragColor=vec4(col,a);}`});}
function darkHaze(){return new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,uniforms:{time:{value:0}},
  vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec2 vUv;uniform float time;float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.)),f.x),f.y);}
    void main(){vec2 p=(vUv-.5)*2.;float r=length(p);float n=noise(p*3.+time*.3)*.5+noise(p*6.-time*.2)*.5;float a=(1.-smoothstep(.3,1.,r))*(.35+n*.4);gl_FragColor=vec4(vec3(.08,.09,.11),a);}`});}

const stone=mat(0xd8dddc),snow=mat(0xf5f5f0),shadeStone=mat(0xb9c0c1),paleGold=mat(0xb6bcc1,.6);
function makeContactTexture(){const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d'),g=x.createRadialGradient(64,64,4,64,64,62);g.addColorStop(0,'rgba(28,36,42,0.42)');g.addColorStop(.4,'rgba(28,36,42,0.16)');g.addColorStop(1,'rgba(28,36,42,0)');x.fillStyle=g;x.fillRect(0,0,128,128);return new THREE.CanvasTexture(c);}
function makeDustTexture(){const c=document.createElement('canvas');c.width=c.height=32;const x=c.getContext('2d'),g=x.createRadialGradient(16,16,0,16,16,16);g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(.4,'rgba(255,255,255,.5)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(0,0,32,32);return new THREE.CanvasTexture(c);}
function configureRenderer(renderer){renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.0;renderer.outputColorSpace=THREE.SRGBColorSpace;}
function lightScene(scene,renderer){
  // Strong directional key + low hemisphere: facets must read, shadows must be real.
  scene.add(new THREE.HemisphereLight(0xffffff,0x6b757b,.32));
  const keyLight=new THREE.DirectionalLight(0xfff5e6,3.4);keyLight.name='sculpture-key';keyLight.position.set(-10,16,7);keyLight.castShadow=true;keyLight.shadow.mapSize.set(2048,2048);keyLight.shadow.camera.left=-24;keyLight.shadow.camera.right=24;keyLight.shadow.camera.top=24;keyLight.shadow.camera.bottom=-24;keyLight.shadow.camera.near=.5;keyLight.shadow.camera.far=60;keyLight.shadow.bias=-.0002;keyLight.shadow.normalBias=.02;keyLight.shadow.radius=3;scene.add(keyLight);
  const rim=new THREE.DirectionalLight(0xbfd8f5,.7);rim.position.set(9,5,-11);scene.add(rim);
  const pm=new THREE.PMREMGenerator(renderer);const room=new RoomEnvironment();const env=pm.fromScene(room,.04);scene.environment=env.texture;scene.environmentIntensity=.22;room.dispose();pm.dispose();return env;}
function backdrop(scene){
  // A huge inverted sphere; noticeably darker than the stone so slabs pop against it.
  const m=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,fog:false,uniforms:{},vertexShader:`varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 vP;void main(){float h=normalize(vP).y;vec3 top=vec3(.40,.44,.47),mid=vec3(.52,.55,.56),low=vec3(.34,.37,.39);vec3 c=h>0.?mix(mid,top,smoothstep(0.,.6,h)):mix(mid,low,smoothstep(0.,-.4,h));gl_FragColor=vec4(c,1.);}`});
  const sky=new THREE.Mesh(new THREE.SphereGeometry(120,32,16),m);sky.name='backdrop';scene.add(sky);
}

export class Battlefield{
  constructor(container,game,callbacks){
    this.container=container;this.game=game;this.callbacks=callbacks;this.units=new Map();this.tiles=new Map();this.effects=new AbilityEffects(this);this.animations=[];this.particles=[];this.interactive=true;this.mode='move';this.hover=null;this.clock=new THREE.Clock();this.rotation=0;this.targetRotation=0;this.zoom=1;this.pan=new THREE.Vector3();this.timeScale=1;
    this.renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});configureRenderer(this.renderer);this.renderer.setClearColor(0x8a9196);container.prepend(this.renderer.domElement);this.renderer.domElement.setAttribute('aria-label','三维六边形战场：左键选中，移动模式显示成本，攻击模式显示射程与遮挡');this.renderer.domElement.setAttribute('role','img');
    this.scene=new THREE.Scene();this.camera=new THREE.OrthographicCamera(-8,8,5,-5,.1,200);this.env=lightScene(this.scene,this.renderer);backdrop(this.scene);
    this.pipeline=new Pipeline(this.renderer,{strength:.6,threshold:.8,radius:1.25,vignette:.3});
    const ground=mesh(new THREE.PlaneGeometry(200,200),new THREE.ShadowMaterial({color:0x10161a,opacity:.34}),this.scene,0,-.42,0);ground.rotation.x=-Math.PI/2;ground.castShadow=false;
    this.boardGroup=new THREE.Group();this.scene.add(this.boardGroup);this.contactTexture=makeContactTexture();this.dustTexture=makeDustTexture();this.raycaster=new THREE.Raycaster();this.pointer=new THREE.Vector2();
    this.labels=container.querySelector('.scene-labels');this.tooltip=container.querySelector('.hover-tooltip');this.buildBoard();this.centerBoard();this.resetUnits();this.bind();this.home();this.observer=new ResizeObserver(()=>this.resize());this.observer.observe(container);this.loop();
  }
  buildBoard(){
    this.labels.querySelectorAll('.exit-label').forEach(label=>label.remove());
    const R=.887;
    const topGeo=hexGeo(R,.14,.035),underGeo=hexGeo(R*.96,.22,.02),seamGeo=(()=>{const s=hexShape(R*.985);s.holes.push(hexShape(R*.9));const g=new THREE.ShapeGeometry(s,1);g.rotateX(-Math.PI/2);return g;})(),faceGeo=(()=>{const g=new THREE.ShapeGeometry(hexShape(R*.9),1);g.rotateX(-Math.PI/2);return g;})();
    this.shaderTiles=[];
    for(const tile of this.game.tiles){const p=world(tile.q,tile.r);
      const group=new THREE.Group();group.position.copy(p);this.boardGroup.add(group);
      // Levitating slab: pale top, graphite underside, a hair of air beneath.
      // SURFACE keeps the walkable plane where effects/pieces already expect it.
      const lift=.19;
      const under=mesh(underGeo,TILE.under,group,0,lift-.2,0);under.castShadow=false;under.userData.tileKey=tile.key;
      const base=mesh(topGeo,tile.type==='water'?TILE.under:TILE.top,group,0,lift,0);base.userData.tileKey=tile.key;
      let surfaceY=SURFACE;
      if(tile.type==='wall'){
        // Fractured monolith: a tall porcelain shaft with a dark fissure core showing through.
        const h=tile.height;const shaft=mesh(hexGeo(R*.82,h,.05),TILE.wall,group,0,surfaceY,0);shaft.userData.tileKey=tile.key;
        const coreMesh=mesh(new THREE.BoxGeometry(R*.5,h*.82,R*.5),TILE.wallCore,group,0,surfaceY+h*.5,0);coreMesh.rotation.y=Math.PI/4;coreMesh.userData.tileKey=tile.key;
        const cap=mesh(hexGeo(R*.86,.08,.03),TILE.high,group,0,surfaceY+h,0);cap.userData.tileKey=tile.key;cap.rotation.y=.12;
        const crack=mesh(new THREE.BoxGeometry(.04,h*.6,.02),TILE.glow(0xffb27a),group,R*.82,surfaceY+h*.45,0);crack.material.opacity=.0;crack.castShadow=false;group.userData.crack=crack;
        surfaceY+=h+.08;
      }else if(tile.type==='cover'){
        const block=mesh(hexGeo(R*.68,tile.height,.08),TILE.cover,group,0,surfaceY,0);block.userData.tileKey=tile.key;block.rotation.y=.2;surfaceY+=tile.height;
      }else if(tile.type==='high'){
        const lifted=mesh(hexGeo(R*.9,tile.height,.04),TILE.high,group,0,surfaceY,0);lifted.userData.tileKey=tile.key;
        const edge=mesh((()=>{const s=hexShape(R*.9);s.holes.push(hexShape(R*.84));const g=new THREE.ShapeGeometry(s,1);g.rotateX(-Math.PI/2);return g;})(),TILE.glow(0xfff1dc),group,0,surfaceY+tile.height+.005,0);edge.material.opacity=.55;edge.castShadow=false;
        surfaceY+=tile.height;
      }else if(tile.type==='rubble'||tile.type==='collapse'){
        for(let i=0;i<5;i++){const s=mesh(new THREE.DodecahedronGeometry(.14+Math.random()*.14,0),TILE.rubble,group,(Math.random()-.5)*.9,surfaceY+.05+Math.random()*.1,(Math.random()-.5)*.9);s.rotation.set(Math.random()*3,Math.random()*3,Math.random()*3);s.userData.tileKey=tile.key;}
        surfaceY+=.08;
      }else if(tile.type==='water'){
        const w=mesh(faceGeo,waterMaterial(),group,0,surfaceY-.05,0);w.castShadow=false;w.receiveShadow=false;w.userData.tileKey=tile.key;this.shaderTiles.push(w);surfaceY-=.05;
      }else if(tile.type==='darkness'){
        const pit=mesh(hexGeo(R*.9,.06,.02),TILE.dark,group,0,surfaceY-.02,0);pit.userData.tileKey=tile.key;
        for(let i=0;i<2;i++){const h=mesh(new THREE.PlaneGeometry(1.9,1.9),darkHaze(),group,0,surfaceY+.25+i*.3,0);h.rotation.x=-Math.PI/2;h.rotation.z=i*1.2;h.castShadow=false;h.receiveShadow=false;this.shaderTiles.push(h);}
      }else if(tile.type==='danger'||tile.type==='fire'){
        const f=mesh(faceGeo,TILE.glow(0xff8a5a),group,0,surfaceY+.006,0);f.material.opacity=.25;f.castShadow=false;
      }
      // Tactical seam + face: all state is drawn here (not by recolouring stone).
      const seam=mesh(seamGeo,TILE.seam(),group,0,surfaceY+.012,0);seam.castShadow=false;seam.receiveShadow=false;seam.renderOrder=2;
      // A hairline graphite gap between slabs keeps the grid legible at any zoom.
      const gap=mesh(seamGeo,new THREE.MeshBasicMaterial({color:0x3a4146,transparent:true,opacity:.32,depthWrite:false}),group,0,surfaceY+.008,0);gap.castShadow=false;gap.receiveShadow=false;gap.scale.setScalar(1.015);
      const face=mesh(faceGeo,TILE.glow(0x729aac),group,0,surfaceY+.01,0);face.castShadow=false;face.receiveShadow=false;face.userData.tileKey=tile.key;face.renderOrder=1;
      const hatchGeometry=new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-.38,surfaceY+.02,-.30),new THREE.Vector3(.30,surfaceY+.02,.38),new THREE.Vector3(-.30,surfaceY+.02,-.55),new THREE.Vector3(.55,surfaceY+.02,.30)]);
      const hatch=new THREE.LineSegments(hatchGeometry,new THREE.LineBasicMaterial({color:0x8f979b,transparent:true,opacity:.6}));hatch.visible=false;group.add(hatch);
      let exitLabel=null;
      if(tile.isExit){
        const ring=mesh(new THREE.RingGeometry(R*.6,R*.7,6),TILE.glow(0xffc46b),group,0,surfaceY+.015,0);ring.rotation.x=-Math.PI/2;ring.material.opacity=.8;ring.castShadow=false;group.userData.exitRing=ring;
        exitLabel=document.createElement('div');exitLabel.className='exit-label';exitLabel.innerHTML=icon('retreat')+'<span>撤离点</span>';exitLabel.title='到达此格后，消耗主行动撤离';this.labels.append(exitLabel);
      }
      const moveDot=mesh(new THREE.CircleGeometry(.09,20),TILE.glow(0x4b6f84),group,0,surfaceY+.02,0);moveDot.rotation.x=-Math.PI/2;moveDot.castShadow=false;moveDot.visible=false;moveDot.material.opacity=.9;
      const aimPoints=[];for(const [dx,dz]of [[1,0],[-1,0],[0,1],[0,-1]])aimPoints.push(new THREE.Vector3(dx*.36,surfaceY+.03,dz*.36),new THREE.Vector3(dx*.63,surfaceY+.03,dz*.63));
      const crosshair=new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(aimPoints),new THREE.LineBasicMaterial({color:0xff6a3d,depthTest:false,toneMapped:false}));crosshair.renderOrder=4;crosshair.visible=false;group.add(crosshair);
      // Height is the walkable surface offset used by pieces and effects.
      this.tiles.set(tile.key,{...tile,height:surfaceY-SURFACE,group,base,colour:0xf2f1ec,highlight:face,line:seam,hatch,moveDot,crosshair,exitLabel,surfaceY});
    }
    // Hero ring, beacon, hover ring — all luminous so bloom lifts them.
    const heroRing=new THREE.Mesh(new THREE.RingGeometry(.5,.54,64),TILE.glow(0xffa26b));heroRing.material.opacity=1;heroRing.rotation.x=-Math.PI/2;heroRing.position.y=SURFACE+.02;this.boardGroup.add(heroRing);this.heroRing=heroRing;
    const beacon=new THREE.Group();beacon.visible=false;this.boardGroup.add(beacon);this.beacon=beacon;
    const halo=new THREE.Mesh(new THREE.RingGeometry(.58,.66,64),TILE.glow(0xff9a5c));halo.material.opacity=.9;halo.rotation.x=-Math.PI/2;halo.name='halo';beacon.add(halo);
    const column=new THREE.Mesh(new THREE.CylinderGeometry(.04,.34,3.2,20,1,true),TILE.glow(0xffc08a));column.material.opacity=.09;column.position.y=1.6;column.name='column';beacon.add(column);
    const hoverRing=new THREE.Mesh(new THREE.RingGeometry(.78,.84,6),TILE.glow(0x4b6f84));hoverRing.rotation.x=-Math.PI/2;hoverRing.rotation.z=Math.PI/6;this.boardGroup.add(hoverRing);this.hoverRing=hoverRing;
    this.pathGroup=new THREE.Group();this.boardGroup.add(this.pathGroup);
    this.buildDust();
  }
  buildDust(){
    // Slow drifting motes catch the key light and the bloom; they sell "air" above the slabs.
    if(this.ambientDust){this.boardGroup.remove(this.ambientDust);this.ambientDust.geometry.dispose();this.ambientDust.material.dispose();}
    const pts=[...this.tiles.values()].map(t=>t.group.position);if(!pts.length)return;
    const minX=Math.min(...pts.map(p=>p.x))-2,maxX=Math.max(...pts.map(p=>p.x))+2,minZ=Math.min(...pts.map(p=>p.z))-2,maxZ=Math.max(...pts.map(p=>p.z))+2;
    const N=90,pos=new Float32Array(N*3),seed=new Float32Array(N);
    for(let i=0;i<N;i++){pos[i*3]=minX+Math.random()*(maxX-minX);pos[i*3+1]=.6+Math.random()*3;pos[i*3+2]=minZ+Math.random()*(maxZ-minZ);seed[i]=Math.random()*100;}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('seed',new THREE.Float32BufferAttribute(seed,1));
    // Motes are warm, small and sparse: a hint of air, never a veil over the stone.
    const m=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:{time:{value:0},map:{value:this.dustTexture},pr:{value:this.renderer.getPixelRatio()}},
      vertexShader:`attribute float seed;uniform float time,pr;varying float vA;void main(){vec3 p=position;p.x+=sin(time*.15+seed)*.6;p.z+=cos(time*.11+seed*1.3)*.6;p.y+=sin(time*.2+seed*.7)*.25;vA=.12+.16*max(0.,sin(time*.8+seed*3.));vec4 mv=modelViewMatrix*vec4(p,1.);gl_PointSize=(1.6+mod(seed,2.))*pr;gl_Position=projectionMatrix*mv;}`,
      fragmentShader:`uniform sampler2D map;varying float vA;void main(){vec4 t=texture2D(map,gl_PointCoord);gl_FragColor=vec4(vec3(1.,.86,.66),t.a*vA);}`});
    this.ambientDust=new THREE.Points(g,m);this.ambientDust.frustumCulled=false;this.boardGroup.add(this.ambientDust);
  }
  centerBoard(){
    const pts=[...this.tiles.values()].map(t=>t.group.position);
    if(pts.length)this.boardGroup.position.set(-(Math.min(...pts.map(p=>p.x))+Math.max(...pts.map(p=>p.x)))/2,0,-(Math.min(...pts.map(p=>p.z))+Math.max(...pts.map(p=>p.z)))/2);
    const light=this.scene.getObjectByName('sculpture-key');
    if(light&&pts.length){
      const extent=Math.max(6,...pts.map(p=>Math.hypot(p.x+this.boardGroup.position.x,p.z+this.boardGroup.position.z)+2.5));
      Object.assign(light.shadow.camera,{left:-extent,right:extent,top:extent,bottom:-extent});light.shadow.camera.updateProjectionMatrix();
    }
  }
  syncUnits(){
    const all=[this.game.hero,...this.game.enemies].filter(u=>!u.removed);
    if(all.map(u=>u.id+JSON.stringify([u.source?.visual,u.source?.side,u.source?.own])).sort().join('|')!==[...this.units.values()].map(e=>e.unit.id+JSON.stringify([e.unit.source?.visual,e.unit.source?.side,e.unit.source?.own])).sort().join('|')){this.resetUnits();return;}
    for(const u of all){const entry=this.units.get(u.id);entry.unit=u;const p=world(u.q,u.r);if(!entry.group.userData.animating){entry.group.position.set(p.x,UNIT_Y+(this.tiles.get(key(u.q,u.r))?.height||0),p.z);}entry.group.visible=true;if(u.hp>0){entry.group.scale.set(1,1,1);entry.group.userData.collapsed=false;}else if(!entry.group.userData.collapsed)this.collapse(u.id);entry.label.querySelector('.unit-name').textContent=u.name+(u.hp<=0?' · 失能':'');const rank=entry.label.querySelector('.monster-rank');rank.textContent=monsterRank(u);rank.hidden=!rank.textContent;}
    this.updateHighlights();
  }
  rebuildBoard(){
    for(const {group,label}of this.units.values()){this.boardGroup.remove(group);label.remove();}
    this.units.clear();this.effects.clear();this.ambientDust=null;this.shaderTiles=[];this.boardGroup.clear();this.tiles.clear();this.buildBoard();this.centerBoard();this.resetUnits();this.resize();
  }
  resetUnits(){
    for(const {group,label}of this.units.values()){this.boardGroup.remove(group);label.remove();}
    this.units.clear();
    for(const u of [this.game.hero,...this.game.enemies].filter(u=>!u.removed)){
      const group=createPiece(u.source?.visual,affiliation(u.source||{},this.game.hero.source?.side).style),p=world(u.q,u.r);group.position.set(p.x,UNIT_Y+(this.tiles.get(key(u.q,u.r))?.height||0),p.z);this.boardGroup.add(group);if(u.hp<=0){group.scale.set(1,.22,1);group.userData.collapsed=true;}
      group.traverse(c=>{if(c.isMesh)c.userData.unitId=u.id;});
      const shadow=mesh(new THREE.PlaneGeometry(1.7,1.7),new THREE.MeshBasicMaterial({map:this.contactTexture,transparent:true,depthWrite:false}),group,0,-.028,0);shadow.rotation.x=-Math.PI/2;shadow.castShadow=false;shadow.receiveShadow=false;
      const relation=affiliation(u.source||{},this.game.hero.source?.side);const label=document.createElement('div');label.className=`unit-label ${relation.style}`;label.dataset.unit=u.id;label.innerHTML='<div class="unit-heading"><span class="unit-side"></span><div class="unit-name"></div><div class="monster-rank" hidden></div></div><div class="unit-mini-hp"></div><div class="unit-statuses"></div>';label.querySelector('.unit-side').textContent=relation.mark;label.title=unitIdentity(u.source||{});label.querySelector('.unit-name').textContent=u.name;const rank=label.querySelector('.monster-rank');rank.textContent=monsterRank(u);rank.hidden=!rank.textContent;paintHealth(label.querySelector('.unit-mini-hp'),u.hp,u.maxHp);this.labels.append(label);
      this.units.set(u.id,{group,label,unit:u});
    }
    this.updateHighlights();
  }
  bind(){
    const c=this.renderer.domElement;
    c.addEventListener('pointerdown',e=>{this.down={x:e.clientX,y:e.clientY,button:e.button,rotation:this.targetRotation};if(e.button===2){this.down.pan=this.pan.clone();c.setPointerCapture(e.pointerId);} this.callbacks.view?.();});
    c.addEventListener('pointermove',e=>{if(this.down?.button===2){this.pan.x=this.down.pan.x-(e.clientX-this.down.x)*.02;this.pan.z=this.down.pan.z-(e.clientY-this.down.y)*.02;this.callbacks.view?.();return;}this.pick(e);});
    c.addEventListener('pointerup',e=>{const d=this.down;this.down=null;if(!d||d.button!==0||Math.hypot(e.clientX-d.x,e.clientY-d.y)>8)return;const hit=this.pick(e);if(hit&&this.interactive)this.callbacks.click(hit,e.pointerType);});
    c.addEventListener('pointerleave',()=>{if(!this.keepPreview)this.clearHover();if(this.down?.button!==2)this.down=null;});
    c.addEventListener('contextmenu',e=>e.preventDefault());
    c.addEventListener('wheel',e=>{e.preventDefault();this.zoomBy(-e.deltaY*.0006);},{passive:false});
    c.addEventListener('pointercancel',()=>{this.down=null;this.clearHover();});
  }
  resize(){const w=this.container.clientWidth,h=this.container.clientHeight;if(!w||!h)return;this.renderer.setSize(w,h,false);this.pipeline.setSize(w,h);const aspect=w/h;const pts=[...this.tiles.values()].map(t=>t.group.position);let span=pts.length?Math.max(...pts.map(p=>Math.hypot(p.x+this.boardGroup.position.x,p.z+this.boardGroup.position.z)))+1:5.6;let half=Math.max(5.3,span*.64);if(aspect<1)half/=Math.sqrt(aspect);this.camera.left=-half*aspect/this.zoom;this.camera.right=half*aspect/this.zoom;this.camera.top=half/this.zoom;this.camera.bottom=-half/this.zoom;this.camera.updateProjectionMatrix();}
  zoomBy(amount){this.zoom=THREE.MathUtils.clamp(this.zoom+amount,.5,2.2);this.resize();this.callbacks.view?.();}
  home(){this.targetRotation=0;this.zoom=1;const ground=[...this.tiles.values()].filter(t=>!t.blocked).map(t=>t.group.position);this.pan=new THREE.Vector3();if(ground.length){this.pan.set((Math.min(...ground.map(p=>p.x))+Math.max(...ground.map(p=>p.x)))/2,0,(Math.min(...ground.map(p=>p.z))+Math.max(...ground.map(p=>p.z)))/2).add(this.boardGroup.position);}this.resize();}
  setMode(mode,interactive=true){this.mode=mode;this.interactive=interactive;this.clearHover();this.updateHighlights();}
  updateHighlights(){
    // The seam (hex outline) and face (filled hex) are luminous additive layers.
    // Colour vocabulary: azure = movement, ember = attack/ability, grey = blocked.
    const moves=this.mode==='move'&&this.interactive?this.game.moves:new Map(),targets=this.mode==='attack'&&this.interactive?this.game.targets:[];
    const targetKeys=new Set(targets.map(e=>key(e.q,e.r)));
    const AZ=0x5fb0ff,AZ_MAIN=0xffa65c,EMBER=0xff6a3d,EMBER_SOFT=0xffb08a,GREY=0xaeb6ba,MIST=0x7c8794,FIRE=0xff7a3d,GRENADE=0x3a4248;
    for(const[k,t]of this.tiles){const possible=moves.has(k),target=targetKeys.has(k),hover=this.hover?.key===k,range=this.mode==='attack'?this.game.attackArea?.[k]:null,aiming=this.mode.startsWith('ability:')||this.mode.startsWith('throw:'),ability=aiming?this.game.abilityArea?.[k]:null,main=possible&&this.game.movementCosts?.[k]?.use_main;
      const unseen=this.game.visibleTiles&&!this.game.visibleTiles.has(k);
      // Fog of war: dim the stone itself; everything else rides on the seam.
      if(t.base.material===TILE.top||t.base.material===TILE.dimTop){t.base.material=unseen?TILE.dimTop:TILE.top;}
      const abilityColor=ability?.kind==='mist'?MIST:ability?.kind==='fire'?FIRE:ability?.kind==='grenade'?GRENADE:EMBER;
      const seamColor=ability?abilityColor:target?EMBER:range?(range.blocked?GREY:EMBER_SOFT):possible?(main?AZ_MAIN:AZ):0;
      const seamOpacity=ability?(ability.affected?1:.45):target?1:range?(range.blocked?.25:range.range_penalty?.45:.7):possible?(hover?1:.8):0;
      const faceOpacity=ability?(ability.affected?.45:hover?.3:.1):target?(hover?.55:.35):range?(range.blocked?.06:range.range_penalty?.1:.18):possible?(hover?.4:.22):0;
      t.line.material.color.setHex(seamColor||0x729aac);t.line.material.opacity=seamOpacity;
      t.highlight.material.color.setHex(seamColor||0x729aac);t.highlight.material.opacity=faceOpacity;
      t.hatch.visible=!!range?.blocked;
      t.moveDot.visible=possible;t.moveDot.material.color.setHex(main?AZ_MAIN:AZ);
      t.crosshair.visible=target||!!(ability?.affected&&ability.kind==='line');
      if(t.group.userData.crack)t.group.userData.crack.material.opacity=unseen?0:.0;
    }
    const p=world(this.game.hero.q,this.game.hero.r);if(!this.movingHero){this.heroRing.position.x=p.x;this.heroRing.position.z=p.z;this.heroRing.position.y=SURFACE+.02+(this.tiles.get(key(this.game.hero.q,this.game.hero.r))?.height||0);}
    const active=[this.game.hero,...this.game.enemies].find(u=>u.active&&!u.removed&&u.hp>0);
    this.beacon.visible=!!active;if(active){const ap=world(active.q,active.r);this.beacon.position.set(ap.x,SURFACE+.03+(this.tiles.get(key(active.q,active.r))?.height||0),ap.z);}
    const hoverTile=this.hover&&this.tiles.get(this.hover.key);this.hoverRing.material.opacity=hoverTile&&!hoverTile.blocked?.9:0;if(hoverTile){this.hoverRing.position.copy(hoverTile.group.position);this.hoverRing.position.y=hoverTile.surfaceY+.03;this.hoverRing.material.color.setHex(this.mode==='attack'||this.mode.startsWith('ability:')||this.mode.startsWith('throw:')?0xff7a4a:0x6fa3c2);}
    const abilityTargets=this.mode.startsWith('ability:')?this.game.abilityTargets||new Set():new Set();
    for(const {unit,label,group}of this.units.values()){label.style.opacity=unit.hp>0?'1':'.6';label.classList.toggle('ability-target',abilityTargets.has(unit.id));if(unit.hp<=0&&!group.userData.dying&&!group.userData.collapsed)this.collapse(unit.id);paintHealth(label.querySelector('.unit-mini-hp'),unit.hp,unit.maxHp);const status=label.querySelector('.unit-statuses');if(status){const content=statuses(unit.source||{});if(status.dataset.content!==content){status.innerHTML=content;status.dataset.content=content;}}
      // Plinth glow brightens for the active unit and for ability targets.
      const glow=group.getObjectByName('plinth-glow');if(glow){glow.material.opacity=unit.active?1:abilityTargets.has(unit.id)?.95:.55;}}
  }
  pick(event){
    if(!this.interactive){this.clearHover();return null;}const r=this.renderer.domElement.getBoundingClientRect();this.pointer.set(((event.clientX-r.left)/r.width)*2-1,-((event.clientY-r.top)/r.height)*2+1);this.raycaster.setFromCamera(this.pointer,this.camera);
    const hits=this.raycaster.intersectObjects(this.boardGroup.children.filter(o=>!o.isPoints),true).filter(h=>h.object.visible&&(h.object.userData.unitId||h.object.userData.tileKey));
    const h=hits.find(h=>{let o=h.object;while(o){if(!o.visible)return false;o=o.parent;}return true;});
    if(!h){this.clearHover();return null;}let unit=h.object.userData.unitId?this.units.get(h.object.userData.unitId)?.unit:null;
    const k=unit?key(unit.q,unit.r):h.object.userData.tileKey;const tile=this.tiles.get(k);if(!tile)return null;
    if(!unit)unit=[this.game.hero,...this.game.alive].find(u=>key(u.q,u.r)===k);
    const hit={key:k,unit:unit?.id,tile};
    if(this.hover?.key!==k){this.hover=hit;this.updateHighlights();this.showPath(k);this.callbacks.hover?.(hit);}
    let text='';if(tile.blocked)text='障碍物 · 不可通行';else if(unit)text=unit.name+' · '+(unit.hpKnown?`${unit.hp} / ${unit.maxHp} HP`:'生命情报未公开');else if(this.mode==='move'&&this.game.moves.has(k))text=`移动至此 · ${this.game.moves.get(k).length} 格`;
    text=this.callbacks.describe?.(hit)??text;this.tooltip.textContent=text;this.tooltip.hidden=!text;this.tooltip.style.left=`${Math.max(Math.min(160,r.width/2),Math.min(r.width-Math.min(160,r.width/2),event.clientX-r.left))}px`;this.tooltip.style.top=`${Math.max(64,event.clientY-r.top-18)}px`;cSet(this.renderer.domElement,this.mode==='move'&&this.game.moves.has(k)||unit);return hit;
  }
  clearHover(){this.hover=null;this.tooltip.hidden=true;this.renderer.domElement.style.cursor='default';this.clearPath();this.updateHighlights();this.callbacks.hover?.(null);}
  clearPath(){for(const o of [...this.pathGroup.children]){this.pathGroup.remove(o);o.geometry.dispose();o.material.dispose();}}
  showPath(k){
    this.clearPath();if(this.mode!=='move')return;const path=this.game.moves.get(k);if(!path)return;
    const points=[this.game.hero,...path].map(t=>{const p=world(t.q,t.r);p.y=SURFACE+.08+(this.tiles.get(key(t.q,t.r))?.height||0);return p;});
    const route=this.game.movementCosts?.[k],color=route?.use_main?0xb85c25:0x365e77;
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i],axis=b.clone().sub(a).normalize();
      const unknown=this.game.visibleTiles&&!this.game.visibleTiles.has(key(path[i-1].q,path[i-1].r));
      const segments=unknown?[[0,.25],[.4,.65],[.8,1]]:[[0,1]];
      for(const [start,end]of segments){const line=mesh(new THREE.TubeGeometry(new THREE.LineCurve3(a.clone().lerp(b,start),a.clone().lerp(b,end)),1,.035,5,false),new THREE.MeshBasicMaterial({color,depthWrite:false,transparent:unknown,opacity:unknown?.65:1}),this.pathGroup);line.castShadow=false;}
      const arrow=mesh(new THREE.ConeGeometry(.13,.32,3),new THREE.MeshBasicMaterial({color,depthWrite:false}),this.pathGroup);arrow.position.copy(a).lerp(b,.7);arrow.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),axis);arrow.castShadow=false;
    }
    const end=points.at(-1),ring=mesh(new THREE.RingGeometry(.28,.36,32),new THREE.MeshBasicMaterial({color,side:THREE.DoubleSide,depthWrite:false}),this.pathGroup,end.x,end.y+.01,end.z);ring.rotation.x=-Math.PI/2;ring.castShadow=false;
  }
  tween(duration,update){return new Promise(resolve=>{this.animations.push({start:performance.now(),duration,update,resolve});});}
  /** Stereo position of a unit (-1..1) for spatialised one-shots. */
  panOf(id){const e=this.units.get(id);if(!e)return 0;const p=this.projectUnit(id),b=this.renderer.domElement.getBoundingClientRect();return THREE.MathUtils.clamp(((p.x-b.left)/b.width-.5)*1.6,-.9,.9);}
  async move(id,path,hazards=[]){const entry=this.units.get(id);if(!entry||!path.length)return;this.clearHover();if(id===this.game.hero.id)this.movingHero=true;
    const yaw=entry.group.rotation.y;sfx.play('hover.whoosh',{pan:this.panOf(id)});
    for(const [i,tile] of path.entries()){const from=entry.group.position.clone(),to=world(tile.q,tile.r);to.y=UNIT_Y+(this.tiles.get(key(tile.q,tile.r))?.height||0);
      const facing=Math.atan2(to.x-from.x,to.z-from.z);
      await this.tween(230,t=>{const k=ease(t);entry.group.position.lerpVectors(from,to,k);entry.group.position.y+=Math.sin(Math.PI*t)*.16;const squash=Math.sin(Math.PI*t);entry.group.scale.set(1-squash*.05,1+squash*.09,1-squash*.05);entry.group.rotation.y=yaw+Math.sin(facing-yaw)*.18*Math.sin(Math.PI*t);if(id===this.game.hero.id){this.heroRing.position.x=entry.group.position.x;this.heroRing.position.z=entry.group.position.z;}});
      entry.group.scale.set(1,1,1);entry.group.rotation.y=yaw;this.dust(entry.group.position,i===path.length-1?6:3,false);
      sfx.play(i===path.length-1?'land':'step',{pan:this.panOf(id),intensity:i===path.length-1?1:.8});
      if(i===path.length-1)this.ring(entry.group.position,0x8a949b,.35);
      await this.environmentDamage(hazards.filter(h=>h.phase==='enter'&&h.position?.[0]===tile.q&&h.position?.[1]===tile.r));}
    this.movingHero=false;this.updateHighlights();
  }
  playAbility(event){return this.effects.play(event);}
  async environmentDamage(hits=[]){
    const visible=hits.filter(h=>this.units.has(h.target));if(!visible.length)return;
    for(const h of visible){this.impact(h.target);this.float(h.target,'−'+h.damage,'fire-damage',h.phase==='enter'?'闯入火区':'持续灼烧');sfx.play('fire.tick',{pan:this.panOf(h.target)});}
    await this.tween(this.effects.reduced?80:420,()=>{});
  }
  setZones(zones){this.effects.sync(zones);}
  async strike(fromId,toId,critical=false){const attacker=this.units.get(fromId),target=this.units.get(toId);if(!attacker||!target)return;const sword=attacker.group.getObjectByName('held-weapon'),rest=sword?.rotation.z||0;const from=this.projectUnit(fromId),to=this.projectUnit(toId),side=Math.sign(to.x-from.x)||1;
    // Lunge: the attacker closes a third of the gap, strikes, then settles back.
    const base=attacker.group.position.clone(),dir=target.group.position.clone().sub(base).setY(0).normalize();
    sfx.play('swing',{pan:this.panOf(fromId)});
    await this.tween(140,t=>{const k=ease(t);attacker.group.position.copy(base).addScaledVector(dir,k*.34);attacker.group.rotation.x=-k*.12;});
    const slash=new THREE.Group(),at=target.group.position.clone();slash.name='contact-slash';slash.userData={attackerId:fromId,targetId:toId};slash.position.set(at.x,at.y+.98,at.z);slash.rotation.y=Math.atan2(this.camera.position.x,this.camera.position.z);slash.scale.setScalar(.72);this.boardGroup.add(slash);
    const curve=new THREE.CatmullRomCurve3([new THREE.Vector3(-.39,-.22,0),new THREE.Vector3(-.29,.14,0),new THREE.Vector3(-.04,.29,0),new THREE.Vector3(.24,.25,0),new THREE.Vector3(.39,.04,0)]);
    const arc=mesh(new THREE.TubeGeometry(curve,24,.030,6,false),new THREE.MeshBasicMaterial({color:critical?0xf2a052:ACCENT,transparent:true,opacity:.95,depthWrite:false}),slash);arc.castShadow=false;
    const echo=mesh(new THREE.TubeGeometry(curve,24,.012,4,false),new THREE.MeshBasicMaterial({color:0xffd5a1,transparent:true,opacity:.92,depthWrite:false}),slash,0,.025,.015);echo.castShadow=false;
    this.impact(toId,critical);
    await this.tween(250,t=>{if(sword)sword.rotation.z=rest-Math.sin(Math.PI*t)*side*1.05;slash.scale.setScalar(.74+.27*Math.sin(Math.PI*t));slash.position.y=at.y+.93+.07*Math.sin(Math.PI*t);arc.material.opacity=.95*(1-t);echo.material.opacity=.9*(1-t);attacker.group.position.copy(base).addScaledVector(dir,(1-ease(t))*.34);attacker.group.rotation.x=-(1-t)*.12;});
    if(sword)sword.rotation.z=rest;attacker.group.position.copy(base);attacker.group.rotation.x=0;this.boardGroup.remove(slash);slash.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose();}});
  }
  impact(id,critical=false){const e=this.units.get(id);if(!e)return;this.dust(e.group.position,critical?25:12,true);this.ring(e.group.position,ACCENT);
    sfx.play(critical?'crit':'hit',{pan:this.panOf(id),intensity:critical?1.2:1});
    const sparks=this.effects.fx;sparks.sparks(e.group.position.clone().setY(e.group.position.y+.9),critical?0xffc46b:ACCENT,critical?26:12,critical?650:420,critical?4:2.6,7,critical?.055:.04);
    if(critical){sparks.flash('#fff1e4',.35,160);sparks.shake(.22,380);sparks.hitstop(70);}else sparks.shake(.07,180);
    // Flinch: lean away from the camera-facing hit, then settle.
    const base=e.group.position.clone(),rot=e.group.rotation.z;this.tween(260,t=>{const k=Math.sin(Math.PI*t);e.group.position.copy(base).add(new THREE.Vector3(0,k*.05,0));e.group.rotation.z=rot+k*.09;}).then(()=>{e.group.position.copy(base);e.group.rotation.z=rot;});
    const old=[];e.group.traverse(o=>{if(o.isMesh&&o.material.emissive){old.push([o,o.material]);o.material=o.material.clone();o.material.emissive.setHex(critical?0xffd08a:0xff7842);o.material.emissiveIntensity=critical?.6:.32;}});this.tween(320,t=>{for(const[o]of old)o.material.emissiveIntensity=(1-t)*(critical?.6:.32);}).then(()=>{for(const[o,m]of old){o.material.dispose();o.material=m;}});}
  dust(position,count=8,hit=false){for(let i=0;i<count;i++){const m=mesh(new THREE.TetrahedronGeometry(hit?.035+Math.random()*.045:.018),mat(hit&&i%4===0?ACCENT:0xe0e1d6),this.boardGroup,position.x,position.y+(hit?.7:.04),position.z);const a=Math.random()*Math.PI*2,s=.5+Math.random()*1.3;this.particles.push({mesh:m,velocity:new THREE.Vector3(Math.cos(a)*s,1.1+Math.random()*1.4,Math.sin(a)*s),life:.65+Math.random()*.35,maxLife:1});}}
  ring(position,color=GREEN,size=1){const m=mesh(new THREE.RingGeometry(.30*size,.32*size,64),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.8,side:THREE.DoubleSide,depthWrite:false,toneMapped:false}),this.boardGroup,position.x,position.y+.02,position.z);m.rotation.x=-Math.PI/2;m.castShadow=false;this.tween(650,t=>{m.scale.setScalar(1+t*2.2);m.material.opacity=(1-t)*.65;}).then(()=>{this.boardGroup.remove(m);m.geometry.dispose();m.material.dispose();});}
  guard(){const p=this.units.get('hero').group.position;this.ring(p,GREEN);this.ring(p,0xd5dfc3);}
  async removeUnit(id){const e=this.units.get(id);if(!e)return;e.group.userData.dying=true;this.dust(e.group.position,22);this.effects.fx.debris(e.group.position.clone(),14,900);e.label.style.opacity='0';const y0=e.group.position.y;await this.tween(480,t=>{e.group.scale.setScalar(1-ease(t)*.92);e.group.position.y=y0-t*.18;e.group.rotation.y+=.04;});e.group.visible=false;e.group.userData.dying=false;}
  async collapse(id){
    // Incapacitation: a short topple with debris instead of an instant height snap.
    const e=this.units.get(id);if(!e||e.group.userData.collapsed)return;e.group.userData.collapsed=true;const fx=this.effects.fx;fx.shake(.12,300);fx.debris(e.group.position.clone(),10,800);sfx.play('collapse',{pan:this.panOf(id)});
    await this.tween(420,t=>{const k=ease(t);e.group.scale.set(1+k*.12,1-k*.78,1+k*.12);e.group.rotation.z=k*.22;});e.group.scale.set(1,.22,1);e.group.rotation.z=0;
  }
  float(id,text,cls='',subtitle=''){const e=this.units.get(id);if(!e)return;const p=e.group.position.clone();p.y+=1.6;p.applyMatrix4(this.boardGroup.matrixWorld);const pt=p.project(this.camera),el=document.createElement('div');const value=Number(String(text).replace(/[^\d]/g,''))||0;const size=cls.includes('crit')?'crit':value>=10?'big':'';el.className=`float-number ${cls} ${size}`;el.style.left=`${(pt.x*.5+.5)*this.container.clientWidth+(Math.random()*24-12)}px`;el.style.top=`${(-pt.y*.5+.5)*this.container.clientHeight}px`;el.innerHTML=`${subtitle?`<small>${subtitle}</small>`:''}<b>${text}</b>`;this.labels.append(el);setTimeout(()=>el.remove(),1600);}
  projectUnit(id){const e=this.units.get(id),p=e.group.position.clone();p.y+=.8;p.applyMatrix4(this.boardGroup.matrixWorld);p.project(this.camera);const b=this.renderer.domElement.getBoundingClientRect();return{x:b.left+(p.x*.5+.5)*b.width,y:b.top+(-p.y*.5+.5)*b.height};}
  projectTile(k){const t=this.tiles.get(k),p=t.group.position.clone();p.y=.35;p.applyMatrix4(this.boardGroup.matrixWorld);p.project(this.camera);const b=this.renderer.domElement.getBoundingClientRect();return{x:b.left+(p.x*.5+.5)*b.width,y:b.top+(-p.y*.5+.5)*b.height};}
  async shoot(fromId,toId,hit=true,rounds=1){const a=this.units.get(fromId),b=this.units.get(toId);if(!a||!b)return;const from=a.group.position.clone().add(new THREE.Vector3(0,.95,0)),to=b.group.position.clone().add(new THREE.Vector3(0,.8,0));const dir=to.clone().sub(from).normalize();const muzzle=from.clone().addScaledVector(dir,.45);
    const shots=Math.min(6,Math.max(1,rounds));const fx=this.effects.fx;const weapon=a.unit?.source?.equipment?.kind||(a.unit?.source?.visual?.model==='sniper'?'sniper':'rifle');const shotSound=weapon==='pistol'?'shot.pistol':a.unit?.source?.visual?.model==='sniper'||a.unit?.source?.equipment?.firearm?.action==='bolt'?'shot.sniper':'shot.rifle';
    for(let i=0;i<shots;i++){
      const target=to.clone();if(!hit||i>0&&Math.random()<.35){target.x+=(Math.random()-.5)*.9;target.y+=(Math.random()-.5)*.5;target.z+=(Math.random()-.5)*.9;}
      sfx.play(shotSound,{pan:this.panOf(fromId),intensity:shots>1?.85:1});
      // Muzzle flash
      const flash=mesh(new THREE.SphereGeometry(.13,10,8),new THREE.MeshBasicMaterial({color:0xffd27a,transparent:true,opacity:.95,depthWrite:false,blending:THREE.AdditiveBlending}),this.boardGroup,muzzle.x,muzzle.y,muzzle.z);flash.castShadow=false;
      // Tracer: a short bright segment that travels along the line.
      const length=from.distanceTo(target),tracer=mesh(new THREE.CylinderGeometry(.018,.018,Math.min(.9,length*.45),5),new THREE.MeshBasicMaterial({color:0xffe9bd,transparent:true,opacity:1,depthWrite:false,blending:THREE.AdditiveBlending}),this.boardGroup);tracer.castShadow=false;tracer.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),dir);
      const recoilBase=a.group.position.clone();
      await this.tween(shots>1?95:150,t=>{flash.material.opacity=.95*(1-t*2);flash.scale.setScalar(1+t*1.5);tracer.position.copy(from).lerp(target,Math.min(1,t*1.15));tracer.material.opacity=1-t*t;a.group.position.copy(recoilBase).addScaledVector(dir,-Math.sin(Math.PI*t)*.06);});
      a.group.position.copy(recoilBase);this.boardGroup.remove(flash,tracer);flash.geometry.dispose();flash.material.dispose();tracer.geometry.dispose();tracer.material.dispose();
      if(hit&&(i===0||Math.random()<.65))fx.sparks(target,0xffc46b,6,380,2.2,6,.03);else if(!hit){fx.sparks(target,0xc9ced0,4,320,1.6,6,.025);sfx.play('ricochet',{pan:this.panOf(toId)});}
    }
    if(hit)this.impact(toId);else await this.evade(toId);}
  async evade(id){const e=this.units.get(id);if(!e)return;const start=e.group.rotation.z,base=e.group.position.clone();const side=Math.random()<.5?-1:1;this.effects.fx.ghost(id,0x9fb4c2,420,new THREE.Vector3(0,0,0));sfx.play('evade',{pan:this.panOf(id)});await this.tween(300,t=>{const k=Math.sin(t*Math.PI);e.group.rotation.z=start+k*.20*side;e.group.position.copy(base).add(new THREE.Vector3(k*.28*side,k*.08,0));});e.group.rotation.z=start;e.group.position.copy(base);}
  loop(){this.raf=requestAnimationFrame(()=>this.loop());const raw=Math.min(this.clock.getDelta(),.05),delta=raw*(this.timeScale??1),now=performance.now();this.rotation+=(this.targetRotation-this.rotation)*.12;this.camera.position.set(Math.sin(.54+this.rotation)*17,17,Math.cos(.54+this.rotation)*17);this.camera.position.add(this.pan);
    if(this.shake){const k=1-Math.min(1,(now-this.shake.start)/this.shake.ms);if(k<=0)this.shake=null;else{const a=this.shake.amp*k*k;this.camera.position.x+=(Math.random()-.5)*a*2;this.camera.position.y+=(Math.random()-.5)*a;this.camera.position.z+=(Math.random()-.5)*a*2;}}
    this.camera.lookAt(this.pan.x,.15,this.pan.z);
    if(this.beacon.visible){const t=now/1000;const halo=this.beacon.getObjectByName('halo'),column=this.beacon.getObjectByName('column');halo.scale.setScalar(1+Math.sin(t*2.4)*.06);halo.material.opacity=.7+Math.sin(t*2.4)*.25;halo.rotation.z=t*.3;column.material.opacity=.07+Math.sin(t*3.1)*.03;column.rotation.y=t*.5;}
    this.hoverRing.rotation.z+=raw*.6;
    // Idle life: pieces hover and their cores breathe; shader tiles animate; dust drifts.
    const seconds=now/1000;for(const e of this.units.values())if(e.group.visible&&!e.group.userData.collapsed)e.group.userData.idle?.(seconds);
    for(const m of this.shaderTiles||[])m.material.uniforms.time.value=seconds;
    if(this.ambientDust)this.ambientDust.material.uniforms.time.value=seconds;
    for(const t of this.tiles.values())if(t.group.userData.exitRing){t.group.userData.exitRing.rotation.z=seconds*.6;t.group.userData.exitRing.material.opacity=.6+Math.sin(seconds*2)*.3;}
    for(const a of [...this.animations]){const t=Math.min((now-a.start)/a.duration,1);a.update(t);if(t===1){this.animations.splice(this.animations.indexOf(a),1);a.resolve();}}
    for(const p of [...this.particles]){p.life-=delta;p.velocity.y-=delta*5;p.mesh.position.addScaledVector(p.velocity,delta);p.mesh.rotation.x+=delta*2;p.mesh.rotation.z+=delta*3;p.mesh.scale.setScalar(Math.max(.01,p.life/p.maxLife));if(p.life<=0){this.boardGroup.remove(p.mesh);p.mesh.geometry.dispose();p.mesh.material.dispose();this.particles.splice(this.particles.indexOf(p),1);}}
    this.effects.tick(now);this.scene.updateMatrixWorld();this.camera.updateMatrixWorld();this.layoutLabels();
    this.pipeline.render(this.scene,this.camera,seconds);
  }
  layoutLabels(){
    const w=this.container.clientWidth,h=this.container.clientHeight,placed=[];
    const bounds=this.container.getBoundingClientRect();
    // A horde must remain a readable field of pieces, not a web of distant names.
    // Full names/statuses remain available on hover, selection and the active turn.
    const crowded=this.units.size>12;
    for(const [id,e]of this.units){e.label.hidden=crowded&&id!==this.game.hero.id&&id!==this.hover?.unit&&!e.label.classList.contains('selected')&&!e.label.classList.contains('active');}
    // Reserve the sculptures themselves, not just other labels. A displaced nameplate
    // must never cover the neighbouring monster's head or its defining silhouette.
    for(const {group}of this.units.values()){
      const box=group.userData.sculptBounds;if(!group.visible||!box)continue;
      const points=[];
      for(const x of [box.min[0],box.max[0]])for(const y of [box.min[1],box.max[1]])for(const z of [box.min[2],box.max[2]]){
        const p=new THREE.Vector3(x,y,z).multiply(group.scale).add(group.position).applyMatrix4(this.boardGroup.matrixWorld).project(this.camera);
        points.push({x:(p.x*.5+.5)*w,y:(-p.y*.5+.5)*h});
      }
      placed.push({l:Math.min(...points.map(p=>p.x))-3,r:Math.max(...points.map(p=>p.x))+3,
        t:Math.min(...points.map(p=>p.y))-3,b:Math.max(...points.map(p=>p.y))+3});
    }
    for(const overlay of this.container.parentElement.querySelectorAll('.map-caption,.map-tools,.range-legend')){if(overlay.hidden)continue;const b=overlay.getBoundingClientRect();placed.push({l:b.left-bounds.left-4,r:b.right-bounds.left+4,t:b.top-bounds.top-4,b:b.bottom-bounds.top+4});}
    for(const tile of this.tiles.values()){if(!tile.exitLabel)continue;const p=tile.group.position.clone();p.y=tile.surfaceY+.1;p.applyMatrix4(this.boardGroup.matrixWorld);p.project(this.camera);const x=(p.x*.5+.5)*w,y=(-p.y*.5+.5)*h;tile.exitLabel.style.left=x+'px';tile.exitLabel.style.top=(y+20)+'px';tile.exitLabel.hidden=x<35||x>w-35||y<0||y>h-35;}
    const anchors=[...this.units.values()].filter(e=>e.group.visible&&!e.label.hidden).map(e=>{const p=e.group.position.clone();p.y+=(e.group.userData.height||1.4)+.28;p.applyMatrix4(this.boardGroup.matrixWorld);p.project(this.camera);return {...e,x:(p.x*.5+.5)*w,y:(-p.y*.5+.5)*h};}).sort((a,b)=>a.y-b.y||a.x-b.x);
    for(const e of anchors){const width=e.label.offsetWidth||94,height=e.label.offsetHeight||42;let x=e.x,y=e.y,best=Infinity;
      for(const dy of [0,-height-8,height+8,-2*(height+8),2*(height+8),-3*(height+8),3*(height+8)])for(const dx of [0,-width-8,width+8,-2*(width+8),2*(width+8)]){const cx=Math.max(width/2+5,Math.min(w-width/2-5,e.x+dx)),cy=Math.max(height+8,Math.min(h-28,e.y+dy));const overlap=placed.reduce((n,b)=>n+Math.max(0,Math.min(cx+width/2+5,b.r)-Math.max(cx-width/2-5,b.l))*Math.max(0,Math.min(cy+5,b.b)-Math.max(cy-height-5,b.t)),0);const score=overlap*1000+Math.hypot(cx-e.x,cy-e.y);if(score<best){best=score;x=cx;y=cy;}}
      e.label.style.left=x+'px';e.label.style.top=y+'px';e.label.style.visibility=e.x<-30||e.x>w+30||e.y<0||e.y>h+30?'hidden':'visible';
      placed.push({l:x-width/2,r:x+width/2,t:y-height,b:y});
      let line=e.label.querySelector('.label-leader');if(!line){line=document.createElement('i');line.className='label-leader';e.label.append(line);}const dx=e.x-x,dy=e.y-y+8,length=Math.hypot(dx,dy);line.style.width=length+'px';line.style.transform='rotate('+Math.atan2(dy,dx)+'rad)';line.hidden=length<16;
    }
  }
}
function cSet(c,pointer){c.style.cursor=pointer?'pointer':'default';}
function monsterRank(u){return u.source?.type==='enemy'?({elite:'精英',boss:'Boss'}[u.source.monster_rank]||''):'';}
export class Portrait{
  constructor(container){this.container=container;this.renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});configureRenderer(this.renderer);this.renderer.setClearColor(0xffffff,0);container.prepend(this.renderer.domElement);this.scene=new THREE.Scene();this.env=lightScene(this.scene,this.renderer);this.camera=new THREE.OrthographicCamera(-1,1,1,-1,.1,20);this.camera.position.set(3.2,2.8,5);this.camera.lookAt(0,.77,0);this.piece=createPiece();this.piece.rotation.y=-.35;this.scene.add(this.piece);const floor=mesh(new THREE.PlaneGeometry(20,20),new THREE.ShadowMaterial({opacity:.12}),this.scene);floor.rotation.x=-Math.PI/2;floor.position.y=-.005;floor.castShadow=false;this.observer=new ResizeObserver(()=>this.render());this.observer.observe(container);this.render();}
  render(){const w=this.container.clientWidth,h=this.container.clientHeight;this.renderer.setSize(w,h,false);const v=.99;this.camera.left=-v*w/h;this.camera.right=v*w/h;this.camera.top=v;this.camera.bottom=-v;this.camera.updateProjectionMatrix();this.renderer.render(this.scene,this.camera);}
}
