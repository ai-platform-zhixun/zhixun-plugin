const measuredValue = /(\d[\d,.]*%|\d[\d,.]*(?:\s?万)?\s?(?:个百分点|分钟|个月|工作日|学时|小时|人|天|次|项|个|分))/g

export function InsightNumbers({ text }: { text: string }) {
  return text.split(measuredValue).map((part, index) =>
    index % 2 ? <strong className="hr-insight-number" key={index}>{part}</strong> : part,
  )
}
