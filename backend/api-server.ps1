param(
  [int]$Port = 3000
)

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$dataRoot = Join-Path $root 'data'
$uploadRoot = Join-Path $dataRoot 'uploads'
$taskRoot = Join-Path $dataRoot 'tasks'
$resultRoot = Join-Path $dataRoot 'results'
$analysisRoot = Join-Path $dataRoot 'analysis'
$logRoot = Join-Path $dataRoot 'logs'
$framesRoot = Join-Path $dataRoot 'frames'
$demoReportPath = Join-Path $root 'mock-data\demo-report.json'
$pipelineScriptPath = Join-Path $root 'processors\task-pipeline.ps1'
$pipelineConfigPath = Join-Path $root 'processors\config\pipeline.config.json'
$rulesCatalogPath = Join-Path $root 'processors\config\rules.catalog.json'

foreach ($dir in @($dataRoot, $uploadRoot, $taskRoot, $resultRoot, $analysisRoot, $logRoot, $framesRoot)) {
  if (-not (Test-Path $dir -PathType Container)) { New-Item -ItemType Directory -Force -Path $dir | Out-Null }
}

function ConvertTo-PlainData($value) {
  if ($null -eq $value) { return $null }
  if ($value -is [System.Collections.IDictionary]) {
    $map = @{}
    foreach ($key in $value.Keys) { $map[$key] = ConvertTo-PlainData $value[$key] }
    return $map
  }
  if ($value -is [System.Collections.IEnumerable] -and -not ($value -is [string])) {
    $list = @()
    foreach ($item in $value) { $list += ,(ConvertTo-PlainData $item) }
    return $list
  }
  if ($value.PSObject -and $value.PSObject.Properties.Count -gt 0 -and -not ($value -is [string]) -and -not ($value -is [ValueType])) {
    $map = @{}
    foreach ($property in $value.PSObject.Properties) { $map[$property.Name] = ConvertTo-PlainData $property.Value }
    return $map
  }
  return $value
}

function Load-JsonFile($path) {
  if (-not (Test-Path $path -PathType Leaf)) { return $null }
  $raw = Get-Content -Path $path -Raw
  if ([string]::IsNullOrWhiteSpace($raw)) { return $null }
  return ConvertTo-PlainData (ConvertFrom-Json $raw)
}

function Get-OptionalCommandPath($name) {
  try {
    return (Get-Command $name -ErrorAction Stop).Source
  } catch {
    if ($name -eq 'ffmpeg') {
      $fallback = 'C:\Users\Mayn\AppData\Local\Microsoft\WinGet\Packages\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\ffmpeg-8.0.1-full_build\bin\ffmpeg.exe'
      if (Test-Path $fallback -PathType Leaf) { return $fallback }
    }
    if ($name -eq 'tesseract') {
      $fallback = 'C:\Program Files\Tesseract-OCR\tesseract.exe'
      if (Test-Path $fallback -PathType Leaf) { return $fallback }
    }
    return ''
  }
}

function Normalize-UploadFileName($name) {
  $safeName = [IO.Path]::GetFileName($name)
  while ($safeName -match '^task_\d{8}_\d{6}_\d{4}_(.+)$') {
    $safeName = $Matches[1]
  }
  $baseName = [IO.Path]::GetFileNameWithoutExtension($safeName)
  $extension = [IO.Path]::GetExtension($safeName)
  if ($baseName.Length -gt 64) {
    $baseName = $baseName.Substring(0, 64)
  }
  return ($baseName + $extension)
}

function Get-RuntimeStatus() {
  $ffmpegPath = Get-OptionalCommandPath 'ffmpeg'
  $tesseractPath = Get-OptionalCommandPath 'tesseract'
  return @{
    mode = 'real'
    ffmpeg = @{
      available = -not [string]::IsNullOrWhiteSpace($ffmpegPath)
      command = $ffmpegPath
      note = if ($ffmpegPath) { '已检测到 ffmpeg，可切换到真实抽帧入口' } else { '未检测到 ffmpeg，抽帧将自动回退模板模式' }
    }
    tesseract = @{
      available = -not [string]::IsNullOrWhiteSpace($tesseractPath)
      command = $tesseractPath
      note = if ($tesseractPath) { '已检测到 tesseract，可切换到真实 OCR 入口' } else { '未检测到 tesseract，OCR 将自动回退模板模式' }
    }
    config = @{
      pipeline = $pipelineConfigPath
      rulesCatalog = $rulesCatalogPath
    }
  }
}

