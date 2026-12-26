import * as THREE from 'three';
import { M, box, cyl, cone, octa, plate, volume, regPts, put } from './style-lab.kit.js';
import { PIECE_STYLES } from './style-lab.pieces.js';

// B7–B10: four separate sculptural grammars, sharing only the lab's stone kit.
// Model units are metres; +Y is up, +Z is the front. No whole-piece idle motion.
const W=M.white, P=M.pale, G=M.grey, I=M.ink, O=M.orange;
const still=()=>{};
function group(parent,x=0,y=0,z=0,ry=0){
  const g=new THREE.Group();g.position.set(x,y,z);g.rotation.y=ry;parent.add(g);return g;
}
function radial(parent,n,fn,offset=0){
  for(let i=0;i<n;i++)fn(group(parent,0,0,0,offset+i*Math.PI*2/n),i);
}
function block(g,w,h,d,m,x=0,y=0,z=0,ry=0,rz=0){return put(g,box(w,h,d),m,x,y+h/2,z,0,ry,rz);}
function slab(g,outline,d,m,x=0,y=0,z=0,ry=0,holes=null){return put(g,plate(outline,d,0,holes),m,x,y,z,0,ry);}
function taper(g,y0,y1,r0,r1,m=W,n=6){return put(g,cyl(r1,r0,y1-y0,n),m,0,(y0+y1)/2);}
function gem(g,y,r=.12,m=O,stretch=1.4){const o=put(g,octa(r),m,0,y);o.scale.y=stretch;return o;}
function frame(g,ro,ri,y,m=O,n=6,depth=.035){
  return slab(g,regPts(n,ro,Math.PI/6),depth,m,0,y,0,0,regPts(n,ri,Math.PI/6));
}
function blade(g,x,y,h=.85){
  const s=group(g,x,y,.12);s.rotation.z=-.08;s.name='sanctuary-blade';
  block(s,.07,.18,.07,I,0,0);block(s,.29,.045,.09,G,0,.17);
  slab(s,[[-.045,.2],[.045,.2],[.028,h-.12],[0,h],[-.028,h-.12]],.04,O);
  return s;
}
function shield(g,x,y,w=.42,h=.57,m=W){
  const s=slab(g,[[-w/2,h/2],[w/2,h/2],[w/2,-h*.2],[0,-h/2],[-w/2,-h*.2]],.105,m,x,y,.22,-.13);
  block(s,.032,h*.57,.015,O,0,-h*.24,.06);return s;
}
function finish(builder){return b=>{
  builder(b);
  b.updateMatrixWorld(true);
  const bounds=new THREE.Box3().setFromObject(b);
  return {height:bounds.max.y-b.getWorldPosition(new THREE.Vector3()).y,still:true,idle:still};
};}
const NAMES={
  B7:['铳卫','誓盾骑士','祈者','余烬祭司','石脊猎犬','裁决巨像'],
  B8:['骨矛尸','殓甲守卫','白骨巫医','冠骸咒师','噬骨爬兽','裂颚之王'],
  B9:['棱叶弓手','叶盾守卫','花杖医者','灵种先知','枝角灵鹿','苍冠古灵'],
  B10:['穿甲炮手','棱盾卫机','修复节点','棱镜术机','四足侦巡','锁芯统御者'],
};
function register(key,title,note,set){
  PIECE_STYLES[key]={title,note,names:Object.fromEntries(Object.keys(set).map((a,i)=>[a,NAMES[key][i]])),
    set:Object.fromEntries(Object.entries(set).map(([a,build])=>[a,finish(build)]))};
}

