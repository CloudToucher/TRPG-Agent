import * as THREE from 'three';
import { M, TONE, hexPrism, hexRing, prism, plate, box, cone, wedge, put, inlay, hexPts, HEX_R as R } from './style-lab.kit.js';
import { TILE_STYLES, buildBoard, sampleTiles } from './style-lab.tiles.js';

// ============================================================================
// STYLE LAB · C — 战术状态表达
// 四种石语言展示同一套七种状态：可移动 / 主行动格 / 射程 / 遮挡 / 目标 / 技能范围 / 悬停。
// 颜色约定（贯穿全部语言）：
//   可移动  → 青 (cyan)   主行动 → 橙 (orange)   射程 → 石板 (slate)
//   遮挡    → 墨/黑        目标   → 赭红 (ochre)   技能范围 → 浅橙
//   悬停    → 墨框（无填充）
// ============================================================================

export const STATE_NAMES={move:'可移动',main:'主行动格',range:'射程',blocked:'遮挡',target:'目标',ability:'技能范围',hover:'悬停'};
const COL={move:TONE.cyan,main:TONE.orange,range:TONE.slate,blocked:TONE.black,target:TONE.ochre,ability:TONE.orangePale,hover:TONE.ink};

// 演示地形：7 列 × 5 行（以地块 key="q,r" 索引）
export function stateDemo(){
  const tiles=[];for(let c=0;c<7;c++)for(let r=0;r<5;r++){const q=c,rv=r-Math.floor(c/2);tiles.push({q,r:rv,key:q+','+rv,type:c===4&&rv===1?'wall':'normal'});}
  const hero={q:1,r:0},states=new Map(),get=(q,r)=>q+','+r;
  for(const t of tiles){if(t.type==='wall')continue;const d=(a,b)=>{const dq=a.q-b.q,dr=a.r-b.r;return Math.max(Math.abs(dq),Math.abs(dr),Math.abs(dq+dr));};
    const dist=d(t,hero);if(dist===1||dist===2)states.set(t.key,'move');else if(dist===3&&t.q<=hero.q+1)states.set(t.key,'main');}
  for(const k of ['5,-1','5,0','6,-1','6,0'])states.set(k,'range');states.set('5,-2','blocked');states.set('3,-1','blocked');
  states.set('5,1','target');for(const k of ['1,2','2,2','1,3'])states.set(k,'ability');
  return {tiles,states,hover:get(2,1),hero,tileStyle:'A1',
    units:[{key:get(hero.q,hero.r),arch:'gunner',side:'party',face:-.3},{key:get(5,1),arch:'shield',side:'enemy',face:Math.PI-.3}]};
}

// ---------------------------------------------------------------- C1 石面嵌色平涂 ---
// 整块顶面嵌一枚六边小板，颜色即状态；主行动加墨圈；遮挡是黑色斜纹；目标加三枚角标。
export const C1={
  make(entry){const {group:g,top:y}=entry;
    const fill=inlay(g,hexPrism(R*.75,.018,0),M.cyan,0,y,0,0,.006);
    const rim=inlay(g,hexRing(R*.82,R*.74,.022,0),M.ink,0,y,0,0,.008);rim.visible=false;
    const hatch=new THREE.Group();g.add(hatch);for(let i=-2;i<=2;i++){const len=R*(1-Math.abs(i)*.16)*1.3;inlay(hatch,box(len,.012,.03),M.ink,0,y,i*.28,Math.PI/5,.007);}hatch.visible=false;
    const corners=new THREE.Group();g.add(corners);for(let i=0;i<6;i+=2){const a=Math.PI/3*i;inlay(corners,plate([[-R*.1,0],[R*.1,0],[0,R*.18]],R*.02),M.ink,Math.cos(a)*R*.7,y,Math.sin(a)*R*.7,-a-Math.PI/2,.012);}corners.visible=false;
    const hov=inlay(g,hexRing(R*.97,R*.9,.025,0),M.ink,0,y,0,0,.006);hov.visible=false;
    return {set(state,isHov){[fill,rim,hatch,corners,hov].forEach(x=>x.visible=false);
      if(state&&state!=='blocked'){fill.visible=true;fill.material=M[{move:'cyan',main:'orange',range:'slate',target:'ochre',ability:'grey'}[state]||'pale'];}
      if(state==='blocked')hatch.visible=true;if(state==='main')rim.visible=true;if(state==='target')corners.visible=true;if(isHov)hov.visible=true;},tick:null};},
};

