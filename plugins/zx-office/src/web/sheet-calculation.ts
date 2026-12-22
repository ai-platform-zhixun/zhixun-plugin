import {ICommandService,UniverInstanceType,type Workbook,CellValueType,LifecycleService,LifecycleStages,LocaleType,LogLevel,Univer,type ICellData,type IWorkbookData} from '@univerjs/core'
import {UniverFormulaEnginePlugin,SetFormulaCalculationNotificationMutation,SetTriggerFormulaCalculationStartMutation} from '@univerjs/engine-formula'
import {UniverSheetsPlugin} from '@univerjs/sheets'
import {UniverSheetsFormulaPlugin} from '@univerjs/sheets-formula'
import {verifyFormulas} from '../sheet-sources.ts'

export type FormulaCell={row:number;column:number;formula:string}
export type LocalSheet={
  id:string;name:string;rowCount:number;columnCount:number
  matrix:Record<number,Record<number,ICellData>>
  formulas:FormulaCell[]
}

// Never pass a workbook's cached formula values to the calculator. Each source
// gets a separate, disposable instance, including all its cross-sheet references.
export async function recalculate(sheets:LocalSheet[],current:()=>boolean){
  if(!sheets.some(sheet=>sheet.formulas.length))return
  const isolated=new Univer({locale:LocaleType.ZH_CN,locales:{[LocaleType.ZH_CN]:{}},logLevel:LogLevel.WARN})
  try{
    isolated.registerPlugin(UniverFormulaEnginePlugin)
    isolated.registerPlugin(UniverSheetsPlugin)
    isolated.registerPlugin(UniverSheetsFormulaPlugin)
    const snapshot:Partial<IWorkbookData>={
      id:'source',name:'只读材料',sheetOrder:sheets.map(s=>s.id),
      sheets:Object.fromEntries(sheets.map(({id,name,rowCount,columnCount,matrix})=>[
        id,{id,name,rowCount,columnCount,cellData:JSON.parse(JSON.stringify(matrix))}
      ]))
    }
    const book=isolated.createUnit<IWorkbookData,Workbook>(UniverInstanceType.UNIVER_SHEET,snapshot)
    // In browsers Univer attaches the calculation controller at Rendered. There
    // is deliberately no canvas or visible editor to advance this instance.
    const lifecycle=isolated.__getInjector().get(LifecycleService)
    if(lifecycle.stage<LifecycleStages.Rendered)lifecycle.stage=LifecycleStages.Rendered
    const commands=isolated.__getInjector().get(ICommandService)
    const deadline=Date.now()+8000
    let finished=false
    const end=commands.onCommandExecuted(command=>{
      if(command.id===SetFormulaCalculationNotificationMutation.id&&
         (command.params as {functionsExecutedState?:unknown})?.functionsExecutedState!==undefined)finished=true
    })
    try{
      await commands.executeCommand(SetTriggerFormulaCalculationStartMutation.id,
        {commands:[],forceCalculation:true},{onlyLocal:true})
      while(!finished){
        if(!current())throw Error('附件已失效。')
        if(Date.now()>deadline)throw Error('来源公式计算超时，请核对后提供数值副本。')
        await new Promise(resolve=>setTimeout(resolve,20))
      }
    }finally{end.dispose()}
    const result=book.save().sheets
    for(const sheet of sheets){
      if(!current())throw Error('附件已失效。')
      const values=await verifyFormulas('local',sheet,sheet.formulas,async({reads})=>({
        cells:reads.map(({sheetId,range:{startRow:row,startColumn:column}})=>{
          const cell=result[sheetId]?.cellData?.[row]?.[column]
          return {sheetId,row,column,formatted:'',isFormula:!!cell?.f,
            number:cell?.t===CellValueType.NUMBER&&typeof cell.v==='number'?cell.v:undefined}
        })
      }))
      for(const cell of sheet.formulas){
        const output=sheet.matrix[cell.row][cell.column]
        delete output.f
        output.v=values.get(cell) as number
        output.t=CellValueType.NUMBER
      }
    }
  }finally{isolated.dispose()}
}
