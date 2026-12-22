param(
    [Parameter(Mandatory)][string]$Python,
    [switch]$Local,
    [switch]$OpenSource
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$assets = Join-Path $root 'src/skills/committee-minutes/assets'
$doc = Join-Path $assets 'template.docx'
$expected = 2
if ($OpenSource) {
    $assets = Join-Path $root 'src/templates/open-source-review'
    $doc = Join-Path $assets 'template.docx'
    $expected = 9
}
if ($Local) {
    $assets = Join-Path $root '.evidence'
    $doc = Join-Path $assets $(if ($OpenSource) { 'open-source-review.docx' } else { 'committee-minutes.docx' })
}
$sha = (Get-FileHash -LiteralPath $doc -Algorithm SHA256).Hash.ToLowerInvariant()
$pdf = Join-Path $assets ("minutes-" + [guid]::NewGuid().ToString() + ".pdf")
try {
    $word = New-Object -ComObject Word.Application
    try {
        $word.Visible = $false
        $word.DisplayAlerts = 0
        $word.AutomationSecurity = 3
        $file = $word.Documents.Open($doc, $false, $true, $false)
        try {
            $file.Repaginate()
            if ($file.ComputeStatistics(2) -ne $expected) { throw 'Check the page count of the unfilled master' }
            $file.ExportAsFixedFormat($pdf, 17)
        } finally {
            $file.Close(0)
            [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($file)
        }
    } finally {
        $word.Quit(0)
        [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($word)
    }
    @'
import sys
from pathlib import Path
import pypdfium2 as pdf
source, sha = sys.argv[1:]
with pdf.PdfDocument(source) as doc:
    for index, page in enumerate(doc, 1):
        image = page.render(scale=1.65).to_pil()
        image.save(Path(source).with_name(f"{sha}-{index}.png"), optimize=True)
'@ | & $Python - $pdf $sha
    if ($LASTEXITCODE -ne 0) { throw 'Preview rendering failed' }
} finally {
    if (Test-Path -LiteralPath $pdf) { Remove-Item -LiteralPath $pdf }
}
