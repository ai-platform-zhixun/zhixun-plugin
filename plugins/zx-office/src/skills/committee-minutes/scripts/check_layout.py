"""Check the committee master or a directly saved copy without exporting its text."""
import argparse
from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import BadZipFile, ZipFile

W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
R = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}"


def read_xml(archive: ZipFile, part: str) -> ET.Element:
    if archive.getinfo(part).file_size > 4_000_000:
        raise ValueError("部件超过模板校核范围")
    xml = archive.read(part)
    if b"<!DOCTYPE" in xml or b"\x00" in xml:
        raise ValueError("不支持的 XML")
    return ET.fromstring(xml)


def check(path: Path) -> list[str]:
    issues = []

    def expect(parent, tag, where, **values):
        element = parent.find(W + tag) if parent is not None else None
        if element is None or any(element.get(W + k) != v for k, v in values.items()):
            issues.append(where + " · " + tag)

    with ZipFile(path) as archive:
        doc = read_xml(archive, "word/document.xml")
        body = doc.find(W + "body")
        if body is None or len(list(body.iter(W + "sectPr"))) != 1:
            return ["仅支持单节纪要母版及工作台直接另存稿"]
        section = body.find(W + "sectPr")
        if section is None:
            return ["缺少末节属性"]
        expect(section, "pgSz", "5.1 A4", w="11906", h="16838")
        expect(section, "pgMar", "5.2.1 版心及页脚", top="2098", left="1587", right="1474",
               bottom="1984", footer="1400", gutter="0")
        settings = read_xml(archive, "word/settings.xml")
        odd_even = settings.find(W + "evenAndOddHeaders")
        if odd_even is None or odd_even.get(W + "val", "1") in ("0", "false", "off"):
            issues.append("7.5 未启用奇偶页")
        links = {r.get("Id"): r.get("Target") for r in read_xml(archive, "word/_rels/document.xml.rels")
                 if r.get("Type") == R[1:-1] + "/footer" and r.get("TargetMode") != "External"}
        refs = {r.get(W + "type"): links.get(r.get(R + "id")) for r in section.findall(W + "footerReference")}
        for kind, side in (("default", "right"), ("even", "left")):
            name = refs.get(kind)
            label = "7.5 页码 " + side
            if name not in ("footer1.xml", "footer2.xml"):
                issues.append(label + "缺少页脚引用")
                continue
            footer = read_xml(archive, "word/" + name)
            props = footer.find(W + "p/" + W + "pPr")
            expect(props, "jc", label, val=side)
            expect(props, "ind", label, **{side: "280"})
            if not any((e.text or "").strip() == "PAGE" for e in footer.iter(W + "instrText")):
                issues.append(label + "缺少动态域")
            if "".join(e.text or "" for e in footer.iter(W + "t")).count("—") != 2:
                issues.append(label + "一字线")
            for rp in footer.iter(W + "rPr"):
                expect(rp, "sz", label, val="28")
                expect(rp, "rFonts", label, ascii="SimSun")
        required = {"Board", "Title", "Brief", "Resolution", "Chair", "Attendees", "Record", "Copies", "Print"}
        seen = set()
        for p in body.findall(W + "p"):
            pp = p.find(W + "pPr")
            style = p.find(W + "pPr/" + W + "pStyle")
            if style is None:
                continue
            key = style.get(W + "val", "").removeprefix("ZxMinutes1")
            if key not in required:
                continue
            heading = key in ("Board", "Title")
            if key in ("Record", "Copies", "Print"):
                indent = pp.find(W + "ind")
                if indent is not None and any(v != "0" for v in indent.attrib.values()):
                    issues.append(key + " · 末栏缩进须与版心对齐")
                borders = pp.find(W + "pBdr")
                expect(borders, "bottom", key + " 末栏分隔线", val="single")
                if key != "Print":
                    expect(borders, "between", key + " 末栏分隔线", val="single")
            if key == "Record":
                expect(pp, "spacing", "参加人员与记录栏间距", before="4200")
                expect(pp, "keepNext", "记录栏与分送栏同页")
            if heading:
                expect(pp, "jc", "10.3 " + key, val="center")
                if key == "Board":
                    expect(pp, "spacing", "标志位置", before="1190")
            if key in ("Brief", "Resolution"):
                expect(pp, "ind", "7.3.3 " + key, firstLine="640")
                expect(pp, "spacing", key, line="579", lineRule="exact")
            for i, run in enumerate(p.findall(W + "r")):
                if run.find(W + "t") is None:
                    continue
                seen.add(key)
                rp = run.find(W + "rPr")
                font = "黑体" if i == 0 and key in ("Chair", "Attendees") else "仿宋"
                expect(rp, "rFonts", key, eastAsia="宋体" if heading else font)
                expect(rp, "sz", key, val="84" if heading else "32")
                if key in ("Brief", "Resolution"):
                    expect(rp, "spacing", key, val="-5")
                if heading:
                    expect(rp, "color", key, val="DA0000")
                    bold = run.find(W + "rPr/" + W + "b")
                    if bold is None or bold.get(W + "val", "1") in ("0", "false", "off"):
                        issues.append("单位例外 · " + key + " 未加粗")
        issues.extend("缺少有效段落 " + k for k in sorted(required - seen))
    return list(dict.fromkeys(issues))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("file", type=Path)
    args = parser.parse_args()
    try:
        problems = check(args.file)
    except (BadZipFile, KeyError, ET.ParseError, ValueError, OSError, RuntimeError) as error:
        parser.exit(2, f"无法检查文件或部件，错误类型 {type(error).__name__}\n")
    if problems:
        parser.exit(1, "\n".join(problems) + "\n")
    print("模板结构抽查通过。人员身份、签发、打印位置和最终分页仍需复核。")