$demoReport = Load-JsonFile $demoReportPath
$pipelineConfig = Load-JsonFile $pipelineConfigPath
$rulesCatalog = Load-JsonFile $rulesCatalogPath
. $pipelineScriptPath
$listener = [System.Net.HttpListener]::new()
$prefix = "http://localhost:$Port/"
$listener.Prefixes.Add($prefix)
$listener.Start()

$pipelineContext = @{
  analysisRoot = $analysisRoot
  resultRoot = $resultRoot
  logRoot = $logRoot
  framesRoot = $framesRoot
  publicApiBaseUrl = $prefix.TrimEnd('/')
  demoReport = $demoReport
  processorConfig = $pipelineConfig
  rulesCatalog = $rulesCatalog
}

Write-Host "Replay API local server started at $prefix"
Write-Host "Storage root: $dataRoot"
Write-Host "Pipeline script: $pipelineScriptPath"
Write-Host "Pipeline config: $pipelineConfigPath"
Write-Host "Rules catalog: $rulesCatalogPath"
Write-Host "Available endpoints:"
Write-Host "  POST /api/v1/replay/tasks"
Write-Host "  GET  /api/v1/replay/tasks/{task_id}"
Write-Host "  GET  /api/v1/replay/tasks/{task_id}/result"
Write-Host "  GET  /api/v1/replay/tasks/{task_id}/analysis"
Write-Host "  GET  /api/v1/replay/tasks/{task_id}/log"
Write-Host "  GET  /api/v1/replay/tasks/{task_id}/video"
Write-Host "  GET  /api/v1/replay/tasks/{task_id}/export-summary"
Write-Host "  GET  /api/v1/replay/runtime"
Write-Host "  GET  /api/v1/replay/demo-report"
Write-Host "Press Ctrl+C to stop."

function Add-CorsHeaders($response) {
  $response.Headers['Access-Control-Allow-Origin'] = '*'
  $response.Headers['Access-Control-Allow-Methods'] = 'GET,POST,OPTIONS'
  $response.Headers['Access-Control-Allow-Headers'] = 'Content-Type, Authorization'
}

function Write-Json($response, $statusCode, $payload) {
  $response.StatusCode = $statusCode
  Add-CorsHeaders $response
  $response.ContentType = 'application/json; charset=utf-8'
  $json = $payload | ConvertTo-Json -Depth 12
  $bytes = [System.Text.Encoding]::UTF8.GetBytes($json)
  $response.ContentLength64 = $bytes.Length
  $response.OutputStream.Write($bytes, 0, $bytes.Length)
  $response.Close()
}

function Write-Text($response, $statusCode, $text) {
  $response.StatusCode = $statusCode
  Add-CorsHeaders $response
  $response.ContentType = 'text/plain; charset=utf-8'
  $bytes = [System.Text.Encoding]::UTF8.GetBytes($text)
  $response.ContentLength64 = $bytes.Length
  $response.OutputStream.Write($bytes, 0, $bytes.Length)
  $response.Close()
}

function Write-FileResponse($response, $statusCode, $filePath, $contentType) {
  if (-not (Test-Path $filePath -PathType Leaf)) {
    Write-Text $response 404 'Not Found'
    return
  }
  $bytes = [System.IO.File]::ReadAllBytes($filePath)
  $response.StatusCode = $statusCode
  Add-CorsHeaders $response
  $response.ContentType = $contentType
  $response.ContentLength64 = $bytes.Length
  $response.OutputStream.Write($bytes, 0, $bytes.Length)
  $response.Close()
}

function Get-ContentTypeByPath($filePath) {
  $extension = [IO.Path]::GetExtension($filePath).ToLowerInvariant()
  switch ($extension) {
    '.mp4' { return 'video/mp4' }
    '.webm' { return 'video/webm' }
    '.mov' { return 'video/quicktime' }
    '.jpg' { return 'image/jpeg' }
    '.jpeg' { return 'image/jpeg' }
    '.png' { return 'image/png' }
    default { return 'application/octet-stream' }
  }
}

