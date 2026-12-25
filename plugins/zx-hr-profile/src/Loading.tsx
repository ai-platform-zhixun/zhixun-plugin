import brand from './brand.png'

export function Loading({ inline = false }: { inline?: boolean }) {
  return (
    <span className="hr-loading" data-inline={inline} role="status">
      <img src={brand} alt="" />
      <span>智能生成中……</span>
    </span>
  )
}
