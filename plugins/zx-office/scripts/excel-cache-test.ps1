param(
  [Parameter(Mandatory)][ValidatePattern('^(cache|desktop|orders)-[0-9]+\.xlsx$')][string]$Sample,
  [string]$Python = 'python.exe'
)
$ErrorActionPreference='Stop'
$root=(Resolve-Path -LiteralPath "$PSScriptRoot\..\.evidence").Path
$file=Get-Item -LiteralPath (Join-Path $root $Sample)
if ($file.LinkType -or $file.DirectoryName -ne $root) {throw 'Use the synthetic workbook in .evidence'}
if (Get-Process EXCEL -ErrorAction SilentlyContinue) {throw 'A separate Excel session is already open'}
$hash=(Get-FileHash -LiteralPath $file.FullName).Hash
$orders=$Sample.StartsWith('orders-')
$address=if($orders){'D5'}else{'C2'}
$formula=if($orders){'=SUM(D2:D4)'}else{'=B2*20'}
$expected=if($orders){85}else{120}
$query=(Resolve-Path -LiteralPath "$PSScriptRoot\..\..\..\..\zhixun-desktop\apps\desktop\resources\office-reader\query-workbook.py").Path

# Inspect the original independently. The query accepts only a separately recalculated copy.
$probe=@'
import argparse, json, runpy, sys
from pathlib import Path
from zipfile import ZipFile
from xml.etree import ElementTree

source, query, cell, calculated = sys.argv[1:]
with ZipFile(source) as archive:
    root = ElementTree.fromstring(archive.read("xl/worksheets/sheet1.xml"))
    target = root.find(f'.//{{*}}c[@r="{cell}"]')
    cache = target.findtext("{*}v")
    formula = target.findtext("{*}f")
sql = 'SELECT _sheet, _row, "金额" FROM records WHERE _row=' + cell[1:]
summarize = runpy.run_path(query)["summarize"]
args = argparse.Namespace(source=Path(source), header_row=1, query=sql, scope_file=None, export=None)
assert summarize(args)["formulaCheck"]["status"] == "needsRecalculation"
args.calculated = Path(calculated)
result = summarize(args)
assert result["formulaCheck"]["status"] == "verified", result.get("formulaCheck")
row, = result["rows"]
print(json.dumps(dict(cached=cache, formula=formula, queried=row[2])))
'@
$calculated=Join-Path $root ("recalculated-"+[guid]::NewGuid().ToString('N')+".xlsx")
$excel=$books=$book=$sheets=$sheet=$cell=$null
try {
  $excel=New-Object -ComObject Excel.Application
  $excel.Visible=$false
  $excel.DisplayAlerts=$false
  $excel.AutomationSecurity=3
  $books=$excel.Workbooks
  $book=$books.Open($file.FullName,0,$true)
  if (!$book.ReadOnly) {throw 'Expected a read-only workbook'}
  $excel.CalculateFullRebuild()
  $book.SaveCopyAs($calculated)
  $previousEncoding=$OutputEncoding
  try {
    $OutputEncoding=[Text.UTF8Encoding]::new($false)
    $json=$probe | & $Python -X utf8 -B - $file.FullName $query $address $calculated
    if ($LASTEXITCODE) {throw 'Workbook query failed'}
    $read=$json | ConvertFrom-Json
  } finally {
    $OutputEncoding=$previousEncoding
  }
  $sheets=$book.Worksheets
  $sheet=$sheets.Item(1)
  $cell=$sheet.Range($address)
  $result=[ordered]@{File=$Sample; SHA256=$hash; Version=$excel.Version; Cell=$address; Formula=$cell.Formula
    Excel=$cell.Value2; Cached=$read.cached; Query=$read.queried; Expected=$expected}
} finally {
  try {
    if($book){$book.Close($false)}
  } finally {
    if(Test-Path -LiteralPath $calculated){Remove-Item -LiteralPath $calculated}
    if($excel){$excel.Quit()}
    foreach($item in @($cell,$sheet,$sheets,$book,$books,$excel)){
      if($null -ne $item){[void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($item)}
    }
  }
}
if ((Get-FileHash -LiteralPath $file.FullName).Hash -ne $hash) {throw 'Source changed'}
$result|ConvertTo-Json
if ($result.Formula -ne $formula -or ('='+$read.formula) -ne $formula -or $result.Excel -ne $expected -or
    $null -eq $result.Cached -or [double]$result.Cached -ne $expected -or $result.Query -ne $expected) {
  throw 'Formula, saved result, desktop query or Excel value differs from the independent expectation'
}
