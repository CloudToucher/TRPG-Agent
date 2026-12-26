import * as THREE from 'three';
import { TONE, M, stone, paint, hexPts, hexPrism, box, wedge, plate, face, ringFace, ringPrism, bar, cone, tetra, put, inlay, HEX_R } from './stone-kit.js';

// ============================================================================
// STYLE LAB · C — tactical state languages
// Seven states on one board: move / main-action move / range / blocked /
// target / ability area / hover. Each language is a factory: given a tile
// entry {group, surfaceY, groove?} it returns a marker object with
// set(state, hover) that shows/hides hard-edged, flat-painted geometry.
// Nothing here emits light. Colour vocabulary is fixed across languages:
//   cyan = movement, orange = main-action / attack, ochre = target,
//   slate = range, black hatch = blocked, orange-pale = ability area.
// ============================================================================

export const STATES=['move','main','range','blocked','target','ability','hover'];
export const STATE_NAMES={move:'可移动格',main:'主行动格',range:'射程',blocked:'遮挡',target:'目标',ability:'技能范围',hover:'悬停'};
const R=HEX_R;
const COL={move:TONE.cyan,main:TONE.orange,range:TONE.slate,blocked:TONE.black,target:TONE.ochre,ability:TONE.orangePale,hover:TONE.ink};

function hide(...ms){for(const m of ms)m.visible=false;}

// --------------------------------------------------------- C1 flat inlay ---
// 石面嵌色平涂：整块顶面平涂一层色，边缘留一圈白石；目标加黑角标。
export function inlayMarker(entry){
  const g=entry.group,y=entry.surfaceY;
  const fill=inlay(g,face(hexPts(R*.86)),paint(TONE.cyan),0,y+.006);
  const rim=inlay(g,ringFace(hexPts(R*.86),hexPts(R*.78)),paint(TONE.ink),0,y+.008);
  const hatch=new THREE.Group();g.add(hatch);for(let i=-2;i<=2;i++)inlay(hatch,bar(R*1.2-Math.abs(i)*.3,.035),paint(TONE.black),0,y+.01,i*.28,Math.PI/4);
  const corners=new THREE.Group();g.add(corners);for(let i=0;i<6;i+=2){const a=Math.PI/3*i;inlay(corners,plate([[-.1,0],[.1,0],[0,.16]],.01),paint(TONE.black),Math.cos(a)*R*.7,y+.012,Math.sin(a)*R*.7,-a-Math.PI/2).rotation.x=-Math.PI/2;}
  const hover=put(g,ringPrism(hexPts(R*.98),hexPts(R*.9),.03),M.ink,0,y+.001);hover.castShadow=false;
  return {set(state,isHover){hide(fill,rim,hatch,corners,hover);
    if(state==='move'||state==='main'||state==='range'||state==='ability'){fill.visible=true;fill.material.color.setHex(COL[state]);fill.material.opacity=1;}
    if(state==='main'){rim.visible=true;rim.material.color.setHex(TONE.ink);}
    if(state==='blocked'){hatch.visible=true;}
    if(state==='target'){fill.visible=true;fill.material.color.setHex(TONE.ochre);corners.visible=true;}
    if(isHover)hover.visible=true;}};
}

