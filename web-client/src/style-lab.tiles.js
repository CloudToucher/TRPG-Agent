import * as THREE from 'three';
import { M, hexPrism, hexRing, plate, box, wedge, tetra, grad, put, inlay, world, rowToAxial, seeded, HEX_R as R } from './style-lab.kit.js';

// ============================================================================
// STYLE LAB · A — 地块语言
// 四种语言各自用硬边白石做出同样的 7 类地形。每个 builder(g, tile, ran, o) 返回
// {top, groove?, ticks?}：top 是棋子/标记落脚的高度，groove 是可被战术高亮填充的槽。
// 主题变体在 style-lab.themes.js 里登记到 TILE_STYLES。
// ============================================================================

export const TERRAIN_NAMES={normal:'普通地面',wall:'墙',cover:'掩体',high:'高台',rubble:'碎石',water:'水面',dark:'黑暗区',rocky:'崎岖路段'};
const SAMPLE=[
  ['normal','normal','wall','wall','normal'],
  ['normal','high','high','cover','normal'],
  ['dark','dark','rocky','normal','rubble'],
  ['normal','water','water','normal','rubble'],
  ['normal','water','normal','cover','rocky'],
];
export function sampleTiles(layout=SAMPLE){const out=[];layout.forEach((row,ri)=>row.forEach((type,ci)=>{const {q,r}=rowToAxial(ci,ri);out.push({q,r,key:q+','+r,type});}));return out;}
/** 沿一圈撒 n 个小件，格心留空给棋子。 */
export function scatter(n,ran,fn,r0=.34,r1=.64){for(let i=0;i<n;i++){const a=(i+ran()*.7)/n*Math.PI*2,d=R*(r0+ran()*(r1-r0));fn(Math.cos(a)*d,Math.sin(a)*d,i);}}
/** 水面上缓慢滑动的白色短条（微动态）。 */
export function ripples(g,y,ticks,mat=M.white,span=.9){const bars=[-.3,0,.3].map((z,i)=>inlay(g,box(R*span*(1-Math.abs(z)*.9),.012,.035),mat,0,y,z,.18,.007));ticks.push(t=>bars.forEach((b,i)=>{b.position.x=Math.sin(t*.5+i*2.1)*.09;}));}

// ---------------------------------------------------------------- A1 整块白石板 ---
export function slabTile(g,tile,ran,o={}){
  const HEX_S_R=.94*.998; // 满格半径（用于墙/暗区）
  const m=o.mat||M.white,line=o.line||M.grey,dark=o.dark||M.slate,blk=o.block||M.pale,H=.30,ticks=[];let top=H;
  const body=(h=H)=>put(g,grad(hexPrism(R,h,.05),.8,1),m);
  switch(tile.type){
    // 墙：满格不留缝，视觉上完全封堵
    case 'wall':put(g,grad(hexPrism(HEX_S_R,H,0),.78,1),m);
      put(g,grad(hexPrism(HEX_S_R,.72,0),.86,1),m,0,H);
      put(g,hexPrism(HEX_S_R*.9,.06,0),dark,0,H+.72);
      put(g,grad(hexPrism(HEX_S_R,.64,0),.92,1),m,0,H+.78);top=H+1.42;break;
    case 'cover':body();put(g,grad(hexPrism(R*.6,.56,.05,Math.PI/6),.86,1),blk,0,H);
      for(const a of [Math.PI/6,Math.PI*2/3])inlay(g,box(R*.72,.014,.05),dark,0,H+.56,0,a,.004);top=H+.56;break;
    case 'high':body();put(g,grad(hexPrism(R*.97,.30,.05),.84,1),m,0,H);
      put(g,hexRing(R*.9,R*.76,.04),m,0,H+.30);put(g,hexPrism(R*.70,.04,0),m,0,H+.30);put(g,hexRing(R*.76,R*.70,.008),line,0,H+.30);top=H+.34;break;
    case 'rubble':body();scatter(6,ran,(x,z,i)=>{const s=.13+ran()*.2;put(g,i%3===2?tetra(s*.85):box(s,s*(.6+ran()*.5),s*(.8+ran()*.6)),i%2?blk:m,x,H+s*.26,z,(ran()-.5)*.5,ran()*3,(ran()-.5)*.5);});break;
    // 崎岖路段：正常地板 + 密集的不规则小凸块覆盖顶面（无法"顺畅通行"的感觉）
    case 'rocky':{const h=H+(ran()-.5)*.02;body(h);
      scatter(9,ran,(x,z,i)=>{const s=.06+ran()*.09,ht=.05+ran()*.1;
        put(g,i%4===0?tetra(s):box(s,ht,s*(.7+ran()*.5)),M.pale,x,h+ht*.5,z,(ran()-.5)*.4,ran()*3,(ran()-.5)*.3);});
      // 两道对角刻线
      inlay(g,box(R*.8,.013,.03),dark,0,h,0,Math.PI/6,.005);
      inlay(g,box(R*.8,.013,.03),dark,0,h,0,-Math.PI/6,.005);
      top=h;break;}
    case 'water':put(g,grad(hexPrism(R,H-.13,0),.8,1),m);put(g,hexRing(R,R*.78,.13,0,.04),m,0,H-.13);put(g,hexPrism(R*.8,.02,0),o.water||M.ice,0,H-.13);ripples(g,H-.11,ticks,o.ripple);top=H-.11;break;
    // 暗区：满格黑色嵌面，不再是小六边，视觉上完全"不见底"
    case 'dark':{body();inlay(g,hexPrism(HEX_S_R*.97,.016,0),M.black,0,H,0,0,0);
      const shards=[0,1,2].map(i=>put(g,tetra(.15),M.black,Math.cos(i*2.1+.4)*.36,H+.05,Math.sin(i*2.1+.4)*.36,.6,i*2,0));ticks.push(t=>shards.forEach((s,i)=>{s.rotation.y=i*2+t*.12;}));top=H+.016;break;}
    default:{const h=H+(o.flat?0:(ran()-.5)*.03);body(h);top=h;}
  }
  return {top,ticks};
}

