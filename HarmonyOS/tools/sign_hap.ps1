param(
    [string]$CommandLineTools = "D:\hmos\command-line-tools",
    [string]$JavaHome = "D:\jre17\jdk-17.0.21.1+2-jre"
)

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $PSScriptRoot
$SdkLib = Join-Path $CommandLineTools "sdk\default\openharmony\toolchains\lib"
$SignTool = Join-Path $SdkLib "hap-sign-tool.jar"
$Java = Join-Path $JavaHome "bin\java.exe"

if (-not (Test-Path $SignTool)) {
    throw "hap-sign-tool.jar not found: $SignTool"
}

$inputHap = Join-Path $ProjectRoot "entry\build\default\outputs\default\entry-default-unsigned.hap"
$outputDir = Join-Path $ProjectRoot "dist"
$outputHap = Join-Path $outputDir "TypeDuck-HarmonyOS-2.0.0-signed.hap"
New-Item -ItemType Directory -Force $outputDir | Out-Null
if (-not (Test-Path $inputHap)) {
    throw "Unsigned HAP not found: $inputHap"
}

& $Java -jar $SignTool sign-app `
    -mode localSign `
    -keyAlias "openharmony application profile release" `
    -keyPwd 123456 `
    -appCertFile (Join-Path $ProjectRoot "signing\TypeDuck-app-cert.cer") `
    -profileFile (Join-Path $ProjectRoot "signing\TypeDuck-profile.p7b") `
    -inFile $inputHap `
    -signAlg SHA256withECDSA `
    -keystoreFile (Join-Path $ProjectRoot "signing\OpenHarmony.p12") `
    -keystorePwd 123456 `
    -outFile $outputHap `
    -compatibleVersion 15 `
    -signCode 1

if ($LASTEXITCODE -ne 0) {
    exit $LASTEXITCODE
}

& $Java -jar $SignTool verify-app `
    -inFile $outputHap `
    -outCertChain (Join-Path $outputDir "verify-cert.cer") `
    -outProfile (Join-Path $outputDir "verify-profile.p7b")

if ($LASTEXITCODE -ne 0) {
    exit $LASTEXITCODE
}

Write-Host "Signed and verified: $outputHap"

exit 0

