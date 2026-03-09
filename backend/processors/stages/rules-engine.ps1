function Get-RulesStageConfig($context) {
  $default = @{
    processor = 'rules-engine'
    mode = 'config'
    catalog = 'rules.catalog.json'
  }
  $config = $context.processorConfig
  if ($config -and $config.stages -and $config.stages.rules_engine) {
    $stage = $config.stages.rules_engine
    return @{
      processor = if ($stage.processor) { $stage.processor } else { $default.processor }
      mode = if ($stage.mode) { $stage.mode } else { $default.mode }
      catalog = if ($stage.catalog) { $stage.catalog } else { $default.catalog }
    }
  }
  return $default
}

function Get-EnabledRules($context) {
  if ($context.rulesCatalog -and $context.rulesCatalog.rules) {
    return @($context.rulesCatalog.rules | Where-Object { $_.enabled -eq $true })
  }
  return @()
}

function Format-TimestampText($seconds) {
  $safeSeconds = [Math]::Max([int]$seconds, 0)
  return [TimeSpan]::FromSeconds($safeSeconds).ToString('mm\:ss')
}

function Get-OcrSignalScore($text) {
  if ([string]::IsNullOrWhiteSpace($text)) { return 0 }
  $matches = [regex]::Matches($text.ToUpperInvariant(), '[AKQJ]|10|[2-9]')
  return $matches.Count
}

function Get-TokenSignalScore($tokens) {
  if (-not $tokens -or $tokens.Count -eq 0) { return 0 }
  return @($tokens | Where-Object { $_ -match '^(10|[2-9]|[AKQJ])$' }).Count
}

function Get-RuleBaseConfidence($ruleId) {
  switch ($ruleId) {
    'teammate-priority' { return 0.72 }
    'bomb-management' { return 0.78 }
    'endgame-timing' { return 0.74 }
    default { return 0.68 }
  }
}

function Get-OcrFeatures($text, $tokens = @()) {
  $normalized = if ($text) { $text.ToUpperInvariant() } else { '' }
  $sourceTokens = if ($tokens -and $tokens.Count -gt 0) { @($tokens) } else { @([regex]::Matches($normalized, '10|[2-9]|[AKQJ]') | ForEach-Object { $_.Value }) }
  $aceCount = @($sourceTokens | Where-Object { $_ -eq 'A' }).Count
  $kingCount = @($sourceTokens | Where-Object { $_ -eq 'K' }).Count
  $queenCount = @($sourceTokens | Where-Object { $_ -eq 'Q' }).Count
  $jackCount = @($sourceTokens | Where-Object { $_ -eq 'J' }).Count
  $uniqueDigits = @($sourceTokens | Where-Object { $_ -match '^(10|[2-9])$' } | Select-Object -Unique)

  return @{
    ace_count = $aceCount
    king_count = $kingCount
    queen_count = $queenCount
    jack_count = $jackCount
    unique_digit_count = $uniqueDigits.Count
    raw = $normalized
    tokens = $sourceTokens
  }
}

function Get-SequenceSignal($tokens) {
  if (-not $tokens -or $tokens.Count -eq 0) { return 0 }
  $joined = $tokens -join ''
  $patterns = @('3456', '4567', '5678', '6789', '78910', '910J', 'JQK', 'QKA')
  $signal = 0
  foreach ($pattern in $patterns) {
    if ($joined -match [regex]::Escape($pattern)) {
      $signal += 2
    }
  }
  return $signal
}

function Get-RuleHeuristicGrade($score) {
  if ($score -ge 10) { return 'strong' }
  if ($score -ge 6) { return 'medium' }
  if ($score -ge 3) { return 'weak' }
  return 'none'
}

function Get-TopRepeatedCount($items) {
  if (-not $items) { return 0 }
  if ($items -is [System.Collections.IEnumerable] -and -not ($items -is [string])) {
    $first = @($items | Select-Object -First 1)
    if ($first.Count -gt 0 -and $first[0].count) { return [int]$first[0].count }
  }
  if ($items.count) { return [int]$items.count }
  return 0
}

function Get-SequenceWindowCount($items) {
  if (-not $items) { return 0 }
  if ($items -is [System.Collections.IEnumerable] -and -not ($items -is [string])) { return @($items).Count }
  return 1
}

