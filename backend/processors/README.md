# 后端处理器说明

当前后端把“任务状态接口”和“分析流水线处理逻辑”拆成两层：

- `api-server.ps1`
  负责本地 HTTP 服务、上传接收、任务状态推进、接口返回。
- `processors/task-pipeline.ps1`
  负责按处理器链生成阶段产物、聚合中间分析结构、组装最终复盘结果。
- `processors/stages/*.ps1`
  负责各个弱真实分析阶段的独立占位处理器。
- `processors/config/pipeline.config.json`
  负责定义处理器模式、抽帧采样点和后续可切换参数。
- `processors/config/rules.catalog.json`
  负责规则引擎启用规则与错误类型映射。

## 当前处理器链

按顺序调用：

- `extract-frames.ps1`
  抽帧与关键片段处理器。当前支持 `auto` 模式：检测到 `ffmpeg` 时尝试真实抽帧，否则自动回退模板模式。
- `ocr-reader.ps1`
  OCR 与轮次识别处理器。当前支持 `auto` 模式：检测到 `tesseract` 时进入真实入口，否则自动回退模板模式。
- `rules-engine.ps1`
  规则判断与候选失误点处理器。当前从 `rules.catalog.json` 加载启用规则。
- `report-builder`
  报告输入与结果组装占位阶段，当前仍在 `task-pipeline.ps1` 内实现。

## 当前阶段文件

每个任务会在 `backend/data/analysis/<task_id>/` 下生成：

- `01_frame_segments.json`
  关键片段切分结果，并带有 `mode`、`ffmpeg_available`、`fallback_reason`、`frame_output_dir` 等字段。
- `02_turn_timeline.json`
  OCR 与轮次识别结果，并带有 `mode`、`engine`、`tesseract_available`、`fallback_reason` 等字段。
- `03_candidate_errors.json`
  候选失误点，并带有 `rules_summary.catalog`、`enabled_rules`、`matched_rule_ids` 等字段。
- `04_report_input.json`
  报告输入，占位未来大模型总结或模板生成。
- `analysis_summary.json`
  中间分析聚合摘要，供前端 `/analysis` 接口读取。

如果 `ffmpeg` 可用，还会在 `backend/data/frames/<task_id>/` 下输出抽帧图片。

每个任务还会在 `backend/data/logs/` 下生成：

- `<task_id>.log`
  记录各阶段处理器被调用的时间和说明。

## 后续替换方式

如果要开始接弱真实分析，优先替换这些入口：

- `processors/stages/extract-frames.ps1`
- `processors/stages/ocr-reader.ps1`
- `processors/stages/rules-engine.ps1`
- `task-pipeline.ps1` 中的 `Ensure-ReportInputArtifact`

原则是保持 `/analysis` 和 `/result` 接口结构不变，只替换各阶段产物的生成逻辑。