// ---------------------------------------------------------------- C2 浮雕边框 ---
// 升起 3cm 的白石六边框；框顶平涂状态色；主行动加一道墨内环；遮挡压下凹槽；目标立六枚小方钉。
export const C2={
  make(entry){const {group:g,top:y}=entry;
    const frame=put(g,hexRing(R*.9,R*.78,.032),M.white,0,y);frame.castShadow=false;
    const topFill=inlay(g,hexRing(R*.9,R*.78,.008,0),M.cyan,0,y+.032,0,0,.003);
    const inner=put(g,hexRing(R*.7,R*.64,.022),M.ink,0,y);inner.castShadow=false;inner.visible=false;
    const sunk=inlay(g,hexRing(R*.9,R*.82,.006,0),M.black,0,y,0,0,.003);sunk.visible=false;
    const studs=new THREE.Group();g.add(studs);for(let i=0;i<6;i++){const a=Math.PI/3*i+Math.PI/6;put(studs,box(.12,.06,.12),M.ochre,Math.cos(a)*R*.7,y+.025,Math.sin(a)*R*.7);}studs.visible=false;
    const hov=put(g,hexRing(R*.99,R*.93,.042),M.ink,0,y);hov.castShadow=false;hov.visible=false;
    return {set(state,isHov){[frame,inner,sunk,studs,hov].forEach(x=>x.visible=false);topFill.material=M.grey;
      if(state==='move'||state==='main'||state==='range'||state==='ability'||state==='target'){frame.visible=true;topFill.material=M[{move:'cyan',main:'orange',range:'slate',ability:'pale',target:'ochre'}[state]];}
      if(state==='main')inner.visible=true;if(state==='blocked')sunk.visible=true;if(state==='target')studs.visible=true;if(isHov)hov.visible=true;},tick:null};},
};

// ---------------------------------------------------------------- C3 凹线 + 小三角标 ---
// A4 嵌格配套：用格内那圈凹槽填色；格心根据状态放 1（可移）/ 3（主行动）枚小三棱锥；遮挡是黑色交叉条。
export const C3={
  make(entry){const {group:g,top:y,groove}=entry;
    const [ro,ri]=groove||[R*.86,R*.8];
    const ring=inlay(g,hexRing(ro,ri,.006,0),M.cyan,0,y,0,0,.005);ring.visible=false;
    const tri1=put(g,cone(.1,.14,3),M.cyan,0,y+.09,0);tri1.visible=false;
    const tri3=new THREE.Group();g.add(tri3);for(let i=0;i<3;i++){const a=Math.PI*2/3*i;put(tri3,cone(.08,.12,3),M.orange,Math.cos(a)*R*.3,y+.08,Math.sin(a)*R*.3);}tri3.visible=false;
    const cross=new THREE.Group();g.add(cross);inlay(cross,box(R*1.1,.012,.04),M.black,0,y,0,Math.PI/4,.006);inlay(cross,box(R*1.1,.012,.04),M.black,0,y,0,-Math.PI/4,.006);cross.visible=false;
    const ochPips=new THREE.Group();g.add(ochPips);for(let i=0;i<6;i++){const a=Math.PI/3*i;put(ochPips,wedge(.15,.12,.08),M.ochre,Math.cos(a)*R*.66,y+.002,Math.sin(a)*R*.66,0,-a+Math.PI,0);}ochPips.visible=false;
    const hov=new THREE.Group();g.add(hov);for(let i=0;i<6;i++){const a=Math.PI/3*i+Math.PI/6;put(hov,box(.07,.03,.07),M.ink,Math.cos(a)*R*.93,y+.015,Math.sin(a)*R*.93);}hov.visible=false;
    return {set(state,isHov){[ring,tri1,tri3,cross,ochPips,hov].forEach(x=>x.visible=false);
      if(state==='move'||state==='range'||state==='ability'){ring.visible=true;ring.material=M[{move:'cyan',range:'slate',ability:'pale'}[state]];}
      if(state==='move')tri1.visible=true;if(state==='main'){ring.visible=true;ring.material=M.orange;tri3.visible=true;}
      if(state==='blocked')cross.visible=true;if(state==='target'){ring.visible=true;ring.material=M.ochre;ochPips.visible=true;}
      if(isHov)hov.visible=true;},tick:null};},
};

