# Initialise the project repository and make the first commit.
# Run from anywhere:  powershell -ExecutionPolicy Bypass -File tools\git_init.ps1
# Safe to re-run: it only initialises when .git is missing, and never force-pushes.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
Set-Location $root

if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
  Write-Error '未找到 git。请先安装 Git for Windows：https://git-scm.com/download/win'
}

if (-not (Test-Path '.git')) {
  git init -b main | Out-Null
  Write-Host '已初始化仓库 (branch: main)'
} else {
  Write-Host '仓库已存在，跳过 init'
}

# Normalise line endings so Markdown/YAML edits from Windows and the web service agree.
if (-not (Test-Path '.gitattributes')) {
  @'
* text=auto eol=lf
*.ps1 text eol=crlf
*.bat text eol=crlf
*.png binary
*.jpg binary
*.svg text
'@ | Set-Content -Encoding UTF8 '.gitattributes'
}

if (-not (git config user.name)) { git config user.name 'trpg-dm' }
if (-not (git config user.email)) { git config user.email 'trpg-dm@local' }

git add -A
$staged = git diff --cached --name-only
if ($staged) {
  $msg = if ($args.Count -gt 0) { $args -join ' ' } else { 'chore: initial import of TRPG tactics project' }
  git commit -m $msg | Out-Null
  Write-Host "已提交：$msg"
} else {
  Write-Host '没有需要提交的改动'
}

git log --oneline -5
Write-Host ''
Write-Host '提交约定：feat(web)/feat(rules)/fix/docs/chore；每次正式开团前打 tag，例如  git tag campaign-<id>-start'