function Get-RuleStructureResult($rule, $timelinePoint) {
  $roundState = if ($timelinePoint -and $timelinePoint.region_structures) { $timelinePoint.region_structures.top_round } else { $null }
  $handState = if ($timelinePoint -and $timelinePoint.region_structures) { $timelinePoint.region_structures.bottom_hand } else { $null }
  $centerState = if ($timelinePoint -and $timelinePoint.region_structures) { $timelinePoint.region_structures.center_play } else { $null }
  $temporalState = if ($timelinePoint -and $timelinePoint.temporal_state) { $timelinePoint.temporal_state } else { $null }

  $score = 0
  $matched = $false
  $reason = [string]$rule.description
  $evidence = 'region structures are not strong enough yet'
  $boost = 0.00

  switch ($rule.rule_id) {
    'teammate-priority' {
      if ($handState) {
        if ($handState.pressure_hint -eq 'mid-card-heavy') { $score += 4 }
        if ($handState.hand_density -eq 'dense') { $score += 3 }
        $score += [Math]::Min([int]($handState.mid_card_count), 6)
      }
      if ($centerState -and $centerState.pressure_hint -eq 'high-card-on-table') { $score += 4 }
      if ($roundState -and $roundState.status_hint -eq 'active_round_overlay') { $score += 2 }
      if ($temporalState -and $temporalState.center_shift -in @('rise', 'sharp-rise')) { $score += 3 }
      if ($temporalState -and $temporalState.hand_shift -in @('drop', 'sharp-drop')) { $score += 2 }
      $matched = $score -ge 10
      if ($matched) {
        $boost = if ($score -ge 14) { 0.13 } else { 0.10 }
        $reason = 'structured regions suggest teammate-priority pressure with active table flow'
        $evidence = 'bottom-hand density, center-play pressure, and forward table pressure change jointly indicate a continued pressure spot, making teammate-priority plausible'
      }
    }
    'bomb-management' {
      if ($handState) {
        if ($handState.pressure_hint -eq 'high-card-heavy') { $score += 5 }
        if ($handState.hand_density -eq 'dense') { $score += 3 }
        $score += [Math]::Min((Get-TopRepeatedCount $handState.repeated_ranks), 8)
        $score += [Math]::Min([int]($handState.high_card_count / 2), 6)
      }
      if ($centerState -and $centerState.visible_play_tokens -ge 20) { $score += 2 }
      if ($temporalState -and $temporalState.hand_shift -eq 'stable') { $score += 2 }
      $matched = $score -ge 12
      if ($matched) {
        $boost = if ($score -ge 17) { 0.15 } else { 0.12 }
        $reason = 'structured hand summary suggests concentrated high-card retention and repeat ranks'
        $evidence = 'bottom-hand structure shows high-card pressure, repeated ranks, and limited hand-state movement, making bomb-management plausible'
      }
    }
    'endgame-timing' {
      if ($handState) {
        if ($handState.pressure_hint -eq 'high-card-heavy') { $score += 4 }
        if ($handState.hand_density -eq 'medium') { $score += 3 }
        if ($handState.hand_density -eq 'sparse') { $score += 5 }
        $score += Get-SequenceWindowCount $handState.sequence_windows
      }
      if ($roundState -and $roundState.overlay_strength -in @('medium', 'strong')) { $score += 3 }
      if ($centerState -and $centerState.visible_play_tokens -le 28) { $score += 3 }
      if ($temporalState -and $temporalState.hand_shift -in @('drop', 'sharp-drop')) { $score += 4 }
      if ($temporalState -and $temporalState.center_shift -in @('drop', 'sharp-drop')) { $score += 2 }
      $matched = $score -ge 9
      if ($matched) {
        $boost = if ($score -ge 13) { 0.13 } else { 0.10 }
        $reason = 'structured regions suggest retained high cards with a tighter late-hand spread'
        $evidence = 'round overlay, hand-pressure retention, and a forward drop in visible cards suggest a late-hand timing decision, making endgame-timing plausible'
      }
    }
  }

  return @{
    matched = $matched
    score = $score
    boost = $boost
    reason = $reason
    evidence = $evidence
  }
}

function Get-RuleHeuristicResult($rule, $timelinePoint) {
  $ocrText = if ($timelinePoint -and $timelinePoint.ocr_text) { [string]$timelinePoint.ocr_text } else { '' }
  $tokens = if ($timelinePoint -and $timelinePoint.normalized_tokens) { @($timelinePoint.normalized_tokens) } else { @() }
  $score = if ($tokens.Count -gt 0) { Get-TokenSignalScore $tokens } else { Get-OcrSignalScore $ocrText }
  $features = Get-OcrFeatures $ocrText $tokens
  $sequenceSignal = Get-SequenceSignal $features.tokens
  $structure = Get-RuleStructureResult $rule $timelinePoint
  $matched = $false
  $reason = [string]$rule.description
  $boost = 0.00
  $evidence = 'template narrative remains primary for this point'
  $heuristicScore = 0

  switch ($rule.rule_id) {
    'teammate-priority' {
      $heuristicScore = ($features.queen_count * 2) + $features.jack_count + $features.unique_digit_count + $sequenceSignal
      $matched = $heuristicScore -ge 8
      if ($matched) {
        $boost = if ($heuristicScore -ge 11) { 0.10 } else { 0.08 }
        $reason = 'real OCR hit suggests a dense mid-card sequence and continued hand pressure'
        $evidence = 'real OCR indicates many mid cards plus sequence markers, so teammate-priority is a plausible label'
      }
    }
    'bomb-management' {
      $heuristicScore = (($features.ace_count + $features.king_count + $features.queen_count) * 2) + [Math]::Max(0, 5 - $features.unique_digit_count)
      $matched = $heuristicScore -ge 9
      if ($matched) {
        $boost = if ($heuristicScore -ge 12) { 0.12 } else { 0.10 }
        $reason = 'real OCR hit suggests a concentrated high-card cluster and low spread'
        $evidence = 'real OCR indicates a tight cluster of high cards with low digit spread, so bomb-management is a plausible label'
      }
    }
    'endgame-timing' {
      $heuristicScore = ($features.ace_count * 3) + $features.king_count + [Math]::Max(0, 6 - $features.unique_digit_count)
      $matched = $heuristicScore -ge 7
      if ($matched) {
        $boost = if ($heuristicScore -ge 10) { 0.10 } else { 0.08 }
        $reason = 'real OCR hit suggests high-card retention during a shrinking hand spread'
        $evidence = 'real OCR indicates an endgame-like card spread with retained high cards, so endgame-timing is plausible'
      }
    }
    default {
      $heuristicScore = $score
      $matched = $score -ge 6
      if ($matched) {
        $evidence = 'real OCR contains enough card markers to support a weak heuristic match'
      }
    }
  }

  if ($structure.matched -and $structure.score -ge $heuristicScore) {
    $matched = $true
    $reason = $structure.reason
    $evidence = $structure.evidence
    $boost = [Math]::Max($boost, $structure.boost)
  } elseif ($structure.matched) {
    $evidence = $evidence + ' Structured signal: ' + $structure.evidence
    $boost = [Math]::Max($boost, $structure.boost)
  }

  $combinedScore = [Math]::Max($heuristicScore, $structure.score)
  $evidenceMode = if ($structure.matched) { 'structured-heuristic' } elseif ($matched) { 'ocr-heuristic' } else { 'timeline-fallback' }

  return @{
    matched = $matched
    ocr_text = $ocrText
    ocr_signal_score = $score
    boost = $boost
    reason = $reason
    evidence = $evidence
    heuristic_score = $heuristicScore
    heuristic_grade = Get-RuleHeuristicGrade $heuristicScore
    structure_match = $structure.matched
    structure_score = $structure.score
    combined_score = $combinedScore
    evidence_mode = $evidenceMode
  }
}