// B7 — The reference's stepped skirts, tapered helmets and vermilion weapons.
function knightBody(b,{wide=1,crest=true}={}){
  taper(b,0,.17,.29*wide,.23*wide,P);
  taper(b,.14,.67,.25*wide,.16*wide,W,5);
  put(b,cyl(.27*wide,.17*wide,.34,4),W,0,.78,.01,0,Math.PI/4);
  slab(b,[[-.3*wide,.03],[-.22*wide,.95],[.04,1.04],[.32*wide,.05]],.09,P,0,0,-.16);
  taper(b,.96,1.06,.085,.085,G);
  put(b,cyl(.105,.17,.28,4),W,0,1.19,0,0,Math.PI/4);
  block(b,.19,.027,.016,I,0,1.19,.122);
  block(b,.045,.29,.03,O,.04,.64,.213);
  if(crest)slab(b,[[-.015,0],[.08,.14],[.055,.28],[-.015,.18]],.045,O,0,1.3,-.01,Math.PI/2);
}
register('B7','圣所骑士',
  '沿用白境原作：层叠裙甲、收分盔面与细长朱橙武器。白石占主导，灰色切面压住体积；怪物以低伏长颚、巨肩重锤区分。整枚静止。',{
  gunner(b){
    knightBody(b,{crest:false});
    put(b,cone(.14,.19,4),W,0,1.41,0,0,Math.PI/4);
    block(b,.14,.29,.15,P,.26,.68,.02,0,.15);
    const rifle=group(b,.36,.34,.12);rifle.rotation.z=-.1;
    block(rifle,.09,1.05,.1,I);block(rifle,.15,.3,.16,W,0,.26);
    block(rifle,.09,.19,.1,O,0,1.05);block(rifle,.18,.04,.1,G,0,.75);
    slab(b,[[-.11,.15],[.1,.15],[.08,-.22],[-.1,-.29]],.09,W,-.25,.72,.02);
  },
  shield(b){knightBody(b);shield(b,-.29,.66);blade(b,.4,.35,1.2);block(b,.15,.26,.16,P,.27,.67,.02,0,.2);},
  healer(b){
    taper(b,0,.13,.29,.24,P);taper(b,.1,.97,.29,.12,W,6);
    slab(b,[[-.23,.7],[-.18,1.15],[0,1.43],[.18,1.15],[.23,.7]],.19,W,0,0,0,0,
      [[-.09,.99],[0,1.2],[.09,.99],[0,.94]]);
    block(b,.045,.33,.022,O,0,.53,.17);
    const staff=group(b,-.34,0,.04);block(staff,.045,1.43,.045,I);
    const cross=group(staff,0,1.43,0);block(cross,.27,.065,.065,O,0,-.033);block(cross,.065,.28,.065,O,0,-.14);
  },
  warlock(b){
    taper(b,0,.14,.28,.22,P);taper(b,.11,.91,.29,.1,W,5);
    put(b,cyl(.23,.15,.28,5),O,0,.96);
    gem(b,1.25,.16,W,1.2);const halo=frame(b,.3,.265,1.3,O);halo.position.z=-.06;
    const staff=group(b,.32,0,.08);block(staff,.036,1.24,.036,G);gem(staff,1.32,.085);
    slab(b,[[-.08,.1],[.08,.1],[0,-.24]],.055,W,-.26,.95,.02,.3);
  },
  beast(b){
    for(const s of [-1,1])for(const z of [-.3,.29])
      slab(b,[[-.075,0],[.1,0],[.13,.34],[.03,.46],[-.08,.32]],.16,P,s*.23,0,z,0);
    put(b,volume([[.29,.22,.42,0,-.04],[.52,.32,.48,0,-.05],[.72,.17,.34,0,-.11]],6),W);
    put(b,volume([[.3,.1,.14,0,.58],[.46,.22,.24,0,.49],[.65,.17,.12,0,.41]],4),W);
    block(b,.22,.028,.2,I,0,.36,.63);block(b,.21,.065,.19,P,0,.28,.63);
    for(const s of [-1,1])put(b,cone(.065,.24,4),O,s*.13,.72,.39,.2,0,-s*.2);
    slab(b,[[0,0],[.13,.1],[.03,.45],[-.06,.32]],.065,P,0,.5,-.48,Math.PI/2);
    for(const z of [-.28,-.05,.18])put(b,cone(.08,.18,4),P,0,.75,z);
  },
  boss(b){
    taper(b,0,.17,.52,.43,P);
    put(b,volume([[.13,.43,.32],[.68,.32,.28],[1.24,.61,.37],[1.43,.48,.32]],4),W);
    for(const s of [-1,1]){
      block(b,.34,.26,.43,W,s*.57,1.13,.01,0,-s*.08);
      block(b,.22,.7,.24,P,s*.58,.47,.04,0,s*.06);
    }
    put(b,cyl(.16,.23,.32,4),W,0,1.63,0,0,Math.PI/4);
    block(b,.26,.035,.018,I,0,1.65,.164);
    slab(b,[[-.11,0],[.11,0],[.07,.31],[0,.42],[-.07,.31]],.07,O,0,1.76,0);
    shield(b,-.59,.72,.57,.93);block(b,.06,.6,.035,O,0,.67,.365);
    const hammer=group(b,.83,.12,.13);block(hammer,.085,1.27,.085,I);
    block(hammer,.42,.3,.33,W,0,1.1);block(hammer,.055,.31,.34,O,0,1.095);
  },
});

