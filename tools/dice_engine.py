#!/usr/bin/env python3
"""
dice_engine.py - d8 骰子引擎 + 实体 ID 读写

提供三个核心功能：
1. roll(expr)     — 解析骰式表达式，投骰（含追骰），返回结构化结果
2. stat(id,field) — 从 md 文件读取实体属性字段值
3. stat_update(id,field,delta,reason) — 修改属性值并写入日志

用法（命令行模式）：
  python dice_engine.py roll "(3+2-1)d8 | 攻击示例"
  python dice_engine.py stat "林立" hp
  python dice_engine.py stat_update "林立" hp -12 "消防斧伤害"
  python dice_engine.py roll "(林立.base_dmg+林立.str+2-警察丧尸A.armor)d8 | 偷袭"
"""

import re
import ast
import random
import json
import sys
import os
import yaml
from datetime import datetime
from pathlib import Path

# ────────────────────────────────────────────────────────────
# 路径约定
# ────────────────────────────────────────────────────────────

ROOT = Path(__file__).resolve().parent.parent          # trpg/
CHARACTERS_DIR = ROOT / "characters" / "active"
ENEMIES_DIR    = ROOT / "assets" / "active_enemies"    # 战斗中临时创建的敌人文件
LOGS_DIR       = ROOT / "logs" / "system"


DICE_POOL_FILE = Path(__file__).resolve().parent / "dice_pool.md"


# ────────────────────────────────────────────────────────────
# 兼容旧骰池的纯解析器；正常 roll() 已改为本地直接投 d8
# ────────────────────────────────────────────────────────────

def parse_pool(text: str) -> list[int]:
    """Read only numeric rows inside d8 sections, including appended pools."""
    pool, inside = [], False
    for line in text.splitlines():
        if line.strip() == "d8:":
            inside = True
        elif inside and re.fullmatch(r"\s*[1-8](?:\s*,\s*[1-8])*\s*", line):
            pool.extend(int(v) for v in line.split(','))
        elif inside and line.strip():
            if re.match(r"^\s*\d+\s*[,，]", line):
                raise ValueError("骰池数字行损坏，拒绝跳过")
            inside = False
    return pool


def pool_text(pool: list[int]) -> str:
    stamp = datetime.now().astimezone().isoformat(timespec="seconds")
    rows = [f"【骰池剩余】 更新时间：{stamp}", "", "d8:"]
    rows += ["  " + ", ".join(map(str, pool[i:i+10])) for i in range(0, len(pool), 10)]
    return "\n".join(rows) + f"\n\n共 {len(pool)} 个 d8。\n"


def _load_pool() -> list[int]:
    return parse_pool(DICE_POOL_FILE.read_text(encoding="utf-8-sig")) if DICE_POOL_FILE.exists() else []


def patch_fields(text: str, changes: dict) -> str:
    """Replace only addressed YAML nodes; keep unrelated fields, comments and body."""
    match = re.match(r"^---[^\S\r\n]*\r?\n(.*?)\r?\n---", text, re.S)
    if not match:
        raise ValueError("角色卡缺少 YAML frontmatter")
    source = match.group(1)
    tree = yaml.compose(source)
    edits, additions = [], []
    for field, value in changes.items():
        node = tree
        parts = field.split('.')
        for part in parts:
            if not isinstance(node, yaml.MappingNode):
                raise ValueError(f"不支持的字段：{field}")
            node = next((v for k, v in node.value if k.value == part), None)
            if node is None:
                break
        replacement = yaml.safe_dump(value, allow_unicode=True, default_flow_style=True).strip()
        if replacement.endswith('\n...'):
            replacement = replacement[:-4]
        if node is None:
            if len(parts) != 1:
                raise ValueError(f"字段不存在：{field}；请先由 DM 扩展角色卡")
            additions.append(f"{field}: {replacement}")
        else:
            if not isinstance(node, yaml.ScalarNode):
                segment = source[node.start_mark.index:node.end_mark.index]
                trailing = re.search(r'(\r?\n[ \t]*)$', segment)
                if trailing:
                    replacement += trailing.group(1)
            edits.append((node.start_mark.index, node.end_mark.index, replacement))
    ordered = sorted(edits)
    if any(a[1] > b[0] for a, b in zip(ordered, ordered[1:])):
        raise ValueError("不允许同时修改父字段与子字段")
    for start, end, replacement in reversed(ordered):
        source = source[:start] + replacement + source[end:]
    if additions:
        source += "\n" + "\n".join(additions)
    result = text[:match.start(1)] + source + text[match.end(1):]
    yaml.safe_load(source)  # Validate before returning any edited text.
    return result


