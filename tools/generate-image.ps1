param(
    [Parameter(ValueFromRemainingArguments = $true)]
    [string[]] $ImageGenArguments
)

$pythonCandidates = @(
    $env:IMAGEGEN_PYTHON,
    'S:\anaconda3\python.exe',
    'D:\anaconda3\python.exe'
)
$python = $pythonCandidates |
    Where-Object { $_ -and (Test-Path -LiteralPath $_) } |
    Select-Object -First 1
if (-not $python) {
    $pythonCommand = Get-Command python -ErrorAction SilentlyContinue
    if ($pythonCommand) { $python = $pythonCommand.Source }
}
if (-not $python) { throw 'Python was not found. Set IMAGEGEN_PYTHON or install Python.' }

& $python (Join-Path $PSScriptRoot 'generate-image.py') @ImageGenArguments
exit $LASTEXITCODE
