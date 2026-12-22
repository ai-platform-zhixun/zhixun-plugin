import {createRequire} from 'node:module'
const xlsx=createRequire(new URL('../../../../zhixun-web/zhixun/package.json',import.meta.url))('xlsx')
export function inputs(){
  const book=xlsx.utils.book_new()
  const s=xlsx.utils.aoa_to_sheet([['编号','金额'],['001',7031],['002',7]])
  s.B2.f='B3*3'
  xlsx.utils.book_append_sheet(book,s,'报表')
  const make=()=>xlsx.write(book,{type:'buffer',bookType:'xlsx',compression:true})
  const primary=make()
  const b=xlsx.utils.book_new()
  xlsx.utils.book_append_sheet(b,xlsx.utils.aoa_to_sheet([['编号','金额'],['001',21],['002',9]]),'复核')
  const revised=xlsx.write(b,{type:'buffer',bookType:'xlsx',compression:true})
  s.B2.f='明细!A1+B3'
  xlsx.utils.book_append_sheet(book,xlsx.utils.aoa_to_sheet([[18]]),'明细')
  const cross=make()
  s.B2.f='NOW()'
  const volatile=make()
  s.B2.f='1/0'
  const bad=make()
  s.B2.f='[Other.xlsx]Sheet1!A1'
  const external=make()
  s.B2.f='SUM(明细!A1,B3)'
  const sum=make()
  book.Workbook={Sheets:[{Hidden:0},{Hidden:1}]}
  const hidden=make()
  return {primary,revised,cross,volatile,bad,external,sum,hidden}
}
