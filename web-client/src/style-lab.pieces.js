import * as THREE from 'three';
import { M, FACTION, hexPrism, plate, box, cone, octa, volume, grad, put } from './style-lab.kit.js';

// ============================================================================
// STYLE LAB · B — 棋子语言（本文件：统一底座 + B1 低多边形雕像）
// 同一组六个角色用三种硬边语言各做一遍；每枚只靠 1–3 个几何特征认出职业。
// 约定：棋子正面朝 +z；底座统一，阵营只看底座中间那一圈薄色带。
// 待机：整体极慢起伏 ±0.5cm，外加某一个部件缓慢转动/摆动。没有光环，没有悬浮件。
// B2 / B3 分别在 style-lab.pieces.paper.js / style-lab.pieces.stele.js 里登记。
// ============================================================================

export const ARCHETYPES=['gunner','shield','healer','warlock','beast','boss'];
export const ARCHETYPE_NAMES={gunner:'持枪者',shield:'重盾者',healer:'医者',warlock:'术士',beast:'四足怪',boss:'Boss 巨躯'};
const PLINTH_R={boss:.78,beast:.56};
const W=M.white,PA=M.pale,G=M.grey,I=M.ink,K=M.black,O=M.orange,C=M.cyan;

/** 统一底座：白石底 + 一圈薄色带（青=己方 / 赭红=敌方 / 石板灰=中立）+ 白石台面。返回台面高度。 */
export function plinth(g,side='party',r=.46){
  put(g,hexPrism(r,.07,.015),W);
  put(g,hexPrism(r*.95,.045,0),FACTION[side]||FACTION.neutral,0,.07).name='faction-band';
  put(g,hexPrism(r*.86,.05,.012),W,0,.115);
  return .165;
}

