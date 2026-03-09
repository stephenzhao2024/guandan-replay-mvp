$stageProcessorsRoot = Join-Path $PSScriptRoot 'stages'
. (Join-Path $stageProcessorsRoot 'extract-frames.ps1')
. (Join-Path $stageProcessorsRoot 'ocr-reader.ps1')
. (Join-Path $stageProcessorsRoot 'rules-engine.ps1')

function Get-PipelineAnalysisTaskRoot($context, $taskId) {
  Join-Path $context.analysisRoot $taskId
}

function Get-PipelineAnalysisFilePath($context, $taskId, $fileName) {
  Join-Path (Get-PipelineAnalysisTaskRoot $context $taskId) $fileName
}

function Get-PipelineLogPath($context, $taskId) {
  Join-Path $context.logRoot ("$taskId.log")
}

function Save-PipelineJson($path, $payload) {
  $payload | ConvertTo-Json -Depth 12 | Set-Content -Path $path -Encoding UTF8
}

function Load-PipelineJson($path) {
  if (-not (Test-Path $path -PathType Leaf)) { return $null }
  $raw = Get-Content -Path $path -Raw
  if ([string]::IsNullOrWhiteSpace($raw)) { return $null }
  return ConvertTo-PlainData (ConvertFrom-Json $raw)
}

function Append-PipelineLog($context, $taskId, $stage, $message) {
  if (-not (Test-Path $context.logRoot -PathType Container)) {
    New-Item -ItemType Directory -Force -Path $context.logRoot | Out-Null
  }
  $line = "[{0}] [{1}] {2}" -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $stage, $message
  Add-Content -Path (Get-PipelineLogPath $context $taskId) -Value $line -Encoding UTF8
}

function Ensure-PipelineTaskRoot($context, $taskId) {
  $dir = Get-PipelineAnalysisTaskRoot $context $taskId
  if (-not (Test-Path $dir -PathType Container)) {
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
  }
  return $dir
}

function Write-PipelineStageArtifact($context, $taskId, $fileName, $payload) {
  Ensure-PipelineTaskRoot $context $taskId | Out-Null
  Save-PipelineJson (Get-PipelineAnalysisFilePath $context $taskId $fileName) $payload
}

function Ensure-FrameSegmentsArtifact($context, $task) {
  $path = Get-PipelineAnalysisFilePath $context $task.task_id '01_frame_segments.json'
  if (Test-Path $path -PathType Leaf) { return Load-PipelineJson $path }
  $payload = Invoke-ExtractFramesStage $context $task
  if ($payload.mode -eq 'real') {
    Append-PipelineLog $context $task.task_id 'extracting_frames' ('调用 extract-frames 处理器完成真实抽帧，输出目录: ' + $payload.frame_output_dir)
  } else {
    Append-PipelineLog $context $task.task_id 'extracting_frames' ('调用 extract-frames 处理器生成模板抽帧数据，原因: ' + $payload.fallback_reason)
  }
  Write-PipelineStageArtifact $context $task.task_id '01_frame_segments.json' $payload
  return $payload
}

function Ensure-TurnTimelineArtifact($context, $task) {
  $path = Get-PipelineAnalysisFilePath $context $task.task_id '02_turn_timeline.json'
  if (Test-Path $path -PathType Leaf) { return Load-PipelineJson $path }
  $frameArtifact = Ensure-FrameSegmentsArtifact $context $task
  $payload = Invoke-OcrReaderStage $context $task $frameArtifact
  if ($payload.mode -eq 'real') {
    Append-PipelineLog $context $task.task_id 'identifying_turns' '调用 ocr-reader 处理器完成真实 OCR 入口处理'
  } else {
    Append-PipelineLog $context $task.task_id 'identifying_turns' ('调用 ocr-reader 处理器生成模板 OCR 数据，原因: ' + $payload.fallback_reason)
  }
  Write-PipelineStageArtifact $context $task.task_id '02_turn_timeline.json' $payload
  return $payload
}

function Ensure-CandidateErrorsArtifact($context, $task) {
  $path = Get-PipelineAnalysisFilePath $context $task.task_id '03_candidate_errors.json'
  if (Test-Path $path -PathType Leaf) { return Load-PipelineJson $path }
  $timelineArtifact = Ensure-TurnTimelineArtifact $context $task
  $payload = Invoke-RulesEngineStage $context $task $timelineArtifact
  Append-PipelineLog $context $task.task_id 'detecting_errors' ('调用 rules-engine 处理器生成候选失误点，占用规则表: ' + $payload.rules_summary.catalog)
  Write-PipelineStageArtifact $context $task.task_id '03_candidate_errors.json' $payload
  return $payload
}

