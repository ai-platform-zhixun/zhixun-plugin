import { tags } from './studio.ts'

export const fields = {
  unit: '单位',
  dept: '部门',
  post: '岗位',
  grade: '职级',
  work_status: '人员状态',
  edu: '最高学历',
  degree: '学位',
  major: '专业',
  joined_company: '入司日期',
  post_start: '现岗起始日',
  company_years: '司龄',
  post_years: '现岗年限',
  posts: '任职岗位数',
  rotation_due: '计划轮岗日',
  retirement: '预计退休日',
  certification: '资格登记',
  review: '360测评',
  hours: '周工时',
  trips: '年内出差次数',
  leave_days: '年内休假天数',
  reports: '关联签报',
  papers: '研究文稿',
}
export type Field = keyof typeof fields
export type Sort = Field | 'emp' | 'name' | 'organization'
export type ViewPlan = { columns: Field[]; sort: Sort; desc: boolean; tags: number[] }
export type PageQuery = Omit<ViewPlan, 'columns'> & {
  op: 'directory'
  unit: string
  dept: string
  q: string
  segment: number
  page: number
}
export type Staff = Record<Exclude<Sort, 'organization'>, string | number | null> & { emp: string; name: string }
export type DirectoryPage = {
  entries: Staff[]
  units: Record<string, number>
  departments: Record<string, number>
  counts: (number | null)[]
  headcount: number
  total: number
  size: number
  date: string
}
export const presets: Record<string, ViewPlan> = {
  在册人员: {
    columns: ['unit', 'dept', 'post', 'grade', 'edu', 'joined_company', 'work_status'],
    sort: 'organization',
    desc: false,
    tags: [],
  },
  任职与轮岗: {
    columns: ['dept', 'post', 'grade', 'company_years', 'post_years', 'rotation_due'],
    sort: 'rotation_due',
    desc: false,
    tags: [],
  },
  能力与成果: {
    columns: ['dept', 'post', 'major', 'certification', 'review', 'reports', 'papers'],
    sort: 'organization',
    desc: false,
    tags: [],
  },
  工作投入: {
    columns: ['dept', 'post', 'work_status', 'hours', 'trips', 'leave_days'],
    sort: 'hours',
    desc: true,
    tags: [],
  },
}
export const initial = presets['在册人员']
export const firstPage: PageQuery = {
  op: 'directory',
  segment: 0,
  q: '',
  unit: '',
  dept: '',
  tags: [],
  sort: initial.sort,
  desc: initial.desc,
  page: 0,
}
function ordering(x: Omit<ViewPlan, 'columns'>) {
  return (
    typeof x.desc === 'boolean' &&
    typeof x.sort === 'string' &&
    (['emp', 'name', 'organization'].includes(x.sort) || Object.hasOwn(fields, x.sort)) &&
    Array.isArray(x.tags) &&
    x.tags.every((n) => Number.isInteger(n) && n >= 0 && n < tags.length) &&
    new Set(x.tags).size === x.tags.length
  )
}
export function validatePlan(x: unknown): x is ViewPlan {
  const a = x as ViewPlan
  return (
    !!a &&
    Object.keys(a).length === 4 &&
    ordering(a) &&
    Array.isArray(a.columns) &&
    a.columns.length > 0 &&
    a.columns.length <= Object.keys(fields).length &&
    new Set(a.columns).size === a.columns.length &&
    a.columns.every((k) => typeof k === 'string' && Object.hasOwn(fields, k)) &&
    (['emp', 'name', 'organization'].includes(a.sort) || a.columns.includes(a.sort as Field))
  )
}
export function validPage(v: unknown): v is PageQuery {
  const a = v as PageQuery
  return (
    !!a &&
    a.op === 'directory' &&
    Object.keys(a).length === 9 &&
    Number.isInteger(a.segment) &&
    a.segment >= 0 &&
    a.segment < 5 &&
    ordering(a) &&
    Number.isInteger(a.page) &&
    a.page >= 0 &&
    a.page < 10000 &&
    [a.unit, a.dept, a.q].every((s) => typeof s === 'string' && s.length <= 80) &&
    (!a.dept || !!a.unit)
  )
}
