import * as THREE from 'three';
import { FX, FX_HANDLERS } from './fx-library.js';
import { sfx } from './audio.js';

const orange=0xf27843, ink=0x252b33;
const point=([q,r],y=.52)=>new THREE.Vector3(1.41*q,y,Math.sqrt(3)*.94*(r+q/2));
const surfaceY=tile=>tile?.surfaceY??(.365+(tile?.height||0));
const material=(color,opacity=1)=>new THREE.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false,side:THREE.DoubleSide});
function dispose(root){root.removeFromParent();root.traverse(o=>{o.geometry?.dispose();if(o.material)for(const m of [].concat(o.material))m.dispose();});}
function ring(parent,radius,color,y=.01,thickness=.018){const mesh=new THREE.Mesh(new THREE.RingGeometry(radius,radius+thickness,72),material(color));mesh.rotation.x=-Math.PI/2;mesh.position.y=y;parent.add(mesh);return mesh;}

function fireCell(tile){
  const cell=new THREE.Group();cell.name='burning-hex';cell.position.copy(point([tile.q,tile.r],surfaceY(tile)));
  const char=new THREE.Mesh(new THREE.CircleGeometry(.78,6),material(0x39261e,.58));char.rotation.x=-Math.PI/2;cell.add(char);
  const edge=ring(cell,.76,0xd26430,.008,.028);edge.material.opacity=.75;
  const seed=tile.q*.71+tile.r*.37;
  for(let i=0;i<3;i++){
    const shader=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,toneMapped:false,
      uniforms:{time:{value:0},seed:{value:seed+i*2.7},fade:{value:1}},
      vertexShader:`varying vec2 vUv; uniform float time; uniform float seed;
        void main(){vUv=uv;vec3 p=position;p.x+=sin(time*3.2+seed+uv.y*5.)*.10*uv.y;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
      fragmentShader:`varying vec2 vUv;uniform float time;uniform float seed;uniform float fade;
        float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
        float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
          return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.)),f.x),f.y);}
        void main(){float y=vUv.y;float n=noise(vec2(vUv.x*5.+seed,y*5.-time*2.8));
          float x=(vUv.x-.5)*2.+sin(y*7.-time*4.+seed)*.13*y;
          float width=(1.-y)*(.73+n*.42);float a=(1.-smoothstep(width-.18,width+.06,abs(x)));
          a*=smoothstep(0.,.08,y)*(1.-smoothstep(.72,1.,y))*.88*fade;
          float core=clamp((1.-abs(x)*2.5)*(1.-y*1.4),0.,1.);
          vec3 color=mix(vec3(.88,.16,.025),vec3(1.,.72,.17),core);
          if(a<.015)discard;gl_FragColor=vec4(color,a);}`});
    const flame=new THREE.Mesh(new THREE.PlaneGeometry(.8,1.22),shader);
    flame.position.set(Math.sin(i*2.1+seed)*.22,.58,Math.cos(i*2.1+seed)*.22);flame.rotation.y=i*Math.PI/3;cell.add(flame);
  }
  for(let i=0;i<3;i++){
    const ember=new THREE.Mesh(new THREE.OctahedronGeometry(.023),material(0xffad43,.8));
    ember.userData.ember={seed:seed+i*2.1};cell.add(ember);
  }
  const smoke=new THREE.Mesh(new THREE.IcosahedronGeometry(.28,1),material(0x45403b,.12));
  smoke.position.set(.08,1.34,0);smoke.scale.set(1.4,.8,1.2);smoke.userData.smoke={seed};cell.add(smoke);
  return cell;
}

// Presentation receives committed events only. It never changes game state.
export class AbilityEffects{
  constructor(field){this.field=field;this.zones=new Map();this.weaponMarks=new Map();this.reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;this.fx=new FX(field);this.handlers=new Map([['shadow-assault',event=>this.shadow(event)],['mist-lock',event=>this.mist(event)],['weapon-manifest',event=>this.manifest(event)],['grenade-throw',event=>this.throwing(event)],['grenade-detonate',event=>this.blast(event)],['molotov-impact',async event=>{await this.throwing(event,true);await this.blast(event,true);}]]);
    // Spectacle library: every registered key is also listed in fx-lab.html for preview.
    for(const [key,handler] of Object.entries(FX_HANDLERS))this.handlers.set(key,event=>handler(this.fx,event));}
  register(key,handler){if(typeof key!=='string'||!key||typeof handler!=='function')throw new TypeError('能力演出注册无效');this.handlers.set(key,handler);}
  async play(event){try{return await this.handlers.get(event.animation)?.(event);}catch(error){console.error('演出失败（不影响已保存结果）',event.animation,error);}}
  async shadow(event){
    const path=event.trajectory;if(!path?.length)return;
    const f=this.field,from=point(path[0],.85),to=point(path.at(-1),.85);sfx.play('shadow',{pan:f.panOf(event.actor)});
    if(!this.reduced){
      const root=new THREE.Group();f.boardGroup.add(root);
      const seal=new THREE.Group();seal.position.copy(from).setY(.42);root.add(seal);
      const outer=ring(seal,.52,ink),inner=ring(seal,.31,orange,.015,.025);
      const axis=to.clone().sub(from).normalize(),normal=new THREE.Vector3(-axis.z,0,axis.x),length=from.distanceTo(to);
      const ribbon=new THREE.Group();root.add(ribbon);const streaks=[];
      for(let i=0;i<5;i++){
        const start=from.clone().addScaledVector(normal,(i-2)*.045);start.y+=Math.abs(i-2)*.05;
        const end=to.clone().addScaledVector(normal,(i-2)*.035);end.y=start.y;
        const curve=new THREE.LineCurve3(start,end);
        const strand=new THREE.Mesh(new THREE.TubeGeometry(curve,2,i===2?.045:.014,5,false),material(i===2?ink:i===1?orange:0x6f767e,0));root.add(strand);streaks.push(strand);
      }
      const head=new THREE.Mesh(new THREE.OctahedronGeometry(.21,0),material(ink));head.scale.set(.7,2.8,.7);head.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),axis);head.position.copy(from);root.add(head);
      const ember=new THREE.Mesh(new THREE.OctahedronGeometry(.09,0),material(orange));head.add(ember);
      const shards=[];
      for(let i=0;i<18;i++){const shard=new THREE.Mesh(new THREE.TetrahedronGeometry(.035+(i%3)*.015),material(i%5===0?orange:ink,.8));root.add(shard);shards.push(shard);}
      const haze=Array.from({length:16},(_,i)=>{const m=new THREE.Mesh(new THREE.IcosahedronGeometry(.13,1),material(ink,0));m.position.copy(from).lerp(to,(i+.5)/16).addScaledVector(normal,Math.sin(i*2.4)*.10);root.add(m);return m;});
      await f.tween(100,t=>{seal.rotation.y=t*Math.PI*.7;outer.scale.setScalar(1.25-.25*t);outer.material.opacity=.7*t;inner.material.opacity=t;head.scale.set(.7,1+t*1.8,.7);});
      const fired=new Set();
      await f.tween(260,t=>{
        head.position.lerpVectors(from,to,t);seal.scale.setScalar(1+t*.32);outer.material.opacity=(1-t)*.7;inner.material.opacity=1-t;
        for(const[s,strand]of streaks.entries()){strand.geometry.setDrawRange(0,Math.ceil(t*strand.geometry.index.count));strand.material.opacity=(s===2?.82:.65)*Math.sin(Math.PI*Math.min(1,t*1.1));}
        for(const[i,shard]of shards.entries()){const progress=Math.max(0,t-i*.018);shard.position.copy(from).addScaledVector(axis,progress*length).addScaledVector(normal,Math.sin(i*2.4)*(.12+progress*.16));shard.position.y=.65+Math.cos(i*3)*.16;shard.rotation.set(t*5+i,i,t*3);shard.material.opacity=(1-t)*.75;}
        haze.forEach((m,i)=>{m.material.opacity=t>(i+.5)/16?.24:0;});
        for(const hit of event.hits||[]){const entry=f.units.get(hit.target);if(!entry||fired.has(hit.target))continue;const along=entry.group.position.clone().sub(from).dot(axis)/length;if(t>=along){fired.add(hit.target);if(hit.hit){f.impact(hit.target);f.ring(entry.group.position,orange);}else f.evade(hit.target);f.float(hit.target,hit.hit?'−'+hit.damage:'闪避','',event.ability==='shadow_assault'?'暗影穿刺':'');}}
      });
      await f.tween(1000,t=>{head.material.opacity=Math.max(0,1-t*6);ember.material.opacity=head.material.opacity;for(const s of streaks)s.material.opacity=Math.max(0,.16-t);haze.forEach((m,i)=>{m.scale.setScalar(1+t*1.4);m.position.y=.85+t*(.15+(i%3)*.04);m.material.opacity=.24*(1-t);});});dispose(root);
    }else for(const h of event.hits||[])f.float(h.target,h.hit?'−'+h.damage:'闪避','','暗影穿刺');
  }
  async mist(event){
    if(this.reduced)return;const f=this.field,root=new THREE.Group();f.boardGroup.add(root);const clouds=[];sfx.play('mist');
    for(const key of event.cells||[]){const tile=f.tiles.get(key);if(!tile)continue;const center=point([tile.q,tile.r],surfaceY(tile)+.05);const halo=ring(root,.3,ink);halo.position.copy(center);clouds.push(halo);}
    await f.tween(650,t=>{for(const [i,c]of clouds.entries()){const p=Math.max(0,Math.min(1,(t-i*.025)*1.3));c.scale.setScalar(.7+p*2.1);c.material.opacity=Math.sin(p*Math.PI)*.45;c.rotation.z=p*.5;}});dispose(root);
  }
  async throwing(event,fire=false){
    const f=this.field,tile=f.tiles.get(event.center.join(',')),from=(f.units.get(event.actor)?.group.position.clone()||point(event.center,.72)).add(new THREE.Vector3(0,.9,0)),to=point(event.center,surfaceY(tile)+.14);
    const root=new THREE.Group();f.boardGroup.add(root);
    const bomb=new THREE.Mesh(fire?new THREE.CylinderGeometry(.06,.09,.31,8):new THREE.IcosahedronGeometry(.15,1),new THREE.MeshStandardMaterial({color:fire?0x68543c:0x293033,roughness:.7}));root.add(bomb);
    if(fire){const wick=new THREE.Mesh(new THREE.ConeGeometry(.045,.18,5),material(orange));wick.position.y=.2;bomb.add(wick);}
    const ringMark=ring(root,.4,fire?orange:ink);ringMark.position.copy(point(event.center,surfaceY(tile)));sfx.play('grenade.throw');
    try{await f.tween(this.reduced?160:480,t=>{bomb.position.copy(from).lerp(to,t);bomb.position.y+=Math.sin(Math.PI*t)*1.7;bomb.rotation.z=t*5;ringMark.material.opacity=.2+t*.45;});if(!fire)sfx.play('grenade.bounce');}
    finally{dispose(root);}
  }
  async blast(event,fire=false){
    const f=this.field,root=new THREE.Group(),marks=[];f.boardGroup.add(root);
    const center=event.center;sfx.play(fire?'molotov':'explosion');if(!fire){f.effects.fx.shake(.28,500);f.effects.fx.flash('#fff2e2',.4,160);}
    for(const key of event.cells||[]){const tile=f.tiles.get(key);if(!tile)continue;const p=point([tile.q,tile.r],surfaceY(tile)),isCenter=key===center.join(',');
      const disk=new THREE.Mesh(new THREE.CircleGeometry(.63,6),material(fire?0xe36a34:isCenter?0x262a2d:0x9d4a38,fire ? .34 : .18));disk.rotation.x=-Math.PI/2;disk.position.copy(p);root.add(disk);
      const edge=ring(root,isCenter ? .45 : .59,fire?orange:isCenter?ink:0xa9503b,surfaceY(tile)+.02,.035);edge.position.x=p.x;edge.position.z=p.z;marks.push({disk,edge,isCenter});
      if(fire)root.add(fireCell(tile));}
    const hits=new Set();
    try{await f.tween(this.reduced?140:520,t=>{for(const m of marks){m.disk.material.opacity=(fire ? .34 : .18)*(1-t*.35);m.edge.scale.setScalar(.8+t*(m.isCenter?1.2:.7));m.edge.material.opacity=.75*(1-t*.65);}
      for(const hit of event.hits||[]){const entry=f.units.get(hit.target);if(!entry||hits.has(hit.target))continue;hits.add(hit.target);if(hit.damage)f.impact(hit.target);f.float(hit.target,hit.damage?'−'+hit.damage:'','',fire?'灼伤':'爆炸');}});}
    finally{dispose(root);}
  }
  weaponMark(actor){
    if(this.weaponMarks.has(actor))return this.weaponMarks.get(actor);
    if(!this.field.units.has(actor))return null;
    const root=new THREE.Group();root.name='weapon-preview';
    const blade=new THREE.Mesh(new THREE.BoxGeometry(.15,.86,.06),material(0x090b0e));blade.position.y=.16;root.add(blade);
    const point=new THREE.Mesh(new THREE.ConeGeometry(.108,.27,4),material(0x090b0e));point.position.y=.72;root.add(point);
    const guard=new THREE.Mesh(new THREE.BoxGeometry(.50,.08,.08),material(0x090b0e));guard.position.y=-.29;root.add(guard);
    const grip=new THREE.Mesh(new THREE.BoxGeometry(.07,.25,.07),material(0x090b0e));grip.position.y=-.44;root.add(grip);
    this.field.boardGroup.add(root);this.weaponMarks.set(actor,root);return root;
  }
  async manifest(event){
    const mark=this.weaponMark(event.actor);if(!mark)return;
    const f=this.field,origin=f.projectUnit(event.actor),bounds=f.container.getBoundingClientRect(),wash=document.createElement('div');
    wash.className='weapon-wash';wash.style.setProperty('--origin',`${origin.x-bounds.left}px ${origin.y-bounds.top}px`);f.container.append(wash);
    try{await f.tween(this.reduced?180:1100,t=>{const radius=Math.min(1,t*3.5)*Math.hypot(bounds.width,bounds.height);wash.style.clipPath=`circle(${radius}px at var(--origin))`;wash.style.opacity=this.reduced?'0':String(Math.min(.82,t*5)*(1-Math.max(0,(t-.4)/.6)));mark.scale.setScalar(.15+.85*Math.min(1,t*2));});}
    finally{wash.remove();mark.scale.setScalar(1);}
  }
  syncWeapons(units=[]){
    const actors=new Set(units.filter(u=>u.summon?.animation==='weapon-manifest'&&!u.incapacitated).map(u=>u.id));
    for(const [actor,mark]of this.weaponMarks)if(!actors.has(actor)){dispose(mark);this.weaponMarks.delete(actor);}
    for(const actor of actors)this.weaponMark(actor);
  }
  sync(zones=[]){
    const f=this.field,ids=new Set(zones.map(z=>z.id));
    for(const[id,root]of this.zones)if(!ids.has(id)){dispose(root);this.zones.delete(id);}
    for(const zone of zones){const signature=JSON.stringify([zone.kind,zone.cells,zone.center]),previous=this.zones.get(zone.id);if(previous?.userData.signature===signature)continue;if(previous){dispose(previous);this.zones.delete(zone.id);}if(!['mist_lock','fire','grenade'].includes(zone.kind))continue;const root=new THREE.Group();root.name=zone.kind+'-zone';root.userData.signature=signature;
      if(zone.kind==='fire'||zone.kind==='grenade'){
        for(const key of zone.cells||[]){const tile=f.tiles.get(key);if(!tile)continue;if(zone.kind==='fire'){root.add(fireCell(tile));continue;}const p=point([tile.q,tile.r],surfaceY(tile)),center=zone.center?.join(',')===key;
          const disk=new THREE.Mesh(new THREE.CircleGeometry(zone.kind==='grenade' ? .48 : .64,zone.kind==='grenade'?6:5),material(zone.kind==='grenade'?0x30363a:0xd65b31,zone.kind==='grenade' ? .16 : .22));disk.rotation.x=-Math.PI/2;disk.position.copy(p);root.add(disk);
          const edge=ring(root,center ? .40 : .59,ink,surfaceY(tile)+.01,.018);edge.position.x=p.x;edge.position.z=p.z;
          if(center){const marker=new THREE.Mesh(new THREE.IcosahedronGeometry(.13,1),material(ink));marker.position.copy(point([tile.q,tile.r],surfaceY(tile)+.15));root.add(marker);}
        }
        f.boardGroup.add(root);this.zones.set(zone.id,root);continue;
      }
      for(const key of zone.cells){const tile=f.tiles.get(key);if(!tile)continue;const cell=new THREE.Group();cell.position.copy(point([tile.q,tile.r],surfaceY(tile)+.03));root.add(cell);
        const edge=ring(cell,.76,0x6c727a,0,.012);edge.material.opacity=.35;
        for(let i=0;i<3;i++){
          const shader=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,uniforms:{time:{value:0},seed:{value:i+tile.q*.71+tile.r*.37},alpha:{value:.22}},
            vertexShader:'varying vec2 vUv; void main(){vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
            fragmentShader:'varying vec2 vUv; uniform float time; uniform float seed; uniform float alpha; void main(){vec2 p=(vUv-.5)*2.; float r=length(p); float n=sin(p.x*6.+time*.4+seed)*cos(p.y*5.-time*.35+seed); float a=(1.-smoothstep(.15,1.,r+n*.1))*alpha; gl_FragColor=vec4(vec3(.10,.12,.145),a);}' });
          const haze=new THREE.Mesh(new THREE.PlaneGeometry(1.9,1.9),shader);haze.rotation.x=-Math.PI/2;haze.rotation.z=i*1.1;haze.position.y=.06+i*.18;cell.add(haze);
        }
      }
      f.boardGroup.add(root);this.zones.set(zone.id,root);
    }
  }
  tick(time){const seconds=this.reduced?0:time/1000;this.fx.tick(seconds);for(const root of this.zones.values())root.traverse(o=>{if(o.material?.uniforms?.time)o.material.uniforms.time.value=seconds;
    if(o.userData.ember){const seed=o.userData.ember.seed,t=(seconds*.65+seed)%1;o.position.set(Math.sin(seed+seconds)*.32,.12+t*1.65,Math.cos(seed*2)*.3);o.material.opacity=(1-t)*.8;}
    if(o.userData.smoke){const t=(seconds*.3+o.userData.smoke.seed)%1;o.position.y=1.1+t*.7;o.material.opacity=(1-t)*.14;}
  });for(const[actor,mark]of this.weaponMarks){const entry=this.field.units.get(actor);mark.visible=!!entry?.group.visible;if(entry){mark.position.copy(entry.group.position);const angle=Math.atan2(this.field.camera.position.x-this.field.pan.x,this.field.camera.position.z-this.field.pan.z);mark.position.x+=Math.cos(angle)*.64;mark.position.z-=Math.sin(angle)*.64;mark.position.y+=.95;mark.rotation.set(0,angle,-.16);}}}
  clear(){for(const root of [...this.zones.values(),...this.weaponMarks.values()])dispose(root);this.zones.clear();this.weaponMarks.clear();this.fx.clear();}
}