function Get-TaskPath($taskId) { Join-Path $taskRoot "$taskId.json" }
function Get-ResultPath($taskId) { Join-Path $resultRoot "$taskId.json" }
function Save-HashtableJson($path, $payload) { $payload | ConvertTo-Json -Depth 12 | Set-Content -Path $path -Encoding UTF8 }
function Load-HashtableJson($path) { return Load-JsonFile $path }
function New-TaskId() { 'task_' + (Get-Date -Format 'yyyyMMdd_HHmmss') + '_' + (Get-Random -Minimum 1000 -Maximum 9999) }

function Should-SimulateFailure($fileName, $formFields) {
  if ($formFields -and ($formFields['simulate_failure'] -eq 'true' -or $formFields['simulate_failure'] -eq '1')) { return $true }
  if ([string]::IsNullOrWhiteSpace($fileName)) { return $false }
  return $fileName.ToLower().Contains('fail') -or $fileName.Contains('失败')
}

function Get-StageByElapsed([double]$elapsedSeconds, $shouldFail = $false) {
  if ($shouldFail -and $elapsedSeconds -ge 5) {
    return @{ status = 'failed'; progress_stage = 'failed'; progress_percent = 72; message = '分析任务失败：模拟 OCR 识别异常，中止在轮次识别后' }
  }
  if ($elapsedSeconds -ge 8) { return @{ status = 'completed'; progress_stage = 'completed'; progress_percent = 100; message = '分析完成' } }
  if ($elapsedSeconds -ge 6) { return @{ status = 'processing'; progress_stage = 'generating_report'; progress_percent = 88; message = '正在生成教练讲解卡片' } }
  if ($elapsedSeconds -ge 4) { return @{ status = 'processing'; progress_stage = 'detecting_errors'; progress_percent = 68; message = '正在提炼关键失误点' } }
  if ($elapsedSeconds -ge 2) { return @{ status = 'processing'; progress_stage = 'identifying_turns'; progress_percent = 46; message = '正在识别对局轮次与牌权流转' } }
  return @{ status = 'processing'; progress_stage = 'extracting_frames'; progress_percent = 20; message = '正在拆解录屏关键片段' }
}

function Ensure-FailedTaskArtifacts($task) {
  Ensure-StageArtifactsForTask $pipelineContext $task 'identifying_turns' | Out-Null
  $task.analysis_artifact_path = Get-PipelineAnalysisFilePath $pipelineContext $task.task_id 'analysis_summary.json'
  $task.analysis_schema_version = 'v1'
  $task.log_path = Get-PipelineLogPath $pipelineContext $task.task_id
  if (-not $task.failure_logged) {
    Append-PipelineLog $pipelineContext $task.task_id 'failed' ($task.failure_reason)
    $task.failure_logged = $true
  }
}

function Update-TaskRecord($task) {
  $createdAt = [DateTime]::Parse($task.created_at)
  $elapsed = ((Get-Date) - $createdAt).TotalSeconds
  $stage = Get-StageByElapsed $elapsed $task.should_fail
  $task.status = $stage.status
  $task.progress_stage = $stage.progress_stage
  $task.progress_percent = $stage.progress_percent
  $task.message = $stage.message
  $task.updated_at = (Get-Date).ToString('s')

  if ($task.status -eq 'failed') {
    Ensure-FailedTaskArtifacts $task
    Save-HashtableJson (Get-TaskPath $task.task_id) $task
    return $task
  }

  $summary = Ensure-StageArtifactsForTask $pipelineContext $task $task.progress_stage
  if ($summary) {
    $task.analysis_artifact_path = Get-PipelineAnalysisFilePath $pipelineContext $task.task_id 'analysis_summary.json'
    $task.analysis_schema_version = $summary.schema_version
    $task.log_path = Get-PipelineLogPath $pipelineContext $task.task_id
  }

  if ($task.status -eq 'completed') {
    Ensure-TaskResult $pipelineContext $task
    $task.result_path = Get-ResultPath $task.task_id
  }

  Save-HashtableJson (Get-TaskPath $task.task_id) $task
  return $task
}

