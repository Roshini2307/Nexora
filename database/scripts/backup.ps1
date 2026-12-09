param(
  [string]$PgHost = "127.0.0.1",
  [int]$Port = 5432,
  [string]$User = "nexora",
  [string]$Database = "nexora",
  [string]$OutDir = ".\backups"
)

if (-not (Test-Path $OutDir)) {
  New-Item -ItemType Directory -Path $OutDir | Out-Null
}

$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$outFile = Join-Path $OutDir "nexora-$stamp.dump"
pg_dump -h $PgHost -p $Port -U $User -Fc -f $outFile $Database
if ($LASTEXITCODE -eq 0) {
  Write-Host "Backup created: $outFile"
} else {
  Write-Error "pg_dump failed with exit code $LASTEXITCODE"
}
