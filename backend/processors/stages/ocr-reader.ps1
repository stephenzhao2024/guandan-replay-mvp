function Get-OcrStageConfig($context) {
  $default = @{
    processor = 'ocr-reader'
    mode = 'auto'
    engine = 'tesseract'
    regions = @('top_round', 'center_play', 'bottom_hand')
  }
  $config = $context.processorConfig
  if ($config -and $config.stages -and $config.stages.ocr_reader) {
    $stage = $config.stages.ocr_reader
    return @{
      processor = if ($stage.processor) { $stage.processor } else { $default.processor }
      mode = if ($stage.mode) { $stage.mode } else { $default.mode }
      engine = if ($stage.engine) { $stage.engine } else { $default.engine }
      regions = if ($stage.regions) { @($stage.regions) } else { $default.regions }
    }
  }
  return $default
}

function Get-TesseractCommandPath() {
  try {
    return (Get-Command tesseract -ErrorAction Stop).Source
  } catch {
    $fallback = 'C:\Program Files\Tesseract-OCR\tesseract.exe'
    if (Test-Path $fallback -PathType Leaf) { return $fallback }
    return $null
  }
}

function Get-OcrFfmpegCommandPath() {
  try {
    return (Get-Command ffmpeg -ErrorAction Stop).Source
  } catch {
    $fallback = 'C:\Users\Mayn\AppData\Local\Microsoft\WinGet\Packages\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\ffmpeg-8.0.1-full_build\bin\ffmpeg.exe'
    if (Test-Path $fallback -PathType Leaf) { return $fallback }
    return $null
  }
}

function Normalize-OcrText($text) {
  if ([string]::IsNullOrWhiteSpace($text)) { return '' }
  $singleLine = (($text -replace '\r', ' ') -replace '\n', ' ') -replace '\s+', ' '
  return $singleLine.Trim()
}

function Get-OcrSnippet($text) {
  if ([string]::IsNullOrWhiteSpace($text)) { return 'no stable text detected' }
  if ($text.Length -le 48) { return $text }
  return ($text.Substring(0, 48) + '...')
}

function Normalize-OcrCardTokens($text) {
  if ([string]::IsNullOrWhiteSpace($text)) { return @() }
  $normalized = $text.ToUpperInvariant()
  $normalized = $normalized -replace 'O', '0'
  $normalized = $normalized -replace '[^A-Z0-9]', ' '

  $matches = [regex]::Matches($normalized, '10|[2-9]|[AKQJ]')
  return @($matches | ForEach-Object { $_.Value })
}

function Get-OcrRegionDefinitions($config) {
  return @(
    @{
      region_id = 'top_round'
      label = 'Top Round'
      psm = 11
      crop = 'crop=iw*0.30:ih*0.20:iw*0.46:ih*0.24'
      preprocess = @(
        'scale=iw*3:ih*3:flags=lanczos',
        'format=gray',
        'eq=contrast=1.8:brightness=0.06',
        'unsharp=5:5:1.2:5:5:0.0'
      )
      tesseract_args = @('-c', 'tessedit_char_whitelist=0123456789AKQJ')
      priority = 3
    },
    @{
      region_id = 'center_play'
      label = 'Center Play'
      psm = 6
      crop = 'crop=iw*0.70:ih*0.26:iw*0.15:ih*0.33'
      preprocess = @(
        'scale=iw*2.4:ih*2.4:flags=lanczos',
        'format=gray',
        'eq=contrast=1.35:brightness=0.03'
      )
      tesseract_args = @('-c', 'tessedit_char_whitelist=0123456789AKQJ')
      priority = 2
    },
    @{
      region_id = 'bottom_hand'
      label = 'Bottom Hand'
      psm = 6
      crop = 'crop=iw*0.84:ih*0.16:iw*0.08:ih*0.52'
      preprocess = @(
        'scale=iw*2.2:ih*2.2:flags=lanczos',
        'format=gray',
        'eq=contrast=1.25:brightness=0.02'
      )
      tesseract_args = @('-c', 'tessedit_char_whitelist=0123456789AKQJ')
      priority = 1
    }
  ) | Where-Object { @($config.regions) -contains $_.region_id }
}