function Get-DecisionLabels($rule, $timelinePoint, $heuristic) {
  $labels = @()
  $roundState = if ($timelinePoint -and $timelinePoint.region_structures) { $timelinePoint.region_structures.top_round } else { $null }
  $handState = if ($timelinePoint -and $timelinePoint.region_structures) { $timelinePoint.region_structures.bottom_hand } else { $null }
  $centerState = if ($timelinePoint -and $timelinePoint.region_structures) { $timelinePoint.region_structures.center_play } else { $null }
  $temporalState = if ($timelinePoint -and $timelinePoint.temporal_state) { $timelinePoint.temporal_state } else { $null }

  if ($roundState -and $roundState.status_hint -eq 'active_round_overlay') { $labels += 'active-control' }
  if ($handState -and $handState.pressure_hint -eq 'high-card-heavy') { $labels += 'high-card-pressure' }
  if ($handState -and $handState.hand_density -eq 'dense') { $labels += 'dense-hand' }
  if ($centerState -and $centerState.pressure_hint -eq 'high-card-on-table') { $labels += 'high-table-pressure' }
  if ($temporalState -and $temporalState.center_shift -in @('rise', 'sharp-rise')) { $labels += 'table-pressure-up' }
  if ($temporalState -and $temporalState.center_shift -in @('drop', 'sharp-drop')) { $labels += 'table-pressure-down' }
  if ($temporalState -and $temporalState.hand_shift -in @('drop', 'sharp-drop')) { $labels += 'hand-shrinking' }
  if ($temporalState -and $temporalState.hand_shift -eq 'stable') { $labels += 'hand-stable' }
  if ($heuristic.structure_match) { $labels += 'structure-driven' }
  if ($heuristic.evidence_mode -eq 'ocr-heuristic') { $labels += 'ocr-driven' }

  switch ($rule.rule_id) {
    'teammate-priority' { $labels += 'priority-misread' }
    'bomb-management' { $labels += 'resource-risk' }
    'endgame-timing' { $labels += 'endgame-risk' }
  }

  return @($labels | Select-Object -Unique)
}

function Build-AnalysisBrief($rule, $timelinePoint, $heuristic) {
  $labels = Get-DecisionLabels $rule $timelinePoint $heuristic
  $prefix = switch ($rule.rule_id) {
    'teammate-priority' { 'Current point looks like a priority-flow judgment error' }
    'bomb-management' { 'Current point looks like a bomb or high-card resource management error' }
    'endgame-timing' { 'Current point looks like an endgame timing error' }
    default { 'Current point looks like a timeline-driven judgment error' }
  }
  if ($labels.Count -gt 0) {
    return $prefix + '; labels: ' + ($labels -join ', ')
  }
  return $prefix
}

function Get-ControlSignal($timelinePoint, $heuristic) {
  $temporalState = if ($timelinePoint -and $timelinePoint.temporal_state) { $timelinePoint.temporal_state } else { $null }
  $centerState = if ($timelinePoint -and $timelinePoint.region_structures) { $timelinePoint.region_structures.center_play } else { $null }
  if ($heuristic.evidence_mode -eq 'structured-heuristic' -and $temporalState -and $temporalState.center_shift -in @('rise', 'sharp-rise')) {
    return 'control_rising'
  }
  if ($heuristic.evidence_mode -eq 'structured-heuristic' -and $temporalState -and $temporalState.center_shift -in @('drop', 'sharp-drop')) {
    return 'control_falling'
  }
  if ($centerState -and $centerState.pressure_hint -eq 'high-card-on-table') {
    return 'control_under_pressure'
  }
  return 'control_unclear'
}

