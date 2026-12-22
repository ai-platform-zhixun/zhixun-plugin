"""仅供旧的开源准入专项回归命令调用。"""
from pathlib import Path
import runpy

if __name__ == "__main__":
    test = Path(__file__).resolve().parents[1] / "word" / "templates" / "open-source-review" / "测试.py"
    runpy.run_path(str(test), run_name="__main__")