def stat_changes(text: str, changes: dict) -> tuple[str, list[dict]]:
    """Pure adapter used by both CLI and the web transaction."""
    fm = yaml.safe_load(re.match(r"^---\s*\n(.*?)\n---", text, re.S).group(1))
    fields, results = {}, []
    for field, delta in changes.items():
        if not isinstance(delta, (int, float)) or isinstance(delta, bool):
            raise ValueError("数值变更必须为数字")
        key = next((k for k in (field, f'stats.{field}', f'skills.{field}', f'equipment.{field}')
                    if _get_nested(fm, k) is not None), None)
        if key is None:
            raise KeyError(field)
        old = _get_nested(fm, key)
        if not isinstance(old, (int, float)):
            raise ValueError("只能增加/减少数值字段")
        maximum = _get_nested(fm, key + '_max')
        new = old + delta
        if maximum is not None:
            new = min(new, maximum)
        leaf = key.split('.')[-1]
        if leaf in ('sp', 'ep', 'pp', 'current_mag', 'spare_mags') and new < 0:
            raise ValueError("资源不足")
        if leaf == 'pp':
            new = min(100, new)
        fields[key] = new
        results.append(dict(field=field, old=old, new=new, max=maximum))
    return patch_fields(text, fields), results


# ────────────────────────────────────────────────────────────
# 实体数据读写
# ────────────────────────────────────────────────────────────

def _find_entity_file(entity_id: str) -> Path | None:
    """在角色目录和敌人目录中查找实体 md 文件。"""
    # 先找角色
    for f in CHARACTERS_DIR.glob("*.md"):
        if f.stem == entity_id:
            if not f.resolve().is_relative_to(ROOT.resolve()):
                raise ValueError('实体路径越出项目目录')
            return f
    # 再找敌人
    for f in ENEMIES_DIR.glob("*.md"):
        if f.stem == entity_id:
            if not f.resolve().is_relative_to(ROOT.resolve()):
                raise ValueError('实体路径越出项目目录')
            return f
    return None


def _parse_frontmatter(path: Path) -> dict:
    """解析 md 文件的 YAML frontmatter（--- ... --- 块）。"""
    text = path.read_text(encoding="utf-8")
    match = re.match(r"^---\s*\n(.*?)\n---", text, re.DOTALL)
    if not match:
        return {}
    try:
        return yaml.safe_load(match.group(1)) or {}
    except Exception:
        return {}


def _write_frontmatter(path: Path, data: dict) -> None:
    """将修改后的 frontmatter 写回 md 文件，保留正文内容。"""
    text = path.read_text(encoding="utf-8")
    body_match = re.match(r"^---\s*\n.*?\n---\s*\n(.*)", text, re.DOTALL)
    body = body_match.group(1) if body_match else text
    new_fm = yaml.dump(data, allow_unicode=True, sort_keys=False)
    path.write_text(f"---\n{new_fm}---\n{body}", encoding="utf-8")


def _get_nested(d: dict, key: str):
    """支持 'stats.hp' 和 'skills.melee' 这样的嵌套键。"""
    parts = key.split(".")
    for p in parts:
        if isinstance(d, dict):
            d = d.get(p)
        else:
            return None
    return d


def _set_nested(d: dict, key: str, value) -> None:
    """设置嵌套键的值。"""
    parts = key.split(".")
    for p in parts[:-1]:
        d = d.setdefault(p, {})
    d[parts[-1]] = value


