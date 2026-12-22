param([Parameter(Mandatory)][string]$Sample)
$ErrorActionPreference='Stop'
$root=(Resolve-Path -LiteralPath "$PSScriptRoot\..\.evidence").Path
if($Sample -notmatch '^analysis-[0-9]+\.xlsx$'){throw 'Only analysis samples are supported'}
$file=Get-Item -LiteralPath (Join-Path $root $Sample)
if($file.LinkType -or $file.DirectoryName -ne $root){throw 'Unexpected path'}
if(Get-Process EXCEL -ErrorAction SilentlyContinue){throw 'A separate Excel session is already open'}
$hash=(Get-FileHash -LiteralPath $file.FullName).Hash
$excel=$book=$source=$summary=$chart=$series=$null
try{
  $excel=New-Object -ComObject Excel.Application
  $excel.Visible=$false
  $excel.DisplayAlerts=$false
  $excel.AutomationSecurity=3
  $book=$excel.Workbooks.Open($file.FullName,0,$true)
  $excel.CalculateFull()
  $source=$book.Worksheets.Item('销售 明细')
  $summary=$book.Worksheets.Item('区域汇总')
  if($book.Worksheets.Count -ne 2 -or $source.Range('C2').Value2 -ne 140 -or $source.Range('C4').Value2 -ne 300){throw 'Source data mismatch'}
  if($summary.ChartObjects().Count -ne 1){throw 'Chart missing'}
  $chart=$summary.ChartObjects(1).Chart
  $series=$chart.SeriesCollection(1)
  $result=[ordered]@{
    Application=$excel.Name; Version=$excel.Version; File=$Sample; SHA256=$hash
    Formula=$summary.Range('B2').Formula; East=$summary.Range('B2').Value2
    South=$summary.Range('B3').Value2; Title=$chart.ChartTitle.Text
    Type=$chart.ChartType; Series=$series.Formula; Amounts=@($series.Values)
  }
  $result|ConvertTo-Json
  if($result.East -ne 170 -or $result.South -ne 100 -or $result.Formula -notmatch 'SUMIFS' -or
    $result.Title -ne '区域成交额' -or $result.Type -ne 51 -or $result.Series -notmatch '区域汇总' -or
    ($result.Amounts -join ',') -ne '170,100'){throw 'Incorrect Excel results or chart'}
  # Mutate only the in-memory read-only workbook, then discard the test mutation.
  $source.Range('C2').Value2=160.0
  $excel.CalculateFull()
  if($summary.Range('B2').Value2 -ne 190 -or (@($series.Values) -join ',') -ne '190,100'){throw 'Chart is not live'}
}finally{
  try{if($book){$book.Close($false)}}finally{
    if($excel){$excel.Quit()}
    foreach($item in @($series,$chart,$summary,$source,$book,$excel)){
      if($item){[void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($item)}
    }
    [GC]::Collect()
    [GC]::WaitForPendingFinalizers()
  }
}
if((Get-FileHash -LiteralPath $file.FullName).Hash -ne $hash){throw 'File changed'}
'PASS Excel recalculated 170,100 then 190,100, chart series followed, original SHA256 unchanged'
