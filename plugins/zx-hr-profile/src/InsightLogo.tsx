import brand from './brand.png'

/** Adjacent text supplies the accessible name in both the ribbon and insight panels. */
export function InsightLogo({ size = 24 }: { size?: number }) {
  return <img className="hr-insight-logo" src={brand} alt="" width={size} height={size} />
}
