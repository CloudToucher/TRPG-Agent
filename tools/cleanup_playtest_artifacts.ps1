# Fixed-scope cleanup prepared for local execution after the agent's deletion was denied.
# Run from the project: .\tools\cleanup_playtest_artifacts.ps1
# Optional preview: .\tools\cleanup_playtest_artifacts.ps1 -WhatIf
[CmdletBinding(SupportsShouldProcess)]
param()

$ErrorActionPreference = 'Stop'
$cleanupRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).ProviderPath
if (-not (Test-Path -LiteralPath (Join-Path $cleanupRoot 'tools/web_bridge.py'))) {
    throw 'This script must be inside the TRPG project tools directory.'
}

# Refuse cleanup while any bridge is running. Never stop unrelated processes.
$runningBridges = @(Get-CimInstance Win32_Process | Where-Object {
    $_.Name -match '^python' -and $_.CommandLine -match 'web_bridge\.py'
})
if ($runningBridges.Count -gt 0) {
    throw 'Stop the running web_bridge service before cleanup.'
}

# No campaigns, archives, product source, templates, or test source are targets.
$cleanupRelativePaths = @(
    'saves/playtests',
    'tools/web_backup',
    'saves/reference',
    'tests/.browser-check',
    'tests/.dynamic-check',
    '.pytest_cache',
    'tools/__pycache__',
    'tests/__pycache__',
    'tests/browser.stderr.log',
    'tests/browser.stdout.log',
    'tests/dynamic-desktop.jpg',
    'tests/dynamic-server.stderr.log',
    'tests/dynamic-server.stdout.log',
    'tests/dynamic-validation.json',
    'runtime/.web.lock',
    'runtime/dynamic-server.stderr.log',
    'runtime/dynamic-server.stdout.log',
    'runtime/web-server.stderr.log',
    'runtime/web-server.stdout.log',
    'logs/system/system_20261103.md',
    'CLAUDE.md.bak',
    'tools/WEB_BRIDGE.md.bak',
    'dm_guide/AI_DM指南.md.bak',
    'dm_guide/DM每轮工作表.md.bak',
    'dm_guide/情境检查清单.md.bak'
)
$cleanupRelativePaths += 'A','B','C','D','E','F','G','H','I' | ForEach-Object {
    'assets/active_enemies/村民感染者' + $_ + '.md'
}

# Resolve and validate EVERY target before the first deletion.
$cleanupTargets = @()
foreach ($cleanupRelative in $cleanupRelativePaths) {
    $candidate = [IO.Path]::GetFullPath((Join-Path $cleanupRoot $cleanupRelative))
    if (-not $candidate.StartsWith($cleanupRoot + [IO.Path]::DirectorySeparatorChar,
            [StringComparison]::OrdinalIgnoreCase)) {
        throw "Target is outside the project: $candidate"
    }
    if (-not (Test-Path -LiteralPath $candidate)) { continue }
    $resolved = (Resolve-Path -LiteralPath $candidate).ProviderPath
    if (-not $resolved.StartsWith($cleanupRoot + [IO.Path]::DirectorySeparatorChar,
            [StringComparison]::OrdinalIgnoreCase)) {
        throw "Resolved target is outside the project: $resolved"
    }
    $ancestor = $resolved
    while ($ancestor -ne $cleanupRoot) {
        if ((Get-Item -LiteralPath $ancestor -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) {
            throw "Target or ancestor is a link: $ancestor"
        }
        $ancestor = Split-Path -Parent $ancestor
    }
    $item = Get-Item -LiteralPath $resolved -Force
    if ($item.PSIsContainer -and
        @(Get-ChildItem -LiteralPath $resolved -Recurse -Force -Attributes ReparsePoint).Count -gt 0) {
        throw "Target contains a link: $resolved"
    }
    $cleanupTargets += $resolved
}

foreach ($cleanupTarget in $cleanupTargets) {
    if ($PSCmdlet.ShouldProcess($cleanupTarget, 'Remove disposable TRPG artifact')) {
        Remove-Item -LiteralPath $cleanupTarget -Recurse -Force
        Write-Output "Removed: $cleanupTarget"
    }
}
Write-Output 'Product source, rules, templates, test source, campaigns and archives were not targeted.'