function Build-OcrTokenSummary($tokens) {
  if (-not $tokens -or $tokens.Count -eq 0) {
    return @{
      token_count = 0
      unique_token_count = 0
      high_card_count = 0
      mid_card_count = 0
      low_card_count = 0
      top_tokens = @()
      token_line = ''
    }
  }

  $uniqueTokens = @($tokens | Select-Object -Unique)
  $highCards = @('A', 'K', 'Q', 'J', '10')
  $midCards = @('9', '8', '7', '6')
  $lowCards = @('5', '4', '3', '2')

  $topTokens = @(
    $tokens |
      Group-Object |
      Sort-Object @{ Expression = { $_.Count }; Descending = $true }, @{ Expression = { $_.Name }; Descending = $false } |
      Select-Object -First 6 |
      ForEach-Object { @{ token = $_.Name; count = $_.Count } }
  )

  return @{
    token_count = $tokens.Count
    unique_token_count = $uniqueTokens.Count
    high_card_count = @($tokens | Where-Object { $highCards -contains $_ }).Count
    mid_card_count = @($tokens | Where-Object { $midCards -contains $_ }).Count
    low_card_count = @($tokens | Where-Object { $lowCards -contains $_ }).Count
    top_tokens = $topTokens
    token_line = ($tokens -join ' ')
  }
}

function Get-TopRepeatedTokens($tokens, $minimumCount = 2) {
  if (-not $tokens -or $tokens.Count -eq 0) { return @() }
  return @(
    $tokens |
      Group-Object |
      Where-Object { $_.Count -ge $minimumCount } |
      Sort-Object @{ Expression = { $_.Count }; Descending = $true }, @{ Expression = { $_.Name }; Descending = $false } |
      ForEach-Object { @{ token = $_.Name; count = $_.Count } }
  )
}

function Get-SequenceWindows($tokens) {
  if (-not $tokens -or $tokens.Count -lt 4) { return @() }
  $joined = $tokens -join ''
  $patterns = @('3456', '4567', '5678', '6789', '78910', '910J', '10JQ', 'JQK', 'QKA')
  return @($patterns | Where-Object { $joined -match [regex]::Escape($_) })
}

function Build-TopRoundStructure($regionHit) {
  $tokens = if ($regionHit -and $regionHit.normalized_tokens) { @($regionHit.normalized_tokens) } else { @() }
  $rawText = if ($regionHit -and $regionHit.ocr_text) { [string]$regionHit.ocr_text } else { '' }
  $numericClusters = @([regex]::Matches($rawText, '\d{2,}') | ForEach-Object { $_.Value })
  $repeated = Get-TopRepeatedTokens $tokens
  $dominant = if ($repeated.Count -gt 0) { $repeated[0].token } elseif ($tokens.Count -gt 0) { $tokens[0] } else { '' }
  $visibleRanks = @($tokens | Select-Object -Unique)
  $statusHint = if ($tokens.Count -ge 6 -or $numericClusters.Count -gt 0) { 'active_round_overlay' } elseif ($tokens.Count -gt 0) { 'partial_overlay' } else { 'not_detected' }

  return @{
    status_hint = $statusHint
    visible_token_count = $tokens.Count
    visible_ranks = $visibleRanks
    dominant_rank = $dominant
    repeated_ranks = $repeated
    numeric_clusters = $numericClusters
    overlay_strength = if ($tokens.Count -ge 6) { 'strong' } elseif ($tokens.Count -gt 0) { 'medium' } else { 'weak' }
  }
}

