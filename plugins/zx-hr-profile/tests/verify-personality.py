"""Check the offline demo and the employee boundary without printing roster details."""
import hashlib
import os
import sys
import tempfile
from pathlib import Path

import duckdb

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / 'runtime'))
from portrait_v2 import (v2_read, v2_demo_factors, v2_demo_measurement, V2_GRADED_SOURCES,
                         V2_DEMO_FILE, V2_TRAIT_FILE, V2_TRAIT_SHA)


def digest(file):
    with file.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def run():
    main = Path(os.environ.get('ZHIXUN_HR_DATA_DIR', root / 'data')) / 'engine/hr-data.duckdb'
    extra = main.with_name(V2_DEMO_FILE)
    reports = main.with_name(V2_TRAIT_FILE)
    original = digest(main)
    assert original in V2_GRADED_SOURCES
    before = digest(extra)
    with duckdb.connect(str(main), read_only=True, config={'enable_external_access': False}) as db:
        demo = {r[0] for r in db.execute('SELECT 记录号 FROM E11 e ANTI JOIN R01 r ON r.员工=e.记录号').fetchall()}
        local = {r[0] for r in db.execute('SELECT 员工 FROM R01').fetchall()}
        assert len(demo) == 777 and len(local) == 337 and not demo.intersection(local)
        with duckdb.connect(str(extra), read_only=True, config={'enable_external_access': False}) as supplement:
            assert supplement.execute('SHOW TABLES').fetchall() == [('E44',)]
            data = supplement.execute('SELECT 员工,外向性,宜人性,尽责性,情绪稳定性,开放性 FROM E44').fetchall()
            assert len(data) == len(demo) and {r[0] for r in data} == demo
            assert all(1 <= n <= 5 for r in data for n in r[1:])
            assert len(set(r[1:] for r in data)) > 700
        if os.environ.get('HR_VERIFY_LEADER') == '1':
            assert digest(reports) == V2_TRAIT_SHA
            with duckdb.connect(str(reports), read_only=True, config={'enable_external_access': False}) as details:
                assert details.execute('SHOW TABLES').fetchall() == [('E45',)]
                scores = details.execute('SELECT 员工,指标,得分,等级,释义 FROM E45').fetchall()
                assert {r[0] for r in scores} == demo and len(scores) == 7770
                assert len({(r[0],r[1]) for r in scores}) == 7770
                assert all(1 <= r[2] <= 9 and r[3] in ('优势','中等','待发展') and r[4] for r in scores)
            assert not v2_demo_measurement(main, 'wrong', sorted(demo)[0], traits=True)
            assert not v2_demo_measurement(main, original[:32], sorted(local)[0], traits=True)
            print('PASS E45 · 777 reports, 10 items each, 337 protected records excluded')
        for staff in (sorted(demo)[0], sorted(demo)[-1], sorted(local)[0]):
            with db.cursor() as cur:
                result = v2_read(cur, {'employee': staff})
            tables = result['profile']['sections'][3]['tables']
            assert sum(t['title'] == '五因素性格测评' for t in tables) == int(staff in demo)
        assert not v2_demo_factors(main, 'wrong', sorted(demo)[0])
        assert not v2_demo_factors(main, original[:32], sorted(local)[0])
        with tempfile.TemporaryDirectory() as folder:
            fake = Path(folder) / main.name
            assert not v2_demo_factors(fake, original[:32], sorted(demo)[0])
            assert not v2_demo_measurement(fake, original[:32], sorted(demo)[0], traits=True)
            fake.with_name(V2_TRAIT_FILE).write_bytes(b'incomplete')
            assert not v2_demo_measurement(fake, original[:32], sorted(demo)[0], traits=True)
            fake.with_name(V2_DEMO_FILE).write_bytes(b'incomplete')
            assert not v2_demo_factors(fake, original[:32], sorted(demo)[0])
    assert digest(main) == original and digest(extra) == before
    print('PASS E44 · 777 synthetic records, 337 protected records, isolated reads, missing and damaged file')


if __name__ == '__main__':
    run()
