"""Create a linked, synthetic HR batch from the retained E03/E05 examples."""
import hashlib
import json
import sys
from collections import Counter
from pathlib import Path

from openpyxl import Workbook, load_workbook
from openpyxl.styles import Font, PatternFill

LAB = Path(__file__).resolve().parents[1] / ".evidence"
OUT = LAB / "staff"
FILES = ["模拟人员核对.xlsx", "模拟日常出勤.xlsx", "模拟年度培训.xlsx"]


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def records(folder, name):
    path = LAB / folder / name
    manifest = json.loads((path.parent / "expected.json").read_text("utf8"))
    assert digest(path) == manifest["sha256"][name], name
    book = load_workbook(path, read_only=True, data_only=True)
    try:
        it = book.active.values
        header = next(it)
        return [dict(zip(header, row)) for row in it]
    finally:
        book.close()


def write_book(name, tables):
    wb = Workbook()
    wb.remove(wb.active)
    for title, columns, rows in tables:
        ws = wb.create_sheet(title)
        ws.append(columns.split())
        for r in rows:
            ws.append(r)
        for c in ws[1]:
            c.font = Font(color="FFFFFF", bold=True)
            c.fill = PatternFill("solid", fgColor="15564A")
            ws.column_dimensions[c.column_letter].width = 24
        ws.freeze_panes = "B2"
        ws.auto_filter.ref = ws.dimensions
    wb.save(OUT / name)
    wb.close()


def build():
    roster = records("attendance-e03", "人员名册.xlsx")
    days = records("attendance-e03", "00-考勤基准.xlsx")
    people = {r["工号"]: r for r in roster}
    assert len(people) == len(roster) == 500 and len(days) == 15500
    assert len({(r["工号"], r["日期"]) for r in days}) == len(days)
    training = []
    for name in json.loads((LAB / "training-e56/expected.json").read_text("utf8"))["files"]:
        rows = records("training-e56", name)
        for r in rows:
            p = people[r["工号"]]
            assert r["姓名"].replace("模拟员", "虚拟员工") == p["姓名"]
            assert p["部门"] == "部门" + str(int(name[:2])) and r["部门"] == name[3:-5]
        training.extend(rows)
    assigned = {(r["工号"], r["课程编号"]) for r in training}
    assert assigned == {(i, c) for i in people for c in ("PX01", "PX02", "PX03")}
    cutoff = "2026-12-15"
    changes = [["00003", "2026-12-15", "调动", "部门3"], ["00004", "2026-12-10", "离职", None],
               ["00005", "2026-12-16", "离职", None], ["00006", "2026-12-01", "调动", "部门4"],
               ["00007", "2026-12-14", "离职", None]]
    reports = [[i, p["姓名"], "部门4" if i == "00006" else p["部门"], cutoff]
               for i, p in people.items() if i not in ("00001", "00007")]
    reports.extend([reports[0].copy(), ["90001", "模拟借调", "部门2", cutoff]])
    write_book(FILES[0], [("花名册", "工号 姓名 部门", [list(r.values()) for r in roster]),
                          ("人员变动", "工号 生效日期 变动类型 调入部门", changes),
                          ("部门报送", "工号 姓名 部门 截止日期", reports)])
    # Ground truth from injected changes. Keep Excel row numbers, including headers.
    issues = []
    def add(area, reason, code, key, tab, pos, other="", second=0):
        def ref(sheet, row):
            return FILES[area] + " · " + sheet + " · " + str(row) if sheet else ""
        issues.append([["花名册", "考勤审批", "年度培训"][area], reason, code, key, ref(tab, pos), ref(other, second)])

    add(0, "人员漏报", "00001", cutoff, "花名册", 2)
    add(0, "人员重复", "00002", cutoff, "部门报送", 500, "部门报送", 2)
    add(0, "部门不符", "00003", cutoff, "部门报送", 3, "人员变动", 2)
    add(0, "离职仍报", "00004", cutoff, "部门报送", 4, "人员变动", 3)
    add(0, "名册外人员", "90001", cutoff, "部门报送", 501)

    requests, daily = [], []
    indices = Counter()
    for idx, r in enumerate(days, 2):
        code, day, state = r["工号"], r["日期"], r["出勤状态"]
        assert people[code]["姓名"] == r["姓名"] and people[code]["部门"] == r["部门"]
        indices[state] += 1
        n = indices[state]
        if state == "请假":
            if n == 1:
                add(1, "无审批记录", code, day, "每日考勤", idx)
            else:
                requests.append([day, code, "请假", "审批中" if n == 2 else "已批准"])
                if n == 2:
                    add(1, "审批中", code, day, "每日考勤", idx, "请假出差", len(requests)+1)
                if n == 3:
                    requests.append([day, code, "出差", "已批准"])
                    add(1, "审批冲突", code, day, "请假出差", len(requests)+1, "请假出差", len(requests))
        if state == "缺卡":
            if n <= 8:
                requests.append([day, code, "出差", "已批准"])
                add(1, "考勤与审批不符", code, day, "每日考勤", idx, "请假出差", len(requests)+1)
            else:
                add(1, "缺卡待核", code, day, "每日考勤", idx)
        if state == "正常" and n % 101 == 0:
            state = "出差"
            requests.append([day, code, "出差", "已批准"])
        daily.append([code, day, state, r["班次"]])
    write_book(FILES[1], [("每日考勤", "工号 日期 出勤状态 班次", daily),
                          ("请假出差", "日期 工号 类型 审批状态", requests)])
    plan, actual, coverage = [], [], []
    done, sent = Counter(), Counter()
    missing = {"00001", "00101", "00251", "00401"}
    for idx, r in enumerate(training, 2):
        i, c, state = r["工号"], r["课程编号"], r["培训状态"]
        plan.append([i, 2026, c, r["课程名称"]])
        if i in missing or (i.endswith("02") and c == "PX02"):
            add(2, "整人未报" if i in missing else "漏报课程", i, c, "应训清单", idx)
            continue
        actual.append([2026, i, c, state])
        sent[i] += 1
        if state == "已完成":
            done[i] += 1
        else:
            reason = {"已取消": "取消待核", "未开始": "未完成", "进行中": "未完成"}.get(state, "状态待核")
            add(2, reason, i, c, "培训记录", len(actual)+1, "应训清单", idx)
    write_book(FILES[2], [("应训清单", "工号 年度 课程编号 课程名称", plan),
                          ("培训记录", "年度 工号 课程编号 培训状态", actual)])
    for i, p in people.items():
        label = "全部完成" if done[i] == 3 else {0: "整人未报", 2: "漏报课程"}.get(sent[i], "需跟进")
        coverage.append([i, p["姓名"], "2026", 3, sent[i], 3-sent[i], done[i], label])
    counts = Counter(r[0] for r in issues)
    data = dict(files=FILES, sha256={n: digest(OUT / n) for n in FILES}, issues=issues, coverage=coverage,
                counts=counts, courses=sum(done.values()), approvals=len(requests), labels=Counter(r[-1] for r in coverage))
    (OUT / "expected.json").write_text(json.dumps(data, ensure_ascii=False), "utf8")
    print(counts, data["labels"], Counter(r[1] for r in issues), data["courses"], len(requests))