// ---------------------------------------------------------------- B1 低多边形雕像 ---
// Box / Cone / volume 堆叠，像一套国际象棋，但每枚带职业特征。
const B1={
  // 持枪者：收腰宽肩的躯干 + 帽檐 + 一根横在身侧指向前方的黑色长枪（橙色枪口）。
  gunner(b){
    put(b,grad(volume([[0,.25,.2],[.46,.19,.16],[.84,.28,.19],[.98,.2,.15]],6),.8,1),W);
    put(b,box(.2,.2,.2),W,0,1.08,.01);put(b,box(.3,.045,.32),I,0,1.2,.05);put(b,box(.22,.09,.22),I,0,1.265,0);
    const rifle=new THREE.Group();rifle.position.set(.24,.74,.1);rifle.rotation.x=-.1;b.add(rifle);
    put(rifle,box(.07,.09,.86),K,0,0,.2);put(rifle,box(.07,.2,.09),K,0,-.11,-.14);put(rifle,box(.1,.1,.1),O,0,0,.6);
    return {height:1.32,idle:t=>{rifle.rotation.x=-.1+Math.sin(t*.5)*.03;}};
  },
  // 重盾者：宽厚的躯干，头埋在肩里 + 身前一面比人还宽的塔盾（橙色竖条）。
  shield(b){
    put(b,grad(volume([[0,.3,.23],[.42,.26,.2],[.78,.37,.25],[.94,.27,.19]],6),.8,1),W);
    put(b,box(.22,.17,.22),G,0,1.02,-.02);
    const sh=new THREE.Group();sh.position.set(0,.05,.33);b.add(sh);
    put(sh,plate([[-.37,0],[.37,0],[.37,.72],[0,1.0],[-.37,.72]],.1),W);
    put(sh,box(.08,.6,.02),O,0,.42,.06).castShadow=false;
    return {height:1.12,idle:t=>{sh.rotation.y=Math.sin(t*.4)*.05;}};
  },
  // 医者：六棱长袍 + 尖兜帽 + 一根顶着橙色十字的长杖（十字缓慢转动）。
  healer(b){
    put(b,grad(volume([[0,.3,.3],[.3,.24,.24],[.92,.13,.13]],6,0),.8,1),W);
    put(b,box(.2,.2,.2),W,0,1.02,0);put(b,cone(.2,.24,4),PA,0,1.24,0,0,Math.PI/4,0);
    put(b,box(.05,1.42,.05),I,-.35,.71,.12);
    const cross=new THREE.Group();cross.position.set(-.35,1.52,.12);b.add(cross);put(cross,box(.28,.08,.08),O);put(cross,box(.08,.28,.08),O);
    return {height:1.68,idle:t=>{cross.rotation.y=t*.3;}};
  },
  // 术士：深色四棱锥长袍 + 高尖帽，只露一小块白脸 + 杖顶一枚青色八面体（缓慢转动）。
  warlock(b){
    put(b,grad(volume([[0,.32,.32],[1.16,.1,.1]],4,0),.72,1),I);
    put(b,box(.2,.19,.2),W,0,1.2,0);put(b,cone(.25,.58,4),I,0,1.58,0);
    put(b,box(.05,1.02,.05),K,.37,.51,.14);
    const gem=put(b,octa(.15),C,.37,1.17,.14);
    return {height:1.88,idle:t=>{gem.rotation.y=t*.5;}};
  },
  // 四足怪：低伏的长身 + 四条短腿 + 前压的楔形头（两枚橙色短角）+ 三片深色背鳍。
  beast(b){
    put(b,grad(volume([[.3,.2,.4,0,-.04],[.52,.27,.46,0,-.04],[.7,.15,.34,0,-.1]],6),.8,1),W);
    for(const [x,z] of [[-.2,.26],[.2,.26],[-.2,-.3],[.2,-.3]])put(b,box(.13,.34,.15),G,x,.17,z);
    put(b,volume([[.3,.12,.1,0,.54],[.46,.17,.2,0,.5],[.62,.12,.14,0,.42]],4),PA);
    for(const x of [-.09,.09])put(b,cone(.05,.2,4),O,x,.7,.47,.5,0,0);
    for(const [z,h] of [[.12,.2],[-.1,.26],[-.32,.18]])put(b,plate([[-.1,0],[.1,0],[0,h]],.05),I,0,.66,z,0,Math.PI/2,0);
    const tail=new THREE.Group();tail.position.set(0,.52,-.44);b.add(tail);put(tail,box(.07,.07,.42),PA,0,.08,-.2,.45,0,0);
    return {height:.94,idle:t=>{tail.rotation.y=Math.sin(t*.6)*.3;}};
  },
  // Boss 巨躯：两条柱腿 + 倒梯形躯干 + 垂到底座的巨臂 + 深色小头顶一圈四棱冠（缓慢转动）+ 胸口橙色竖缝。
  boss(b){
    for(const x of [-.3,.3])put(b,box(.36,.56,.44),PA,x,.28,0);
    put(b,grad(volume([[.5,.5,.34],[1.05,.44,.3],[1.62,.74,.42],[1.9,.52,.34]],6),.8,1),W);
    for(const s of [-1,1])put(b,volume([[0,.18,.19,s*.58,.12],[.5,.17,.18,s*.66,.1],[1.5,.25,.24,s*.84,.02],[1.72,.18,.18,s*.8,0]],4),PA);
    put(b,box(.12,.56,.03),O,0,1.3,.318,-.18,0,0).castShadow=false;
    put(b,box(.34,.3,.34),I,0,2.03,.06);
    const crown=new THREE.Group();crown.position.set(0,2.18,.06);b.add(crown);
    for(let i=0;i<4;i++){const a=i*Math.PI/2+Math.PI/4;put(crown,cone(.07,.3,4),W,Math.cos(a)*.14,.15,Math.sin(a)*.14);}
    return {height:2.5,idle:t=>{crown.rotation.y=t*.2;}};
  },
};

export const PIECE_STYLES={
  B1:{set:B1,title:'低多边形雕像',note:'Box / Cone / 多层截面堆叠的实心石雕，像一套国际象棋；每枚靠 1–3 个特征认职业：长枪、塔盾、十字杖、尖帽与晶体、背鳍与角、巨臂与冠。'},
};

/** 生成一枚打样棋子：group（底座 + 雕像）。userData.height 为总高，userData.idle(t) 为待机微动。 */
export function createPiece(styleKey,archetype,side='party'){
  const g=new THREE.Group(),y0=plinth(g,side,PLINTH_R[archetype]??.46),body=new THREE.Group();body.name='sculpt';body.position.y=y0;g.add(body);
  const spec=PIECE_STYLES[styleKey].set[archetype](body),phase=(ARCHETYPES.indexOf(archetype)*1.7+styleKey.charCodeAt(1)*.9)%6.283;
  g.userData.height=y0+spec.height;g.userData.archetype=archetype;
  g.userData.idle=t=>{body.position.y=y0+(spec.still?0:Math.sin(t*.6+phase)*.005);spec.idle?.(t+phase);};
  return g;
}
