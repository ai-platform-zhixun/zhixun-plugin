param(
  [string]$PackageCacheDir = $env:DSH_DESKTOP_PACKAGE_CACHE_DIR,
  [string]$PrimaryRuntimeDir = $env:DSH_DESKTOP_PILOT_PRIMARY_RUNTIME_DIR
)
$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../../../../zhixun-desktop')).Path
$version = (Get-Content -LiteralPath (Join-Path $PSScriptRoot '../package.json') -Raw | ConvertFrom-Json).version
Push-Location -LiteralPath $repo
try {
  $target = node -p "require('node:fs').realpathSync('apps/desktop/.desktop-build/zx-office-$version')"
  if ($LASTEXITCODE) { throw 'Run npm.cmd run dev in zx-office to prepare the current manifest.' }
  $env:DSH_DESKTOP_PLUGINS_MANIFEST = (Resolve-Path -LiteralPath (Join-Path $target 'preview-plugins.json')).Path
  $env:DSH_DESKTOP_TARGET_BUILD_DIR = $target
  $env:DSH_DESKTOP_PILOT_DELIVERY_DIR = Join-Path $target 'unsigned-artifacts'
  $env:DSH_DESKTOP_PACKAGE_CACHE_DIR = (Resolve-Path -LiteralPath $PackageCacheDir).Path
  $env:DSH_DESKTOP_PILOT_PRIMARY_RUNTIME_DIR = (Resolve-Path -LiteralPath $PrimaryRuntimeDir).Path
  $env:ELECTRON_BUILDER_CACHE = Join-Path $env:DSH_DESKTOP_PACKAGE_CACHE_DIR 'electron-builder-cache'
  $env:DSH_DESKTOP_OFFLINE = '1'
  $env:npm_config_offline = 'true'
  $env:CARGO_NET_OFFLINE = 'true'
  $env:COREPACK_ENABLE_NETWORK = '0'
  & pnpm --config.verify-deps-before-run=false run package:desktop:win:x64:pilot
  if ($LASTEXITCODE) { throw "Desktop packaging failed with exit code $LASTEXITCODE" }
} finally {
  Pop-Location
}
