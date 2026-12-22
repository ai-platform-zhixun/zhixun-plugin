param([Parameter(Mandatory)][string]$Directory,[switch]$WithTools,[switch]$LiveWrite,[switch]$WithMerged)
$ErrorActionPreference='Stop'
$base=(Resolve-Path -LiteralPath "$PSScriptRoot\..\.evidence\office-dual-runtime").Path
$folder=Get-Item -LiteralPath $Directory
if($folder.LinkType -or $folder.Parent.FullName -ne $base -or $folder.Name -notmatch '^verify-[a-zA-Z0-9]{6}$'){
  throw 'Expected a temporary browser test directory'
}
if(Get-Process -Name WINWORD,EXCEL,POWERPNT -ErrorAction SilentlyContinue){
  throw 'A separate Office session is open'
}
$cases=@('manual')
if($WithTools){$cases+='tools'}
foreach($kind in 'Word','Excel','PowerPoint'){
  $ext=@{Word='docx';Excel='xlsx';PowerPoint='pptx'}[$kind]
  $app=$null
  try{
    $app=New-Object -ComObject "$kind.Application"
    $app.AutomationSecurity=3
    if($kind -eq 'Word'){$app.DisplayAlerts=0}
    if($kind -eq 'Excel'){$app.DisplayAlerts=$false}
    $selected=$cases
    if($kind -eq 'Excel' -and $WithMerged){$selected=$cases+@('merged')}
    foreach($case in $selected){
      $sample=Get-Item -LiteralPath (Join-Path $folder.FullName "$case.$ext")
      if($sample.LinkType -or $sample.DirectoryName -ne $folder.FullName){throw 'Unexpected Office file'}
      $file=$sample.FullName
      $digest=(Get-FileHash -LiteralPath $file).Hash
      $expected=if($case -eq 'manual'){'WebAcceptance'}else{'OfficeToolWrite'}
      $doc=$null
      try{
        switch($kind){
          'Word' {
            $doc=$app.Documents.Open($file,$false,$true,$false)
            if($LiveWrite -and $case -eq 'tools'){
              $body=$doc.Content.Text
              if(!$body.Contains('KeepAllThree') -or !$body.Contains('周三') -or $body.IndexOf($expected) -le $body.IndexOf('KeepAllThree')){throw 'Incorrect Word insertion'}
            }
            if(!$doc.Content.Text.Contains($expected)){throw "Missing paragraph in $case"}
          }
          'Excel' {
            $doc=$app.Workbooks.Open($file,0,$true)
            $sheet=$doc.Worksheets.Item(1)
            $sheet.Calculate()
            if($LiveWrite -and $case -eq 'tools' -and $sheet.Range('A1').Value2 -ne 123){throw 'Changed A1'}
            if($case -eq 'merged'){
              if($sheet.Range('B1').Formula -ne '=A1*3' -or $sheet.Range('B1').Value2 -ne 15){throw 'Merged workbook lost the target formula'}
              $data=$doc.Worksheets.Item('合并明细').Range('A1:E5').Value2
              if($data[2,1] -cne '001' -or $data[2,2] -ne 21 -or $data[5,2] -ne 9 -or
                 $data[2,3] -notlike '原表-*.xlsx' -or $data[5,3] -notlike '核对表-*.xlsx' -or
                 $data[2,4] -ne '报表' -or $data[5,4] -ne '复核' -or $data[2,5] -ne 2 -or $data[5,5] -ne 3){
                throw 'Merged values or provenance changed in Excel'
              }
            }elseif($case -eq 'manual'){
              if($sheet.Range('B1').Formula -ne '=A1*3' -or $sheet.Range('B1').Value2 -ne 15){throw 'Incorrect B1 formula or value'}
            }elseif($sheet.Range('C3').Value2 -ne 79){throw 'Incorrect C3'}
          }
          'PowerPoint' {
            $doc=$app.Presentations.Open($file,-1,0,0)
            $notes=foreach($shape in $doc.Slides.Item(1).NotesPage.Shapes){
              if($shape.HasTextFrame -eq -1){$shape.TextFrame.TextRange.Text}
            }
            if($LiveWrite -and $case -eq 'tools' -and !(($notes -join ' ').Contains('周四'))){throw 'Incorrect notes'}
            if(!(($notes -join ' ').Contains($expected))){throw "Missing speaker notes in $case"}
          }
        }
        if(!$doc.ReadOnly){throw 'Office opened a writable document'}
      }finally{
        if($null -ne $doc){
          if($kind -eq 'PowerPoint'){$doc.Close()}else{$doc.Close($false)}
        }
        $shape=$sheet=$doc=$null
      }
      if((Get-FileHash -LiteralPath $file).Hash -ne $digest){throw 'Office modified the download'}
      Write-Output "PASS Microsoft $kind $($app.Version) $case content, read-only and unchanged"
    }
  }finally{
    if($null -ne $app){$app.Quit()}
    $app=$null
    [GC]::Collect()
    [GC]::WaitForPendingFinalizers()
  }
}
