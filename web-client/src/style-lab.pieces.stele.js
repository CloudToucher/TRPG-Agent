import * as THREE from 'three';
import { M, plate, box, cone, put, inlay } from './style-lab.kit.js';
import { plinth, PIECE_STYLES } from './style-lab.pieces.js';

// ============================================================================
// STYLE LAB · B3 — 石碑符号：扁平碑体 + 正面雕刻大图形，强调剪影。
// 每枚碑：白石背板 + 前面板（带镂空凹槽）+ 深灰凹槽底 + 橙/青色点缀。
// ============================================================================

const W=M.white,PA=M.pale,G=M.grey,I=M.ink,K=M.black,O=M.orange,C=M.cyan,D=.26;
/** 碑体：白石背板 + 镂空前板（凹槽底在暗色石板上）。
 *  outline = 碑外形；holes = 镂空列表（前板开出的图案）；accent = 额外平涂装饰。 */
function stele(g,outline,holes,{depth=D,backMat=W,slotMat=I,slotZ=.03,accents=[]}={}){
  // 背板（稍厚，槽底即背板表面）
  put(g,plate(outline,depth+slotZ,.018),backMat);
  // 前板（有镂空，贴上去，只比背板薄一个槽深）
  const fp=plate(outline,depth,.018,holes);put(g,fp,W,0,0,slotZ*.5);
  // 额外点缀：直接贴在前板之前
  for(const {shape,mat,z=depth*1.3}of accents)put(g,plate(shape,slotZ*.7),mat,0,0,z).castShadow=false;
  return {height:outline.reduce((m,[,y])=>Math.max(m,y),0),depth};
}

const B3={
  // 持枪者：高窄碑，右上角切掉一块；镂空：一个瞄准环（4 段槽 + 中心橙点）。
  gunner(b){
    const out=[[-.3,0],[.3,0],[.3,.86],[.12,1.1],[-.3,1.1]];
    const holes=[[[-.05,.2],[.05,.2],[.05,.8],[-.05,.8]]];   // 枪管竖槽
    const sp=stele(b,out,holes,{accents:[{shape:[[-.07,.5],[.07,.5],[.07,.58],[-.07,.58]],mat:O}]});
    return {height:sp.height,idle:t=>{b.rotation.z=Math.sin(t*.5)*.02;}};},
  // 重盾者：宽五边形碑；镂空：盾形轮廓内框 + 竖分割槽；橙色竖心。
  shield(b){
    const out=[[-.44,0],[.44,0],[.44,.7],[0,1.0],[-.44,.7]];
    const h1=[[-.28,.12],[.28,.12],[.28,.62],[0,.88],[-.28,.62]];
    const h2=[[-.04,.14],[.04,.14],[.04,.7],[-.04,.7]];
    const sp=stele(b,out,[h1,h2],{accents:[{shape:[[-.03,.14],[.03,.14],[.03,.72],[-.03,.72]],mat:O}]});
    return {height:sp.height,idle:t=>{b.rotation.y=Math.sin(t*.4)*.025;}};},
  // 医者：山形碑顶；镂空：十字；十字用橙色。
  healer(b){
    const out=[[-.3,0],[.3,0],[.3,.7],[.1,.7],[.1,1.1],[-.1,1.1],[-.1,.7],[-.3,.7]];
    const h1=[[-.06,.18],[.06,.18],[.06,.72],[-.06,.72]];
    const h2=[[-.24,.44],[.24,.44],[.24,.56],[-.24,.56]];
    const sp=stele(b,out,[h1,h2],{accents:[{shape:[[-.05,.2],[.05,.2],[.05,.74],[-.05,.74]],mat:O},{shape:[[-.22,.46],[.22,.46],[.22,.54],[-.22,.54]],mat:O}]});
    return {height:sp.height,idle:t=>{b.rotation.z=Math.sin(t*.3)*.02;}};},
  // 术士：收分方碑，用深色材质；镂空：钻石形眼 + 闪电形槽；青色眼睛。
  warlock(b){
    const out=[[-.32,0],[.32,0],[.2,1.5],[-.2,1.5]];
    const h1=[[0,.4],[.18,.75],[0,1.1],[-.18,.75]];   // 菱形槽
    const sp=stele(b,out,[h1],{backMat:I,accents:[{shape:[[0,.56],[.1,.75],[0,.94],[-.1,.75]],mat:C}]});
    return {height:sp.height,idle:t=>{b.rotation.y=Math.sin(t*.35)*.04;}};},
  // 四足怪：横卧矮碑（rotate 90° about Y）；镂空：脊柱锯齿。
  beast(b){
    const out=[[-.6,0],[.6,0],[.7,.26],[.5,.46],[-.5,.46],[-.7,.26]];
    const h1=[[-.4,.14],[-.22,.14],[-.22,.36],[-.4,.36]];
    const h2=[[-.1,.18],[.1,.18],[.1,.34],[-.1,.34]];
    const h3=[[.22,.14],[.4,.14],[.4,.36],[.22,.36]];
    const sp=stele(b,out,[h1,h2,h3],{depth:D*.8,accents:[{shape:[[-.05,.22],[.05,.22],[.05,.34],[-.05,.34]],mat:O}]});
    // 横置：让剪影朝前
    b.rotation.y=Math.PI/2;
    return {height:.46,idle:t=>{b.rotation.y=Math.PI/2+Math.sin(t*.5)*.02;}};},
  // Boss：宽大梯形碑，顶有两枚犄角；镂空：倒三角 + 竖隙；橙色眼缝。
  boss(b){
    const out=[[-.82,0],[.82,0],[1.0,1.1],[.6,2.0],[.42,2.5],[-.42,2.5],[-.6,2.0],[-.98,1.1]];
    const h1=[[-.46,.4],[.46,.4],[.46,.56],[-.46,.56]];   // 领带横纹
    const h2=[[-.32,.7],[.32,.7],[.32,.82],[-.32,.82]];
    const h3=[[-.06,.7],[.06,.7],[.06,1.6],[-.06,1.6]];   // 肚脐竖缝
    const h4=[[-.3,1.9],[.3,1.9],[0,2.4]];               // 倒三角脸
    const sp=stele(b,out,[h1,h2,h3,h4],{depth:D*1.3,accents:[{shape:[[-.05,.72],[.05,.72],[.05,.82],[-.05,.82]],mat:O}]});
    // 两枚横放的角（放在碑顶）
    for(const s of [-1,1])put(b,plate([[0,0],[s*.4,0],[s*.28,.22]],D*.5),M.ink,s*.32,2.44+D*.5*.5,.2).castShadow=false;
    return {height:sp.height+.3,idle:t=>{b.rotation.y=Math.sin(t*.28)*.04;}};},
};

PIECE_STYLES.B3={set:B3,title:'石碑符号',note:'一块扁平白石碑，靠外轮廓剪影认职业；碑面雕凿出大图形凹槽（深色衬底透出），只有橙 / 青小面积点缀。'};
