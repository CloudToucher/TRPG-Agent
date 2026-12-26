import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { key } from './game.js';
import { paintHealth, statuses, icon } from './tactical-ui.js';

const ACCENT=0xef542f, IVORY=0xffffff, INK=0x555b60, GREEN=0x808a92;
const ease=t=>1-Math.pow(1-t,3);
const world=(q,r)=>new THREE.Vector3(1.5*.94*q,0,Math.sqrt(3)*.94*(r+q/2));
function mat(color=IVORY,roughness=.7){return new THREE.MeshStandardMaterial({color,roughness,metalness:.02,flatShading:true});}
function mesh(geometry,material,parent,x=0,y=0,z=0){const m=new THREE.Mesh(geometry,material);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
function hexGeo(radius,depth){const s=new THREE.Shape();for(let i=0;i<6;i++){const a=Math.PI/3*i;const x=Math.cos(a)*radius,y=Math.sin(a)*radius;i?s.lineTo(x,y):s.moveTo(x,y);}s.closePath();const g=new THREE.ExtrudeGeometry(s,{depth,bevelEnabled:true,bevelSegments:1,steps:1,bevelSize:.028,bevelThickness:.026,curveSegments:1});g.rotateX(-Math.PI/2);return g;}
function prism(points,depth){const s=new THREE.Shape();points.forEach(([x,y],i)=>i?s.lineTo(x,y):s.moveTo(x,y));s.closePath();const g=new THREE.ExtrudeGeometry(s,{depth,steps:1,bevelEnabled:false});g.translate(0,0,-depth/2);return g;}
const stone=mat(0xf7f8f9),snow=mat(0xffffff),shadeStone=mat(0xd3d6d9),red=mat(ACCENT,.48),dark=mat(INK),paleGold=mat(0xb6bcc1,.6);

const crystal=colour=>new THREE.MeshBasicMaterial({color:colour,toneMapped:false});
const rings={hero:crystal(0xf7783e),zombie:crystal(0xe94a42),elf:crystal(0xf7783e),mech:crystal(0xe94a42)};
const pieceMats={
  hero:{shell:mat(0xffffff,.55),shade:mat(0xe0e3e6),metal:mat(0xc5cbd0,.6)},
  zombie:{shell:mat(0xffffff,.55),shade:mat(0xd8dce0),metal:mat(0xc3c8cd,.6)},
  elf:{shell:mat(0xffffff,.55),shade:mat(0xe0e3e6),metal:mat(0xc5cbd0,.6)},
  mech:{shell:mat(0xffffff,.55),shade:mat(0xd8dce0),metal:mat(0xc3c8cd,.6)},
};
function crownRing(parent,material,radius,y,thickness=.021){
  const ring=mesh(new THREE.TorusGeometry(radius,thickness,8,48),material,parent,0,y,0);
  ring.rotation.x=Math.PI/2;ring.castShadow=false;ring.receiveShadow=false;return ring;
}
function createPiece(kind='hero'){
  const archetype=kind==='strider'?'zombie':kind==='acolyte'?'elf':kind==='sentinel'?'mech':'hero';
  const style=pieceMats[archetype],glow=rings[archetype],g=new THREE.Group();g.userData={kind,archetype};
  mesh(new THREE.CylinderGeometry(.35,.40,.11,32),shadeStone,g,0,.055,0);
  mesh(new THREE.CylinderGeometry(.34,.36,.055,32),snow,g,0,.137,0);
  crownRing(g,glow,.285,.173,.016);
  if(archetype==='hero'){
    mesh(new THREE.CylinderGeometry(.20,.25,.15,32),style.metal,g,0,.24,0);
    mesh(new THREE.ConeGeometry(.285,.68,32),style.shell,g,0,.65,0);
    mesh(new THREE.CylinderGeometry(.15,.17,.11,32),style.shade,g,0,1.025,0);
    mesh(new THREE.SphereGeometry(.17,24,16),style.shell,g,0,1.19,0);
    mesh(new THREE.SphereGeometry(.085,20,14),glow,g,0,1.19,0);
    crownRing(g,glow,.245,1.255,.022);
    crownRing(g,style.metal,.19,1.345,.012);
  }else if(archetype==='zombie'){
    mesh(new THREE.CylinderGeometry(.23,.285,.13,32),style.shade,g,0,.23,0);
    crownRing(g,glow,.273,.32,.019);
    mesh(new THREE.ConeGeometry(.30,.45,32),style.shell,g,0,.58,0);
    mesh(new THREE.CylinderGeometry(.205,.255,.105,32),style.shade,g,0,.845,0);
    crownRing(g,glow,.222,.858,.026);
    mesh(new THREE.SphereGeometry(.15,24,16),style.shell,g,0,1.005,0);
    mesh(new THREE.SphereGeometry(.083,20,14),glow,g,0,1.005,0);
    crownRing(g,glow,.19,1.065,.019);
  }else if(archetype==='elf'){
    mesh(new THREE.CylinderGeometry(.19,.23,.13,32),style.metal,g,0,.23,0);
    mesh(new THREE.ConeGeometry(.275,.83,32),style.shell,g,0,.68,0);
    crownRing(g,glow,.235,.38,.015);
    mesh(new THREE.CylinderGeometry(.145,.18,.095,32),style.shade,g,0,1.105,0);
    mesh(new THREE.SphereGeometry(.145,24,16),glow,g,0,1.275,0);
    crownRing(g,style.metal,.205,1.245,.014);
    crownRing(g,glow,.27,1.42,.022);
  }else{
    mesh(new THREE.CylinderGeometry(.24,.285,.15,32),style.metal,g,0,.245,0);
    crownRing(g,glow,.26,.33,.018);
    mesh(new THREE.CylinderGeometry(.255,.255,.48,32),style.shell,g,0,.645,0);
    mesh(new THREE.CylinderGeometry(.29,.29,.105,32),style.shade,g,0,.51,0);
    crownRing(g,glow,.287,.51,.022);
    crownRing(g,style.metal,.263,.805,.021);
    mesh(new THREE.CylinderGeometry(.18,.235,.16,32),style.shade,g,0,.965,0);
    mesh(new THREE.SphereGeometry(.125,24,16),glow,g,0,.72,0);
    mesh(new THREE.CylinderGeometry(.145,.17,.085,32),style.metal,g,0,1.085,0);
    mesh(new THREE.SphereGeometry(.145,24,16),style.shell,g,0,1.205,0);
    crownRing(g,glow,.205,1.035,.017);
  }
  return g;
}
function makeContactTexture(){const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d'),g=x.createRadialGradient(64,64,4,64,64,62);g.addColorStop(0,'rgba(66,70,52,0.28)');g.addColorStop(.4,'rgba(66,70,52,0.13)');g.addColorStop(1,'rgba(66,70,52,0)');x.fillStyle=g;x.fillRect(0,0,128,128);return new THREE.CanvasTexture(c);}
function configureRenderer(renderer){renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.25;renderer.outputColorSpace=THREE.SRGBColorSpace;}
function lightScene(scene,renderer){scene.add(new THREE.HemisphereLight(0xffffff,0xb5bcc4,1.5));const keyLight=new THREE.DirectionalLight(0xffffff,3.2);keyLight.position.set(-8,18,7);keyLight.castShadow=true;keyLight.shadow.mapSize.set(2048,2048);keyLight.shadow.camera.left=-24;keyLight.shadow.camera.right=24;keyLight.shadow.camera.top=24;keyLight.shadow.camera.bottom=-24;keyLight.shadow.camera.near=.5;keyLight.shadow.camera.far=55;keyLight.shadow.bias=-.00015;keyLight.shadow.normalBias=.025;keyLight.shadow.radius=4;scene.add(keyLight);const fill=new THREE.DirectionalLight(0xffffff,.55);fill.position.set(5,4,-5);scene.add(fill);const pm=new THREE.PMREMGenerator(renderer);const room=new RoomEnvironment();const env=pm.fromScene(room,.04);scene.environment=env.texture;scene.environmentIntensity=.13;room.dispose();pm.dispose();return env;}

export class Battlefield{
  constructor(container,game,callbacks){
    this.container=container;this.game=game;this.callbacks=callbacks;this.units=new Map();this.tiles=new Map();this.animations=[];this.particles=[];this.interactive=true;this.mode='move';this.hover=null;this.clock=new THREE.Clock();this.rotation=0;this.targetRotation=0;this.zoom=1;this.pan=new THREE.Vector3();
    this.renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});configureRenderer(this.renderer);this.renderer.setClearColor(0xffffff);container.prepend(this.renderer.domElement);this.renderer.domElement.setAttribute('aria-label','三维六边形战场：左键选中，移动模式显示成本，攻击模式显示射程与遮挡');this.renderer.domElement.setAttribute('role','img');
    this.scene=new THREE.Scene();this.camera=new THREE.OrthographicCamera(-8,8,5,-5,.1,70);this.env=lightScene(this.scene,this.renderer);
    const ground=mesh(new THREE.PlaneGeometry(200,200),new THREE.ShadowMaterial({color:0x545b62,opacity:.15}),this.scene,0,-.09,0);ground.rotation.x=-Math.PI/2;ground.castShadow=false;
    this.boardGroup=new THREE.Group();this.scene.add(this.boardGroup);this.contactTexture=makeContactTexture();this.raycaster=new THREE.Raycaster();this.pointer=new THREE.Vector2();
    this.labels=container.querySelector('.scene-labels');this.tooltip=container.querySelector('.hover-tooltip');this.buildBoard();this.centerBoard();this.resetUnits();this.bind();this.home();this.observer=new ResizeObserver(()=>this.resize());this.observer.observe(container);this.loop();
  }
  buildBoard(){
    this.labels.querySelectorAll('.exit-label').forEach(label=>label.remove());
    const geometry=hexGeo(.887,.30);const rimGeo=hexGeo(.895,.075);
    for(const tile of this.game.tiles){const p=world(tile.q,tile.r);
      const group=new THREE.Group();group.position.copy(p);this.boardGroup.add(group);
      const colour=({water:0xe7edf0,difficult:0xe9ecee,danger:0xffded7,fire:0xffd1ba})[tile.type]||0xffffff;const base=mesh(geometry,mat(colour),group,0,.035,0);base.userData.tileKey=tile.key;
      mesh(rimGeo,shadeStone,group,0,-.015,0).castShadow=false;
      if(tile.height>0){const top=mesh(hexGeo(.887,tile.height),stone,group,0,.32,0);top.userData.tileKey=tile.key;
        const cap=mesh(hexGeo(.89,.035),snow,group,0,tile.height+.32,0);cap.userData.tileKey=tile.key;
        if(tile.height>1){const notch=mesh(new THREE.BoxGeometry(.05,.26,.012),paleGold,group,.08,tile.height+.14,.772);notch.castShadow=false;}
      }
      const highlight=mesh(new THREE.CircleGeometry(.832,6),new THREE.MeshBasicMaterial({color:0xdfe7d4,transparent:true,opacity:0,depthWrite:false}),group,0,.39+tile.height,0);highlight.rotation.x=-Math.PI/2;highlight.rotation.z=0;highlight.castShadow=false;highlight.receiveShadow=false;highlight.userData.tileKey=tile.key;
      const points=[];for(let i=0;i<=6;i++){const a=Math.PI/3*(i%6);points.push(new THREE.Vector3(Math.cos(a)*.842,.395+tile.height,Math.sin(a)*.842));}
      const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineBasicMaterial({color:GREEN,transparent:true,opacity:0}));group.add(line);
      const hatchGeometry=new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-.38,.405+tile.height,-.30),new THREE.Vector3(.30,.405+tile.height,.38),new THREE.Vector3(-.30,.405+tile.height,-.55),new THREE.Vector3(.55,.405+tile.height,.30)]);
      const hatch=new THREE.LineSegments(hatchGeometry,new THREE.LineBasicMaterial({color:0x9b9fa3,transparent:true,opacity:.55}));hatch.visible=false;group.add(hatch);
      let exitLabel=null;
      if(tile.isExit){
        const exitLine=new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineDashedMaterial({color:0xc16d48,dashSize:.17,gapSize:.11}));exitLine.computeLineDistances();group.add(exitLine);
        exitLabel=document.createElement('div');exitLabel.className='exit-label';exitLabel.innerHTML=icon('retreat')+'<span>撤离点</span>';exitLabel.title='到达此格后，消耗主行动撤离';this.labels.append(exitLabel);
      }
      this.tiles.set(tile.key,{...tile,group,base,highlight,line,hatch,exitLabel});
    }
    const heroRing=new THREE.Mesh(new THREE.RingGeometry(.49,.515,64),new THREE.MeshBasicMaterial({color:0xb7a889,transparent:true,opacity:.7,side:THREE.DoubleSide,depthWrite:false}));heroRing.rotation.x=-Math.PI/2;heroRing.position.y=.35;this.boardGroup.add(heroRing);this.heroRing=heroRing;
    this.pathGroup=new THREE.Group();this.boardGroup.add(this.pathGroup);
  }
  centerBoard(){
    const pts=[...this.tiles.values()].map(t=>t.group.position);
    if(pts.length)this.boardGroup.position.set(-(Math.min(...pts.map(p=>p.x))+Math.max(...pts.map(p=>p.x)))/2,0,-(Math.min(...pts.map(p=>p.z))+Math.max(...pts.map(p=>p.z)))/2);
  }
  syncUnits(){
    const all=[this.game.hero,...this.game.enemies].filter(u=>!u.removed);
    if(all.map(u=>u.id).sort().join('|')!==[...this.units.keys()].sort().join('|')){this.resetUnits();return;}
    for(const u of all){const entry=this.units.get(u.id);entry.unit=u;const p=world(u.q,u.r);entry.group.position.set(p.x,.345+(this.tiles.get(key(u.q,u.r))?.height||0),p.z);entry.group.visible=true;entry.group.scale.set(1,u.hp>0?1:.22,1);entry.label.querySelector('.unit-name').textContent=u.name+(u.hp<=0?' · 失能':'');}
    this.updateHighlights();
  }
  rebuildBoard(){
    for(const {group,label}of this.units.values()){this.boardGroup.remove(group);label.remove();}
    this.units.clear();this.boardGroup.clear();this.tiles.clear();this.buildBoard();this.centerBoard();this.resetUnits();this.resize();
  }
  resetUnits(){
    for(const {group,label}of this.units.values()){this.boardGroup.remove(group);label.remove();}
    this.units.clear();this.animations=[];
    for(const u of [this.game.hero,...this.game.enemies].filter(u=>!u.removed)){
      const group=createPiece(u.kind||'hero'),p=world(u.q,u.r);group.position.set(p.x,.345+(this.tiles.get(key(u.q,u.r))?.height||0),p.z);this.boardGroup.add(group);
      group.traverse(c=>{if(c.isMesh)c.userData.unitId=u.id;});
      const shadow=mesh(new THREE.PlaneGeometry(1.5,1.5),new THREE.MeshBasicMaterial({map:this.contactTexture,transparent:true,depthWrite:false}),group,0,.006,0);shadow.rotation.x=-Math.PI/2;shadow.castShadow=false;
      const label=document.createElement('div');label.className=`unit-label ${u.id===this.game.hero.id?'hero':'enemy'}`;label.dataset.unit=u.id;label.innerHTML='<div class="unit-name"></div><div class="unit-mini-hp"></div><div class="unit-statuses"></div>';label.querySelector('.unit-name').textContent=u.name;paintHealth(label.querySelector('.unit-mini-hp'),u.hp,u.maxHp);this.labels.append(label);
      this.units.set(u.id,{group,label,unit:u});
    }
    this.updateHighlights();
  }
  bind(){
    const c=this.renderer.domElement;
    c.addEventListener('pointerdown',e=>{this.down={x:e.clientX,y:e.clientY,button:e.button,rotation:this.targetRotation};if(e.button===2){this.down.pan=this.pan.clone();c.setPointerCapture(e.pointerId);} this.callbacks.view?.();});
    c.addEventListener('pointermove',e=>{if(this.down?.button===2){this.pan.x=this.down.pan.x-(e.clientX-this.down.x)*.02;this.pan.z=this.down.pan.z-(e.clientY-this.down.y)*.02;this.callbacks.view?.();return;}this.pick(e);});
    c.addEventListener('pointerup',e=>{const d=this.down;this.down=null;if(!d||d.button!==0||Math.hypot(e.clientX-d.x,e.clientY-d.y)>8)return;const hit=this.pick(e);if(hit&&this.interactive)this.callbacks.click(hit);});
    c.addEventListener('pointerleave',()=>{this.clearHover();if(this.down?.button!==2)this.down=null;});
    c.addEventListener('contextmenu',e=>e.preventDefault());
    c.addEventListener('wheel',e=>{e.preventDefault();this.zoom=THREE.MathUtils.clamp(this.zoom-e.deltaY*.0006,.5,1.5);this.resize();this.callbacks.view?.();},{passive:false});
    c.addEventListener('pointercancel',()=>{this.down=null;this.clearHover();});
  }
  resize(){const w=this.container.clientWidth,h=this.container.clientHeight;if(!w||!h)return;this.renderer.setSize(w,h,false);const aspect=w/h;const pts=[...this.tiles.values()].map(t=>t.group.position);let span=pts.length?Math.max(...pts.map(p=>Math.hypot(p.x+this.boardGroup.position.x,p.z+this.boardGroup.position.z)))+1:5.6;let half=Math.max(5.3,span*.64);if(aspect<1)half/=Math.sqrt(aspect);this.camera.left=-half*aspect/this.zoom;this.camera.right=half*aspect/this.zoom;this.camera.top=half/this.zoom;this.camera.bottom=-half/this.zoom;this.camera.updateProjectionMatrix();}
  home(){this.targetRotation=0;this.zoom=1;const live=[...this.units.values()].filter(e=>e.unit.hp>0);this.pan=new THREE.Vector3();if(live.length){for(const e of live)this.pan.add(e.group.position);this.pan.multiplyScalar(1/live.length).add(this.boardGroup.position);this.pan.y=0;}this.resize();}
  setMode(mode,interactive=true){this.mode=mode;this.interactive=interactive;this.clearHover();this.updateHighlights();}
  updateHighlights(){
    const moves=this.mode==='move'&&this.interactive?this.game.moves:new Map(),targets=this.mode==='attack'&&this.interactive?this.game.targets:[];
    const targetKeys=new Set(targets.map(e=>key(e.q,e.r)));
    for(const[k,t]of this.tiles){const possible=moves.has(k),target=targetKeys.has(k),hover=this.hover?.key===k,range=this.mode==='attack'?this.game.attackArea?.[k]:null,main=possible&&this.game.movementCosts?.[k]?.use_main;
      t.highlight.material.color.setHex(target?0xf47646:range?.blocked?0xd1d5d8:range?0xffc8ad:main?0xffb488:0xe4e9ed);
      t.highlight.material.opacity=target?(hover?.62:.40):range?(range.blocked?.12:range.range_penalty?.14:.23):possible?(hover?.48:.23):0;
      t.line.material.color.setHex(target?0xdf4e2b:range?.blocked?0xb6bcc0:range?0xe99065:main?0xf17942:0x83939d);
      t.line.material.opacity=target?1:range?(range.blocked?.22:range.range_penalty?.42:.65):possible?(hover?1:.48):0;
      t.hatch.visible=!!range?.blocked;
      if(range?.range_penalty&&!range.blocked){if(!t.line.material.isLineDashedMaterial){t.line.material.dispose();t.line.material=new THREE.LineDashedMaterial({color:0xe99065,transparent:true,opacity:.5,dashSize:.12,gapSize:.12});t.line.computeLineDistances();}}
      else if(t.line.material.isLineDashedMaterial){t.line.material.dispose();t.line.material=new THREE.LineBasicMaterial({color:target?0xdf4e2b:range?0xe99065:main?0xf17942:0x83939d,transparent:true,opacity:range?.blocked?.22:target?1:range?.65:possible?.48:0});}
    }
    const p=world(this.game.hero.q,this.game.hero.r);if(!this.movingHero){this.heroRing.position.x=p.x;this.heroRing.position.z=p.z;}
    for(const {unit,label,group}of this.units.values()){label.style.opacity=unit.hp>0?'1':'.6';if(unit.hp<=0&&!group.userData.dying)group.scale.y=.22;paintHealth(label.querySelector('.unit-mini-hp'),unit.hp,unit.maxHp);const status=label.querySelector('.unit-statuses');if(status){const content=statuses(unit.source||{});if(status.dataset.content!==content){status.innerHTML=content;status.dataset.content=content;}}}
  }
  pick(event){
    if(!this.interactive){this.clearHover();return null;}const r=this.renderer.domElement.getBoundingClientRect();this.pointer.set(((event.clientX-r.left)/r.width)*2-1,-((event.clientY-r.top)/r.height)*2+1);this.raycaster.setFromCamera(this.pointer,this.camera);
    const hits=this.raycaster.intersectObjects(this.boardGroup.children,true).filter(h=>h.object.visible&&(h.object.userData.unitId||h.object.userData.tileKey));
    const h=hits.find(h=>{let o=h.object;while(o){if(!o.visible)return false;o=o.parent;}return true;});
    if(!h){this.clearHover();return null;}let unit=h.object.userData.unitId?this.units.get(h.object.userData.unitId)?.unit:null;
    const k=unit?key(unit.q,unit.r):h.object.userData.tileKey;const tile=this.tiles.get(k);
    if(!unit)unit=[this.game.hero,...this.game.alive].find(u=>key(u.q,u.r)===k);
    const hit={key:k,unit:unit?.id,tile};
    if(this.hover?.key!==k){this.hover=hit;this.updateHighlights();this.showPath(k);this.callbacks.hover?.(hit);}
    let text='';if(tile.blocked)text='障碍物 · 不可通行';else if(unit)text=unit.name+' · '+(unit.hpKnown?`${unit.hp} / ${unit.maxHp} HP`:'生命情报未公开');else if(this.mode==='move'&&this.game.moves.has(k))text=`移动至此 · ${this.game.moves.get(k).length} 格`;
    text=this.callbacks.describe?.(hit)??text;this.tooltip.textContent=text;this.tooltip.hidden=!text;this.tooltip.style.left=`${Math.max(160,Math.min(r.width-160,event.clientX-r.left))}px`;this.tooltip.style.top=`${Math.max(64,event.clientY-r.top-18)}px`;cSet(this.renderer.domElement,this.mode==='move'&&this.game.moves.has(k)||unit);return hit;
  }
  clearHover(){this.hover=null;this.tooltip.hidden=true;this.renderer.domElement.style.cursor='default';this.clearPath();this.updateHighlights();this.callbacks.hover?.(null);}
  clearPath(){for(const o of [...this.pathGroup.children]){this.pathGroup.remove(o);o.geometry.dispose();o.material.dispose();}}
  showPath(k){this.clearPath();if(this.mode!=='move')return;const path=this.game.moves.get(k);if(!path)return;const points=[this.game.hero,...path].map(t=>{const p=world(t.q,t.r);p.y=.40;return p;});const geo=new THREE.BufferGeometry().setFromPoints(points),material=new THREE.LineDashedMaterial({color:this.game.movementCosts?.[k]?.use_main?0xf17942:0x687c89,dashSize:.11,gapSize:.10,transparent:true,opacity:.92});const line=new THREE.Line(geo,material);line.computeLineDistances();this.pathGroup.add(line);for(const p of points.slice(1)){const dot=mesh(new THREE.RingGeometry(.074,.108,24),new THREE.MeshBasicMaterial({color:0x687c89,transparent:true,opacity:.98,side:THREE.DoubleSide}),this.pathGroup,p.x,p.y,p.z);dot.rotation.x=-Math.PI/2;dot.castShadow=false;const center=mesh(new THREE.CircleGeometry(.045,24),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.96,side:THREE.DoubleSide}),this.pathGroup,p.x,p.y+.001,p.z);center.rotation.x=-Math.PI/2;center.castShadow=false;}}
  tween(duration,update){return new Promise(resolve=>{this.animations.push({start:performance.now(),duration,update,resolve});});}
  async move(id,path){const entry=this.units.get(id);if(!entry||!path.length)return;this.clearHover();if(id===this.game.hero.id)this.movingHero=true;for(const tile of path){const from=entry.group.position.clone(),to=world(tile.q,tile.r);to.y=.345+(this.tiles.get(key(tile.q,tile.r))?.height||0);await this.tween(250,t=>{entry.group.position.lerpVectors(from,to,ease(t));if(id===this.game.hero.id){this.heroRing.position.x=entry.group.position.x;this.heroRing.position.z=entry.group.position.z;}});this.dust(entry.group.position,4,false);}
    this.movingHero=false;this.updateHighlights();
  }
  async strike(fromId,toId,critical=false){const attacker=this.units.get(fromId),target=this.units.get(toId);if(!attacker||!target)return;const sword=attacker.group.getObjectByName('vanguard-blade'),rest=sword?.rotation.z||0;const from=this.projectUnit(fromId),to=this.projectUnit(toId),side=Math.sign(to.x-from.x)||1;
    const slash=new THREE.Group(),at=target.group.position.clone();slash.name='contact-slash';slash.userData={attackerId:fromId,targetId:toId};slash.position.set(at.x,at.y+.98,at.z);slash.rotation.y=Math.atan2(this.camera.position.x,this.camera.position.z);slash.scale.setScalar(.72);this.boardGroup.add(slash);
    const curve=new THREE.CatmullRomCurve3([new THREE.Vector3(-.39,-.22,0),new THREE.Vector3(-.29,.14,0),new THREE.Vector3(-.04,.29,0),new THREE.Vector3(.24,.25,0),new THREE.Vector3(.39,.04,0)]);
    const arc=mesh(new THREE.TubeGeometry(curve,24,.030,6,false),new THREE.MeshBasicMaterial({color:critical?0xf2a052:ACCENT,transparent:true,opacity:.95,depthWrite:false}),slash);arc.castShadow=false;
    const echo=mesh(new THREE.TubeGeometry(curve,24,.012,4,false),new THREE.MeshBasicMaterial({color:0xffd5a1,transparent:true,opacity:.92,depthWrite:false}),slash,0,.025,.015);echo.castShadow=false;
    await this.tween(250,t=>{if(sword)sword.rotation.z=rest-Math.sin(Math.PI*t)*side*1.05;slash.scale.setScalar(.74+.27*Math.sin(Math.PI*t));slash.position.y=at.y+.93+.07*Math.sin(Math.PI*t);arc.material.opacity=.95*(1-t);echo.material.opacity=.9*(1-t);});
    if(sword)sword.rotation.z=rest;this.boardGroup.remove(slash);slash.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose();}});this.impact(toId,critical);
  }
  impact(id,critical=false){const e=this.units.get(id);if(!e)return;this.dust(e.group.position,critical?25:12,true);this.ring(e.group.position,ACCENT);const old=[];e.group.traverse(o=>{if(o.isMesh&&o.material.emissive){old.push([o,o.material]);o.material=o.material.clone();o.material.emissive.setHex(0xff7842);o.material.emissiveIntensity=.28;}});this.tween(300,t=>{for(const[o]of old)o.material.emissiveIntensity=(1-t)*.28;}).then(()=>{for(const[o,m]of old){o.material.dispose();o.material=m;}});}
  dust(position,count=8,hit=false){for(let i=0;i<count;i++){const m=mesh(new THREE.TetrahedronGeometry(hit?.035+Math.random()*.045:.018),mat(hit&&i%4===0?ACCENT:0xe0e1d6),this.boardGroup,position.x,position.y+(hit?.7:.04),position.z);const a=Math.random()*Math.PI*2,s=.5+Math.random()*1.3;this.particles.push({mesh:m,velocity:new THREE.Vector3(Math.cos(a)*s,1.1+Math.random()*1.4,Math.sin(a)*s),life:.65+Math.random()*.35,maxLife:1});}}
  ring(position,color=GREEN){const m=mesh(new THREE.RingGeometry(.30,.32,64),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.8,side:THREE.DoubleSide,depthWrite:false}),this.boardGroup,position.x,.365,position.z);m.rotation.x=-Math.PI/2;m.castShadow=false;this.tween(650,t=>{m.scale.setScalar(1+t*2.2);m.material.opacity=(1-t)*.65;}).then(()=>{this.boardGroup.remove(m);m.geometry.dispose();m.material.dispose();});}
  guard(){const p=this.units.get('hero').group.position;this.ring(p,GREEN);this.ring(p,0xd5dfc3);}
  async removeUnit(id){const e=this.units.get(id);if(!e)return;e.group.userData.dying=true;this.dust(e.group.position,22);e.label.style.opacity='0';await this.tween(420,t=>{e.group.scale.setScalar(1-ease(t)*.92);e.group.position.y=.345-t*.18;});e.group.visible=false;e.group.userData.dying=false;}
  float(id,text,cls='',subtitle=''){const e=this.units.get(id);if(!e)return;const p=e.group.position.clone();p.y+=1.6;p.applyMatrix4(this.boardGroup.matrixWorld);const pt=p.project(this.camera),el=document.createElement('div');el.className=`float-number ${cls}`;el.style.left=`${(pt.x*.5+.5)*this.container.clientWidth}px`;el.style.top=`${(-pt.y*.5+.5)*this.container.clientHeight}px`;el.innerHTML=`${subtitle?`<small>${subtitle}</small>`:''}${text}`;this.labels.append(el);setTimeout(()=>el.remove(),1500);}
  projectUnit(id){const e=this.units.get(id),p=e.group.position.clone();p.y+=.8;p.applyMatrix4(this.boardGroup.matrixWorld);p.project(this.camera);const b=this.renderer.domElement.getBoundingClientRect();return{x:b.left+(p.x*.5+.5)*b.width,y:b.top+(-p.y*.5+.5)*b.height};}
  projectTile(k){const t=this.tiles.get(k),p=t.group.position.clone();p.y=.35;p.applyMatrix4(this.boardGroup.matrixWorld);p.project(this.camera);const b=this.renderer.domElement.getBoundingClientRect();return{x:b.left+(p.x*.5+.5)*b.width,y:b.top+(-p.y*.5+.5)*b.height};}
  async shoot(fromId,toId,hit=true){const a=this.units.get(fromId),b=this.units.get(toId);if(!a||!b)return;const from=a.group.position.clone().add(new THREE.Vector3(0,.8,0)),to=b.group.position.clone().add(new THREE.Vector3(0,.8,0));if(!hit)to.x+=.45;const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints([from,to]),new THREE.LineBasicMaterial({color:ACCENT,transparent:true,opacity:.85}));this.boardGroup.add(line);await this.tween(220,t=>{line.material.opacity=(1-t)*.85;});this.boardGroup.remove(line);line.geometry.dispose();line.material.dispose();if(hit)this.impact(toId);else await this.evade(toId);}
  async evade(id){const e=this.units.get(id);if(!e)return;const start=e.group.rotation.z;await this.tween(280,t=>{e.group.rotation.z=start+Math.sin(t*Math.PI)*.20;});e.group.rotation.z=start;}
  loop(){this.raf=requestAnimationFrame(()=>this.loop());const delta=Math.min(this.clock.getDelta(),.05),now=performance.now();this.rotation+=(this.targetRotation-this.rotation)*.12;this.camera.position.set(Math.sin(.54+this.rotation)*17,17,Math.cos(.54+this.rotation)*17);this.camera.position.add(this.pan);this.camera.lookAt(this.pan.x,.15,this.pan.z);
    for(const a of [...this.animations]){const t=Math.min((now-a.start)/a.duration,1);a.update(t);if(t===1){this.animations.splice(this.animations.indexOf(a),1);a.resolve();}}
    for(const p of [...this.particles]){p.life-=delta;p.velocity.y-=delta*5;p.mesh.position.addScaledVector(p.velocity,delta);p.mesh.rotation.x+=delta*2;p.mesh.rotation.z+=delta*3;p.mesh.scale.setScalar(Math.max(.01,p.life/p.maxLife));if(p.life<=0){this.boardGroup.remove(p.mesh);p.mesh.geometry.dispose();p.mesh.material.dispose();this.particles.splice(this.particles.indexOf(p),1);}}
    this.scene.updateMatrixWorld();this.camera.updateMatrixWorld();this.layoutLabels();
    this.renderer.render(this.scene,this.camera);
  }
  layoutLabels(){
    const w=this.container.clientWidth,h=this.container.clientHeight,placed=[];
    const bounds=this.container.getBoundingClientRect();
    for(const overlay of this.container.parentElement.querySelectorAll('.map-caption,.map-tools,.range-legend')){if(overlay.hidden)continue;const b=overlay.getBoundingClientRect();placed.push({l:b.left-bounds.left-4,r:b.right-bounds.left+4,t:b.top-bounds.top-4,b:b.bottom-bounds.top+4});}
    for(const tile of this.tiles.values()){if(!tile.exitLabel)continue;const p=tile.group.position.clone();p.y=.45+tile.height;p.applyMatrix4(this.boardGroup.matrixWorld);p.project(this.camera);const x=(p.x*.5+.5)*w,y=(-p.y*.5+.5)*h;tile.exitLabel.style.left=x+'px';tile.exitLabel.style.top=(y+20)+'px';tile.exitLabel.hidden=x<35||x>w-35||y<0||y>h-35;}
    const anchors=[...this.units.values()].filter(e=>e.group.visible).map(e=>{const p=e.group.position.clone();p.y+=1.62;p.applyMatrix4(this.boardGroup.matrixWorld);p.project(this.camera);return {...e,x:(p.x*.5+.5)*w,y:(-p.y*.5+.5)*h};}).sort((a,b)=>a.y-b.y||a.x-b.x);
    for(const e of anchors){const width=e.label.offsetWidth||94,height=e.label.offsetHeight||42;let x=e.x,y=e.y,best=Infinity;
      for(const dy of [0,-height-8,height+8,-2*(height+8),2*(height+8),-3*(height+8),3*(height+8)])for(const dx of [0,-width-8,width+8,-2*(width+8),2*(width+8)]){const cx=Math.max(width/2+5,Math.min(w-width/2-5,e.x+dx)),cy=Math.max(height+8,Math.min(h-28,e.y+dy));const overlap=placed.reduce((n,b)=>n+Math.max(0,Math.min(cx+width/2+5,b.r)-Math.max(cx-width/2-5,b.l))*Math.max(0,Math.min(cy+5,b.b)-Math.max(cy-height-5,b.t)),0);const score=overlap*1000+Math.hypot(cx-e.x,cy-e.y);if(score<best){best=score;x=cx;y=cy;}}
      e.label.style.left=x+'px';e.label.style.top=y+'px';e.label.style.visibility=e.x<-30||e.x>w+30||e.y<0||e.y>h+30?'hidden':'visible';
      placed.push({l:x-width/2,r:x+width/2,t:y-height,b:y});
      let line=e.label.querySelector('.label-leader');if(!line){line=document.createElement('i');line.className='label-leader';e.label.append(line);}const dx=e.x-x,dy=e.y-y+8,length=Math.hypot(dx,dy);line.style.width=length+'px';line.style.transform='rotate('+Math.atan2(dy,dx)+'rad)';line.hidden=length<16;
    }
  }
}
function cSet(c,pointer){c.style.cursor=pointer?'pointer':'default';}
export class Portrait{
  constructor(container){this.container=container;this.renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});configureRenderer(this.renderer);this.renderer.setClearColor(0xffffff,0);container.prepend(this.renderer.domElement);this.scene=new THREE.Scene();this.env=lightScene(this.scene,this.renderer);this.camera=new THREE.OrthographicCamera(-1,1,1,-1,.1,20);this.camera.position.set(3.2,2.8,5);this.camera.lookAt(0,.77,0);this.piece=createPiece();this.piece.rotation.y=-.35;this.scene.add(this.piece);const floor=mesh(new THREE.PlaneGeometry(20,20),new THREE.ShadowMaterial({opacity:.12}),this.scene);floor.rotation.x=-Math.PI/2;floor.position.y=-.005;floor.castShadow=false;this.observer=new ResizeObserver(()=>this.render());this.observer.observe(container);this.render();}
  render(){const w=this.container.clientWidth,h=this.container.clientHeight;this.renderer.setSize(w,h,false);const v=.99;this.camera.left=-v*w/h;this.camera.right=v*w/h;this.camera.top=v;this.camera.bottom=-v;this.camera.updateProjectionMatrix();this.renderer.render(this.scene,this.camera);}
}