function Get-TaskRecord($taskId) {
  $task = Load-HashtableJson (Get-TaskPath $taskId)
  if ($null -eq $task) { return $null }
  return Update-TaskRecord $task
}

function Extract-MultipartBoundary($contentType) {
  if ($contentType -match 'boundary=(.+)$') { return $Matches[1].Trim('"') }
  return $null
}

function Read-RequestBytes($request) {
  $memory = New-Object System.IO.MemoryStream
  $request.InputStream.CopyTo($memory)
  return $memory.ToArray()
}

function IndexOf-Bytes([byte[]]$array, [byte[]]$pattern, [int]$startIndex = 0) {
  for ($i = $startIndex; $i -le $array.Length - $pattern.Length; $i++) {
    $matched = $true
    for ($j = 0; $j -lt $pattern.Length; $j++) {
      if ($array[$i + $j] -ne $pattern[$j]) { $matched = $false; break }
    }
    if ($matched) { return $i }
  }
  return -1
}

function Parse-MultipartFormData([byte[]]$bodyBytes, [string]$contentType) {
  $boundary = Extract-MultipartBoundary $contentType
  if (-not $boundary) { throw 'Missing multipart boundary' }
  $delimiter = [System.Text.Encoding]::ASCII.GetBytes("--$boundary")
  $headerSeparator = [System.Text.Encoding]::ASCII.GetBytes("`r`n`r`n")
  $form = @{}
  $files = @{}
  $cursor = 0
  while ($true) {
    $start = IndexOf-Bytes $bodyBytes $delimiter $cursor
    if ($start -lt 0) { break }
    $cursor = $start + $delimiter.Length
    if ($cursor + 1 -lt $bodyBytes.Length -and $bodyBytes[$cursor] -eq 45 -and $bodyBytes[$cursor + 1] -eq 45) { break }
    if ($cursor + 1 -lt $bodyBytes.Length -and $bodyBytes[$cursor] -eq 13 -and $bodyBytes[$cursor + 1] -eq 10) { $cursor += 2 }
    $headerEnd = IndexOf-Bytes $bodyBytes $headerSeparator $cursor
    if ($headerEnd -lt 0) { break }
    $headersText = [System.Text.Encoding]::UTF8.GetString($bodyBytes, $cursor, $headerEnd - $cursor)
    $contentStart = $headerEnd + $headerSeparator.Length
    $nextBoundary = IndexOf-Bytes $bodyBytes $delimiter $contentStart
    if ($nextBoundary -lt 0) { break }
    $contentEnd = $nextBoundary - 2
    if ($contentEnd -lt $contentStart) { $contentEnd = $contentStart }
    $contentLength = $contentEnd - $contentStart
    $contentBytes = New-Object byte[] $contentLength
    [Array]::Copy($bodyBytes, $contentStart, $contentBytes, 0, $contentLength)
    if ($headersText -match 'name="([^"]+)"') {
      $name = $Matches[1]
      if ($headersText -match 'filename="([^"]*)"') {
        $filename = $Matches[1]
        $files[$name] = @{ filename = $filename; bytes = $contentBytes }
      } else {
        $form[$name] = [System.Text.Encoding]::UTF8.GetString($contentBytes)
      }
    }
    $cursor = $nextBoundary
  }
  return @{ fields = $form; files = $files }
}

