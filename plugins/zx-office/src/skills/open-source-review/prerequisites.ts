import type {Material} from '../../word-evidence.ts'

// Only split an explicit pair with a shared deadline, ordered reviewers and
// a common blocking condition. Ambiguous records stay available for review.
const pair=/(?:^|(?<=。))(?:(\d{4})年)?(\d{1,2})月(\d{1,2})日前([\p{L}·]{1,16})提交([\p{L}\d]{1,32})、([\p{L}·]{1,16})提交([\p{L}\d]{1,32})，分别由([\p{L}·]{1,16})和([\p{L}·]{1,16})复核，(?:当前)?均未完成。未完成不得启动。/gu
export function pairedPrerequisites(materials:Material[],draft:string){
  let found:string[][]|undefined
  for(const material of materials){
    if(material.purpose==='范例')continue
    for(const {text} of material.pieces){
      for(const match of text.replace(/\s/g,'').matchAll(pair)){
        const [,year,month,day,ownerA,itemA,ownerB,itemB,reviewA,reviewB]=match
        if(found||itemA===itemB||![ownerA,itemA,ownerB,itemB,reviewA,reviewB].every(value=>draft.includes(value)))return
        const date=new Date(Date.UTC(Number(year??2000),Number(month)-1,Number(day)))
        if(date.getUTCMonth()+1!==Number(month)||date.getUTCDate()!==Number(day))return
        const deadline=(year?year+'年':'')+month+'月'+day+'日前'
        found=[[ownerA,itemA,reviewA],[ownerB,itemB,reviewB]].map(([owner,item,review])=>
          ['提交'+item+'，未完成不得启动',item,owner+'，'+deadline,review+'复核，未完成'])
      }
    }
  }
  return found
}
