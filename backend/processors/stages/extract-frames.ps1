function Get-FrameStageConfig($context) {
  $default = @{
    processor = 'extract-frames'
    mode = 'auto'
    sample_count = 3
    sample_offsets_sec = @(2, 14, 38)
    output_format = 'jpg'
  }
  $config = $context.processorConfig
  if ($config -and $config.stages -and $config.stages.extract_frames) {
    $stage = $config.stages.extract_frames
    return @{
      processor = if ($stage.processor) { $stage.processor } else { $default.processor }
      mode = if ($stage.mode) { $stage.mode } else { $default.mode }
      sample_count = if ($stage.sample_count) { [int]$stage.sample_count } else { $default.sample_count }
      sample_offsets_sec = if ($stage.sample_offsets_sec) { @($stage.sample_offsets_sec) } else { $default.sample_offsets_sec }
      output_format = if ($stage.output_format) { $stage.output_format } else { $default.output_format }
    }
  }
  return $default
}

function Get-FrameOutputRoot($context, $taskId) {
  Join-Path $context.framesRoot $taskId
}

function Get-FrameOutputPath($context, $taskId, $index, $format) {
  $fileName = ('frame_{0:D2}.{1}' -f $index, $format)
  Join-Path (Get-FrameOutputRoot $context $taskId) $fileName
}

function Ensure-FrameOutputRoot($context, $taskId) {
  $dir = Get-FrameOutputRoot $context $taskId
  if (-not (Test-Path $dir -PathType Container)) {
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
  }
  return $dir
}

function Get-FfmpegCommandPath() {
  try {
    return (Get-Command ffmpeg -ErrorAction Stop).Source
  } catch {
    $fallback = 'C:\Users\Mayn\AppData\Local\Microsoft\WinGet\Packages\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\ffmpeg-8.0.1-full_build\bin\ffmpeg.exe'
    if (Test-Path $fallback -PathType Leaf) { return $fallback }
    return $null
  }
}

function Invoke-TemplateExtractFrames($context, $task, $config, $reason) {
  Ensure-FrameOutputRoot $context $task.task_id | Out-Null
  return @{
    task_id = $task.task_id
    schema_version = 'v1'
    stage = 'extracting_frames'
    generated_at = (Get-Date).ToString('s')
    processor = $config.processor
    mode = 'template'
    fallback_reason = $reason
    ffmpeg_available = [bool](Get-FfmpegCommandPath)
    frame_output_dir = Get-FrameOutputRoot $context $task.task_id
    extracted_frames = @()
    frame_segments = @(
      @{ segment_id = 'segment_01'; start_sec = 118; end_sec = 142; label = '中盘牌权争夺' },
      @{ segment_id = 'segment_02'; start_sec = 176; end_sec = 194; label = '炸弹资源使用' },
      @{ segment_id = 'segment_03'; start_sec = 214; end_sec = 228; label = '残局收尾判断' }
    )
    next_upgrade_hint = '后续可替换为真实抽帧、镜头切分和关键片段检测'
  }
}

function Invoke-RealExtractFrames($context, $task, $config, $ffmpegPath) {
  Ensure-FrameOutputRoot $context $task.task_id | Out-Null
  $offsets = @($config.sample_offsets_sec)
  $frames = @()
  $successful = 0

  for ($i = 0; $i -lt $offsets.Count; $i++) {
    $outputPath = Get-FrameOutputPath $context $task.task_id ($i + 1) $config.output_format
    $offset = [double]$offsets[$i]
    $arguments = @(
      '-y',
      '-ss', $offset,
      '-i', $task.uploaded_file_path,
      '-frames:v', '1',
      $outputPath
    )
    try {
      $process = Start-Process -FilePath $ffmpegPath -ArgumentList $arguments -NoNewWindow -Wait -PassThru -ErrorAction Stop
      if ($process.ExitCode -eq 0 -and (Test-Path $outputPath -PathType Leaf)) {
        $successful += 1
        $frames += @{
          frame_id = ('frame_{0:D2}' -f ($i + 1))
          offset_sec = $offset
          file_path = $outputPath
        }
      }
    } catch {
    }
  }

  if ($successful -eq 0) {
    return Invoke-TemplateExtractFrames $context $task $config 'ffmpeg 已检测到，但真实抽帧未成功生成图片'
  }

  $segments = @()
  foreach ($frame in $frames) {
    $segments += @{
      segment_id = $frame.frame_id
      start_sec = [Math]::Max(0, [int]$frame.offset_sec - 3)
      end_sec = [int]$frame.offset_sec + 3
      label = ('抽帧样本 {0}' -f $frame.frame_id)
    }
  }

  return @{
    task_id = $task.task_id
    schema_version = 'v1'
    stage = 'extracting_frames'
    generated_at = (Get-Date).ToString('s')
    processor = $config.processor
    mode = 'real'
    fallback_reason = ''
    ffmpeg_available = $true
    frame_output_dir = Get-FrameOutputRoot $context $task.task_id
    extracted_frames = $frames
    frame_segments = $segments
    next_upgrade_hint = '已接入真实抽帧入口，后续可增加关键帧筛选和片段聚类'
  }
}

function Invoke-ExtractFramesStage($context, $task) {
  $config = Get-FrameStageConfig $context
  $ffmpegPath = Get-FfmpegCommandPath

  if ([string]::IsNullOrWhiteSpace($task.uploaded_file_path) -or -not (Test-Path $task.uploaded_file_path -PathType Leaf)) {
    return Invoke-TemplateExtractFrames $context $task $config '上传文件不存在，无法执行真实抽帧'
  }

  if ($config.mode -eq 'template') {
    return Invoke-TemplateExtractFrames $context $task $config '处理器配置为 template 模式'
  }

  if (-not $ffmpegPath) {
    return Invoke-TemplateExtractFrames $context $task $config '本机未安装 ffmpeg，自动回退到模板抽帧'
  }

  return Invoke-RealExtractFrames $context $task $config $ffmpegPath
}
