import * as THREE from 'three';
import { sfx } from './audio.js';

// Reusable spectacle primitives for the battlefield. Everything here is pure
// presentation: it receives committed events and never touches game state.
// Each `fx.*` returns a Promise that resolves when its choreography finishes;
// `FX_HANDLERS` maps server `animation` keys to a choreography.

export const PALETTE = {
  ember:0xff8a3d, flame:0xff5a1f, gold:0xffc46b, white:0xffffff, ink:0x22262b, graphite:0x5a646b,
  thunder:0x9fd8ff, thunderCore:0xe8f7ff, frost:0x9fe3ff, frostDeep:0x3f7fb3, heal:0x8be89d, healDeep:0x2f9e5c,
  void:0x4b2c7a, voidCore:0xc89bff, aegis:0xffe3a6, blood:0xc73a3a, rift:0x8e2bb0, time:0x8fd4ff,
};
const MAT = (color,opacity=1,extra={})=>new THREE.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false,side:THREE.DoubleSide,toneMapped:false,...extra});
const ADD = (color,opacity=1)=>MAT(color,opacity,{blending:THREE.AdditiveBlending});
export const ease={out:t=>1-Math.pow(1-t,3),in:t=>t*t*t,inOut:t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2,back:t=>{const c=1.70158;return 1+(c+1)*Math.pow(t-1,3)+c*Math.pow(t-1,2);},bounce:t=>Math.sin(Math.PI*t)};
const rnd=(a,b)=>a+Math.random()*(b-a);
const axialToWorld=([q,r],y=0)=>new THREE.Vector3(1.5*.94*q,y,Math.sqrt(3)*.94*(r+q/2));

function dispose(root){root.removeFromParent();root.traverse(o=>{o.geometry?.dispose();if(o.material)for(const m of [].concat(o.material))m.dispose();});}
function faceCamera(obj,camera){obj.quaternion.copy(camera.quaternion);}