// ---------------------------------------------------------------- A2 纸模折板 ---
export function paperTile(g,tile,ran){
  const t=.035,H=.24,ticks=[];let top=H;
  // 一只“折盒”：内缩的侧壁 + 外伸的顶板，檐下留一道阴影线；最底下是一张粘合用的底板。
  const fold=(r,y,h,mat=M.white,hole=0)=>{put(g,hexRing(r-R*.07,r-R*.07-t,h-t),M.pale,0,y);put(g,hole?hexRing(r,R*hole,t):hexPrism(r,t,0),mat,0,y+h-t);};
  put(g,hexPrism(R,t,0),M.pale);
  const tri=[[-.16,0],[.16,0],[0,.26]];
  switch(tile.type){
    case 'wall':fold(R,0,H);fold(R*.86,H,.5);fold(R*.74,H+.5,.5,M.pale);fold(R*.62,H+1,.5);top=H+1.5;break;
    case 'cover':fold(R,0,H);   // 一张对折后立起来的卡纸，折脊朝前
      put(g,plate([[0,0],[.62,0],[.62,.62],[0,.62]],t),M.white,0,H,.16,0,.5,0);put(g,plate([[-.62,0],[0,0],[0,.62],[-.62,.62]],t),M.pale,0,H,.16,0,-.5,0);top=H+.62;break;
    case 'high':fold(R,0,H);fold(R*.86,H,.3);top=H+.3;break;
    case 'rubble':fold(R,0,H);scatter(5,ran,(x,z,i)=>{put(g,plate(tri,t),i%2?M.pale:M.white,x,H+.03+ran()*.04,z,-Math.PI/2+(ran()-.5)*1.1,ran()*3,0);});
      for(const s of [1,-1])put(g,plate([[-.14,0],[.14,0],[.14,.2],[-.14,.2]],t),M.grey,.05,H,.08*s,s*.6,.5,0);break;
    case 'water':{fold(R,0,H,M.white,.62);put(g,hexPrism(R*.7,t,0),M.ice,0,H-.11);
      const strip=new THREE.Group();strip.position.set(0,H-.11+t,0);g.add(strip);for(let k=-2;k<=1;k++)put(strip,wedge(.16,.05,.34),M.white,k*.16+.08,0,0,0,k%2?Math.PI:0,0);
      ticks.push(tt=>{strip.position.x=Math.sin(tt*.45)*.06;});top=H-.11+t;break;}
    case 'dark':{fold(R,0,H,M.white,.6);put(g,hexPrism(R*.7,t,0),M.black,0,H-.17);
      const flaps=[0,1,2].map(i=>{const a=Math.PI/6+i*Math.PI*2/3,f=put(g,plate([[-.2,0],[.2,0],[0,.3]],t),M.ink,Math.cos(a)*R*.5,H,Math.sin(a)*R*.5);f.rotation.set(0,-a+Math.PI/2,0);f.rotateX(.75);return f;});
      ticks.push(tt=>flaps.forEach((f,i)=>{const a=Math.PI/6+i*Math.PI*2/3;f.rotation.set(0,-a+Math.PI/2,0);f.rotateX(.75+Math.sin(tt*.4+i)*.07);}));top=H-.17+t;break;}
    default:fold(R,0,H);
  }
  return {top,ticks};
}

