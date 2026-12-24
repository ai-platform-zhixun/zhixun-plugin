param([Parameter(Mandatory)][string]$Path, [int]$OwnerPid = 0, [switch]$Cancel, [switch]$Attendance)
$ErrorActionPreference='Stop'
$lab = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..\.evidence')).Path
if($Attendance){
  $group=if($Path -match '^模拟((人员核对|日常出勤|年度培训)\.xlsx|预览-[a-f0-9-]{36}\.(csv|png))'){'staff'}elseif($Path -match '^(应收台账|银行流水|更正流水|待核流水)\.xlsx'){'finance-e04'}elseif($Path -match '^0[1-5]-模拟(交易服务|结算支持|交割服务|技术支持|综合管理)组'){'training-e56'}elseif($Path -match '^0[1-5]-模拟'){'tasks-e56'}else{'attendance-e03'}
  $corpus=Get-Item -LiteralPath (Join-Path $lab $group) -Force
  if($corpus.LinkType -or !$corpus.PSIsContainer){throw 'Invalid synthetic source directory'}
  $names=$Path.Split('|')
  if($names.Count -gt 6){throw 'Too many test files'}
  $target=($names|ForEach-Object {
    if($_ -notmatch '^模拟预览-[a-f0-9-]{36}\.(csv|png)$' -and $_ -notmatch '^(模拟(人员核对|日常出勤|年度培训)|0[1-5]-模拟(综合协调|运行保障|会员服务|培训组织|资料归档|交易服务|结算支持|交割服务|技术支持|综合管理)组|00-考勤基准|0[1-5]-部门考勤|旧缓存|未缓存|工时明细|除零|损坏|应收台账|银行流水|更正流水|待核流水)\.xlsx$'){throw 'Unexpected workbook'}
    $source=Get-Item -LiteralPath (Join-Path $corpus.FullName $_) -Force
    if($source.LinkType -or $source.DirectoryName -ne $corpus.FullName){throw 'Invalid synthetic workbook'}
    '"'+$source.FullName+'"'
  }) -join ' '
}else{
$target = [IO.Path]::GetFullPath($Path)
if ([IO.Path]::GetDirectoryName($target) -ne $lab -or ([IO.Path]::GetFileName($target) -notmatch '^(?:cowriting-draft|handoff)-[a-f0-9-]{36}\.txt$' -and [IO.Path]::GetExtension($target) -notin @('.docx','.xlsx','.pptx','.mm','.xmind','.png','.svg'))) {
  throw 'Only synthetic office and mind map samples under .evidence are supported'
}
}
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
if ($OwnerPid) {
  $runtime = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..\dist\engine\shell')).Path
  $processes = @(Get-CimInstance Win32_Process -Filter "Name='electron.exe' AND ParentProcessId=$OwnerPid" | Where-Object {
    $_.CommandLine -and $_.CommandLine.Contains($runtime) -and $_.CommandLine.Contains('--web-only') -and !$_.CommandLine.Contains('--type=')
  })
} else {
  $runner = [int]$env:ZX_OFFICE_TEST_RUNNER
  if ($runner -le 0) { throw 'Missing test runner' }
  $clients = @(Get-CimInstance Win32_Process -Filter "Name='DCE SUPER HARNESS.exe'")
  $test = @($clients | Where-Object { $_.ParentProcessId -eq $runner -and $_.ExecutablePath -like '*\DCE-Preview-*\DCE SUPER HARNESS.exe' })
  if ($test.Count -ne 1) { throw 'Expected one disposable test desktop' }
  $processes = @($clients | Where-Object {
    $engine = $_
    $engine.ExecutablePath -eq $test[0].ExecutablePath -and $engine.CommandLine -like '*--zhixun-office-engine*--web-only*' -and
      ($engine.ParentProcessId -eq $test[0].ProcessId -or ($clients | Where-Object {
        $_.ProcessId -eq $engine.ParentProcessId -and $_.ParentProcessId -eq $test[0].ProcessId
      }))
  })
}
if($processes.Count -ne 1){throw 'Expected exactly one zx-office editor process'}
$scope = [System.Windows.Automation.TreeScope]
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class OfficeDialog {
 delegate bool Visitor(IntPtr h,IntPtr p);
 [DllImport("user32.dll")] static extern bool EnumWindows(Visitor cb, IntPtr p);
 [DllImport("user32.dll")] static extern int GetWindowThreadProcessId(IntPtr hwnd, out int pid);
 [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr h,System.Text.StringBuilder s,int n);
 public static IntPtr[] OwnedDialogs(int target) {
   var dialogs=new System.Collections.Generic.List<IntPtr>();
   EnumWindows((h,p)=>{
     int id;
     GetWindowThreadProcessId(h,out id);
     if(id!=target || !IsWindowVisible(h))return true;
     var s=new System.Text.StringBuilder(64);
     GetClassName(h,s,64);
     if(s.ToString()=="#32770")dialogs.Add(h);
     return true;
   },IntPtr.Zero);
   return dialogs.ToArray();
 }
 [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
 [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hwnd);
 [DllImport("user32.dll")] public static extern IntPtr GetWindowLongPtr(IntPtr hwnd, int index);
 [DllImport("user32.dll")] public static extern IntPtr GetAncestor(IntPtr hwnd, uint flags);
 [DllImport("user32.dll")] public static extern IntPtr GetDlgItem(IntPtr parent,int id);
 [DllImport("user32.dll",CharSet=CharSet.Unicode)] public static extern IntPtr FindWindowEx(IntPtr parent, IntPtr after, string cls, string title);
 [DllImport("user32.dll",CharSet=CharSet.Unicode)] public static extern IntPtr SendMessage(IntPtr h,int msg, IntPtr wp,string text);
 [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h,int msg,IntPtr wp,IntPtr lp);
}
"@
for ($i=0;$i -lt 32;$i++) {
  # A modal with a visible owner is nested in the automation tree.
  $dlg = @([OfficeDialog]::OwnedDialogs([int]$processes[0].ProcessId) | ForEach-Object {
    [System.Windows.Automation.AutomationElement]::FromHandle($_)
  } | Where-Object { $_.Current.IsEnabled })
  if($dlg.Count -eq 1 -and !$dlg[0].Current.IsOffscreen -and $dlg[0].Current.Name) {break}
  Start-Sleep -Milliseconds 250
}
if($dlg.Count -ne 1 -or $dlg[0].Current.IsOffscreen -or !$dlg[0].Current.Name){throw 'No unique visible native dialog'}
$hwnd=[IntPtr]$dlg[0].Current.NativeWindowHandle
if($env:ZX_VERIFY_PICKER -eq '1'){
  $owner=[OfficeDialog]::GetAncestor($hwnd,3)
  $visible=$owner -ne $hwnd -and [OfficeDialog]::IsWindowVisible($owner)
  $front=[OfficeDialog]::GetForegroundWindow() -eq $hwnd
  $top=([OfficeDialog]::GetWindowLongPtr($hwnd,-20).ToInt64() -band 8) -ne 0
  Write-Output "Picker foreground=$front topmost=$top visibleOwner=$visible"
  if(!$visible -or !$top){throw 'Native picker did not open above the workbench'}
  Start-Sleep -Milliseconds 2800
  if(([OfficeDialog]::GetWindowLongPtr($hwnd,-20).ToInt64() -band 8) -ne 0){throw 'Native picker stayed pinned'}
}else{Start-Sleep -Milliseconds 1500}
if($Cancel){
  if(-not [OfficeDialog]::PostMessage($hwnd,273,[IntPtr]2,[IntPtr]::Zero)){throw 'Cancel failed'}
  exit 0
}
$box=[OfficeDialog]::GetDlgItem($hwnd,1148)
$ok=[OfficeDialog]::GetDlgItem($hwnd,1)
if ($box -eq [IntPtr]::Zero -and $ok -ne [IntPtr]::Zero) {
  $field=$dlg[0].FindFirst($scope::Descendants,[System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::AutomationIdProperty,'1001'))
  if ($null -ne $field -and $field.Current.ClassName -eq 'Edit') {
    $handle = [IntPtr]$field.Current.NativeWindowHandle
    if ($handle -eq [IntPtr]::Zero -or -not [OfficeDialog]::SendMessage($handle,12,[IntPtr]::Zero,$target).ToInt64()) {throw 'No filename handle'}
    Start-Sleep -Milliseconds 300
    if (-not [OfficeDialog]::PostMessage($hwnd,273,[IntPtr]1,$ok)) {throw 'Save selection rejected'}
    Write-Output 'Native save selection submitted'
    exit 0
  }
}
if ($box -eq [IntPtr]::Zero -or $ok -eq [IntPtr]::Zero) {
  Write-Output $dlg[0].Current.Name
  $dlg[0].FindAll($scope::Descendants,[System.Windows.Automation.Condition]::TrueCondition) | Where-Object {$_.Current.ClassName -in 'Edit','Button','ComboBox','ComboBoxEx32'} | ForEach-Object { $_.Current.ClassName+' '+$_.Current.AutomationId }
  throw "Unexpected file dialog ($box / $ok)"
}
$edit=[OfficeDialog]::FindWindowEx($box,[IntPtr]::Zero,'Edit',$null)
if ($edit -eq [IntPtr]::Zero) { $edit=$box }
if (-not [OfficeDialog]::SendMessage($edit,12,[IntPtr]::Zero,$target).ToInt64()) {throw 'Name rejected'}
Start-Sleep -Milliseconds 300
if (-not [OfficeDialog]::PostMessage($hwnd,273,[IntPtr]1,$ok)) {throw 'Selection failed'}
Write-Output 'Native file selection submitted'