def check(path):
    data = json.loads((OUT / "expected.json").read_text("utf8"))
    assert all(digest(OUT / n) == h for n, h in data["sha256"].items())
    book = load_workbook(path, read_only=True)
    try:
        def values(name):
            return [[v if v is not None else "" for v in row] for row in book[name].iter_rows(min_row=2, values_only=True)]
        summary = values("人力核查")
        assert [r[2] for r in summary] == [500, 15500, 1500]
        assert {r[0]: r[3] for r in summary} == data["counts"]
        assert values("培训覆盖") == data["coverage"]
        # Verify both displayed values independently of staff and source coordinates.
        pairs = {
            "人员漏报": ("部门1", "未报"), "人员重复": ("唯一报送", "部门1"),
            "部门不符": ("部门3", "部门1"), "离职仍报": ("已离职", "部门1"),
            "名册外人员": ("不在名册", "部门2"), "无审批记录": ("请假", "未报"),
            "审批中": ("请假", "审批中"), "审批冲突": ("请假", "出差"),
            "考勤与审批不符": ("出差", "缺卡"), "缺卡待核": ("核实记录", "缺卡"),
            "整人未报": ("应训", "未报"), "漏报课程": ("应训", "未报"),
        }
        source = load_workbook(OUT / FILES[2], read_only=True)
        try:
            courses = {(r[1], r[2]): r[3] or "" for r in source["培训记录"].iter_rows(min_row=2, values_only=True)}
        finally:
            source.close()
        details = values("待核明细")
        for _, reason, code, key, target, actual, ref, _ in details:
            pair = pairs[reason] if reason in pairs else ("已完成", courses[code, key])
            assert (target, actual) == pair, (ref, reason)
        issues = sorted(r[:4] + r[6:] for r in details)
        expected = sorted(data["issues"])
        if issues != expected:
            raise ValueError((len(issues), len(expected), next(((a, b) for a, b in zip(issues, expected) if a != b), None)))
        print("PASS", summary, len(issues), len(data["coverage"]), digest(path))
    finally:
        book.close()


if __name__ == "__main__":
    OUT.mkdir(exist_ok=True)
    if len(sys.argv) == 1:
        build()
    else:
        for file in sys.argv[1:]:
            check(Path(file))
