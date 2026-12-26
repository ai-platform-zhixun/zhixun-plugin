"""Generate the offline, aggregate-only drilldown from a verified demo release."""
import argparse
from html import escape
from pathlib import Path

from admin_demo import ROOT, VERSION, digest, duckdb, require

STYLE = """
*{box-sizing:border-box}body{margin:0;background:#f3f6fa;color:#152e4e;font:15px/1.55 'Microsoft YaHei',sans-serif;font-variant-numeric:tabular-nums}
main{width:min(1100px,95%);margin:26px auto}header{display:flex;align-items:center;justify-content:space-between}
h1{font-size:25px;margin:0}time,footer{color:#526980}article{background:white;border:1px solid #dbe3ee;border-radius:12px;overflow:hidden}
section{display:flex;align-items:center;gap:6%;margin:20px 0;background:#12396a;color:white;padding:20px 3%;border-radius:12px}
section span{color:#cfe2ff}strong{display:block;color:white;font-size:32px;line-height:1.4}
section p{margin:0 0 0 auto;color:#eef4ff;line-height:1.9}
.row{display:grid;grid-template-columns:minmax(0,1fr) repeat(3,13%);align-items:center;text-align:right;gap:8px;padding:14px 24px}
.row>:first-child{text-align:left}.head{background:#e8eff8;color:#385574;font-size:14px}
details{border-top:1px solid #e2e8f0}summary{cursor:pointer;list-style:none;font-weight:600}
summary:hover,details[open]>summary{background:#edf5ff;color:#064da2}summary b:before{content:'›';display:inline-block;margin-right:14px;color:#2063b2;font-size:20px;line-height:1}
details[open]>summary b:before{transform:rotate(90deg)}.sub b{padding-left:26px}.dept{font-size:14px;padding-block:8px;background:#f7fafe;border-top:1px solid #e6edf5}
.dept span:first-child{padding-left:30px}.nested span:first-child{padding-left:56px;color:#435a77}
.pending{color:#945000}.notice{padding:10px 24px 10px 54px;background:#fff6e7;color:#895000}
footer{font-size:14px;margin:16px 2px}footer p{margin:4px 0}
@media(max-width:780px){main{margin:12px auto}section{flex-wrap:wrap;gap:12px;justify-content:space-between}
section p{width:100%;margin:0;font-size:13px}strong{font-size:24px}body,.head,.dept,footer{font-size:13px}
.row{padding:10px 8px;grid-template-columns:minmax(0,1fr) repeat(3,15%);gap:4px}h1{font-size:19px}
summary b:before{margin-right:5px}.sub b,.dept span:first-child{padding-left:10px}.nested span:first-child{padding-left:20px}}
@media print{body{background:white}details{break-inside:avoid}section{background:white}section span,section strong,section p{color:#12396a}}
"""


def render(directory: Path) -> str:
    target = directory/'hr-data.duckdb'
    require(digest(target) == (directory/'SHA256.txt').read_text().split()[0], '摘要校验失败')
    with duckdb.connect(str(target), read_only=True, config={'enable_external_access':False}) as db:
        version, basis = db.execute('SELECT mapping,basis FROM ingest.release').fetchone()
        require(version == VERSION, '不支持此版本')
        rows = db.execute((ROOT/'行政人数.sql').read_text(encoding='utf-8')).fetchall()
    units = [r for r in rows if r[2]=='UNIT']
    depts = [r for r in rows if r[2]=='DEPARTMENT']
    total = next(r[5] for r in rows if r[2]=='GROUP')
    assigned = sum(r[4] for r in depts)
    require(len({u[1] for u in units}) == 7 and sum(u[4] for u in units) == total, '单位异常')
    lines = []
    roots = sorted((r for r in units if r[3].count(' / ')==1), key=lambda r:-r[4])
    for root in roots:
        children = [r for r in units if r[3].startswith(root[3]+' / ')]
        for unit in [root, *children]:
            _, name, _, path, own, aggregate, _, _ = unit
            departments = [r for r in depts if r[7]==name and r[5]>0]
            missing = own - sum(r[4] for r in departments)
            require(missing >= 0, '部门超出单位人数')
            parent = ' sub' if unit != root else ''
            mark = f'<span class="pending">{missing}</span>' if missing else '<span>0</span>'
            lines.append(f'<details><summary class="row{parent}"><b>{escape(name)}</b>'
                         f'<span>{own:,}</span><span>{aggregate:,}</span>{mark}</summary>')
            if children and not parent:
                eq = ' + '.join(str(r[4]) for r in [root, *children])
                lines.append(f'<div class="notice">含下属两家公司，共 {eq} = {aggregate} 人。下方部门只列本单位。</div>')
            for _, title, _, dpath, count, subtotal, _, _ in departments:
                sub = dpath.count(' / ') > path.count(' / ')+1
                css = ' nested' if sub else ''
                label = ('└ ' if sub else '') + escape(title)
                lines.append(f'<div class="row dept{css}"><span>{label}</span>'
                             f'<span>{count}</span><span>{subtotal}</span><span>—</span></div>')
            if missing:
                lines.append(f'<div class="notice">本单位另有 {missing} 人缺少部门编号，已计入单位人数。</div>')
            lines.append('</details>')
    return f"""<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>集团行政归属核对</title><style>{STYLE}</style><main>
<header><h1>集团行政归属核对</h1><time>统计日　{basis}</time></header>
<section><span>集团在册<strong>{total:,}</strong></span><span>已定位部门<strong>{assigned:,}</strong></span>
<span>部门待核<strong>{total-assigned}</strong></span><p>按人事主档的登记单位统计，每人只计一次。<br>
点击单位展开有在册人员的部门，缩进表示上下级关系。</p></section>
<article><div class="row head"><b>单位及部门</b><span>自身人数</span><span>含下级人数</span><span>本单位待核</span></div>
{''.join(lines)}</article>
<footer><p>单位自身人数包含本单位各部门和部门待核人员。集团合计只加总七家单位的自身人数。</p>
<p>部门自身人数仅统计直接归入该部门的人员。人事主档尚未核验，统计结果仅供演示。</p></footer></main></html>"""


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory',type=Path)
    folder = parser.parse_args().directory
    html = render(folder)
    with (folder/'行政归属核对.html').open('x',encoding='utf-8') as file:
        file.write(html)