function Create-TaskFromUpload($request) {
  $contentType = $request.ContentType
  $bodyBytes = Read-RequestBytes $request
  $taskId = New-TaskId
  $createdAt = (Get-Date).ToString('s')
  $fileName = 'uploaded_video.mp4'
  $durationSec = 252
  $size = 0
  $storedPath = ''
  $formFields = @{}

  if ($contentType -like 'multipart/form-data*') {
    $multipart = Parse-MultipartFormData $bodyBytes $contentType
    $formFields = $multipart.fields
    $filePart = $multipart.files['file']
    if ($null -eq $filePart) { throw 'Missing file field' }
    $originalName = if ([string]::IsNullOrWhiteSpace($multipart.fields['file_name'])) { $filePart.filename } else { $multipart.fields['file_name'] }
    $safeName = Normalize-UploadFileName $originalName
    $uploadPath = Join-Path $uploadRoot ("${taskId}_" + $safeName)
    [System.IO.File]::WriteAllBytes($uploadPath, $filePart.bytes)
    $fileName = $safeName
    $durationSec = if ($multipart.fields['duration_sec']) { [double]$multipart.fields['duration_sec'] } else { 252 }
    $size = if ($multipart.fields['size']) { [long]$multipart.fields['size'] } else { $filePart.bytes.Length }
    $storedPath = $uploadPath
  } else {
    $payload = if ($bodyBytes.Length -gt 0) { ConvertTo-PlainData (ConvertFrom-Json ([System.Text.Encoding]::UTF8.GetString($bodyBytes))) } else { @{} }
    $fileName = if ($payload.file_name) { Normalize-UploadFileName $payload.file_name } elseif ($payload.fileName) { Normalize-UploadFileName $payload.fileName } else { $fileName }
    $durationSec = if ($payload.duration_sec) { [double]$payload.duration_sec } elseif ($payload.durationSec) { [double]$payload.durationSec } else { $durationSec }
    $size = if ($payload.size) { [long]$payload.size } else { $size }
    $formFields = $payload
  }

  $shouldFail = Should-SimulateFailure $fileName $formFields
  $failureReason = if ($shouldFail) { '模拟失败：轮次识别阶段触发 OCR 异常，请检查录屏清晰度或重新上传。' } else { '' }

  $task = @{
    task_id = $taskId
    status = 'queued'
    progress_stage = 'queued'
    progress_percent = 0
    message = '上传成功，已进入分析队列'
    created_at = $createdAt
    updated_at = $createdAt
    file_name = $fileName
    duration_sec = $durationSec
    size = $size
    uploaded_file_path = $storedPath
    analysis_artifact_path = ''
    analysis_schema_version = ''
    result_path = ''
    log_path = ''
    runtime_snapshot = Get-RuntimeStatus
    should_fail = $shouldFail
    failure_reason = $failureReason
    failure_logged = $false
  }
  Save-HashtableJson (Get-TaskPath $taskId) $task
  return $task
}

function Build-FailedTaskResponse($taskId, $task) {
  $logPath = Get-PipelineLogPath $pipelineContext $taskId
  $logTail = @()
  if (Test-Path $logPath -PathType Leaf) {
    $logTail = @(Get-Content -Path $logPath | ForEach-Object { [string]$_ } | Select-Object -Last 5)
  }
  return @{
    task_id = $taskId
    status = 'failed'
    title = '当前任务未生成复盘报告'
    message = $task.failure_reason
    suggestions = @(
      '确认录屏清晰，尽量避免遮挡关键出牌区域',
      '重新上传一段 1 到 5 分钟的演示视频',
      '如需稳定演示，可先使用示例报告页'
    )
    log_path = $logPath
    log_tail = $logTail
  }
}

