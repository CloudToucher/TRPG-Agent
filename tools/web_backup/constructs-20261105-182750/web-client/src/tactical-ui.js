export const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const glyphs = {
  move:'M4 12h16m-6-6 6 6-6 6M4 5v14', attack:'m5 19 13-13 2-4-4 2L3 17m0-4 8 8M3 21l3-3',
  guard:'M12 3 4 6v6c0 5 8 9 8 9s8-4 8-9V6zM8 12l3 3 5-6', bag:'M7 7V5a5 3 0 0 1 10 0v2M5 7h14l2 14H3zM8 11v3m8-3v3',
  skill:'m12 2 2 7 7 3-7 2-2 8-3-8-7-2 7-3z', undo:'M8 4 3 9l5 5M3 9h11a6 6 0 0 1 0 12h-3',
  sprint:'m13 3 4 3-4 5 5 5-3 5M3 7h5m-7 4h5m2 9 5-9-6-3', retreat:'M10 3H3v18h7m-2-9h13m-5-5 5 5-5 5',
  close:'m6 6 12 12M6 18 18 6', info:'M12 10v7m0-11v1M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20',
  log:'M5 3h14v18H5zM8 7h8m-8 5h8m-8 5h5', home:'M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6M8 12h8m-4-4v8',
  pause:'M8 4v16M16 4v16', play:'m7 4 13 8-13 8z', wound:'m8 3 4 4 4-4 5 5-4 4 4 4-5 5-4-4-4 4-5-5 4-4-4-4zM9 12h6',
  stun:'m12 2 2 6 6-2-3 6 5 3-7 1-3 6-2-6-7-1 5-3-3-6 6 2z', immobile:'M7 10V7a5 5 0 0 1 10 0v3M4 10h16v11H4zM12 14v3',
  fire:'M12 2c2 6-4 6-2 10 2-1 4-3 4-5 7 6 7 14-2 15C1 21 3 12 7 8c-1 6 2 5 2 3 0-4 3-5 3-9z',
  bleed:'M12 2C9 7 4 12 4 16a8 6 0 0 0 16 0c0-4-5-9-8-14z', prone:'M4 18h16M8 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4m-2 4h7l5 2M10 9l-4 4-3 2',
  slow:'M4 16a8 8 0 1 1 16 0M12 7v6l-3 3M2 20h20', reload:'M19 8a8 8 0 1 0 1 8m-6-8h5V3M9 9h6v9H9z',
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
const statusGlyph = {'重伤':'wound','眩晕':'stun','锁定':'immobile','无法移动':'immobile','定身':'immobile','燃烧':'fire','出血':'bleed','跌倒':'prone','减速':'slow','防御姿态':'guard'};
export function statuses(unit) {
  const names = new Set([...(unit.visible_status || []), ...(unit.status || []).map(s => typeof s==='string' ? s : s.name)]);
  if (unit.stats && healthSlots(unit.stats.hp, unit.stats.hp_max).some(s => s.state==='empty')) names.add('重伤');
  if (unit.guarding) names.add('防御姿态');
  return [...names].map(name => `<span class="status-icon status-${statusGlyph[name] || 'info'}" title="${esc(name)}">${icon(statusGlyph[name], name)}<span>${esc(name)}</span></span>`).join('');
}
export function costText(costs = []) {return costs.length ? costs.map(c=>({main:'主行动',sub:'副行动',reaction:'反应',free:'自由行动'})[c] || c).join(' + ') : '剩余移动力';}
export function moveHint(route) {
  if (!route || !route.cost) return '';
  return `${route.cost} 移动力 · ${costText(route.costs)}${route.use_main ? ' · 将消耗主行动，本轮不能再攻击' : ''}${route.warnings.length ? ' · '+route.warnings.join('；') : ''}`;
}
export function movementHint(actions = {}, routes = {}, speed = 0) {
  const paths = Object.values(routes).filter(r => r.cost > 0);
  if (!speed) return '当前状态无法移动';
  if (!paths.some(r => r.available !== false)) {
    const warnings = [...new Set(paths.flatMap(r => r.warnings || []))];
    return warnings.length ? '当前路径不可执行 · '+warnings.join('；') : '没有可达空格，或行动与剩余移动力已用完';
  }
  if (actions.move_started && actions.movement) return actions.main ? '优先使用剩余移动 · 超出时消耗主行动' : '使用剩余移动 · 主行动已用完';
  if (actions.sub) return actions.main ? '副行动移动可分段 · 远处橙格会额外消耗主行动' : '副行动移动可分段 · 主行动已用完';
  return '副行动已用完 · 本次移动将消耗主行动';
}
export const skillName = key => ({melee:'近战',shoot:'射击',shooting:'射击',evade:'闪避',athletics:'运动',survival:'生存',survive:'生存',perception:'察觉',search:'搜索',first_aid:'急救',mechanic:'机械',electronic:'电子',knowledge:'知识',stealth:'潜行',persuasion:'交涉',intimidation:'威吓',block:'格挡'})[key] || key;
export function activity(event) {
  if (!event) return '';
  if (event.action==='attack') return event.hit === false ? '攻击 · 被闪避' : `攻击${event.damage != null ? ' · '+event.damage+' 伤害' : ''}`;
  if (event.action==='move') return `移动 · ${Math.max(1, (event.path?.length || 2)-1)} 格`;
  return ({game_guard:'防御姿态 +2d8',end_turn:'行动结束',advance:'失能',reload:'更换弹匣',sprint:'冲刺',stand:'起身',game_equip:'切换装备',game_item:'使用物品',game_pickup:'拾取物品',game_cycle:'操作枪栓',game_clear_jam:'清障',game_undo:'撤回操作',game_ability:'使用技能',game_retreat:'撤离'})[event.action] || '';
}