// B8 — Broken hanging fangs and hollow shells; the void is the facial feature.
function ribCage(b,{y=.2,h=.62,r=.23,n=4}={}){
  radial(b,n,g=>{
    const w=r*1.35;
    slab(g,[[-w/2,0],[-w*.64,h*.45],[-w*.43,h],[w*.43,h],[w*.64,h*.45],[w/2,0]],.085,W,0,y,r,0,
      [[-w*.28,h*.22],[0,h*.14],[w*.28,h*.22],[w*.32,h*.6],[0,h*.82],[-w*.32,h*.6]]);
  },Math.PI/4);
}
function skull(b,y,r=.23,h=.38){
  // Four identical masks; each has one large eye socket and two hanging fangs.
  radial(b,4,g=>{
    slab(g,[[-r,0],[-r*.9,h*.72],[0,h],[r*.9,h*.72],[r,0],[r*.4,-.12],[r*.26,.05],[-r*.26,.05],[-r*.4,-.12]],.07,W,0,y,r*.72,0,
      [[-r*.56,h*.25],[0,h*.18],[r*.56,h*.25],[r*.46,h*.6],[-r*.46,h*.6]]);
  });
  gem(b,y+h*.38,r*.3,O,1);
}
function boneBase(b,r=.27){taper(b,0,.12,r,r*.81,P,4);}
function ribSpear(b,x,y){
  const s=group(b,x,y,0);block(s,.045,.92,.045,G);
  slab(s,[[-.11,.75],[0,1.24],[.11,.75],[.035,.85],[0,1.03],[-.035,.85]],.065,W);
  block(s,.04,.18,.05,O,0,.72);
}
register('B8','裂骸异族',
  '悬牙、肋笼与空眼窝：身体本身就是断开的白骨空腔，橙色藏在体内。四向面具随视角保持识别；巨躯是张开的双颚。',{
  gunner(b){
    boneBase(b);ribCage(b,{y:.13,h:.64,r:.19});skull(b,.87,.19,.34);
    ribSpear(b,.34,.02);
    slab(b,[[-.05,0],[.06,0],[.09,.51],[-.02,.7]],.06,P,-.27,.17,0);
  },
  shield(b){
    boneBase(b,.34);ribCage(b,{y:.12,h:.67,r:.25});skull(b,.93,.23,.34);
    radial(b,4,g=>slab(g,[[-.24,0],[0,-.09],[.24,0],[.31,.56],[.18,.82],[0,.7],[-.18,.82],[-.31,.56]],.1,W,0,.2,.36,0,
      [[-.04,.15],[.04,.15],[.04,.58],[-.04,.58]]));
  },
  healer(b){
    boneBase(b);ribCage(b,{y:.12,h:.66,r:.19});skull(b,.86,.18,.3);
    // A bone cross grown out of the staff, rather than a painted icon.
    const s=group(b,-.36,0,.04);block(s,.05,1.37,.055,P);
    block(s,.29,.065,.065,W,0,1.32);block(s,.065,.27,.065,W,0,1.23);
    block(s,.065,.065,.015,O,0,1.32,.043);
    gem(b,.56,.11,O,1.6);
  },
  warlock(b){
    boneBase(b,.3);ribCage(b,{y:.12,h:.95,r:.25});skull(b,1.13,.22,.37);
    radial(b,4,g=>slab(g,[[-.065,0],[.07,.07],[.12,.44],[.035,.7],[-.015,.23]],.065,W,0,1.36,.17));
    gem(b,.64,.15,O,1.8);
  },
  beast(b){
    // Four equal hooked legs: readable as a floor-crawling monster from any side.
    radial(b,4,g=>{
      slab(g,[[-.08,0],[.13,0],[.14,.18],[.04,.43],[-.11,.48],[-.06,.23]],.15,P,0,0,.35);
      slab(g,[[-.12,0],[.12,0],[.18,.21],[0,.32],[-.18,.21]],.08,W,0,.32,.34,0,
        [[-.075,.09],[.075,.09],[0,.21]]);
    },Math.PI/4);
    taper(b,.32,.55,.34,.22,W,4);skull(b,.56,.23,.26);
    gem(b,.96,.09,O,1.5);
  },
  boss(b){
    boneBase(b,.52);ribCage(b,{y:.12,h:.78,r:.39});
    // Four massive vertical jaws surround one open throat.
    radial(b,4,g=>{
      slab(g,[[-.16,.18],[-.31,.6],[-.34,1.15],[-.13,1.75],[.02,1.96],[.02,1.44],[-.13,.99],[-.09,.65],[.1,.3]],.18,W,0,.15,.36);
      slab(g,[[-.16,.1],[.16,.1],[.21,.48],[.08,.7],[.03,.31],[-.03,.31],[-.08,.7],[-.21,.48]],.1,P,0,.2,.49);
    });
    gem(b,1.16,.24,O,1.3);
    skull(b,1.32,.24,.38);
  },
});