function Build-BottomHandStructure($regionHit) {
  $tokens = if ($regionHit -and $regionHit.normalized_tokens) { @($regionHit.normalized_tokens) } else { @() }
  $summary = if ($regionHit -and $regionHit.token_summary) { $regionHit.token_summary } else { New-EmptyTokenSummary }
  $repeated = Get-TopRepeatedTokens $tokens
  $sequenceWindows = Get-SequenceWindows $tokens
  $highCardPressure = $summary.high_card_count -ge 8

  return @{
    visible_hand_tokens = $summary.token_count
    unique_hand_tokens = $summary.unique_token_count
    high_card_count = $summary.high_card_count
    mid_card_count = $summary.mid_card_count
    low_card_count = $summary.low_card_count
    repeated_ranks = $repeated
    sequence_windows = $sequenceWindows
    hand_density = if ($summary.token_count -ge 24) { 'dense' } elseif ($summary.token_count -ge 12) { 'medium' } else { 'sparse' }
    pressure_hint = if ($highCardPressure) { 'high-card-heavy' } elseif ($summary.mid_card_count -ge $summary.high_card_count) { 'mid-card-heavy' } else { 'balanced' }
  }
}

function Build-CenterPlayStructure($regionHit) {
  $tokens = if ($regionHit -and $regionHit.normalized_tokens) { @($regionHit.normalized_tokens) } else { @() }
  $summary = if ($regionHit -and $regionHit.token_summary) { $regionHit.token_summary } else { New-EmptyTokenSummary }
  return @{
    visible_play_tokens = $summary.token_count
    top_tokens = if ($summary.top_tokens) { @($summary.top_tokens) } else { @() }
    pressure_hint = if ($summary.high_card_count -ge 4) { 'high-card-on-table' } elseif ($summary.token_count -ge 8) { 'dense-table' } else { 'light-table' }
    token_line = $summary.token_line
  }
}

function Build-RegionStructures($regionHits) {
  $topRound = $regionHits | Where-Object { $_.region_id -eq 'top_round' } | Select-Object -First 1
  $centerPlay = $regionHits | Where-Object { $_.region_id -eq 'center_play' } | Select-Object -First 1
  $bottomHand = $regionHits | Where-Object { $_.region_id -eq 'bottom_hand' } | Select-Object -First 1

  return @{
    top_round = Build-TopRoundStructure $topRound
    center_play = Build-CenterPlayStructure $centerPlay
    bottom_hand = Build-BottomHandStructure $bottomHand
  }
}

function Get-TemporalShiftLabel($delta) {
  if ($delta -ge 8) { return 'sharp-rise' }
  if ($delta -ge 3) { return 'rise' }
  if ($delta -le -8) { return 'sharp-drop' }
  if ($delta -le -3) { return 'drop' }
  return 'stable'
}

function Build-TemporalState($current, $previous, $next) {
  $currentHand = if ($current -and $current.region_structures) { $current.region_structures.bottom_hand } else { $null }
  $currentRound = if ($current -and $current.region_structures) { $current.region_structures.top_round } else { $null }
  $currentCenter = if ($current -and $current.region_structures) { $current.region_structures.center_play } else { $null }
  $prevHand = if ($previous -and $previous.region_structures) { $previous.region_structures.bottom_hand } else { $null }
  $nextHand = if ($next -and $next.region_structures) { $next.region_structures.bottom_hand } else { $null }
  $prevCenter = if ($previous -and $previous.region_structures) { $previous.region_structures.center_play } else { $null }
  $nextCenter = if ($next -and $next.region_structures) { $next.region_structures.center_play } else { $null }

  $handVisible = if ($currentHand) { [int]$currentHand.visible_hand_tokens } else { 0 }
  $prevHandVisible = if ($prevHand) { [int]$prevHand.visible_hand_tokens } else { $handVisible }
  $nextHandVisible = if ($nextHand) { [int]$nextHand.visible_hand_tokens } else { $handVisible }
  $centerVisible = if ($currentCenter) { [int]$currentCenter.visible_play_tokens } else { 0 }
  $prevCenterVisible = if ($prevCenter) { [int]$prevCenter.visible_play_tokens } else { $centerVisible }
  $nextCenterVisible = if ($nextCenter) { [int]$nextCenter.visible_play_tokens } else { $centerVisible }

  $handDeltaFromPrev = $handVisible - $prevHandVisible
  $handDeltaToNext = $nextHandVisible - $handVisible
  $centerDeltaFromPrev = $centerVisible - $prevCenterVisible
  $centerDeltaToNext = $nextCenterVisible - $centerVisible

  return @{
    has_previous = [bool]$previous
    has_next = [bool]$next
    hand_delta_from_prev = $handDeltaFromPrev
    hand_delta_to_next = $handDeltaToNext
    center_delta_from_prev = $centerDeltaFromPrev
    center_delta_to_next = $centerDeltaToNext
    hand_shift = Get-TemporalShiftLabel $handDeltaToNext
    center_shift = Get-TemporalShiftLabel $centerDeltaToNext
    round_status = if ($currentRound) { $currentRound.status_hint } else { 'not_detected' }
    round_overlay_strength = if ($currentRound) { $currentRound.overlay_strength } else { 'weak' }
    pressure_transition = if ($currentCenter) { $currentCenter.pressure_hint } else { 'unknown' }
  }
}

