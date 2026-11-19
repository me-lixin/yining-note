# /// script
# requires-python = ">=3.11"
# dependencies = ["pymysql>=1.1"]
# ///
"""把旧库里作者的笔记正文导出成 Markdown 文件，作为编辑器对比的真实样本。

在 prototypes/editor 目录下运行：

    LEGACY_DB_USER=... LEGACY_DB_PASSWORD=... LEGACY_USERNAME=... uv run scripts/export_legacy.py

不设置 LEGACY_USERNAME 时只列出旧库里的用户和各自的笔记数，不导出。
可选环境变量：LEGACY_DB_HOST（默认 127.0.0.1）、LEGACY_DB_PORT（默认 3306）、LEGACY_DB_NAME（默认 note）。
文件写到 samples/real/，这个目录已被 .gitignore 忽略，不会进入版本库。
"""

import os
from pathlib import Path

import pymysql

OUT_DIR = Path(__file__).resolve().parent.parent / "samples" / "real"

QUERY = """
    SELECT n.id, n.content
    FROM note n JOIN `user` u ON u.id = n.user_id
    WHERE u.username = %s AND n.content IS NOT NULL AND n.content <> ''
    ORDER BY n.id
"""

USERS_QUERY = """
    SELECT u.username, COUNT(n.id)
    FROM `user` u LEFT JOIN note n ON n.user_id = u.id
    GROUP BY u.id, u.username
    ORDER BY COUNT(n.id) DESC
"""


def main() -> None:
    connection = pymysql.connect(
        host=os.environ.get("LEGACY_DB_HOST", "127.0.0.1"),
        port=int(os.environ.get("LEGACY_DB_PORT", "3306")),
        user=os.environ["LEGACY_DB_USER"],
        password=os.environ["LEGACY_DB_PASSWORD"],
        database=os.environ.get("LEGACY_DB_NAME", "note"),
        charset="utf8mb4",
    )
    username = os.environ.get("LEGACY_USERNAME")
    with connection, connection.cursor() as cursor:
        if not username:
            cursor.execute(USERS_QUERY)
            print("没有设置 LEGACY_USERNAME。旧库里的用户和笔记数：")
            for name, count in cursor.fetchall():
                print(f"  {name}: {count} 篇")
            return
        cursor.execute(QUERY, (username,))
        rows = cursor.fetchall()

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for note_id, content in rows:
        (OUT_DIR / f"{note_id}.md").write_text(content, encoding="utf-8")

    lengths = sorted(len(content) for _, content in rows)
    print(f"导出 {len(rows)} 篇到 {OUT_DIR}")
    if lengths:
        print(f"最长 {lengths[-1]} 字，中位 {lengths[len(lengths) // 2]} 字，合计 {sum(lengths)} 字")


if __name__ == "__main__":
    main()
