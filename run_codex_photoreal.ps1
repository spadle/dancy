Set-Location $PSScriptRoot
$p = Get-Content -Raw -Encoding UTF8 .\photoreal_prompt.txt
codex exec -m gpt-5.6-sol -c model_reasoning_effort="xhigh" --dangerously-bypass-approvals-and-sandbox --skip-git-repo-check $p
if ($LASTEXITCODE -eq 0) { Add-Content -Path photoreal-status.txt -Value ('PHOTOREAL' + '-EXEC-DONE') } else { Add-Content -Path photoreal-status.txt -Value ('PHOTOREAL' + '-EXEC-FAILED exit=' + $LASTEXITCODE) }
