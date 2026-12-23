#!/usr/bin/env python3
"""
Screenshot capture for WorldScope Analytics (Phase 5, submission package).

1. Executes sql/01..06 against the live `worldscope-mysql` MySQL 8.0 container
   with `--table` formatting; every result is captured verbatim (long/large
   result sets display the first 50 rows and record the full text alongside).
2. Renders each script + its real MySQL ASCII output into a high-resolution,
   terminal-styled PNG (monospace, zero wrap-distortion for table rows).

Outputs:
  screenshots/mysql-outputs/01_exploration.png … 06_audit_triggers.png (+ .txt)
"""

import os
import re
import subprocess
import sys
from pathlib import Path

REPO = Path("/Users/priyanshusawant13/World-SQL-Analytics-Workbench")
OUT = REPO / "screenshots" / "mysql-outputs"
CONTAINER = "worldscope-mysql"
DISPLAY_ROW_LIMIT = 50   # per result set; full text goes to the .txt sibling
WIDTH_LIMIT = 230        # chars per rendered line; longer lines fold softly

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

BG = "#0B1220"; INK = "#D7E2F2"; DIM = "#7C8DA6"; ACCENT = "#7FB4FF"; GREEN = "#9AE6B0"

FILES = [
    ("01", "01_data_exploration.sql", "01_exploration.png", "Objective 1 — Data Exploration"),
    ("02", "02_relational_joins.sql", "02_relational_joins.png", "Objective 2 — Relational Joins"),
    ("03", "03_continent_aggregations.sql", "03_continent_aggregations.png", "Objective 3 — Continent Aggregations"),
    ("04", "04_window_functions_subqueries.sql", "04_window_functions.png", "Objective 4 — Window Functions & Subqueries"),
    ("05", "05_stored_procedures.sql", "05_stored_procedures.png", "Objective 5 — Stored Procedures (CALL outputs)"),
    ("06", "06_audit_triggers.sql", "06_audit_triggers.png", "Objective 6 — Audit Trigger (live test + change log)"),
]

# ---------------------------------------------------------------- MySQL ---- #
def run_mysql(script: str) -> str:
    p = subprocess.run(
        ["docker", "exec", "-i", CONTAINER, "mysql", "-u" + os.environ.get("MYSQL_USER", "root"),
         "-p" + os.environ.get("MYSQL_PASSWORD", "root"), "-Dworld", "--table",
         "--default-character-set=utf8mb4"],
        input=script, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=300,
    )
    if p.returncode != 0 and "ERROR" in p.stderr:
        return f"ERROR\n{p.stderr.strip()}"
    return p.stdout.rstrip("\n")


def split_statements(text: str):
    """Split a .sql file into sendable chunks: (comment_lines, sql, is_delimiter_block).
    CREATE PROCEDURE / CREATE TRIGGER blocks include their DELIMITER wrappers so a
    non-interactive mysql session parses the interior semicolons."""
    chunks = []
    comments = []
    buf = []
    in_block = False

    def emit(sql, is_block):
        nonlocal comments
        if sql.strip():
            chunks.append((list(comments), sql, is_block))
        comments = []

    for raw in text.split("\n"):
        s = raw.strip()
        up = s.upper()
        if up.startswith("DELIMITER"):
            if up == "DELIMITER //":
                emit("\n".join(buf), False)
                buf = [raw]
                in_block = True
            else:                      # DELIMITER ; — tail after a block
                if in_block:
                    buf.append(raw)
                    emit("\n".join(buf), True)
                    buf = []
                    in_block = False
                else:
                    emit("\n".join(buf), False)
                    buf = []
            continue
        if in_block:
            if s:
                buf.append(raw)
                if s.endswith("//"):
                    buf.append("DELIMITER ;")
                    emit("\n".join(buf), True)
                    buf = []
                    in_block = False
            continue
        if s.startswith("--") or s.startswith("#"):
            emit("\n".join(buf), False)
            buf = []
            comments.append(s)
            continue
        if s:
            buf.append(raw)
            if s.endswith(";"):
                emit("\n".join(buf), False)
                buf = []
    emit("\n".join(buf), False)
    return chunks


def truncate_output(out: str, limit: int):
    """Display-truncate a result table to `limit` data rows, keeping the
    table's own closing separator. The full output remains in the .txt log."""
    lines = out.split("\n")
    row_idx = [i for i, l in enumerate(lines) if l.startswith("|")]
    if not row_idx:
        return out, 0
    rows = len(row_idx) - 1                      # first "|" line is the header
    if rows <= limit:
        return out, rows
    end = row_idx[limit] + 1                     # include the closing separator
    display = lines[:end] + [
        f"   … ({rows:,} rows in this result set — showing first {limit}. The complete"
        f" verbatim output is preserved in the same-named .txt capture log.)",
    ]
    return "\n".join(display), rows


