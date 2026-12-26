import * as THREE from 'three';
import { TONE, M, stone, paint, hexPts, hexPrism, ngonPrism, box, wedge, plate, platRing, face, ringFace, ringPrism, bar, cone, cyl, octa, tetra, put, inlay, FACTION } from './stone-kit.js';

// ============================================================================
// STYLE LAB · B — piece languages
// Six archetypes (gunner / shield / healer / warlock / beast / boss) built in
// three hard-edged languages. Shared plinth: a white hex plinth with one thin
// faction band (cyan / ochre / slate). Idle: whole piece bobs ≤ 1 cm, one part
// turns slowly. No halos, no floating parts, no emissive.
// ============================================================================

export const ARCHETYPES=['gunner','shield','healer','warlock','beast','boss'];
export const ARCHETYPE_NAMES={gunner:'持枪者',shield:'重盾者',healer:'医者',warlock:'术士',beast:'四足怪',boss:'Boss 巨躯'};
const PLINTH_R={boss:.82,beast:.52};

export function plinth(g,side='party',r=.46){
  const base=put(g,hexPrism(r,.1,.02,Math.PI/6),M.white,0,0,0);
  const band=put(g,ringPrism(hexPts(r*.98,Math.PI/6),hexPts(r*.86,Math.PI/6),.035),stone(FACTION[side]||FACTION.neutral,.55),0,.1,0);band.castShadow=false;band.name='faction-band';
  return .135;
}
const bodyMat=(acc)=>acc;

// ------------------------------------------------------------ B1 statue ---
// 低多边形雕像：Box / Cone 堆叠，像国际象棋但有职业特征。
const B1={
  gunner(g,y){
    put(g,ngonPrism(6,.3,.22,.03),M.pale,0,y);put(g,box(.42,.62,.3,.03),M.white,0,y+.53,0);put(g,box(.3,.16,.3),M.grey,0,y+.92,0);
    put(g,box(.26,.26,.26,.03),M.white,0,y+1.1,0);put(g,wedge(.26,.12,.26),M.ink,0,y+1.23,0,0,Math.PI,0); // visor cap
    const rifle=put(g,box(.07,.95,.07),M.black,.3,y+.75,.18,0,0,-.35);put(g,box(.1,.08,.14),M.orange,.3,y+.75,.18,0,0,-.35);
    return {height:1.45,idle:t=>{rifle.rotation.z=-.35+Math.sin(t*.4)*.03;}};
  },
  shield(g,y){
    put(g,ngonPrism(6,.36,.2,.03),M.pale,0,y);put(g,box(.56,.7,.4,.04),M.white,0,y+.55,0);put(g,box(.3,.24,.3,.03),M.grey,0,y+1.04,0);
    const sh=put(g,plate([[-.36,-.5],[.36,-.5],[.42,.3],[0,.55],[-.42,.3]],.1,.02),M.white,0,y+.62,.3);inlay(g,plate([[-.05,-.3],[.05,-.3],[.05,.3],[-.05,.3]],.012),paint(TONE.orange),0,y+.62,.36);
    put(g,box(.08,.9,.08),M.black,.38,y+.8,-.1,0,0,.1);put(g,box(.3,.2,.2,.02),M.slate,.42,y+1.28,-.1);
    return {height:1.4,idle:t=>{sh.position.y=y+.62+Math.sin(t*.5)*.006;}};
  },
  healer(g,y){
    put(g,cone(.4,1.0,6),M.white,0,y+.5,0,0,Math.PI/6,0);put(g,box(.22,.22,.22,.03),M.white,0,y+1.1,0);put(g,cone(.2,.2,4),M.pale,0,y+1.3,0,0,Math.PI/4,0);
    const staff=put(g,box(.05,1.5,.05),M.ink,-.3,y+.78,.1);const cross=put(g,box(.22,.06,.06),M.orange,-.3,y+1.5,.1);put(g,box(.06,.22,.06),M.orange,-.3,y+1.5,.1);
    return {height:1.55,idle:t=>{cross.rotation.y=t*.3;}};
  },
  warlock(g,y){
    put(g,cone(.42,1.3,4),M.ink,0,y+.65,0,0,Math.PI/4,0);put(g,box(.3,.3,.3,.03),M.white,0,y+1.2,0);put(g,wedge(.3,.22,.3),M.ink,0,y+1.35,0,0,Math.PI,0);
    const gem=put(g,octa(.14),M.cyan,.32,y+1.1,.22);put(g,box(.05,.6,.05),M.black,.32,y+.75,.22);
    return {height:1.6,idle:t=>{gem.rotation.y=t*.5;}};
  },
  beast(g,y){
    put(g,box(.5,.34,.8,.04),M.pale,0,y+.42,0);put(g,wedge(.4,.3,.36),M.white,0,y+.5,.6,0,Math.PI/2,0);
    for(const [x,z] of [[-.18,.25],[.18,.25],[-.18,-.25],[.18,-.25]])put(g,box(.12,.3,.12),M.grey,x,y+.15,z);
    put(g,box(.5,.1,.3),M.ink,0,y+.64,0);const tail=put(g,box(.06,.06,.5),M.pale,0,y+.55,-.6,-.3,0,0);
    for(const x of [-.1,.1])put(g,cone(.05,.14,4),M.orange,x,y+.72,.74,0,Math.PI/4,0);
    return {height:.9,idle:t=>{tail.rotation.x=-.3+Math.sin(t*.6)*.1;}};
  },
  boss(g,y){
    put(g,ngonPrism(6,.7,.3,.04),M.pale,0,y);put(g,box(1.0,1.2,.7,.06),M.white,0,y+.9,0);put(g,box(1.3,.4,.8,.05),M.white,0,y+1.7,0);
    for(const x of [-.72,.72]){put(g,box(.34,1.1,.34,.04),M.pale,x,y+.85,.1);put(g,box(.42,.3,.42,.03),M.grey,x,y+.25,.1);}
    put(g,box(.5,.44,.5,.04),M.ink,0,y+2.1,.08);const crown=put(g,cone(.3,.4,4),M.white,0,y+2.5,0,0,Math.PI/4,0);
    inlay(g,plate([[-.1,-.4],[.1,-.4],[.1,.4],[-.1,.4]],.012),paint(TONE.orange),0,y+1.0,.36);
    return {height:2.75,idle:t=>{crown.rotation.y=Math.PI/4+t*.15;}};
  },
};

