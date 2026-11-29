# Mostra a ordem e o status de cada participante.
# Uso:  .\scripts\status.ps1
$root = Split-Path -Parent $PSScriptRoot
$file = Join-Path $root 'data\participantes.json'
if (-not (Test-Path $file)) {
  Write-Host 'Ainda não existe data\participantes.json. Rode iniciar.ps1 uma vez primeiro.' -ForegroundColor Yellow
  exit 1
}
$data = Get-Content $file -Raw | ConvertFrom-Json
$todos = $data.PSObject.Properties | ForEach-Object {
  [pscustomobject]@{
    Participante = $_.Name
    Ordem        = $_.Value.ordem
    'Cenário A'  = $_.Value.A
    'Cenário B'  = $_.Value.B
  }
}
# Três grupos separados: nunca somar E nem TESTE com os usuários.
$grupos = @(
  @{ Nome = 'Usuários (P)';     Filtro = { $_.Participante -notmatch '^(E\d|TESTE)' } },
  @{ Nome = 'Especialistas (E)'; Filtro = { $_.Participante -match '^E\d' } },
  @{ Nome = 'Ensaio (TESTE)';   Filtro = { $_.Participante -match '^TESTE' } }
)
foreach ($g in $grupos) {
  $lin = @($todos | Where-Object $g.Filtro)
  if ($lin.Count -eq 0) { continue }
  Write-Host ''
  Write-Host $g.Nome -ForegroundColor Cyan
  $lin | Format-Table -AutoSize
  $ok = @($lin | Where-Object { $_.'Cenário A' -eq 'Ok' -and $_.'Cenário B' -eq 'Ok' }).Count
  Write-Host ("  Concluíram os dois cenários: {0} de {1}" -f $ok, $lin.Count)
}
