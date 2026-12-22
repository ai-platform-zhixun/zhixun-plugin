param([switch]$Fetch)
$ErrorActionPreference = 'Stop'
$plugin=(Resolve-Path -LiteralPath "$PSScriptRoot\..").Path
$kw=(Resolve-Path -LiteralPath "$plugin\..\..\..\..\AI_Project_Dev\KnowWork-research\GenOffice-KW").Path
$version=(Get-Content -LiteralPath "$plugin\package.json" -Raw | ConvertFrom-Json).version
if($version -notmatch '^\d+\.\d+\.\d+$'){throw 'Invalid plugin version'}
$rust="$env:USERPROFILE\.rustup\toolchains\stable-x86_64-pc-windows-msvc\bin"
if(Test-Path -LiteralPath "$rust\cargo.exe"){$env:Path="$rust;$env:Path"}
$cargo=(Get-Command cargo.exe -ErrorAction Stop).Source
$env:CARGO_NET_OFFLINE=if($Fetch){'false'}else{'true'}
$env:CARGO_TARGET_DIR="$plugin\runtime\cargo-target"
foreach($pair in @(@('xlsx-engine','xlsx-sidecar'),@('win-clipboard-helper','win-clipboard-helper'))){
  $crate="$kw\apps\sheets\native\$($pair[0])"
  $manifest="$crate\Cargo.toml"
  $argsBuild=@('build','--release','--locked','--manifest-path',$manifest)
  $vendor=Join-Path $plugin 'runtime/sheets-vendor'
  if(Test-Path -LiteralPath $vendor){
    $argsBuild+=@('--config','source.crates-io.replace-with="pinned"','--config',('source.pinned.directory="'+$vendor.Replace('\','/')+'"'))
  }
  if(Test-Path -LiteralPath "$crate\.cargo\config.toml"){$argsBuild+=@('--config',"$crate\.cargo\config.toml")}
  & $cargo @argsBuild
  if($LASTEXITCODE){throw "Native build failed for $manifest"}
  $exe="$($pair[1]).exe"
  $dir="$plugin\runtime\native-brand-$version\sheets\native\$($pair[0])\target\release"
  [void][IO.Directory]::CreateDirectory($dir)
  Copy-Item -LiteralPath "$env:CARGO_TARGET_DIR\release\$exe" -Destination "$dir\$exe"
  (Get-FileHash -LiteralPath "$dir\$exe").Hash
}
