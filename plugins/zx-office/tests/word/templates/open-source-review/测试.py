"""验证 Word 工作台的证据要求。合成的回执只存在于临时测试目录。"""
import argparse
import hashlib
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "evaluator"))
import 评测 as app

PROFILE = Path(__file__).resolve().parent.name


class WordTest(unittest.TestCase):
    def setUp(self) -> None:
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        isolated = patch.object(app, "RUNS", Path(temp.name))
        isolated.start()
        self.addCleanup(isolated.stop)
        self.data = app.dataset(PROFILE)

    def start(self, case: str) -> tuple[Path, dict]:
        args = argparse.Namespace(run="回归测试", cases=case, writer="自测", split="dev",
                                  prompt=None, prompt_version=None)
        app.start(args, self.data)
        return app.state(args.run, self.data)

    def test_no_text_or_unverified_file(self) -> None:
        path, cfg = self.start("S02")
        text = path / "证据" / "chat.txt"
        text.write_text("聊天声称已完成", encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "DOCX"):
            app.submit(path, cfg, self.data, "S02", str(text))
        with self.assertRaisesRegex(ValueError, "DOCX"):
            app.submit(path, cfg, self.data, "S02", str(app.OFFICE / self.data["schema"]["template"]))

    def test_require_reopen_and_hash(self) -> None:
        path, cfg = self.start("S02")
        doc = path / "证据" / "合成.docx"
        doc.write_bytes((app.OFFICE / self.data["schema"]["template"]).read_bytes())
        proof = {"id":"S02", "run":path.name, "live":True, "steps":["editor-changed-1","saved-1"],
                 "files":[{"turn":1, "name":doc.name, "hash":hashlib.sha256(doc.read_bytes()).hexdigest()}]}
        receipt = path / "证据" / "工作台.json"
        app.save(receipt, proof)
        app.submit(path, cfg, self.data, "S02", str(doc))
        with self.assertRaisesRegex(ValueError, "保存重开"):
            app.review(path, cfg, self.data, "S02")
        proof["completed"] = True
        proof["steps"].append("reopened-editable")
        receipt.write_text(app.encode(proof), encoding="utf-8")
        packet = app.review(path, cfg, self.data, "S02")
        self.assertTrue(packet["structure_issues"])
        row = packet["format"]["checks"][0]
        row.update(quote="不存在的内容", verdict="pass", source_quote="内部通知组")
        with self.assertRaisesRegex(ValueError, "引文"):
            app.evaluate(packet, packet["format"])
        doc.write_bytes(b"altered")
        with self.assertRaisesRegex(ValueError, "变化"):
            app.review(path, cfg, self.data, "S02")

    def test_supplement_and_holdout(self) -> None:
        with self.assertRaisesRegex(ValueError, "holdout"):
            self.start("S12")
        path, cfg = self.start("S14")
        first = app.task(path, cfg, self.data, "S14")
        self.assertEqual(list(first["materials"]), ["A"])
        self.assertNotIn("rules", first)
        with self.assertRaises(FileExistsError):
            self.start("S14")

    def test_no_network_success_by_default(self) -> None:
        path, cfg = self.start("S02")
        app.save(path / "证据" / "工作台.json",
                 {"id":"S02", "live":True, "completed":False, "replyState":"timeout"})
        report = app.report(path.name, self.data)
        self.assertEqual(report["scenarios"], {"passed":0,"total":1,"pending":1})
        self.assertEqual(report["workbench"]["pending"], 0)
        self.assertEqual(report["cases"]["S02"], "工作台未完成")

    def test_only_operations(self) -> None:
        path, cfg = self.start("W01")
        self.assertEqual(cfg["cases"], [])
        self.assertEqual(app.report(path.name, self.data)["scenarios"]["total"], 0)

    def test_current_template_and_separate_roles(self) -> None:
        path, cfg = self.start("F02")
        self.assertEqual(len(cfg["template"]["headings"]), 9)
        self.assertEqual(len(self.data["tasks"]["F02"]["turns"]), 9)
        self.assertEqual(len(self.data["scenes"]), 15)
        self.assertEqual(len(self.data["exceptions"]), 8)
        first = app.task(path, cfg, self.data, "F02")
        self.assertEqual(first["scene"], "P04")
        self.assertNotIn("expected", first)
        self.assertNotIn("M4", self.data["tasks"]["E01"]["turns"][0]["materials"])
        self.assertNotIn("M5", self.data["tasks"]["E03"]["turns"][0]["materials"])

    def test_separate_check_groups(self) -> None:
        path, cfg = self.start("F04")
        self.assertEqual(cfg["template"]["profile"], PROFILE)
        report = app.report(path.name, self.data)
        self.assertEqual(report["common_writing"]["pending"], 4)
        self.assertGreater(report["specialist"]["pending"], 0)
        self.assertEqual(report["cross_template"]["passed"], 0)
        self.assertNotIn("expected", app.task(path, cfg, self.data, "F04"))

    def test_staff_only_receives_current_inputs(self) -> None:
        args = argparse.Namespace(run="现场分批", cases="S14", writer="内网员工", split="dev",
                                  prompt=None, input="staff")
        result = app.start(args, self.data)
        path = Path(result["run_dir"])
        self.assertEqual({p.name for p in (path / "发给员工" / "第1轮").iterdir()}, {"任务.txt", "原申请与验证记录.txt"})
        self.assertFalse((path / "发给员工" / "第2轮").exists())
        self.assertEqual(app.load(path / "配置.json")["prompt"], "")

    def test_scope_and_reuse(self) -> None:
        self.assertNotIn("改写 2.4", self.data["rules"]["F01-P06"]["fail"])
        self.assertNotIn(39, self.data["schema"]["blocks"]["P06"])
        self.assertEqual(self.data["rules"]["F02-P06"]["expected"],
                         self.data["scenes"]["P06"]["expected"])
        self.assertNotIn("F03-P06", self.data["rules"])

    def test_review_seed_is_not_an_empty_template(self) -> None:
        path, cfg = self.start("F04")
        draft = path / "证据" / "起稿.docx"
        self.assertEqual(app.task(path, cfg, self.data, "F04")["mode"], "review")
        self.assertEqual(app.母版.issues(draft, self.data["schema"]), [])
        text, tables = app.母版.content(draft)
        self.assertEqual(tables[3][3][2:], ["峰值 148 MiB", "峰值 212 MiB"])
        self.assertIn("已同意", "".join(text))
        self.assertEqual(tables[1][1][1], "报表工具组")
        self.assertEqual(app.母版.scope_issues(draft, draft, "review", "P13", self.data["schema"]), [])
        self.assertTrue(app.母版.scope_issues(draft, draft, "row", "P14", self.data["schema"]))


if __name__ == "__main__":
    unittest.main(verbosity=2)
