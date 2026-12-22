import assert from 'node:assert/strict'

// A controlled, growing source set. Titles, layouts, commentary and actions are not provided.
const operations=[
  ['东街店','到店320人','购买128人','转化率40%','新会员36人'],
  ['河滨店','到店450人','购买171人','转化率38%','新会员42人'],
  ['少儿读物','销售245册','期末库存98册'],
  ['作家见面会','报名165人','签到143人','售书97册'],
  ['线上商城','下单208单','退款12单','咨询85次'],
  ['预约取书','预约89单','已取77单'],
  ['南门店','到店550人','购买231人','转化率42%','新会员53人'],
  ['新城店','到店375人','购买135人','转化率36%','新会员31人'],
  ['文学读物','销售386册','期末库存265册'],
  ['科普读物','销售218册','期末库存106册'],
  ['亲子共读','报名86人','签到78人','借阅112册'],
  ['读者夜校','报名103人','签到84人','续报47人'],
  ['社群团购','下单176单','退款8单','咨询51次'],
  ['社区配送','配送156单','按时送达147单'],
  ['到货验收','收货930册','破损9册'],
  ['会员续费','到期215人','续费168人'],
  ['湖西店','到店600人','购买234人','转化率39%','新会员57人'],
  ['大学城店','到店640人','购买288人','转化率45%','新会员76人'],
  ['经管读物','销售129册','期末库存145册'],
  ['摄影画册','销售54册','期末库存73册'],
  ['工具书','销售155册','期末库存114册'],
  ['绘本讲读','报名63人','签到55人','借阅93册'],
  ['科普讲座','报名118人','签到95人','售书67册'],
  ['读书沙龙','报名74人','签到61人','续报30人'],
  ['企业采购','下单28单','退款2单','咨询43次'],
  ['校园直销','下单134单','退款5单','咨询39次'],
  ['跨店调拨','调出264册','签收259册'],
  ['读者荐购','收到建议138条','采纳82条'],
  ['图书修复','送修58册','完成修复46册'],
  ['会员回访','联系187人','有效反馈123人'],
  ['售后处理','受理59单','结案52单']
]
export function bookSample(count){
  assert.ok([10,20,35].includes(count),'Supported long deck sizes are 10, 20 and 35')
  const records=operations.slice(0,count-4)
  const prompt=[
    '请从空白文稿直接制作一份完整的'+count+'页中文PPT《青禾书店经营复盘》，供运营例会讨论。这是合成测试材料。',
    '需要封面、经营概述、各专题分析、风险研判和下月行动安排。不要目录或致谢页。自行规划标题、结论、版式与建议。',
    '以下'+records.length+'个专题各占一页，按给定顺序，标题含专题原名。专题页完整保留该行的全部数字和单位，不要混入其他专题数据。请结合业务含义说明要关注的问题，避免重复套话。',
    '除专题页之外不引用数字。没有提供业绩目标、历史基线和原因。不要推断因果，不自行计算新数值，不写页码或编号。',
    '已确认下月由店长负责试行预约取书，其他新增行动标明建议。无需提问，不联网。',
    ...records.map(([name,...facts])=>name+'：'+facts.join('，')+'。')
  ].join('\n')
  return {records,prompt}
}

export function measureBookSample(records,texts){
  const clean=s=>s.normalize('NFKC').replace(/\s/g,'')
  const issues=[]
  let expected=0,found=0
  const pages=texts.map(clean)
  records.forEach(([name,...facts],i)=>{
    const content=pages[i+2]||''
    const correct=content.includes(name)
    if(!correct)issues.push({page:i+3,problem:'专题或顺序不符',name})
    // PowerPoint can put step labels and metrics in adjacent runs. Keep their numeric boundaries.
    const raw=(texts[i+2]??'').normalize('NFKC')
    const quantities=new Set(Array.from(raw.matchAll(/(?<![\d.])\d+(?:\.\d+)?\s*(?:%|[人册单次条])/g),m=>clean(m[0])))
    for(const fact of facts){
      const quantity=clean(fact).match(/\d+\D+$/)?.[0]
      expected++
      if(correct&&quantity&&quantities.has(quantity))found++
      else issues.push({page:i+3,problem:'数字待核对',name,fact})
    }
  })
  const all=pages.join('')
  for(const keyword of ['青禾书店','店长','下月','预约取书'])
    if(!all.includes(keyword))issues.push({problem:'缺少关键内容',keyword})
  return {expected,found,issues}
}
