"""Build local simulated scale means without modifying the roster."""
import hashlib
import random
import sys
import tempfile
from pathlib import Path

import duckdb

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / 'runtime'))
from portrait_v2 import V2_GRADED_SOURCES, V2_DEMO_FILE, V2_DEMO_SHA

ENGINE = root / 'data/engine'
TARGET = ENGINE / V2_DEMO_FILE
CONFIG = {'enable_external_access': False, 'threads': 1}


def digest(file: Path) -> str:
    with file.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def build() -> None:
    source = ENGINE / 'hr-data.duckdb'
    if source.is_symlink() or digest(source) not in V2_GRADED_SOURCES or Path(str(source)+'.wal').exists():
        raise ValueError('Expected the approved, closed grade snapshot')
    with duckdb.connect(str(source), read_only=True, config=CONFIG) as db:
        keys = db.execute('''SELECT e.记录号 FROM E11 e ANTI JOIN R01 r ON r.员工=e.记录号
                             WHERE e.在册状态='在册' ORDER BY e.记录号''').fetchall()
    if len(keys) != 777 or len(set(keys)) != 777:
        raise ValueError('Unexpected synthetic cohort')
    # Fixed demo draw, independent of personal fields, job, ratings and survey answers.
    rng = random.Random(20261229)
    values = [(key, *(round(rng.triangular(1.3, 4.9, 3.2), 1) for _ in range(5))) for key, in keys]
    with tempfile.TemporaryDirectory(dir=ENGINE, prefix='bf5-') as temporary:
        candidate = Path(temporary) / TARGET.name
        with duckdb.connect(str(candidate), config=CONFIG) as demo:
            demo.execute('''CREATE TABLE E44 (
                员工 VARCHAR PRIMARY KEY, 测评日 DATE, 版本 VARCHAR, 来源 VARCHAR, 发布状态 VARCHAR,
                外向性 DECIMAL(2,1), 宜人性 DECIMAL(2,1), 尽责性 DECIMAL(2,1),
                情绪稳定性 DECIMAL(2,1), 开放性 DECIMAL(2,1))''')
            demo.execute('BEGIN')
            demo.executemany("""INSERT INTO E44 VALUES (?,DATE '2026-11-25','BF5-D1',
                             '模拟自评','演示可见',?,?,?,?,?)""", values)
            demo.execute('COMMIT')
        query = 'SELECT * FROM E44 ORDER BY 员工'
        with duckdb.connect(str(candidate), read_only=True, config=CONFIG) as demo:
            check = demo.execute(query).fetchall()
            if len(check) != 777 or not all(1 <= n <= 5 for row in check for n in row[-5:]):
                raise ValueError('Invalid factor results')
        if digest(candidate) != V2_DEMO_SHA:
            raise RuntimeError('Unexpected demo build. Verify the approved local Python and DuckDB versions.')
        if TARGET.is_symlink() or Path(str(TARGET)+'.wal').exists():
            raise ValueError('Unsafe publication target')
        if TARGET.exists():
            if digest(TARGET) != V2_DEMO_SHA:
                raise FileExistsError('Existing results differ. No files changed.')
        else:
            TARGET.hardlink_to(candidate)
        print('E44', len(check), 'sha256', digest(TARGET), 'build', digest(candidate))


if __name__ == '__main__':
    build()