// ---------------------------------------------------------- B2 origami ---
// 纸模折纸：薄片拼接，可见折边。
const T=.04;
const B2={
  gunner(g,y){
    // body: two angled plates meeting at a ridge (open fold)
    put(g,plate([[-.26,0],[.26,0],[.18,.7],[-.18,.7]],T),M.white,0,y+.1,.12,-.18,0,0);put(g,plate([[-.26,0],[.26,0],[.18,.7],[-.18,.7]],T),M.pale,0,y+.1,-.12,.18,0,0);
    put(g,wedge(.5,.2,.3),M.white,0,y+.78,0,0,0,0);put(g,plate([[-.14,0],[.14,0],[.14,.26],[-.14,.26]],T),M.white,0,y+.98,0);put(g,wedge(.3,.1,.1),M.ink,0,y+1.24,.08,0,Math.PI,0);
    const rifle=put(g,plate([[-.03,-.5],[.03,-.5],[.03,.5],[-.03,.5]],T),M.black,.3,y+.75,.15,0,0,-.35);put(g,plate([[-.05,-.04],[.05,-.04],[.05,.04],[-.05,.04]],T+.01),M.orange,.3,y+.75,.15,0,0,-.35);
    return {height:1.4,idle:t=>{rifle.rotation.z=-.35+Math.sin(t*.4)*.03;}};
  },
  shield(g,y){
    put(g,plate([[-.32,0],[.32,0],[.22,.75],[-.22,.75]],T),M.white,0,y+.08,.14,-.14,0,0);put(g,plate([[-.32,0],[.32,0],[.22,.75],[-.22,.75]],T),M.pale,0,y+.08,-.14,.14,0,0);
    put(g,wedge(.5,.22,.36),M.white,0,y+.84,0);put(g,plate([[-.13,0],[.13,0],[.13,.26],[-.13,.26]],T),M.grey,0,y+1.0,0);
    // shield: two folded leaves at an angle
    const sh=new THREE.Group();sh.position.set(0,y+.6,.32);g.add(sh);put(sh,plate([[0,-.45],[.4,-.35],[.4,.3],[0,.5]],T),M.white,0,0,0,0,-.35,0);put(sh,plate([[-.4,-.35],[0,-.45],[0,.5],[-.4,.3]],T),M.white,0,0,0,0,.35,0);put(sh,plate([[-.05,-.3],[.05,-.3],[.05,.3],[-.05,.3]],T),M.orange,0,0,.05);
    put(g,plate([[-.04,-.45],[.04,-.45],[.04,.45],[-.04,.45]],T),M.black,.4,y+.85,-.1);put(g,wedge(.3,.18,.16),M.slate,.42,y+1.28,-.1,0,0,0);
    return {height:1.4,idle:t=>{sh.position.y=y+.6+Math.sin(t*.5)*.006;}};
  },
  healer(g,y){
    // a folded cone from four leaves
    for(let i=0;i<4;i++){const a=i*Math.PI/2;const leaf=put(g,plate([[-.3,0],[.3,0],[0,1.05]],T),i%2?M.white:M.pale,Math.cos(a)*.22,y+.05,Math.sin(a)*.22);leaf.rotation.set(0,-a+Math.PI/2,0);leaf.rotateX(-.22);}
    put(g,plate([[-.12,0],[.12,0],[.12,.24],[-.12,.24]],T),M.white,0,y+1.0,0);put(g,wedge(.24,.12,.12),M.pale,0,y+1.24,.04,0,Math.PI,0);
    const staff=put(g,plate([[-.025,-.75],[.025,-.75],[.025,.75],[-.025,.75]],T),M.ink,-.3,y+.78,.1);const cross=put(g,plate([[-.11,-.03],[.11,-.03],[.11,.03],[-.11,.03]],T),M.orange,-.3,y+1.5,.1);put(g,plate([[-.03,-.11],[.03,-.11],[.03,.11],[-.03,.11]],T),M.orange,-.3,y+1.5,.1);
    return {height:1.55,idle:t=>{cross.rotation.y=t*.3;}};
  },
  warlock(g,y){
    for(let i=0;i<3;i++){const a=i*Math.PI*2/3;const leaf=put(g,plate([[-.36,0],[.36,0],[0,1.3]],T),i?M.ink:M.black,Math.cos(a)*.2,y+.05,Math.sin(a)*.2);leaf.rotation.set(0,-a+Math.PI/2,0);leaf.rotateX(-.2);}
    put(g,plate([[-.15,0],[.15,0],[.15,.28],[-.15,.28]],T),M.white,0,y+1.12,0);put(g,wedge(.3,.2,.14),M.ink,0,y+1.4,.0,0,Math.PI,0);
    const gem=put(g,plate([[0,-.16],[.12,0],[0,.16],[-.12,0]],T),M.cyan,.32,y+1.1,.22);put(g,plate([[-.025,-.3],[.025,-.3],[.025,.3],[-.025,.3]],T),M.black,.32,y+.75,.22);
    return {height:1.6,idle:t=>{gem.rotation.y=t*.5;}};
  },
  beast(g,y){
    // body: a folded tent (two plates), head: a folded beak, legs: thin plates
    put(g,plate([[-.45,0],[.45,0],[.45,.36],[-.45,.36]],T),M.pale,0,y+.3,.2,-.6,0,0);put(g,plate([[-.45,0],[.45,0],[.45,.36],[-.45,.36]],T),M.white,0,y+.3,-.2,.6,0,0);
    put(g,plate([[-.45,0],[.45,0],[.45,.12],[-.45,.12]],T),M.ink,0,y+.6,0,-Math.PI/2,0,0);
    put(g,plate([[-.18,0],[.18,0],[0,.4]],T),M.white,0,y+.5,.58,-Math.PI/2+.2,0,0);
    for(const [x,z] of [[-.18,.3],[.18,.3],[-.18,-.3],[.18,-.3]])put(g,plate([[-.05,0],[.05,0],[.05,.32],[-.05,.32]],T),M.grey,x,y,z,0,Math.PI/2,0);
    const tail=put(g,plate([[-.03,0],[.03,0],[.03,.5],[-.03,.5]],T),M.pale,0,y+.5,-.55,-1.4,0,0);
    for(const x of [-.1,.1])put(g,plate([[-.04,0],[.04,0],[0,.14]],T),M.orange,x,y+.62,.75,-.3,0,0);
    return {height:.9,idle:t=>{tail.rotation.x=-1.4+Math.sin(t*.6)*.1;}};
  },
  boss(g,y){
    // torso: open box of four plates; shoulders: two big wedges; arms: folded columns
    const w=.5,h=1.3;[[0,w,0],[Math.PI/2,0,w],[Math.PI,-w,0],[-Math.PI/2,0,-w]].forEach(([a,x,z],i)=>{put(g,plate([[-w,0],[w,0],[w,h],[-w,h]],T),i%2?M.white:M.pale,x,y+.2,z,0,a,0);});
    put(g,wedge(1.3,.4,.9),M.white,0,y+1.5,0,0,0,0);put(g,wedge(1.3,.4,.9),M.pale,0,y+1.5,0,0,Math.PI,0);
    for(const x of [-.75,.75]){put(g,plate([[-.18,0],[.18,0],[.18,1.0],[-.18,1.0]],T),M.pale,x,y+.2,.28,0,0,0);put(g,plate([[-.18,0],[.18,0],[.18,1.0],[-.18,1.0]],T),M.white,x,y+.2,-.08,0,0,0);put(g,plate([[-.2,0],[.2,0],[.2,.3],[-.2,.3]],T),M.grey,x,y,.1,-Math.PI/2,0,0);}
    put(g,plate([[-.25,0],[.25,0],[.25,.4],[-.25,.4]],T),M.ink,0,y+1.9,.14);const crown=put(g,plate([[-.3,0],[.3,0],[0,.45]],T),M.white,0,y+2.3,0);
    put(g,plate([[-.1,-.4],[.1,-.4],[.1,.4],[-.1,.4]],T+.01),M.orange,0,y+1.0,.52);
    return {height:2.75,idle:t=>{crown.rotation.y=t*.15;}};
  },
};

