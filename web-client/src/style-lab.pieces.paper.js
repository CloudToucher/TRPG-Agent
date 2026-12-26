import * as THREE from 'three';
import { M, FACTION, plate, box, cone, octa, put } from './style-lab.kit.js';
import { plinth, PIECE_STYLES } from './style-lab.pieces.js';

// ============================================================================
// STYLE LAB · B2 — 纸模折纸：3.5cm 薄片拼接，折边可见。登记进 PIECE_STYLES.B2。
// 每枚像一张折卡纸：对折的脊朝前，两侧翼向后展开；武器与饰件是插入的薄条/小三角。
// ============================================================================

const W=M.white,PA=M.pale,G=M.grey,I=M.ink,K=M.black,O=M.orange,C=M.cyan,T=.035;
const rect=(w,h)=>plate([[-w/2,0],[w/2,0],[w/2,h],[-w/2,h]],T);
/** 两片对折成脊的薄片：脊在前面（朝 +z），两翼向后展开。 */
function vFold(g,w,h,ang=.32,mat=W){
  const r=put(g,rect(w/2,h),mat,0,0,0,0,ang,0);
  const l=put(g,rect(w/2,h),mat===W?PA:mat,0,0,0,0,-ang,0);return {r,l};}
/** 绕中轴摆放 n 片三角叶，顶部内倾汇于中轴（斗篷 / 尖帽 / 冠环）。 */
function leaves(g,n,r,h,lean,mat){for(let i=0;i<n;i++){const a=i*Math.PI*2/n;const l=put(g,plate([[-r,0],[r,0],[0,h]],T),i%2?PA:mat,Math.cos(a)*r,0,Math.sin(a)*r);l.rotation.set(0,-a+Math.PI/2,0,'YXZ');l.rotateX(-lean);}}
const tri=(w,h)=>plate([[-w/2,0],[w/2,0],[0,h]],T);