SKILL_FIELDS = {
    "melee", "shoot", "evade", "block",
    "first_aid", "search", "stealth", "survive",
    "lockpick", "mechanic", "electronic", "medicine", "knowledge",
    "persuade", "intimidate", "insight", "construct",
}


def stat(entity_id: str, field: str) -> int | None:
    """
    读取实体的某个字段值（返回**原始值**，不做转换）。
    field 支持：str/agi/con/per/int/wil/hp/hp_max/sp/sp_max/ep/ep_max/pp
               melee/shoot/evade/block/first_aid/search/stealth/survive/
               lockpick/mechanic/electronic/medicine/knowledge/
               persuade/intimidate/insight/construct
               base_dmg/armor/weapon/tier/xp
    自动在 stats.* 和 skills.* 下查找。

    注意：技能字段（melee/shoot/evade/...）返回的是**技能等级**（0–5），
    不是骰池贡献骰数。骰池贡献 = max(0, 等级 − 1)。
    若需要直接获取骰池贡献骰数，请用 skill_bonus_dice()。
    """
    path = _find_entity_file(entity_id)
    if path is None:
        raise FileNotFoundError(f"找不到实体文件：{entity_id}")

    fm = _parse_frontmatter(path)
    if not fm:
        raise ValueError(f"实体 {entity_id} 缺少 frontmatter")

    # 尝试直接读取
    v = _get_nested(fm, field)
    if v is not None:
        return v

    # 在 stats/skills/equipment 子树里查
    for subtree in ("stats", "skills", "equipment"):
        v = _get_nested(fm, f"{subtree}.{field}")
        if v is not None:
            return v

    raise KeyError(f"实体 {entity_id} 没有字段 '{field}'")


def stat_update(entity_id: str, field: str, delta: int, reason: str = "") -> dict:
    from web_store import Store, Batch
    store = Store(ROOT)
    with store.locked():
        batch = Batch(store)
        path = _find_entity_file(entity_id)
        if path is None:
            raise FileNotFoundError(entity_id)
        relative = str(path.resolve().relative_to(ROOT.resolve())).replace("\\", "/")
        updated, results = stat_changes(batch.text(relative), {field: delta})
        batch.write(relative, updated)
        result = dict(entity=entity_id, **results[0])
        batch.append('logs/system/system_' + datetime.now().strftime('%Y%m%d') + '.md',
                     f"[stat] {entity_id}.{field}: {result['old']} → {result['new']} 原因：{reason}\n")
        batch.commit()
        return result


def skill_bonus_dice(entity_id: str, skill_name: str) -> int:
    """
    把技能等级（0–5）转换为骰池**贡献骰数**（0–4）。

    规则（01_数值体系§四）：
      等级 0（未受训）→ +0 骰（且有额外惩罚，检定取最低值）
      等级 1（入门）  → +0 骰
      等级 2（熟练）  → +1 骰
      等级 3（精通）  → +2 骰
      等级 4（大师）  → +3 骰
      等级 5（宗师）  → +4 骰

    公式：bonus = max(0, level − 1)

    使用场景：
      构建骰池时用此函数，而非直接用 stat() 的原始等级值。
      示例：
        attack_pool = stat("大壮","str") + skill_bonus_dice("大壮","melee") + context_dice
        # = 4 + 1 + 0 = 5d8（而非 stat()返回的等级值 2d8）

    命令行：
      python dice_engine.py skill_dice <实体ID> <技能名>
    """
    if skill_name not in SKILL_FIELDS:
        raise ValueError(
            f"'{skill_name}' 不是已知技能字段。已知技能：{sorted(SKILL_FIELDS)}"
        )
    level = stat(entity_id, skill_name)
    if level is None:
        raise KeyError(f"实体 {entity_id} 没有技能字段 '{skill_name}'")
    return max(0, int(level) - 1)


# ────────────────────────────────────────────────────────────
# 骰式表达式解析
# ────────────────────────────────────────────────────────────

# 匹配实体引用：林立.str、警察丧尸A.armor
ENTITY_REF_RE = re.compile(r"([^\s\+\-\(\)\d.][^\s\+\-\(\)]*?)\.([a-zA-Z_]+)")