function Get-HandPressureSignal($timelinePoint) {
  $handState = if ($timelinePoint -and $timelinePoint.region_structures) { $timelinePoint.region_structures.bottom_hand } else { $null }
  if (-not $handState) { return 'unknown' }
  if ($handState.pressure_hint -eq 'high-card-heavy') { return 'high_card_retention' }
  if ($handState.hand_density -eq 'dense') { return 'dense_hand_pressure' }
  if ($handState.hand_density -eq 'sparse') { return 'thin_hand_pressure' }
  return 'balanced_hand_pressure'
}

function Get-TempoSignal($timelinePoint) {
  $temporalState = if ($timelinePoint -and $timelinePoint.temporal_state) { $timelinePoint.temporal_state } else { $null }
  if (-not $temporalState) { return 'unknown' }
  if ($temporalState.hand_shift -in @('drop', 'sharp-drop') -and $temporalState.center_shift -in @('rise', 'sharp-rise')) {
    return 'tempo_accelerating'
  }
  if ($temporalState.hand_shift -eq 'stable' -and $temporalState.center_shift -in @('drop', 'sharp-drop')) {
    return 'tempo_stalling'
  }
  if ($temporalState.center_shift -in @('rise', 'sharp-rise')) {
    return 'tempo_pressuring'
  }
  return 'tempo_flat'
}

function Get-ActionAssessment($ruleId) {
  switch ($ruleId) {
    'teammate-priority' { return 'control_overreach' }
    'bomb-management' { return 'resource_overcommit' }
    'endgame-timing' { return 'timing_misread' }
    default { return 'judgment_gap' }
  }
}

function Get-RecommendedActionType($ruleId) {
  switch ($ruleId) {
    'teammate-priority' { return 'yield_control_to_teammate' }
    'bomb-management' { return 'preserve_bomb_structure' }
    'endgame-timing' { return 'delay_high_card_release' }
    default { return 're-evaluate_tempo' }
  }
}

function Build-ActionGapSummary($ruleId, $controlSignal, $handSignal, $tempoSignal) {
  switch ($ruleId) {
    'teammate-priority' {
      return "Actual play likely grabbed control too early. Better pattern is to hold your own control and let teammate pressure continue. Signals: $controlSignal / $handSignal / $tempoSignal"
    }
    'bomb-management' {
      return "Actual play likely spent strong resources too early. Better pattern is to keep bomb or high-card structure intact for the next pressure window. Signals: $controlSignal / $handSignal / $tempoSignal"
    }
    'endgame-timing' {
      return "Actual play likely released the closing card too soon. Better pattern is to delay the high-card release until the table pressure actually drops. Signals: $controlSignal / $handSignal / $tempoSignal"
    }
    default {
      return "Actual play likely diverged from the safer tempo choice. Signals: $controlSignal / $handSignal / $tempoSignal"
    }
  }
}

function Get-JudgmentBiasType($ruleId) {
  switch ($ruleId) {
    'teammate-priority' { return '牌权判断偏差' }
    'bomb-management' { return '资源判断偏差' }
    'endgame-timing' { return '收尾时机偏差' }
    default { return '节奏判断偏差' }
  }
}

function Get-ReasonablenessVerdict($ruleId, $heuristic, $controlSignal, $tempoSignal) {
  $base = if ($heuristic.structure_match -or $heuristic.heuristic_match) { '疑似不合理' } else { '证据不足' }
  switch ($ruleId) {
    'teammate-priority' {
      if ($controlSignal -eq 'control_rising') { return '疑似过早抢权' }
      return $base
    }
    'bomb-management' {
      if ($tempoSignal -eq 'tempo_stalling') { return '疑似资源使用过重' }
      return $base
    }
    'endgame-timing' {
      if ($tempoSignal -in @('tempo_flat', 'tempo_pressuring')) { return '疑似收尾时机过早' }
      return $base
    }
    default { return $base }
  }
}

function Build-RecommendationRationale($ruleId, $controlSignal, $handSignal, $tempoSignal) {
  switch ($ruleId) {
    'teammate-priority' {
      return "当前更像队友牌权延续局面，建议先让队友维持压制，再用你手里的控制牌兜底。依据: $controlSignal / $handSignal / $tempoSignal"
    }
    'bomb-management' {
      return "当前更像资源保留局面，建议把炸弹或高牌结构留给下一次真正的收口窗口。依据: $controlSignal / $handSignal / $tempoSignal"
    }
    'endgame-timing' {
      return "当前更像收尾等待局面，建议先用过渡牌观察桌面压力，再决定是否交出最大单牌。依据: $controlSignal / $handSignal / $tempoSignal"
    }
    default {
      return "当前更适合先观察节奏变化，再决定是否主动接管牌权。依据: $controlSignal / $handSignal / $tempoSignal"
    }
  }
}

function Get-ControlFlowAssessment($controlSignal, $temporalState) {
  if ($controlSignal -eq 'control_rising') { return '牌权正在上行，不宜主动抢断己方连续压制' }
  if ($controlSignal -eq 'control_falling') { return '牌权正在下滑，更适合保留关键控制资源等待下个窗口' }
  if ($controlSignal -eq 'control_under_pressure') { return '当前牌权受压，贸然接管容易把兜底牌过早暴露' }
  if ($temporalState -and $temporalState.center_shift -in @('rise', 'sharp-rise')) { return '桌面压力上升，优先判断谁更该留在牌权里' }
  return '当前牌权流转信号仍偏弱'
}

