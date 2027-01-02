import React from 'react'
import brand from './assets/brand.png'

// Keep the Loading visuals available in both the shell and the isolated editor.
export function GenerationWait({inline=true, detail}: {inline?:boolean; detail?:string}) {
  return <span className="zx-generation-wrap" role="status">
    <span className="zx-generation" data-inline={inline}>
      <img src={brand} alt="" width={inline ? 22 : 54} height={inline ? 22 : 54} draggable={false}/>
      <span>智能生成中……</span>
    </span>
    {detail && <small>{detail}</small>}
  </span>
}