// B9 — A thick, faceted leaf with a genuine pierced centre, never a curved petal.
function leaf(g,{w=.29,h=1.1,y=0,z=.1,lean=0,open=true,m=W}={}){
  const p=slab(g,[[0,0],[-w*.65,h*.17],[-w,h*.52],[-w*.55,h*.79],[0,h],[w*.55,h*.79],[w,h*.52],[w*.65,h*.17]],.08,m,0,y,z,0,
    open?[[0,h*.2],[-w*.52,h*.49],[0,h*.79],[w*.52,h*.49]]:null);
  p.rotation.x=lean;return p;
}
function leafRobe(b,{h=.92,r=.17,w=.22,open=false}={}){
  taper(b,0,.11,.25,.21,P,6);
  radial(b,4,g=>leaf(g,{w,h,y:.08,z:r,lean:-.08,open}),Math.PI/4);
}
function seedHead(b,y,r=.14){gem(b,y,r,W,1.55);}
register('B9','棱叶灵族',
  '把精灵的轻盈做成留白：四瓣尖叶、镂空叶脉与一枚朱橙种子。护卫撑开叶盾，术士结成花冠，四足怪化作枝角灵鹿；保留厚实的硬边石雕感。',{
  gunner(b){
    leafRobe(b,{h:.88,r:.12,w:.19});seedHead(b,1.1);
    radial(b,4,g=>leaf(g,{w:.07,h:.39,y:1.17,z:.07,open:false}),Math.PI/4);
    const bow=group(b,.34,.09,.06);bow.rotation.z=-.06;
    slab(bow,[[0,0],[.19,.36],[.25,.64],[.19,.91],[0,1.2],[.075,.78],[.1,.6],[.075,.42]],.065,W);
    block(bow,.028,1.08,.028,I,0,.06);block(bow,.045,.2,.055,O,0,.49);
  },
  shield(b){
    leafRobe(b,{h:.78,r:.19,w:.27});seedHead(b,1.12,.16);
    radial(b,4,g=>{leaf(g,{w:.27,h:1.05,y:.04,z:.31,open:true});block(g,.028,.33,.02,O,0,.4,.36);});
    gem(b,1.42,.075,O,1.9);
  },
  healer(b){
    leafRobe(b,{h:.94,r:.1,w:.18});seedHead(b,1.17,.125);
    const flower=group(b,-.35,.12,.06);block(flower,.035,1.12,.035,P);
    radial(flower,4,g=>leaf(g,{w:.095,h:.48,y:1.03,z:.065,lean:.35,open:false}));
    gem(flower,1.37,.09,O,1.35);block(b,.025,.28,.025,O,0,.31,.21);
  },
  warlock(b){
    taper(b,0,.12,.28,.21,P);
    radial(b,4,g=>leaf(g,{w:.29,h:1.62,y:.1,z:.13,open:true}),Math.PI/4);
    taper(b,.12,.43,.14,.055,W,4);gem(b,.86,.17,O,1.6);
    seedHead(b,1.47,.075);
  },
  beast(b){
    for(const s of [-1,1])for(const z of [-.27,.27])
      slab(b,[[-.045,0],[.05,0],[.11,.45],[.025,.53],[-.055,.29]],.085,W,s*.21,0,z);
    put(b,volume([[.35,.17,.35],[.54,.24,.42],[.7,.11,.28]],6),W);
    const neck=put(b,volume([[.51,.12,.1],[.93,.095,.09]],4),W,0,0,.29);neck.rotation.x=.18;
    put(b,volume([[.84,.08,.12,0,.4],[.96,.14,.17,0,.38],[1.04,.09,.1,0,.32]],4),P);
    for(const s of [-1,1]){
      slab(b,[[0,0],[s*.2,.16],[s*.27,.42],[s*.14,.29],[s*.1,.47],[s*.055,.21]],.045,W,s*.09,.98,.27);
      put(b,octa(.035),O,s*.1,.95,.51);
    }
    leaf(group(b,0,.55,-.35,Math.PI/2),{w:.07,h:.3,open:false,lean:-.4});
  },
  boss(b){
    taper(b,0,.15,.47,.32,P);
    radial(b,4,g=>{
      leaf(g,{w:.39,h:2.08,y:.1,z:.21,open:true});
      leaf(g,{w:.14,h:.77,y:.06,z:.42,open:false,lean:.35,m:P});
    },Math.PI/4);
    taper(b,.12,.73,.21,.07,W,4);gem(b,1.15,.22,O,1.65);
    seedHead(b,1.9,.13);
    radial(b,4,g=>put(g,octa(.06),O,0,.51,.43));
  },
});