// ------------------------------------------------------------ C2 relief ---
// 浮雕边框：升起 2cm 的六边形石框，框顶平涂色；遮挡压下一个黑槽；目标加四角凸起。
export function reliefMarker(entry){
  const g=entry.group,y=entry.surfaceY;
  const frame=put(g,ringPrism(hexPts(R*.9),hexPts(R*.78),.035),M.white,0,y+.001);frame.castShadow=false;
  const frameTop=inlay(frame,ringFace(hexPts(R*.9),hexPts(R*.78)),paint(TONE.cyan),0,.035);
  const innerFrame=put(g,ringPrism(hexPts(R*.66),hexPts(R*.6),.02),M.ink,0,y+.001);innerFrame.castShadow=false;
  const sunk=inlay(g,ringFace(hexPts(R*.9),hexPts(R*.8)),paint(TONE.black),0,y+.005);
  const studs=new THREE.Group();g.add(studs);for(let i=0;i<6;i++){const a=Math.PI/3*i+Math.PI/6;put(studs,box(.14,.06,.14,.01),M.ochre,Math.cos(a)*R*.72,y+.03,Math.sin(a)*R*.72,0,-a,0).castShadow=false;}
  const hoverRing=put(g,ringPrism(hexPts(R*.99),hexPts(R*.93),.05),M.ink,0,y+.001);hoverRing.castShadow=false;
  return {set(state,isHover){hide(frame,innerFrame,sunk,studs,hoverRing);
    if(state==='move'||state==='main'||state==='range'||state==='ability'){frame.visible=true;frameTop.material.color.setHex(COL[state]);}
    if(state==='main')innerFrame.visible=true;
    if(state==='blocked')sunk.visible=true;
    if(state==='target'){frame.visible=true;frameTop.material.color.setHex(TONE.ochre);studs.visible=true;}
    if(isHover)hoverRing.visible=true;}};
}

// ------------------------------------------------------- C3 groove+marks ---
// 凹线 + 小三角标：顶面一圈细凹槽填色，格心放 1–3 个小四面体；遮挡是两根交叉黑条。
export function grooveMarker(entry){
  const g=entry.group,y=entry.surfaceY;const [ro,ri]=entry.groove||[R*.86,R*.8];
  const groove=inlay(g,ringFace(hexPts(ro),hexPts(ri)),paint(TONE.cyan),0,y+.006);
  const tri=put(g,cone(.1,.16,3),M.cyan,0,y+.08,0,0,0,0);tri.castShadow=false;
  const tris=new THREE.Group();g.add(tris);for(let i=0;i<3;i++){const a=Math.PI*2/3*i;put(tris,cone(.08,.14,3),M.orange,Math.cos(a)*.28,y+.07,Math.sin(a)*.28,0,-a,0).castShadow=false;}
  const cross=new THREE.Group();g.add(cross);inlay(cross,bar(R*1.1,.05),paint(TONE.black),0,y+.01,0,Math.PI/4);inlay(cross,bar(R*1.1,.05),paint(TONE.black),0,y+.01,0,-Math.PI/4);
  const target=new THREE.Group();g.add(target);for(let i=0;i<6;i++){const a=Math.PI/3*i;put(target,wedge(.16,.12,.08),M.ochre,Math.cos(a)*R*.66,y+.002,Math.sin(a)*R*.66,0,-a+Math.PI,0).castShadow=false;}
  const hoverDots=new THREE.Group();g.add(hoverDots);for(let i=0;i<6;i++){const a=Math.PI/3*i+Math.PI/6;put(hoverDots,box(.07,.03,.07),M.ink,Math.cos(a)*R*.93,y+.015,Math.sin(a)*R*.93,0,-a,0).castShadow=false;}
  return {set(state,isHover){hide(groove,tri,tris,cross,target,hoverDots);
    if(state==='move'||state==='range'||state==='ability'){groove.visible=true;groove.material.color.setHex(COL[state]);if(state==='move')tri.visible=true;}
    if(state==='main'){groove.visible=true;groove.material.color.setHex(TONE.orange);tris.visible=true;}
    if(state==='blocked')cross.visible=true;
    if(state==='target'){groove.visible=true;groove.material.color.setHex(TONE.ochre);target.visible=true;}
    if(isHover)hoverDots.visible=true;}};
}