function Ensure-ReportInputArtifact($context, $task) {
  $path = Get-PipelineAnalysisFilePath $context $task.task_id '04_report_input.json'
  if (Test-Path $path -PathType Leaf) { return Load-PipelineJson $path }
  Append-PipelineLog $context $task.task_id 'generating_report' '组装报告输入占位数据，等待后续接入总结生成器'
  $payload = @{
    task_id = $task.task_id
    schema_version = 'v1'
    stage = 'generating_report'
    generated_at = (Get-Date).ToString('s')
    processor = 'report-builder'
    mode = 'template'
    report_input = @{
      summary_hint = $context.demoReport.summary.overall_comment
      selected_error_ids = @('candidate_001', 'candidate_002', 'candidate_003')
      coach_focus = '优先强调队友牌权、炸弹资源和残局时机'
    }
    next_upgrade_hint = '后续可替换为模板生成器或大模型总结器'
  }
  Write-PipelineStageArtifact $context $task.task_id '04_report_input.json' $payload
  return $payload
}

function Ensure-AnalysisSummaryArtifact($context, $task, $pipelineStage = 'generating_report', $pipelineStatus = 'completed') {
  $frameArtifact = Load-PipelineJson (Get-PipelineAnalysisFilePath $context $task.task_id '01_frame_segments.json')
  $ocrArtifact = Load-PipelineJson (Get-PipelineAnalysisFilePath $context $task.task_id '02_turn_timeline.json')
  $rulesArtifact = Load-PipelineJson (Get-PipelineAnalysisFilePath $context $task.task_id '03_candidate_errors.json')
  $payload = @{
    schema_version = 'v1'
    task_id = $task.task_id
    video_meta = @{
      file_name = $task.file_name
      duration_sec = $task.duration_sec
      size = $task.size
      uploaded_file_path = $task.uploaded_file_path
    }
    pipeline = @{
      stage = $pipelineStage
      status = $pipelineStatus
      generated_at = (Get-Date).ToString('s')
      stage_files = @(
        '01_frame_segments.json',
        '02_turn_timeline.json',
        '03_candidate_errors.json',
        '04_report_input.json'
      )
      processors = @(
        'extract-frames',
        'ocr-reader',
        'rules-engine',
        'report-builder'
      )
      log_path = Get-PipelineLogPath $context $task.task_id
      extract_mode = if ($frameArtifact) { $frameArtifact.mode } else { 'unknown' }
      ocr_mode = if ($ocrArtifact) { $ocrArtifact.mode } else { 'unknown' }
      rules_catalog = if ($rulesArtifact) { $rulesArtifact.rules_summary.catalog } else { '' }
      notes = @(
        '当前已具备真实抽帧入口，未安装 ffmpeg 时会自动回退模板模式',
        '当前已具备真实 OCR 入口，未安装 tesseract 时会自动回退模板模式',
        '规则引擎已开始按 OCR 片段特征做第一版非模板化匹配'
      )
    }
  }
  Write-PipelineStageArtifact $context $task.task_id 'analysis_summary.json' $payload
  return $payload
}

function Ensure-StageArtifactsForTask($context, $task, $progressStage) {
  if ($progressStage -in @('extracting_frames','identifying_turns','detecting_errors','generating_report','completed')) {
    Ensure-FrameSegmentsArtifact $context $task | Out-Null
  }
  if ($progressStage -in @('identifying_turns','detecting_errors','generating_report','completed')) {
    Ensure-TurnTimelineArtifact $context $task | Out-Null
  }
  if ($progressStage -in @('detecting_errors','generating_report','completed')) {
    Ensure-CandidateErrorsArtifact $context $task | Out-Null
  }
  if ($progressStage -in @('generating_report','completed')) {
    Ensure-ReportInputArtifact $context $task | Out-Null
  }

  $pipelineStatus = if ($progressStage -eq 'completed') { 'completed' } else { 'processing' }
  return Ensure-AnalysisSummaryArtifact $context $task $progressStage $pipelineStatus
}

