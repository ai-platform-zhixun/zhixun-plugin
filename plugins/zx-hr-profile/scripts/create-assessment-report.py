"""Prepare a separate, local report store from approved fictitious employees only."""
import argparse
import hashlib
import json
import os
import random
import sys
import tempfile
from collections import defaultdict
from pathlib import Path

import duckdb

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'runtime'))
from portrait_v2 import (V2_CARD_DEMO, V2_CARD_SHA, V2_GRADE_SHA, V2_TRAIT_FILE,
                         V2_TRAIT_SHA, v2_read)

# Each item has three behavioural anchors and separate guidance for the two extremes.
SCALES = {
    '学习能力': ('对新知识的理解依赖具体步骤，换一个场景就需要重新示范', '能从示例中掌握方法，面对新情境时还需要练习迁移', '善于提炼不同案例里的共同规律，能把新方法应用到陌生问题中',
             '先提供一个完整案例，再让其独立处理相近任务，逐步减少指导。', '适合率先接触新领域，形成可复用的做法并带动同事学习。'),
    '分析思维': ('面对多种原因交织的问题，容易停在最先想到的解释上', '能沿清晰的因果关系定位问题，遇到相互矛盾的证据时需要进一步梳理', '能区分现象与成因，在证据变化时主动调整思路并比较多种方案',
             '先明确需要回答的问题，请有经验的同伴一起核对关键假设。', '适合解决原因不明的复杂问题，参与路线比较并说明各方案的取舍。'),
    '信息获取': ('信息来源相对单一，较少核对资料的时效和出处', '能找到日常所需的资料，遇到空白信息时还需要拓宽来源', '善于从多个渠道取得关键资料，能通过独立来源相互印证',
             '约定必要的信息来源和核实方法，逐步培养独立求证习惯。', '适合承担前期调研及跨部门信息整合，补齐决策所需的关键事实。'),
    '信息理解': ('能复述资料的表面内容，但容易遗漏适用条件和关键限制', '能够抓住熟悉材料的主旨，复杂语境下还需核对细节间的关系', '能准确辨别材料中的条件、例外和隐含假设，快速找出影响判断的差异',
             '先让其复述主要结论和限制条件，重要解释由专业人员共同核对。', '适合解释复杂规则并将其转化为不同团队都能理解的要求。'),
    '责任感': ('在任务边界模糊时较少主动接手结果，容易等待他人表态', '责任明确时通常能履行承诺，交叉事项上倾向于先确认分工', '遇到意外仍愿意承担结果，主动弥补影响并兑现对他人的承诺',
             '明确岗位承担的结果和授权范围，再逐步扩大独立负责的事项。', '适合独立承担影响面较大的职责，同时应给予与责任相称的资源和权限。'),
    '自信': ('表达个人判断时较为谨慎，面对不同意见容易放弃已有的判断', '在熟悉的问题上能表达立场，进入新领域时更依赖外部确认', '面对不同意见能清晰说明依据，愿意独立作出判断并说明理由',
             '从有明确专业依据的事项开始授权，给其独立表达判断的机会。', '适合代表专业团队解释复杂选择，重要决定仍应吸纳反方证据。'),
    '自觉自律': ('缺少外部约束时执行节奏易受干扰，对既定标准的坚持不足', '目标与节奏明确时能够安排好工作，遇到多项任务竞争时偶尔需要提醒', '能为长期任务设定标准，自主安排时间，在缺少督促时仍能坚持',
             '优先安排目标边界和完成标准清楚的工作，以阶段成果逐步培养自主安排能力。', '适合承担周期较长、需要自主规划的职责，可在结果边界内给予更多自主权。'),
    '积极主动': ('通常在要求明确后才开始行动，较少主动提出改进机会', '能处理职责内出现的问题，超出原有分工时倾向于等待明确授权', '会主动寻找改进机会，在方向明确后愿意先行尝试并推动变化',
             '从本人熟悉的业务难点开始，给出可自行决策的范围，鼓励主动提出调整方案。', '适合参与新业务探索，给其识别机会和发起小范围验证的空间。'),
    '坚韧不拔': ('连续受挫后较难维持原有投入，可能过早停止尝试', '面对一般阻力可以继续推进，遇到长期不确定性时需要阶段反馈', '遇到阻力时能稳定投入，尝试不同办法并持续关注长期目标',
             '对周期长、反馈慢的任务安排阶段成果和支持资源，避免独自承受持续压力。', '适合长期攻关，预先约定何时应当调整方向以免在无效路径上消耗过多精力。'),
    '合作精神': ('更习惯独立完成任务，需要协同时较少主动协调彼此的工作', '在共同目标明确时能配合团队，对有分歧的事项还需加强协商', '愿意共享资源和经验，能够兼顾合作方的限制并维护团队目标',
             '先通过目标明确的双人合作建立互信，再逐步增加跨专业协作。', '适合跨团队共建任务，可发挥连接不同专业、促成共同成果的优势。'),
    '沟通意识': ('表达时更关注本人掌握的信息，有时忽略听者的背景和反馈', '能解释日常问题，意见冲突时还需要主动确认双方的理解是否一致', '会主动确认他人的关注点，能针对不同对象调整表达并澄清分歧',
             '在高分歧场景中安排伙伴协助，鼓励先听取对方目标再解释方案。', '适合连接业务与专业团队，承担多方需求梳理和重要方案沟通。'),
    '严谨细致': ('习惯先把握全貌，处理细节密集的工作时可能遗漏少数边界情况', '能够识别常见差错，时间压力下对例外条件的关注可能下降', '对细微偏差较敏感，习惯逐一核实重要条件，重视准确和一致',
             '复杂细节较多的职责先提供明确标准和必要的复查支持，减少单人疏漏。', '适合质量把关、规则核对和高精度分析，应明确准确性与时效的优先顺序。'),
    '创新精神': ('倾向优先使用熟悉方案，对改变成熟做法较为谨慎', '能接纳已有证据支持的新方法，在未知风险较高时倾向小步尝试', '愿意质疑惯常做法，能够从不同角度提出新的解释和实现路径',
             '从风险可控的改进场景引入新方法，给出可比较的实际效果。', '适合探索替代方案，提供小范围试验机会并用可验证的结果判断是否推广。'),
    '内归因': ('解释结果时更多注意环境和资源，较少主动寻找自己能够改变的因素', '能同时看到环境与个人选择的影响，对复杂结果还需辨别可控部分', '重视自身选择对结果的影响，会主动从经历中寻找可改进的行为',
             '围绕个人可控的选择讨论改进，帮助区分客观限制和可以调整的行动。', '适合通过实践积累和传授方法，同时注意区分个人责任与组织资源的限制。'),
}
# Health items are simulated responses, never derived from personnel or performance.
WELLBEING = {
    '偏执': ('出现分歧时容易反复考虑对方的意图，需要更明确的信息才能安心。', '对陌生意见会先保留判断，了解事实与背景后通常能接受不同解释。', '通常愿意相信他人的善意，遇到质疑也能考虑不同的解释。'),
    '抑郁': ('遇到不如意的事情时，低落感可能延续较久，恢复兴趣需要一些时间。', '偶有低落或失望的体验，经过休息和调整，多数时候能够恢复日常状态。', '较少持续体验到低落，受挫后通常能够恢复兴趣与日常节奏。'),
    '焦虑': ('面对不确定的结果时容易持续担心，紧张感可能分散注意力。', '在重要节点前会感到紧张，情况明确后通常能逐渐放松。', '面对变化时较能保持放松，短暂的担忧较少影响日常专注。'),
}
# Summary, interpretation and two separate incentives for each motivation.
MOTIVES = {
    '学习成长': ('希望在工作中持续获取新知识，拓宽专业边界。', '看重任务能否带来新经验，能够接触陌生领域、承担有挑战的工作并获得及时指导，对本人有吸引力。', '围绕下一阶段的专业方向提供进阶课程和实践机会。', '安排有经验的导师反馈实际表现，让能力提升有明确的参照。'),
    '人际和谐': ('重视彼此信任和相互支持的同事关系。', '关注团队中的沟通氛围和归属感，希望通过交流建立稳定的合作关系，也愿意参与营造融洽的工作环境。', '提供与不同专业伙伴共同完成任务的机会，明确共享的目标。', '在团队内建立定期交流机会，让不同意见能够被充分听取。'),
    '条件待遇': ('关注薪酬、福利和工作条件与付出的匹配程度。', '对回报是否公平、是否具有竞争力较敏感，会将职责范围、长期保障和实际付出一起考虑。', '明确职责扩大时对应的薪酬与资源政策，解释适用条件。', '按一致标准及时兑现激励，使实际贡献与回报建立清晰联系。'),
    '追求独立': ('希望能自主决定工作方法和安排。', '重视独立判断和处理难题的机会，目标与边界清晰后，更希望自行选择解决办法并承担相应结果。', '明确目标、资源边界和授权范围，将方法选择权交给本人。', '给出独立负责一段完整工作的机会，按结果评议成效。'),
    '成就欲望': ('希望通过挑战性目标证明自己的能力。', '看重克服困难后的成果与进步，目标有一定难度、成功标准明确且结果可见时，通常更愿意投入。', '在资源充足的前提下提供有挑战且可衡量的目标。', '让本人完整看到成果对业务的影响，并及时讨论下一阶段的成长空间。'),
    '尊重认可': ('重视专业意见得到尊重、实际贡献得到认可。', '关注评价过程是否公正，希望努力能被看见，尤其重视专业意见被认真对待和获得具体的反馈。', '在专业决策中提供表达意见的机会，并说明建议采纳与否的原因。', '肯定成果时明确本人的具体贡献，采用本人认可的反馈方式。'),
}
DEGREE = ('这一倾向在不同情境中都较为明显。','困难增加时，这一倾向更容易出现。','熟悉流程和清晰标准有助于改善表现。',
          '任务复杂时仍需借助清晰的外部参照。','日常表现会随任务要求有所变化。','在熟悉的专业场景中表现更为稳定。',
          '在常见工作情境中已有较稳定的表现。','面对较复杂的情境也能保持这一特点。','这项特点在本次测评中尤其突出。')
