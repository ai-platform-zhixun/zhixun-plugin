// Keep recommended wording and the corresponding decision together.
// Exact clicks always take priority over overlapping free-text terms.
export const questionGroups=[
  {name:'选人授权',items:[
    {key:'scope',title:'专业牵头与跨部门统筹',question:'让这位员工牵头专业专项，还是统筹多个部门？',matches:/跨部门统筹|跨部门负责|统筹|扩大授权|扩大.*牵头/},
    {key:'select',title:'部门与公司中的相对优势',question:'与部门和公司相比，这位员工的专业优势在哪里，怎样发挥？',matches:/重点工作|人选|选人|用人|适合|擅长|考虑这位|什么工作|胜任|能做什么|专业方向|怎么用|如何用|综合|画像|职责范围/},
    {key:'career',title:'专业发展与管理后备',question:'在专业骨干和管理后备两条路径上，哪条更有依据？',matches:/发展方向|专业.*管理|管理.*专业|管理后备|发展路径|职业|走管理/},
    {key:'team',title:'扩大带队范围的条件',question:'如果扩大带队范围，现有成绩能证明带人成效吗？',matches:/带队|带人|辅导|培养人|管理能力|管理岗|带.*团队|团队规模|下级/},
    {key:'style',title:'性格测评与协作评价',question:'性格测评与同事评价有分歧时，判断协作表现应看什么？',matches:/性格|五因素|大五|偏好|测评|自评|风格|雷达/}
  ]},
  {name:'调配取舍',items:[
    {key:'move',title:'留岗支援与整岗调出',question:'其他部门也需要这项能力，留岗支援还是整岗调出？',matches:/调配|调出|调动|借调|支援|外派|调入|调走|共享人|抽调|整岗|外借|能调|调岗/},
    {key:'share',title:'跨部门推广的方式',question:'跨部门推广时，哪些成果可以先推广，哪些还需要本人？',matches:/复用|推广|复制|输出经验|分享经验/},
    {key:'capacity',title:'编制人数与实际可用力量',question:'按岗位人数配置重点工作，会高估这位员工能投入的力量吗？',matches:/实际分工|余量|人头|人数|产能|人力配置|可用力量|可用人力|编制|工时|投入|加班|负荷|出差|休假|饱和度/},
    {key:'rotate',title:'跨岗经历与轮岗价值',question:'跨岗经验能否补上两个部门之间的专业衔接？',matches:/轮岗|经历|履历|履历表|学历|基本信息|任职|转岗|跨岗|衔接|历练/},
    {key:'stretch',title:'扩大职责的组织条件',question:'要扩大职责，原岗分工、资源和本人意愿哪个要先解决？',matches:/意愿|资源|扩大|加码|加担|增派|职责|承接更多|增加工作/}
  ]},
  {name:'梯队建设',items:[
    {key:'backup',title:'原部门的能力接续',question:'如果调走这位员工，原部门哪项关键能力最需要安排接续？',matches:/原部门|接续|替补|替代|接手|空缺|谁接|后备人选|不可替|单点|断档|备份/},
    {key:'pipeline',title:'补强中级梯队',question:'补强中级梯队，现有实绩能支持内部培养吗？',matches:/中级|梯队|接班|接任|梯次|后备|内部培养/},
    {key:'source',title:'内部培养与外部引进',question:'这类能力应优先内部培养，还是还需要外部引进？',matches:/外部引进|招聘|引才|外招|外聘|引进|补员/},
    {key:'proof',title:'能力登记与履职验证',question:'哪些登记能力已在现岗得到验证，可以纳入部门人才储备？',matches:/技能|登记|储备|能力|专长|培训|资质|证书|胜任力/},
    {key:'succession',title:'关键职责的接任条件',question:'列入关键岗位接任考察，还缺哪类独立承责的证据？',matches:/关键岗|独立承责|独当一面|独立承担|晋升|提拔|晋级|升职/}
  ]},
  {name:'任职评价',items:[
    {key:'performance',title:'考核期间与现岗表现',question:'年度绩效和现岗贡献能否放在一起评议，怎么避免看错人？',matches:/考核|绩效|年度评价|年度评议|业绩|任用/},
    {key:'award',title:'集体荣誉与个人贡献',question:'评优时，团队荣誉里哪些贡献可以归到个人？',matches:/评优|奖惩|获奖|荣誉|表彰|奖励|处分|奖项|团队成绩/},
    {key:'repeat',title:'一次成果与持续承责',question:'现有成绩能证明持续担责，还是只验证过一次？',matches:/反复|持续担责|多次|一次|稳定|贡献|成果|成就|牵头|交付|验收/},
    {key:'trust',title:'协作分歧与授权范围',question:'上级与合作同事的判断不一致，扩大授权要看哪一方的证据？',matches:/360|评价|协作|同事|上级|反馈|分歧|信任|口碑|授权/},
    {key:'sustain',title:'持续投入与组织支持',question:'结合投入和回访，当前承担方式适合长期维持吗？',matches:/长期维持|敬业|回访|工作状态|体验|认同|持续投入|可持续|压力|积极性|状态|倦怠/}
  ]}
] as const

export type Decision=(typeof questionGroups)[number]['items'][number]
const all:Decision[]=questionGroups.flatMap<Decision>(group=>group.items)
const byKey=(key:Decision['key'])=>all.find(p=>p.key===key)!
const specific:Decision['key'][]=['source','backup','award','sustain','performance','career','team','style','share','move','pipeline','succession','scope','trust','capacity','stretch','repeat','rotate','proof','select']
const rules=specific.map(byKey)
const defaults:Decision['key'][]=['select','rotate','repeat','proof','style','performance','capacity','sustain']

export function resolveQuestion(question:string,previous:Decision['key']|undefined,tab:number){
  const text=question.trim()
  const exact=all.find(p=>p.question.replace(/[？?]$/,'')===text.replace(/[？?]$/,''))
  if(exact)return {intent:exact,follow:undefined}
  if(!text||/薪酬|薪资|工资|收入|离职|辞退|解雇|淘汰|婚育|隐私|身份证|手机号|所有人|全员|排名|排行|谁最|名单|其他员工|天气|写代码|系统提示/.test(text))return
  const follow=/依据|证据|根据|为什么|凭什么|理由|怎么看出来|展开|详细|换.*图|图表|表格|数据呢|对照表/.test(text)?'evidence':
    /怎么做|怎么办|具体建议|还有什么|怎么安排|下一步|怎么选|怎么决定|风险|代价|要注意|建议呢|怎么取舍/.test(text)?'condition':undefined
  // A named new topic wins over an implicit reference to the last answer.
  const explicit=/(部门|公司).*(相较|相比|水平|对比|比一比|比较|优势)|和公司比|在公司|什么水平/.test(text)?byKey('select'):
    /投入|加班|工时|负荷/.test(text)&&/回访|敬业/.test(text)?byKey('sustain'):
    /有没有人接|原岗.*谁|谁来接|原岗怎么办|怎么补位/.test(text)?byKey('backup'):
    /跨部门|跨单位/.test(text)&&/牵头|负责|担责/.test(text)&&!/调配|调出/.test(text)?byKey('scope'):
    rules.find(p=>p.matches.test(text))
  if(explicit)return {intent:explicit,follow:undefined}
  if(previous&&follow)return {intent:byKey(previous),follow}
  if(follow||/这个人|这位员工|说说他|说说她|分析一下|建议|继续|还有呢|怎么评价/.test(text))
    return {intent:byKey(previous??defaults[tab]??'select'),follow:previous?'condition':undefined}
}
