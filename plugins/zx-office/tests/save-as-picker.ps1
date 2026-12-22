param([Parameter(Mandatory)][int]$Browser,[Parameter(Mandatory)][int]$Owner,
      [Parameter(Mandatory)][string]$Directory,[Parameter(Mandatory)][ValidateSet('docx','xlsx','pptx')][string]$Extension,[switch]$Cancel)
$ErrorActionPreference='Stop'
$root=(Resolve-Path -LiteralPath "$PSScriptRoot\..\.evidence\office-dual-runtime").Path
$folder=Get-Item -LiteralPath $Directory
if($folder.LinkType -or $folder.Parent.FullName -ne $root -or $folder.Name -notmatch '^verify-[a-zA-Z0-9]{6}$'){
  throw 'Unexpected browser test directory'
}
$path=Join-Path $folder.FullName "private-local-$Extension.$Extension"
if(Test-Path -LiteralPath $path){throw 'Test target must not already exist'}
$process=Get-CimInstance Win32_Process -Filter "ProcessId=$Browser"
if($process.ParentProcessId -ne $Owner -or $process.ExecutablePath -ne 'C:\Program Files\Google\Chrome\Application\chrome.exe' -or
  $process.CommandLine -notlike '*--user-data-dir=*playwright*' -or $process.CommandLine -notlike ('*--zx-office-test='+$folder.Name+'*')){
  throw 'Expected the dedicated Chrome test process'
}
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class Picker {
  [DllImport("user32.dll")] public static extern IntPtr GetDlgItem(IntPtr hwnd,int id);
  [DllImport("user32.dll",CharSet=CharSet.Unicode)] public static extern IntPtr SendMessage(IntPtr hwnd,int msg,IntPtr wp,string text);
  [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr hwnd,int msg,IntPtr wp,IntPtr lp);
}
"@
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
$rootUI=[System.Windows.Automation.AutomationElement]::RootElement
$scope=[System.Windows.Automation.TreeScope]
$control=[System.Windows.Automation.AutomationElement]
$belongs=[System.Windows.Automation.PropertyCondition]::new($control::ProcessIdProperty,$Browser)
$match=[System.Windows.Automation.PropertyCondition]::new($control::ClassNameProperty,'#32770')
$deadline=(Get-Date).AddSeconds(12)
do{
  $dialogs=@(foreach($top in $rootUI.FindAll($scope::Children,$belongs)){
    foreach($candidate in $top.FindAll($scope::Descendants,$match)){
      $child=Get-CimInstance Win32_Process -Filter ("ProcessId="+$candidate.Current.ProcessId)
      if($child.ParentProcessId -eq $Browser -and $child.ExecutablePath -eq $process.ExecutablePath -and
         $child.CommandLine -match '--utility-sub-type=chrome\.mojom\.UtilWin( |$)'){$candidate}
    }
  })
  if($dialogs.Count -eq 1){break}
  Start-Sleep -Milliseconds 180
}while((Get-Date) -lt $deadline)
if($dialogs.Count -ne 1){throw 'Expected one Save As dialog in the dedicated Chrome process'}
$dlg=[IntPtr]$dialogs[0].Current.NativeWindowHandle
$field=$dialogs[0].FindFirst($scope::Descendants,[System.Windows.Automation.PropertyCondition]::new($control::AutomationIdProperty,'1001'))
if(!$field -or $field.Current.ClassName -ne 'Edit' -or $field.Current.ProcessId -ne $dialogs[0].Current.ProcessId -or
   !$field.Current.NativeWindowHandle -or [Picker]::GetDlgItem($dlg,1) -eq [IntPtr]::Zero){throw 'Unexpected filename control'}
if($Cancel){
  if(![Picker]::PostMessage($dlg,273,[IntPtr]2,[IntPtr]::Zero)){throw 'Cancellation failed'}
  exit 0
}
$edit=[IntPtr]$field.Current.NativeWindowHandle
if(![Picker]::SendMessage($edit,12,[IntPtr]::Zero,$path).ToInt64()){throw 'Filename not accepted'}
Start-Sleep -Milliseconds 240
if(![Picker]::PostMessage($dlg,273,[IntPtr]1,[Picker]::GetDlgItem($dlg,1))){throw 'Selection failed'}