// ---------------------------------------------------------------- shaders ---
const NOISE=`float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*noise(p);p*=2.1;a*=.5;}return v;}`;
const VERT=`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
function shaderDisc(color1,color2,frag,uniforms={}){
  return new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,toneMapped:false,blending:THREE.AdditiveBlending,
    uniforms:{time:{value:0},progress:{value:0},alpha:{value:1},c1:{value:new THREE.Color(color1)},c2:{value:new THREE.Color(color2)},...uniforms},
    vertexShader:VERT,fragmentShader:`varying vec2 vUv;uniform float time,progress,alpha;uniform vec3 c1,c2;${NOISE}\n${frag}`});
}
const FRAG={
  runeRing:`void main(){vec2 p=(vUv-.5)*2.;float r=length(p);float a=atan(p.y,p.x);
    float ring=smoothstep(.02,.0,abs(r-.82))+smoothstep(.02,.0,abs(r-.62))*.7;
    float ticks=step(.92,fract(a*5.73+time*.4))*smoothstep(.72,.62,abs(r-.72)*8.);
    float glyph=step(.86,noise(vec2(a*4.+time*.7,r*9.)))*smoothstep(.0,.08,.78-abs(r-.72)*5.);
    float v=(ring+ticks*.8+glyph*.9)*smoothstep(1.,.9,r)*alpha;vec3 col=mix(c1,c2,glyph);
    if(v<.01)discard;gl_FragColor=vec4(col,v);}`,
  shock:`void main(){vec2 p=(vUv-.5)*2.;float r=length(p);float w=.08+progress*.12;
    float edge=smoothstep(w,0.,abs(r-progress))*(1.-progress);float inner=smoothstep(progress,progress-.35,r)*.25*(1.-progress);
    float v=(edge+inner)*alpha;if(v<.01)discard;gl_FragColor=vec4(mix(c2,c1,edge),v);}`,
  flame:`void main(){float y=vUv.y;float n=fbm(vec2(vUv.x*4.+time*.5,y*5.-time*3.));
    float x=(vUv.x-.5)*2.+sin(y*6.-time*5.)*.12*y;float width=(1.-y)*(.7+n*.5);
    float a=(1.-smoothstep(width-.2,width+.05,abs(x)))*smoothstep(0.,.1,y)*(1.-smoothstep(.65,1.,y));
    float core=clamp((1.-abs(x)*2.2)*(1.-y*1.3),0.,1.);vec3 col=mix(c1,c2,core);a*=alpha;if(a<.02)discard;gl_FragColor=vec4(col,a);}`,
  nebula:`void main(){vec2 p=(vUv-.5)*2.;float r=length(p);float a=atan(p.y,p.x);
    float swirl=fbm(vec2(a*2.+time*.6-r*4.,r*3.-time*.8));float disc=smoothstep(1.,.2,r);
    float hole=smoothstep(.12,.3,r);float v=disc*hole*(swirl*.9+.2)*alpha;vec3 col=mix(c1,c2,swirl*swirl);
    if(v<.02)discard;gl_FragColor=vec4(col,v);}`,
  rain:`void main(){vec2 p=vUv;float drops=0.;for(int i=0;i<3;i++){float fi=float(i);float x=floor(p.x*14.+fi*3.7);float t=fract(p.y*1.-time*(1.2+fi*.3)+hash(vec2(x,fi)));drops+=smoothstep(.9,1.,t)*step(.6,hash(vec2(x,fi+2.)));}
    float v=drops*alpha*smoothstep(0.,.2,p.y)*smoothstep(1.,.8,p.y);if(v<.02)discard;gl_FragColor=vec4(mix(c1,c2,p.y),v);}`,
  frostFloor:`void main(){vec2 p=(vUv-.5)*2.;float r=length(p);float a=atan(p.y,p.x);
    float crystals=step(.78,noise(vec2(a*6.+floor(r*6.)*1.7,r*12.)));float ring=smoothstep(.04,0.,abs(r-progress))*1.2;
    float fill=smoothstep(progress,progress-.5,r)*(.35+crystals*.6);float v=(ring+fill)*smoothstep(1.,.95,r)*alpha;
    if(v<.02)discard;gl_FragColor=vec4(mix(c1,c2,crystals),v);}`,
  clock:`void main(){vec2 p=(vUv-.5)*2.;float r=length(p);float a=atan(p.y,p.x)+3.14159;
    float ring=smoothstep(.015,0.,abs(r-.8))+smoothstep(.015,0.,abs(r-.55))*.6;
    float hand=smoothstep(.05,0.,abs(sin(a-time*2.)))*step(r,.75)*step(.2,r);
    float ticks=step(.95,fract(a*1.91))*smoothstep(.1,.0,abs(r-.7)-.06);
    float v=(ring+hand+ticks)*smoothstep(1.,.95,r)*alpha;if(v<.02)discard;gl_FragColor=vec4(mix(c1,c2,hand),v);}`,
};

// ------------------------------------------------------------ primitives ---
export class FX{
  constructor(field){this.field=field;this.reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;this.live=new Set();this.speed=1;}
  get root(){return this.field.boardGroup;}
  get camera(){return this.field.camera;}
  tween(ms,fn){return this.field.tween(this.reduced?Math.min(ms,80):ms/this.speed,fn);}
  group(){const g=new THREE.Group();this.root.add(g);this.live.add(g);return g;}
  done(g){this.live.delete(g);dispose(g);}
  at(cell,y=0){const t=this.field.tiles.get(Array.isArray(cell)?cell.join(','):cell);const p=axialToWorld(Array.isArray(cell)?cell:cell.split(',').map(Number));p.y=y+(t?.surfaceY??.365);return p;}
  unitPos(id,y=0){const e=this.field.units.get(id);if(!e)return null;const p=e.group.position.clone();p.y+=y;return p;}
  tick(seconds){for(const g of this.live)g.traverse(o=>{if(o.material?.uniforms?.time)o.material.uniforms.time.value=seconds;});}
  clear(){for(const g of [...this.live])this.done(g);}

  /** Camera shake: amplitude in world units, decays over ms. */
  shake(amp=.18,ms=360){if(this.reduced)return Promise.resolve();const f=this.field;f.shake={amp,start:performance.now(),ms};return this.tween(ms,()=>{});}
  /** Full-screen flash overlay via DOM. */
  flash(color='#fff',opacity=.5,ms=180){if(this.reduced)return Promise.resolve();const el=document.createElement('div');el.className='fx-flash';el.style.background=color;el.style.opacity=opacity;this.field.container.append(el);return this.tween(ms,t=>{el.style.opacity=String(opacity*(1-t));}).then(()=>el.remove());}
  /** Brief slow-motion of the whole scene clock (purely cosmetic). */
  async hitstop(ms=90){if(this.reduced)return;this.field.timeScale=.08;await this.tween(ms,()=>{});this.field.timeScale=1;}

  /** Expanding shockwave disc on the floor. */
  async shockwave(pos,color=PALETTE.ember,radius=2.2,ms=620,color2=PALETTE.white){const g=this.group();const m=new THREE.Mesh(new THREE.PlaneGeometry(radius*2,radius*2),shaderDisc(color,color2,FRAG.shock));m.rotation.x=-Math.PI/2;m.position.copy(pos);m.position.y+=.02;g.add(m);await this.tween(ms,t=>{m.material.uniforms.progress.value=ease.out(t);m.material.uniforms.alpha.value=1-t*t;});this.done(g);}
  /** Rotating rune circle that fades in, holds, and fades out. */
  async runeCircle(pos,color=PALETTE.ember,radius=1.2,ms=900,color2=PALETTE.gold,hold=.5){const g=this.group();const m=new THREE.Mesh(new THREE.PlaneGeometry(radius*2,radius*2),shaderDisc(color,color2,FRAG.runeRing));m.rotation.x=-Math.PI/2;m.position.copy(pos);m.position.y+=.03;g.add(m);await this.tween(ms,t=>{const a=t<.2?t/.2:t>1-(1-hold)*.5?(1-t)/((1-hold)*.5):1;m.material.uniforms.alpha.value=Math.min(1,a);m.rotation.z=t*1.6;m.scale.setScalar(.85+ease.out(Math.min(1,t*3))*.15);});this.done(g);}
  /** Vertical light pillar. */
  async pillar(pos,color=PALETTE.gold,height=4.5,ms=800,radius=.35){const g=this.group();const cyl=new THREE.Mesh(new THREE.CylinderGeometry(radius*.7,radius,height,24,1,true),ADD(color,.55));cyl.position.copy(pos);cyl.position.y+=height/2;g.add(cyl);const core=new THREE.Mesh(new THREE.CylinderGeometry(radius*.25,radius*.4,height,12,1,true),ADD(PALETTE.white,.8));core.position.copy(cyl.position);g.add(core);await this.tween(ms,t=>{const s=t<.25?ease.out(t/.25):1-ease.in((t-.25)/.75);cyl.scale.set(s,1,s);core.scale.set(s,1,s);cyl.material.opacity=.55*s;core.material.opacity=.8*s;cyl.rotation.y=t*2;});this.done(g);}
  /** Glowing sphere that pulses. */
  orb(pos,color=PALETTE.ember,radius=.2){const g=this.group();const o=new THREE.Mesh(new THREE.SphereGeometry(radius,20,16),ADD(color,.95));o.position.copy(pos);g.add(o);const halo=new THREE.Mesh(new THREE.SphereGeometry(radius*1.9,20,16),ADD(color,.25));o.add(halo);return {group:g,mesh:o,halo};}
  /** Sparks burst outward from a point. */
  async sparks(pos,color=PALETTE.ember,count=24,ms=600,speed=3,gravity=6,size=.05){const g=this.group();const parts=[];for(let i=0;i<count;i++){const m=new THREE.Mesh(new THREE.TetrahedronGeometry(size*rnd(.6,1.4)),ADD(i%3?color:PALETTE.white,1));m.position.copy(pos);const a=rnd(0,Math.PI*2),el=rnd(.2,1.2);m.userData.v=new THREE.Vector3(Math.cos(a)*Math.cos(el),Math.sin(el),Math.sin(a)*Math.cos(el)).multiplyScalar(speed*rnd(.5,1.2));g.add(m);parts.push(m);}let last=0;await this.tween(ms,t=>{const dt=(t-last)*ms/1000;last=t;for(const m of parts){m.userData.v.y-=gravity*dt;m.position.addScaledVector(m.userData.v,dt);m.rotation.x+=dt*9;m.rotation.y+=dt*7;m.material.opacity=1-t;m.scale.setScalar(Math.max(.05,1-t));}});this.done(g);}
  /** Lightning bolt between two points (jittered polyline, with glow). */
  bolt(from,to,color=PALETTE.thunder,segments=9,spread=.35){const pts=[from.clone()];const dir=to.clone().sub(from);const n=new THREE.Vector3(-dir.z,0,dir.x).normalize();for(let i=1;i<segments;i++){const p=from.clone().lerp(to,i/segments);p.addScaledVector(n,rnd(-spread,spread));p.y+=rnd(-spread*.5,spread*.5);pts.push(p);}pts.push(to.clone());const curve=new THREE.CatmullRomCurve3(pts,false,'centripetal',.0);const g=this.group();const core=new THREE.Mesh(new THREE.TubeGeometry(curve,segments*3,.03,5,false),ADD(PALETTE.thunderCore,1));const glow=new THREE.Mesh(new THREE.TubeGeometry(curve,segments*3,.11,6,false),ADD(color,.35));g.add(core,glow);return {group:g,core,glow};}
  /** Projectile travelling from a to b with a trailing ribbon. */
  async projectile(from,to,color=PALETTE.ember,ms=320,arc=0,radius=.12){const g=this.group();const head=new THREE.Mesh(new THREE.SphereGeometry(radius,16,12),ADD(PALETTE.white,1));const halo=new THREE.Mesh(new THREE.SphereGeometry(radius*2.2,16,12),ADD(color,.45));head.add(halo);g.add(head);const trail=[];for(let i=0;i<8;i++){const t=new THREE.Mesh(new THREE.SphereGeometry(radius*(1-i/9),8,6),ADD(color,.5*(1-i/8)));g.add(t);trail.push(t);}const history=[];await this.tween(ms,t=>{const p=from.clone().lerp(to,t);p.y+=Math.sin(Math.PI*t)*arc;head.position.copy(p);history.unshift(p.clone());if(history.length>16)history.pop();trail.forEach((m,i)=>{const h=history[Math.min(history.length-1,i*2)];if(h)m.position.copy(h);});});this.done(g);}
  /** Rising translucent flame plane cluster at a cell. */
  flames(pos,color1=PALETTE.flame,color2=PALETTE.gold,count=3,height=1.3){const g=this.group();for(let i=0;i<count;i++){const m=new THREE.Mesh(new THREE.PlaneGeometry(.75,height),shaderDisc(color1,color2,FRAG.flame));m.position.copy(pos);m.position.x+=Math.sin(i*2.1)*.22;m.position.z+=Math.cos(i*2.1)*.22;m.position.y+=height/2;m.rotation.y=i*Math.PI/count;g.add(m);}return g;}
  /** Falling boulder with shadow that hits a cell. */
  async meteor(pos,color=PALETTE.flame,ms=520){const g=this.group();const rock=new THREE.Mesh(new THREE.DodecahedronGeometry(.42,0),new THREE.MeshStandardMaterial({color:0x2a2420,roughness:.95,emissive:new THREE.Color(color),emissiveIntensity:1.5}));const fire=new THREE.Mesh(new THREE.SphereGeometry(.65,16,12),ADD(color,.4));rock.add(fire);const shadow=new THREE.Mesh(new THREE.CircleGeometry(.55,24),MAT(0x000000,.0));shadow.rotation.x=-Math.PI/2;shadow.position.copy(pos);shadow.position.y+=.015;g.add(rock,shadow);const start=pos.clone().add(new THREE.Vector3(2.4,7.5,-1.8));await this.tween(ms,t=>{const k=ease.in(t);rock.position.lerpVectors(start,pos,k);rock.position.y+=.3;rock.rotation.x+=.2;rock.rotation.z+=.13;shadow.material.opacity=.45*k;shadow.scale.setScalar(.3+k*.7);});this.done(g);}
  /** Beam/laser between two points that brightens then fades (geometry is in world space, so only opacity animates). */
  async beam(from,to,color=PALETTE.flame,ms=420,width=.22,color2=PALETTE.gold){const g=this.group();const curve=new THREE.LineCurve3(from,to);const core=new THREE.Mesh(new THREE.TubeGeometry(curve,2,width*.35,8,false),ADD(PALETTE.white,0));const outer=new THREE.Mesh(new THREE.TubeGeometry(curve,2,width,10,false),ADD(color,0));const haze=new THREE.Mesh(new THREE.TubeGeometry(curve,2,width*1.8,10,false),ADD(color2,0));g.add(core,outer,haze);await this.tween(ms,t=>{const s=t<.2?ease.out(t/.2):1-ease.in((t-.2)/.8);core.material.opacity=s;outer.material.opacity=.55*s;haze.material.opacity=.18*s*(1+Math.sin(t*40)*.2);});this.done(g);}
  /** Rotating crescent slashes around a unit. */
  async slashes(pos,color=PALETTE.white,count=6,ms=520,radius=.95,color2=PALETTE.ember){const g=this.group();const arcs=[];for(let i=0;i<count;i++){const shape=new THREE.Shape();shape.absarc(0,0,radius,0,Math.PI*.55,false);shape.absarc(0,0,radius*.8,Math.PI*.55,0,true);const m=new THREE.Mesh(new THREE.ShapeGeometry(shape,24),ADD(i%2?color:color2,.9));m.rotation.x=-Math.PI/2;m.rotation.z=i*(Math.PI*2/count);m.position.copy(pos);m.position.y+=.5+(i%3)*.25;g.add(m);arcs.push(m);}await this.tween(ms,t=>{for(const [i,m]of arcs.entries()){m.rotation.z=i*(Math.PI*2/count)+ease.out(t)*Math.PI*1.4;m.material.opacity=.9*Math.sin(Math.PI*Math.min(1,t*1.15));m.scale.setScalar(.6+ease.out(t)*.6);}});this.done(g);}
  /** Swirling nebula disc (void, rift). */
  nebula(pos,color1=PALETTE.void,color2=PALETTE.voidCore,radius=1.6){const g=this.group();const m=new THREE.Mesh(new THREE.PlaneGeometry(radius*2,radius*2),shaderDisc(color1,color2,FRAG.nebula));m.rotation.x=-Math.PI/2;m.position.copy(pos);m.position.y+=.04;g.add(m);return {group:g,mesh:m};}
  /** Rain curtain over a cell. */
  rain(pos,color1=PALETTE.heal,color2=PALETTE.white,height=2.6){const g=this.group();for(let i=0;i<2;i++){const m=new THREE.Mesh(new THREE.PlaneGeometry(1.6,height),shaderDisc(color1,color2,FRAG.rain));m.position.copy(pos);m.position.y+=height/2;m.rotation.y=i*Math.PI/2;g.add(m);}return g;}
  /** Frost floor bloom. */
  async frostFloor(pos,radius=2.3,ms=700){const g=this.group();const m=new THREE.Mesh(new THREE.PlaneGeometry(radius*2,radius*2),shaderDisc(PALETTE.frost,PALETTE.white,FRAG.frostFloor));m.rotation.x=-Math.PI/2;m.position.copy(pos);m.position.y+=.02;g.add(m);await this.tween(ms,t=>{m.material.uniforms.progress.value=ease.out(t);m.material.uniforms.alpha.value=t<.75?1:1-(t-.75)/.25;});this.done(g);}
  /** Ice crystal shards rising around a point. */
  async crystals(pos,count=10,ms=700,color=PALETTE.frost){const g=this.group();const shards=[];for(let i=0;i<count;i++){const h=rnd(.5,1.3);const m=new THREE.Mesh(new THREE.ConeGeometry(rnd(.08,.16),h,5),new THREE.MeshStandardMaterial({color,transparent:true,opacity:.85,roughness:.15,metalness:.1,emissive:new THREE.Color(PALETTE.frostDeep),emissiveIntensity:.5}));const a=i/count*Math.PI*2,r=rnd(.5,1.4);m.position.set(pos.x+Math.cos(a)*r,pos.y,pos.z+Math.sin(a)*r);m.rotation.set(rnd(-.4,.4),a,rnd(-.4,.4));m.userData.h=h;g.add(m);shards.push(m);}await this.tween(ms,t=>{for(const m of shards){const k=t<.3?ease.back(t/.3):t>.75?1-ease.in((t-.75)/.25):1;m.scale.set(1,Math.max(.01,k),1);m.position.y=pos.y+m.userData.h*k/2;m.material.opacity=.85*Math.min(1,k);}});this.done(g);}
  /** Bubble shield around a unit. */
  async bubble(pos,color=PALETTE.aegis,ms=1100,radius=.95){const g=this.group();const s=new THREE.Mesh(new THREE.SphereGeometry(radius,32,24),new THREE.MeshPhysicalMaterial({color,transparent:true,opacity:.22,roughness:.1,metalness:0,transmission:.3,thickness:.4,emissive:new THREE.Color(color),emissiveIntensity:.3,side:THREE.DoubleSide,depthWrite:false}));s.position.copy(pos);s.position.y+=.85;g.add(s);const rim=new THREE.Mesh(new THREE.SphereGeometry(radius*1.02,32,24),ADD(color,.18));rim.position.copy(s.position);g.add(rim);const ring=new THREE.Mesh(new THREE.TorusGeometry(radius*.9,.02,8,64),ADD(PALETTE.white,.9));ring.rotation.x=Math.PI/2;ring.position.copy(s.position);g.add(ring);await this.tween(ms,t=>{const k=t<.25?ease.back(t/.25):t>.7?1-ease.in((t-.7)/.3):1;s.scale.setScalar(Math.max(.01,k));rim.scale.setScalar(Math.max(.01,k));ring.position.y=pos.y+.85+Math.sin(t*Math.PI*2)*radius*.8;ring.scale.setScalar(Math.max(.01,Math.cos(t*Math.PI*2)*.9+.1)*k);rim.material.opacity=.18*Math.min(1,k)*(1+Math.sin(t*20)*.3);});this.done(g);}
  /** Ground crack lines radiating from a point. */
  async cracks(pos,color=PALETTE.ember,count=7,length=2.4,ms=700){const g=this.group();const lines=[];for(let i=0;i<count;i++){const a=i/count*Math.PI*2+rnd(-.25,.25);const pts=[pos.clone()];let cur=pos.clone();for(let s=1;s<=4;s++){cur=cur.clone().add(new THREE.Vector3(Math.cos(a+rnd(-.5,.5))*length/4,0,Math.sin(a+rnd(-.5,.5))*length/4));pts.push(cur);}const geo=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),12,.04,4,false);const m=new THREE.Mesh(geo,ADD(color,1));m.position.y+=.03;g.add(m);lines.push({m,count:geo.index.count});}await this.tween(ms,t=>{for(const l of lines){l.m.geometry.setDrawRange(0,Math.ceil(ease.out(Math.min(1,t*1.6))*l.count));l.m.material.opacity=t<.6?1:1-(t-.6)/.4;}});this.done(g);}
  /** Expanding ring of translucent planes (sonic roar). */
  async roarRings(pos,color=PALETTE.gold,count=3,ms=800,radius=2.8){const g=this.group();const rings=[];for(let i=0;i<count;i++){const m=new THREE.Mesh(new THREE.TorusGeometry(1,.035,8,72),ADD(color,.9));m.rotation.x=-Math.PI/2;m.position.copy(pos);m.position.y+=.9;g.add(m);rings.push(m);}await this.tween(ms,t=>{rings.forEach((m,i)=>{const k=Math.max(0,Math.min(1,(t-i*.15)/(1-i*.15)));m.scale.setScalar(.1+ease.out(k)*radius);m.material.opacity=.9*(1-k);m.position.y=pos.y+.9-k*.5;});});this.done(g);}
  /** Shattered stone chunks flying upward (quake / impact). */
  async debris(pos,count=16,ms=800,color=0xcfd3d2){const g=this.group();const parts=[];for(let i=0;i<count;i++){const m=new THREE.Mesh(new THREE.DodecahedronGeometry(rnd(.06,.16),0),new THREE.MeshStandardMaterial({color,roughness:.9,flatShading:true}));m.castShadow=true;m.position.copy(pos);m.position.x+=rnd(-.8,.8);m.position.z+=rnd(-.8,.8);m.userData.v=new THREE.Vector3(rnd(-1.2,1.2),rnd(2.5,5),rnd(-1.2,1.2));g.add(m);parts.push(m);}let last=0;await this.tween(ms,t=>{const dt=(t-last)*ms/1000;last=t;for(const m of parts){m.userData.v.y-=9*dt;m.position.addScaledVector(m.userData.v,dt);m.rotation.x+=dt*6;m.rotation.z+=dt*4;if(m.position.y<pos.y)m.position.y=pos.y;if(t>.7)m.scale.setScalar(Math.max(.01,1-(t-.7)/.3));}});this.done(g);}
  /** Ghost silhouette: duplicate of a unit's meshes, translucent, fades.
   *  Geometry is shared with the live piece, so only our own materials are disposed. */
  async ghost(unitId,color=PALETTE.time,ms=600,offset=new THREE.Vector3()){const e=this.field.units.get(unitId);if(!e)return;const g=new THREE.Group();this.root.add(g);this.live.add(g);const mats=[];const clone=e.group.clone(true);clone.traverse(o=>{if(o.isLineSegments||o.geometry?.type==='PlaneGeometry'){o.visible=false;return;}if(o.isMesh){o.material=ADD(color,.5);o.castShadow=false;o.receiveShadow=false;mats.push(o.material);}});clone.position.add(offset);g.add(clone);await this.tween(ms,t=>{for(const m of mats)m.opacity=.5*(1-t);clone.position.y+=.002;});this.live.delete(g);g.removeFromParent();for(const m of mats)m.dispose();}
  /** Tint a unit's materials briefly (emissive pulse). */
  tint(unitId,color=0xff7842,ms=300,intensity=.6){const e=this.field.units.get(unitId);if(!e)return Promise.resolve();const old=[];e.group.traverse(o=>{if(o.isMesh&&o.material.emissive){old.push([o,o.material]);o.material=o.material.clone();o.material.emissive.setHex(color);o.material.emissiveIntensity=intensity;}});return this.tween(ms,t=>{for(const[o]of old)o.material.emissiveIntensity=(1-t)*intensity;}).then(()=>{for(const[o,m]of old){o.material.dispose();o.material=m;}});}
  /** Knockback nudge on a unit (returns to place). */
  async recoil(unitId,dir,amount=.25,ms=240){const e=this.field.units.get(unitId);if(!e)return;const base=e.group.position.clone();await this.tween(ms,t=>{const k=Math.sin(Math.PI*t);e.group.position.copy(base).addScaledVector(dir,k*amount);e.group.rotation.x=-k*.18;});e.group.position.copy(base);e.group.rotation.x=0;}
  /** Squash & stretch hop. */
  async hop(unitId,height=.35,ms=260){const e=this.field.units.get(unitId);if(!e)return;const y=e.group.position.y;await this.tween(ms,t=>{const k=Math.sin(Math.PI*t);e.group.position.y=y+k*height;e.group.scale.set(1-k*.08,1+k*.12,1-k*.08);});e.group.position.y=y;e.group.scale.set(1,1,1);}
  /** Floating text helper proxied to the field. */
  text(unitId,text,cls='',sub=''){this.field.float(unitId,text,cls,sub);}
  /** Floating text at a cell instead of a unit. */
  textAt(pos,text,cls=''){const f=this.field;const p=pos.clone();p.y+=1.4;p.applyMatrix4(f.boardGroup.matrixWorld);const pt=p.project(f.camera),el=document.createElement('div');el.className=`float-number ${cls}`;el.style.left=`${(pt.x*.5+.5)*f.container.clientWidth}px`;el.style.top=`${(-pt.y*.5+.5)*f.container.clientHeight}px`;el.textContent=text;f.labels.append(el);setTimeout(()=>el.remove(),1500);}
  /** Sound helper: pan follows a unit or a world position. */
  sound(name,at=null,intensity=1){let pan=0;if(typeof at==='string')pan=this.field.panOf(at);else if(at){const p=at.clone().applyMatrix4(this.field.boardGroup.matrixWorld).project(this.camera);pan=THREE.MathUtils.clamp(p.x*.8,-.9,.9);}sfx.play(name,{pan,intensity});}
}

// ---------------------------------------------------- hit bookkeeping ---
function applyHits(fx,event,label,opts={}){
  for(const h of event.hits||[]){
    if(!fx.field.units.has(h.target))continue;
    if(h.heal!=null){fx.text(h.target,'+'+h.heal,'heal-number',label);fx.tint(h.target,PALETTE.healDeep,420,.5);continue;}
    if(h.hit===false){fx.field.evade(h.target);fx.text(h.target,'闪避','',label);continue;}
    if(h.damage){fx.field.impact(h.target,h.damage>=12);fx.text(h.target,'−'+h.damage,opts.cls||(h.damage>=12?'crit':''),label);}
    if(h.status)fx.text(h.target,h.status,'status-number','');
    if(opts.dir)fx.recoil(h.target,opts.dir,.22);
  }
}
const towards=(a,b)=>b.clone().sub(a).setY(0).normalize();

// ------------------------------------------------------ choreographies ---
export const FX_HANDLERS={
  async 'thunder-chain'(fx,e){
    const path=(e.trajectory||[]).map(c=>fx.at(c,.9));if(path.length<2)return;
    const first=fx.field.units.get(e.actor);if(first)fx.tint(e.actor,PALETTE.thunder,300,.5);
    fx.sound('cast.charge',e.actor);await fx.flash('#cfeeff',.25,120);
    for(let i=1;i<path.length;i++){
      const b=fx.bolt(path[i-1],path[i]);const b2=fx.bolt(path[i-1],path[i],PALETTE.thunderCore,7,.2);
      const hit=(e.hits||[])[i-1];const hitPos=path[i].clone().setY(path[i].y-.9);
      fx.sound(i===1?'thunder':'thunder.jump',path[i]);
      fx.sparks(hitPos.clone().setY(hitPos.y+.9),PALETTE.thunder,18,500,3.5,4,.04);
      if(hit)applyHits(fx,{hits:[hit]},i===1?'雷链':'雷链跳跃');
      await fx.tween(110,t=>{b.core.material.opacity=1-t*.5;b.glow.material.opacity=.35*(1-t);b2.core.material.opacity=1-t;});
      fx.done(b.group);fx.done(b2.group);await fx.tween(50,()=>{});
    }
    fx.shake(.08,200);
  },
  async 'flame-lance'(fx,e){
    const path=(e.trajectory||[]);if(path.length<2)return;
    const from=fx.at(path[0],.85),to=fx.at(path.at(-1),.85),dir=towards(from,to);
    fx.sound('cast.charge',e.actor);await fx.runeCircle(fx.at(path[0]),PALETTE.flame,.9,380,PALETTE.gold,.7);
    fx.sound('flame',from);const beam=fx.beam(from,to,PALETTE.flame,520,.26);
    const cells=path.slice(1);
    for(const [i,c] of cells.entries()){setTimeout(()=>{const g=fx.flames(fx.at(c),PALETTE.flame,PALETTE.gold,2,1.1);fx.tween(650,t=>{g.traverse(o=>{if(o.material?.uniforms)o.material.uniforms.alpha.value=1-t;});}).then(()=>fx.done(g));},i*45/fx.speed);}
    setTimeout(()=>applyHits(fx,e,'炎枪',{dir}),200/fx.speed);
    fx.shake(.1,300);await beam;
  },
  async 'frost-nova'(fx,e){
    const c=fx.at(e.center);fx.sound('frost',c);await fx.flash('#dff5ff',.3,140);
    fx.frostFloor(c,2.4,750);fx.crystals(c,12,800);fx.shockwave(c,PALETTE.frost,2.4,600,PALETTE.white);
    await fx.tween(200,()=>{});applyHits(fx,e,'霜爆');await fx.tween(500,()=>{});
  },
  async 'meteor-call'(fx,e){
    const c=fx.at(e.center);fx.sound('cast.charge',e.actor);await fx.runeCircle(c,PALETTE.flame,1.4,500,PALETTE.gold,.6);
    fx.sound('meteor.fall',c);await fx.meteor(c,PALETTE.flame,560);
    fx.sound('meteor.impact',c);fx.flash('#ffd9b0',.55,220);fx.shake(.32,520);fx.hitstop(70);
    fx.shockwave(c,PALETTE.flame,3,700,PALETTE.gold);fx.debris(c,22,900);fx.sparks(c.clone().setY(c.y+.4),PALETTE.gold,40,900,5,7,.06);fx.cracks(c,8,2.6,800);
    applyHits(fx,e,'陨落',{cls:'crit'});
    for(const k of e.cells||[]){const g=fx.flames(fx.at(k),PALETTE.flame,PALETTE.gold,2,1);fx.tween(900,t=>{g.traverse(o=>{if(o.material?.uniforms)o.material.uniforms.alpha.value=1-t;});}).then(()=>fx.done(g));}
    await fx.tween(700,()=>{});
  },
  async 'heal-rain'(fx,e){
    const c=fx.at(e.center);fx.sound('heal.rain',c);const rune=fx.runeCircle(c,PALETTE.heal,1.6,1400,PALETTE.white,.7);
    const curtains=(e.cells||[]).map(k=>fx.rain(fx.at(k)));fx.pillar(c,PALETTE.heal,4,1100,.5);
    await fx.tween(450,()=>{});fx.sound('heal',c);applyHits(fx,e,'愈雨');
    for(const k of e.cells||[])fx.sparks(fx.at(k,.2),PALETTE.heal,8,900,1.2,-1.5,.035);
    await fx.tween(650,t=>{for(const g of curtains)g.traverse(o=>{if(o.material?.uniforms)o.material.uniforms.alpha.value=1-t;});});
    for(const g of curtains)fx.done(g);await rune;
  },
  async 'aegis-shield'(fx,e){
    const target=(e.targets||[])[0];const pos=fx.unitPos(target)||fx.at(e.center);
    fx.sound('shield',pos);fx.runeCircle(pos,PALETTE.aegis,1,900,PALETTE.white,.6);fx.pillar(pos,PALETTE.aegis,3.2,700,.3);
    await fx.tween(200,()=>{});if(target)fx.text(target,'圣盾','status-number');
    await fx.bubble(pos,PALETTE.aegis,1100);
  },
  async 'void-pull'(fx,e){
    const c=fx.at(e.center);const neb=fx.nebula(c,PALETTE.void,PALETTE.voidCore,1.9);const orb=fx.orb(c.clone().setY(c.y+1.1),PALETTE.voidCore,.18);
    fx.sound('void',c);await fx.tween(350,t=>{neb.mesh.material.uniforms.alpha.value=t;orb.mesh.scale.setScalar(ease.back(t));});
    // Drag units along their published pull path.
    const moves=(e.pulled||[]).map(p=>{const en=fx.field.units.get(p.target);if(!en)return null;const from=fx.at(p.path[0]).setY(en.group.position.y),to=fx.at(p.path.at(-1)).setY(en.group.position.y);return {en,from,to};}).filter(Boolean);
    if(moves.length)fx.sound('void.pull',c);
    await fx.tween(420,t=>{const k=ease.inOut(t);for(const m of moves){m.en.group.position.lerpVectors(m.from,m.to,k);m.en.group.rotation.y+=.1;}neb.mesh.rotation.z-=.08;});
    for(const m of moves)m.en.group.rotation.y=-.30;
    fx.flash('#d9c6ff',.3,160);fx.shockwave(c,PALETTE.voidCore,2.6,600,PALETTE.void);fx.shake(.14,300);
    applyHits(fx,e,'虚空牵引');
    await fx.tween(450,t=>{neb.mesh.material.uniforms.alpha.value=1-t;orb.mesh.scale.setScalar(1-t);});fx.done(neb.group);fx.done(orb.group);
  },
  async 'blink-step'(fx,e){
    const tp=e.teleport;if(!tp)return;const en=fx.field.units.get(tp.actor);if(!en)return;
    const from=fx.at(tp.origin).setY(en.group.position.y),to=fx.at(tp.destination).setY(en.group.position.y);
    fx.ghost(tp.actor,PALETTE.time,700);fx.sparks(from.clone().setY(from.y+.8),PALETTE.time,16,500,2,2,.04);fx.sound('blink.out',from);
    await fx.tween(140,t=>{en.group.scale.set(1-t,1+t*.6,1-t);});
    en.group.position.copy(to);fx.pillar(to,PALETTE.time,2.6,420,.25);fx.sound('blink.in',to);
    await fx.tween(200,t=>{const k=ease.back(t);en.group.scale.set(k,1+(1-k)*.6,k);});en.group.scale.set(1,1,1);
    fx.sparks(to.clone().setY(to.y+.8),PALETTE.time,16,500,2,2,.04);
  },
  async 'blade-storm'(fx,e){
    const c=fx.unitPos(e.actor)||fx.at(e.center);
    fx.tint(e.actor,PALETTE.ember,500,.6);fx.hop(e.actor,.3,320);fx.sound('blade.storm',e.actor);
    const s=fx.slashes(c,PALETTE.white,6,560,1.0,PALETTE.ember);fx.shockwave(c,PALETTE.ember,1.8,500);
    await fx.tween(180,()=>{});applyHits(fx,e,'剑岚');fx.shake(.1,250);await s;
  },
  async 'time-ripple'(fx,e){
    const target=(e.targets||[])[0]||e.actor;const pos=fx.unitPos(target)||fx.at(e.center);
    const g=fx.group();const m=new THREE.Mesh(new THREE.PlaneGeometry(2.6,2.6),shaderDisc(PALETTE.time,PALETTE.white,FRAG.clock));m.rotation.x=-Math.PI/2;m.position.copy(pos);m.position.y+=.04;g.add(m);
    fx.ghost(target,PALETTE.time,900,new THREE.Vector3(-.25,0,.1));fx.ghost(target,PALETTE.time,900,new THREE.Vector3(.25,0,-.1));fx.sound('time',target);
    fx.flash('#d8f1ff',.25,200);if(target)fx.text(target,'时隙','status-number');
    await fx.tween(1100,t=>{m.material.uniforms.alpha.value=Math.sin(Math.PI*t);m.scale.setScalar(.8+t*.4);});fx.done(g);
  },
  // Boss kit
  async 'quake'(fx,e){
    const c=fx.unitPos(e.actor)||fx.at(e.center);
    await fx.hop(e.actor,.6,380);fx.sound('boss.quake',c);fx.flash('#ffe6c8',.45,180);fx.shake(.4,650);fx.hitstop(80);
    fx.shockwave(c,PALETTE.ember,3.2,800,PALETTE.gold);fx.cracks(c,10,3,900);fx.debris(c,30,1000);
    await fx.tween(200,()=>{});applyHits(fx,e,'地裂震击');await fx.tween(600,()=>{});
  },
  async 'annihilation-breath'(fx,e){
    const path=e.trajectory||[];if(path.length<2)return;const from=fx.at(path[0],1.3),to=fx.at(path.at(-1),.6),dir=towards(from,to);
    fx.tint(e.actor,PALETTE.rift,700,.8);const orb=fx.orb(from,PALETTE.rift,.25);fx.sound('cast.charge',e.actor);
    await fx.tween(380,t=>{orb.mesh.scale.setScalar(ease.back(t)*1.6);});fx.done(orb.group);
    fx.sound('boss.breath',from);fx.flash('#e9c8ff',.4,180);fx.shake(.22,500);
    const beam=fx.beam(from,to,PALETTE.rift,700,.4,PALETTE.voidCore);
    for(const [i,c] of path.slice(1).entries()){setTimeout(()=>{const g=fx.flames(fx.at(c),PALETTE.rift,PALETTE.voidCore,3,1.4);fx.sparks(fx.at(c,.3),PALETTE.voidCore,10,600,2,4,.04);fx.tween(800,t=>{g.traverse(o=>{if(o.material?.uniforms)o.material.uniforms.alpha.value=1-t;});}).then(()=>fx.done(g));},i*60/fx.speed);}
    setTimeout(()=>applyHits(fx,e,'湮灭吐息',{dir,cls:'crit'}),250/fx.speed);await beam;
  },
  async 'roar'(fx,e){
    const c=fx.unitPos(e.actor)||fx.at(e.center);fx.tint(e.actor,PALETTE.gold,600,.5);fx.hop(e.actor,.25,420);fx.sound('boss.roar',c);
    fx.shake(.16,700);fx.flash('#fff3d6',.25,220);
    const rings=fx.roarRings(c,PALETTE.gold,4,900,3.2);await fx.tween(300,()=>{});
    for(const h of e.hits||[]){if(!fx.field.units.has(h.target))continue;fx.text(h.target,h.hit?'眩晕':'抵抗',h.hit?'status-number':'');if(h.hit)fx.tint(h.target,PALETTE.gold,500,.5);}
    await rings;
  },
  async 'drain'(fx,e){
    const path=e.trajectory||[];if(path.length<2)return;const from=fx.at(path[0],.9),to=fx.at(path.at(-1),1.2);
    const victim=(e.hits||[])[0];if(victim)applyHits(fx,{hits:[victim]},'吸髓');fx.sound('boss.drain',from);
    const g=fx.group();const curve=new THREE.QuadraticBezierCurve3(from,from.clone().lerp(to,.5).setY(2.4),to);const tube=new THREE.Mesh(new THREE.TubeGeometry(curve,24,.07,6,false),ADD(PALETTE.blood,.8));g.add(tube);
    const orbs=Array.from({length:6},(_,i)=>{const o=new THREE.Mesh(new THREE.SphereGeometry(.09,10,8),ADD(PALETTE.blood,1));g.add(o);return o;});
    await fx.tween(650,t=>{tube.material.opacity=.8*Math.sin(Math.PI*t);orbs.forEach((o,i)=>{const k=(t*1.3-i*.08)%1;o.visible=k>=0&&k<=1;o.position.copy(curve.getPoint(Math.max(0,Math.min(1,k))));});});fx.done(g);
    const healer=(e.hits||[]).find(h=>h.heal!=null);if(healer)applyHits(fx,{hits:[healer]},'吸髓');fx.tint(e.actor,PALETTE.blood,400,.5);
  },
  async 'phase-shift'(fx,e){
    const t=e.actor;fx.ghost(t,PALETTE.rift,900,new THREE.Vector3(.3,0,0));fx.ghost(t,PALETTE.rift,900,new THREE.Vector3(-.3,0,0));fx.sound('boss.phase',t);
    fx.tint(t,PALETTE.rift,900,.7);fx.text(t,'虚化','status-number');const pos=fx.unitPos(t);if(pos)await fx.bubble(pos,PALETTE.rift,900,1.4);
  },
  async 'rift-summon'(fx,e){
    const c=fx.unitPos(e.actor)||fx.at(e.center);fx.tint(e.actor,PALETTE.rift,600,.6);fx.sound('boss.summon',c);
    const rune=fx.runeCircle(c,PALETTE.rift,2.2,1200,PALETTE.voidCore,.5);fx.shake(.12,500);
    for(const s of e.summoned||[]){const p=fx.at(s.position);const neb=fx.nebula(p,PALETTE.rift,PALETTE.voidCore,1.1);fx.pillar(p,PALETTE.rift,3,900,.3);fx.tween(900,t=>{neb.mesh.material.uniforms.alpha.value=Math.sin(Math.PI*t);}).then(()=>fx.done(neb.group));fx.textAt(p,s.target_name||'爪牙','status-number');}
    await rune;
  },
};
