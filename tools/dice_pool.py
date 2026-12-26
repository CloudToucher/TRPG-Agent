#!/usr/bin/env python3
"""
d8 骰池生成器 - 《破碎向量》TRPG 工具

本系统只使用 d8。追骰机制由 dice_engine 处理，骰池只存原始 d8 结果。

用法：
  python dice_pool.py            # 生成标准骰池并输出到控制台
  python dice_pool.py -o         # 生成并写入 tools/dice_pool.md
  python dice_pool.py -l         # 大号骰池（数量翻倍）
  python dice_pool.py -o -a      # 追加到已有骰池文件
"""

import random
import sys
import os
from datetime import datetime

STANDARD_COUNT = 200   # 标准 200 个 d8
LARGE_COUNT = 400      # 大号 400 个

DICE_MAX = 8


def roll_pool(count: int) -> list:
    return [random.randint(1, DICE_MAX) for _ in range(count)]


def format_pool(values: list) -> str:
    timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    lines = [f"【骰池补充】 生成时间：{timestamp}", ""]
    lines.append("d8:")
    # 每 10 个一行
    for i in range(0, len(values), 10):
        chunk = values[i:i + 10]
        nums = ", ".join(str(v).rjust(1) for v in chunk)
        lines.append(f"  {nums}")
    lines.append("")
    lines.append(f"共 {len(values)} 个 d8。复制以上内容发送给DM即可。")
    return "\n".join(lines)


def main():
    args = sys.argv[1:]
    large = "-l" in args
    write_file = "-o" in args
    append = "-a" in args

    count = LARGE_COUNT if large else STANDARD_COUNT
    values = roll_pool(count)
    output = format_pool(values)

    print(output)
    print()

    if write_file:
        filepath = os.path.join(os.path.dirname(__file__), "dice_pool.md")
        mode = "a" if append else "w"
        with open(filepath, mode, encoding="utf-8") as f:
            if append:
                f.write("\n---\n\n")
            f.write(output + "\n")
        print(f"已{'追加' if append else '写入'}到: {filepath}")


if __name__ == "__main__":
    main()
