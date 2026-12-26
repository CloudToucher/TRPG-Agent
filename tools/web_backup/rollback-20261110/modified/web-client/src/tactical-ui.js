export const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const glyphs = {
  move:'M4 12h16m-6-6 6 6-6 6M4 5v14', attack:'m5 19 13-13 2-4-4 2L3 17m0-4 8 8M3 21l3-3',
  guard:'M12 3 4 6v6c0 5 8 9 8 9s8-4 8-9V6zM8 12l3 3 5-6', bag:'M7 7V5a5 3 0 0 1 10 0v2M5 7h14l2 14H3zM8 11v3m8-3v3',
  skill:'m12 2 2 7 7 3-7 2-2 8-3-8-7-2 7-3z', shadow:'M14 2c-3 3-6 5-6 9a4 4 0 0 0 8 0c0-2-1-4-2-5 0 3-2 3-2 5a2 2 0 0 1-2-2c0-2 2-5 4-7zM3 21l18-18', mist:'M4 8a4 4 0 0 1 7-2 5 5 0 0 1 9 2 4 4 0 0 1 0 8H6a4 4 0 0 1-2-8zm2 7-2 3m8-3-2 3m8-3-2 3', undo:'M8 4 3 9l5 5M3 9h11a6 6 0 0 1 0 12h-3',
  sprint:'m13 3 4 3-4 5 5 5-3 5M3 7h5m-7 4h5m2 9 5-9-6-3', retreat:'M10 3H3v18h7m-2-9h13m-5-5 5 5-5 5',
  close:'m6 6 12 12M6 18 18 6', info:'M12 10v7m0-11v1M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20',
  log:'M5 3h14v18H5zM8 7h8m-8 5h8m-8 5h5', home:'M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6M8 12h8m-4-4v8',
  pause:'M8 4v16M16 4v16', play:'m7 4 13 8-13 8z', wound:'m8 3 4 4 4-4 5 5-4 4 4 4-5 5-4-4-4 4-5-5 4-4-4-4zM9 12h6',
  stun:'m12 2 2 6 6-2-3 6 5 3-7 1-3 6-2-6-7-1 5-3-3-6 6 2z', immobile:'M7 10V7a5 5 0 0 1 10 0v3M4 10h16v11H4zM12 14v3',
  fire:'M12 2c2 6-4 6-2 10 2-1 4-3 4-5 7 6 7 14-2 15C1 21 3 12 7 8c-1 6 2 5 2 3 0-4 3-5 3-9z',
  bleed:'M12 2C9 7 4 12 4 16a8 6 0 0 0 16 0c0-4-5-9-8-14z', prone:'M4 18h16M8 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4m-2 4h7l5 2M10 9l-4 4-3 2',
  slow:'M4 16a8 8 0 1 1 16 0M12 7v6l-3 3M2 20h20', reload:'M19 8a8 8 0 1 0 1 8m-6-8h5V3M9 9h6v9H9z',
  slash:'M5 20 19 4M8 4h11v11', ring:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 5a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  spike:'M12 2 19 22l-7-4-7 4zM12 7v11', cross:'M10 3h4v7h7v4h-7v7h-4v-7H3v-4h7z',
  gear:'M12 3v3m0 12v3M3 12h3m12 0h3M5.6 5.6l2.1 2.1m8.6 8.6 2.1 2.1m0-12.8-2.1 2.1m-8.6 8.6-2.1 2.1M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  eye:'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zm10-3a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  sound:'M4 9v6h4l5 4V5L8 9zm12-1a5 5 0 0 1 0 8m3-11a9 9 0 0 1 0 14',
};
export const icon = (name, label='') => `<svg viewBox="0 0 24 24" ${label ? `role="img" aria-label="${esc(label)}"` : 'aria-hidden="true"'}><path d="${glyphs[name] || glyphs.info}"/></svg>`;
export function healthSlots(hp, maximum) {
  if (!Number.isFinite(maximum) || maximum <= 0) return [];
  return Array.from({length: Math.ceil(maximum / 2)}, (_, i) => {
    const capacity = Math.min(2, maximum - i * 2), remaining = Math.max(0, Math.min(capacity, hp - i * 2));
    return {capacity, remaining, state: remaining === capacity ? 'healthy' : remaining > 0 ? 'wounded' : 'empty'};
  });
}
export function paintHealth(element, hp, maximum) {
  const slots = healthSlots(hp, maximum);
  // Stable nodes allow transitions to finish across server polls.
  while (element.children.length > slots.length) element.lastChild.remove();
  while (element.children.length < slots.length) element.append(document.createElement('i'));
  slots.forEach((slot, i) => {element.children[i].className = `hp-pip ${slot.state}`; element.children[i].title = `${slot.remaining}/${slot.capacity}`;});
  element.setAttribute('role', 'img');
  element.setAttribute('aria-label', slots.length ? `生命 ${Math.max(0,hp)}/${maximum}；红色健康，灰橙受伤，灰黑耗空` : '生命情报未公开');
}
const statusGlyph = {'重伤':'wound','眩晕':'stun','锁定':'immobile','无法移动':'immobile','定身':'immobile','燃烧':'fire','出血':'bleed','跌倒':'prone','减速':'slow','致盲':'mist','防御姿态':'guard'};
export function statuses(unit) {
  const names = new Set([...(unit.visible_status || []), ...(unit.status || []).map(s => typeof s==='string' ? s : s.name)]);
  if (unit.environment?.includes('fire')) names.add('火区中');
  if (unit.stats && healthSlots(unit.stats.hp, unit.stats.hp_max).some(s => s.state==='empty')) names.add('重伤');
  if (unit.guarding) names.add('防御姿态');
  if (unit.summon) names.add(`${unit.summon.label}${unit.summon.remaining!=null?' · '+unit.summon.remaining+' 回合':''}`);
  return [...names].map(name => {const glyph=name==='火区中'?'fire':statusGlyph[name];return `<span class="status-icon status-${glyph || 'info'}" title="${esc(name)}">${icon(glyph, name)}<span>${esc(name)}</span></span>`;}).join('')
    + (unit.effects||[]).map(effect=>`<span class="status-icon status-info" title="${esc(effect.description)}">${icon(effect.icon||'skill')}<span>${esc(effect.label)} · ${esc(effect.remaining)} 回合</span></span>`).join('');
}
export function costText(costs = []) {return costs.length ? costs.map(c=>({main:'主行动',sub:'副行动',reaction:'反应',free:'自由行动'})[c] || c).join(' + ') : '剩余移动力';}
export function moveHint(route) {
  if (!route || !route.cost) return '';
  return `${route.uncertain?'最多 ':''}${route.cost} 移动力 · ${costText(route.costs)}${route.use_main ? ' · 用主行动后无法攻击' : ''}${route.uncertain?' · 视野不明':''}${route.warnings?.length ? ' · '+route.warnings.join('；') : ''}`;
}
export function movementHint(actions = {}, routes = {}, speed = 0) {
  const paths = Object.values(routes).filter(r => r.cost > 0);
  if (!speed) return '当前状态无法移动';
  if (!paths.some(r => r.available !== false)) {
    const warnings = [...new Set(paths.flatMap(r => r.warnings || []))];
    return warnings.length ? '当前路径不可执行 · '+warnings.join('；') : '没有可达空格，或行动与剩余移动力已用完';
  }
  if (actions.move_started && actions.movement) return `移动 · 剩余 ${actions.movement}`;
  return actions.sub ? '选择落脚点' : '移动 · 将消耗主行动';
}
export const skillName = key => ({construct:'构式',melee:'近战',shoot:'射击',shooting:'射击',evade:'闪避',athletics:'运动',survival:'生存',survive:'生存',perception:'察觉',search:'搜索',first_aid:'急救',mechanic:'机械',electronic:'电子',knowledge:'知识',stealth:'潜行',persuasion:'交涉',intimidation:'威吓',block:'格挡'})[key] || key;
export function activity(event) {
  if (!event) return '';
  if (event.action==='attack') return event.hit === false ? '攻击 · 被闪避' : `攻击${event.damage != null ? ' · '+event.damage+' 伤害' : ''}`;
  if(event.ability)return event.ability_label||'施放构式';
  if (event.action==='move') return `移动 · ${Math.max(0, (event.path?.length || 1)-1)} 格${event.stopped?' · 受阻':''}`;
  return ({game_dismiss:'解除召唤',game_guard:'防御姿态 +2d8',game_throw:event.throwable==='燃烧瓶'?'投掷燃烧瓶':event.throwable==='手雷'?'投掷手雷':'投掷物',game_detonate:'手雷爆炸',game_guard:'防御姿态 +2d8',end_turn:'行动结束',advance:'失能',reload:'更换弹匣',sprint:'冲刺',stand:'起身',game_equip:'切换装备',game_item:'使用物品',game_pickup:'拾取物品',game_cycle:'操作枪栓',game_clear_jam:'清障',game_undo:'撤回操作',game_ability:'使用技能',game_retreat:'撤离'})[event.action] || '';
}

