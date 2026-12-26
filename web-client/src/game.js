export const DIRECTIONS = [[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]];
export const key = (q,r) => `${q},${r}`;
export const distance = (a,b) => (Math.abs(a.q-b.q)+Math.abs(a.r-b.r)+Math.abs(a.q+a.r-b.q-b.r))/2;
export function makeBoard(){
  const obstacles = new Map([['-1,0',1.05],['1,0',1.65],['0,-2',1.05],['2,-2',0.72],['-2,2',0.66]]);
  const tiles = [];
  for(let q=-3;q<=3;q++) for(let r=Math.max(-3,-q-3);r<=Math.min(3,-q+3);r++)
    tiles.push({q,r,key:key(q,r),height:obstacles.get(key(q,r))||0,blocked:obstacles.has(key(q,r))});
  return tiles;
}
export class Game {
  constructor(){this.reset();}
  reset(){
    this.tiles=makeBoard();this.board=new Map(this.tiles.map(t=>[t.key,t]));
    this.hero={id:'hero',name:'执白者',q:0,r:2,hp:10,maxHp:10,shield:0};
    this.enemies=[
      {id:'shade',name:'掠影',title:'THE STRIDER',kind:'strider',q:-2,r:0,hp:4,maxHp:4,move:2,damage:1},
      {id:'scar',name:'刻痕',title:'THE SENTINEL',kind:'sentinel',q:1,r:-2,hp:5,maxHp:5,move:1,damage:2},
      {id:'ember',name:'余烬',title:'THE ACOLYTE',kind:'acolyte',q:3,r:-1,hp:4,maxHp:4,move:2,damage:1},
    ];
    this.round=1;this.main=true;this.minor=true;this.phase='player';this.kills=0;this.totalDamage=0;
  }
  get alive(){return this.enemies.filter(e=>e.hp>0);}
  occupied(except){return new Set([this.hero,...this.alive].filter(u=>u.id!==except).map(u=>key(u.q,u.r)));}
  paths(start,limit=Infinity,occupied=this.occupied(start.id)){
    const paths=new Map([[key(start.q,start.r),[]]]), queue=[start];
    for(let i=0;i<queue.length;i++){const current=queue[i],path=paths.get(key(current.q,current.r));
      if(path.length>=limit)continue;
      for(const [dq,dr]of DIRECTIONS){const k=key(current.q+dq,current.r+dr),tile=this.board.get(k);
        if(!tile||tile.blocked||occupied.has(k)||paths.has(k))continue;
        paths.set(k,[...path,tile]);queue.push(tile);
      }
    }return paths;
  }
  get moves(){if(this.phase!=='player'||!this.minor)return new Map();const p=this.paths(this.hero,3);p.delete(key(this.hero.q,this.hero.r));return p;}
  get targets(){return this.phase==='player'&&this.main?this.alive.filter(e=>distance(this.hero,e)===1):[];}
  move(k){if(this.phase!=='player'||!this.minor)return null;const path=this.moves.get(k);if(!path)return null;
    this.minor=false;const t=path.at(-1);this.hero.q=t.q;this.hero.r=t.r;return path;}
  attack(id,roll){if(!Number.isInteger(roll)||roll<1||roll>6)return null;const target=this.targets.find(e=>e.id===id);if(!target)return null;
    this.main=false;const damage=Math.min(target.hp,roll);target.hp-=damage;this.totalDamage+=damage;
    if(roll===6)this.hero.hp=Math.min(10,this.hero.hp+1);
    if(target.hp===0)this.kills++;if(!this.alive.length)this.phase='victory';
    return {damage,killed:target.hp===0,critical:roll===6,target};}
  guard(){if(this.phase!=='player'||!this.minor)return false;this.minor=false;this.hero.shield=2;return true;}
  beginEnemyTurn(){if(this.phase!=='player')return false;this.phase='enemy';return true;}
  enemyPath(id){const e=this.alive.find(e=>e.id===id);if(!e||this.phase!=='enemy')return [];
    const occupied=this.occupied(id);occupied.delete(key(this.hero.q,this.hero.r));
    const fullPath=this.paths(e,Infinity,occupied).get(key(this.hero.q,this.hero.r));
    return fullPath?fullPath.slice(0,-1).slice(0,e.move):[];}
  moveEnemy(id,path){const e=this.alive.find(e=>e.id===id);if(!e||!path.length||this.phase!=='enemy')return;const t=path.at(-1);e.q=t.q;e.r=t.r;}
  enemyAttack(id){const e=this.alive.find(e=>e.id===id);if(!e||this.phase!=='enemy'||distance(e,this.hero)!==1)return null;
    const blocked=Math.min(this.hero.shield,e.damage),damage=e.damage-blocked;
    this.hero.shield-=blocked;this.hero.hp=Math.max(0,this.hero.hp-damage);if(!this.hero.hp)this.phase='defeat';return {damage,blocked};}
  finishEnemyTurn(){if(this.phase!=='enemy')return false;this.phase='player';this.round++;this.main=true;this.minor=true;this.hero.shield=0;return true;}
}
