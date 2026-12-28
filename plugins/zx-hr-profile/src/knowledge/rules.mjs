export const labelFocus={
 技术研发型:'关键能力储备',业务运营型:'人员连续性',职能管理型:'职责覆盖',风险控制型:'任职资格与接替',服务保障型:'关键岗位覆盖',研究咨询型:'专业深度',
 创新型:'创新成果转化',专业密集型:'高级人员与专家储备',人才培养型:'指导新人和独立履职',复合能力型:'跨专业经历',协同型:'跨部门配合',执行型:'主责岗位覆盖',
 初创期:'核心岗位到位',快速发展期:'编制完成与梯队建设',成熟稳定期:'关键岗位后备',转型调整期:'专业转型与适岗',
 内部培养为主:'新人发展',外部引进为主:'关键人才补充',轮岗转型:'独立履职验证',专家引领:'专业带头人',梯队建设:'中级力量与接替'
}
export const labelGroups=[
 ['组织职能','技术研发型','业务运营型','职能管理型','风险控制型','服务保障型','研究咨询型'],
 ['组织特征','创新型','专业密集型','人才培养型','复合能力型','协同型','执行型'],
 ['发展阶段','初创期','快速发展期','成熟稳定期','转型调整期'],
 ['人才策略','内部培养为主','外部引进为主','轮岗转型','专家引领','梯队建设']
]
export const defaultTags=['技术研发型','创新型','复合能力型','快速发展期','内部培养为主','轮岗转型','梯队建设']
export function proposed(t){
 const has=k=>t.includes(k)
 const f=labelGroups[0].slice(1).findIndex(has)
 const stage=labelGroups[2].slice(1).find(has)
 const ratio=[[40,35,25],[25,50,25],[30,45,25],[15,45,40],[35,45,20],[20,35,45]][f].slice()
 if(stage==='快速发展期'){ratio[0]+=10;ratio[1]-=5;ratio[2]-=5}
 if(stage==='初创期'){ratio[0]-=5;ratio[2]+=5}
 if(has('专业密集型')){ratio[0]-=5;ratio[2]+=5}
 const mentor=t.filter(x=>['人才培养型','内部培养为主','梯队建设'].includes(x))
 const expert=has('专家引领')||has('专业密集型')
 const needs={span:mentor.length?8:10,app:has('梯队建设')?2:1,fresh:has('内部培养为主')?25:15,depth:has('技术研发型')||has('风险控制型')?2:1}
 const ratioFrom=[labelGroups[0][f+1],stage,...(has('专业密集型')?['专业密集型']:[])].join('、')
 return {ratio,expert,needs,ratioFrom,mentor:mentor.join('、')||'通用标准'}
}
export const calcGoals=(n,r)=>{
 const s=r.map(x=>Math.max(0,n*x/100)), count=s.map(Math.floor)
 const idx=[0,1,2].sort((a,b)=>(s[b]%1)-(s[a]%1))
 for(let i=0;i<Math.min(3,n-count.reduce((a,b)=>a+b,0));i++)count[idx[i]]++
 return count
}

// These are editable suggestions for the selected role only.
export const proficiencyTemplates=[
  ['常规执行',[1,1,2]],['独立交付',[1,2,2]],['专业攻坚',[1,2,3]]
]
