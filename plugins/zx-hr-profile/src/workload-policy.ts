// One position can trigger both tests. Count it once, even in trial settings.
export function pressureDecision(rate:number|null,lasting:number|undefined,limit=110){
  const sustained=Number.isInteger(lasting)&&Number(lasting)>0
  const above=rate!=null&&Number.isFinite(rate)&&rate>limit
  return {
    warn:sustained||above,
    sustained,
    advice:sustained?
      (above?'岗位整体和个人持续负荷都需要关注。':'岗位平均值没有反映部分人员的持续压力。')+
      '优先评估同专业调配，排除短期离岗影响后再核定常态需求。':
      above?'单月高峰不足以支持增编，先比较常态职责与可用工时，必要时短期调配。':
      '当前数据不足以支持扩大编制，也不能据此认定有人员可供调出。'
  }
}
