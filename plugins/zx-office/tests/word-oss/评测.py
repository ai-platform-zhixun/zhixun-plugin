"""旧命令入口。新项目请直接使用 tests/word/evaluator/评测.py。"""
from pathlib import Path
import runpy
import sys

if __name__ == "__main__":
    tools = Path(__file__).resolve().parents[1] / "word" / "evaluator"
    sys.path.insert(0, str(tools))
    runpy.run_path(str(tools / "评测.py"), run_name="__main__")
