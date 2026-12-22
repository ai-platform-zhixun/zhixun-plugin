param([Parameter(Mandatory)][string]$Digest,[switch]$Draft,[switch]$Author,[switch]$Manuscript,[switch]$Handoff,[switch]$EditCopy)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../.evidence')).Path
if (([int]$Draft.IsPresent + [int]$Author.IsPresent + [int]$Manuscript.IsPresent + [int]$Handoff.IsPresent) -gt 1) { throw 'Choose one sample type' }
if ($EditCopy -and !$Draft -and !$Handoff) { throw 'Use an untracked minutes sample for the edit check' }
$prefix = if ($Handoff) { 'handoff' } elseif ($Manuscript) { 'manuscript' } elseif ($Author) { 'author' } else { 'cowriting' }
$files = @(Get-ChildItem -LiteralPath $root -File -Filter "$prefix-*.docx" | Where-Object {
    $_.Name -match ('^'+$prefix+'-[0-9a-f-]{36}\.docx$') -and !$_.LinkType -and (Get-FileHash -LiteralPath $_.FullName).Hash -eq $Digest
})
if (!$files.Count) { throw 'Expected a verified synthetic DOCX' }
# Deterministic saves in distinct probes can have the exact same digest.
$path = ($files | Sort-Object LastWriteTimeUtc -Descending | Select-Object -First 1).FullName
$copy = Join-Path $root ('recipient-'+[guid]::NewGuid()+'.docx')
$word = $null
$document = $null
try {
    $word = New-Object -ComObject Word.Application
    $word.Visible = $false
    $word.DisplayAlerts = 0
    $word.AutomationSecurity = 3
    $document = $word.Documents.Open($path, $false, $true, $false)
    $text = $document.Content.Text
    $expected = '会议听取了项目组汇报。会议仅同意在测试环境对 2 个系统开展验证，未批准接入生产环境。请项目组跟踪验证结果。'
    $revisions = $document.Revisions.Count
    if ($Author) {
        $sentence = '项目组计划在 5 个系统中开展相关的测试工作，目前正在积极进行测试的准备工作。'
        $expected = $sentence+'人工保留句。'+$sentence+'请按时反馈。'
        if (!$revisions) { throw 'Expected pending revisions' }
        for ($i = 1; $i -le $revisions; $i++) {
            if ($document.Revisions.Item($i).Author -ne '智询') { throw 'Unexpected revision author' }
        }
        $document.Revisions.AcceptAll()
        $accepted = $document.Content.Text
        if ($document.Revisions.Count -or !$accepted.Contains($sentence+'人工保留句。') -or
            !$accepted.Contains('请按时反馈。') -or $accepted.Contains($expected)) { throw 'Wrong acceptance scope' }
        $document.Close(0)
        [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($document)
        $document = $null
        $document = $word.Documents.Open($path, $false, $true, $false)
        $document.Revisions.RejectAll()
        $text = $document.Content.Text
        if ($document.Revisions.Count) { throw 'Rejection left revisions' }
    } elseif ($Draft) {
        $expected = '会议仅同意在测试环境对 2 个系统开展验证，未批准接入生产环境。'
        if (!$text.Contains('2026年11月18日') -or !$text.Contains('云桥技术中心') -or
            ([regex]::Matches($text,'方甲')).Count -ne 2 -or !$text.Contains('陈乙') -or
            ($text -replace '\s','') -notmatch '2026年第9期（总第104期）' -or !$text.Contains('【编发日期】')) {
            throw 'Missing dialogue fields or unauthorized replacement'
        }
        if (!$text.Contains('星桥组件') -or $text -notmatch '5\s*个系统' -or $text.Contains('纸舟')) { throw 'Unexpected scope' }
    }
    if ($Handoff) {
        $counts = $text -replace '系统数量(?:为|是)\s*(\d+)\s*个', '$1 个系统'
        if (!$text.Contains('清岚组件') -or !$text.Contains('人工补记：请项目组归档验证记录。') -or
            $counts -notmatch '(?<!\d)6\s*个系统' -or $counts -notmatch '(?<!\d)3\s*个系统' -or !$text.Contains('测试环境') -or
            $text -notmatch '生产[^。\r]{0,12}(不|未|暂缓|禁止)|(不|未|禁止|暂缓)[^。\r]{0,15}生产' -or
            $counts -match '石竹|星桥|5\s*个系统') { throw 'Wrong handoff or lost human edit' }
    } elseif ($Manuscript) {
        $section = $document.Sections.Item(1)
        $heading = '会议听取了项目组汇报。'
        $start = $text.IndexOf($heading)
        $first = '会议同意按申请范围上线。'
        if ($revisions -or $document.Paragraphs.Count -ne 8 -or $start -lt 0 -or !$text.Contains($expected) -or
            $document.Paragraphs.Item(3).Range.Text.Trim() -ne $first -or $text.LastIndexOf($first) -gt $start -or
            !$text.Contains("执行部门`t项目组") -or $document.Range($start,($start+$heading.Length)).Bold -ne -1 -or
            $document.Range(($start+$heading.Length),($start+$heading.Length+2)).Bold -ne 0 -or
            $document.Comments.Count -ne 1 -or $document.Comments.Item(1).Range.Text.Trim() -ne '请保留本段及其批注。' -or
            $document.Comments.Item(1).Scope.Text.Trim() -ne '保留验证记录，记录本次试点发现的问题。' -or
            !$section.Headers.Item(1).Range.Text.Contains('合成样本　仅供功能验收') -or
            !$section.Footers.Item(1).Range.Text.Contains('EDIT-204') -or
            $section.Footers.Item(1).Range.Fields.Item(1).Type -ne 33) {
            throw 'Unexpected manuscript text, emphasis, comment, header or page field'
        }
    } elseif (!$text.Contains($expected) -or $text.Contains('会议同意按申请范围上线。') -or !$text.Contains('【参会人员】')) {
        throw 'Unexpected paragraph or surrounding content'
    }
    if ($EditCopy) {
        if ($revisions -or $document.TrackRevisions) { throw 'Unexpected review state' }
        $offset = $text.IndexOf('测试环境')
        if ($offset -lt 0) { throw 'Missing test environment' }
        $document.SaveAs2($copy,16)
        if ($document.ReadOnly) { throw 'Cannot edit a new copy' }
        $document.Range($offset,($offset+4)).Text = '指定测试环境'
        $document.Save()
        $document.Close(0)
        [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($document)
        $document = $null
        $document = $word.Documents.Open($copy, $false, $true, $false)
        if ($document.Content.Text -cne $text.Insert($offset,'指定')) { throw 'Unexpected text after edit and reopen' }
    }
    $document.Repaginate()
    [PSCustomObject]@{Word=$word.Version;Pages=$document.ComputeStatistics(2);Paragraphs=$document.Paragraphs.Count;Revisions=$revisions;ReadOnly=$document.ReadOnly;SentenceAndNeighbors=$true;EditedCopyReopened=$EditCopy.IsPresent} | ConvertTo-Json -Compress
} finally {
    try {
        if ($document) {
            $document.Close(0)
            [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($document)
        }
    } finally {
        try {
            if ($word) {
                $word.Quit(0)
                [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($word)
            }
        } finally {
            if ($EditCopy -and (Test-Path -LiteralPath $copy -PathType Leaf)) {
                Remove-Item -LiteralPath $copy
            }
        }
    }
}
if ((Get-FileHash -LiteralPath $path).Hash -ne $Digest) { throw 'File changed during verification' }
