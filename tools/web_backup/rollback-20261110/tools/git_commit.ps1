# Stage and commit everything with a conventional message.
#   powershell -ExecutionPolicy Bypass -File tools\git_commit.ps1 "feat(web): boss arena"
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
Set-Location $root
if (-not (Test-Path '.git')) { Write-Error '仓库未初始化，请先运行 tools\git_init.ps1' }
$msg = if ($args.Count -gt 0) { $args -join ' ' } else { Read-Host '提交说明' }
git add -A
git status --short
git commit -m $msg
git log --oneline -3
