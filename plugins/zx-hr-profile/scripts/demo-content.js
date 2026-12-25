import { employeePage as person } from '../src/layered-employee'
import { organizationPage as org } from '../src/layered-organization'
import { chart, facts } from '../src/layered-model'
import { additions } from '../src/profile-additions'
function decorate(fn, emp) {
  return (x, tab, full, hr, d) => {
    const p = fn(x, tab, full, hr, d)
    if (full) {
      // Keep only demo cards that the shared canvas does not supply itself.
      const native = new Set(p.sections.flatMap(s => additions(s.name, full, hr).map(c => c.title)))
      const add = (name, ...items) => p.sections.find((s) => s.name === name)?.cards.push(...items.filter(c => !native.has(c.title)))
      if (emp) {
        add(
          '职业发展全景',
          facts('核心优势与主要成果 · 示例', {
            核心优势: '研究分析与样本筛选',
            特征标签: '跨领域经历 · 研究支持',
            主要成果: '月度市场研究简报',
          }),
        )
        add(
          '个人参与和集体成果',
          chart(
            '研究报告与应用 · 示例',
            [{ 成果: '市场变化分析简报', 分工: '参与撰写', 应用: '业务例会参考' }],
            '成果 分工 应用',
          ),
        )
        add('休假与差旅', facts('年假余额 · 示例', { 年度额度: '15 天', 已用年假: '5 天', 剩余年假: '10 天' }))
        add(
          '任职时间与汇报关系',
          facts('籍贯与家庭情况 · 演示字段', { 籍贯: '未登记', 婚姻状态: '未登记', 家庭关系: '限授权查看' }),
        )
        add(
          '技能与测评',
          chart(
            '工作表现评价 · 示例',
            [
              ['业绩', '交付研究周报', '复核引用依据'],
              ['态度', '及时反馈进度', '提前明确需求'],
              ['作风', '关键步骤留痕', '精简交接说明'],
              ['能力', '识别样本差异', '独立说明取舍'],
            ].map(([维度, 观察, 下一步]) => ({ 维度, 观察, 下一步 })),
            '维度 观察 下一步',
          ),
        )
      } else {
        add(
          '人员背景',
          facts('海外背景 · 演示字段', { 留学经历: '待登记', 海外任职: '待登记', 外派经历: '待分类' }),
        )
        add(
          '部门能力与考核',
          chart(
            '部门重点工作 · 示例',
            [
              { 重点任务: '月度业务分析', 阶段: '复核', 完成度: '80%' },
              { 重点任务: '岗位交接演练', 阶段: '准备', 完成度: '35%' },
            ],
            '重点任务 阶段 完成度',
          ),
        )
        add(
          '岗位变化与下一次交接',
          chart(
            '人才发展计划 · 示例',
            [
              { 年度: 2027, 岗位安排: '轮岗交接', 晋升条件: '岗位资格与年度考核' },
              { 年度: 2028, 岗位安排: '接任准备', 晋升条件: '独立履职评估' },
            ],
            '年度 岗位安排 晋升条件',
          ),
        )
        add(
          '分管范围与部门组织网络',
          facts('党支部与组织关系 · 演示字段', { 上级组织: '未登记', 所属支部: '未关联', 联系部门: '未关联' }),
        )
      }
    }
    return p
  }
}
export const employeePage = decorate(person, true)
export const organizationPage = decorate(org, false)
