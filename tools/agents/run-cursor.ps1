<#
  Runs Cursor Agent on a brief with a watchdog, so it can never hang for hours.

  Why: in -p (non-interactive) mode Cursor waits for every shell command to finish. A dev server (vite, npm run dev,
  npm run server) never finishes, so Cursor sat waiting all night (2026-11-25). This launcher:
    - kills any dev server / watcher Cursor starts, at once (vite builds and `vitest run` are fine);
    - runs with CI=1, so a bare `vitest` never enters watch mode;
    - kills Cursor when nothing happens (no output, no file change) for -IdleMin minutes, or after -MaxMin minutes;
    - kills everything Cursor left running when it ends;
    - writes the hand-over text to -Report and a log of what it did to <Report>.watchdog.log.

  Usage:
    powershell -File tools/agents/run-cursor.ps1 -Workspace <worktree> -Brief <brief.md> -Report <report.txt>
  The prompt Cursor gets is "read <brief> and do it", so a brief of any length or quoting is safe.
#>
param(
  [Parameter(Mandatory)] [string] $Workspace,
  [Parameter(Mandatory)] [string] $Brief,
  [Parameter(Mandatory)] [string] $Report,
  [string] $Model = 'auto',
  [int] $IdleMin = 15,
  [int] $MaxMin = 90,
  [string] $Agent = 'D:\Program Files\cursor-agent\agent.cmd'
)
$ErrorActionPreference = 'Stop'
$log = "$Report.watchdog.log"
$stream = "$Report.jsonl"
function Write-Log([string] $m) { $line = "[{0:HH:mm:ss}] {1}" -f (Get-Date), $m; Add-Content -Path $log -Value $line -Encoding utf8; Write-Host $line }

# processes started by Cursor: every descendant of its process
function Get-Descendants([int] $root) {
  $all = Get-CimInstance Win32_Process | Select-Object ProcessId, ParentProcessId, CommandLine
  $out = @(); $queue = @($root)
  while ($queue.Count) {
    $p = $queue[0]; $queue = @($queue | Select-Object -Skip 1)
    foreach ($c in $all | Where-Object { $_.ParentProcessId -eq $p -and $_.ProcessId -ne $p }) { $out += $c; $queue += $c.ProcessId }
  }
  return $out
}
function Stop-Tree([int] $id) { try { & taskkill /PID $id /T /F 2>$null | Out-Null } catch {} }

# a dev server or watcher: vite without `build`, npm run dev / server / preview, vitest without `run`
function Test-LongRunning([string] $cmd) {
  if (-not $cmd) { return $false }
  # Cursor's own processes carry the prompt (which names these commands) on their command line: never them
  if ($cmd -match '(?i)cursor-agent') { return $false }
  if ($cmd -match '(?i)\bvite(\.js)?\b' -and $cmd -notmatch '(?i)\bbuild\b') { return $true }
  if ($cmd -match '(?i)npm(\.cmd)?"?\s+(run\s+)?(dev|server|preview|start)\b') { return $true }
  if ($cmd -match '(?i)\bvitest(\.mjs)?\b' -and $cmd -notmatch '(?i)\brun\b') { return $true }
  if ($cmd -match '(?i)dist-server[\\/]main\.js') { return $true }
  return $false
}

# newest change in the folders Cursor works in (not node_modules, which is a junction to the main repo)
function Get-LastChange {
  $dirs = 'src', 'server', 'tests', 'design', 'tools', 'assets\content-src' | ForEach-Object { Join-Path $Workspace $_ } | Where-Object { Test-Path $_ }
  $t = (Get-Item $stream -ErrorAction SilentlyContinue).LastWriteTime
  foreach ($d in $dirs) {
    $f = Get-ChildItem -Path $d -Recurse -File -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 1
    if ($f -and (-not $t -or $f.LastWriteTime -gt $t)) { $t = $f.LastWriteTime }
  }
  return $t
}

Remove-Item $log, $stream, $Report -ErrorAction SilentlyContinue
$briefPath = (Resolve-Path $Brief).Path
$prompt = "请先完整读文件 $briefPath ，那就是你的任务，照它做完。不要启动任何开发服务器或长时间运行的进程（vite、npm run dev、npm run server、vitest 监视模式都不行）；测试只用 npm test。"
$env:CI = '1'
$argList = @('-p', '--force', '--trust', '--model', $Model, '--workspace', "`"$Workspace`"", '--output-format', 'stream-json', "`"$prompt`"")
$proc = Start-Process -FilePath $Agent -ArgumentList $argList -WorkingDirectory $Workspace -RedirectStandardOutput $stream -RedirectStandardError "$stream.err" -PassThru -WindowStyle Hidden
Write-Log "started Cursor pid $($proc.Id) in $Workspace (idle $IdleMin min, max $MaxMin min)"

$start = Get-Date; $why = 'finished'
while (-not $proc.HasExited) {
  Start-Sleep -Seconds 20
  foreach ($d in Get-Descendants $proc.Id) {
    if (Test-LongRunning $d.CommandLine) {
      Write-Log "killed a long-running process Cursor started (pid $($d.ProcessId)): $($d.CommandLine)"
      Stop-Tree $d.ProcessId
    }
  }
  $now = Get-Date
  $last = Get-LastChange
  if (-not $last -or $last -lt $start) { $last = $start }
  if (($now - $last).TotalMinutes -ge $IdleMin) { $why = "idle for $IdleMin min"; break }
  if (($now - $start).TotalMinutes -ge $MaxMin) { $why = "ran past $MaxMin min"; break }
}
if (-not $proc.HasExited) { Write-Log "stopping Cursor: $why"; Stop-Tree $proc.Id }
foreach ($d in Get-Descendants $proc.Id) { Stop-Tree $d.ProcessId }

# hand-over: the final result event of the stream, else every assistant text joined
$text = ''
if (Test-Path $stream) {
  $lines = Get-Content $stream -Encoding utf8 | Where-Object { $_.Trim().StartsWith('{') }
  $events = foreach ($l in $lines) { try { $l | ConvertFrom-Json } catch {} }
  $res = $events | Where-Object { $_.type -eq 'result' } | Select-Object -Last 1
  if ($res -and $res.result) { $text = [string]$res.result }
  else {
    $text = ($events | Where-Object { $_.type -eq 'assistant' } | ForEach-Object {
      $_.message.content | Where-Object { $_.type -eq 'text' } | ForEach-Object { $_.text } }) -join ''
  }
}
if ($why -ne 'finished') { $text = "【看门狗】Cursor 被停止：$why。下面是它停止前的输出。`r`n`r`n" + $text }
Set-Content -Path $Report -Value $text -Encoding utf8
Write-Log "done ($why); report $Report"
if ($why -ne 'finished') { exit 2 }