function Attach-TemporalStates($turnTimeline) {
  $timeline = @($turnTimeline)
  for ($i = 0; $i -lt $timeline.Count; $i++) {
    $previous = if ($i -gt 0) { $timeline[$i - 1] } else { $null }
    $next = if ($i -lt ($timeline.Count - 1)) { $timeline[$i + 1] } else { $null }
    $timeline[$i].temporal_state = Build-TemporalState $timeline[$i] $previous $next
  }
  return $timeline
}

function Invoke-TesseractFrame($tesseractPath, $framePath, $psm = 6, $extraArgs = @()) {
  try {
    $arguments = @($framePath, 'stdout', '--psm', $psm) + @($extraArgs)
    $raw = & $tesseractPath @arguments 2>$null | Out-String
    return Normalize-OcrText $raw
  } catch {
    return ''
  }
}

function Get-RegionCropRoot($framePath) {
  $frameDir = Split-Path -Path $framePath -Parent
  $cropDir = Join-Path $frameDir 'regions'
  if (-not (Test-Path $cropDir -PathType Container)) {
    New-Item -ItemType Directory -Force -Path $cropDir | Out-Null
  }
  return $cropDir
}

function Get-RegionCropPath($framePath, $regionId) {
  $frameName = [IO.Path]::GetFileNameWithoutExtension($framePath)
  return Join-Path (Get-RegionCropRoot $framePath) ("{0}_{1}.jpg" -f $frameName, $regionId)
}

function Invoke-CropRegionImage($ffmpegPath, $framePath, $outputPath, $cropExpression, $preprocess = @()) {
  if (-not $ffmpegPath) { return $false }
  $filterParts = @($cropExpression) + @($preprocess | Where-Object { -not [string]::IsNullOrWhiteSpace($_) })
  $arguments = @(
    '-y',
    '-i', $framePath,
    '-vf', ($filterParts -join ','),
    $outputPath
  )
  try {
    $process = Start-Process -FilePath $ffmpegPath -ArgumentList $arguments -NoNewWindow -Wait -PassThru -ErrorAction Stop
    return ($process.ExitCode -eq 0 -and (Test-Path $outputPath -PathType Leaf))
  } catch {
    return $false
  }
}

function Get-PrimaryRegionHit($regionHits) {
  $ordered = @($regionHits | Sort-Object @{ Expression = { $_.priority }; Ascending = $true }, @{ Expression = { $_.token_summary.token_count }; Descending = $true })
  $best = $ordered | Where-Object { $_.token_summary.token_count -gt 0 } | Select-Object -First 1
  if ($best) { return $best }
  return $ordered | Select-Object -First 1
}

function New-EmptyTokenSummary() {
  return @{
    token_count = 0
    unique_token_count = 0
    high_card_count = 0
    mid_card_count = 0
    low_card_count = 0
    top_tokens = @()
    token_line = ''
  }
}

