# HANDOFF

## 1. 当前目标

当前目标是把“掼蛋复盘 MVP”从真实录像可处理，继续推进到“第二版真实录像打法合理性评估”。

当前已经进入的能力层级：

- 真实上传
- 真实抽帧
- 真实分区 OCR
- 区域结构化提取
- 时序变化提取
- 启发式规则分析
- 收益损失分析
- 第一版统一评分与分项评分

当前更具体的目标是：

- 让每条疑似失误不只给出标签
- 还要给出“值不值得接”“损失了什么收益”“属于哪类收益域”“统一动作质量分”和“分项分”

## 2. 已完成内容

### 产品与联调

- 已完成首页、上传页、分析中页、结果页、示例页、说明页
- 已完成 mock/real 模式切换
- 已完成本地前后端联调
- 已完成真实录屏上传、任务状态、结果页展示

### 后端真实处理链

- 已接入真实抽帧
- 已接入真实 OCR
- 已实现分区 OCR：
  - `top_round`
  - `center_play`
  - `bottom_hand`
- 已实现区域结构化字段提取
- 已实现时序状态提取
- 已实现规则引擎、分析产物、结果产物、日志产物

### 第一版合理性评估

- 已支持：
  - `judgment_bias_type`
  - `reasonableness_verdict`
  - `recommendation_rationale`
- 已支持：
  - `turn_exchange_verdict`
  - `exchange_worthiness`
  - `resource_cost_level`
  - `exchange_rationale`
- 已支持：
  - `lost_benefit_type`
  - `lost_benefit_severity`
  - `lost_benefit_summary`
  - `better_outcome_hint`
- 已支持收益域模型：
  - `benefit_domain`
  - `benefit_domain_label`
  - `opportunity_cost_level`
  - `benefit_model_summary`
- 已支持统一评分：
  - `decision_quality_score`
  - `score_band`
- 已支持分项评分：
  - `team_control_score`
  - `resource_finish_score`
  - `endgame_safety_score`
  - `tempo_window_score`

### 最近已验证任务

- `task_20260309_143642_1482`
- 该任务已验证：
  - 统一评分
  - 分项评分
  - 导出摘要中的平均分

## 3. 未完成内容

- 还未完成完整牌谱重建
- 还未完成逐手准确出牌识别
- 还未完成严格的最优打法比较
- 当前仍是“第二版真实录像合理性评估”，不是严格规则树最优解引擎
- 还缺自动化测试
- 还缺正式构建脚本
- 还缺更完整的工程化 README
- 还缺更稳定的后端启动与日志管理方式

## 4. 改动文件

当前阶段最关键文件：

- 前端
  - `src/app/pages/result/index.js`
  - `src/app/components/report/reportController.js`
  - `src/app/components/report/designAReportPage.js`
  - `src/app/config/app.config.js`
  - `src/app/config/runtime.config.js`

- 后端
  - `backend/api-server.ps1`
  - `backend/processors/task-pipeline.ps1`
  - `backend/processors/stages/extract-frames.ps1`
  - `backend/processors/stages/ocr-reader.ps1`
  - `backend/processors/stages/rules-engine.ps1`
  - `backend/processors/config/pipeline.config.json`
  - `backend/processors/config/rules.catalog.json`

- 文档与启动
  - `README.md`
  - `start-server.bat`
  - `serve.ps1`
  - `backend/start-backend.bat`

## 5. 当前分支

- `chore/clean-generated-files`

## 6. 前后端启动方式

### 前端启动

在项目根目录运行：

- 双击 `start-server.bat`

或手动执行：

```powershell
powershell -ExecutionPolicy Bypass -File .\serve.ps1
```

前端地址：

- `http://localhost:8080`

### 后端启动

在 `backend` 目录运行：

- 双击 `backend\start-backend.bat`

后端地址：

- `http://localhost:3000`

说明：

- `start-backend.bat` 会尝试把本机 `ffmpeg` 与 `tesseract` 路径加入 `PATH`

## 7. 测试方式

### 当前没有正式自动化测试命令

- 仓库中没有 `package.json`
- 当前没有 `npm test`、`pnpm test`、`pytest` 等标准测试入口

### 当前标准验证方式

1. 启动前端与后端
2. 打开首页
3. 切到 `REAL API`
4. 上传真实录屏
5. 等待进入结果页
6. 检查：
   - 失误点是否生成
   - 视频时间点联动是否正常
   - 是否出现统一评分和分项评分
   - 导出摘要是否返回最新字段

### 常用人工验证接口

- `GET /api/v1/replay/runtime`
- `GET /api/v1/replay/tasks/{task_id}`
- `GET /api/v1/replay/tasks/{task_id}/analysis`
- `GET /api/v1/replay/tasks/{task_id}/result`
- `GET /api/v1/replay/tasks/{task_id}/export-summary`

## 8. 已知问题

