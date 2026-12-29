// 岗位的高级能力覆盖与单人是否达到职级参考分别判定。登记不全时不下缺失结论。
export function lacksAdvancedSkill(job:string,skill:string,senior:number,registered:number,expert:number,minimum=1){
  return job==='智能应用岗'&&skill==='智能应用开发'&&senior>0&&registered===senior&&expert<minimum
}