// -------------------------------------------------------------- B3 stele ---
// 石碑符号：扁平碑体 + 正面雕刻的大图形符号，强调轮廓剪影。
function stele(g,y,outline,mat=M.white,depth=.22){const s=put(g,plate(outline,depth,.025),mat,0,y,0);return s;}
const glyph=(g,x,y,z,outline,color=TONE.ink)=>{const m=inlay(g,plate(outline,.01),paint(color),x,y,z+.12);m.rotation.y=0;return m;};
const B3={
  gunner(g,y){
    stele(g,y,[[-.3,0],[.3,0],[.3,1.0],[.1,1.35],[-.3,1.35]]);
    glyph(g,0,y,0,[[-.04,.2],[.04,.2],[.04,.95],[-.04,.95]]);glyph(g,0,y,0,[[-.18,.55],[.18,.55],[.18,.63],[-.18,.63]]);const dot=glyph(g,0,y,0,[[-.06,1.05],[.06,1.05],[.06,1.17],[-.06,1.17]],TONE.orange);
    return {height:1.4,idle:t=>{dot.position.x=Math.sin(t*.4)*.004;}};
  },
  shield(g,y){
    stele(g,y,[[-.42,0],[.42,0],[.42,.85],[0,1.25],[-.42,.85]],M.white,.3);
    glyph(g,0,y,.04,[[-.26,.15],[.26,.15],[.26,.65],[0,.9],[-.26,.65]]);glyph(g,0,y,.045,[[-.05,.25],[.05,.25],[.05,.75],[-.05,.75]],TONE.orange);
    const stub=put(g,box(.1,.7,.1),M.black,.46,y+.6,-.05);
    return {height:1.3,idle:t=>{stub.position.y=y+.6+Math.sin(t*.5)*.006;}};
  },
  healer(g,y){
    stele(g,y,[[-.28,0],[.28,0],[.36,.9],[0,1.4],[-.36,.9]]);
    glyph(g,0,y,0,[[-.06,.3],[.06,.3],[.06,1.0],[-.06,1.0]],TONE.orange);glyph(g,0,y,0,[[-.26,.6],[.26,.6],[.26,.72],[-.26,.72]],TONE.orange);
    const halo=put(g,platRing([[-.2,1.0],[.2,1.0],[.2,1.3],[-.2,1.3]],[[-.13,1.07],[.13,1.07],[.13,1.23],[-.13,1.23]],.06),M.ink,0,y,0);
    return {height:1.45,idle:t=>{halo.rotation.y=Math.sin(t*.3)*.25;}};
  },
  warlock(g,y){
    stele(g,y,[[-.34,0],[.34,0],[.2,1.5],[-.2,1.5]],M.ink,.2);
    glyph(g,0,y,-.01,[[0,.3],[.22,.75],[0,1.2],[-.22,.75]],TONE.white);const eye=glyph(g,0,y,0,[[0,.6],[.1,.75],[0,.9],[-.1,.75]],TONE.cyan);
    return {height:1.55,idle:t=>{eye.scale.y=1+Math.sin(t*.8)*.08;}};
  },
  beast(g,y){
    // horizontal stele lying along the piece's forward axis, with a carved spine glyph
    const s=put(g,plate([[-.5,0],[.5,0],[.7,.3],[.5,.6],[-.5,.6],[-.65,.3]],.26,.025),M.pale,0,y+.1,0,0,Math.PI/2,0);
    for(const [x,z] of [[-.3,.1],[.3,.1],[-.3,-.1],[.3,-.1]])put(g,box(.12,.12,.1),M.grey,x,y+.05,z);
    const spine=inlay(g,plate([[-.45,.44],[.45,.44],[.45,.5],[-.45,.5]],.01),paint(TONE.ink),0,y+.1,0);spine.rotation.y=Math.PI/2;spine.position.x=.14;
    const eye=inlay(g,plate([[.5,.35],[.6,.35],[.6,.45],[.5,.45]],.01),paint(TONE.orange),0,y+.1,0);eye.rotation.y=Math.PI/2;eye.position.x=.14;
    return {height:.85,idle:t=>{s.rotation.z=Math.sin(t*.5)*.01;}};
  },
  boss(g,y){
    stele(g,y,[[-.75,0],[.75,0],[.9,1.6],[.3,2.6],[-.3,2.6],[-.9,1.6]],M.white,.5);
    glyph(g,0,y,.14,[[-.5,.3],[.5,.3],[.5,.45],[-.5,.45]]);glyph(g,0,y,.14,[[-.08,.3],[.08,.3],[.08,1.9],[-.08,1.9]]);glyph(g,0,y,.14,[[-.4,1.2],[.4,1.2],[0,1.75]]);
    const eye=glyph(g,0,y,.15,[[-.15,2.0],[.15,2.0],[.15,2.25],[-.15,2.25]],TONE.orange);
    const horns=[-.6,.6].map(x=>put(g,wedge(.3,.5,.4),M.ink,x,y+2.45,0,0,x>0?0:Math.PI,0));
    return {height:2.9,idle:t=>{eye.scale.x=1+Math.sin(t*.6)*.06;}};
  },
};