function Get-ResourceTradeoffAssessment($ruleId, $handState, $handSignal) {
  if ($ruleId -eq 'bomb-management') {
    return '高价值资源更适合换取终局控制，而不是换一个短回合出手权'
  }
  if ($handSignal -eq 'high_card_retention') {
    return '当前手牌仍保留高牌压力，资源交换应更谨慎'
  }
  if ($handState -and $handState.hand_density -eq 'dense') {
    return '手牌结构还厚，优先保留组合完整性比短期抢权更重要'
  }
  return '当前资源交换信号中性'
}

function Get-TempoWindowAssessment($tempoSignal) {
  switch ($tempoSignal) {
    'tempo_pressuring' { return '当前更像连续施压窗口，应顺着已有节奏推进' }
    'tempo_accelerating' { return '节奏正在加速，动作价值取决于是否能把优势连成连续轮次' }
    'tempo_stalling' { return '当前更像停滞窗口，不值得为了短期出手牺牲关键资源' }
    'tempo_flat' { return '当前节奏平缓，更适合等更明确的收尾窗口' }
    default { return '当前节奏窗口仍不够清晰' }
  }
}

function Get-ResourceCostLevel($ruleId, $handSignal) {
  switch ($ruleId) {
    'bomb-management' { return 'high' }
    'endgame-timing' { return 'medium' }
    'teammate-priority' {
      if ($handSignal -eq 'high_card_retention') { return 'medium' }
      return 'low'
    }
    default { return 'medium' }
  }
}

function Get-TurnExchangeVerdict($ruleId, $controlSignal, $tempoSignal) {
  switch ($ruleId) {
    'teammate-priority' {
      if ($controlSignal -eq 'control_rising') { return '不值得为当前出手权抢断牌权链条' }
      return '当前接管出手权收益有限'
    }
    'bomb-management' {
      if ($tempoSignal -eq 'tempo_stalling') { return '不值得为短回合出手权支付高资源成本' }
      return '当前出手权价值低于资源保留价值'
    }
    'endgame-timing' {
      if ($tempoSignal -eq 'tempo_flat') { return '不值得提前为当前回合暴露收尾牌' }
      return '当前出手权不足以换掉终局兜底价值'
    }
    default { return '当前出手权交换价值不明确' }
  }
}

function Get-ExchangeWorthiness($ruleId, $controlSignal, $handSignal, $tempoSignal) {
  switch ($ruleId) {
    'teammate-priority' {
      if ($controlSignal -eq 'control_rising' -and $tempoSignal -eq 'tempo_pressuring') { return 'low' }
      return 'medium'
    }
    'bomb-management' {
      if ($handSignal -eq 'high_card_retention') { return 'low' }
      return 'medium'
    }
    'endgame-timing' {
      if ($tempoSignal -in @('tempo_flat', 'tempo_pressuring')) { return 'low' }
      return 'medium'
    }
    default { return 'medium' }
  }
}

function Build-ExchangeRationale($ruleId, $controlSignal, $handSignal, $tempoSignal) {
  switch ($ruleId) {
    'teammate-priority' {
      return "当前出手权的边际收益低于连续压制收益，优先保证队友牌权不断线。依据: $controlSignal / $handSignal / $tempoSignal"
    }
    'bomb-management' {
      return "当前回合带来的收益不足以覆盖炸弹或高牌结构被拆散的代价。依据: $controlSignal / $handSignal / $tempoSignal"
    }
    'endgame-timing' {
      return "当前回合不值得提前暴露终局兜底牌，应该把高牌留到真正的收尾节点。依据: $controlSignal / $handSignal / $tempoSignal"
    }
    default {
      return "当前交换值仍偏低，应优先保留后续更高价值的出手窗口。依据: $controlSignal / $handSignal / $tempoSignal"
    }
  }
}

function Get-LostBenefitType($ruleId) {
  switch ($ruleId) {
    'teammate-priority' { return '牌权连续性损失' }
    'bomb-management' { return '资源回报不足' }
    'endgame-timing' { return '终局兜底暴露' }
    default { return '节奏收益损失' }
  }
}

function Get-LostBenefitSeverity($ruleId, $resourceCostLevel) {
  if ($ruleId -eq 'bomb-management' -and $resourceCostLevel -eq 'high') { return 'high' }
  if ($ruleId -eq 'teammate-priority') { return 'medium' }
  if ($ruleId -eq 'endgame-timing') { return 'medium' }
  return 'low'
}

function Build-LostBenefitSummary($ruleId, $controlSignal, $handSignal, $tempoSignal) {
  switch ($ruleId) {
    'teammate-priority' {
      return "这手更可能损失的是连续压制收益：原本可以顺着队友牌权继续逼出对手应对牌。依据: $controlSignal / $handSignal / $tempoSignal"
    }
    'bomb-management' {
      return "这手更可能损失的是资源回报：你付出了高价值资源，但没有换到等价的终局控制收益。依据: $controlSignal / $handSignal / $tempoSignal"
    }
    'endgame-timing' {
      return "这手更可能损失的是终局兜底收益：关键高牌提前暴露后，最后一轮的安全控制能力下降。依据: $controlSignal / $handSignal / $tempoSignal"
    }
    default {
      return "这手更可能损失的是后续节奏收益，而不是当前回合的即时收益。依据: $controlSignal / $handSignal / $tempoSignal"
    }
  }
}

