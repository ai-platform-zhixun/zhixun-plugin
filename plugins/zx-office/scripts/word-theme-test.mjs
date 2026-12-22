import assert from 'node:assert/strict'

// Replay an AI-edited paragraph and a pending character format revision together.
export async function checkRevisionDisplay(editor){
  const result=await editor.evaluate(el=>{
    const {state,view}=el.editor
    const p=state.doc.firstChild
    if(!p?.isTextblock||!p.textContent)throw Error('Expected a non-empty test paragraph')
    const mark=state.schema.marks.rprChange.create({author:'格式测试'})
    const style=node=>{
      const css=getComputedStyle(node)
      return [css.backgroundColor,css.boxShadow]
    }
    const original=style(view.nodeDOM(0))
    // Use a temporary view state so this probe never changes the file or undo history.
    try{
      const tr=state.tr.setNodeMarkup(0,undefined,{...p.attrs,aiChanged:true}).addMark(1,2,mark)
      view.updateState(state.apply(tr))
      const block=view.nodeDOM(0)
      const span=block.querySelector('[data-rpr-author="格式测试"]')
      if(!span)throw Error('Character format revision missing')
      return {original,paint:style(block),decoration:getComputedStyle(span).textDecorationStyle}
    }finally{
      view.updateState(state)
    }
  })
  assert.deepEqual(result.paint,result.original,'AI changes must preserve the paper and original shading')
  assert.notEqual(result.decoration,'wavy','Character format revisions must not look like spelling errors')
}

// The synthetic documents use the default white paper with no custom fill.
// Check the actual page, not just the ribbon (the editor tracks them separately).
export async function checkWordPaper(frame,scheme){
  const page=frame.locator('.doc-page').first()
  await frame.locator(scheme==='dark'?'.workspace.page-dark':'.workspace:not(.page-dark)').first()
    .waitFor({state:'attached',timeout:4000})
  const state=await page.evaluate(el=>({
    scheme:matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light',
    paper:getComputedStyle(el).backgroundColor,
    dark:el.closest('.workspace').classList.contains('page-dark')
  }))
  assert.deepEqual(state,{
    scheme,
    paper:scheme==='dark'?'rgb(30, 30, 30)':'rgb(255, 255, 255)',
    dark:scheme==='dark'
  },'Word paper must follow the active colour scheme in the default profile')
  console.log('PASS Word paper',scheme,state.paper)
}