function Invoke-TesseractRegionSet($tesseractPath, $ffmpegPath, $framePath, $config) {
  $regionDefs = Get-OcrRegionDefinitions $config
  $regionHits = @()

  foreach ($region in $regionDefs) {
    $cropPath = Get-RegionCropPath $framePath $region.region_id
    $cropOk = Invoke-CropRegionImage $ffmpegPath $framePath $cropPath $region.crop $region.preprocess
    $ocrPath = if ($cropOk) { $cropPath } else { $framePath }
    $raw = Invoke-TesseractFrame $tesseractPath $ocrPath $region.psm $region.tesseract_args
    $tokens = Normalize-OcrCardTokens $raw
    $regionHits += @{
      region_id = $region.region_id
      label = $region.label
      priority = $region.priority
      preprocess = @($region.preprocess)
      crop_image_path = if ($cropOk) { $cropPath } else { '' }
      used_crop = $cropOk
      ocr_text = $raw
      normalized_tokens = $tokens
      token_summary = Build-OcrTokenSummary $tokens
    }
  }

  return $regionHits
}

function Invoke-TemplateOcrReader($context, $task, $config, $frameArtifact, $reason) {
  $baseErrors = $context.demoReport.key_errors
  $emptyTokenSummary = New-EmptyTokenSummary
  return @{
    task_id = $task.task_id
    schema_version = 'v1'
    stage = 'identifying_turns'
    generated_at = (Get-Date).ToString('s')
    processor = $config.processor
    mode = 'template'
    engine = $config.engine
    fallback_reason = $reason
    tesseract_available = [bool](Get-TesseractCommandPath)
    source_segments = ($frameArtifact.frame_segments | ForEach-Object { $_.segment_id })
    source_frames = if ($frameArtifact.extracted_frames) { ($frameArtifact.extracted_frames | ForEach-Object { $_.frame_id }) } else { @() }
    turn_timeline = @(
      @{ turn_id = 'turn_001'; timestamp_sec = $baseErrors[0].timestamp_sec; seat = 'unknown'; phase = 'midgame'; tag = $baseErrors[0].error_type; ocr_text = ''; normalized_tokens = @(); token_summary = $emptyTokenSummary; region_hits = @() },
      @{ turn_id = 'turn_002'; timestamp_sec = $baseErrors[1].timestamp_sec; seat = 'unknown'; phase = 'midgame'; tag = $baseErrors[1].error_type; ocr_text = ''; normalized_tokens = @(); token_summary = $emptyTokenSummary; region_hits = @() },
      @{ turn_id = 'turn_003'; timestamp_sec = $baseErrors[2].timestamp_sec; seat = 'unknown'; phase = 'endgame'; tag = $baseErrors[2].error_type; ocr_text = ''; normalized_tokens = @(); token_summary = $emptyTokenSummary; region_hits = @() }
    )
    ocr_summary = @{
      recognized_regions = $config.regions
      confidence = 0.61
      recognized_frames = 0
      text_hits = @()
      normalized_hits = @()
      region_mode = 'template'
      observations = @('template OCR placeholder')
    }
    next_upgrade_hint = 'replace with cropped-region OCR and seat recognition'
  }
}

function Get-TimelinePhase($offsetSec) {
  if ($offsetSec -ge 40) { return 'endgame' }
  if ($offsetSec -ge 12) { return 'midgame' }
  return 'opening'
}

