import {fileURLToPath} from 'node:url'
const source=file=>JSON.stringify(fileURLToPath(new URL('../src/'+file,import.meta.url)).replaceAll('\\','/'))

export function withWordFont(code,replace){
  const change=(from,to)=>{code=replace(code,from,to)}
  const request='    const request=resumed?.task??instruction'
  change(request,request+`
    const zxFont=fontCommand(request,BUILTIN_FONT_FAMILIES)
    if(zxFont!==undefined){
      if(selection.empty){zxScopeMessage('请先选中要设置字体的文字。');return}
      if(!zxFont){zxScopeMessage('请单独指定一种字体，或在开始选项卡中选择。');return}
      if(zxAssist.cards.length||attachmentsRef.current.length||attachedSkillsRef.current.length||attachmentsOverride?.length){
        zxScopeMessage('设置字体无需附件或技能，请先移除后再发送。');return
      }
    }`)
  change('strict||sourcesOnly?undefined:refreshKbFiles()', 'zxFont||strict||sourcesOnly?undefined:refreshKbFiles()')
  const ready='        // a newer send (after New chat) owns the panel now: leave its state alone'
  change(ready,`        if(zxFont&&pendingSendRef.current===pending&&!pending.aborted&&generation===currentDocGeneration()){
          const job=zxJob.current
          const active=()=>pendingSendRef.current===pending&&!pending.aborted&&generation===currentDocGeneration()&&editorRef.current===editor&&(!zxUnified||job&&zxJob.current===job)
          const call={name:'apply_ops',id:crypto.randomUUID(),input:{
            ops:[{op:'setFont',target:{scope:'selection'},fontFamily:zxFont}]
          }}
          const blocked=output=>({summary:output,output,isError:true,mutated:false})
          const result=await guardDocumentTool(editor,call,undefined,()=>{
            if(!active()||!editor.isEditable||editor.state.doc!==doc||!selection.eq(editor.state.selection))
              return blocked('正文或选区已变化，未修改字体。请重新选择。')
            const east=isEastAsianFontName(zxFont)
            const inspect=node=>inspectFont(node,selection,zxFont,east,FORMAT_MARKS)
            const before=inspect(doc)
            if(!before.safe)return blocked('选区未修改。请选取没有修订或特殊对象的普通正文。')
            if(before.matched)return blocked('所选文字已是'+zxFont+'，未重复修改。')
            const startIndex=selection.$from.index(0),endIndex=selection.$to.index(0)
            const {from,to}=selection
            const track=trackChangesRef.current?{author:'智询',zxTurn:zxTurn.current}:undefined
            setAiScope(editor,startIndex,endIndex)
            try{
              return runScopedTool(editor,call,()=>{
                const outcome=executeOps(editor,call.input.ops,{
                  markAi:false,zxRibbonFont:true,selection:{startIndex,endIndex,from,to},track
                })
                const current=editor.state.doc
                if(!outcome.ok||current===doc)return blocked('选区未修改。请检查文档是否允许编辑。')
                const checked=inspect(current)
                const receipt=checked.matched
                  ?'已将选区字体设为'+zxFont+'，未保存。'+(track&&checked.tracked?'已生成格式修订。':'')
                  :'无法确认所有选中文字的字体，请核对后再保存。'
                return {summary:receipt,output:receipt,mutated:true}
              })
            }finally{clearAiScope(editor)}
          }).catch(()=>blocked('未能确认字体设置，请核对选区后重试。'))
          if(pendingSendRef.current!==pending)return
          if(active()){
            pendingSendRef.current=null
            if(result.mutated){
              lastMutation.current=editor.state.doc
              runSnapshotRef.current=doc.toJSON()
              rollbackDocs.current.set(runSnapshotRef.current,editor.state.doc)
            }
            patchLastAssistant({text:result.output,streaming:false,snapshot:runSnapshotRef.current??undefined})
            if(zxUnified)zxEnd(result.output)
            else persistMessage('assistant',result.output,[])
            setBusy(false)
            return
          }
          pending.aborted=true
          if(zxUnified&&zxJob.current===job)zxEnd('',true)
        }
`+ready)
  return `import {fontCommand,inspectFont} from ${source('word-font.ts')}
import {guardDocumentTool} from ${source('write-guard.ts')}
import {BUILTIN_FONT_FAMILIES,isEastAsianFontName} from '../font-list'
import {executeOps} from './ops'
import {setAiScope,clearAiScope} from 'zx:guard'
import {runScopedTool} from 'zx:scope'
`+code
}