def _resolve_expr(expr_raw: str) -> tuple[int, str]:
    """
    把含实体引用的骰数表达式解析成纯整数表达式并求值。
    例：'林立.base_dmg + 林立.str + 2 - 警察丧尸A.armor - 1'
     → '2 + 3 + 2 - 1 - 1' → 5
    返回 (骰数, 解析后的表达式字符串)
    """
    # 提取骰数部分（去掉 | 后面的注释、vs DN... 部分）
    expr = expr_raw.split("|")[0].strip()
    expr = re.sub(r"\s*vs\s+DN\d+", "", expr, flags=re.IGNORECASE).strip()
    # 去掉 check 前缀
    expr = re.sub(r"^check\s*", "", expr.strip())
    # 去掉 Nd8 里的 d8 或 (...)d8 里的 d8
    expr = re.sub(r"\)d8", ")", expr)
    expr = re.sub(r"(\d)d8", r"\1", expr)
    expr = re.sub(r"d8", "", expr)

    resolved = expr

    # 替换所有实体引用
    def replace_ref(m):
        entity_id = m.group(1).strip()
        field = m.group(2).strip()
        try:
            val = stat(entity_id, field)
            return str(int(val))
        except Exception as e:
            raise ValueError(f"无法读取 {entity_id}.{field}: {e}")

    resolved = ENTITY_REF_RE.sub(replace_ref, resolved)

    # 安全求值（只允许数字、空格、加减、括号）
    if not re.fullmatch(r"[\d\s\+\-\(\)]+", resolved):
        raise ValueError(f"骰数表达式含非法字符：'{resolved}'")

    if len(resolved) > 500:
        raise ValueError("骰式过长")
    def integer(node):
        if isinstance(node, ast.Constant) and type(node.value) is int:
            return node.value
        if isinstance(node, ast.UnaryOp) and isinstance(node.op, (ast.UAdd, ast.USub)):
            return integer(node.operand) * (-1 if isinstance(node.op, ast.USub) else 1)
        if isinstance(node, ast.BinOp) and isinstance(node.op, (ast.Add, ast.Sub)):
            return integer(node.left) + integer(node.right) * (-1 if isinstance(node.op, ast.Sub) else 1)
        raise ValueError("骰式只接受整数加减")
    dice_count = max(1, integer(ast.parse(resolved.strip(), mode='eval').body))
    if dice_count > 200:
        raise ValueError("单次最多200枚基础骰")
    # 清理多余外括号用于展示
    display = resolved.strip().strip("()")
    return dice_count, display


# ────────────────────────────────────────────────────────────
# 核心 roll 函数
# ────────────────────────────────────────────────────────────