function Invoke-RealOcrReader($context, $task, $config, $frameArtifact, $tesseractPath) {
  if (-not $frameArtifact.extracted_frames -or $frameArtifact.extracted_frames.Count -eq 0) {
    return Invoke-TemplateOcrReader $context $task $config $frameArtifact 'no extracted frames available for OCR'
  }

  $ffmpegPath = Get-OcrFfmpegCommandPath
  $turnTimeline = @()
  $textHits = @()
  $normalizedHits = @()
  $recognizedFrames = 0
  $usedCropCount = 0

  foreach ($frame in $frameArtifact.extracted_frames) {
    $framePath = $frame.file_path
    if (-not (Test-Path $framePath -PathType Leaf)) { continue }

    $regionHits = Invoke-TesseractRegionSet $tesseractPath $ffmpegPath $framePath $config
    $primaryRegion = Get-PrimaryRegionHit $regionHits
    $text = if ($primaryRegion) { Normalize-OcrText $primaryRegion.ocr_text } else { '' }
    $tokens = if ($primaryRegion) { @($primaryRegion.normalized_tokens) } else { @() }
    $tokenSummary = if ($primaryRegion) { $primaryRegion.token_summary } else { New-EmptyTokenSummary }

    if (-not [string]::IsNullOrWhiteSpace($text)) { $recognizedFrames += 1 }
    $usedCropCount += @($regionHits | Where-Object { $_.used_crop -eq $true }).Count

    $snippet = Get-OcrSnippet $text
    $textHits += @{
      frame_id = $frame.frame_id
      offset_sec = $frame.offset_sec
      text = $text
      snippet = $snippet
      file_path = $framePath
      primary_region_id = if ($primaryRegion) { $primaryRegion.region_id } else { '' }
    }
    $normalizedHits += @{
      frame_id = $frame.frame_id
      offset_sec = $frame.offset_sec
      tokens = $tokens
      token_summary = $tokenSummary
      regions = $regionHits
      region_structures = Build-RegionStructures $regionHits
    }

    $turnTimeline += @{
      turn_id = ('turn_' + $frame.frame_id.Split('_')[-1])
      timestamp_sec = [int]$frame.offset_sec
      seat = 'unknown'
      phase = (Get-TimelinePhase $frame.offset_sec)
      tag = 'ocr_observation'
      ocr_text = $text
      frame_id = $frame.frame_id
      normalized_tokens = $tokens
      token_summary = $tokenSummary
      region_hits = $regionHits
      region_structures = Build-RegionStructures $regionHits
    }
  }

  if ($turnTimeline.Count -eq 0) {
    return Invoke-TemplateOcrReader $context $task $config $frameArtifact 'real OCR produced no timeline entries'
  }

  $turnTimeline = Attach-TemporalStates $turnTimeline

  $regionMode = if ($usedCropCount -gt 0) { 'real-crop' } else { 'logical' }
  $observations = if ($recognizedFrames -gt 0) {
    @(
      ("real OCR executed on {0} frames" -f $turnTimeline.Count),
      ("stable text detected on {0} frames" -f $recognizedFrames),
      ("region OCR mode: {0}" -f $regionMode),
      'normalized card tokens are now available for rule matching'
    )
  } else {
    @(
      ("real OCR executed on {0} frames" -f $turnTimeline.Count),
      'no stable text detected yet; next step is region crop + language tuning'
    )
  }

  return @{
    task_id = $task.task_id
    schema_version = 'v1'
    stage = 'identifying_turns'
    generated_at = (Get-Date).ToString('s')
    processor = $config.processor
    mode = 'real'
    engine = $config.engine
    fallback_reason = ''
    tesseract_available = $true
    source_segments = ($frameArtifact.frame_segments | ForEach-Object { $_.segment_id })
    source_frames = ($frameArtifact.extracted_frames | ForEach-Object { $_.frame_id })
    turn_timeline = $turnTimeline
    ocr_summary = @{
      recognized_regions = $config.regions
      confidence = if ($recognizedFrames -gt 0) { 0.78 } else { 0.30 }
      recognized_frames = $recognizedFrames
      text_hits = $textHits
      normalized_hits = $normalizedHits
      structured_regions = @('top_round', 'center_play', 'bottom_hand')
      region_mode = $regionMode
      observations = $observations
    }
    next_upgrade_hint = 'next step: tune crop boxes, seat detection, and round metadata OCR'
  }
}

function Invoke-OcrReaderStage($context, $task, $frameArtifact) {
  $config = Get-OcrStageConfig $context
  $tesseractPath = Get-TesseractCommandPath

  if ($config.mode -eq 'template') {
    return Invoke-TemplateOcrReader $context $task $config $frameArtifact 'processor config is template mode'
  }

  if (-not $tesseractPath) {
    return Invoke-TemplateOcrReader $context $task $config $frameArtifact 'tesseract not available on host'
  }

  return Invoke-RealOcrReader $context $task $config $frameArtifact $tesseractPath
}