VAR_RE = re.compile(r"(?<![@\w])@[A-Za-z_]")


def group_sessions(chunks):
    """Group statements that share MySQL session variables (like the audit
    test cycle's SELECT @… → UPDATE … WHERE ID = @…) into one connection,
    so the trigger test actually fires."""
    groups = []          # (comments, sql_texts)
    cur = None

    def close():
        nonlocal cur
        if cur and cur[1]:
            groups.append((cur[0], "\n".join(cur[1])))
        cur = None

    for comments, sql, is_block in chunks:
        comments = list(comments)
        if not is_block and cur is not None:
            cur[1].append(sql)
            if comments:
                cur[0].extend(comments)
            if not VAR_RE.search(sql):
                close()
            continue
        if VAR_RE.search(sql):
            close()
            cur = ([], [sql])
            cur[0].extend(comments)
            continue
        groups.append((comments, sql))
    close()
    return groups


def capture_for_script(path: Path):
    """Runs every statement; returns (display_text_for_png, full_verbatim_text)."""
    full_text = path.read_text()
    display = [f"# Executed against live MySQL 8.0 ({CONTAINER}) with --table formatting",
               f"# {path.name}"]
    verbatim = [f"# Executed against live MySQL 8.0 ({CONTAINER}) with --table formatting",
                f"# {path.name}"]
    for comments, sql in group_sessions(split_statements(full_text)):
        out = run_mysql(sql)
        if not out.strip():
            continue
        display.append(""); display.extend(comments)
        verbatim.append(""); verbatim.extend(comments)
        shown, _ = truncate_output(out, DISPLAY_ROW_LIMIT)
        display.extend(shown.split("\n"))
        verbatim.extend(out.split("\n"))
    return "\n".join(display), "\n".join(verbatim)


# ---------------------------------------------------------------- render -- #
def fold(line):
    if len(line) <= WIDTH_LIMIT:
        return [line]
    out = []
    first = True
    for i in range(0, len(line), WIDTH_LIMIT):
        out.append(("" if first else "       ⏎  ") + line[i:i + WIDTH_LIMIT])
        first = False
    return out


def render_png(text, out_png, title, subtitle):
    lines = [f"$ docker exec {CONTAINER} mysql -uroot -p•••• -Dworld --table < sql/{subtitle}"]
    lines.extend(text.split("\n"))
    lines.append("   ✔ live MySQL 8.0 · --table output · captured verbatim")

    chars = max(len(t) for t in lines) + 2
    fontsize = 13
    # 96-dpi pixel advance of DejaVu Sans Mono ≈ 0.602em, em = fontsize * 96/72
    ch_w, line_h = round(0.602 * fontsize * 96 / 72) + 1, fontsize * 1.7
    w = min(2100, int(chars * ch_w + 56))
    h = int(len(lines) * line_h + 96)

    fig = plt.figure(figsize=(w / 96, h / 96), dpi=96)
    fig.set_facecolor(BG)
    ax = fig.add_axes([0, 0, 1, 1])
    ax.axis("off")
    ax.set_xlim(0, w)
    ax.set_ylim(0, h)
    ax.add_patch(plt.Rectangle((0, 0), w, h, facecolor=BG, edgecolor="none", zorder=0))
    ax.add_patch(plt.Rectangle((0, h - 64), w, 64, facecolor="#101B2E", edgecolor="none", zorder=0))
    for i, c in enumerate(("#EC6A5E", "#F4BF4F", "#61C554")):
        ax.add_patch(plt.Circle((24 + i * 22, h - 32), 6, facecolor=c, edgecolor="none", zorder=1))
    ax.text(90, h - 42, title, color="#E9F0FA", fontsize=13, fontweight="bold", va="center", zorder=2)

    y = h - 100
    for i, t in enumerate(lines):
        color, fs = INK, fontsize
        if i == 0:
            color, fs = GREEN, fontsize - 1
        elif t == lines[-1]:
            color, fs = DIM, fontsize - 2
        elif t.startswith("+") or t.startswith("| "):
            color = "#B8C6DC"
        for j, seg in enumerate(fold(t)):
            ax.text(24 + j * 18, y, seg.replace("\t", "    "), color=color, fontsize=fs,
                    family="monospace", va="top", zorder=2)
            y -= line_h
    fig.savefig(out_png, dpi=96, facecolor=BG)
    plt.close(fig)
    print(f"  {out_png.name}: {out_png.stat().st_size:,} bytes")


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for num, sql_name, png_name, title in FILES:
        print(f"Running sql/{sql_name} …")
        display_text, verbatim_text = capture_for_script(REPO / "sql" / sql_name)
        (OUT / f"{num}_{sql_name.replace('.sql', '')}.txt").write_text(verbatim_text)
        render_png(display_text, OUT / png_name, title, sql_name)


if __name__ == "__main__":
    sys.exit(main())
