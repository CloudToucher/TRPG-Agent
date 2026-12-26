import * as THREE from 'three';
import { M, hexPrism, hexDistance, world, put, HEX_R as R } from './style-lab.kit.js';
import { TILE_STYLES, buildBoard } from './style-lab.tiles.js';
import { PIECE_STYLES, createPiece } from './style-lab.pieces.js';
import { STATE_STYLES } from './style-lab.states.js';

// ============================================================================
// STYLE LAB · D — 整体合成图（13×11 战场 + 8 枚棋子 + 一套战术状态）
// ============================================================================

const TERRAIN={
  '2,0':'wall','2,1':'wall','3,-1':'wall',
  '7,-2':'high','8,-2':'high','7,-1':'high',
  '5,2':'cover','4,3':'cover','10,-3':'cover',
  '1,4':'rubble','9,-1':'rubble',
  '3,3':'water','4,2':'water',
  '0,5':'dark','11,-4':'dark',
};
const UNITS=[
  {id:'hero',q:2,r:3,arch:'gunner',side:'party'},
  {id:'ally1',q:1,r:4,arch:'healer',side:'party'},
  {id:'ally2',q:3,r:2,arch:'shield',side:'party'},
  {id:'boss',q:7,r:-1,arch:'boss',side:'enemy'},
  {id:'e1',q:8,r:-2,arch:'warlock',side:'enemy'},
  {id:'e2',q:9,r:-2,arch:'shield',side:'enemy'},
  {id:'spawn1',q:6,r:1,arch:'beast',side:'neutral'},
  {id:'spawn2',q:5,r:0,arch:'beast',side:'neutral'},
];
export function buildComposite(scene,pick){
  const tileStyle=TILE_STYLES[pick.A]?pick.A:'A1',pieceStyle=PIECE_STYLES[pick.B]?pick.B:'B1',stateStyle=STATE_STYLES[pick.C]?pick.C:'C1';
  const tiles=[];for(let c=0;c<13;c++)for(let r=0;r<11;r++){const q=c,rv=r-Math.floor(c/2);const key=q+','+rv;tiles.push({q,r:rv,key,type:TERRAIN[key]||'normal',blocked:TERRAIN[key]==='wall'});}
  const board=buildBoard(scene,tiles,tileStyle,{heave:false});
  // 战术状态演示
  const hero={q:2,r:3};const occupied=new Set(UNITS.map(u=>u.q+','+u.r));
  const marks=new Map();for(const e of board.map.values())marks.set(e.tile.key,STATE_STYLES[stateStyle].make(e));
  for(const t of tiles){if(t.blocked||occupied.has(t.key))continue;
    const d=hexDistance(t,hero);
    if(d===1||d===2)marks.get(t.key).set('move',t.key==='3,2');
    else if(d===3&&t.q<=5)marks.get(t.key).set('main',false);
    else if(t.q>=7&&t.q<=9&&!t.blocked)marks.get(t.key).set('range',false);}
  for(const k of ['4,2','5,1'])if(marks.has(k))marks.get(k).set('ability',false);
  if(marks.has('2,1'))marks.get('2,1').set('blocked',false);
  if(marks.has('3,1'))marks.get('3,1').set('blocked',false);
  if(marks.has('7,-1')){const e=board.map.get('7,-1');if(e)marks.get('7,-1').set('target',false);}
  // 棋子（挂在地块上随起伏）
  const pieces=[];const tags=[];
  for(const u of UNITS){const e=board.map.get(u.q+','+u.r);if(!e)continue;
    const p=createPiece(pieceStyle,u.arch,u.side);p.position.y=e.top;p.rotation.y=u.side==='party'?-.3:Math.PI-.3;e.group.add(p);pieces.push(p);
    tags.push({text:({gunner:'凛',healer:'薇尔',shield:u.side==='party'?'铁岸':'黑棘',boss:'泯灭者',warlock:'黑棘·术',beast:'裂隙爪牙'})[u.arch]||u.arch,at:new THREE.Vector3(e.x,e.top+p.userData.height+.3,e.z)});}
  return {root:board.root,tags,tick:t=>{board.tick(t);for(const p of pieces)p.userData.idle(t);},field:board};
}
