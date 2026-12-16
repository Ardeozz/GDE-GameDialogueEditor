$ErrorActionPreference = 'Stop'
Push-Location (Join-Path $PSScriptRoot '..')
try {
    New-Item -ItemType Directory -Force .tools,release | Out-Null
    npm.cmd run tauri -- build --no-bundle
    if ($LASTEXITCODE) {throw 'Tauri build failed'}
    if (!(Test-Path .tools/nsis.zip)) {
        curl.exe -fSL --retry 3 https://github.com/tauri-apps/binary-releases/releases/download/nsis-3.13/nsis-3.13.zip -o .tools/nsis.zip
        if ($LASTEXITCODE) {throw 'NSIS download failed'}
    }
    if ((Get-FileHash .tools/nsis.zip -Algorithm SHA256).Hash -ne 'BA63DFFC4410EE89193E1CB5A41989991BD77C61068DA17E3156D136B7B0B3D8') {throw 'Invalid NSIS archive'}
    tar.exe -xf .tools/nsis.zip -C .tools
    if ($LASTEXITCODE) {throw 'NSIS extraction failed'}
    if (!(Test-Path .tools/WebView2.exe)) {
        curl.exe -fSL --retry 3 'https://go.microsoft.com/fwlink/?linkid=2124701' -o .tools/WebView2.exe
        if ($LASTEXITCODE) {throw 'WebView2 download failed'}
    }
    $signature = Get-AuthenticodeSignature .tools/WebView2.exe
    if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notlike 'CN=Microsoft Corporation,*') {
        throw 'Invalid WebView2 signature'
    }
    & .tools/nsis-3.13/makensis.exe /INPUTCHARSET UTF8 installer/windows.nsi
    if ($LASTEXITCODE) {throw 'Installer build failed'}
    Copy-Item src-tauri/target/release/dialogue-canvas.exe release/dialogue-canvas.exe
} finally {
    Pop-Location
}
