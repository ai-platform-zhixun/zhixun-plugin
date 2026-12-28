"""Read one validated host request against the selected local snapshot."""
import base64
import hashlib
import json
import sys
from datetime import datetime, time
from pathlib import Path

import duckdb

TAGS = (
    "入司满10年", "现岗满5年", "有多岗经历", "有晋升记录", "有轮岗记录", "当前抽调",
    "至明年底有轮岗计划", "未来三年预计退休", "有资格登记", "有360测评",
    "有签报关联", "有研究文稿关联", "有历史奖励表彰记录", "年内有已完成出差",
)


def encode_record(value):
    if isinstance(value, Decimal):
        return float(value)
    if isinstance(value, (datetime, time)):
        return value.strftime("%H:%M")
    if isinstance(value, date):
        return value.isoformat()
    raise TypeError("Unsupported snapshot value")


def read_profile(db, body):
    global request, path, tags, out
    release, model, mapping, basis, scope = db.execute(
        "SELECT id,model,mapping,basis,scope FROM ingest.release").fetchone()
    if (model,mapping,basis,scope) != ("1.3","P1-org-v13-1",ASOF,"SIMULATION_ONLY"):
        raise ValueError("Incompatible business release")
    db.execute("SET TimeZone='Asia/Shanghai'")
    revision=hashlib.sha256(release.encode()).hexdigest()[:32]
    info=dict(edition="simulation",version="V1.3-20261219",model=model,release=release,
              date=basis.isoformat(),revision=revision,path=[],tags=[],cacheHit=False,
              file="hr-data.duckdb",profileFile="hr-profile.duckdb")
    if body.get("op") in ("analysis","tag"):
        prepare_review_history(db,release)
        if body["op"]=="analysis":
            info.update(analysis_catalog(db))
        else:
            dictionary(db)
            info["work"]=tag_workflow(db,revision,body)
        return info
    if hashlib.sha256(repr(standard_schema(db)).encode()).hexdigest()!=STANDARD_SCHEMA:
        raise ValueError("Incompatible HR schema")
    prepare_portrait(db,release)
    db.execute("SET default_null_order='NULLS_LAST_ON_ASC_FIRST_ON_DESC'")
    db.execute("CREATE OR REPLACE TEMP MACRO hr_clock(minutes) AS "
               "printf('%02d:%02d', floor(minutes/60)::BIGINT, minutes::BIGINT%60)")
    request = body
    path = body.get("path", [])
    tags = [TAGS[i] for i in body.get("tags", [])]
    collected.clear()
    out = dict(info,path=path,tags=body.get("tags", []))
    if body.get("op") == "directory":
        directory(db)
    elif "employee" in body or "find" in body:
        person(db)
    else:
        company(db)
    if "person" in out or "org" in out:
        out["published"]=published_portrait(db,body,out,release,basis)
    return out


def main():
    file = Path(sys.argv[1])
    if not file.is_file() or file.is_symlink():
        raise ValueError("Local data file missing")
    body = json.loads(base64.b64decode(INPUT))
    config = {"autoinstall_known_extensions": False, "autoload_known_extensions": False,
              "enable_external_access": False, "threads": 2}
    with duckdb.connect(str(file), read_only=True, config=config) as db:
        if db.execute("SELECT count(*) FROM information_schema.tables WHERE table_schema='main' AND table_name='E11'").fetchone()[0]:
            if not v2_approved(file):
                raise ValueError("Unapproved simulation payload")
            output = v2_read(db, body)
        else:
            if body.get("op") == "selfPreview":
                raise ValueError("No personal simulation in this release")
            output = read_profile(db, body)
    print(json.dumps(output, ensure_ascii=True, allow_nan=False, default=encode_record))


if __name__ == "__main__":
    main()