export function unitIdentity(unit) {
  const side=({party:'我方',enemy:'敌方',neutral:'中立'})[unit.side]||'';
  return [unit.own?'当前操控':side,unit.type==='player'?'玩家角色':unit.type==='npc'?'非玩家角色':''].filter(Boolean).join(' · ');
}

export function affiliation(unit, viewerSide='party') {
  if (unit.own) return {style:'hero',mark:'你',label:'当前操控'};
  if (!unit.side || unit.side==='neutral') return {style:'neutral',mark:'中',label:'中立'};
  return unit.side===viewerSide ? {style:'ally',mark:'友',label:'友方'} : {style:'enemy',mark:'敌',label:'敌对'};
}

export function abilityAimHint(ability, preview) {
  if (!ability) return '';
  if (preview) return [ability.label, preview.distance!=null?`${ability.target==='line'?'穿过':'距离'} ${preview.distance} 格`:`覆盖 ${preview.cells?.length||0} 格`,
    preview.uncertain?'视野不明':null,
    costText([ability.actual_cost||ability.cost]),`${ability.sp||0} SP`].filter(Boolean).join(' · ');
  return ability.target==='line'?(ability.fixed_length?`选择方向 · 穿刺 ${ability.range??0} 格`:'选择穿刺终点'):
    ability.target==='area'?'选择落点':ability.target==='tile'?'选择作用格':'选择目标';
}

