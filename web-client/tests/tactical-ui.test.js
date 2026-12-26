import test from 'node:test';
import assert from 'node:assert/strict';
import { healthSlots, statuses, moveHint, movementHint, skillName, affiliation, abilityAimHint, movementResult, abilitySummary, eventSummary } from '../src/tactical-ui.js';
test('two HP slots distinguish health, partial injury and emptied slots',()=>{
  assert.deepEqual(healthSlots(3,6).map(s=>s.state),['healthy','wounded','empty']);
  assert.deepEqual(healthSlots(5,5).map(s=>s.state),['healthy','healthy','healthy']);
  assert.deepEqual(healthSlots(0,5).map(s=>s.state),['empty','empty','empty']);
});

test('identity follows control and allegiance independently of creature or player type',()=>{
  assert.equal(affiliation({type:'enemy',side:'party'}).style,'ally');
  assert.equal(affiliation({type:'player',side:'enemy'}).style,'enemy');
  assert.equal(affiliation({type:'npc',side:'neutral'}).mark,'中');
  assert.equal(affiliation({own:true,side:'party'}).mark,'你');
});

test('ability guidance respects its targeting contract and unknown outcomes',()=>{
  assert.match(abilityAimHint({target:'line',requires_los:true}),/穿刺终点/);
  assert.match(abilityAimHint({target:'line',fixed_length:true,range:4,requires_los:false}),/选择方向.*4 格/);
  assert.doesNotMatch(abilityAimHint({target:'area'}),/黑雾/);
  assert.match(abilityAimHint({label:'试验',target:'line',sp:3,cost:'main'},
    {distance:4,uncertain:true,targets:[]}),/视野不明.*主行动.*3 SP/);
  assert.equal(abilitySummary({target:'area',range:3}),'区域效果 · 3 格');
  assert.equal(abilitySummary({summary:'自定义用途'}),'自定义用途');
  assert.match(eventSummary({ability:'arrow',trajectory:[[0,0],[1,0]],ability_label:'箭',hits:[]}),/已射出/);
  assert.match(eventSummary({ability:'arrow',trajectory:[[0,0],[1,0]],hits:[{target_name:'可见目标',hit:true,damage:5}]}),/可见目标 −5 HP/);
  assert.match(movementResult({action:'move',intended_destination:[4,2],path:[[1,2],[2,2]],cost:1,costs:['sub'],stopped:'受阻'}),
    /意图 \(4, 2\) → 实际 \(2, 2\).*消耗 1.*受阻/);
});
test('wound icon follows depleted slots and state icons are accessible SVG',()=>{
  assert.match(statuses({stats:{hp:3,hp_max:6},status:['燃烧','眩晕','无法移动']}),/aria-label="重伤"/);
  assert.match(statuses({guarding:true}),/aria-label="防御姿态"/);
  assert.doesNotMatch(statuses({stats:{hp:6,hp_max:6}}),/重伤/);
});
test('main action substitution is explained before committing movement',()=>{
  assert.match(moveHint({cost:2,costs:['main'],use_main:true,warnings:[]}),/主行动.*无法攻击/);
  assert.match(moveHint({cost:1,costs:[],use_main:false,warnings:[]}),/剩余移动力/);
});
test('unavailable special terrain explains the blocker instead of promising main action movement',()=>{
  const blocked={'1,2':{cost:1,available:false,warnings:['special terrain effect is undefined']}};
  assert.match(movementHint({main:1,sub:0},blocked,3),/special terrain effect is undefined/);
  assert.doesNotMatch(movementHint({main:1,sub:0},blocked,3),/本次移动将消耗/);
  assert.match(movementHint({main:0,sub:0},{},3),/已用完/);
  assert.match(movementHint({main:1,sub:1},{},0),/状态无法移动/);
  assert.equal(skillName('mechanic'),'机械');
});