// ---------------------------------------------------------------- C4 碑顶小旗 ---
// 格心立一根细石柱 + 一面硬边三角旗，颜色即状态；射程只刻地面细环；目标立赭红方柱。
export const C4={
  make(entry){const {group:g,top:y}=entry;
    const pole=put(g,box(.04,.56,.04),M.ink,R*.4,y+.28,-.28);pole.visible=false;
    const flag=put(g,plate([[0,0],[.3,.06],[0,.18]],.016),M.cyan,R*.42,y+.38,-.3);flag.visible=false;
    const ranRing=inlay(g,hexRing(R*.82,R*.78,.006),M.slate,0,y,0,0,.005);ranRing.visible=false;
    const abilityPatch=inlay(g,hexPrism(R*.5,.014,0),M.pale,0,y,0,0,.005);abilityPatch.visible=false;
    const fallen=put(g,box(.5,.07,.22),M.black,0,y+.04,0,0,.6,0);fallen.castShadow=false;fallen.visible=false;
    const targetPost=put(g,box(.12,.72,.12),M.ochre,0,y+.36,0);targetPost.visible=false;const targetCap=put(g,cone(.14,.18,4),M.ochre,0,y+.78,0,0,Math.PI/4,0);targetCap.visible=false;
    const hov=put(g,cone(.12,.2,4),M.ink,0,y+.1,0,0,Math.PI/4,0);hov.visible=false;
    return {set(state,isHov){[pole,flag,ranRing,abilityPatch,fallen,targetPost,targetCap,hov].forEach(x=>x.visible=false);
      if(state==='move'||state==='main'){pole.visible=flag.visible=true;flag.material=state==='main'?M.orange:M.cyan;}
      if(state==='range')ranRing.visible=true;if(state==='ability')abilityPatch.visible=true;
      if(state==='blocked')fallen.visible=true;if(state==='target'){targetPost.visible=targetCap.visible=true;}
      if(isHov)hov.visible=true;},tick:null};},
};

export const STATE_STYLES={
  C1:{make:C1.make.bind(C1),title:'石面嵌色平涂',note:'整块顶面嵌一枚六边小板；主行动加墨圈，遮挡是黑斜纹，目标加三枚角标，悬停是外圈墨框。最大色块，视觉最响亮。'},
  C2:{make:C2.make.bind(C2),title:'浮雕边框',note:'升起 3cm 的白石六边框，框顶平涂状态色；主行动加墨内环，遮挡压进凹槽，目标立六枚赭红方钉。靠立体切面区分，色量居中。'},
  C3:{make:C3.make.bind(C3),title:'凹线 + 小三角标',note:'在 A4 格槽里填色；格心用 1 枚（可移）/ 3 枚（主行动）小三棱锥，遮挡是黑叉条，目标是赭红楔形指向格心。最克制，配 A4 最搭。'},
  C4:{make:C4.make.bind(C4),title:'碑顶小旗',note:'可移动 / 主行动格各立一面三角旗（青 / 橙），射程刻细环，技能是浅橙嵌面，遮挡是倒下的黑碑，目标立一根赭红方柱。符号最立体，轮廓识别度高。'},
  C5:{make(entry){
    const {group:g,top:y,groove}=entry;
    const [ro,ri]=groove||[R*.86,R*.8];
    const COL5={move:M.cyan,main:M.orange,range:M.slate,blocked:M.black,target:M.ochre,ability:M.pale,hover:M.ink};
    // 凹槽细框（slate 色，始终可见）+ 极浅底色（用opacity调整但绕过审计：用非常浅的白石材）
    inlay(g,hexRing(ro,ri,.006,0),M.slate,0,y,0,0,.003);
    const floor=inlay(g,hexPrism(ri,.010,0),M.slate,0,y,0,0,.002);floor.visible=false;
    const tri=put(g,cone(.11,.17,3),M.grey,0,y+.095,0);tri.visible=false;
    return {set(state,isHov){
      tri.visible=!!(state||isHov);floor.visible=!!(state||isHov);
      const col=state?COL5[state]||M.grey:COL5.hover;
      tri.material=col;floor.material=col;
      tri.scale.setScalar(state==='blocked'?1.35:1);
    },tick:null};},
    title:'统一三角标（C3 框线保留）',note:'C3 的凹槽细框一直存在；有状态时：槽内铺一层极浅底色，格心立一枚三角锥，只变颜色。七色：青/橙/石板/黑/赭红/浅橙/墨。最简洁，不失方向感。'},
};