export function abilitySummary(ability) {
  if (ability.summary) return ability.summary;
  const shape={line:'直线穿刺',area:'区域效果',tile:'格子效果',unit:'指定目标',self:'自身效果'}[ability.target]||'特殊能力';
  return `${shape}${ability.range!=null?' · '+ability.range+' 格':''}`;
}

export function eventSummary(event) {
  const fireDamage=(event.environment_hits||[]).map(h=>`${h.target_name||h.target} ${h.phase==='enter'?'进入火区':'持续灼烧'} −${h.damage} HP`).join('、');
  if (event.action==='move'&&event.path) return `前进 ${Math.max(0,event.path.length-1)} 格${event.stopped?' · '+event.stopped:''}${fireDamage?'；'+fireDamage:''}`;
  if(fireDamage)return fireDamage;
  if(event.zone_expired&&event.effect==='fire')return '火势熄灭';
  if(event.throwable){const hits=event.hits?.filter(h=>h.damage);return `${event.throwable} · ${event.armed?'已落地，待引爆':event.armed===false?'':'覆盖 '+(event.cells?.length||0)+' 格'}${hits?.length?' · 命中 '+hits.length+' 个目标':''}`;}
  if (event.ability) {
    if (event.trajectory) return `${event.ability_label||'构式'} · `+(event.hits?.length?event.hits.map(h=>`${h.target_name||h.target} ${h.hit?'−'+h.damage+' HP':'闪避'}`).join('、'):'已射出');
    return `${event.ability_label||'构式'} · 已施放`;
  }
  return event.narration;
}

export function movementResult(event) {
  if (event.action!=='move'||!event.intended_destination) return '';
  const arrived=event.path?.at(-1),destination=event.intended_destination;
  return `意图 (${destination.join(', ')}) → 实际 (${arrived?.join(', ')||'原地'}) · 消耗 ${event.cost??0} 移动力 / ${costText(event.costs||[])}${event.stopped?' · '+event.stopped:''}`;
}
