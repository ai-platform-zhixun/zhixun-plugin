param([Parameter(Mandatory)][ValidatePattern('^(staff|progress|training|charts|limits|task-template|task-template-hr)-\d+\.xlsx$')][string]$Sample)
$ErrorActionPreference='Stop'
$lab=(Resolve-Path -LiteralPath "$PSScriptRoot\..\.evidence").Path
$file=Get-Item -LiteralPath (Join-Path $lab $Sample)
if($file.LinkType -or $file.DirectoryName -ne $lab){throw 'Unexpected path'}
if(Get-Process -Name EXCEL -ErrorAction SilentlyContinue){throw 'Excel is already open'}
$hash=(Get-FileHash -LiteralPath $file.FullName).Hash
$excel=$books=$book=$sheets=$source=$summary=$objects=$chart=$series=$cell=$null
try{
  $excel=New-Object -ComObject Excel.Application
  $excel.Visible=$false
  $excel.DisplayAlerts=$false
  $excel.AutomationSecurity=3
  $books=$excel.Workbooks
  $book=$books.Open($file.FullName,0,$true)
  if(!$book.ReadOnly){throw 'Expected read-only mode'}
  $excel.CalculateFull()
  $sheets=$book.Worksheets
  $result=[ordered]@{version=$excel.Version;file=$Sample;sha256=$hash}
  $hr=$Sample.StartsWith('training-')
  if($Sample.StartsWith('staff-')){
    $expected=Get-Content -LiteralPath "$lab\staff\expected.json" -Raw -Encoding utf8|ConvertFrom-Json -AsHashtable
    $summary=$sheets.Item('人力核查')
    $people=$sheets.Item('培训覆盖')
    $source=$sheets.Item('待核明细')
    $totals=$summary.UsedRange.Value2
    $coverage=$people.UsedRange.Value2
    $issues=$source.UsedRange.Value2
    if($totals.GetLength(0) -ne 4 -or $issues.GetLength(0) -ne 1+$expected.issues.Count -or
       $coverage.GetLength(0) -ne 1+$expected.coverage.Count){throw 'Unexpected row count'}
    for($i=2;$i -le 4;$i++){
      if($totals[$i,4] -ne $expected.counts[$totals[$i,1]]){throw "Mismatch on summary row $i"}
    }
    $result.people=$expected.coverage.Count
    $result.issues=$expected.issues.Count
    for($i=2;$i -le $coverage.GetLength(0);$i++){
      if($coverage[$i,1] -isnot [string]){throw "Numeric personnel ID at $i"}
      for($j=1;$j -le 8;$j++){
        if([string]$coverage[$i,$j] -cne [string]$expected.coverage[$i-2][$j-1]){throw "Mismatch at $i,$j"}
      }
    }
    $actual=for($i=2;$i -le $issues.GetLength(0);$i++){
      @($issues[$i,1],$issues[$i,2],$issues[$i,3],$issues[$i,4],$issues[$i,7],$issues[$i,8]) -join '|'
    }
    $planned=$expected.issues|ForEach-Object {$_ -join '|'}
    if(Compare-Object -ReferenceObject $planned -DifferenceObject $actual -CaseSensitive){throw 'Issue or source mismatch'}
    $cell=$people.Range('H2')
    $cell.Value2='人工复核'
    if($cell.Value2 -cne '人工复核'){throw 'Unable to edit copy in memory'}
    $result.editable=$true
  }elseif($hr -or $Sample.StartsWith('progress-')){
    $source=$sheets.Item('任务明细')
    $summary=$sheets.Item('部门进度')
    $objects=$summary.ChartObjects()
    if($objects.Count -ne 1){throw 'Missing chart'}
    $chart=$objects.Item(1).Chart
    if($chart.ChartType -ne 57 -or $chart.SeriesCollection().Count -ne 4 -or $chart.ChartTitle.Text -ne '各部门任务进度（件）'){throw 'Unexpected chart'}
    $cell=$source.Range('D2')
    $firstId=if($hr){'00001'}else{'0001'}
    if($cell.Value2 -ne '已完成' -or $source.Range('B2').Value2 -cne $firstId){throw 'Incorrect source'}
    if($hr){
      $people=$sheets.Item('人员进度')
      if($people.Range('H2').Value2 -ne '已完成' -or $summary.Range('B7').Value2 -ne 1124 -or
        $summary.Range('G7').Value2 -ne 1485 -or [math]::Abs($summary.Range('H7').Value2-1124/1485) -gt 1e-10){throw 'Training counts'}
      $result.people=@($people.Range('H2:H501').Value2|Group-Object|ForEach-Object {"$($_.Name)=$($_.Count)"})
      if((($result.people|Sort-Object) -join ',') -ne ((@('待核=5','无应办=5','需跟进=242','已完成=248')|Sort-Object) -join ',')){throw ($result.people -join ',')}
    }elseif($summary.Range('B7').Value2 -ne 216 -or $summary.Range('G7').Value2 -ne 416 -or
        [Math]::Abs($summary.Range('H7').Value2 - 216/416) -gt 1e-10 -or $summary.Range('H6').Text -ne ''){throw 'Incorrect totals'}
    $result.before=$summary.Range('B7').Value2
    $expected=@('66,58,51,41,0','21,21,26,30,0','20,24,24,30,0','1,1,1,1,0')
    if($hr){$expected=@('261,243,225,206,189','14,33,51,69,86','21,20,20,21,21','1,1,1,1,1')}
    for($i=1;$i -le 4;$i++){
      $series=$chart.SeriesCollection($i)
      if($series.Formula -notmatch '部门进度' -or (@($series.Values) -join ',') -ne $expected[$i-1]){throw "Series $i"}
      [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($series)
      $series=$null
    }
    $pdf=Join-Path $lab ($Sample+'.pdf')
    if(!(Test-Path -LiteralPath $pdf)){
      $summary.ExportAsFixedFormat(0,$pdf)
    }
    $cell.Value2='进行中'
    $excel.CalculateFull()
    $result.after=$summary.Range('B7').Value2
    $result.series=@($chart.SeriesCollection(1).Values)
    if($hr){
      if($result.after -ne 1123 -or $people.Range('H2').Value2 -ne '需跟进' -or ($result.series -join ',') -ne '260,243,225,206,189' -or
        (@($chart.SeriesCollection(2).Values) -join ',') -ne '15,33,51,69,86'){throw 'Training links'}
    }elseif($result.after -ne 215 -or ($result.series -join ',') -ne '65,58,51,41,0' -or
        (@($chart.SeriesCollection(2).Values) -join ',') -ne '22,21,26,30,0'){throw 'Chart not linked'}
  }elseif($Sample.StartsWith('limits-')){
    $source=$sheets.Item(1)
    $objects=$source.ChartObjects()
    if($objects.Count -ne 1){throw 'Unexpected number of charts'}
    $chart=$objects.Item(1).Chart
    $series=$chart.SeriesCollection(1)
    $cell=$source.Range('B1000')
    $result.points=@($series.Values).Count
    $result.last=@($series.Values)[-1]
    if($result.points -ne 999 -or $result.last -ne 999 -or $cell.Value2 -ne 999){throw 'Last point missing'}
    $cell.Value2=1001.0
    $excel.CalculateFull()
    $result.changed=@($series.Values)[-1]
    if($result.changed -ne 1001){throw 'Last point did not update'}
  }elseif($Sample.StartsWith('task-template-')){
    $source=$sheets.Item(1)
    $range=if($Sample.StartsWith('task-template-hr')){'A1:G1'}else{'A1:F1'}
    $result.headers=@($source.Range($range).Value2|ForEach-Object {$_})
    $wanted=if($range -eq 'A1:G1'){'部门,工号,姓名,培训状态,课程编号,课程名称,计划完成日期'}else{'部门,任务编号,任务名称,状态,计划完成日期,批次'}
    if(($result.headers -join ',') -ne $wanted){throw 'Wrong template fields'}
  }else{
    $source=$sheets.Item(1)
    $objects=$source.ChartObjects()
    if($objects.Count -ne 9){throw 'Expected nine chart objects'}
    $result.types=@(foreach($item in $objects){
      $c=$item.Chart
      $types=@(foreach($s in $c.SeriesCollection()){$s.ChartType})
      if(!$types.Count){throw 'Missing series'}
      $types -join '/'
    })
    if(($result.types -join ',') -ne '51/51,57/57,4/4,1/1,5,72,81/81,-4120,51/4'){throw ($result.types -join ',')}
  }
}finally{
  try{if($book){$book.Close($false)}}finally{
    if($excel){$excel.Quit()}
    foreach($item in @($people,$cell,$series,$chart,$objects,$summary,$source,$sheets,$book,$books,$excel)){
      if($null -ne $item){[void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($item)}
    }
    [GC]::Collect()
    [GC]::WaitForPendingFinalizers()
  }
}
if((Get-FileHash -LiteralPath $file.FullName).Hash -ne $hash){throw 'File changed'}
$result|ConvertTo-Json
