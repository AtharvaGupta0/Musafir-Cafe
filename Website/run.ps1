$ErrorActionPreference = "Stop"
Push-Location $PSScriptRoot
try {
  node "$PSScriptRoot\scripts\run.mjs" @args
} finally {
  Pop-Location
}