// ---------------------------------------------------------------- A3 石灰岩断面 ---
export function strataTile(g,tile,ran,o={}){
  const HEX_S_R=.94*.998;
  const L=o.layers||[[M.slate,.09,.985],[M.grey,.07,1],[M.white,.15,.97]],seq=o.seq||[M.white,M.pale,M.grey],ticks=[];let y=0;
  const lay=(mat,h,r,rot=0,x=0,z=0)=>{put(g,hexPrism(R*r,h,.012,rot),mat,x,y,z);y+=h;};
  for(const [m,h,r] of L.slice(0,-1))lay(m,h,r);
  const [cm,ch,cr]=L.at(-1);
  if(tile.type==='water'||tile.type==='dark'){   // 挖掉顶层，露出下面的凹坑
    put(g,hexRing(R*cr,R*.74,ch,0,.012),cm,0,y);put(g,hexPrism(R*.76,.02,0),tile.type==='water'?o.water||M.ice:M.black,0,y);
    if(tile.type==='water')ripples(g,y+.02,ticks,o.ripple,.7);else{const s=put(g,hexPrism(.17,.26,0),M.black,.18,y,.1),s2=put(g,hexPrism(.11,.14,0),M.ink,-.2,y,-.14);ticks.push(t=>{s.rotation.y=t*.1;s2.rotation.y=-t*.14;});}
    return {top:y+.02,ticks};
  }
  lay(cm,ch,cr);let top=y;
  switch(tile.type){
    // 墙：满格，层叠感更厚重
    case 'wall':{const wallSeq=o.seq||[M.white,M.pale,M.grey];let acc=0,i=0;while(acc<1.5){const h=.14+ran()*.14,rr=HEX_S_R/R*(0.98+ran()*.03);put(g,hexPrism(R*rr,h,.006,(ran()-.5)*.2),wallSeq[i++%wallSeq.length],0,y);y+=h;acc+=h;}top=y;break;}
    case 'cover':for(let i=0;i<3;i++)lay(seq[(i+1)%seq.length],.15+ran()*.07,.56+ran()*.1,Math.PI/6+(ran()-.5)*.3);top=y;break;
    case 'high':lay(seq[2],.07,.96);lay(seq[0],.2,.93);top=y;break;
    case 'rubble':scatter(6,ran,(x,z,i)=>{put(g,hexPrism(.1+ran()*.11,.05,0),seq[i%seq.length],x,top+.03,z,(ran()-.5)*.9,ran()*3,(ran()-.5)*.7);});break;
    case 'rocky':{// 崎岖：密集小碎石覆盖顶面 + 两道刻痕
      scatter(8,ran,(x,z,i)=>{const s=.05+ran()*.08;put(g,hexPrism(.08+ran()*.07,.05,0),seq[i%seq.length],x,top+.025,z,(ran()-.5)*.7,ran()*3,(ran()-.5)*.4);});
      inlay(g,box(R*.75,.013,.03),M.slate,0,top,0,Math.PI/6,.005);
      inlay(g,box(R*.75,.013,.03),M.slate,0,top,0,-Math.PI/6,.005);break;}
  }
  return {top,ticks};
}

