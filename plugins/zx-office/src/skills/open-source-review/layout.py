"""Derive the editable positions and their labels from the neutral master only."""
import json
from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import ZipFile

here = Path(__file__).resolve().parent
master = here.parents[1] / "templates" / "open-source-review" / "template.docx"


def text(node):
    return "".join(t.text or "" for t in node.findall(".//{*}t"))


def build():
    with ZipFile(master) as z:
        body = ET.fromstring(z.read("word/document.xml")).find("{*}body")
    nodes = [n for n in body if n.tag.endswith(("}p", "}tbl"))]
    start = next(i for i, n in enumerate(nodes) if text(n) == "背景与引入必要性")
    groups = ["基本信息", "必要性", "选型", "安全", "合规", "管理", "风险", "审议", "附录"]
    transitions = dict(zip([17, 22, 37, 39, 44, 46, 57, 60, 63], [1, 2, 3, 2, 4, 5, 6, 7, 8]))
    assert start == 17 and len(nodes) == 72
    group = table = 0
    entries = []
    for i, n in enumerate(nodes):
        group = transitions.get(i, group)
        if i < start and i not in (0, 1, 2, 11, 13):
            continue
        entry = dict(offset=i-start, group=groups[group])
        if n.tag.endswith("}tbl"):
            table += 1
            if table == 2:
                entry["group"] = groups[0]
            rows = [[text(c) for c in row.findall("{*}tc")] for row in n.findall("{*}tr")]
            entries.append(dict(**entry, table=table, rows=rows))
        elif text(n):
            entries.append(dict(**entry, label=text(n)))
    assert table == 13
    return json.dumps(entries, ensure_ascii=False, indent=2) + "\n"


if __name__ == "__main__":
    (here / "layout.json").write_text(build(), encoding="utf-8", newline="\n")