function Get-BetterOutcomeHint($ruleId) {
  switch ($ruleId) {
    'teammate-priority' { return '更可能保住队友牌权连续性' }
    'bomb-management' { return '更可能保住终局强控资源' }
    'endgame-timing' { return '更可能保住最后单张轮次的兜底能力' }
    default { return '更可能保住下一轮更高价值的出手窗口' }
  }
}

function Get-BenefitDomain($ruleId) {
  switch ($ruleId) {
    'teammate-priority' { return 'team-control' }
    'bomb-management' { return 'resource-finish' }
    'endgame-timing' { return 'endgame-safety' }
    default { return 'tempo-window' }
  }
}

function Get-BenefitDomainLabel($domain) {
  switch ($domain) {
    'team-control' { return '队友协同收益' }
    'resource-finish' { return '终局资源收益' }
    'endgame-safety' { return '残局安全收益' }
    'tempo-window' { return '节奏窗口收益' }
    default { return '综合收益' }
  }
}

function Get-OpportunityCostLevel($ruleId, $exchangeWorthiness, $lostBenefitSeverity) {
  if ($exchangeWorthiness -eq 'low' -and $lostBenefitSeverity -eq 'high') { return 'high' }
  if ($ruleId -eq 'teammate-priority' -and $exchangeWorthiness -eq 'low') { return 'medium' }
  if ($ruleId -eq 'endgame-timing' -and $exchangeWorthiness -eq 'low') { return 'medium' }
  return 'low'
}

function Build-BenefitModelSummary($domainLabel, $turnExchangeVerdict, $lostBenefitSummary) {
  return "$domainLabel 受损。$turnExchangeVerdict。$lostBenefitSummary"
}

function Get-DecisionQualityScore($exchangeWorthiness, $resourceCostLevel, $lostBenefitSeverity, $structureMatch) {
  $score = 78
  switch ($exchangeWorthiness) {
    'low' { $score -= 24 }
    'medium' { $score -= 12 }
  }
  switch ($resourceCostLevel) {
    'high' { $score -= 16 }
    'medium' { $score -= 8 }
  }
  switch ($lostBenefitSeverity) {
    'high' { $score -= 18 }
    'medium' { $score -= 10 }
  }
  if ($structureMatch) { $score -= 6 }
  return [Math]::Max([Math]::Min($score, 95), 18)
}

function Get-ScoreBand($score) {
  if ($score -ge 70) { return 'acceptable' }
  if ($score -ge 50) { return 'risky' }
  return 'poor'
}

function Clamp-Score($value) {
  return [Math]::Max([Math]::Min([int]$value, 95), 15)
}

function Get-SubScores($ruleId, $controlSignal, $handSignal, $tempoSignal, $resourceCostLevel, $lostBenefitSeverity) {
  $teamControl = 70
  $resourceFinish = 70
  $endgameSafety = 70
  $tempoWindow = 70

  switch ($controlSignal) {
    'control_rising' { $teamControl -= 26; $tempoWindow -= 8 }
    'control_falling' { $teamControl -= 10; $resourceFinish -= 8 }
    'control_under_pressure' { $teamControl -= 12; $endgameSafety -= 10 }
  }

  switch ($handSignal) {
    'high_card_retention' { $resourceFinish -= 12; $endgameSafety -= 8 }
    'dense_hand_pressure' { $resourceFinish -= 6 }
    'thin_hand_pressure' { $endgameSafety -= 4 }
  }

  switch ($tempoSignal) {
    'tempo_pressuring' { $tempoWindow -= 16 }
    'tempo_stalling' { $tempoWindow -= 20; $resourceFinish -= 6 }
    'tempo_flat' { $tempoWindow -= 12; $endgameSafety -= 6 }
    'tempo_accelerating' { $tempoWindow -= 10; $teamControl -= 6 }
  }

  switch ($resourceCostLevel) {
    'high' { $resourceFinish -= 18 }
    'medium' { $resourceFinish -= 8 }
  }

  switch ($lostBenefitSeverity) {
    'high' { $teamControl -= 4; $resourceFinish -= 8; $endgameSafety -= 8; $tempoWindow -= 4 }
    'medium' { $teamControl -= 2; $resourceFinish -= 4; $endgameSafety -= 4; $tempoWindow -= 2 }
  }

  switch ($ruleId) {
    'teammate-priority' { $teamControl -= 12 }
    'bomb-management' { $resourceFinish -= 12 }
    'endgame-timing' { $endgameSafety -= 12 }
  }

  return @{
    team_control_score = Clamp-Score $teamControl
    resource_finish_score = Clamp-Score $resourceFinish
    endgame_safety_score = Clamp-Score $endgameSafety
    tempo_window_score = Clamp-Score $tempoWindow
  }
}

