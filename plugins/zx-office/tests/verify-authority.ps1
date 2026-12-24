param([Parameter(Mandatory)][ValidatePattern('^authority-[0-9a-f-]{36}$')][string]$Prefix)
$ErrorActionPreference='Stop'
$folder=Get-Item -LiteralPath (Join-Path $PSScriptRoot '../.evidence') -Force
if($folder.LinkType){throw 'Unexpected evidence directory'}
if(Get-Process -Name WINWORD,EXCEL,POWERPNT -ErrorAction SilentlyContinue){throw 'Office is already running'}
foreach($kind in 'Word','Excel','PowerPoint'){
  $ext=@{Word='docx';Excel='xlsx';PowerPoint='pptx'}[$kind]
  $sample=Get-Item -LiteralPath (Join-Path $folder.FullName "$Prefix.$ext")
  if($sample.LinkType -or $sample.DirectoryName -ne $folder.FullName){throw 'Unexpected evidence path'}
  $path=$sample.FullName
  $hash=(Get-FileHash -LiteralPath $path).Hash
  $app=$doc=$null
  try{
    $app=New-Object -ComObject "$kind.Application"
    $app.AutomationSecurity=3
    switch($kind){
      'Word' {
        $app.DisplayAlerts=0
        $doc=$app.Documents.Open($path,$false,$true,$false)
        if($doc.Content.Text.TrimEnd([char]13) -cne ("KeepAllThree"+[char]13+"OfficeToolWrite")){throw 'Unexpected paragraph content or insertion point'}
        if($doc.Range(0,12).Font.Bold -ne -1){throw 'Missing original bold style'}
      }
      'Excel' {
        $app.DisplayAlerts=$false
        $doc=$app.Workbooks.Open($path,0,$true)
        $sheet=$doc.Worksheets.Item(1)
        if($sheet.Range('A1').Value2 -ne 123 -or $sheet.Range('C3').Value2 -ne 79){throw 'Unexpected spreadsheet values'}
      }
      'PowerPoint' {
        $doc=$app.Presentations.Open($path,-1,0,0)
        $notes=foreach($shape in $doc.Slides.Item(1).NotesPage.Shapes){
          if($shape.HasTextFrame -eq -1){$shape.TextFrame.TextRange.Text}
        }
        if($doc.Slides.Count -ne 1 -or 'OfficeToolWrite' -cnotin @($notes)){throw 'Unexpected slide count or notes'}
      }
    }
    if(!$doc.ReadOnly){throw 'Expected read-only open'}
    $version=$app.Version
  }finally{
    try{
      if($doc){if($kind -eq 'PowerPoint'){$doc.Close()}else{$doc.Close($false)}}
    }finally{
      if($app){$app.Quit()}
      $shape=$sheet=$doc=$app=$null
      [GC]::Collect()
      [GC]::WaitForPendingFinalizers()
    }
  }
  if((Get-FileHash -LiteralPath $path).Hash -ne $hash){throw 'Evidence changed'}
  Write-Output "PASS Microsoft $kind $version verified content, read-only and unchanged"
}
