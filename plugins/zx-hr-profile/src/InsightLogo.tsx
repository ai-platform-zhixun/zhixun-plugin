import brand from './brand.png'

/** Insight headings provide the accessible name. The ribbon uses the dimension icon. */
export function InsightLogo({ size = 24 }: { size?: number }) {
  return <img className="hr-insight-logo" src={brand} alt="" width={size} height={size} />
}
