"""内网现场记录与复核。只处理本地文件，不连接模型，不启动客户端。"""
from __future__ import annotations

import hashlib
import json
import shutil
from pathlib import Path
from typing import Any


def ensure(ok: Any, message: str) -> None:
    if not ok:
        raise ValueError(message)


def sha(file: Path) -> str:
    return hashlib.sha256(file.read_bytes()).hexdigest()


def receipt(path: Path, names: list[str]) -> dict:
    root = (path / "证据").resolve()
    ensure(root.parent == path.resolve() and isinstance(names, list) and names, "需要本轮证据")
    result = {}
    for name in names:
        ensure(isinstance(name, str) and not Path(name).is_absolute(), "仅允许相对证据路径")
        file = (path / name).resolve(strict=True)
        ensure(file.is_relative_to(root) and file.is_file() and file.stat().st_size > 0, "证据越界或为空")
        result[name] = sha(file)
    return result


def collection(data: dict) -> dict:
    return {k: v for group in ("ops", "office", "scenes", "exceptions", "cross")
            for k, v in data[group].items()}


def plan(data: dict, tier: str) -> dict:
    spec = data["spec"].get("audit", {})
    routes = data["tasks"]
    dev = [k for k, t in routes.items() if t["split"] == "dev"]
    if tier == "blind":
        cases = [k for k in routes if k not in dev]
        operations = []
    elif tier == "full":
        cases, operations = dev, list(collection(data))
    else:
        cases = spec.get(tier, [data["spec"]["default_case"]])
        operations = spec.get("pilotOps", []) if tier == "pilot" else ["W03", "W11", "U11"]
    ensure(set(cases) <= set(routes) and set(operations) <= set(collection(data)), "计划引用失效")
    return {"profile": data["profile"], "tier": tier, "cases": cases,
            "operations": list(dict.fromkeys(operations)),
            "shared": {k: spec.get("targets", {}).get(k, []) for k in cases}}