// ------------------------------------------------------------- C4 flags ---
// 碑顶小旗：格心立一根细石柱 + 一面硬边小旗，颜色即状态；范围只在地面刻一个细环；遮挡是一块倒下的黑碑。
export function flagMarker(entry){
  const g=entry.group,y=entry.surfaceY;
  const pole=put(g,box(.04,.55,.04),M.ink,R*.4,y+.275,-R*.3);pole.castShadow=false;
  const flag=put(g,plate([[0,0],[.3,.06],[0,.16]],.015),M.cyan,R*.42,y+.38,-R*.3);flag.castShadow=false;
  const ring=inlay(g,ringFace(hexPts(R*.82),hexPts(R*.78)),paint(TONE.slate),0,y+.006);
  const fallen=put(g,box(.5,.08,.22,.01),M.black,0,y+.04,0,0,.6,0);fallen.castShadow=false;
  const targetPost=put(g,box(.12,.7,.12,.015),M.ochre,0,y+.35,0);targetPost.castShadow=false;const targetCap=put(g,cone(.14,.18,4),M.ochre,0,y+.79,0,0,Math.PI/4,0);targetCap.castShadow=false;
  const abilityPlate=inlay(g,face(hexPts(R*.5)),paint(TONE.orangePale),0,y+.006);
  const hoverTip=put(g,cone(.12,.2,4),M.ink,0,y+.1,0,0,Math.PI/4,0);hoverTip.castShadow=false;
  return {set(state,isHover){hide(pole,flag,ring,fallen,targetPost,targetCap,abilityPlate,hoverTip);
    if(state==='move'||state==='main'){pole.visible=flag.visible=true;flag.material=state==='main'?M.orange:M.cyan;}
    if(state==='range')ring.visible=true;
    if(state==='ability')abilityPlate.visible=true;
    if(state==='blocked')fallen.visible=true;
    if(state==='target'){targetPost.visible=targetCap.visible=true;}
    if(isHover)hoverTip.visible=true;}};
}

export const STATE_STYLES={
  'C1-inlay':{make:inlayMarker,title:'石面嵌色平涂',note:'整个顶面平涂一层色（青=可移、橙=主行动、灰=射程、浅橙=技能、赭红=目标），主行动多一圈黑边，遮挡是黑斜纹，目标加三枚黑角标。'},
  'C2-relief':{make:reliefMarker,title:'浮雕边框',note:'升起 3.5cm 的白石六边框，框顶平涂状态色；主行动内加一圈黑细框；遮挡是沉下去的黑槽；目标在框内立六枚赭红小方钉。'},
  'C3-groove':{make:grooveMarker,title:'凹线 + 小三角标',note:'只用一圈细凹槽填色，格心用 1 枚（可移）/ 3 枚（主行动）小三棱锥标记；遮挡是黑色交叉条；目标是六枚赭红楔形朝心。'},
  'C4-flag':{make:flagMarker,title:'碑顶小旗',note:'可移动格立一面硬边小旗（青/橙），射程只刻一圈细灰环，技能范围是浅橙小嵌面，遮挡是倒下的黑碑，目标立一根赭红方柱带四棱帽。'},
};

/** Demo layout for a 7×5 board: returns key → state. The hero sits at (3,2) row/col. */
export function demoStates(tiles){
  const byRC=new Map(tiles.map(t=>[t.q+','+t.r,t]));const st=new Map();
  const at=(q,r)=>q+','+r;
  // move ring radius 1 around hero (3,1) in axial; main = radius 2 ring subset; range = row to the right; etc.
  const hero={q:3,r:0};
  for(const t of tiles){const dq=t.q-hero.q,dr=t.r-hero.r,d=Math.max(Math.abs(dq),Math.abs(dr),Math.abs(dq+dr));
    if(d===1)st.set(t.key,'move');else if(d===2&&t.q<=hero.q)st.set(t.key,'main');}
  st.set(at(5,-1),'range');st.set(at(5,-2),'range');st.set(at(6,-2),'range');st.set(at(6,-3),'blocked');st.set(at(6,-1),'target');
  st.set(at(0,2),'ability');st.set(at(0,3),'ability');st.set(at(1,2),'ability');st.set(at(1,1),'ability');
  return {states:st,hover:at(2,1),hero};
}
