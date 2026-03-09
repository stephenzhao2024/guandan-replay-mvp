# 掼蛋复盘小程序 MVP

这是第一轮可演示版本，目标是走通“上传视频 -> 分析中 -> 复盘结果”的假闭环流程，并统一采用方案 A“牌桌教练台”作为主视觉继续推进。

## 当前技术栈

- 原生 HTML + CSS + JavaScript
- Hash 路由单页结构
- 按跨端习惯拆分的 `pages / components / services / mocks / store / utils / config`
- PowerShell 本地静态前端服务
- PowerShell `HttpListener` 本地后端骨架
- 浏览器 `video` 播放器实现时间跳转

## 如何启动前端

1. 双击 `start-server.bat`
2. 保持弹出的 PowerShell 窗口不要关闭
3. 在浏览器访问 [http://localhost:8080](http://localhost:8080)

## 如何启动后端

1. 双击 `backend\start-backend.bat`
2. 保持弹出的 PowerShell 窗口不要关闭
3. 后端默认运行在 [http://localhost:3000](http://localhost:3000)

## 当前主流程

- 首页：`#/`
- 上传页：`#/upload`
- 分析中页：`#/processing`
- 复盘结果页：`#/result`
- 示例报告页：`#/demo`
- 产品说明页：`#/about`

## 当前接口

- `POST /api/v1/replay/tasks`
- `GET /api/v1/replay/tasks/{task_id}`
- `GET /api/v1/replay/tasks/{task_id}/result`
- `GET /api/v1/replay/tasks/{task_id}/analysis`
- `GET /api/v1/replay/demo-report`

## 第六轮 OCR 与规则配置准备层

后端现在已经从单一模板脚本，拆成“API 调度层 + 处理器链 + 任务日志 + 抽帧/OCR/规则配置”：

- 上传文件：`backend/data/uploads`
- 任务记录：`backend/data/tasks`
- 阶段产物目录：`backend/data/analysis/<task_id>/`
- 抽帧输出目录：`backend/data/frames/<task_id>/`
- 任务日志：`backend/data/logs/<task_id>.log`
- 最终结果：`backend/data/results`

### 当前流水线

1. 上传视频并创建任务
2. 任务状态按阶段推进
3. 处理器链按顺序运行：
   - `extract-frames`
   - `ocr-reader`
   - `rules-engine`
   - `report-builder`
4. `extract-frames` 会优先尝试真实抽帧：
   - 如果检测到 `ffmpeg`，进入真实抽帧入口
   - 如果没检测到，自动回退模板模式
5. `ocr-reader` 会优先尝试真实 OCR：
   - 如果检测到 `tesseract`，进入真实 OCR 入口
   - 如果没检测到，自动回退模板模式
6. `rules-engine` 会从 `rules.catalog.json` 读取启用规则
7. 各阶段依次生成中间文件：
   - `01_frame_segments.json`
   - `02_turn_timeline.json`
   - `03_candidate_errors.json`
   - `04_report_input.json`
   - `analysis_summary.json`
8. 结果页会额外读取 `/analysis` 接口并展示流水线摘要
9. 任务完成时，由中间阶段文件组装最终结果 JSON

### 处理器结构

- `backend/api-server.ps1`
  API 调度层，负责接收上传、任务状态接口和结果接口。
- `backend/processors/task-pipeline.ps1`
  流水线调度层，负责串联各处理器、写入日志、聚合中间分析和组装最终结果。
- `backend/processors/config/pipeline.config.json`
  处理器模式和抽帧/OCR 配置。
- `backend/processors/config/rules.catalog.json`
  规则表配置。
- `backend/processors/stages/extract-frames.ps1`
  第一版真实抽帧入口脚手架。
- `backend/processors/stages/ocr-reader.ps1`
  第一版真实 OCR 入口脚手架。
- `backend/processors/stages/rules-engine.ps1`
  配置驱动的规则判断处理器。
- `backend/processors/README.md`
  说明各阶段文件、日志文件和后续替换入口。

### 当前中间分析聚合字段

- `pipeline.extract_mode`
- `pipeline.ocr_mode`
- `pipeline.rules_catalog`
- `diagnostics.extract_frames`
- `diagnostics.ocr_reader`
- `diagnostics.rules_engine`
- `artifacts.extracted_frames`

## 前后端联调方式

前端默认仍是 `mock`。

### 切到本地后端联调

先启动前端和后端，再在浏览器控制台执行：

```js
localStorage.setItem('guandan_replay_api_mode', 'real');
localStorage.setItem('guandan_replay_api_base_url', 'http://localhost:3000');
location.reload();
```

### 切回 mock

```js
localStorage.setItem('guandan_replay_api_mode', 'mock');
location.reload();
```
