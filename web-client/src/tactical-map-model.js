/** Standalone map demo data. No campaign state, combat resolution, or network calls. */
export const MAP_VERSION = 1;
export const HEX_SIZE = .94;
export const DIRECTIONS = [[1,0],[0,1],[-1,1],[-1,0],[0,-1],[1,-1]];
export const TERRAINS = ['ground','rough','high','wall','cover','water'];
export const TERRAIN_LABELS = {ground:'平地',rough:'碎石 · 移动代价 2',high:'高台 · 检查高差',wall:'整格阻挡',cover:'实体掩体 · 不可穿行',water:'深水 · 不可步行'};
export const SCENARIOS = [
  {id:'clinic', number:'01', title:'余风城 · 急救站', english:'THE LAST TRIAGE', category:'城市救援',
    subtitle:'大灾变第三日 / 余风城东街', objective:'抵达急救站前的接应区',
    description:'停摆的街区里，急救站仍有接应信号。车辆构成断续掩体，侧巷连接后门，街口哨机正在瞄准主路。',
    design:['前门广场与侧巷形成两条接近路线','白色急救站与青色入口建立地点记忆','车辆、碎玻璃、断墙分别表达掩体与阻挡'],
    notes:['队伍准备穿过停车区，哨机开始锁定街口。','示意先沿车后转移，避开橙色预警格。','示意进入接应区，留下侧巷作为撤离方向。'],
    start:[3,11], goal:[8,4], enemy:[12,6], focus:[8,4], camera:{az:.63,el:.83,zoom:1}, seed:24031},
  {id:'harbor', number:'02', title:'九号码头 · 登船线', english:'THE QUIET FREIGHT', category:'垂直空间',
    subtitle:'港区封锁 / 九号货运泊位', objective:'穿过舷梯，抵达货轮甲板',
    description:'静止的货轮成为第二层战场。集装箱切出狭长货运通道，单线舷梯连接码头与甲板，岸桥吊装区保留明确预警。',
    design:['码头、三级舷梯与甲板共享同一高度数据','集装箱配色收敛，货运通道保持留白','深水、甲板落差与吊装预警独立表达'],
    notes:['队伍准备离开箱区，岸桥作业区发出预警。','示意绕过吊装区，向舷梯入口集结。','示意通过三级舷梯登船，高差沿路线连续变化。'],
    start:[2,10], goal:[17,3], enemy:[12,3], focus:[15,7], camera:{az:.72,el:.85,zoom:1}, seed:90317},
  {id:'salt', number:'03', title:'白盐盆地 · 中继站', english:'SIGNAL IN THE SALT', category:'自然地貌',
    subtitle:'干涸内海 / 七号中继站', objective:'沿盐脊抵达中继站信标',
    description:'白色盐壳包围着残留卤水，中继站立在抬升的岩台上。盐脊、晶簇与断裂采样线将空旷地貌组织成可读的接近路线。',
    design:['盐池按真实不可通行格生成连续岸线','晶簇集中成组，留出清楚的行走空间','高台经台阶抵达，信标保留独立轮廓'],
    notes:['队伍抵达盐湖边缘，断层区出现地表扰动。','示意沿盐脊绕过卤水池，接近台阶。','示意登上岩台，进入中继站接收范围。'],
    start:[3,11], goal:[10,4], enemy:[14,3], focus:[10,4], camera:{az:.64,el:.84,zoom:1}, seed:70329}
];
export const keyOf = (q,r) => `${q},${r}`;
export function random(seed) { let n=Number(seed)>>>0; return () => ((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296); }
export function position(col,row,cols=19,rows=13) {
  return {x:1.5*HEX_SIZE*(col-(cols-1)/2),z:Math.sqrt(3)*HEX_SIZE*(row+(col%2)/2-(rows-1)/2-.25)};
}
export function cellAt(map,col,row) { return map.cells.find(c=>c.col===col&&c.row===row); }
export function neighbors(map,cell) { return DIRECTIONS.map(([q,r])=>map.index.get(keyOf(cell.q+q,cell.r+r))).filter(Boolean); }
export function walkable(cell) { return !!cell && !['wall','cover','water'].includes(cell.terrain); }
export function canStep(a,b) { return walkable(a)&&walkable(b)&&Math.abs(a.height-b.height)<=.61; }
export function findPath(map,from,to,{safe=false}={}) {
  const start=Array.isArray(from)?cellAt(map,...from):from, goal=Array.isArray(to)?cellAt(map,...to):to;
  if(!walkable(start)||!walkable(goal))return [];
  const dist=new Map([[start.key,0]]), prev=new Map(), open=new Set([start.key]);
  while(open.size) {
    let k=null; for(const p of open)if(k===null||dist.get(p)<dist.get(k))k=p;
    open.delete(k); const c=map.index.get(k);
    if(c===goal) { const path=[c]; while(prev.has(path[0].key))path.unshift(map.index.get(prev.get(path[0].key))); return path; }
    for(const n of neighbors(map,c)) {
      if(!canStep(c,n))continue;
      const d=dist.get(k)+(n.terrain==='rough'?2:1)+(safe&&n.hazard?6:0);
      if(d<(dist.get(n.key)??Infinity)){dist.set(n.key,d);prev.set(n.key,k);open.add(n.key);}
    }
  }
  return [];
}
export function generateMap(id='clinic',seed) {
  const spec=SCENARIOS.find(s=>s.id===id); if(!spec)throw new Error(`Unknown map ${id}`);
  seed=seed===undefined?spec.seed:Number(seed)>>>0;
  const rand=random(seed),cols=19,rows=13,cells=[],objects=[],landmarks=[];
  for(let col=0;col<cols;col++)for(let row=0;row<rows;row++) {
    const q=col,r=row-Math.floor(col/2),p=position(col,row,cols,rows);
    cells.push({key:keyOf(q,r),col,row,q,r,...p,terrain:'ground',height:.34,zone:'field',variant:Math.floor(rand()*4),hazard:false});
  }
  const map={version:MAP_VERSION,id,seed,spec,cols,rows,cells,objects,landmarks};
  map.index=new Map(cells.map(c=>[c.key,c]));
  const at=(col,row)=>cellAt(map,col,row);
  const rect=(a,b,c,d,patch)=>{for(let x=a;x<=b;x++)for(let z=c;z<=d;z++)Object.assign(at(x,z),patch);};
  const object=(kind,a,b,c,d,extra={})=>{
    rect(a,b,c,d,{terrain:kind==='car'||kind==='barricade'?'cover':'wall'});
    objects.push({kind,a,b,c,d,...extra});
  };
  const mark=(name,col,row,kind='landmark')=>landmarks.push({name,col,row,kind});
  if(id==='clinic') {
    for(const c of cells) {c.zone=c.row>=5&&c.row<=8?'road':'walk';if(c.zone==='walk')c.height=.49;}
    object('clinic',3,10,1,3,{height:3.4});
    object('store',14,17,2,4,{height:2.5});
    object('ruin',13,17,10,11,{height:2});
    for(const [col,row,tone] of [[4,8,0],[7,6,1],[10,9,2],[13,8,0]])object('car',col,col,row,row,{tone});
    for(const [col,row] of [[2,6],[6,10],[16,6]])object('barricade',col,col,row,row);
    for(const [col,row] of [[12,9],[13,9],[14,6],[15,6],[1,3],[2,3]])Object.assign(at(col,row),{terrain:'rough'});
    rect(9,12,5,6,{hazard:true});
    mark('01  急救站',7,2);mark('02  后门侧巷',2,3);mark('03  便利店',16,3);mark('接应区',8,4,'objective');
  } else if(id==='harbor') {
    for(const c of cells) c.zone='dock';
    rect(14,18,0,12,{terrain:'water',height:.03,zone:'sea'});
    rect(16,18,1,11,{terrain:'high',height:2.02,zone:'deck'});
    Object.assign(at(14,7),{terrain:'high',height:.90,zone:'ramp'});
    Object.assign(at(15,7),{terrain:'high',height:1.46,zone:'ramp'});
    for(const [a,b,c,d,tone,tiers] of [[2,4,2,2,0,2],[2,5,5,5,1,1],[7,9,3,3,2,2],[7,9,9,9,0,1],[3,5,11,11,2,1],[11,12,10,10,1,2],[17,18,9,9,0,1]])object('container',a,b,c,d,{tone,tiers});
    for(const [col,row] of [[6,7],[10,5],[12,8]])object('barricade',col,col,row,row);
    rect(10,12,6,7,{hazard:true});
    mark('01  岸桥作业区',10,1);mark('02  登船舷梯',14,7);mark('03  货轮甲板',17,5);mark('甲板接应',17,3,'objective');
  } else {
    for(const c of cells)c.zone='salt';
    for(const c of cells) {
      const a=((c.col-4.5)/2.5)**2+((c.row-3.5)/2.4)**2;
      const b=((c.col-15.1)/2.7)**2+((c.row-9)/2.5)**2;
      if(a<1||b<1){c.terrain='water';c.height=.12;c.zone='brine';}
      else if((a<1.8||b<1.55)&&rand()<.35)c.terrain='rough';
    }
    rect(8,12,2,6,{terrain:'high',height:1.46,zone:'ridge'});
    for(const [col,row,h] of [[9,8,.70],[9,7,1.08],[7,5,.90]])Object.assign(at(col,row),{terrain:'high',height:h,zone:'stair'});
    object('relay',9,11,2,2,{height:2.5});
    for(const [col,row] of [[1,2],[2,7],[6,2],[14,5],[17,2],[17,11],[7,10]])object('crystal',col,col,row,row,{height:1+rand()*1.7});
    object('barricade',6,6,8,8);object('barricade',13,13,5,5);
    rect(9,12,9,10,{hazard:true});
    mark('01  七号中继站',10,2);mark('02  卤水池',4,4);mark('03  盐脊台阶',9,7);mark('信号接收区',10,4,'objective');
  }
  map.units=[{id:'leader',name:'铳卫',archetype:'gunner',side:'party',at:spec.start},{id:'medic',name:'随队医者',archetype:'healer',side:'party',at:[spec.start[0]+1,spec.start[1]]},{id:'sentry',name:'守区哨机',archetype:'shield',side:'enemy',at:spec.enemy}];
  map.route=findPath(map,spec.start,spec.goal,{safe:true});
  return map;
}
export function auditMap(map) {
  const violations=[];
  if(new Set(map.cells.map(c=>c.key)).size!==map.cells.length)violations.push('duplicate cells');
  for(const c of map.cells)if(!TERRAINS.includes(c.terrain)||!Number.isFinite(c.height))violations.push(`invalid cell ${c.key}`);
  for(const u of map.units)if(!walkable(cellAt(map,...u.at)))violations.push(`unit blocked ${u.id}`);
  if(!walkable(cellAt(map,...map.spec.goal)))violations.push('objective blocked');
  const route=findPath(map,map.spec.start,map.spec.goal);
  if(!route.length)violations.push('objective unreachable');
  for(const u of map.units)if(!findPath(map,u.at,map.spec.goal).length)violations.push(`isolated unit ${u.id}`);
  const start=cellAt(map,...map.spec.start),visited=new Set([start.key]),queue=[start];
  for(let i=0;i<queue.length;i++)for(const n of neighbors(map,queue[i]))if(!visited.has(n.key)&&canStep(queue[i],n)){visited.add(n.key);queue.push(n);}
  const isolated=map.cells.filter(c=>walkable(c)&&!visited.has(c.key));
  if(isolated.length)violations.push(`${isolated.length} isolated walkable cells`);
  return {version:map.version,scene:map.id,seed:map.seed,cells:map.cells.length,walkable:map.cells.filter(walkable).length,reachable:visited.size,routeLength:route.length,routeCost:route.slice(1).reduce((s,c)=>s+(c.terrain==='rough'?2:1),0),violations};
}