function Build-ExportSummaryPayload($taskId, $task) {
  $analysis = Build-AnalysisPayload $pipelineContext $task
  $result = Load-HashtableJson (Get-ResultPath $taskId)
  if ($null -eq $result) { return $null }

  $candidates = if ($analysis -and $analysis.artifacts) { @($analysis.artifacts.candidate_errors) } else { @() }
  $candidateMap = @{}
  foreach ($candidate in $candidates) {
    if ($candidate.error_type) {
      $candidateMap[[string]$candidate.error_type] = $candidate
    }
  }
  $avgConfidence = if ($candidates.Count -gt 0) {
    [Math]::Round((($candidates | ForEach-Object { [double]($_.confidence) } | Measure-Object -Average).Average), 2)
  } else { 0 }
  $maxSignal = if ($candidates.Count -gt 0) {
    ($candidates | ForEach-Object { [int]($_.ocr_signal_score) } | Measure-Object -Maximum).Maximum
  } else { 0 }
  $avgDecisionQuality = if ($candidates.Count -gt 0) {
    [Math]::Round((($candidates | ForEach-Object { [double]($_.decision_quality_score) } | Measure-Object -Average).Average), 0)
  } else { 0 }
  $avgTeamControl = if ($candidates.Count -gt 0) {
    [Math]::Round((($candidates | ForEach-Object { [double]($_.team_control_score) } | Measure-Object -Average).Average), 0)
  } else { 0 }
  $avgResourceFinish = if ($candidates.Count -gt 0) {
    [Math]::Round((($candidates | ForEach-Object { [double]($_.resource_finish_score) } | Measure-Object -Average).Average), 0)
  } else { 0 }
  $avgEndgameSafety = if ($candidates.Count -gt 0) {
    [Math]::Round((($candidates | ForEach-Object { [double]($_.endgame_safety_score) } | Measure-Object -Average).Average), 0)
  } else { 0 }
  $avgTempoWindow = if ($candidates.Count -gt 0) {
    [Math]::Round((($candidates | ForEach-Object { [double]($_.tempo_window_score) } | Measure-Object -Average).Average), 0)
  } else { 0 }

  return @{
    task_id = $taskId
    exported_at = (Get-Date).ToString('s')
    status = $result.status
    video = @{
      source_name = $result.video.source_name
      duration_sec = $result.video.duration_sec
    }
    summary = @{
      total_errors = $result.summary.total_errors
      win_rate_impact = $result.summary.winRateImpact
      overall_comment = $result.summary.overall_comment
      coach_tip = $result.summary.coach_tip
    }
    pipeline = @{
      extract_mode = if ($analysis) { $analysis.pipeline.extract_mode } else { 'unknown' }
      ocr_mode = if ($analysis) { $analysis.pipeline.ocr_mode } else { 'unknown' }
      evidence_mode = if ($analysis) { $analysis.diagnostics.rules_engine.evidence_mode } else { 'unknown' }
      heuristic_hits = if ($analysis) { $analysis.diagnostics.rules_engine.heuristic_hits } else { 0 }
      structured_hits = if ($analysis) { $analysis.diagnostics.rules_engine.structured_hits } else { 0 }
      recognized_frames = if ($analysis) { $analysis.diagnostics.ocr_reader.recognized_frames } else { 0 }
      region_mode = if ($analysis) { $analysis.diagnostics.ocr_reader.region_mode } else { 'unknown' }
      avg_confidence = $avgConfidence
      max_ocr_signal = $maxSignal
      avg_decision_quality = $avgDecisionQuality
      avg_team_control = $avgTeamControl
      avg_resource_finish = $avgResourceFinish
      avg_endgame_safety = $avgEndgameSafety
      avg_tempo_window = $avgTempoWindow
    }
    key_moments = @(
      $result.key_errors | ForEach-Object {
        $candidate = if ($candidateMap.ContainsKey([string]$_.error_type)) { $candidateMap[[string]$_.error_type] } else { $null }
        @{
          error_id = $_.error_id
          title = $_.title
          timestamp_text = $_.timestamp_text
          severity = $_.severity
          short_desc = $_.short_desc
          decision_labels = if ($candidate) { $candidate.decision_labels } else { $_.decision_labels }
          analysis_brief = if ($candidate) { $candidate.analysis_brief } else { $_.analysis_brief }
          action_assessment = if ($candidate) { $candidate.action_assessment } else { $_.action_assessment }
          recommended_action_type = if ($candidate) { $candidate.recommended_action_type } else { $_.recommended_action_type }
          action_gap_summary = if ($candidate) { $candidate.action_gap_summary } else { $_.action_gap_summary }
          judgment_bias_type = if ($candidate) { $candidate.judgment_bias_type } else { $_.judgment_bias_type }
          reasonableness_verdict = if ($candidate) { $candidate.reasonableness_verdict } else { $_.reasonableness_verdict }
          recommendation_rationale = if ($candidate) { $candidate.recommendation_rationale } else { $_.recommendation_rationale }
          control_flow_assessment = if ($candidate) { $candidate.control_flow_assessment } else { $_.control_flow_assessment }
          resource_tradeoff_assessment = if ($candidate) { $candidate.resource_tradeoff_assessment } else { $_.resource_tradeoff_assessment }
          tempo_window_assessment = if ($candidate) { $candidate.tempo_window_assessment } else { $_.tempo_window_assessment }
          resource_cost_level = if ($candidate) { $candidate.resource_cost_level } else { $_.resource_cost_level }
          turn_exchange_verdict = if ($candidate) { $candidate.turn_exchange_verdict } else { $_.turn_exchange_verdict }
          exchange_worthiness = if ($candidate) { $candidate.exchange_worthiness } else { $_.exchange_worthiness }
          exchange_rationale = if ($candidate) { $candidate.exchange_rationale } else { $_.exchange_rationale }
          lost_benefit_type = if ($candidate) { $candidate.lost_benefit_type } else { $_.lost_benefit_type }
          lost_benefit_severity = if ($candidate) { $candidate.lost_benefit_severity } else { $_.lost_benefit_severity }
          lost_benefit_summary = if ($candidate) { $candidate.lost_benefit_summary } else { $_.lost_benefit_summary }
          better_outcome_hint = if ($candidate) { $candidate.better_outcome_hint } else { $_.better_outcome_hint }
          benefit_domain = if ($candidate) { $candidate.benefit_domain } else { $_.benefit_domain }
          benefit_domain_label = if ($candidate) { $candidate.benefit_domain_label } else { $_.benefit_domain_label }
          opportunity_cost_level = if ($candidate) { $candidate.opportunity_cost_level } else { $_.opportunity_cost_level }
          benefit_model_summary = if ($candidate) { $candidate.benefit_model_summary } else { $_.benefit_model_summary }
          decision_quality_score = if ($candidate) { $candidate.decision_quality_score } else { $_.decision_quality_score }
          score_band = if ($candidate) { $candidate.score_band } else { $_.score_band }
          team_control_score = if ($candidate) { $candidate.team_control_score } else { $_.team_control_score }
          resource_finish_score = if ($candidate) { $candidate.resource_finish_score } else { $_.resource_finish_score }
          endgame_safety_score = if ($candidate) { $candidate.endgame_safety_score } else { $_.endgame_safety_score }
          tempo_window_score = if ($candidate) { $candidate.tempo_window_score } else { $_.tempo_window_score }
          control_signal = if ($candidate) { $candidate.control_signal } else { $_.control_signal }
          hand_pressure_signal = if ($candidate) { $candidate.hand_pressure_signal } else { $_.hand_pressure_signal }
          tempo_signal = if ($candidate) { $candidate.tempo_signal } else { $_.tempo_signal }
        }
      }
    )
  }
}