function New-CandidateError($matchingError, $rule, $timelinePoint, $heuristic, $index) {
  $timestampSec = if ($timelinePoint -and $null -ne $timelinePoint.timestamp_sec) { [int]$timelinePoint.timestamp_sec } else { [int]$matchingError.timestamp_sec }
  $baseConfidence = Get-RuleBaseConfidence $rule.rule_id
  $signalBoost = if ($heuristic.ocr_signal_score -ge 10) { 0.06 } elseif ($heuristic.ocr_signal_score -ge 5) { 0.03 } else { 0.00 }
  $confidence = [Math]::Min([Math]::Round(($baseConfidence + $heuristic.boost + $signalBoost), 2), 0.95)
  $controlSignal = Get-ControlSignal $timelinePoint $heuristic
  $handSignal = Get-HandPressureSignal $timelinePoint
  $tempoSignal = Get-TempoSignal $timelinePoint
  $resourceCostLevel = Get-ResourceCostLevel $rule.rule_id $handSignal
  $turnExchangeVerdict = Get-TurnExchangeVerdict $rule.rule_id $controlSignal $tempoSignal
  $exchangeWorthiness = Get-ExchangeWorthiness $rule.rule_id $controlSignal $handSignal $tempoSignal
  $exchangeRationale = Build-ExchangeRationale $rule.rule_id $controlSignal $handSignal $tempoSignal
  $lostBenefitType = Get-LostBenefitType $rule.rule_id
  $lostBenefitSeverity = Get-LostBenefitSeverity $rule.rule_id $resourceCostLevel
  $lostBenefitSummary = Build-LostBenefitSummary $rule.rule_id $controlSignal $handSignal $tempoSignal
  $betterOutcomeHint = Get-BetterOutcomeHint $rule.rule_id
  $benefitDomain = Get-BenefitDomain $rule.rule_id
  $benefitDomainLabel = Get-BenefitDomainLabel $benefitDomain
  $opportunityCostLevel = Get-OpportunityCostLevel $rule.rule_id $exchangeWorthiness $lostBenefitSeverity
  $decisionQualityScore = Get-DecisionQualityScore $exchangeWorthiness $resourceCostLevel $lostBenefitSeverity $heuristic.structure_match
  $scoreBand = Get-ScoreBand $decisionQualityScore
  $subScores = Get-SubScores $rule.rule_id $controlSignal $handSignal $tempoSignal $resourceCostLevel $lostBenefitSeverity

  return @{
    candidate_id = 'candidate_' + $matchingError.error_id.Split('_')[-1]
    timestamp_sec = $timestampSec
    timestamp_text = Format-TimestampText $timestampSec
    error_type = $matchingError.error_type
    severity = $rule.severity
    confidence = $confidence
    reason = $heuristic.reason
    rule_id = $rule.rule_id
    rule_label = $rule.label
    source_turn_id = if ($timelinePoint) { $timelinePoint.turn_id } else { '' }
    source_frame_id = if ($timelinePoint) { $timelinePoint.frame_id } else { '' }
    source_ocr_text = $heuristic.ocr_text
    source_tokens = if ($timelinePoint -and $timelinePoint.normalized_tokens) { @($timelinePoint.normalized_tokens) } else { @() }
    source_token_line = if ($timelinePoint -and $timelinePoint.token_summary) { $timelinePoint.token_summary.token_line } else { '' }
    source_round_state = if ($timelinePoint -and $timelinePoint.region_structures) { $timelinePoint.region_structures.top_round } else { @{} }
    source_hand_summary = if ($timelinePoint -and $timelinePoint.region_structures) { $timelinePoint.region_structures.bottom_hand } else { @{} }
    source_center_play = if ($timelinePoint -and $timelinePoint.region_structures) { $timelinePoint.region_structures.center_play } else { @{} }
    source_temporal_state = if ($timelinePoint -and $timelinePoint.temporal_state) { $timelinePoint.temporal_state } else { @{} }
    source_evidence = $heuristic.evidence
    decision_labels = Get-DecisionLabels $rule $timelinePoint $heuristic
    analysis_brief = Build-AnalysisBrief $rule $timelinePoint $heuristic
    control_signal = $controlSignal
    hand_pressure_signal = $handSignal
    tempo_signal = $tempoSignal
    action_assessment = Get-ActionAssessment $rule.rule_id
    recommended_action_type = Get-RecommendedActionType $rule.rule_id
    action_gap_summary = Build-ActionGapSummary $rule.rule_id $controlSignal $handSignal $tempoSignal
    judgment_bias_type = Get-JudgmentBiasType $rule.rule_id
    reasonableness_verdict = Get-ReasonablenessVerdict $rule.rule_id $heuristic $controlSignal $tempoSignal
    recommendation_rationale = Build-RecommendationRationale $rule.rule_id $controlSignal $handSignal $tempoSignal
    control_flow_assessment = Get-ControlFlowAssessment $controlSignal $(if ($timelinePoint) { $timelinePoint.temporal_state } else { $null })
    resource_tradeoff_assessment = Get-ResourceTradeoffAssessment $rule.rule_id $(if ($timelinePoint -and $timelinePoint.region_structures) { $timelinePoint.region_structures.bottom_hand } else { $null }) $handSignal
    tempo_window_assessment = Get-TempoWindowAssessment $tempoSignal
    resource_cost_level = $resourceCostLevel
    turn_exchange_verdict = $turnExchangeVerdict
    exchange_worthiness = $exchangeWorthiness
    exchange_rationale = $exchangeRationale
    lost_benefit_type = $lostBenefitType
    lost_benefit_severity = $lostBenefitSeverity
    lost_benefit_summary = $lostBenefitSummary
    better_outcome_hint = $betterOutcomeHint
    benefit_domain = $benefitDomain
    benefit_domain_label = $benefitDomainLabel
    opportunity_cost_level = $opportunityCostLevel
    benefit_model_summary = Build-BenefitModelSummary $benefitDomainLabel $turnExchangeVerdict $lostBenefitSummary
    decision_quality_score = $decisionQualityScore
    score_band = $scoreBand
    team_control_score = $subScores.team_control_score
    resource_finish_score = $subScores.resource_finish_score
    endgame_safety_score = $subScores.endgame_safety_score
    tempo_window_score = $subScores.tempo_window_score
    ocr_signal_score = $heuristic.ocr_signal_score
    heuristic_match = $heuristic.matched
    heuristic_score = $heuristic.heuristic_score
    heuristic_grade = $heuristic.heuristic_grade
    structure_match = $heuristic.structure_match
    structure_score = $heuristic.structure_score
    combined_score = $heuristic.combined_score
    evidence_mode = $heuristic.evidence_mode
    rank = $index + 1
  }
}

