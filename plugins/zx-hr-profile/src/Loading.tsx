import { I } from './Charts'
import brand from './brand.png'

export function Loading({ inline = false, announce = true }: { inline?: boolean; announce?: boolean }) {
  return (
    <span className="hr-loading" data-inline={inline} role={announce ? 'status' : undefined}>
      <img src={brand} alt="" width={inline ? 22 : 54} height={inline ? 22 : 54} />
      <span>智能生成中……</span>
    </span>
  )
}

export function LoadingPage({ back, origin = '首页' }: { back: () => void; origin?: string }) {
  return (
    <section className="hr-container hr-loading-page">
      <button className="hr-loading-back" onClick={back}>
        <I k="back" s={16} />
        返回{origin}
      </button>
      <Loading />
    </section>
  )
}
