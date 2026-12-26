"""Regression tests for checks deliberately moved out of DuckDB indexes."""
import unittest
from model import CONFIG, ROOT, check_keys, duckdb


class ReleaseChecks(unittest.TestCase):
    def setUp(self) -> None:
        self.db = duckdb.connect(":memory:", config=CONFIG)
        self.addCleanup(self.db.close)
        self.db.execute((ROOT / "结构设计.sql").read_text(encoding="utf-8"))
        self.db.execute("""
            INSERT INTO core.person VALUES ('p','P','b:0');
            INSERT INTO core.attendance (id,person_id,work_on,state,lineage_id)
            VALUES ('a','p','2026-01-01','RECORDED','b:0')
        """)

    def test_nullable_reference(self) -> None:
        check_keys(self.db)

    def test_duplicate_and_missing_references(self) -> None:
        self.db.execute("""
            INSERT INTO core.attendance (id,person_id,shift_id,work_on,state,lineage_id)
            VALUES ('a','missing','unknown','2026-01-02','RECORDED','b:0')
        """)
        with self.assertRaises(ValueError) as error:
            check_keys(self.db)
        for rule in ("unique.id", "person_id->core.person", "shift_id->core.shift"):
            self.assertIn("core.attendance." + rule, str(error.exception))

    def test_composite_key(self) -> None:
        self.db.execute("""
            INSERT INTO core.work_month (id,person_id,month_on,scheme,closed,lineage_id)
            VALUES ('1','p','2026-01-01','A',true,'b:0'),
                   ('2','p','2026-01-01','A',true,'b:0')
        """)
        with self.assertRaisesRegex(ValueError, "work_month.unique.person_id.month_on.scheme"):
            check_keys(self.db)

    def test_source_locator_and_auxiliary_link(self) -> None:
        self.db.execute("""
            INSERT INTO ingest.row_ref VALUES ('b',1),('b',1);
            INSERT INTO ingest.input_link VALUES ('b:1','c:4','CLOCK'),('b:1','c:4','CLOCK')
        """)
        with self.assertRaises(ValueError) as error:
            check_keys(self.db)
        for rule in ("row_ref.unique", "batch_id->ingest.batch", "input_link.unique", "references.orphan"):
            self.assertIn(rule, str(error.exception))


if __name__ == "__main__":
    unittest.main()
