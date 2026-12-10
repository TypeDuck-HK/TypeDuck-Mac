param(
    [string]$CommandLineTools = "D:\hmos\command-line-tools",
    [string]$JavaHome = "D:\jre17\jdk-17.0.21.1+2-jre",
    [string]$HvigorUserHome = "D:\hmos\hvigor-home",
    [switch]$SkipSign
)

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $ProjectRoot

$Lexicon = Join-Path $ProjectRoot "entry\src\main\resources\rawfile\imedb.sqlite3"
if (-not (Test-Path $Lexicon)) {
    Write-Host "Lexicon database missing; generating it from the available data sources..."
    python (Join-Path $ProjectRoot "tools\build_database.py")
    if ($LASTEXITCODE -ne 0 -or -not (Test-Path $Lexicon)) {
        throw "Failed to generate the lexicon database"
    }
}

if (-not (Test-Path "$CommandLineTools\bin\hvigorw.bat")) {
    throw "hvigorw.bat not found under $CommandLineTools"
}
if (-not (Test-Path "$JavaHome\bin\java.exe")) {
    throw "java.exe not found under $JavaHome"
}

$env:HVIGOR_USER_HOME = $HvigorUserHome
$env:DEVECO_NODE_HOME = (Split-Path -Parent (Get-Command node).Source)
$env:DEVECO_SDK_HOME = "$CommandLineTools\sdk"
$env:JAVA_HOME = $JavaHome
$env:PATH = "$JavaHome\bin;$env:DEVECO_NODE_HOME;$CommandLineTools\bin;$env:PATH"

& "$CommandLineTools\bin\hvigorw.bat" assembleHap --mode module -p product=default -p module=entry@default --no-daemon
if ($LASTEXITCODE -ne 0) {
    exit $LASTEXITCODE
}

$Profile = Join-Path $ProjectRoot "signing\TypeDuck-profile.p7b"
if (-not $SkipSign -and (Test-Path $Profile)) {
    & "$PSScriptRoot\sign_hap.ps1" -CommandLineTools $CommandLineTools -JavaHome $JavaHome
} else {
    Write-Host "Signing skipped; sign the HAP with DevEco Studio or provide signing/ files."
}

$unsigned = Join-Path $ProjectRoot "entry\build\default\outputs\default\entry-default-unsigned.hap"
$signed = Join-Path $ProjectRoot "dist\TypeDuck-HarmonyOS-2.0.0-signed.hap"
New-Item -ItemType Directory -Force (Join-Path $ProjectRoot "dist") | Out-Null
if (Test-Path $unsigned) {
    Copy-Item $unsigned (Join-Path $ProjectRoot "dist\TypeDuck-HarmonyOS-2.0.0-unsigned.hap") -Force
}
if (Test-Path $signed) {
    Write-Host "Signed HAP: $signed"
}

exit 0

