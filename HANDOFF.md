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
