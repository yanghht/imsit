Set-Location -LiteralPath $PSScriptRoot
$env:CAMPUS_MODE = 'private'
$env:PORT = '4188'
if (!(Test-Path -LiteralPath 'data/campus.sqlite') -or (Get-Item 'data/campus.sqlite').Length -lt 4096) {
    do {
        $secret = Read-Host "Initial admin password (10+ characters)" -AsSecureString
        $env:ADMIN_PASSWORD = ([System.Net.NetworkCredential]::new('', $secret)).Password.Trim()
    } while ($env:ADMIN_PASSWORD.Length -lt 10)
}
try {
    node launch.mjs
} finally {
    Remove-Item Env:ADMIN_PASSWORD,Env:CAMPUS_MODE,Env:PORT -ErrorAction SilentlyContinue
}