// B10 — Clamped cores, stepped shoulders and deliberate dark separation gaps.
function machineCore(b,{w=.28,h=.72,y=.13}={}){
  block(b,w*.85,h,w*.85,I,0,y);
  radial(b,4,g=>{
    block(g,w*.66,h*.63,.1,W,0,y+h*.12,w*.45);
    block(g,w*.4,.065,.035,O,0,y+h*.62,w*.51+.04);
  });
}
function collar(b,y,r=.27){taper(b,y,y+.1,r,r,P,4);}
function clamp(g,w=.26,h=.9,y=.16,z=.26,m=W){
  return slab(g,[[-w/2,0],[w/2,0],[w/2,h*.18],[w*.14,h*.18],[w*.14,h*.78],[w/2,h*.78],[w/2,h],[-w/2,h]],.17,m,0,y,z);
}
register('B10','锁芯构装',
  '围绕一枚核心展开：四向锁爪、阶梯装甲、深色接缝与橙色锁舌。炮手、盾机、修复器、棱镜塔、爬行机和巨型反应炉各有独立轮廓。',{
  gunner(b){
    collar(b,0,.3);machineCore(b,{w:.37,h:.69});collar(b,.84,.24);
    block(b,.25,.23,.26,W,0,.95);block(b,.2,.035,.02,I,0,1.08,.142);
    const cannon=group(b,.28,.59,.17);cannon.rotation.x=-.17;
    block(cannon,.15,.18,.61,P,0,-.09,.24);block(cannon,.09,.09,.4,I,0,-.045,.69);
    block(cannon,.14,.14,.075,O,0,-.07,.91);
    block(b,.14,.4,.18,W,-.29,.47,0);
  },
  shield(b){
    collar(b,0,.35);machineCore(b,{w:.34,h:.86});
    radial(b,4,g=>{
      slab(g,[[-.27,0],[.27,0],[.27,.77],[.15,.9],[-.15,.9],[-.27,.77]],.13,W,0,.12,.31);
      block(g,.075,.32,.02,O,0,.41,.39);
      block(g,.33,.055,.025,I,0,.24,.39);
    });
    block(b,.22,.21,.22,P,0,1.02);gem(b,1.28,.07,O,1);
  },
  healer(b){
    collar(b,0,.28);machineCore(b,{w:.27,h:.77});collar(b,.91,.22);
    const top=group(b,0,1.12,0);block(top,.36,.105,.105,W,0,-.05);block(top,.105,.36,.105,W,0,-.18);
    block(top,.105,.105,.36,W,0,-.05);put(top,box(.11,.11,.11),O);
    radial(b,4,g=>{block(g,.09,.28,.1,P,0,.19,.28);block(g,.085,.07,.09,O,0,.51,.28);});
  },
  warlock(b){
    collar(b,0,.29);block(b,.17,1.2,.17,I,0,.08);
    radial(b,4,g=>clamp(g,.19,1.23,.13,.23));
    gem(b,.79,.18,O,1.3);collar(b,1.37,.25);
    put(b,octa(.2),W,0,1.63);block(b,.045,.29,.045,O,0,1.73);
  },
  beast(b){
    // C4 crawler. Inward joints sit in recesses; feet reach the platform.
    taper(b,.23,.46,.36,.29,I,4);taper(b,.43,.61,.37,.24,W,4);
    radial(b,4,g=>{
      block(g,.2,.13,.36,P,0,.32,.28);
      block(g,.14,.28,.17,W,0,0,.43);
      block(g,.08,.065,.025,O,0,.3,.47);
    });
    taper(b,.61,.71,.17,.17,P,4);gem(b,.79,.11,O,1);
  },
  boss(b){
    collar(b,0,.53);block(b,.46,1.58,.46,I,0,.1);
    radial(b,4,g=>{
      clamp(g,.45,1.72,.12,.4);
      block(g,.52,.2,.23,P,0,1.43,.41);
      block(g,.085,.36,.04,O,0,.69,.5);
      block(g,.25,.27,.27,W,0,0,.43);
    });
    collar(b,1.88,.39);gem(b,2.13,.21,O,1);
    radial(b,4,g=>block(g,.09,.29,.09,W,0,1.98,.28));
  },
});