function Invoke-RulesEngineStage($context, $task, $timelineArtifact) {
  $config = Get-RulesStageConfig $context
  $baseErrors = $context.demoReport.key_errors
  $enabledRules = Get-EnabledRules $context
  $timeline = @($timelineArtifact.turn_timeline | Sort-Object timestamp_sec)
  $candidateErrors = @()
  $matchedRules = @()
  $usedTurnIds = @()

  foreach ($rule in $enabledRules) {
    $matchingError = $baseErrors | Where-Object { $_.error_type -eq $rule.error_type } | Select-Object -First 1
    if ($null -eq $matchingError) { continue }

    $availableTimeline = @($timeline | Where-Object { $usedTurnIds -notcontains $_.turn_id })
    $heuristicMatches = @()
    foreach ($timelinePoint in $availableTimeline) {
      $heuristic = Get-RuleHeuristicResult $rule $timelinePoint
      if ($heuristic.matched) {
        $heuristicMatches += @{
          timeline = $timelinePoint
          heuristic = $heuristic
        }
      }
    }

    $selectedTimeline = $null
    $selectedHeuristic = $null
    if ($heuristicMatches.Count -gt 0) {
      $selected = $heuristicMatches |
        Sort-Object @{ Expression = { $_.heuristic.combined_score }; Descending = $true }, @{ Expression = { $_.heuristic.ocr_signal_score }; Descending = $true }, @{ Expression = { $_.timeline.timestamp_sec }; Descending = $false } |
        Select-Object -First 1
      $selectedTimeline = $selected.timeline
      $selectedHeuristic = $selected.heuristic
    } elseif ($availableTimeline.Count -gt 0) {
      $selectedTimeline = $availableTimeline[0]
      $selectedHeuristic = Get-RuleHeuristicResult $rule $selectedTimeline
      $selectedHeuristic.reason = [string]$rule.description
      $selectedHeuristic.evidence = 'no heuristic hit; fallback to the nearest real timeline point'
    } else {
      $selectedHeuristic = @{
        matched = $false
        ocr_text = ''
        ocr_signal_score = 0
        boost = 0
        reason = [string]$rule.description
        evidence = 'no timeline point available; fallback to template-only rule mapping'
        heuristic_score = 0
        heuristic_grade = 'none'
        structure_match = $false
        structure_score = 0
        combined_score = 0
        evidence_mode = 'template-only'
      }
    }

    if ($selectedTimeline) {
      $usedTurnIds += $selectedTimeline.turn_id
    }

    $candidate = New-CandidateError $matchingError $rule $selectedTimeline $selectedHeuristic $candidateErrors.Count
    $candidateErrors += $candidate
    $matchedRules += $rule.rule_id
  }

  $heuristicHits = @($candidateErrors | Where-Object { $_.heuristic_match -eq $true }).Count
  $structuredHits = @($candidateErrors | Where-Object { $_.structure_match -eq $true }).Count
  $ocrTimelineHits = @($timeline | Where-Object { -not [string]::IsNullOrWhiteSpace($_.ocr_text) }).Count
  $evidenceMode = if ($structuredHits -gt 0) {
    'structured-heuristic'
  } elseif ($heuristicHits -gt 0) {
    'ocr-heuristic'
  } elseif ($ocrTimelineHits -gt 0) {
    'timeline+ocr'
  } else {
    'template-only'
  }

  return @{
    task_id = $task.task_id
    schema_version = 'v1'
    stage = 'detecting_errors'
    generated_at = (Get-Date).ToString('s')
    processor = $config.processor
    mode = $config.mode
    source_turn_ids = ($timelineArtifact.turn_timeline | ForEach-Object { $_.turn_id })
    candidate_errors = $candidateErrors
    rules_summary = @{
      catalog = $config.catalog
      enabled_rules = ($enabledRules | ForEach-Object { $_.rule_id })
      matched_rules = $matchedRules.Count
      matched_rule_ids = $matchedRules
      evidence_mode = $evidenceMode
      heuristic_hits = $heuristicHits
      structured_hits = $structuredHits
    }
    next_upgrade_hint = 'replace OCR token heuristics with real card-layout recognition and reconstructed turn state'
  }
}
