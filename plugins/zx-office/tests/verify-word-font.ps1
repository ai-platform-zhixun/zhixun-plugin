# Check only the local synthetic copy emitted by selection-font-test.mjs.
param([Parameter(Mandatory)][string]$Sample)
$ErrorActionPreference='Stop'
if($Sample -notmatch '^word-font-[a-f0-9-]{36}\.docx$'){throw 'Expected a selection-font-test sample filename'}
$dir=Get-Item -LiteralPath (Join-Path $PSScriptRoot '../.evidence') -Force
$item=Get-Item -LiteralPath (Join-Path $dir.FullName $Sample) -Force
if($dir.LinkType -or $item.LinkType -or $item.DirectoryName -ne $dir.FullName){throw 'Invalid evidence path'}
$path=$item.FullName
$original=(Get-FileHash -LiteralPath $path).Hash
$word=$null
$doc=$null
try{
  $word=New-Object -ComObject Word.Application
  $word.Visible=$false
  $word.DisplayAlerts=0
  $word.AutomationSecurity=3
  $doc=$word.Documents.Open($path,$false,$true,$false)
  $expected='前文'+('本月核对20份数据，保留100项记录。'*13).Substring(0,234)+'后文'
  if($doc.Content.Text.TrimEnd([char]13) -cne $expected){throw 'Text or paragraphs changed'}
  foreach($part in @(@(0,2,'宋体'),@(2,236,'仿宋'),@(236,238,'宋体'))){
    $font=$doc.Range($part[0],$part[1]).Font
    Write-Output "[$($part[0]),$($part[1])) CJK=$($font.NameFarEast) ASCII=$($font.NameAscii) size=$($font.Size)"
    if($font.NameFarEast -ne $part[2] -or $font.Size -ne 14){throw 'Unexpected font or size'}
    if($part[0] -eq 2 -and $font.NameAscii -ne '仿宋'){throw 'Numbers have the wrong font'}
  }
  if($doc.Range(10,22).Font.Bold -ne -1 -or $doc.Range(0,10).Font.Bold -ne 0 -or $doc.Range(22,238).Font.Bold -ne 0){
    throw 'Bold range changed'
  }
  Write-Output "PASS Microsoft Word $($word.Version) read-only"
}finally{
  try{
    if($doc){$doc.Close(0);[void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($doc)}
  }finally{
    if($word){$word.Quit();[void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($word)}
  }
}
if($original -ne (Get-FileHash -LiteralPath $path).Hash){throw 'The sample changed during verification'}
