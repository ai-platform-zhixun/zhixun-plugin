"""Create isolated, fictional workplace reports for the approved demo cohort."""
import hashlib
import random
import sys
import tempfile
from pathlib import Path

import duckdb

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'runtime'))
from portrait_v2 import V2_GRADED_SOURCES, V2_TRAIT_FILE, V2_TRAIT_SHA

ENGINE = ROOT / 'data/engine'
CONFIG = {'enable_external_access': False, 'threads': 1}
# These are original example observations, independent of the roster and of E44.
ITEMS = [
    ('责任感', '勇于担当，遇到意外也愿意把承诺兑现。', '能按约定承担职责，责任不明确时会先征询意见。', '职责交叉时，较少主动承担结果。'),
    ('自信', '能独立作出判断，也愿意公开说明自己的立场。', '在熟悉的领域能坚持自己的判断。', '面对质疑时容易低估自己的判断。'),
    ('自觉自律', '能够自我约束，长期目标也能按计划坚持。', '有清晰的目标和节奏时能维持自我管理。', '缺少外部约束时，较难保持稳定的工作节奏。'),
    ('积极主动', '愿意主动发现机会，率先尝试改进。', '在方向明确时愿意采取行动。', '面对新机会时较多等待明确安排。'),
    ('坚韧不拔', '遇到阻力时，能调整做法并持续投入。', '一般困难下能够坚持，较大挫折后需要时间恢复。', '连续受挫后，容易提前放弃原先的目标。'),
    ('合作精神', '愿意分享经验，兼顾他人的目标和集体利益。', '在目标明确时能配合同伴。', '独立工作偏好较强，主动寻求协作较少。'),
    ('沟通意识', '习惯主动了解不同立场，并及时交流重要变化。', '愿意回应他人，也会在必要时主动沟通。', '容易默认别人已了解背景，主动说明较少。'),
    ('严谨细致', '能察觉细节差异，习惯检查判断依据。', '重视关键细节，常规事项会按经验处理。', '更关注大方向，容易遗漏细节。'),
    ('创新精神', '乐于挑战惯常做法，愿意尝试不同思路。', '能接受新方法，通常会先确认其可行性。', '面对陌生问题时，倾向继续沿用原有方法。'),
    ('内归因', '习惯从自身选择和行动中寻找改进机会。', '能同时考虑个人行动与外部环境的影响。', '面对挫折时，较少回顾自身可改变的部分。'),
]


def digest(path: Path) -> str:
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def build() -> None:
    source, target = ENGINE / 'hr-data.duckdb', ENGINE / V2_TRAIT_FILE
    if source.is_symlink() or digest(source) not in V2_GRADED_SOURCES or Path(str(source)+'.wal').exists():
        raise ValueError('Expected an approved, closed snapshot')
    with duckdb.connect(str(source), read_only=True, config=CONFIG) as db:
        keys = db.execute("""SELECT e.记录号 FROM E11 e ANTI JOIN R01 r ON r.员工=e.记录号
                             WHERE e.在册状态='在册' ORDER BY e.记录号""").fetchall()
    if len(keys) != 777 or len(set(keys)) != 777:
        raise ValueError('Unexpected synthetic cohort')
    rng = random.Random(20261230)
    values = []
    for key, in keys:
        # Draw example grades first. This is not a scoring key or a psychometric norm.
        strong, developing = rng.choice([1, 2, 2, 3, 4]), rng.choice([0, 1, 1, 2, 3])
        grades = [0]*strong + [2]*developing + [1]*(10-strong-developing)
        rng.shuffle(grades)
        for order, ((indicator, *text), grade) in enumerate(zip(ITEMS, grades, strict=True)):
            score = rng.choice(((7, 8, 9), (4, 5, 6), (1, 2, 3))[grade])
            values.append((key, order, indicator, score, ('优势','中等','待发展')[grade], text[grade]))
    with tempfile.TemporaryDirectory(dir=ENGINE, prefix='trait-report-') as folder:
        candidate = Path(folder) / target.name
        with duckdb.connect(str(candidate), config=CONFIG) as db:
            db.execute("""CREATE TABLE E45 (员工 VARCHAR, 顺序 INTEGER, 测评日 DATE, 版本 VARCHAR,
                          发布状态 VARCHAR, 指标 VARCHAR, 得分 INTEGER, 等级 VARCHAR, 释义 VARCHAR,
                          PRIMARY KEY (员工, 指标))""")
            db.execute('BEGIN')
            db.executemany("""INSERT INTO E45 VALUES (?,?,DATE '2026-11-25','WORK10-D1',
                            '演示可见',?,?,?,?)""", values)
            db.execute('COMMIT')
        with duckdb.connect(str(candidate), read_only=True, config=CONFIG) as db:
            if db.execute('SELECT 员工,顺序,指标,得分,等级,释义 FROM E45 ORDER BY 员工,顺序').fetchall() != values:
                raise ValueError('Unexpected report contents')
        print('E45', len(values), digest(candidate))
        if digest(candidate) != V2_TRAIT_SHA:
            raise ValueError('Unapproved demo build')
        if target.is_symlink() or Path(str(target)+'.wal').exists():
            raise ValueError('Unsafe publication target')
        if not target.exists():
            target.hardlink_to(candidate)
        if digest(target) != V2_TRAIT_SHA:
            raise FileExistsError('Different report already exists, no changes made')


if __name__ == '__main__':
    build()
