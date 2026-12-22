"""Synthetic drill preparation, training and follow-up records for E05/E06."""
from pathlib import Path
from tempfile import TemporaryDirectory
from hashlib import sha256
from json import dumps, loads
import sys
from openpyxl import Workbook, load_workbook
from openpyxl.styles import Font, PatternFill
from openpyxl.worksheet.datavalidation import DataValidation

HR = "--hr" in sys.argv
if HR:
    sys.argv.remove("--hr")
OUT = Path(__file__).resolve().parents[1] / ".evidence" / ("training-e56" if HR else "tasks-e56")
LABELS = ["模拟综合协调组", "模拟运行保障组", "模拟会员服务组", "模拟培训组织组", "模拟资料归档组"]
HEADER = ["部门", "任务编号", "任务名称", "状态", "计划完成日期", "批次"]
STATES = ["已完成", "进行中", "未开始", "已取消"]
NAMES = ["演练材料确认", "参演人员培训", "演练记录归档", "问题整改复核", "联络名单核对"]
if HR:
    LABELS = ["模拟交易服务组", "模拟结算支持组", "模拟交割服务组", "模拟技术支持组", "模拟综合管理组"]
    HEADER = ["部门", "工号", "姓名", "培训状态", "课程编号", "课程名称", "计划完成日期"]
    NAMES = ["岗位合规基础", "信息保护与保密", "应急协同演练"]
SIZE = 300 if HR else 120


def generate(directory: Path):
    # Leave the previous inputs untouched after a failed generation.
    result = {"sha256": {}, "counts": [], "files": []}
    for k in range(7):
        wb = Workbook()
        try:
            ws = wb.active
            ws.title = "模拟报送"
            perm = [5, 0, 2, 3, 1, 4] if k == 1 else list(range(6))
            if HR:
                perm.append(6)
            ws.append([HEADER[i] for i in perm])
            for c in ws[1]:
                c.font = Font(color="FFFFFF", bold=True)
                c.fill = PatternFill("solid", fgColor="17455B")
            for col in "ABCDEFG":
                ws.column_dimensions[col].width = 23
            ws.freeze_panes = "C2"
            dv = DataValidation(type="list", formula1='"' + ",".join(STATES) + '"', allow_blank=True)
            ws.add_data_validation(dv)
            dv.add("D2:D1001")
            counts = [0] * 6
            for j in range(0 if k == 6 else SIZE):
                if HR:
                    person, course = divmod(j, 3)
                    code = (person * 37 + course * 13 + k * 5) % 100
                    state = "已完成" if code < 88-k*6 else "进行中" if code < 93 else "未开始"
                    if person == 0:
                        state = "进行中" if k == course == 0 else "已完成"
                    if person == 98:
                        state = "已取消"
                    if person == 99 and course == 2:
                        state = None if k % 2 == 0 else "待补证"
                else:
                    state = STATES[(j * 7 + k) % 11 % 4]
                    if j < 12 * (4-k):
                        state = STATES[0]
                    if j == 0 and k == 0:
                        state = STATES[1]
                    if j == 119:
                        state = None if k % 2 == 0 else "待补证"
                    if k == 4:
                        state = STATES[3]
                s = STATES.index(state) if state in STATES else -1
                counts[[0, 1, 2, 4, 3][s]] += 1
                counts[5] += int(s != 3)
                if HR:
                    number = k * 100 + person
                    row = [LABELS[k % 5], f"{number+1:05}", f"模拟员{number%250+1:03}", state,
                           f"PX{course+1:02}", NAMES[course], f"2026-11-{10+course*7:02}"]
                else:
                    row = [LABELS[k % 5], f"{j+1:04}", NAMES[j % 5], state,
                           f"2026-11-{1+j%28:02}", f"模拟第{1+j//5:02}批"]
                ws.append([row[i] for i in perm])
            if k == 5:
                if HR:
                    ws["E4"] = "PX01"
                else:
                    ws["B121"] = "0001"
            ws.auto_filter.ref = ws.dimensions
            name = f"{k+1:02}-" + (LABELS[k] if k < 5 else "重复编号" if k == 5 else "空白填报表") + ".xlsx"
            target = directory / name
            wb.save(target)
            result["sha256"][name] = sha256(target.read_bytes()).hexdigest()
            if k < 5:
                result["files"].append(name)
                result["counts"].append(counts)
        finally:
            wb.close()
    (directory / "expected.json").write_text(dumps(result, ensure_ascii=False), encoding="utf8")


def sources():
    result = loads((OUT / "expected.json").read_text(encoding="utf8"))
    for name, digest in result["sha256"].items():
        assert sha256((OUT / name).read_bytes()).hexdigest() == digest
    return result


