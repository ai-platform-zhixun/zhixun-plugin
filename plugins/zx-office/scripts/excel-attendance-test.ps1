param([Parameter(Mandatory)][ValidatePattern('^(attendance|reconcile)-\d+\.xlsx$')][string]$Sample)
$ErrorActionPreference='Stop'
$lab=(Resolve-Path -LiteralPath "$PSScriptRoot\..\.evidence").Path
$source=Get-Item -LiteralPath (Join-Path $lab $Sample)
if($source.LinkType -or $source.DirectoryName -ne $lab){throw 'Unexpected synthetic workbook'}
if(Get-Process -Name EXCEL -ErrorAction SilentlyContinue){throw 'An Excel session is already active'}
$finance=$Sample.StartsWith('reconcile-')
if(!$finance){$expected=Get-Content -LiteralPath "$lab\attendance-e03\expected.json" -Raw |ConvertFrom-Json}
$before=(Get-FileHash -LiteralPath $source.FullName).Hash
$excel=$books=$book=$sheets=$sheet=$data=$fn=$minutes=$ids=$state=$null
try{
  $excel=New-Object -ComObject Excel.Application
  $excel.Visible=$false
  $excel.DisplayAlerts=$false
  $excel.AutomationSecurity=3
  $books=$excel.Workbooks
  $book=$books.Open($source.FullName,0,$true)
  if(!$book.ReadOnly){throw 'Expected read-only mode'}
  $sheets=$book.Worksheets
  if($finance){
    $sheet=$sheets.Item('双方核平')
    $data=$sheet.Range("A2:K2")
    $values=$data.Value2
    $expected=@(200,149,140,60,9,0,0,2,0)
    for($i=0;$i -lt $expected.Count;$i++){
      if($values[1,($i+3)] -isnot [double] -or $values[1,($i+3)] -ne $expected[$i]){throw "Invalid balance column $i"}
    }
    $matched=$sheets.Item('匹配明细')
    $diff=$sheets.Item('差异清单')
    $fn=$excel.WorksheetFunction
    $ids=$matched.Range("D2:D7")
    $paid=$matched.Range("J2:J7")
    $due=$diff.Range("K2:K3")
    $extra=$diff.Range("L2:L3")
    $codes=$ids.Value2
    if($codes[1,1] -cne '001' -or $codes[4,1] -cne '1' -or $codes[4,1] -isnot [string]){throw 'Bill identifiers changed'}
    if($fn.Sum($paid) -ne 140 -or $fn.Sum($due) -ne 60 -or $fn.Sum($extra) -ne 9){throw 'Detail totals differ'}
    $receipt=[ordered]@{file=$Sample;excel=$excel.Version;due=$values[1,3];net=$values[1,4];matched=$values[1,5];outstanding=$values[1,6];unallocated=$values[1,7];sha256=$before}
  }else{
    $sheet=$sheets.Item('合并明细')
    $end=$expected.rows+1
    $data=$sheet.Range("A2:J$end")
    $values=$data.Value2
    $fn=$excel.WorksheetFunction
    $minutes=$sheet.Range("F2:F$end")
    $ids=$sheet.Range("A2:A$end")
    $state=$sheet.Range("E2:E$end")
    $sum=$fn.Sum($minutes)
    $rows=$fn.CountA($state)
    $blank=$fn.CountBlank($minutes)
    $missing=$fn.CountBlank($ids)
    if($sum -ne $expected.minutes -or $rows -ne $expected.rows -or $blank -ne $expected.states.缺卡 -or $missing -ne $expected.empty){throw 'Excel totals differ'}
    foreach($entry in $expected.states.PSObject.Properties){
      if($fn.CountIf($state,$entry.Name) -ne $entry.Value){throw 'Status count differs'}
    }
    if($values[1,1] -isnot [string] -or $values[1,1] -cne '00001' -or $values[$expected.rows,1] -cne '99999' -or $values[$expected.rows,10] -ne 3102){throw 'Identifier or lineage differs'}
    $receipt=[ordered]@{file=$Sample;excel=$excel.Version;rows=$rows;minutes=$sum;missingPunches=$blank;emptyId=$missing;firstId=$values[1,1];lastId=$values[$expected.rows,1];sha256=$before}
  }
}finally{
  try{if($book){$book.Close($false)}}finally{
    if($excel){$excel.Quit()}
    foreach($item in @($paid,$due,$extra,$matched,$diff,$minutes,$ids,$state,$fn,$data,$sheet,$sheets,$book,$books,$excel)){
      if($null -ne $item){[void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($item)}
    }
  }
}
if((Get-FileHash -LiteralPath $source.FullName).Hash -ne $before){throw 'Workbook changed'}
$receipt|ConvertTo-Json
