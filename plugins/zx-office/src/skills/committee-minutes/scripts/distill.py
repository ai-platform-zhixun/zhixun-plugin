"""Extract layout only. Do not copy relationships, revisions, identities or source text."""
import argparse
import re
from pathlib import Path
from xml.etree import ElementTree as E
from zipfile import ZipFile, ZIP_DEFLATED, ZipInfo

NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
E.register_namespace("w", NS)
W = "{" + NS + "}"
REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/"
E.register_namespace("r", REL.rstrip("/"))


def node(parent, tag, **attributes):
    return E.SubElement(parent, W + tag, {W + k: v for k, v in attributes.items()})


def footer(even: bool) -> bytes:
    root = E.Element(W + "ftr")
    p = node(root, "p")
    props = node(p, "pPr")
    node(props, "snapToGrid", val="0")
    node(props, "spacing", after="0", line="400", lineRule="exact")
    node(props, "ind", **{"left" if even else "right": "280"})
    node(props, "jc", val="left" if even else "right")

    def run():
        r = node(p, "r")
        pr = node(r, "rPr")
        node(pr, "rFonts", ascii="SimSun", hAnsi="SimSun", eastAsia="宋体")
        node(pr, "sz", val="28")
        return r

    node(run(), "t").text = "—"
    node(run(), "fldChar", fldCharType="begin")
    node(run(), "instrText").text = "PAGE"
    node(run(), "fldChar", fldCharType="separate")
    node(run(), "t").text = "2" if even else "1"
    node(run(), "fldChar", fldCharType="end")
    node(run(), "t").text = "—"
    return E.tostring(root, encoding="utf-8", xml_declaration=True)


def align_closing(props: E.Element, key: str):
    # Align labels and paragraph borders with the text area, regardless of sample indents.
    indent = props.find(W + "ind")
    if indent is not None:
        props.remove(indent)
    if key in ("Record", "Copies"):
        # Word merges matching borders on adjacent paragraphs without a between rule.
        borders = props.find(W + "pBdr")
        bottom = borders.find(W + "bottom")
        if borders.find(W + "between") is None:
            E.SubElement(borders, W + "between", bottom.attrib)


