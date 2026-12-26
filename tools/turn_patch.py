#!/usr/bin/env python3
"""
trpg_patch.py - 批量字符串替换工具（剧情层专用）

仅处理剧情/探索回合的机械写操作：DM速记结构表更新、日志追加、playground 更新。
战斗数值由网页引擎事务处理，本工具不碰角色卡 stats，也不碰规则/剧本/存档。

用法:
  python tools/turn_patch.py apply turns/turn_015.json
  python tools/turn_patch.py apply turns/turn_015.json --dry-run

JSON 格式（数组，按顺序执行）:
[
  {"file": "dm_guide/DM速记_备忘.md", "old": "| 坤哥 | 23/23 |", "new": "| 坤哥 | 18/23 |"},
  {"file": "logs/session/session_day3.md", "old": "", "new": "\\n### 新段落\\n..."}
]

规则:
  - old 为空   → 把 new 追加到文件末尾（用于日志追加）
  - old 非空   → 精确匹配，必须唯一，否则拒绝（防止误替换）
  - 路径必须在白名单内且在项目根下
  - 任何一条失败 → 全部不写，已写的从备份回滚（原子性）

白名单:
  dm_guide/DM速记_备忘.md
  logs/session/   logs/system/   logs/watch/   logs/exploration/
  playground.md
  story/main_plot/
"""

import argparse
import json
import sys
from pathlib import Path

WHITELIST = [
    "dm_guide/DM速记_备忘.md",
    "logs/session/",
    "logs/system/",
    "logs/watch/",
    "logs/exploration/",
    "playground.md",
    "story/main_plot/",
]


def project_root():
    return Path(__file__).resolve().parent.parent


def is_allowed(rel_path):
    rel = rel_path.replace("\\", "/")
    for w in WHITELIST:
        if w.endswith("/"):
            if rel.startswith(w):
                return True
        elif rel == w:
            return True
    return False


def stage_patches(root, patches):
    """读取并校验所有条目，返回待写列表或错误信息。"""
    staged = []
    for i, p in enumerate(patches, 1):
        rel = p.get("file", "").replace("\\", "/")
        old = p.get("old", "")
        new = p.get("new", "")
        if not rel:
            return None, f"第{i}条: 缺少 file"
        if not is_allowed(rel):
            return None, f"第{i}条: 路径不在白名单: {rel}"
        path = (root / rel).resolve()
        try:
            path.relative_to(root.resolve())
        except ValueError:
            return None, f"第{i}条: 路径越界: {rel}"
        if not path.exists():
            return None, f"第{i}条: 文件不存在: {rel}"
        content = path.read_text(encoding="utf-8")
        if old == "":
            staged.append((path, content, content + new, f"追加 {len(new)} 字符 → {rel}"))
        else:
            count = content.count(old)
            if count == 0:
                snippet = old[:60].replace("\n", "\\n")
                return None, f"第{i}条: 未找到匹配: {rel}\n  old: {snippet}"
            if count > 1:
                snippet = old[:60].replace("\n", "\\n")
                return None, f"第{i}条: 匹配 {count} 处，不唯一: {rel}\n  old: {snippet}"
            staged.append((path, content, content.replace(old, new), f"替换 → {rel}"))
    return staged, None


def commit(staged):
    """写备份，再写目标；任一写入失败则回滚已写的。"""
    backups = []
    written = []
    try:
        for path, old_content, new_content, desc in staged:
            bak = path.with_suffix(path.suffix + ".patch_bak")
            bak.write_text(old_content, encoding="utf-8")
            backups.append((path, bak))
        for path, old_content, new_content, desc in staged:
            path.write_text(new_content, encoding="utf-8")
            written.append(path)
    except Exception as e:
        # 回滚已写入的
        for path, bak in backups:
            if path in written:
                path.write_text(bak.read_text(encoding="utf-8"), encoding="utf-8")
        for _, bak in backups:
            if bak.exists():
                bak.unlink()
        return f"写入失败，已回滚: {e}"
    # 清理备份
    for _, bak in backups:
        if bak.exists():
            bak.unlink()
    return None


def main():
    parser = argparse.ArgumentParser(description="剧情层批量替换（原子）")
    sub = parser.add_subparsers(dest="cmd", required=True)
    pa = sub.add_parser("apply", help="应用一个 patch JSON")
    pa.add_argument("json_file")
    pa.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    root = project_root()
    jpath = Path(args.json_file)
    if not jpath.is_absolute():
        jpath = root / jpath
    if not jpath.exists():
        print(f"ERROR: 找不到 {jpath}")
        return 1
    try:
        patches = json.loads(jpath.read_text(encoding="utf-8"))
    except json.JSONDecodeError as e:
        print(f"ERROR: JSON 解析失败: {e}")
        return 1
    if not isinstance(patches, list):
        print("ERROR: 顶层必须是数组")
        return 1

    staged, err = stage_patches(root, patches)
    if err:
        print(f"ERROR: {err}")
        print("已中止，未改动任何文件。")
        return 1

    print("== Turn Patch ==")
    for _, _, _, desc in staged:
        print(f"  [{desc}]")
    if args.dry_run:
        print("dry-run 完成，未写入。")
        return 0
    err = commit(staged)
    if err:
        print(f"ERROR: {err}")
        return 1
    print(f"已应用 {len(staged)} 条改动。")
    return 0


if __name__ == "__main__":
    sys.exit(main())