// ---------------------------------------------------------------- A4 棋盘嵌格 ---
export function grooveTile(g,tile,ran){
  const H=.24,d=.03,ticks=[];let top=H,groove=null;
  // 顶层厚 d：外圈 + 内芯之间留一圈细槽，槽底是深灰。
  const deck=(y,full=R,core=M.white,coreH=d)=>{put(g,hexRing(full,R*.86,d),M.white,0,y);put(g,hexPrism(R*.8,coreH,0),core,0,y);put(g,hexRing(R*.86,R*.8,.008),M.slate,0,y);return [R*.86,R*.8,d];};
  const base=(h=H-d)=>put(g,grad(hexPrism(R,h,0),.82,1),M.white);
  switch(tile.type){
    case 'wall':{base(H);let y=H;for(let i=0;i<3;i++){put(g,hexPrism(R*.84,.44,0),M.white,0,y);if(i<2)put(g,hexPrism(R*.76,.04,0),M.slate,0,y+.44);y+=.48;}top=y-.04;break;}
    case 'cover':base();groove=deck(H-d);put(g,hexPrism(R*.58,.5,0,Math.PI/6),M.white,0,H);inlay(g,hexPrism(R*.3,.012,0,Math.PI/6),M.slate,0,H+.5,0,0,0);top=H+.5;break;
    case 'high':base();put(g,hexPrism(R*.96,.3,0),M.white,0,H-d);groove=deck(H-d+.3,R*.96);top=H+.3;break;
    case 'rubble':base();groove=deck(H-d);scatter(5,ran,(x,z)=>{const s=.11+ran()*.11;put(g,box(s,s,s),ran()<.4?M.pale:M.white,x*.8,H+s/2,z*.8,0,ran()*1.5,0);},.2,.56);break;
    case 'water':{base();groove=deck(H-d,R,M.ice,d*.4);const mark=[-.16,0,.16].map(z=>inlay(g,box(.34,.012,.04),M.white,0,H-d+d*.4,z,0,.007));
      ticks.push(t=>mark.forEach((b,i)=>{b.scale.x=.8+.2*Math.sin(t*.6+i*.9);}));top=H-d*.6;break;}
    case 'dark':{base();groove=deck(H-d,R,M.black,d*.4);const mark=inlay(g,hexPrism(R*.2,.012,0),M.slate,0,H-d+d*.4,0,0,0);
      ticks.push(t=>{mark.scale.setScalar(.86+.14*Math.sin(t*.7));});top=H-d*.6;break;}
    default:base();groove=deck(H-d);
  }
  return {top,groove,ticks};
}

export const TILE_STYLES={
  A1:{build:slabTile,title:'整块白石板',bg:0x9aa1a5,note:'厚石板 + 一段硬倒角，从底到顶略微变亮。地形靠高度差：墙是带一道刻槽的整块巨石，高台顶面刻一圈凹线，水面是下沉的浅池。'},
  A2:{build:paperTile,title:'纸模折板',bg:0xa0a6a9,note:'3.5cm 薄板折成的空盒：内缩侧壁 + 外伸顶板，檐下一道阴影线。墙是层层缩小的折盒，掩体是一张对折立起的卡纸，水与黑暗是在顶板上开窗。'},
  A3:{build:strataTile,title:'石灰岩断面',bg:0x969c9f,note:'每块地由深灰 / 中灰 / 白三层薄片叠成，侧面露出分层。墙和掩体是厚薄不一的层叠，水与黑暗是挖掉顶层露出的凹坑。'},
  A4:{build:grooveTile,title:'棋盘嵌格',bg:0x9aa1a5,note:'边缘锐利的薄板，顶面内嵌一圈深灰细槽；战术高亮直接填进槽里（见 C3）。墙分三段用深灰缝隔开，水与黑暗换掉槽内的芯板。'},
};

/** 用某种语言铺一组地块。返回 {root, map: key→{tile, group, x, z, top, groove}, tick(t)}。 */
export function buildBoard(parent,tiles,styleKey,{heave=true}={}){
  const style=TILE_STYLES[styleKey],root=new THREE.Group(),map=new Map(),ticks=[];parent.add(root);
  for(const tile of tiles){
    const g=new THREE.Group(),p=tile.at?new THREE.Vector3(tile.at[0],0,tile.at[1]):world(tile.q,tile.r);g.position.copy(p);root.add(g);
    const ran=seeded((tile.q*73856093)^(tile.r*19349663)^0x5bd1e995),out=style.build(g,tile,ran);
    map.set(tile.key,{tile,group:g,x:p.x,z:p.z,top:out.top,groove:out.groove||null});ticks.push(...(out.ticks||[]));
    if(heave){const ph=ran()*6.283;ticks.push(t=>{g.position.y=Math.sin(t*.22+ph)*.02;});}   // 极慢起伏：±2cm，周期约 28 秒；棋子挂在地块上随之起伏
  }
  if(style.surround){const es=[...map.values()],xs=es.map(e=>e.x),zs=es.map(e=>e.z);
    const tk=style.surround(root,{minX:Math.min(...xs),maxX:Math.max(...xs),minZ:Math.min(...zs),maxZ:Math.max(...zs)});if(tk)ticks.push(tk);}
  return {root,map,style,tick:t=>{for(const f of ticks)f(t);}};
}
