"""Run with python -B tests/committee_layout_test.py."""
import io
import sys
import unittest
from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import ZipFile

SKILL = Path(__file__).resolve().parents[1] / "src/skills/committee-minutes"
sys.path.insert(0, str(SKILL / "scripts"))
from check_layout import W, check

MASTER = SKILL / "assets/template.docx"


class LayoutTest(unittest.TestCase):
    def test_master(self):
        self.assertEqual(check(MASTER), [])

    def test_closing_block(self):
        with ZipFile(MASTER) as original:
            body = ET.fromstring(original.read("word/document.xml")).find(W + "body")
            for paragraph in body.findall(W + "p")[-3:]:
                props = paragraph.find(W + "pPr")
                self.assertIsNone(props.find(W + "ind"))
                self.assertIsNotNone(props.find(W + "pBdr/" + W + "bottom"))
            for paragraph in body.findall(W + "p")[-3:-1]:
                border = paragraph.find(W + "pPr/" + W + "pBdr")
                self.assertEqual(border.find(W + "between").attrib, border.find(W + "bottom").attrib)

    def test_geometry_body_heading_and_footer_regressions(self):
        for element, attr, value, issue in (
            ("sectPr/pgMar", "top", "1300", "版心"),
            ("p[6]/r/rPr/sz", "val", "31", "Brief"),
            ("p[6]/r/rPr/spacing", "val", "-4", "Brief"),
            ("p[2]/r/rPr/b", "val", "0", "未加粗"),
            ("p[10]/pPr/spacing", "before", "6080", "记录栏间距"),
            ("p[10]/pPr/pBdr/between", "val", "none", "末栏分隔线"),
            ("p[12]/pPr/pBdr/bottom", "val", "none", "末栏分隔线"),
            ("sectPr/footerReference", "type", "first", "页码"),
        ):
            with self.subTest(element=element), ZipFile(MASTER) as original:
                part = "word/document.xml"
                doc = ET.fromstring(original.read(part))
                doc.find("w:body/w:" + element.replace("/", "/w:"), {"w": W[1:-1]}).set(W + attr, value)
                changed = io.BytesIO()
                with ZipFile(changed, "w") as out:
                    for name in original.namelist():
                        out.writestr(name, ET.tostring(doc) if name == part else original.read(name))
                self.assertIn(issue, " ".join(check(changed)))


if __name__ == "__main__":
    unittest.main()
