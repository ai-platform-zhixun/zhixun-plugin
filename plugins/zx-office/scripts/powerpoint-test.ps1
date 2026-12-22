param([Parameter(Mandatory)][string]$Sample, [switch]$CompleteDeck,
  [ValidateSet(2,4,10,20,35)][int]$ExpectedPages=4)
$ErrorActionPreference='Stop'
$root=(Resolve-Path -LiteralPath "$PSScriptRoot\..\.evidence").Path
if($Sample -notmatch '^slides-[0-9]+\.pptx$'){throw 'Only synthetic PPTX samples are supported'}
$file=Get-Item -LiteralPath (Join-Path $root $Sample)
if($file.LinkType -or $file.DirectoryName -ne $root){throw 'Unexpected path'}
if(Get-Process POWERPNT -ErrorAction SilentlyContinue){throw 'A separate PowerPoint session is open'}
$hash=(Get-FileHash -LiteralPath $file.FullName).Hash
$app=$deck=$slide=$shape=$range=$null
try {
  $app=New-Object -ComObject PowerPoint.Application
  $app.AutomationSecurity=3
  $deck=$app.Presentations.Open($file.FullName,-1,0,0)
  if($CompleteDeck){
    if($deck.Slides.Count -ne $ExpectedPages){throw "Expected $ExpectedPages slides"}
    $width=$deck.PageSetup.SlideWidth
    $height=$deck.PageSetup.SlideHeight
    $findings=[System.Collections.Generic.List[string]]::new()
    $textCount=0
    for($page=1;$page -le $deck.Slides.Count;$page++){
      $slide=$deck.Slides.Item($page)
      $slide.Export((Join-Path $root "$Sample-page-$page.png"),'PNG',800,450)
      $first=$null
      $boxes=@()
      for($i=1;$i -le $slide.Shapes.Count;$i++){
        $shape=$slide.Shapes.Item($i)
        if($shape.HasTextFrame -ne -1 -or $shape.TextFrame.HasText -ne -1){continue}
        $range=$shape.TextFrame.TextRange
        if(!$range.Text.Trim()){continue}
        $textCount++
        if(!$first){$first=$shape}
        $x=$range.BoundLeft
        $y=$range.BoundTop
        $r=$x+$range.BoundWidth
        $b=$y+$range.BoundHeight
        if($x -lt -1 -or $y -lt -1 -or $r -gt ($width+1) -or $b -gt ($height+1)){
          $findings.Add("page=$page object=$i outside")
        }
        if($range.BoundWidth -gt ($shape.Width+3) -or $range.BoundHeight -gt ($shape.Height+3)){
          $findings.Add("page=$page object=$i overflow")
        }
        $lines=$range.Lines().Count
        if($lines -gt 1 -and $range.Lines($lines,1).Text.Trim() -match '^[\u4e00-\u9fff，。；：]$'){
          $findings.Add("page=$page object=$i orphan")
        }
        foreach($prev in $boxes){
          $dx=[Math]::Min($r,$prev.r)-[Math]::Max($x,$prev.x)
          $dy=[Math]::Min($b,$prev.b)-[Math]::Max($y,$prev.y)
          if($dx -gt 2 -and $dy -gt 2){$findings.Add("page=$page objects=$i,$($prev.id) overlap")}
        }
        $boxes+=@{id=$i;x=$x;y=$y;r=$r;b=$b}
      }
      if(!$first){throw "No editable text on slide $page"}
      $first.TextFrame.TextRange.Text="可编辑测试 $page"
      if($first.TextFrame.TextRange.Text -ne "可编辑测试 $page"){throw 'Text edit failed'}
      Write-Output "PASS editable text on slide $page"
    }
    $findings | ForEach-Object {Write-Output "REVIEW $_"}
    Write-Output "PowerPoint inspected $textCount text shapes, $($findings.Count) layout findings"
  }else{
  if($deck.Slides.Count -ne 3){throw 'Expected exactly three slides'}
  $slide=$deck.Slides.Item(3)
  $text=@()
  $edited=$false
  for($i=1;$i -le $slide.Shapes.Count;$i++){
    $shape=$slide.Shapes.Item($i)
    if($shape.HasTextFrame -eq -1 -and $shape.TextFrame.HasText -eq -1){
      $range=$shape.TextFrame.TextRange
      $text+=$range.Text
      if($range.Text.Contains('交付复盘')){
        $range.Text='复盘标题编辑测试'
        $edited=$true
        if($shape.TextFrame.TextRange.Text -ne '复盘标题编辑测试'){throw 'Text edit failed'}
      }
    }
  }
  if(!$edited){throw 'No editable title found'}
  if(($text -join '') -notmatch '交付复盘' -or ($text -join '') -notmatch '试运行'){throw 'Slide text missing'}
  Write-Output "PASS PowerPoint opened 3 slides, editable third slide ($($text.Count) text shapes)"
  }
} finally {
  if($deck){$deck.Saved=-1;$deck.Close()}
  if($app -and $app.Presentations.Count -eq 0){$app.Quit()}
  foreach($value in @($range,$shape,$slide,$deck,$app)){
    if($value -and [Runtime.InteropServices.Marshal]::IsComObject($value)){
      [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($value)
    }
  }
}
if((Get-FileHash -LiteralPath $file.FullName).Hash -ne $hash){throw 'Sample changed'}
Write-Output "PASS original SHA256 unchanged $hash"