GRADE = ('待发展','中等','优势')
SCENES = {'人工智能产品经理':'智能产品需求取舍与跨业务推广','人工智能评测工程师':'大模型评测体系建设与质量风险识别',
          '大模型算法工程师':'模型训练、微调及效果优化','智能应用岗':'智能应用开发与业务场景接入'}


def build_doc(seed, member, scales, overall, aptitude, values):
    rng = random.Random(seed)
    task = SCENES.get(member['job'], member['job']+'的专业工作')
    points = []
    for i, (name, words) in enumerate(SCALES.items()):
        if i < 4:
            score = aptitude[i]
            grade = GRADE[(score-1)//3]
        else:
            actual, score, grade = scales[i-4]
            if actual != name:
                raise ValueError('unexpected trait order')
        band = GRADE.index(grade)
        advice = words[3] if band == 0 else words[4] if band == 2 else ''
        points.append(dict(name=name,score=score,grade=grade,description=words[band]+'。'+DEGREE[score-1],
                           application=advice))
    for name, words in WELLBEING.items():
        score = rng.randint(3,8)
        band = (score-1)//3
        points.append(dict(name=name,score=score,grade=GRADE[band],description=words[band],application=''))
    high = [p for p in points[:14] if p['grade']=='优势']
    strongest = max(high,key=lambda p:p['score'],default=None)
    if strongest:
        strongest['application'] += '在'+task+'中，可优先发挥这一优势。'
    primary = sorted(range(6),key=lambda i:-values[i])[:3]
    motives = []
    for i,(name, (brief, detail, first, second)) in enumerate(MOTIVES.items()):
        weight = '是选择工作机会时首先考虑的因素。' if i==primary[0] else '是较为重视的动力来源。' if i in primary else '在本次排序中相对靠后。'
        if i==0:
            first = '结合'+task+'，提供进阶学习和实践机会。'
        motives.append(dict(name=name,score=values[i],brief=brief,detail=detail+name+weight,actions=[first,second]))
    return dict(number=f'CP2026-{seed:04}',project='2026 年度岗位测评 · '+member['job'],
                day='2026-11-25',overall=overall,stars=1+sum(overall>=v for v in (3,4.5,6,7.5)),
                answered=177,total=177,seconds=rng.randint(1280,3050),limit=3480,points=points,values=motives)


def read(engine, name, sha):
    file = engine/name
    if file.is_symlink() or Path(str(file)+'.wal').exists() or hashlib.sha256(file.read_bytes()).hexdigest()!=sha:
        raise ValueError('unapproved assessment input')
    return duckdb.connect(str(file),read_only=True,config={'enable_external_access':False,'threads':1})


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('output',type=Path)
    dest=parser.parse_args().output.resolve()
    if dest.exists():
        raise FileExistsError(dest)
    engine=Path(os.environ.get('ZHIXUN_HR_DATA_DIR',ROOT/'data'))/'engine'
    with read(engine,'hr-data.duckdb',V2_GRADE_SHA) as db:
        with db.cursor() as c:
            directory=v2_read(c,{})['directory']
        members={m['id']:m for m in directory if not m.get('record')}
        if len(members)!=777 or set(members).intersection(r[0] for r in db.execute('SELECT 员工 FROM R01').fetchall()):
            raise ValueError('unexpected simulation roster')
    traits=defaultdict(list)
    with read(engine,V2_TRAIT_FILE,V2_TRAIT_SHA) as db:
        for who,name,score,grade in db.execute("""SELECT 员工,指标,得分,等级 FROM E45
              WHERE 版本='WORK10-D1' AND 测评日='2026-11-25' AND 发布状态='演示可见' ORDER BY 员工,顺序""").fetchall():
            traits[who].append((name,score,grade))
    with read(engine,V2_CARD_DEMO,V2_CARD_SHA) as db:
        scores={r[0]:r[1:] for r in db.execute('SELECT 员工,综合分,岗位工作能力,工作价值观 FROM E46').fetchall()}
    if not (members.keys()==traits.keys()==scores.keys()) or any(len(rows)!=10 for rows in traits.values()):
        raise ValueError('incomplete results')
    rows=[(key,json.dumps(build_doc(n,members[key],traits[key],*scores[key]),ensure_ascii=False,separators=(',',':')))
          for n,key in enumerate(sorted(members),1)]
    with tempfile.TemporaryDirectory(dir=dest.parent) as work:
        out=Path(work)/'hr-assessment-detail.duckdb'
        with duckdb.connect(str(out),config={'threads':1,'enable_external_access':False}) as db:
            db.execute('CREATE TABLE E47 (员工 VARCHAR PRIMARY KEY, 报告 VARCHAR NOT NULL)')
            db.executemany('INSERT INTO E47 VALUES (?,?)',rows)
            if db.execute('SELECT * FROM E47 ORDER BY 员工').fetchall()!=rows:
                raise ValueError('report verification failed')
        # The approved digest must be explicitly reviewed before an updated file can be used.
        with dest.open('xb') as target:
            target.write(out.read_bytes())
    print('E47',len(rows),hashlib.sha256(dest.read_bytes()).hexdigest())


if __name__=='__main__':
    main()