def check(path, template):
    from xml.etree import ElementTree as ET
    from zipfile import ZipFile

    wb = load_workbook(template, data_only=False)
    try:
        assert list(next(wb.active.values))[:len(HEADER)] == HEADER
        assert all(not any(row) for row in list(wb.active.values)[1:])
    finally:
        wb.close()
    data = load_workbook(path, data_only=True)
    formulas = load_workbook(path, data_only=False)
    try:
        detail = data["任务明细"]
        summary = data["部门进度"]
        assert detail.max_row == 5 * SIZE + 1 and summary.max_row == 7
        roster = {}
        records = list(detail.values)
        assert list(records[0]) == HEADER + ["来源文件", "来源工作表", "来源行号"]
        counts = []
        index = 1
        for file in spec["files"]:
            report = load_workbook(OUT / file, read_only=True)
            try:
                iterator = iter(report.active.values)
                head = list(next(iterator))
                tally = [0] * 6
                for line, r in enumerate(iterator, start=2):
                    values = [r[head.index(k)] for k in HEADER]
                    if index == 1:
                        assert values[3] == '进行中'
                        values[3] = '已完成'
                    assert list(records[index]) == values + [file, "模拟报送", line], (file, line, records[index])
                    if HR:
                        staff = roster.setdefault(values[1], [*values[:3], 0, 0, 0, 0])
                        if values[3] != "已取消":
                            staff[3] += 1
                            staff[{"已完成": 4, "进行中": 5, "未开始": 5}.get(values[3], 6)] += 1
                    index += 1
                    k = {'已完成': 0, '进行中': 1, '未开始': 2, '已取消': 4}.get(values[3], 3)
                    tally[k] += 1
                    if k != 4:
                        tally[5] += 1
                counts.append(tally)
            finally:
                report.close()
        counts.append([sum(col) for col in zip(*counts)])
        assert index == 5 * SIZE + 1
        if HR:
            from collections import Counter
            staff_rows = list(data['人员进度'].values)[1:]
            assert len(roster) == len(staff_rows) == 500
            assert len(set(v[2] for v in roster.values())) == 250
            for row in staff_rows:
                person = roster.pop(row[1])
                result = ('无应办' if not person[3] else '待核' if person[6] else
                          '需跟进' if person[5] else '已完成')
                assert list(row) == person + [result], row
            assert not roster
            assert sum(c.data_type == 'f' for row in formulas['人员进度'] for c in row) == 2500
            print('PASS staff', Counter(row[7] for row in staff_rows), counts[-1])
        else:
            assert counts[-1] == [216, 98, 98, 4, 184, 416]
        for i, expected in enumerate(counts, 2):
            row = [c.value for c in summary[i]]
            assert row[0] == (LABELS + ['合计'])[i-2] and row[1:7] == expected, row
            if expected[5]:
                assert abs(row[7] - expected[0] / expected[5]) < 1e-10
            else:
                assert row[7] in ('', None)
            assert all(c.data_type == 'f' for c in formulas["部门进度"][i][1:8])
        with ZipFile(path) as z:
            parts = [p for p in z.namelist() if p.startswith('xl/charts/chart') and p.endswith('.xml')]
            assert len(parts) == 1
            chart = ET.fromstring(z.read(parts[0]))
            assert chart.find('.//{*}barDir').get('val') == 'bar'
            series = chart.findall('.//{*}ser')
            assert len(series) == 4
            for j, s in enumerate(series):
                col = "BCDE"[j]
                assert s.find('.//{*}cat//{*}f').text == "'部门进度'!$A$2:$A$6"
                assert s.find('.//{*}val//{*}f').text == f"'部门进度'!${col}$2:${col}$6"
                assert [p.text for p in s.findall('.//{*}cat//{*}v')] == LABELS
                assert [int(p.text) for p in s.findall('.//{*}val//{*}v')] == [r[j] for r in counts[:-1]]
        print("PASS", SIZE * 5, "rows and provenance, 42 group formulas, four live series and 20 cached points", sha256(path.read_bytes()).hexdigest())
    finally:
        data.close()
        formulas.close()


if __name__ == "__main__":
    if not OUT.exists():
        with TemporaryDirectory(dir=OUT.parent, prefix="training-input-") as stage:
            folder = Path(stage) / "samples"
            folder.mkdir()
            generate(folder)
            folder.rename(OUT)
    spec = sources()
    print(spec["counts"])
    if len(sys.argv) > 1:
        check(Path(sys.argv[1]), Path(sys.argv[2]))