def roll_from_pool(expr_raw: str, pool: list[int] | None = None) -> dict:
    """
    解析骰式表达式，投骰（追骰），返回结构化结果。

    expr_raw 格式：
      '(3+2-1)d8 | 偷袭攻击'
      '(林立.str + 林立.melee + 2 - 警察丧尸A.armor)d8 | 说明'
      'check (林立.per + 林立.search + 1)d8 vs DN18 | 搜索'
    """
    # 提取注释
    label = ""
    if "|" in expr_raw:
        label = expr_raw.split("|", 1)[1].strip()

    # 提取 vs DN 部分（检定模式）
    dn = None
    vs_match = re.search(r"vs\s+DN(\d+)", expr_raw, re.IGNORECASE)
    if vs_match:
        dn = int(vs_match.group(1))

    # 解析骰数
    dice_count, resolved_expr = _resolve_expr(expr_raw)

    working = list(pool) if pool is not None else []
    def take(n):
        if pool is None:
            return [random.SystemRandom().randint(1, 8) for _ in range(n)]
        if len(working) < n:
            raise ValueError("骰池不足（含追骰）；整次未消耗。请玩家补充骰池")
        taken = working[:n]
        del working[:n]
        return taken
    base_rolls = take(dice_count)

    # 追骰处理
    all_rolls = list(base_rolls)
    explodes = []
    for i, v in enumerate(base_rolls):
        if v == 8:
            bonus = take(1)[0]
            explodes.append({"index": i, "trigger": 8, "bonus_roll": bonus})
            all_rolls.append(bonus)
            # 连续追骰
            while bonus == 8:
                bonus = take(1)[0]
                explodes.append({"index": i, "trigger": 8, "bonus_roll": bonus})
                all_rolls.append(bonus)

    total = sum(all_rolls)

    # 构建breakdown字符串
    parts = [str(v) for v in base_rolls]
    for exp in explodes:
        parts.append(f"{exp['bonus_roll']}(追骰)")
    breakdown = "+".join(parts) + f"={total}"

    # 大成功/大失败判定（仅对检定有意义，伤害骰不判）
    crit = False
    fumble = False
    if dn is not None:
        ones = sum(1 for v in base_rolls if v == 1)
        eights = sum(1 for v in all_rolls if v == 8)
        crit = eights >= 2 and total >= dn
        fumble = ones >= 2 and total < dn

    # 检定判定
    check_result = None
    if dn is not None:
        if total >= dn:
            margin = total - dn
            if margin == 0:
                check_result = "擦过"
            elif margin <= 6:
                check_result = "稳妥"
            else:
                check_result = "完美"
        else:
            check_result = "失败"
        if fumble:
            check_result = "大失败"
        elif crit and total >= dn:
            check_result = "大成功"

    pool_remaining = len(working) if pool is not None else None
    warning = f"⚠ 骰池仅剩 {pool_remaining} 个 d8" if pool_remaining is not None and pool_remaining < 20 else None

    # 大成功/大失败仅对 check 有意义；伤害骰也统计方便日志
    ones  = sum(1 for v in base_rolls if v == 1)
    eights = sum(1 for v in all_rolls if v == 8)
    crit   = dn is not None and eights >= 2 and total >= dn
    fumble = dn is not None and ones  >= 2 and total < dn

    result = {
        "expr_raw":      expr_raw.strip(),
        "expr_resolved": f"({resolved_expr})d8 = {dice_count}d8",
        "label":         label,
        "dice_count":    dice_count,
        "rolls":         base_rolls,
        "explodes":      explodes,
        "all_rolls":     all_rolls,
        "total":         total,
        "breakdown":     breakdown,
        "crits_count":   eights,
        "fumbles_count": ones,
        "is_crit":       crit,
        "is_fumble":     fumble,
        "dn":            dn,
        "check_result":  check_result,
        "pool_remaining": pool_remaining,
        "warning":       warning,
    }

    if pool is not None:
        pool[:] = working
    result["source"] = "legacy_pool" if pool is not None else "local_formula_d8"
    return result


def roll(expr_raw: str) -> dict:
    from web_store import Store, Batch
    store = Store(ROOT)
    with store.locked():
        batch = Batch(store)
        result = roll_from_pool(expr_raw)
        batch.append('logs/system/system_' + datetime.now().strftime('%Y%m%d') + '.md',
                     '[roll] ' + json.dumps(result, ensure_ascii=False) + '\n')
        batch.commit()
        return result


# ────────────────────────────────────────────────────────────
# 日志
# ────────────────────────────────────────────────────────────

def _append_system_log(line: str) -> None:
    today = datetime.now().strftime("%Y%m%d")
    log_path = LOGS_DIR / f"system_{today}.md"
    timestamp = datetime.now().strftime("%H:%M:%S")
    with open(log_path, "a", encoding="utf-8") as f:
        f.write(f"[{timestamp}] {line}\n")


def _log_roll(result: dict) -> None:
    label = f" {result['label']}" if result["label"] else ""
    dn_part = f" vs DN{result['dn']}" if result["dn"] else ""
    check_part = f" → {result['check_result']}" if result["check_result"] else ""
    crit_part = " 🎉大成功" if result["is_crit"] and result["check_result"] != "大失败" else (
        " 💀大失败" if result["is_fumble"] else "")
    line = (
        f"[roll]{label} {result['expr_resolved']}{dn_part}"
        f" | 骰：{result['breakdown']}"
        f"{check_part}{crit_part}"
    )
    _append_system_log(line)