export const PIECE_STYLES={
  'B1-statue':{set:B1,title:'低多边形雕像',note:'Box / Cone 堆叠的棋子，像国际象棋但每枚有 1–3 个职业特征（枪、盾、法杖十字、晶体、獠牙、王冠）。'},
  'B2-origami':{set:B2,title:'纸模折纸',note:'全部由 4cm 薄片拼接，身体是两片对折成脊，折边直接可见；武器与饰件是插入的薄片。'},
  'B3-stele':{set:B3,title:'石碑符号',note:'每枚是一块扁平碑体，靠轮廓剪影认职业，正面雕刻一个大图形符号；强调色只用于符号。'},
};

/** Create a lab piece: group with plinth + body; userData.idle(t), userData.height. */
export function createLabPiece(styleKey,archetype,side='party'){
  const g=new THREE.Group();const y=plinth(g,side,PLINTH_R[archetype]??.46);
  const body=new THREE.Group();body.name='sculpt';g.add(body);
  const spec=PIECE_STYLES[styleKey].set[archetype](body,y);
  const phase=Math.random()*6;
  g.userData.height=spec.height+y;g.userData.archetype=archetype;
  g.userData.idle=t=>{body.position.y=Math.sin(t*.6+phase)*.005;spec.idle?.(t+phase);};
  const bounds=new THREE.Box3().setFromObject(g);g.userData.sculptBounds={min:bounds.min.toArray(),max:bounds.max.toArray()};
  return g;
}