function Handle-Request($context) {
  $request = $context.Request
  $response = $context.Response
  $method = $request.HttpMethod
  $path = $request.Url.AbsolutePath

  if ($method -eq 'OPTIONS') {
    Add-CorsHeaders $response
    $response.StatusCode = 204
    $response.Close()
    return
  }

  if ($method -eq 'POST' -and $path -eq '/api/v1/replay/tasks') {
    try {
      $task = Create-TaskFromUpload $request
      Write-Json $response 200 @{ task_id = $task.task_id; status = 'queued'; message = '上传成功，已进入分析队列' }
    } catch {
      Write-Json $response 400 @{ message = $_.Exception.Message }
    }
    return
  }

  if ($method -eq 'GET' -and $path -eq '/api/v1/replay/runtime') {
    Write-Json $response 200 (Get-RuntimeStatus)
    return
  }

  if ($method -eq 'GET' -and $path -eq '/api/v1/replay/demo-report') {
    Write-Json $response 200 $demoReport
    return
  }

  if ($method -eq 'GET' -and $path -match '^/api/v1/replay/tasks/([^/]+)/analysis$') {
    $taskId = $Matches[1]
    $task = Get-TaskRecord $taskId
    if ($null -eq $task) {
      Write-Json $response 404 @{ message = '任务不存在'; task_id = $taskId }
      return
    }
    $payload = Build-AnalysisPayload $pipelineContext $task
    if ($null -eq $payload) {
      Write-Json $response 404 @{ message = '中间分析产物不存在'; task_id = $taskId }
      return
    }
    Write-Json $response 200 $payload
    return
  }

  if ($method -eq 'GET' -and $path -match '^/api/v1/replay/tasks/([^/]+)/frames/([^/]+)$') {
    $taskId = $Matches[1]
    $frameId = $Matches[2]
    $task = Get-TaskRecord $taskId
    if ($null -eq $task) {
      Write-Json $response 404 @{ message = '任务不存在'; task_id = $taskId }
      return
    }
    $safeFrameName = [IO.Path]::GetFileNameWithoutExtension($frameId) + '.jpg'
    $framePath = Join-Path (Join-Path $framesRoot $taskId) $safeFrameName
    Write-FileResponse $response 200 $framePath 'image/jpeg'
    return
  }

  if ($method -eq 'GET' -and $path -match '^/api/v1/replay/tasks/([^/]+)/video$') {
    $taskId = $Matches[1]
    $task = Get-TaskRecord $taskId
    if ($null -eq $task) {
      Write-Json $response 404 @{ message = '任务不存在'; task_id = $taskId }
      return
    }
    if ([string]::IsNullOrWhiteSpace($task.uploaded_file_path) -or -not (Test-Path $task.uploaded_file_path -PathType Leaf)) {
      Write-Json $response 404 @{ message = '上传视频不存在'; task_id = $taskId }
      return
    }
    Write-FileResponse $response 200 $task.uploaded_file_path (Get-ContentTypeByPath $task.uploaded_file_path)
    return
  }

  if ($method -eq 'GET' -and $path -match '^/api/v1/replay/tasks/([^/]+)/log$') {
    $taskId = $Matches[1]
    $task = Get-TaskRecord $taskId
    if ($null -eq $task) {
      Write-Json $response 404 @{ message = '任务不存在'; task_id = $taskId }
      return
    }
    $logPath = Get-PipelineLogPath $pipelineContext $taskId
    if (-not (Test-Path $logPath -PathType Leaf)) {
      Write-Json $response 404 @{ message = '任务日志不存在'; task_id = $taskId; exists = $false; log_path = $logPath }
      return
    }
    $logLines = @(Get-Content -Path $logPath | ForEach-Object { [string]$_ })
    $tail = @($logLines | Select-Object -Last 5 | ForEach-Object { [string]$_ })
    Write-Json $response 200 @{ task_id = $taskId; exists = $true; log_path = $logPath; lines = $logLines; tail = $tail }
    return
  }

  if ($method -eq 'GET' -and $path -match '^/api/v1/replay/tasks/([^/]+)/export-summary$') {
    $taskId = $Matches[1]
    $task = Get-TaskRecord $taskId
    if ($null -eq $task) {
      Write-Json $response 404 @{ message = '任务不存在'; task_id = $taskId }
      return
    }
    if ($task.status -ne 'completed') {
      Write-Json $response 409 @{ message = '任务尚未完成'; task_id = $taskId; status = $task.status }
      return
    }
    $payload = Build-ExportSummaryPayload $taskId $task
    Write-Json $response 200 $payload
    return
  }

  if ($method -eq 'GET' -and $path -match '^/api/v1/replay/tasks/([^/]+)/result$') {
    $taskId = $Matches[1]
    $task = Get-TaskRecord $taskId
    if ($null -eq $task) {
      Write-Json $response 404 @{ message = '任务不存在'; task_id = $taskId }
      return
    }
    if ($task.status -eq 'failed') {
      Write-Json $response 409 (Build-FailedTaskResponse $taskId $task)
      return
    }
    if ($task.status -ne 'completed') {
      Write-Json $response 409 @{ message = '任务尚未完成'; task_id = $taskId; status = $task.status }
      return
    }
    $payload = Load-HashtableJson (Get-ResultPath $taskId)
    Write-Json $response 200 $payload
    return
  }

  if ($method -eq 'GET' -and $path -match '^/api/v1/replay/tasks/([^/]+)$') {
    $taskId = $Matches[1]
    $task = Get-TaskRecord $taskId
    if ($null -eq $task) {
      Write-Json $response 404 @{ message = '任务不存在'; task_id = $taskId }
      return
    }
    Write-Json $response 200 @{
      task_id = $task.task_id
      status = $task.status
      progress_stage = $task.progress_stage
      progress_percent = $task.progress_percent
      message = if ($task.status -eq 'failed') { $task.failure_reason } else { $task.message }
    }
    return
  }

  Write-Text $response 404 'Not Found'
}

try {
  while ($listener.IsListening) {
    $context = $listener.GetContext()
    Handle-Request $context
  }
}
finally {
  $listener.Stop()
  $listener.Close()
}
