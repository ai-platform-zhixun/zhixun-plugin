param([Parameter(Mandatory)][ValidatePattern('^Word-(open-source-review-)?[A-Z]\d+-[a-f0-9-]+$')][string]$Run)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../../运行记录')).Path
$folder = Get-Item -LiteralPath (Join-Path $root "$Run/证据")
if ($folder.LinkType -or $folder.Parent.LinkType -or $folder.Parent.Parent.FullName -ne $root) { throw 'Invalid evidence folder' }
$proof = Get-Content -Encoding utf8 -Raw -LiteralPath (Join-Path $folder.FullName '工作台.json') | ConvertFrom-Json
if (!$proof.completed -or !$proof.live -or $proof.profile -ne 'open-source-review' -or $proof.run -ne $Run) { throw 'Expected completed assessment' }
$item = $proof.files[-1]
if ($item.name -ne "$Run-$($item.turn).docx") { throw 'Unexpected name' }
$file = Get-Item -LiteralPath (Join-Path $folder.FullName $item.name)
if ($file.LinkType -or (Get-FileHash -LiteralPath $file.FullName).Hash -ne $item.hash) { throw 'Input changed' }
$copy = Join-Path $folder.FullName ('Word-复核-' + [guid]::NewGuid().ToString('N') + '.docx')
$word = $doc = $null
try {
    Copy-Item -LiteralPath $file.FullName -Destination $copy
    $word = New-Object -ComObject Word.Application
    $word.Visible = $false
    $word.DisplayAlerts = 0
    $word.AutomationSecurity = 3
    $doc = $word.Documents.Open($copy, $false, $false, $false)
    if ($doc.ReadOnly -or $doc.Tables.Count -ne 13 -or $doc.TablesOfContents.Count -ne 1) { throw 'Word tables or TOC unavailable' }
    $doc.Repaginate()
    $toc = $doc.TablesOfContents.Item(1)
    $before = $toc.Range.Text
    $toc.Update()
    $doc.Repaginate()
    $toc.UpdatePageNumbers()
    $doc.Repaginate()
    $result = [ordered]@{
        input = $item.name
        sha256 = $item.hash
        version = $word.Version
        tables = $doc.Tables.Count
        toc = $doc.TablesOfContents.Count
        tocChanged = $before -ne $toc.Range.Text
        pages = $doc.ComputeStatistics(2)
        footerFields = $doc.Sections.Item(1).Footers.Item(1).Range.Fields.Count
        cellEdit = $false
    }
    $first = $doc.Tables.Item(2).Cell(2,2)
    $first.Range.InsertBefore('复核样本')
    if (!$first.Range.Text.StartsWith('复核样本')) { throw 'Cannot edit table' }
    $result.cellEdit = $true
    $doc.Close(0)
    [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($doc)
    $doc = $null
    if ((Get-FileHash -LiteralPath $file.FullName).Hash -ne $item.hash) { throw 'Original changed' }
    $result | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $folder.FullName 'Microsoft-Word.json') -Encoding utf8NoBOM
    $result | ConvertTo-Json -Compress
} finally {
    try {
        if ($doc) { $doc.Close(0); [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($doc) }
    } finally {
        if ($word) { $word.Quit(0); [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($word) }
        if (Test-Path -LiteralPath $copy) {
            $temp = Get-Item -LiteralPath $copy
            if (!$temp.LinkType -and $temp.DirectoryName -eq $folder.FullName) { Remove-Item -LiteralPath $temp.FullName }
        }
    }
}
