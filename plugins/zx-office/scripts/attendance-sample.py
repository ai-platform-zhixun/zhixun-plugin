"""Synthetic Excel acceptance corpus. All people, shifts and exceptions are invented."""
import argparse
import hashlib
import json
import datetime as dt
from collections import Counter
from pathlib import Path
from zipfile import ZipFile
from openpyxl import Workbook, load_workbook
from openpyxl.styles import Font, PatternFill
from openpyxl.utils import get_column_letter
from lxml import etree

ROOT = Path(__file__).resolve().parent.parent / ".evidence" / "attendance-e03"
HEAD = ["工号", "姓名", "日期", "部门", "出勤状态", "实到分钟", "班次"]
MONTH = dt.date(2026, 7, 1)


def entries():
    for staff in range(1, 501):
        for day in range(31):
            date = MONTH + dt.timedelta(days=day)
            seed = (staff * 41 + day * 23) % 101
            state, minutes = ("正常", 480)
            if date.weekday() > 4:
                state, minutes = ("休息", 0)
            elif seed < 2:
                state, minutes = ("请假", 0)
            elif seed < 4:
                state, minutes = ("缺卡", None)
            elif seed < 9:
                state, minutes = ("迟到", 480 - seed * 2)
            yield [f"{staff:05}", f"虚拟员工{(staff-1)%250+1:03}", date.isoformat(),
                   f"部门{(staff-1)//100+1}", state, minutes, "夜班" if staff % 9 == 0 else "白班"]


def reports():
    buckets = [[] for _ in range(5)]
    for row in entries():
        staff, date = row[0], row[2]
        if (staff, date) == ("00001", "2026-07-01"):
            continue
        if (staff, date) == ("00201", "2026-07-03"):
            row[4:6] = ["异常待核", 123]
        if (staff, date) == ("00301", "2026-07-06"):
            row[0] = None
        bucket = buckets[(int(staff)-1)//100]
        bucket.append(row)
        if (staff, date) == ("00101", "2026-07-02"):
            bucket.append(row.copy())
    buckets[-1].append(["99999", "虚拟借调", "2026-07-01", "部门5", "正常", 480, "白班"])
    return buckets


def write_book(name, rows, header=HEAD, title="每日考勤"):
    book = Workbook()
    sheet = book.active
    sheet.title = title
    sheet.append(header)
    for row in rows:
        sheet.append(row)
    sheet.freeze_panes = "C2"
    sheet.auto_filter.ref = sheet.dimensions
    for cell in sheet[1]:
        cell.fill = PatternFill("solid", fgColor="075C4E")
        cell.font = Font(name="微软雅黑", bold=True, color="FFFFFF")
        sheet.column_dimensions[get_column_letter(cell.column)].width = 20 if cell.column == 2 else 16
    book.save(ROOT / name)
    book.close()


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def build():
    ROOT.mkdir(parents=True, exist_ok=False)
    write_book("00-考勤基准.xlsx", entries())
    groups = reports()
    for i, rows in enumerate(groups, 1):
        order = [2, 1, 0, 3, 5, 4, 6] if i == 2 else list(range(len(HEAD)))
        write_book(f"0{i}-部门考勤.xlsx", ([r[j] for j in order] for r in rows), [HEAD[j] for j in order])
    write_book("人员名册.xlsx", ([f"{i:05}", f"虚拟员工{(i-1)%250+1:03}", f"部门{(i-1)//100+1}"]
                           for i in range(1, 501)), ["工号", "姓名", "部门"], "花名册")
    headers = ["工号", "时数", "分钟"]
    write_book("未缓存.xlsx", [["00001", 8, "=B2*60"]], headers, "工时")
    write_book("除零.xlsx", [["00001", 0, "=60/B2"]], headers, "工时")
    write_book("工时明细.xlsx", [["00101", 7, 420]], headers, "工时")
    with ZipFile(ROOT / "未缓存.xlsx") as src, ZipFile(ROOT / "旧缓存.xlsx", "w") as dst:
        for item in src.infolist():
            data = src.read(item)
            if item.filename == "xl/worksheets/sheet1.xml":
                xml = etree.fromstring(data)
                xml.find(".//{*}c[@r='C2']/{*}v").text = "60"
                data = etree.tostring(xml)
            dst.writestr(item, data)
    (ROOT / "损坏.xlsx").write_bytes(b"synthetic invalid workbook")
    raw = [row for bucket in groups for row in bucket]
    expected = {"employees": 500, "days": 31, "baseline": 15500, "rows": len(raw),
                "minutes": sum(r[5] or 0 for r in raw), "states": dict(Counter(r[4] for r in raw)),
                "missing": 2, "extra": 1, "duplicate": 1, "empty": 1, "changed": 1,
                "sha256": {p.name: digest(p) for p in ROOT.glob("*.xlsx")}}
    (ROOT / "expected.json").write_text(json.dumps(expected, ensure_ascii=False, indent=2), encoding="utf8")
    print({k: v for k, v in expected.items() if k != "sha256"})


def read_rows(name):
    book = load_workbook(ROOT / name, read_only=True, data_only=False)
    try:
        rows = book["每日考勤"].iter_rows(values_only=True)
        header = next(rows)
        assert len(header) == len(HEAD) and set(header) == set(HEAD)
        order = [header.index(col) for col in HEAD]
        return [[row[i] for i in order] for row in rows]
    finally:
        book.close()


def check_inputs(expected):
    baseline = read_rows("00-考勤基准.xlsx")
    assert baseline == list(entries())
    index = {(r[0], r[2]): r for r in baseline}
    assert len(index) == expected["baseline"]
    groups = [read_rows(f"0{i}-部门考勤.xlsx") for i in range(1, 6)]
    keys = Counter((r[0], r[2]) for group in groups for r in group)
    valid = {k for k in keys if all(k)}
    assert sum(keys[k] for k in keys if k not in valid) == expected["empty"]
    assert len(index.keys() - valid) == expected["missing"]
    assert len(valid - index.keys()) == expected["extra"]
    assert sum(keys[k] > 1 for k in valid) == expected["duplicate"]
    unique = [r == index[k] for group in groups for r in group
              if (k := (r[0], r[2])) in index and keys[k] == 1]
    assert unique.count(False) == expected["changed"] and unique.count(True) == 15496
    return groups


def check(output):
    expected = json.loads((ROOT / "expected.json").read_text(encoding="utf8"))
    for name, checksum in expected["sha256"].items():
        assert digest(ROOT / name) == checksum, name
    groups = check_inputs(expected)
    book = load_workbook(output, read_only=True, data_only=False)
    try:
        sheets = [s for s in book if s.title.startswith("合并明细")]
        assert len(sheets) == 1, book.sheetnames
        rows = sheets[0].iter_rows(values_only=True)
        assert list(next(rows))[:10] == HEAD + ["来源文件", "来源工作表", "来源行号"]
        total = 0
        for i, bucket in enumerate(groups, 1):
            for n, row in enumerate(bucket, 2):
                actual = list(next(rows))[:10]
                assert actual == row + [f"0{i}-部门考勤.xlsx", "每日考勤", n], (i, n, actual, row)
                total += 1
        assert total == expected["rows"] and not any(any(r) for r in rows)
        print("PASS exact rows, values, source coordinates, input digests", total)
    finally:
        book.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", type=Path)
    args = parser.parse_args()
    if args.check:
        check(args.check)
    else:
        build()
