# Verify the synthetic report on local Word, without updating the original.
param([Parameter(Mandatory)][string]$Sample,[Parameter(Mandatory)][string]$Digest)
$ErrorActionPreference='Stop'
$source=Get-Item -LiteralPath $Sample
if($source.LinkType -or $source.Extension -ne '.docx' -or (Get-FileHash -LiteralPath $source.FullName).Hash -ne $Digest){throw 'Unverified sample'}
$dir=Join-Path $PSScriptRoot '../.evidence'
$run=New-Item -ItemType Directory -Path (Join-Path $dir ('toc-'+[guid]::NewGuid()))
$word=$null
function Read-TocSnapshot($doc,[string]$stage){
  $doc.Repaginate()
  if($doc.TablesOfContents.Count -ne 1){throw 'Expected one dynamic TOC'}
  $toc=$doc.TablesOfContents.Item(1)
  $rows=@()
  $doc.Bookmarks.ShowHidden=$true
  foreach($p in $toc.Range.Paragraphs){
    $label=$p.Range.Text.Trim()
    if(!$label){continue}
    $parts=$label -split "\x09"
    $title=$parts[0..($parts.Count-2)] -join ' '
    $page=$parts[-1]
    $destination=''
    $jump=''
    $actual=0
    $landed=0
    if($p.Range.Hyperlinks.Count){
      $link=$p.Range.Hyperlinks.Item(1)
      $bookmark=$link.SubAddress
      if(!$link.Address -and $bookmark -match '^_Toc\d+$' -and $doc.Bookmarks.Exists($bookmark)){
        $target=$doc.Bookmarks.Item($bookmark).Range
        $destination=$target.Paragraphs.Item(1).Range.Text.Trim()
        $target.Collapse(1)
        $actual=$target.Information(1)
        $p.Range.Select()
        $link.Follow()
        $jump=$word.Selection.Paragraphs.Item(1).Range.Text.Trim()
        $landed=$word.Selection.Information(1)
      }
    }
    $rows+=[pscustomobject]@{title=$title;page=$page;destination=$destination;actual=$actual;jump=$jump;landed=$landed
      titleMatch=($destination -and ($title -replace '\s','').EndsWith(($destination -replace '\s','')))
      correctPage=($page -eq [string]$actual);correctJump=($jump -and $jump -eq $destination -and $landed -eq $actual)}
  }
  $footer=0
  foreach($section in $doc.Sections){foreach($f in $section.Footers){if($f.Exists){$footer+=$f.Range.Fields.Count}}}
  if(!$rows.Count -or !$footer){throw 'TOC entries or dynamic footer lost'}
  if($stage -ne 'first' -and ($rows | Where-Object {-not ($_.titleMatch -and $_.correctPage -and $_.correctJump)})){
    throw "Incorrect TOC after $stage"
  }
  [pscustomobject]@{stage=$stage;word=$word.Version;digest=$Digest;pages=$doc.ComputeStatistics(2);footerFields=$footer;entries=$rows} | ConvertTo-Json -Depth 5 -Compress
}
try{
  $word=New-Object -ComObject Word.Application
  $word.Visible=$false
  $word.DisplayAlerts=0
  $word.AutomationSecurity=3
  foreach($stage in 'first','refresh','reopen'){
    $doc=$null
    $path=Join-Path $run.FullName $(if($stage -eq 'first'){'first.docx'}else{'refresh.docx'})
    if($stage -ne 'reopen'){Copy-Item -LiteralPath $source.FullName -Destination $path}
    try{
      $doc=$word.Documents.Open($path,$false,($stage -ne 'refresh'),$false)
      if($stage -eq 'refresh'){
        $doc.TablesOfContents.Item(1).Update()
        $doc.Repaginate()
        $doc.TablesOfContents.Item(1).UpdatePageNumbers()
        $doc.Save()
      }
      Read-TocSnapshot $doc $stage
    }finally{if($doc){$doc.Close(0)}}
  }
}finally{
  if($word){$word.Quit()}
  foreach($name in 'first.docx','refresh.docx'){
    $path=Join-Path $run.FullName $name
    if(Test-Path -LiteralPath $path){Remove-Item -LiteralPath $path}
  }
  [IO.Directory]::Delete($run.FullName,$false)
  if((Get-FileHash -LiteralPath $source.FullName).Hash -ne $Digest){throw 'Sample changed'}
}