- 后端 PowerShell 服务启动偶尔偏慢，人工或脚本验证时有时需要再次启动
- 项目里没有标准化测试脚本
- 项目里没有正式构建脚本
- README 仍偏演示说明，不是完整工程文档
- 部分页面文案存在历史编码问题，局部仍有乱码残留
- 当前合理性判断仍是“基于真实信号 + 启发式规则 + 收益模型”的评估，不是完整牌谱还原
- `backend/data` 下积累了大量任务产物，长期应增加清理策略

## 9. 下一步建议

优先建议继续做这几项中的第一项：

1. 继续增强第二版合理性评估
   - 把分项评分继续校准
   - 让收益域和评分更稳定
   - 根据人工测试结果修正规则

2. 增加人工测试反馈闭环
   - 选 2 到 5 段真实录像
   - 对照统一评分、分项评分、收益模型总结
   - 记录明显误判类型

3. 补基础工程说明
   - README 增加环境要求、标准联调步骤、测试步骤
   - 补充数据清理说明

4. 为后续更强算法做准备
   - 研究逐手出牌识别
   - 研究牌谱重建
   - 研究规则树与最优动作比较

## 10. 2026-03-09 REAL API validation log

### Phase 1 - environment precheck

- Branch confirmed: `chore/clean-generated-files`
- Working tree confirmed clean: `git status --short` returned empty
- Required scripts confirmed present:
  - `start-server.bat`
  - `serve.ps1`
  - `backend/start-backend.bat`
  - `backend/api-server.ps1`
- Ports `3000` and `8080` are already in LISTENING state
- Attempt to inspect owning process command lines was blocked by local permission limits, so ownership is not yet confirmed

### Phase 1 status

- Result: pass with note
- Note: existing listeners on `3000/8080` may already be the project services, but this still needs to be verified through actual HTTP reachability checks

### Phase 2 - service reachability

- Frontend root `http://localhost:8080` returned HTTP 200
- Backend `GET /api/v1/replay/demo-report` returned HTTP 200
- Backend `GET /api/v1/replay/runtime` returned valid JSON
- Runtime confirms current backend mode is `real`
- Runtime confirms `ffmpeg` and `tesseract` are both available on this machine

### Phase 2 status

- Result: pass
- Note: services are already reachable, so no restart was required before minimal pipeline validation

### Phase 3 - REAL API minimal pipeline validation

- Test upload source: `backend/data/uploads/task_20260308_185121_8997_demo_toggle_test.mp4`
- Upload request succeeded via `POST /api/v1/replay/tasks`
- New task id: `task_20260309_165706_7265`
- Task polling reached `completed`
- `GET /api/v1/replay/tasks/task_20260309_165706_7265/analysis` returned valid JSON
- `GET /api/v1/replay/tasks/task_20260309_165706_7265/result` returned valid JSON
- `GET /api/v1/replay/tasks/task_20260309_165706_7265/export-summary` returned valid JSON
- `GET /api/v1/replay/tasks/task_20260309_165706_7265/log` returned valid JSON and shows real extract + real OCR stages completed
- Runtime artifacts confirm:
  - `extract_mode = real`
  - `ocr_mode = real`
  - `recognized_frames = 3`
  - `evidence_mode = structured-heuristic`
- Result payload includes 3 key errors and summary fields as expected

### Phase 3 issue found

- `GET /api/v1/replay/tasks/task_20260309_165706_7265/video` returned HTTP 404 with empty body
- Task record and disk state both confirm uploaded video exists at:
  - `D:\codex\guandan-replay-mvp\backend\data\uploads\task_20260309_165706_7265_demo_toggle_test.mp4`
- Current likely cause:
  - the running backend on port `3000` is older than the latest source and does not expose the new `/video` route yet, or
  - the current listener was not restarted after commit `eb3a62a`
- This is not a missing-upload-file issue

### Phase 3 status

- Result: partial pass
- Note: core REAL pipeline is verified, but the newly added video route is not active on the currently running backend instance

### Phase 4 - /video route restart verification

- Old backend process confirmed before restart:
  - PID: `11020`
  - command: `powershell -ExecutionPolicy Bypass -File D:\codex\guandan-replay-mvp\backend\api-server.ps1`
  - start time: `2026/03/09 14:36:09`
- Latest `/video` route commit time for `backend/api-server.ps1`:
  - `2026-03-09 16:26:08 +0800`
- Conclusion before restart:
  - the running backend instance on port `3000` was started before the `/video` route commit and was not the latest instance
- Old backend process was force-stopped successfully
- Backend was restarted from current branch code
- New backend process confirmed after restart:
  - PID: `8652`
  - start time: `2026/03/09 17:06:30`
- Re-validation result for existing task `task_20260309_165706_7265`:
  - `GET /api/v1/replay/tasks/task_20260309_165706_7265/video` returned HTTP 200
  - `Content-Type: video/mp4`
  - `Content-Length: 22855187`

### Phase 4 status

- Result: pass
- Final judgment: the previous `/video` 404 was caused by an old backend instance still running on port `3000`, not by the current branch source code