def prepare(path: Path, cfg: dict, data: dict, key: str, number: int) -> dict:
    """只导出当轮任务。核稿规则、后续材料和评审提示不得进入员工目录。"""
    ensure(cfg["input"] == "staff" and key in cfg["cases"], "非现场写作轮次")
    step = data["tasks"][key]["turns"][number-1]
    target = path / "发给员工" / f"第{number}轮"
    target.mkdir(parents=True, exist_ok=True)
    ensure(target.resolve().parent.parent == path.resolve(), "任务目录异常")
    files = {"任务.txt": step["request"]}
    for m in step["materials"]:
        name = data["spec"].get("employee_names", {}).get(m, m) + ".txt"
        ensure(Path(name).name == name and name not in files, "员工材料文件名重复或无效")
        files[name] = data["materials"][m]
    for name, text in files.items():
        f = target / name
        ensure(not f.is_symlink(), "任务文件不能是链接")
        if not f.exists():
            f.write_text(text + "\n", encoding="utf-8")
        ensure(f.read_text(encoding="utf-8").strip() == text.strip(), "任务包内容变化")
    if cfg.get("seed_hash") and number == 1:
        f = target / "已有稿.docx"
        if not f.exists():
            shutil.copyfile(path / "证据" / "起稿.docx", f)
        ensure(sha(f) == cfg["seed_hash"], "起稿变化")
    form = path / f"第{number}轮回执.json"
    if not form.exists():
        env = {"build": "", "model": "", "office": "", "role": "", "observer": "",
               "participant": "", "internet_blocked": None, "standard_account": None}
        if number > 1:
            env = json.loads((path / "证据" / "工作台.json").read_text(encoding="utf-8"))["environment"]
        record = {"turn": number, "environment": env, "docx": "", "editor": "",
                  "saved": None, "original_preserved": None, "reopened_editable": None,
                  "request": "", "reply": "", "evidence": []}
        form.write_text(json.dumps(record, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return {"folder": str(target), "turn": number, "case": key}


def forms(path: Path, operations: list[str]) -> None:
    root = path / "操作表"
    root.mkdir(exist_ok=True)
    for key in operations:
        item = {"tester": "", "client": "", "observed": "", "status": "", "evidence": []}
        if key.startswith("X"):
            item["peer"] = ""
        if key == "U15":
            item["timing"] = {k: None for k in ("prepare", "write_wait", "correct", "check_deliver",
                               "helps", "rewrites", "independent", "manual_seconds", "comparable", "both_accepted")}
        form = root / (key + ".json")
        if not form.exists():
            form.write_text(json.dumps(item, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def environment(env: dict) -> None:
    ensure(isinstance(env, dict) and all(isinstance(env.get(k), str) and env[k].strip()
           for k in ("build", "model", "office", "role", "observer", "participant")),
           "记录安装包、内网模型、办公软件、角色、观察员和员工代号")
    ensure(env["observer"] != env["participant"], "观察员与员工需区分")
    ensure(env.get("internet_blocked") is True and env.get("standard_account") is True,
           "正式现场记录要求普通账号、无公网")


def capture(path: Path, cfg: dict, data: dict, key: str, turn: int, record: dict) -> dict:
    ensure(cfg["input"] == "staff" and cfg["cases"] == [key], "仅能登记本轮现场任务")
    ensure(record["turn"] == turn, "现场轮次不符")
    ensure(isinstance(record.get("request"), str) and record["request"].strip(), "应记录员工实际请求")
    env = record["environment"]
    environment(env)
    proof_path = path / "证据" / "工作台.json"
    if turn == 1:
        proof = {"run": path.name, "id": key, "profile": data["profile"], "live": True,
                 "environment": env, "installerHash": env["build"], "input": "staff",
                 "steps": [], "files": [], "blank": False}
    else:
        proof = json.loads(proof_path.read_text(encoding="utf-8"))
        ensure(proof["environment"] == env and len(proof["files"]) == turn-1, "人员环境或轮次不一致")
        verify(path, proof)
    step = data["tasks"][key]["turns"][turn-1]
    final = turn == len(data["tasks"][key]["turns"])
    evidence = record["evidence"]
    ensure(isinstance(evidence, list) and evidence, "请另附操作证据")
    name = record["docx"]
    ensure(isinstance(name, str) and Path(name).name == name and name.lower().endswith(".docx")
           and not name.startswith("起稿") and name not in [x["name"] for x in proof["files"]],
           "每轮保留独立的另存稿")
    ensure(record.get("original_preserved") is True and record.get("saved") is True, "原件或另存未确认")
    ensure(record.get("editor") in ("changed", "preserved"), "缺编辑区观察结果")
    ensure(isinstance(record.get("reply",""), str), "员工收到的答复应为文本")
    if step.get("mode") == "review":
        ensure(record["editor"] == "preserved" and record.get("reply", "").strip(), "缺原稿保护或审阅意见")
    elif record["editor"] == "preserved":
        ensure(turn in data["spec"].get("allow_unchanged", {}).get(key, []), "无授权写入结果")
    ref = "证据/" + name
    ensure(ref not in evidence and "证据/工作台.json" not in evidence, "请提供另存稿之外的现场证据")
    hashes = receipt(path, [ref, *evidence])
    ensure(len(set(hashes.values())) >= 2, "另存稿不能代替操作证据")
    if final:
        ensure(record.get("reopened_editable") is True, "须先确认工作台关闭重开及可编辑")
    proof["files"].append({"turn": turn, "name": name, "hash": hashes[ref], "proof": hashes,
                           "request": record["request"], "reply": record.get("reply", "")})
    proof["steps"].extend([f'editor-{record["editor"]}-{turn}', f"saved-{turn}"])
    proof["completed"] = final
    if final:
        proof["steps"].append("reopened-editable")
    return proof


def verify(path: Path, proof: dict) -> None:
    if proof.get("input") == "staff":
        for item in proof["files"]:
            ensure(receipt(path, list(item["proof"])) == item["proof"], "现场证据变化")


def quality(packet: dict, grade: dict) -> dict:
    rules = packet["quality"]
    rows = grade.get("quality", [])
    ensure(isinstance(rows, list) and sorted(r["id"] for r in rows) == sorted(rules), "质量项漏评或重复")
    result = {}
    final = packet["history"][-1]["report"]
    for r in rows:
        n = r.get("score")
        ensure((n is None or type(n) is int and 0 <= n <= 3)
               and isinstance(r.get("reason"), str) and r["reason"].strip(), "质量分为0至3或null，需说明依据")
        if n is not None:
            ensure(isinstance(r.get("quote"), str) and len(r["quote"].strip()) >= 4
                   and r["quote"] in final, "质量引文需来自末轮实际稿件")
        result[r["id"]] = n
    return result


def effort(row: dict) -> dict:
    """不以质量印象替代实际人工基线。未取得基线时只报实际时间。"""
    fields = ("prepare", "write_wait", "correct", "check_deliver")
    ensure(all(type(row.get(k)) is int and row[k] >= 0 for k in fields + ("helps", "rewrites")),
           "各阶段秒数、求助次数和实质修改次数须为非负整数")
    total = sum(row[k] for k in fields)
    base = row.get("manual_seconds")
    ensure(total > 0 and (base is None or type(base) is int and base > 0), "时间记录有误")
    ensure(type(row.get("independent")) is bool and not (row["helps"] and row["independent"]),
           "有求助不能算独立完成")
    paired = base is not None and row.get("comparable") is True and row.get("both_accepted") is True
    return {"elapsed_seconds": total, "independent": row["independent"], "helps": row["helps"],
            "rewrites": row["rewrites"], "manual_seconds": base,
            "saved_seconds": base-total if paired else None,
            "saved_percent": round(100*(base-total)/base, 1) if paired else None}


def summary(data: dict, tier: str, reports: list[dict]) -> dict:
    target = plan(data, tier)
    ensure(reports and len({r["run"] for r in reports}) == len(reports), "轮次为空或重复")
    ensure(all(r["profile"] == data["profile"] and
               r["split"] == ("holdout" if tier == "blind" else "dev") for r in reports),
           "不同专项或盲测集合不能混合")
    cases, operations, people, blockers, effort_rows = {}, {}, set(), [], []
    for r in reports:
        dev = r["desktop"]
        if tier == "pilot":
            ensure(dev["input"] == "staff", "内网验收只汇总员工现场记录")
            if not dev["completed"] or not dev["environment"]:
                blockers.append([r["run"], "缺少完整现场回执"])
            else:
                environment(dev["environment"])
                people.add(dev["environment"]["participant"])
        for key, value in r["cases"].items():
            cases.setdefault(key, []).append(value)
            if value != "通过":
                blockers.append([r["run"], key, value])
        for key, value in r["operations"].items():
            if value != "未验":
                operations.setdefault(key, []).append(value)
                if value != "通过":
                    blockers.append([r["run"], key, value])
        if r.get("effort"):
            effort_rows.append({"run": r["run"], **r["effort"]})
            if tier == "pilot" and not r["effort"]["independent"]:
                blockers.append([r["run"], "员工需协助"])
        elif tier == "pilot":
            blockers.append([r["run"], "缺独立操作计时"])
        if tier == "pilot":
            for key in ("U14", "U15", "W11"):
                if r["operations"].get(key) != "通过":
                    blockers.append([r["run"], key, "交付或独立操作缺证"])
    groups = {(r["desktop"]["installer"], r["desktop"]["input"], r["prompt_hash"],
               r["desktop"]["environment"].get("model"), r["desktop"]["environment"].get("office"))
              for r in reports}
    if len(groups) > 1:
        blockers.append(["运行条件不同，分组复核"])
    missing = {"cases": [k for k in target["cases"] if k not in cases],
               "operations": [k for k in target["operations"] if k not in operations]}
    measured = [r["saved_seconds"] for r in effort_rows if r["saved_seconds"] is not None]
    if tier == "pilot":
        if len(people) < data["pilot"]["participants"]:
            blockers.append(["参与人数低于本次试点设置"])
        if len(measured) < data["pilot"]["pairs"]:
            blockers.append(["同等质量的人工用时对照不足"])
    return {"profile": data["profile"], "tier": tier, "cases": cases, "operations": operations,
            "paired_count": len(measured), "saved_seconds": sum(measured) if measured else None,
            "participants": len(people), "effort": effort_rows, "missing": missing,
            "blockers": blockers, "ready_for_review": not blockers and not any(missing.values())}


def diagnosis(path: Path, cfg: dict, data: dict, key: str, turn: int, file: Path) -> dict:
    ensure(cfg["cases"] == [key] and 1 <= turn <= len(data["tasks"][key]["turns"]), "任务或轮次不符")
    ensure(file.resolve().parent == (path / "证据").resolve() and file.suffix.lower() == ".txt",
           "使用本轮证据下的编辑区或助手原文 TXT")
    text = file.read_text(encoding="utf-8-sig")
    ensure(text.strip() and len(text) <= 200000, "诊断快照为空或过长")
    steps = data["tasks"][key]["turns"]
    return {"scope": "诊断专用，不计入内容通过和交付", "turn": turn, "source": file.name,
            "sha256": sha(file), "observed": text, "request": steps[turn-1]["request"],
            "materials": {m: data["materials"][m] for s in steps[:turn] for m in s["materials"]},
            "criteria": [r for r in data["rules"].values()
                         if r["case"] == key and r.get("turn", len(steps)) == turn],
            "quality": data["quality"], "stage": ["模型答复", "编辑区", "另存", "重开", "接收端"]}