function Build-AnalysisPayload($context, $task) {
  $summary = Load-PipelineJson (Get-PipelineAnalysisFilePath $context $task.task_id 'analysis_summary.json')
  if ($null -eq $summary) { return $null }
  $frameSegments = Load-PipelineJson (Get-PipelineAnalysisFilePath $context $task.task_id '01_frame_segments.json')
  $turnTimeline = Load-PipelineJson (Get-PipelineAnalysisFilePath $context $task.task_id '02_turn_timeline.json')
  $candidateErrors = Load-PipelineJson (Get-PipelineAnalysisFilePath $context $task.task_id '03_candidate_errors.json')
  $reportInput = Load-PipelineJson (Get-PipelineAnalysisFilePath $context $task.task_id '04_report_input.json')

  return @{
    schema_version = $summary.schema_version
    task_id = $summary.task_id
    video_meta = $summary.video_meta
    runtime_snapshot = if ($task.runtime_snapshot) { $task.runtime_snapshot } else { @{} }
    pipeline = $summary.pipeline
    artifacts = @{
      frame_segments = if ($frameSegments) { $frameSegments.frame_segments } else { @() }
      extracted_frames = if ($frameSegments) { $frameSegments.extracted_frames } else { @() }
      turn_timeline = if ($turnTimeline) { $turnTimeline.turn_timeline } else { @() }
      candidate_errors = if ($candidateErrors) { $candidateErrors.candidate_errors } else { @() }
    }
    diagnostics = @{
      extract_frames = if ($frameSegments) { @{
        mode = $frameSegments.mode
        fallback_reason = $frameSegments.fallback_reason
        ffmpeg_available = $frameSegments.ffmpeg_available
        frame_output_dir = $frameSegments.frame_output_dir
      } } else { @{} }
      ocr_reader = if ($turnTimeline) { @{
        mode = $turnTimeline.mode
        fallback_reason = $turnTimeline.fallback_reason
        tesseract_available = $turnTimeline.tesseract_available
        engine = $turnTimeline.engine
        recognized_frames = $turnTimeline.ocr_summary.recognized_frames
        region_mode = $turnTimeline.ocr_summary.region_mode
        recognized_regions = $turnTimeline.ocr_summary.recognized_regions
        structured_regions = $turnTimeline.ocr_summary.structured_regions
        observations = $turnTimeline.ocr_summary.observations
      } } else { @{} }
      rules_engine = if ($candidateErrors) { $candidateErrors.rules_summary } else { @{} }
    }
    report_input = if ($reportInput) { $reportInput.report_input } else { @{} }
  }
}

function Build-ResultPayload($context, $task) {
  $analysis = Build-AnalysisPayload $context $task
  $result = ConvertTo-PlainData $context.demoReport
  $result.task_id = $task.task_id
  $result.video.source_name = $task.file_name
  $result.video.duration_sec = $task.duration_sec
  if ($analysis -and $analysis.report_input.summary_hint) {
    $result.summary.overall_comment = $analysis.report_input.summary_hint
  }
  if ($analysis -and $analysis.artifacts -and $analysis.artifacts.candidate_errors) {
    foreach ($error in $result.key_errors) {
      $candidate = $analysis.artifacts.candidate_errors | Where-Object { $_.error_type -eq $error.error_type } | Select-Object -First 1
      if ($candidate) {
        $error.timestamp_sec = $candidate.timestamp_sec
        if ($candidate.timestamp_text) {
          $error.timestamp_text = $candidate.timestamp_text
        }
        if ($candidate.source_evidence) {
          $error.detail.coach_comment = $error.detail.coach_comment + ' 当前依据：' + $candidate.source_evidence + '。'
        }
        if ($candidate.source_ocr_text) {
          $error.short_desc = $error.short_desc + ' OCR观察：' + $candidate.source_ocr_text.Substring(0, [Math]::Min(28, $candidate.source_ocr_text.Length))
        }
      }
    }
  }
  return $result
}

function Ensure-TaskResult($context, $task) {
  Ensure-StageArtifactsForTask $context $task 'completed' | Out-Null
  $resultPath = Join-Path $context.resultRoot "$($task.task_id).json"
  if (-not (Test-Path $resultPath -PathType Leaf)) {
    Append-PipelineLog $context $task.task_id 'completed' '根据中间产物组装最终复盘结果'
    $result = Build-ResultPayload $context $task
    Save-PipelineJson $resultPath $result
  }
}