# ────────────────────────────────────────────────────────────
# 格式化输出（供 AI 嵌入叙事）
# ────────────────────────────────────────────────────────────

def format_roll(result: dict) -> str:
    """把 roll 结果格式化为 DM 输出中使用的骰子显示块。"""
    lines = []
    label = f" {result['label']}" if result["label"] else ""
    lines.append(f"🎲{label}")
    lines.append(f"   {result['expr_resolved']}")

    rolls_str = ", ".join(
        f"**{v}**" if v == 8 else str(v)
        for v in result["rolls"]
    )
    explode_str = ""
    if result["explodes"]:
        bonuses = [str(e["bonus_roll"]) for e in result["explodes"]]
        explode_str = f" + 追骰[{', '.join(bonuses)}]"
    lines.append(f"   骰池：[{rolls_str}]{explode_str}")
    lines.append(f"   总和：{result['breakdown']}")

    if result["dn"]:
        lines.append(f"   判定：{result['total']} vs DN{result['dn']} → {result['check_result']}")

    if result["is_crit"]:
        lines.append("   ✨ 大成功！")
    elif result["is_fumble"]:
        lines.append("   💥 大失败！")

    if result["warning"]:
        lines.append(f"   {result['warning']}")

    return "\n".join(lines)


# ────────────────────────────────────────────────────────────
# 命令行入口
# ────────────────────────────────────────────────────────────

def main():
    # 强制 stdout 用 UTF-8，避免 Windows GBK 终端无法打印 emoji / 中文
    try:
        sys.stdout.reconfigure(encoding="utf-8")
        sys.stderr.reconfigure(encoding="utf-8")
    except Exception:
        pass

    args = sys.argv[1:]
    if not args:
        print(__doc__)
        return

    cmd = args[0]

    if cmd == "roll":
        if len(args) < 2:
            print("用法：dice_engine.py roll <表达式>", file=sys.stderr)
            sys.exit(1)
        expr = " ".join(args[1:])
        result = roll(expr)
        print(format_roll(result))
        print()
        print("JSON：", json.dumps(result, ensure_ascii=False, indent=2))

    elif cmd == "stat":
        if len(args) < 3:
            print("用法：dice_engine.py stat <实体ID> <字段>", file=sys.stderr)
            sys.exit(1)
        entity_id, field = args[1], args[2]
        try:
            val = stat(entity_id, field)
            print(f"{entity_id}.{field} = {val}")
        except Exception as e:
            print(f"错误：{e}", file=sys.stderr)
            sys.exit(1)

    elif cmd == "stat_update":
        if len(args) < 4:
            print("用法：dice_engine.py stat_update <实体ID> <字段> <delta> [原因]", file=sys.stderr)
            sys.exit(1)
        entity_id, field = args[1], args[2]
        try:
            delta = int(args[3])
        except ValueError:
            print("delta 必须是整数", file=sys.stderr)
            sys.exit(1)
        reason = " ".join(args[4:]) if len(args) > 4 else ""
        result = stat_update(entity_id, field, delta, reason)
        print(f"{entity_id}.{field}: {result['old']} → {result['new']}"
              + (f"/{result['max']}" if result["max"] else ""))

    elif cmd == "skill_dice":
        if len(args) < 3:
            print("用法：dice_engine.py skill_dice <实体ID> <技能名>", file=sys.stderr)
            sys.exit(1)
        entity_id, skill_name = args[1], args[2]
        try:
            level = stat(entity_id, skill_name)
            bonus = skill_bonus_dice(entity_id, skill_name)
            print(f"{entity_id}.{skill_name}: 等级={level}  骰池贡献=+{bonus}d8")
        except Exception as e:
            print(f"错误：{e}", file=sys.stderr)
            sys.exit(1)

    else:
        print(f"未知命令：{cmd}", file=sys.stderr)
        print("可用命令：roll / stat / stat_update / skill_dice", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