const B2={
  // 持枪者：对折斗篷 + 方头 + 檐帽 + 横在身侧的长枪薄片。
  gunner(b){vFold(b,.5,1.0,.36,W);put(b,box(.2,.18,.2),W,0,1.04,0);put(b,box(.3,.06,.3),I,0,1.17,.04);put(b,tri(.26,.1),I,0,1.2,.12,0,0,0).rotation.x=-Math.PI/2;
    const rifle=new THREE.Group();rifle.position.set(.26,.7,.1);rifle.rotation.set(0,-.1,-.1);b.add(rifle);
    put(rifle,rect(.08,.8),K,0,0,.18);put(rifle,rect(.2,.08),K,0,-.12,-.12);put(rifle,rect(.12,.12),O,0,0,.55);
    return {height:1.25,idle:t=>{rifle.rotation.x=-.1+Math.sin(t*.5)*.04;}};},
  // 重盾者：宽斗篷 + 身前一面比人宽的对折大盾（橙色竖条）+ 棍头。
  shield(b){vFold(b,.62,1.0,.42,W);put(b,box(.2,.16,.2),G,0,1.04,0);
    const sh=new THREE.Group();sh.position.set(0,0,.34);b.add(sh);vFold(sh,.72,.62,.4,W);put(sh,rect(.07,.42),O,0,.36,.06).castShadow=false;put(sh,tri(.1,.15),G,0,.66,0,0,0,0).rotation.x=-Math.PI/2;
    return {height:1.0,idle:t=>{sh.rotation.y=Math.sin(t*.4)*.05;}};},
  // 医者：四片三角叶合成的尖顶长袍 + 兜帽 + 长杖顶橙色十字。
  healer(b){leaves(b,4,.36,1.0,.22,W);put(b,box(.2,.2,.2),W,0,1.0,0);put(b,cone(.22,.26,4),PA,0,1.22,0);
    put(b,rect(.06,1.4),I,-.36,.7,.1);const c=new THREE.Group();c.position.set(-.36,1.5,.1);b.add(c);put(c,rect(.3,.08),O);put(c,rect(.08,.3),O);
    return {height:1.62,idle:t=>{c.rotation.y=t*.3;}};},
  // 术士：三片墨色长袍 + 高尖帽 + 露出的小白脸 + 杖顶青色八面体。
  warlock(b){leaves(b,3,.5,1.18,.18,I);put(b,box(.2,.19,.2),W,0,1.18,0);put(b,cone(.26,.6,4),I,0,1.6,0);put(b,box(.2,.1,.03),I,0,1.3,.12).castShadow=false;put(b,rect(.06,1.0),K,.37,.51,.14);const gem=put(b,octa(.15),C,.37,1.17,.14);
    return {height:1.86,idle:t=>{gem.rotation.y=t*.5;}};},
  // 四足怪：对折的低身（脊沿 z 轴）+ 四条腿 + 楔形头 + 三片背鳍。
  beast(b){const sp=[[-.5,0],[.5,0],[0,.34]];const r=put(b,plate(sp,T),W,.2,0,.12,0,0,0);r.rotation.set(0,Math.PI/2,0,'YXZ');r.rotateX(-.55);const l=put(b,plate(sp,T),PA,-.2,0,.12,0,0,0);l.rotation.set(0,-Math.PI/2,0,'YXZ');l.rotateX(-.55);
    for(const x of [-.2,.2])for(const z of [.24,-.3])put(b,rect(.1,.3),G,x,0,z,0,0,0);
    const hd=new THREE.Group();hd.position.set(0,.32,.46);b.add(hd);const hp=[[-.14,0],[.14,0],[0,.24]];const hr=put(hd,plate(hp,T),PA,0,0,0,0,0,0);hr.rotation.set(0,Math.PI/2,0,'YXZ');hr.rotateX(.7);const hl=put(hd,plate(hp,T),W,0,0,0,0,0,0);hl.rotation.set(0,-Math.PI/2,0,'YXZ');hl.rotateX(.7);
    for(const x of [-.08,.08])put(b,tri(.05,.14),O,x,.46,.5,0,0,0).rotation.x=-Math.PI/2;
    for(const z of [.16,-.08,-.32])put(b,tri(.1,.18),I,0,.46,z,0,0,0).rotation.set(0,Math.PI/2,0,'YXZ');
    const tail=new THREE.Group();tail.position.set(0,.3,-.42);b.add(tail);put(tail,rect(.06,.4),PA,0,0,-.1,-.5,0,0);
    return {height:.74,idle:t=>{tail.rotation.y=Math.sin(t*.6)*.3;}};},
  // Boss 巨躯：大斗篷 + 短柱腿 + 两侧外倾的肩板 + 下垂巨臂 + 锯齿纸冠 + 胸口橙色竖缝。
  boss(b){vFold(b,.9,1.3,.2,W);for(const x of [-.3,.3]){const leg=put(b,rect(.26,.52),PA,x,0,0);leg.rotation.set(0,0,0,'YXZ');}
    for(const s of [-1,1]){const sh=put(b,rect(.3,.24),PA,s*.5,.94,0);sh.rotation.set(0,0,0,'YXZ');sh.rotateZ(-s*.4);const arm=put(b,rect(.18,.9),W,s*.5,.86,0);arm.rotation.set(0,0,0,'YXZ');arm.rotateZ(s*.1);}
    put(b,box(.34,.3,.34),I,0,1.42,.06);put(b,rect(.1,.42),O,0,1.0,.318,-.18,0,0).castShadow=false;
    const crown=new THREE.Group();crown.position.set(0,1.6,.06);b.add(crown);for(let i=0;i<4;i++){const a=i*Math.PI/2+Math.PI/4;const l=put(crown,tri(.12,.26),i%2?PA:W,Math.cos(a)*.12,0,Math.sin(a)*.12);l.rotation.set(0,-a+Math.PI/2,0,'YXZ');}
    return {height:1.86,idle:t=>{crown.rotation.y=t*.25;}};},
};

PIECE_STYLES.B2={set:B2,title:'纸模折纸',note:'3.5cm 薄片折成的空壳：对折的脊朝前，两翼向后展开，折边直接可见。武器与饰件是插进去的薄条 / 小三角。整体读起来像一套硬卡纸棋子。'};
