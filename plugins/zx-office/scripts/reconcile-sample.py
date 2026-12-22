"""Create synthetic monthly receivables and validate the workbench's saved snapshot."""
from hashlib import sha256
from pathlib import Path
import argparse
import json

from openpyxl import Workbook, load_workbook

PLUGIN = Path(__file__).resolve().parents[1]
OUT = PLUGIN / ".evidence" / "finance-e04"
DATA = json.loads((PLUGIN / "tests/sheets/reconcile.json").read_text(encoding="utf8"))


def generate():
    OUT.mkdir(exist_ok=False)
    source = DATA["银行流水"]
    DATA["更正流水"] = [r.copy() for r in source]
    DATA["更正流水"][2][2] = 39.99
    DATA["待核流水"] = [r.copy() for r in source] + [source[1].copy()]
    DATA["待核流水"][3][2] = None
    hashes = {}
    for title, rows in DATA.items():
        book = Workbook()
        try:
            sheet = book.active
            sheet.title = title
            for row in rows:
                sheet.append(row)
            sheet.freeze_panes = "B2"
            for col in "ABCDE":
                sheet.column_dimensions[col].width = 18
            target = OUT / (title + ".xlsx")
            book.save(target)
            hashes[target.name] = sha256(target.read_bytes()).hexdigest()
        finally:
            book.close()
    (OUT / "expected.json").write_text(json.dumps({"sha256": hashes}, ensure_ascii=False), encoding="utf8")


def check(path):
    hashes = json.loads((OUT / "expected.json").read_text(encoding="utf8"))["sha256"]
    for name, digest in hashes.items():
        assert sha256((OUT / name).read_bytes()).hexdigest() == digest
    book = load_workbook(path, read_only=True, data_only=False)
    try:
        def details(name):
            return [r for r in book[name].iter_rows(min_row=2, values_only=True) if any(r)]
        summary = details("双方核平")
        assert len(summary) == 1 and summary[0][:11] == ("2026-07", "CNY", 200, 149, 140, 60, 9, 0, 0, 2, 0), summary
        matched, issues = details("匹配明细"), details("差异清单")
        assert len(matched) == 6 and len(issues) == 2
        assert sum(r[9] or 0 for r in matched) == 140
        assert sum(r[10] or 0 for r in issues) == 60 and sum(r[11] or 0 for r in issues) == 9
        expected = {(sheet, n): (row[0], None, row[2]) if sheet == "应收台账" else (row[1], row[0], row[2])
                    for sheet, rows in DATA.items() for n, row in enumerate(rows[1:], 2)}
        for row in matched + [r[1:] for r in issues]:
            assert row[6] == row[7] + ".xlsx"
            assert expected.pop((row[7], row[8])) == row[3:6]
        assert not expected
        print("PASS 8 source rows, 6 matched, 2 exceptions, both balances zero, original digests")
    finally:
        book.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", type=Path)
    args = parser.parse_args()
    if args.check:
        check(args.check)
    else:
        generate()
