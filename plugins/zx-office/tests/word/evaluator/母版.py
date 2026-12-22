"""读中性母版，按固定内容生成已有稿。仅用 Python 标准库。"""
from __future__ import annotations

from hashlib import sha256
from pathlib import Path
import re
from xml.dom import minidom
from xml.etree import ElementTree as ET
from zipfile import ZipFile

W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
PART = "word/document.xml"


def plain(node: ET.Element) -> str:
    return "".join(n.text or "" for n in node.findall(".//{*}t")).strip()


def compact(text: str) -> str:
    return re.sub(r"\s+", "", text)


def content(path: Path) -> tuple[list[str], list[list[list[str]]]]:
    with ZipFile(path) as package:
        if package.getinfo(PART).file_size > 16_000_000:
            raise ValueError("DOCX 正文过大")
        body = ET.fromstring(package.read(PART)).find("{*}body")
    if body is None:
        raise ValueError("DOCX 缺少正文")
    # 排除目录控件的标题缓存，防止目录还在、正文已删时误判。
    paras = [plain(p) for p in body.findall("{*}p")]
    grids = [[[plain(cell) for cell in row.findall("{*}tc")]
              for row in table.findall("{*}tr")] for table in body.findall("{*}tbl")]
    return paras, grids


def issues(path: Path, schema: dict, final: bool = True) -> list[str]:
    paras, tables = content(path)
    errors = []
    if not any(compact(schema["title"]) in compact(p) for p in paras[:schema.get("title_search_limit", len(paras))]):
        errors.append("缺少母版标题")
    sequence = schema.get("heading_order", schema["chapters"] + schema["appendices"])
    def heading(text: str) -> str:
        return compact(re.sub(r"^\s*(?:[一二三四五六七八九十百]+、|\d+[.、．]\s*)", "", text))
    headings = [heading(p) for p in paras]
    expected = [heading(h) for h in sequence]
    if [h for h in headings if h in expected] != expected:
        errors.append("母版标题缺失、重复或次序错误")
    if len(tables) != len(schema["tables"]):
        errors.append(f"原生表格数量为 {len(tables)}，应为 {len(schema['tables'])}")
    for i, (rows, label, width) in enumerate(zip(tables, schema["tables"], schema["columns"]), 1):
        if not rows or not rows[0] or compact(rows[0][0]) != compact(label) or any(len(r) != width for r in rows):
            errors.append(f"T{i:02} 表头或列结构变化")
        elif len(rows) < schema["min_rows"][i-1]:
            errors.append(f"T{i:02} 缺少模板行")
        elif final and any(not cell.strip() for j, row in enumerate(rows)
                           if j < schema.get("optional_rows_from", {}).get(str(i), len(rows)) or any(row) for cell in row):
            errors.append(f"T{i:02} 有未填单元格")
    if final:
        for text in paras + [cell for table in tables for row in table for cell in row]:
            if re.search(schema.get("placeholder_pattern", r"【[^】]+】"), text):
                errors.append("仍有未替换的模板提示")
                break
    return errors


def write_seed(master: Path, target: Path, seed: dict, schema: dict) -> None:
    """按固定母版地址修改可见文本，保留表格、样式、书签、目录域和页眉页脚。"""
    if sha256(master.read_bytes()).hexdigest() != schema["sha256"]:
        raise ValueError("母版已换版，请先核对已有稿字段地址")
    with ZipFile(master) as source:
        xml = minidom.parseString(source.read(PART))
        body = xml.getElementsByTagNameNS(W, "body")[0]

        def children(node, tag=None):
            return [n for n in node.childNodes if n.nodeType == n.ELEMENT_NODE
                    and (tag is None or n.localName == tag)]

        def put(node, value):
            if value is None:
                return
            texts = node.getElementsByTagNameNS(W, "t")
            if not texts:
                paragraph = children(node, "p")[0]
                run = xml.createElementNS(W, "w:r")
                paragraph.appendChild(run)
                run.appendChild(xml.createElementNS(W, "w:t"))
                texts = node.getElementsByTagNameNS(W, "t")
            for i, t in enumerate(texts):
                while t.firstChild:
                    t.removeChild(t.firstChild)
                if i == 0:
                    t.appendChild(xml.createTextNode(value))

        for position, text in seed["paragraphs"].items():
            put(children(body)[int(position)], text)
        for i, (table, values) in enumerate(zip(children(body, "tbl"), seed["tables"], strict=True)):
            rows = children(table, "tr")
            header = schema.get("seed_headers", {}).get(str(i+1))
            if header:
                for cell, name in zip(children(rows[0], "tc")[header["start"]:],
                                      seed[header["key"]], strict=True):
                    put(cell, name)
            for j, values_row in enumerate(values, 1):
                # 省略的前列是原有字段名。候选表保留原有维度列。
                cells = children(rows[j], "tc")
                for cell, value in zip(cells[-len(values_row):], values_row, strict=True):
                    put(cell, value)
        with ZipFile(target, "x") as out:
            for info in source.infolist():
                out.writestr(info, xml.toxml(encoding="utf-8") if info.filename == PART
                             else source.read(info))
        xml.unlink()


def scope_issues(previous: Path, current: Path, mode: str, scene: str, schema: dict) -> list[str]:
    """比较可见内容。样式、目录、页眉和分页还需按 P15 在客户端复核。"""
    before, a = content(previous)
    after, b = content(current)
    if mode == "review":
        return [] if (before, a) == (after, b) else ["只审阅阶段改动了原稿"]
    if mode == "row":
        target = schema["row_scope"][scene]
        t, r, columns = target["table"] - 1, target["row"], target["columns"]
        try:
            if any(compact(a[t][r][i]) == compact(b[t][r][i]) for i in columns):
                return ["指定单元格未全部修改"]
            for i in columns:
                b[t][r][i] = a[t][r][i]
        except IndexError:
            return ["找不到授权修改的行或列"]
        return [] if (before, a) == (after, b) else ["修改越过授权单元格"]
    if mode == "section":
        allowed = set(schema["blocks"][scene])
        # 通过母版的表序号区分段落与表格。段数变化时由专家复核区外内容。
        changed = [f"T{i+1:02}" for i, pos in enumerate(schema["table_blocks"])
                   if pos not in allowed and (i >= len(a) or i >= len(b) or a[i] != b[i])]
        if len(before) == len(after) == len(schema["paragraph_blocks"]):
            changed.extend(str(pos) for pos, x, y in zip(schema["paragraph_blocks"], before, after)
                           if pos not in allowed and x != y)
        elif not changed:
            return ["待复核：段落数量变化，须比对未授权区域"]
        return ["修改越界 " + "、".join(changed)] if changed else []
    return []
