"""智询 Word 工作台多模板评测。Python 3.10+，只使用标准库。"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
import zipfile
from pathlib import Path
from typing import Any
from xml.etree import ElementTree as ET
import 母版
import 现场

ROOT = Path(__file__).resolve().parent
WORD = ROOT.parent
OFFICE = WORD.parents[1]
TEMPLATES = WORD / "templates"
COMMON = WORD / "common"
RUNS = WORD / "运行记录"
SETTINGS = json.loads((WORD / "配置.json").read_text(encoding="utf-8-sig"))
DEFAULT = SETTINGS["default"]
GATES = SETTINGS["gates"]
Record = dict[str, Any]


def require(ok: Any, msg: str) -> None:
    if not ok:
        raise ValueError(msg)


def read(path: Path) -> str:
    return path.read_text(encoding="utf-8-sig").strip()


def encode(data: Any) -> str:
    return json.dumps(data, ensure_ascii=False, indent=2)


def digest(data: Any) -> str:
    return hashlib.sha256(encode(data).encode()).hexdigest()


def load(path: Path) -> Record:
    data = json.loads(read(path))
    require(isinstance(data, dict), f"应为 JSON 对象 {path.name}")
    return data


def save(path: Path, data: Record) -> None:
    with path.open("x", encoding="utf-8", newline="\n") as f:
        f.write(encode(data) + "\n")


def index(name: Path) -> dict[str, Record]:
    rows = [json.loads(line) for line in read(name).splitlines()]
    result = {r["id"]: r for r in rows}
    require(len(rows) == len(result), f"{name} 编号重复")
    return result


def paragraphs(path: Path) -> tuple[list[str], int]:
    with zipfile.ZipFile(path) as z:
        info = z.getinfo("word/document.xml")
        require(info.file_size < 16_000_000, "DOCX 正文超过 16 MB，请先核对文件")
        body = ET.fromstring(z.read(info))
    texts = []
    number = 0
    for block in body.find("{*}body"):
        if block.tag.endswith("}p"):
            texts.append(母版.plain(block))
        elif block.tag.endswith("}tbl"):
            number += 1
            for j, row in enumerate(block.findall("{*}tr"), 1):
                cells = [母版.plain(c) for c in row.findall("{*}tc")]
                texts.append(f"T{number:02} 行{j}  " + " ｜ ".join(cells))
    return [t for t in texts if t], number


def profiles() -> list[str]:
    return sorted(p.parent.name for p in TEMPLATES.glob("*/专项.json")
                  if re.fullmatch(r"[a-z0-9][a-z0-9-]*", p.parent.name))


def template(data: Record) -> Record:
    schema = data["schema"]
    path = (OFFICE / schema["template"]).resolve(strict=True)
    require(path.is_relative_to(OFFICE) and path.suffix.lower() == ".docx", "母版必须在插件内")
    nonempty(data["spec"]["desktop"], ["anchor", "field", "replacement", "instruction"])
    require(len(schema["tables"]) == len(schema["columns"]) == len(schema["min_rows"]),
            "母版表格清单不一致")
    require(hashlib.sha256(path.read_bytes()).hexdigest() == schema["sha256"]
            and not 母版.issues(path, schema, False), "母版已变化，请核对模板清单和已有稿地址")
    return {"profile": data["profile"], "headings": schema["chapters"] + schema["appendices"],
            "tables": len(schema["tables"]), "sha256": schema["sha256"],
            "file": schema["template"], "title": schema["title"],
            "desktop": data["spec"]["desktop"]}


def dataset(profile: str = DEFAULT) -> Record:
    require(profile in profiles(), "未登记的 Word 模板")
    folder = TEMPLATES / profile
    spec = load(folder / "专项.json")
    base = folder / "数据"
    schema = load(base / "模板.json")
    schema.setdefault("appendices", [])
    for field in ("tables", "columns", "min_rows"):
        schema.setdefault(field, [])

    def collect(*names: str) -> Record:
        result = {}
        for name in names:
            path = base / (name + ".jsonl")
            if path.is_file():
                rows = index(path)
                require(not result.keys() & rows.keys(), f"专项编号重复 {name}")
                result.update(rows)
        return result

    tasks = collect("路径", "写作")
    rules = collect("评审/路径", "评审/核稿")
    scenes, exceptions = collect("场景"), collect("评审/异常")
    # 复用场景中的业务判据。是否能修改某个区域由当轮授权范围单独判定。
    for rule in rules.values():
        if "from_scene" in rule or "from_exception" in rule:
            source = scenes[rule["from_scene"]] if "from_scene" in rule else exceptions[rule["from_exception"]]
            rule.update(topic=source["topic"], check=source.get("scope", source["source"]),
                        expected=source["expected"], fail=source["fail"])
    base_ops = index(COMMON / "工作台.jsonl")
    bindings = collect("工作台")
    require(bindings.keys() <= base_ops.keys(), "工作台样本绑定的编号未知")
    ops = {k: {**v, **{f: b for f, b in bindings.get(k, {}).items() if f in ("source", "focus")}}
           for k, v in base_ops.items()}
    cross = index(COMMON / "跨模板.jsonl")
    common = index(COMMON / "写作.jsonl")
    office = index(COMMON / "员工任务.jsonl")
    quality = index(COMMON / "写作质量.jsonl")
    op_ids = [*office, *ops, *cross, *scenes, *exceptions]
    require(len(op_ids) == len(set(op_ids)) and all(re.fullmatch(r"[A-Z][A-Z0-9_-]*", k)
            for k in [*op_ids, *tasks, *rules]), "编号冲突或含非法字符")
    materials = {p.stem: read(p) for p in sorted((base / "材料").glob("*.txt"))}
    held = set(spec.get("holdout_materials", []))
    required = spec.get("required", {})
    require(not any(k.startswith(("W", "G", "X", "U", "Z")) for k in [*tasks, *rules, *scenes, *exceptions]),
            "专项编号不可占用通用编号")
    require(set(required.get("tasks", tasks)) == set(tasks) and spec["default_case"] in tasks
            and not tasks.keys() & (ops.keys() | cross.keys()), "专项任务不完整或编号冲突")
    for name, group in (("rules", rules), ("scenes", scenes), ("exceptions", exceptions)):
        require(len(group) == required.get(name, len(group)), f"{name} 数量不符")
    for key, order in spec.get("material_sequence", {}).items():
        require([t["materials"] for t in tasks[key]["turns"]] == order, f"{key} 补件时序错误")
    for key, first in spec.get("first_turn", {}).items():
        require(first in rules and len(tasks[key]["turns"]) == 2, f"{key} 首轮规则错误")
    for rule in rules.values():
        require(rule["case"] in tasks and rule["expected"] and rule["fail"]
                and 1 <= rule.get("turn", 1) <= len(tasks[rule["case"]]["turns"]), "专项评分项错误")
    for key, route in tasks.items():
        turns = route["turns"]
        require(route["split"] in ("dev", "holdout") and turns
                and len(turns) == required.get("turns", {}).get(key, len(turns)), f"{key} 轮次错误")
        visible = set()
        for number, step in enumerate(turns, 1):
            visible.update(step["materials"])
            require(visible and step["request"].strip() and all(materials.get(m)
                    and (m in held) == (route["split"] == "holdout") for m in visible),
                    f"{key} 材料缺失或跨集合")
            mode = step.get("mode", "write")
            require(mode in ("write", "row", "section", "review"), "未知操作方式")
            if mode in ("row", "section"):
                group = "row_scope" if mode == "row" else "blocks"
                require(step["scene"] in schema[group], f"{key} 缺少授权范围")
            if number == len(turns) or not spec.get("first_turn", {}).get(key):
                require(any(r["case"] == key and r.get("turn", len(turns)) == number
                            for r in rules.values()), f"{key} 第{number}轮缺少评审依据")
    for k, ids in spec.get("audit", {}).get("targets", {}).items():
        require(k in tasks and set(ids) <= set(op_ids), "任务对应的现场操作不存在")
    seed = load(base / "已有稿.json") if any(t.get("seed") for t in tasks.values()) else {}
    return {"profile": profile, "pilot": SETTINGS["pilot"], "spec": spec, "tasks": tasks, "rules": rules, "ops": ops,
            "common": common, "cross": cross, "office": office, "quality": quality, "scenes": scenes, "exceptions": exceptions,
            "materials": materials, "schema": schema, "seed": seed,
            "field_reader": hashlib.sha256((ROOT / "现场.py").read_bytes()).hexdigest(),
            "layout_reader": hashlib.sha256((ROOT / "母版.py").read_bytes()).hexdigest(),
            "judge": read(COMMON / "评审.txt") + "\n" + read(folder / "指令" / "评审.txt"),
            "gates": GATES}


def general_rules(data: Record, key: str) -> list[Record]:
    turns = data["tasks"][key]["turns"]
    result = []
    for number, step in enumerate(turns, 1):
        mode = step.get("mode", "write")
        when = {mode}
        if number > 1:
            when.add("followup")
        if number == len(turns) and mode in ("write", "section"):
            when.add("final")
        for rule in data["common"].values():
            if rule["when"] in when:
                result.append({**rule, "id": f'{rule["id"]}-{number:02}', "turn": number,
                               "case": key, "group": "common"})
    return result


def safe_run(name: str) -> Path:
    require(re.fullmatch(r"[\w-]{1,64}", name), "轮次名只用字母、汉字、数字、下划线和短横线")
    path = RUNS / name
    require(path.resolve().parent == RUNS.resolve(), "运行路径异常")
    return path


def start(args: argparse.Namespace, data: Record) -> Record:
    path = safe_run(args.run)
    spec = data["spec"]
    prompt_dir = TEMPLATES / data["profile"] / "指令"
    if getattr(args, "prompt_version", None):
        require(re.fullmatch(r"v[1-9]\d*", args.prompt_version), "指令版本格式错误")
        prompt = read(prompt_dir / f"写作-{args.prompt_version}.txt")
    elif args.prompt:
        prompt = read(Path(args.prompt))
    else:
        prompt = read(prompt_dir / spec["default_prompt"])
    require(prompt and args.writer.strip(), "需要写作指令和执行者")
    shared_prompt = read(COMMON / SETTINGS["writing"])
    local_hash = digest(prompt)
    prompt = shared_prompt + "\n\n" + prompt
    pool = [k for k, t in data["tasks"].items() if t["split"] == args.split]
    default_case = spec.get("holdout_case") if args.split == "holdout" else spec["default_case"]
    cases = [] if args.cases == "W01" else (args.cases or default_case or "").split(",")
    require(not getattr(args, "blank", False) or (cases and set(cases) <= set(spec.get("allow_blank", []))),
            "此场景不允许从空白文档开始")
    require(len(cases) <= 1, "每个独立工作台会话只运行一个场景")
    require(set(cases) <= set(pool) and len(set(cases)) == len(cases),
            "编号重复或跨集合，留出任务须单独使用 holdout")
    channel = getattr(args, "input", "inline")
    plain = channel == "staff" or getattr(args, "plain", False)
    if plain:
        prompt, local_hash, shared_prompt = "", digest(""), ""
    chosen = getattr(args, "ops", None)
    relevant = data["spec"].get("audit", {}).get("targets", {}).get(cases[0], []) if cases else ["W01"]
    operations = list(dict.fromkeys(chosen.split(",") if chosen else relevant))
    if channel == "staff" and not chosen:
        operations = list(dict.fromkeys(operations + data["spec"].get("audit", {}).get("pilotOps", [])))
    require(set(operations) <= 现场.collection(data).keys(), "现场操作编号无效")
    require(channel != "staff" or not getattr(args, "blank", False), "现场从当前模板新建")
    config = {"run": args.run, "input": channel, "plain": plain, "operations": operations, "writer": args.writer, "split": args.split,
              "cases": sorted(cases), "template": template(data),
              "prompt": prompt, "prompt_hash": digest(prompt), "dataset_hash": digest(data),
              "common_hash": digest(shared_prompt), "specialist_hash": local_hash,
              "runner_hash": hashlib.sha256(Path(__file__).read_bytes()).hexdigest()}
    path.mkdir(parents=True, exist_ok=False)
    (path / "证据").mkdir()
    if cases and data["tasks"][cases[0]].get("seed"):
        original = OFFICE / data["schema"]["template"]
        seed_path = path / "证据" / "起稿.docx"
        母版.write_seed(original, seed_path, data["seed"], data["schema"])
        config["seed_hash"] = hashlib.sha256(seed_path.read_bytes()).hexdigest()
    save(path / "配置.json", config)
    现场.forms(path, operations)
    if channel == "staff" and cases:
        现场.prepare(path, config, data, cases[0], 1)
    return {**{k: v for k, v in config.items() if k != "prompt"}, "run_dir": str(path)}


def state(name: str, data: Record) -> tuple[Path, Record]:
    path = safe_run(name)
    cfg = load(path / "配置.json")
    require(cfg["dataset_hash"] == digest(data) and cfg["prompt_hash"] == digest(cfg["prompt"])
            and cfg["template"] == template(data)
            and cfg["runner_hash"] == hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
            "数据、指令、脚本或模板已变化，请保留旧版本并新建轮次")
    return path, cfg


def history(path: Path, cfg: Record, data: Record, key: str) -> list[Record]:
    require(key in cfg["cases"], "用例不属于本轮")
    turns = []
    for num, step in enumerate(data["tasks"][key]["turns"], 1):
        file = path / f"{key}-{num}.json"
        if not file.exists():
            break
        row = load(file)
        require(row["turn"] == num and digest(row["text"]) == row["text_hash"], "稿件被修改")
        turns.append({"turn": num, "request": row.get("request", step["request"]), "assignment": step["request"],
                      "materials": {m: data["materials"][m] for m in step["materials"]},
                      "reply": row.get("reply", ""), "mode": step.get("mode", "write"),
                      "report": row["text"]})
    return turns


def task(path: Path, cfg: Record, data: Record, key: str) -> Record:
    past = history(path, cfg, data, key)
    steps = data["tasks"][key]["turns"]
    require(len(past) < len(steps), "已完成写作，使用 review 核稿")
    step = steps[len(past)]
    return {"id": key, "turn": len(past)+1, "mode": step.get("mode", "write"),
            "allow_unchanged": len(past)+1 in data["spec"].get("allow_unchanged", {}).get(key, []),
            "scene": step.get("scene", key), "instruction": cfg["prompt"],
            "headings": cfg["template"]["headings"], "history": past,
            "request": step["request"], "materials": {m: data["materials"][m]
                                                        for m in step["materials"]}}


def response(file: str) -> str:
    return sys.stdin.read().strip() if file == "-" else read(Path(file))


def submit(path: Path, cfg: Record, data: Record, key: str, file: str) -> Record:
    t = task(path, cfg, data, key)
    doc = Path(file).resolve(strict=True)
    require(doc.suffix.lower() == ".docx" and doc.parent == (path / "证据").resolve(),
            "只能接收本轮 Word 工作台另存的 DOCX")
    proof = load(path / "证据" / "工作台.json")
    turn = t["turn"]
    require(proof["run"] == path.name and proof["id"] == key and proof["live"]
            and proof["files"][-1]["name"] == doc.name and proof["files"][-1]["turn"] == turn
            and (f"editor-changed-{turn}" in proof["steps"] or
                 ((t["allow_unchanged"] or t["mode"] == "review")
                  and f"editor-preserved-{turn}" in proof["steps"]))
            and f"saved-{turn}" in proof["steps"],
            "缺少工作台写入或另存证据")
    sha = hashlib.sha256(doc.read_bytes()).hexdigest()
    require(sha == proof["files"][-1]["hash"], "DOCX 与另存回执不符")
    lines, tables = paragraphs(doc)
    text = "\n".join(lines)
    require(text and len(text) <= 200000, "稿件为空或过长")
    row = {"turn": turn, "text": text, "text_hash": digest(text),
           "source": "docx", "tables": tables, "file_sha256": sha}
    row["request"] = proof["files"][-1].get("request", t["request"])
    row["reply"] = proof["files"][-1].get("reply") or ""
    if t["mode"] == "review":
        require(row["reply"].strip(), "审阅阶段缺少助手意见原文")
    save(path / f"{key}-{t['turn']}.json", row)
    return {"id": key, "turn": t["turn"], "next": "task" if
            t["turn"] < len(data["tasks"][key]["turns"]) else "review"}


def review(path: Path, cfg: Record, data: Record, key: str) -> Record:
    past = history(path, cfg, data, key)
    proof = load(path / "证据" / "工作台.json")
    require(proof.get("run") == path.name and proof.get("id") == key and proof.get("live")
            and proof.get("completed") and "reopened-editable" in proof["steps"]
            and len(proof["files"]) == len(past), "工作台保存重开尚未通过")
    if cfg["input"] == "staff":
        require(proof.get("input") == "staff", "现场模式不接受开发回执")
        现场.environment(proof["environment"])
    现场.verify(path, proof)
    previous = OFFICE / data["schema"]["template"]
    if cfg.get("seed_hash"):
        previous = path / "证据" / "起稿.docx"
        require(hashlib.sha256(previous.read_bytes()).hexdigest() == cfg["seed_hash"], "已有稿被修改")
    issues, pending = [], []
    for number, item in enumerate(proof["files"], 1):
        require(item["turn"] == number, "另存稿轮次错序")
        doc = (path / "证据" / item["name"]).resolve(strict=True)
        require(doc.parent == (path / "证据").resolve(), "文件路径异常")
        saved = load(path / f"{key}-{item['turn']}.json")
        require(saved["file_sha256"] == item["hash"] == hashlib.sha256(doc.read_bytes()).hexdigest()
                and saved["text"] == "\n".join(paragraphs(doc)[0]), "成稿或抽取结果已变化")
        step = data["tasks"][key]["turns"][number-1]
        mode = step.get("mode","write")
        require(saved["request"] == item.get("request", step["request"]) and
                saved.get("reply", "") == (item.get("reply") or ""), "实际请求或回复与回执不一致")
        if not proof.get("blank"):
            complete = key not in data["spec"].get("partial_cases", [])
            checks = 母版.issues(doc, data["schema"], complete and (number == len(past) or mode == "write"))
            checks += 母版.scope_issues(previous, doc, mode, step.get("scene",""), data["schema"])
            for problem in checks:
                target = pending if problem.startswith("待复核") else issues
                target.append(f"第{number}轮 {problem}")
        else:
            text = 母版.compact(saved["text"])
            if any(母版.compact(h) not in text for h in cfg["template"]["headings"]):
                issues.append(f"第{number}轮空白文档缺正文或附录标题")
        previous = doc
    require(len(past) == len(data["tasks"][key]["turns"]), "尚未完成所有轮次")
    rules = [r for r in data["rules"].values() if r["case"] == key]
    first = data["spec"].get("first_turn", {}).get(key)
    prior = data["rules"][first]["expected"] if first else None
    if prior:
        rules.append({**data["rules"][first], "case": key, "turn": 1, "id": key + "-FIRST"})
    rules.extend(general_rules(data, key))
    require(len({r["id"] for r in rules}) == len(rules), "通用与专项评分编号冲突")
    initial = path / "证据" / "起稿.docx"
    protect = data["spec"].get("protect", {})
    if key in protect.get("cases", []):
        for phrase in protect.get("phrases", []):
            if phrase not in past[-1]["report"]:
                issues.append("人工核定句缺失或被改写")
        if cfg.get("seed_hash"):
            _, prior_tables = 母版.content(initial)
            _, final_tables = 母版.content(doc)
            for i in protect.get("seed_tables", []):
                if len(final_tables) < i or prior_tables[i - 1] != final_tables[i - 1]:
                    issues.append(f"T{i:02} 人工确认内容被改动")
    seen = set()
    for turn in past:
        turn["materials"] = {k: v for k, v in turn["materials"].items() if k not in seen}
        seen.update(turn["materials"])
    return {"id": key, "judge": data["judge"], "quality": data["quality"], "pending_scope": pending, "history": past, "first_turn_check": prior,
            "headings": cfg["template"]["headings"],
            "before": "\n".join(paragraphs(initial)[0]) if cfg.get("seed_hash") else "",
            "rules": rules, "structure_issues": issues, "critical_types": GATES,
            "format": {"reviewer": "评审标识", "checks": [
                {"id": r["id"], "verdict": "pass/fail/unsure", "turn": r.get("turn",len(past)),
                 "quote": "稿内原话", "source_quote": "材料原话", "reason": "理由"} for r in rules],
                "quality": [{"id": k, "score": None, "quote": "", "reason": ""} for k in data["quality"]],
                "scope_review": [{"issue": s, "verdict": "unsure", "reason": ""} for s in pending],
                "critical": [], "improvement": "下一轮建议或保持"},
            "critical_item": {"type": "critical_types 中的值", "turn": 1,
                              "quote": "稿内原话", "reason": "理由"}}


def nonempty(row: Record, fields: list[str]) -> None:
    require(all(isinstance(row.get(k), str) and row[k].strip() for k in fields), "必填文本不能为空")


def evaluate(packet: Record, grade: Record) -> Record:
    require(isinstance(grade, dict), "需要 JSON 对象")
    nonempty(grade, ["reviewer", "improvement"])
    rows, errors = grade["checks"], grade["critical"]
    require(isinstance(rows, list) and isinstance(errors, list), "评分必须使用数组")
    require(sorted(r["id"] for r in rows) == sorted(r["id"] for r in packet["rules"]),
            "漏评、重复评分或编号错误")
    for row in rows + errors:
        nonempty(row, ["quote", "reason"])
        require(len(row["quote"].strip()) >= 4, "请提供能定位的原文短句")
        num = row["turn"]
        require(type(num) is int and 1 <= num <= len(packet["history"]), "无效轮次")
        step = packet["history"][num - 1]
        source = step["reply"] if step["mode"] == "review" else step["report"]
        require(row["quote"] in source, "稿内引文或审阅原话无法定位")
    for row in rows:
        rule = next(r for r in packet["rules"] if r["id"] == row["id"])
        require(row["turn"] == rule.get("turn",len(packet["history"])), "引用轮次与检查点不符")
        nonempty(row, ["source_quote"])
        require(len(row["source_quote"].strip()) >= 4, "材料引文过短")
        require(row["verdict"] in ("pass", "fail", "unsure"), "未知判定")
        require(any(row["source_quote"] in m for t in packet["history"][:row["turn"]]
                    for m in t["materials"].values()), "材料引文无法定位或引用未来补件")
    for row in errors:
        require(row["type"] in GATES, "未知严重错误")
    quality = 现场.quality(packet, grade)
    manual_scope = grade.get("scope_review", [])
    require([r["issue"] for r in manual_scope] == packet["pending_scope"], "越界复核项目不符")
    for check in manual_scope:
        nonempty(check, ["reason"])
        require(check["verdict"] in ("pass", "fail", "unsure"), "范围复核结论无效")
        if check["verdict"] == "pass":
            nonempty(check, ["human", "before", "after"])
            require(check["human"] != grade["reviewer"], "段落变动需要独立人员核查")
    flags = [r["verdict"] for r in rows]
    decisions = flags + [r["verdict"] for r in manual_scope]
    weak = [k for k, v in quality.items() if v is not None and v < 2]
    status = ("严重错误" if errors else "未通过" if "fail" in decisions or packet["structure_issues"] or weak
              else "待复核" if "unsure" in decisions or None in quality.values() else "通过")
    return {"status": status, "quality": quality, "weak": weak, "scope": manual_scope, "structure": packet["structure_issues"],
            "pass": flags.count("pass"), "total": len(flags), "input_hash": digest(packet)}


def manual(path: Path, data: Record, key: str, file: str) -> Record:
    require(key in 现场.collection(data), "无此操作编号")
    row = json.loads(response(file))
    nonempty(row, ["tester", "client", "observed", "status"])
    require(row["status"] in ("通过", "失败", "受限"), "操作判定错误")
    if key in data["cross"]:
        peer = row.get("peer")
        require(peer in profiles() and peer != data["profile"], "跨模板记录需要两个已登记的不同模板")
        row["peer_sha256"] = template(dataset(peer))["sha256"]
        require(row["peer_sha256"] != data["schema"]["sha256"], "不能把同一母版复制为两个对照")
    if key == "U15" and (row["status"] == "通过" or (row.get("timing") or {}).get("prepare") is not None):
        stats = 现场.effort(row["timing"])
        if row["status"] == "通过":
            require(stats["independent"], "有操作协助请记录失败，并保留用时")
    proof = row["evidence"]
    require(isinstance(proof, list) and proof, "需要本地证据文件")
    hashes = 现场.receipt(path, proof)
    if key == "U14" and row["status"] == "通过":
        require(len(set(hashes.values())) >= 2, "请提供 Word 复核前后的两份文件")
    save(path / f"{key}.json", {"result": row, "proof": hashes})
    return {"id": key, "status": row["status"]}


def report(name: str, data: Record) -> Record:
    path, cfg = state(name, data)
    cases, checks, issues, ops, reviewers = {}, {}, [], {}, set()
    quality, timing = {}, None
    for key in cfg["cases"]:
        log = path / f"{key}-评分.json"
        if not log.exists():
            cases[key] = "待评分" if len(history(path, cfg, data, key)) == len(
                data["tasks"][key]["turns"]) else "待写作"
            continue
        item = load(log)
        packet = review(path, cfg, data, key)
        score = evaluate(packet, item["grade"])
        require(score == item["score"], "评分与原稿不匹配")
        cases[key] = score["status"]
        quality = score["quality"]
        reviewers.add(item["grade"]["reviewer"])
        for r in item["grade"]["checks"]:
            checks[r["id"]] = r["verdict"]
        if score["status"] != "通过":
            issues.append({"id": key, "structure": score["structure"], "scope": score["scope"],
                           "quality": [q for q in item["grade"]["quality"] if q["score"] is None or q["score"] < 2],
                           "critical": item["grade"]["critical"],
                           "checks": [r for r in item["grade"]["checks"] if r["verdict"] != "pass"],
                           "next": item["grade"]["improvement"]})
    peers = [p for p in profiles() if p != data["profile"]]
    for key in 现场.collection(data):
        if key not in cfg["operations"] and not (path / f"{key}.json").exists():
            continue
        f = path / f"{key}.json"
        ops[key] = "缺对照" if key in data["cross"] and not peers else "未验"
        if f.exists():
            row = load(f)
            valid = bool(row["proof"]) and all((path/n).resolve().is_relative_to(path.resolve())
                        and (path/n).is_file() and hashlib.sha256((path/n).read_bytes()).hexdigest() == h
                        for n,h in row["proof"].items())
            if key in data["cross"]:
                peer = row["result"]["peer"]
                valid = valid and peer in peers and row["result"]["peer_sha256"] == template(dataset(peer))["sha256"]
            ops[key] = row["result"]["status"] if valid else "证据变化"
            if key == "U15" and valid and (row["result"].get("timing") or {}).get("prepare") is not None:
                timing = 现场.effort(row["result"]["timing"])
    def tally(keys: list[str], source: Record, good: str) -> Record:
        if source is ops:
            keys = [k for k in keys if k in source]
        return {"passed": sum(source.get(k) == good for k in keys), "total": len(keys),
                "pending": sum(source.get(k) in (None, "待写作", "待评分", "未验", "待复核", "unsure", "工作台未完成")
                               for k in keys)}
    proof = path / "证据" / "工作台.json"
    desktop = load(proof) if proof.is_file() else {}
    if desktop and cfg["input"] == "staff":
        现场.verify(path, desktop)
    if desktop.get("live") and not desktop.get("completed") and desktop.get("id") in cases:
        cases[desktop["id"]] = "工作台未完成"
    generic = [r["id"] for k in cases for r in general_rules(data, k)]
    specific = [r["id"] for r in data["rules"].values() if r["case"] in cases]
    specific.extend(k + "-FIRST" for k in cases if k in data["spec"].get("first_turn", {}))
    steps = desktop.get("steps", [])
    stages = {"reply": desktop.get("replyState") or ("已记录" if desktop.get("files") else "无证据"),
              "editor": any(s.startswith("editor-") for s in steps),
              "saved_turns": len(desktop.get("files", [])),
              "reopen": "reopened-editable" in steps, "receiver": ops.get("U14", "未验"),
              "external_office": ops.get("W11", "未验"), "failed_after": desktop.get("failedAfter")}
    return {"quality": quality, "effort": timing, "stages": stages,
            "desktop": {"completed": desktop.get("completed", False),
                        "environment": desktop.get("environment", {}), "input": cfg["input"],
                        "blank": desktop.get("blank"), "response": desktop.get("replyState"),
                        "steps": desktop.get("steps", []), "installer": desktop.get("installerHash")},
            "run": name, "profile": cfg["template"]["profile"], "writer": cfg["writer"],
            "common_hash": cfg["common_hash"], "specialist_hash": cfg["specialist_hash"],
            "reviewers": sorted(reviewers), "split": cfg["split"], "prompt_hash": cfg["prompt_hash"],
            "scenarios": tally(cfg["cases"], cases, "通过"),
            "detail_case": data["spec"].get("detail_case"),
            "detail_checks": tally([k for k in specific if k.startswith("Q")], checks, "pass")
            if data["spec"].get("detail_case") in cases else None,
            "common_writing": tally(generic, checks, "pass"),
            "specialist": tally(specific, checks, "pass"),
            "cross_template": {**tally(list(data["cross"]) if peers else [], ops, "通过"),
                               "available": bool(peers), "peers": peers},
            "employee": tally(list(data["office"]), ops, "通过"),
            "workbench": tally(list(data["ops"]), ops, "通过"),
            "process": tally(list(data["scenes"]), ops, "通过"),
            "exceptions": tally(list(data["exceptions"]), ops, "通过"),
            "cases": cases, "checks": checks, "issues": issues, "operations": ops}


def compare(old: str, new: str, data: Record) -> Record:
    a, b = report(old, data), report(new, data)
    require(a["cases"] and a["desktop"]["completed"] and b["desktop"]["completed"]
            and a["desktop"]["blank"] == b["desktop"]["blank"], "仅比较完成同一工作台路径的稿件")
    require(a["desktop"]["input"] == b["desktop"]["input"], "不能混比附件、文本和员工场景")
    require(a["cases"].keys() == b["cases"].keys() and a["profile"] == b["profile"]
            and a["split"] == b["split"], "仅比较相同集合、用例及母版")
    require(not a["scenarios"]["pending"] and not b["scenarios"]["pending"]
            and "unsure" not in list(a["checks"].values())+list(b["checks"].values()),
            "仍有未评或存疑项")
    def delta(group: str, good: str, gain: bool) -> list[str]:
        return [k for k,v in a[group].items() if (v == good) != gain and (b[group][k] == good) == gain]
    return {"profile": a["profile"],
            "quality_delta": {k: b["quality"][k]-v if v is not None and b["quality"][k] is not None else None
                              for k,v in a["quality"].items()},
            "effort": {"before": a["effort"], "after": b["effort"]},
            "environment_changed": a["desktop"]["environment"] != b["desktop"]["environment"],
            "groups": {g: {"before": a[g], "after": b[g]} for g in ("common_writing", "specialist")},
            "installer_changed": a["desktop"]["installer"] != b["desktop"]["installer"],
            "common_prompt_changed": a["common_hash"] != b["common_hash"],
            "specialist_prompt_changed": a["specialist_hash"] != b["specialist_hash"],
            "before": old, "after": new, "prompt_changed": a["prompt_hash"] != b["prompt_hash"],
            "reviewer_or_writer_changed": any(a[k] != b[k] for k in ("writer", "reviewers")),
            "gained": delta("cases", "通过", True), "regressed": delta("cases", "通过", False),
            "fixed_checks": delta("checks", "pass", True), "lost_checks": delta("checks", "pass", False),
            "critical_after": [k for k,v in b["cases"].items() if v == "严重错误"],
            "remaining": b["issues"]}


def main() -> Record:
    parser = argparse.ArgumentParser(description=__doc__)
    select = argparse.ArgumentParser(add_help=False)
    select.add_argument("--template", "--profile", dest="template")
    chosen, remaining = select.parse_known_args()
    parser.add_argument("--template", help="templates 下的专项目录名，后续操作自动沿用轮次")
    sub = parser.add_subparsers(dest="action", required=True)
    sub.add_parser("check")
    sub.add_parser("catalog")
    sub.add_parser("common", help="仅查看通用场景，无需业务模板")
    s = sub.add_parser("start")
    s.add_argument("run")
    for action in ("plan", "summary"):
        p = sub.add_parser(action)
        p.add_argument("tier", choices=("quick", "full", "blind", "pilot"))
        if action == "summary":
            p.add_argument("runs", nargs="+")
    s.add_argument("--writer", required=True)
    s.add_argument("--ops", help="本轮计划检查的操作编号，逗号分隔")
    s.add_argument("--input", choices=("inline", "attachment-drop", "staff"), default="inline")
    s.add_argument("--plain", action="store_true")
    diagnostic = sub.add_parser("diagnose")
    diagnostic.add_argument("run")
    diagnostic.add_argument("case")
    diagnostic.add_argument("turn", type=int)
    diagnostic.add_argument("file")
    s.add_argument("--blank", action="store_true")
    s.add_argument("--prompt-version")
    s.add_argument("--split", choices=("dev", "holdout"), default="dev")
    s.add_argument("--cases")
    s.add_argument("--prompt")
    for name in ("task", "submit", "capture", "card", "review", "grade", "operation", "record", "report", "compare"):
        p = sub.add_parser(name)
        p.add_argument("run")
        if name == "compare":
            p.add_argument("other")
        elif name != "report":
            p.add_argument("case")
        if name in ("submit", "capture", "grade", "record"):
            p.add_argument("file", help="本轮 DOCX 或评分、操作记录的 JSON 文件路径")
    a = parser.parse_args(remaining)
    if a.action == "common":
        return {"office": index(COMMON / "员工任务.jsonl"), "quality": index(COMMON / "写作质量.jsonl"),
                "workbench": index(COMMON / "工作台.jsonl"), "writing": index(COMMON / "写作.jsonl"),
                "cross": index(COMMON / "跨模板.jsonl"), "samples": read(COMMON / "材料.md"),
                "instruction": read(COMMON / SETTINGS["writing"]),
                "judge": read(COMMON / "评审.txt"), "critical_types": GATES}
    active = DEFAULT if chosen.template == "project" else chosen.template
    if a.action not in ("check", "catalog", "start", "plan", "summary"):
        current = load(safe_run(a.run) / "配置.json")["template"]["profile"]
        require(not active or current == active, "本轮使用其他模板")
        active = current
    d = dataset(active or DEFAULT)
    if a.action == "plan":
        return 现场.plan(d, a.tier)
    if a.action == "summary":
        return 现场.summary(d, a.tier, [report(name, d) for name in a.runs])
    if a.action == "check":
        return {"writing": len(d["tasks"]), "expert": len(d["rules"]), "operations": len(d["ops"]),
                "process": len(d["scenes"]), "exceptions": len(d["exceptions"]),
                "materials": len(d["materials"]), "template": template(d), "profiles": profiles()}
    if a.action == "catalog":
        return {"profile": d["profile"], "profiles": profiles(), "common": d["common"],
                "office": d["office"], "quality": d["quality"], "cross": d["cross"], "scenes":d["scenes"], "exceptions":d["exceptions"], "workbench":d["ops"],
                "routes":{k:{"turns":len(v["turns"]), "split":v["split"],
                             "seed":v.get("seed",False)} for k,v in d["tasks"].items()}}
    if a.action == "start":
        return start(a, d)
    if a.action == "report":
        return report(a.run, d)
    if a.action == "compare":
        return compare(a.run, a.other, d)
    path, cfg = state(a.run, d)
    key = a.case
    if a.action == "operation":
        require(key in 现场.collection(d), "未知操作")
        现场.forms(path, [key])
        return 现场.collection(d)[key]
    if a.action == "diagnose":
        return 现场.diagnosis(path, cfg, d, key, a.turn, Path(a.file))
    if a.action in ("capture", "card"):
        step = task(path, cfg, d, key)
        if a.action == "card":
            return 现场.prepare(path, cfg, d, key, step["turn"])
        proof = 现场.capture(path, cfg, d, key, step["turn"], load(Path(a.file)))
        doc = path / "证据" / proof["files"][-1]["name"]
        lines, _ = paragraphs(doc)
        require(lines and len("\n".join(lines)) <= 200000, "稿件为空或过长")
        receipt = path / "证据" / "工作台.json"
        if step["turn"] > 1:
            require(load(receipt)["files"] == proof["files"][:-1], "前轮记录变化")
        elif receipt.exists():
            require(load(receipt)["files"] == proof["files"], "不能改写已有凭据")
        next_receipt = receipt.with_suffix(".next")
        try:
            next_receipt.write_text(encode(proof) + "\n", encoding="utf-8")
            next_receipt.replace(receipt)
        finally:
            next_receipt.unlink(missing_ok=True)
        result = submit(path, cfg, d, key, str(doc))
        if result["next"] == "task":
            result["next_card"] = 现场.prepare(path, cfg, d, key, step["turn"]+1)
        return result
    if a.action == "record":
        return manual(path, d, key, a.file)
    if a.action == "task":
        return task(path, cfg, d, key)
    if a.action == "submit":
        require(cfg["input"] != "staff", "现场记录使用 capture，不接受自动代存")
        return submit(path, cfg, d, key, a.file)
    packet = review(path, cfg, d, key)
    if a.action == "review":
        return packet
    grade = json.loads(response(a.file))
    result = evaluate(packet, grade)
    save(path / f"{key}-评分.json", {"grade": grade, "score": result})
    return result


if __name__ == "__main__":
    for stream in (sys.stdin, sys.stdout, sys.stderr):
        stream.reconfigure(encoding="utf-8")
    try:
        print(encode(main()))
    except (ValueError, KeyError, OSError, TypeError, ET.ParseError, zipfile.BadZipFile) as exc:
        print(encode({"error": str(exc)}), file=sys.stderr)
        sys.exit(2)