def build(source: Path, output: Path, local: bool):
    with ZipFile(source) as archive:
        xml = archive.read("word/document.xml")
        if len(xml) > 500_000 or b"<!DOCTYPE" in xml:
            raise ValueError("Unexpected source XML")
        old = E.fromstring(xml).find(W + "body")
    ps = old.findall(W + "p")
    lines = ["".join(t.text or "" for t in p.iter(W + "t")) for p in ps]
    if len(ps) != 15 or lines[:3] != ["【注意保管】", "技术架构委员会", "会议纪要"]:
        raise ValueError("The source does not match the reviewed minutes layout")
    issuer = lines[4].split("技术架构委员会")[0].strip()
    if not re.fullmatch(r"[\u4e00-\u9fff]{3,20}有限公司", issuer):
        raise ValueError("Check the issuer manually")
    if not local:
        issuer = "【单位】"
    root = E.Element(W + "document")
    body = node(root, "body")
    styles = E.Element(W + "styles")
    default = node(styles, "style", type="paragraph", default="1", styleId="Normal")
    node(default, "name", val="Normal")
    props = node(default, "rPr")
    node(props, "rFonts", ascii="Times New Roman", hAnsi="Times New Roman", eastAsia="仿宋")
    node(props, "sz", val="32")
    parts = [
        (0, "Guard", "【注意保管】"),
        (1, "Board", "技术架构委员会"),
        (2, "Title", "会议纪要"),
        (3, "Issue", "【年度】 年第 【期号】 期（总第 【总期号】 期）"),
        (4, "Imprint", issuer + "技术架构委员会\t【编发日期】"),
        (5, "Brief", "【会议日期】，技术架构委员会【主持人】主持召开会议，就【议题】进行讨论。【汇报情况】"),
        (6, "Resolution", "【会议结论及意见】"),
        (7, "Chair", "主　持：【主持人】"),
        (8, "Attendees", "参　加：【参会人员】"),
        (12, "Record", "记录：【记录人】"),
        (13, "Copies", "分送：【分送范围】"),
        (14, "Print", "打字：【打字人】\t校对：【校对人】\t共印：【份数】 份"),
    ]
    for index, key, value in parts:
        style = "ZxMinutes1" + key
        st = node(styles, "style", type="paragraph", styleId=style, customStyle="1")
        node(st, "name", val=style)
        node(st, "basedOn", val="Normal")
        p = node(body, "p")
        pp = node(p, "pPr")
        node(pp, "pStyle", val=style)
        if index in (12, 13):
            node(pp, "keepNext")
        if index == 7:
            node(pp, "pageBreakBefore")
        for prop in ps[index].find(W + "pPr"):
            if prop.tag in {W + k for k in ("widowControl", "pBdr", "tabs", "autoSpaceDE", "autoSpaceDN",
                                            "snapToGrid", "spacing", "ind", "jc")}:
                pp.append(prop)
        spacing = pp.find(W + "spacing")
        if index == 1:
            spacing.set(W + "before", "1190")
        if index == 4:
            pp.find(W + "tabs/" + W + "tab").set(W + "pos", "8844")
        if index in (5, 6, 7, 8):
            spacing.set(W + "line", "579")
        if index in (5, 6):
            pp.find(W + "ind").set(W + "firstLine", "640")
        if index in (7, 8):
            if index == 8:
                pp.remove(pp.find(W + "jc"))
            node(pp, "ind", left="1920", hanging="1280")
            node(pp, "jc", val="left")
        if key in ("Record", "Copies", "Print"):
            align_closing(pp, key)
        if index == 12:
            # Reserve room above the closing block for eight lines of grouped names.
            spacing.set(W + "before", "4200")
        if index == 14:
            # Keep the three print fields on one line even before names and count are filled.
            for tab, stop in zip(pp.find(W + "tabs"), ("3000", "5540")):
                tab.set(W + "pos", stop)
        for j, segment in enumerate(value.split("\t")):
            chunks = [segment] if index not in (7, 8) else [segment[:4], segment[4:]]
            for pos, chunk in enumerate(chunks):
                r = node(p, "r")
                rp = node(r, "rPr")
                font = "黑体" if index in (7, 8) and pos == 0 else "仿宋"
                node(rp, "rFonts", ascii="Times New Roman", hAnsi="Times New Roman",
                     eastAsia="宋体" if index in (1, 2) else font)
                if index in (0, 1, 2):
                    node(rp, "b")
                if index in (1, 2):
                    node(rp, "color", val="DA0000")
                if index in (5, 6):
                    # Fit 28 full-width characters across 156 mm with 16 pt FangSong.
                    node(rp, "spacing", val="-5")
                node(rp, "sz", val={1: "84", 2: "84", 4: "24"}.get(index, "32"))
                node(rp, "lang", eastAsia="zh-CN")
                if j:
                    node(r, "tab")
                node(r, "t").text = chunk
    section = node(body, "sectPr")
    for kind, rid in (("default", "rId2"), ("even", "rId3")):
        node(section, "footerReference", type=kind).set("{" + REL.rstrip("/") + "}id", rid)
    node(section, "pgSz", w="11906", h="16838")
    node(section, "pgMar", top="2098", right="1474", bottom="1984", left="1587",
         header="720", footer="1400", gutter="0")
    node(section, "docGrid", type="lines", linePitch="579")
    settings = E.Element(W + "settings")
    node(settings, "evenAndOddHeaders")
    rel = REL
    pkg = "http://schemas.openxmlformats.org/package/2006/"
    mime = "application/vnd.openxmlformats-officedocument.wordprocessingml."
    extra = [
        ("footer1", "footer", footer(False)),
        ("footer2", "footer", footer(True)),
        ("settings", "settings", E.tostring(settings, encoding="utf-8", xml_declaration=True)),
    ]
    overrides = "".join(f'<Override PartName="/word/{name}.xml" ContentType="{mime}{kind}+xml"/>'
                        for name, kind, _ in extra)
    links = "".join(f'<Relationship Id="rId{i}" Type="{rel}{kind}" Target="{name}.xml"/>'
                    for i, (name, kind, _) in enumerate(extra, 2))
    files = {
        **{f"word/{name}.xml": data for name, _, data in extra},
        "[Content_Types].xml": f'<Types xmlns="{pkg}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="{mime}document.main+xml"/><Override PartName="/word/styles.xml" ContentType="{mime}styles+xml"/>{overrides}</Types>',
        "_rels/.rels": f'<Relationships xmlns="{pkg}relationships"><Relationship Id="rId1" Type="{rel}officeDocument" Target="word/document.xml"/></Relationships>',
        "word/_rels/document.xml.rels": f'<Relationships xmlns="{pkg}relationships"><Relationship Id="rId1" Type="{rel}styles" Target="styles.xml"/>{links}</Relationships>',
        "word/document.xml": E.tostring(root, encoding="utf-8", xml_declaration=True),
        "word/styles.xml": E.tostring(styles, encoding="utf-8", xml_declaration=True),
    }
    output.parent.mkdir(exist_ok=True, parents=True)
    with ZipFile(output, "x") as out:
        for name, payload in files.items():
            out.writestr(ZipInfo(name), payload, compress_type=ZIP_DEFLATED)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--local", action="store_true", help="Retain the approved issuer locally")
    args = parser.parse_args()
    build(args.source, args.output, args.local)
