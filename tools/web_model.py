"""Markdown adapters and explicit public projections. Never return raw cards."""
import copy
import re
import yaml
from dice_engine import patch_fields, stat_changes
from web_store import digest, safe_path


def parse_card(text):
    match = re.match(r'^---\s*\n(.*?)\n---', text, re.S)
    if not match:
        raise ValueError('角色卡缺少 YAML frontmatter')
    data = yaml.safe_load(match.group(1))
    if not isinstance(data, dict) or not isinstance(data.get('stats'), dict):
        raise ValueError('角色卡 frontmatter 结构无效')
    return data


def tables(text):
    """Rows are scoped by heading, retaining source offsets for quantity edits."""
    section, heading, offset, table_header = '', '', 0, None
    result = []
    for line in text.splitlines(keepends=True):
        if line.startswith('#'):
            heading = line.lstrip('#').strip()
            if line.startswith('## '):
                section = heading
        if line.lstrip().startswith('|'):
            cols = [c.strip() for c in line.strip().strip('|').split('|')]
            if table_header is None:
                table_header = [c.replace('*', '') for c in cols]
            if cols and not all(re.fullmatch(r'[-: ]*', c) for c in cols):
                result.append(dict(section=section, heading=heading, table_header=table_header,
                                   cols=cols, offset=offset, line=line))
        else:
            table_header = None
        offset += len(line)
    return result


def inventory(text):
    items = []
    for row in tables(text):
        c = row['cols']
        if ('背包' in row['heading'] or '物品栏' in row['heading']) and len(c) >= 4 and c[0] not in ('物品', '物品名称', '—', ''):
            if re.fullmatch(r'\d+', c[1]):
                items.append(dict(name=c[0], quantity=int(c[1]), weight=c[2], note=c[3],
                                  row=row['offset'], item_id=digest((c[0]+'|'+str(len(items))).encode())[:16]))
    return items


def change_inventory(text, item_id, delta):
    items = {i['item_id']: i for i in inventory(text)}
    if item_id not in items:
        raise ValueError('物品表已变化，请重新读取物品')
    item = items[item_id]
    new = item['quantity'] + delta
    if type(delta) is not int or new < 0:
        raise ValueError('物品数量不足或数量无效')
    offset = item['row']
    end = text.find('\n', offset)
    if end < 0:
        end = len(text)
    row = text[offset:end]
    pieces = row.split('|')
    pieces[2] = re.sub(r'\d+', str(new), pieces[2], count=1)
    return text[:offset] + '|'.join(pieces) + text[end:]


def card(batch, relative):
    if not (relative.startswith('characters/active/') or relative.startswith('assets/active_enemies/')) or not relative.endswith('.md'):
        raise ValueError('只允许运行态角色卡和敌人卡')
    raw = batch.read(relative)
    if raw is None:
        raise ValueError('角色文件不存在')
    text = raw.decode('utf-8-sig')
    fm = parse_card(text)
    stats = fm['stats']
    for name in ('str', 'agi', 'con', 'per', 'int', 'wil', 'hp', 'hp_max'):
        if type(stats.get(name)) not in (int, float):
            raise ValueError(f'角色数值字段无效：{name}')
    basic = {}
    equipment_rows, status_rows = [], []
    for row in tables(text):
        c = row['cols']
        basic_table = not row['section'] and row['table_header'] == ['基本信息', '内容']
        if (row['section'] == '基本信息' or basic_table) and len(c) >= 2:
            label = c[0].replace('*', '')
            if label in ('姓名', '控制者', '外貌简述'):
                basic[label] = c[1]
        if row['section'] == '装备' and '背包' not in row['heading']:
            equipment_rows.append(c)
        if row['section'] == '状态' and row['heading'] in ('状态', '活跃效果追踪', '活跃效果追踪（每轮更新）'):
            status_rows.append(c)
    visual=fm.get('web_visual', {})
    if not isinstance(visual, dict):
        visual={}
    # Model names select hand-written geometry, never a combat role inferred from stats.
    model=visual.get('model', '')
    visual_profile=dict(model=model if isinstance(model,str) and re.fullmatch(r'[a-z0-9_-]{1,64}',model) else '')
    monster_rank=fm.get('monster_rank', '') if relative.startswith('assets/active_enemies/') else ''
    return dict(id=str(fm.get('id') or safe_path(batch.store.root, relative).stem),
                name=basic.get('姓名') or str(fm.get('name') or fm.get('id') or safe_path(batch.store.root, relative).stem),
                controller=basic.get('控制者') or fm.get('controller', '未标注'),
                appearance=basic.get('外貌简述', ''), stats=copy.deepcopy(stats),
                skills=fm.get('skills', {}), equipment=fm.get('equipment', {}),
                tier=fm.get('tier', 0), inventory=inventory(text),
                load_limit=stats.get('str', 0)*5, equipment_rows=equipment_rows, status_rows=status_rows,
                status=fm.get('web_status', fm.get('status', [])),
                item_rules=fm.get('web_items', {}), abilities=fm.get('web_abilities', []),
                visual=visual_profile, monster_rank=monster_rank if monster_rank in ('elite','boss') else '',
                behavior=fm.get('ai_behavior') or (re.search(r'行为[：:]\s*([a-z_]+)', text).group(1) if re.search(r'行为[：:]\s*([a-z_]+)', text) else 'manual'),
                combat_rules=fm.get('web_combat', {}), revision=digest(raw), path=relative)


PUBLIC_FIELDS = {'hp', 'stats', 'skills', 'equipment', 'inventory', 'status', 'controller', 'tier'}


def public_card(unit, own=False):
    known = set(unit.get('disclose', []))
    data = {k: copy.deepcopy(unit[k]) for k in ('id', 'name', 'side', 'type') if k in unit}
    # Player prose is never inferred from appearance, stats or a DM placement note.
    if unit.get('type') != 'player':
        data['known_info'] = unit.get('known_info', '')
    data['own'] = own
    data['visual'] = {'model': unit.get('visual', {}).get('model', '')}
    if unit.get('type') == 'enemy' and unit.get('monster_rank') in ('elite','boss'):
        data['monster_rank'] = unit['monster_rank']
    data['incapacitated'] = unit.get('removed',False) or unit['stats'].get('hp',0)<=0
    if own:
        for k in ('controller', 'stats', 'skills', 'equipment', 'inventory', 'load_limit',
                  'status', 'status_rows', 'equipment_rows', 'revision', 'tier'):
            if k in unit:
                data[k] = copy.deepcopy(unit[k])
    else:
        for field in known & PUBLIC_FIELDS:
            if field == 'hp':
                data.setdefault('stats', {}).update({k: unit['stats'][k] for k in ('hp', 'hp_max')})
            elif field == 'stats':
                data.setdefault('stats', {}).update({k: v for k, v in unit['stats'].items()
                                                    if k in ('str', 'agi', 'con', 'per', 'int', 'wil', 'hp', 'hp_max', 'sp', 'sp_max', 'ep', 'ep_max', 'pp')})
            elif field in unit:
                data[field] = copy.deepcopy(unit[field])
    # Battle-visible values are explicitly chosen by DM placement, not raw frontmatter.
    for field in ('position', 'initiative', 'actions', 'removed', 'group'):
        if field in unit:
            data[field] = copy.deepcopy(unit[field])
    return data
