# Agent Autoloop Workbench

一个运行在本机的 Windows 桌面工作台，用于查看和管理 [Agent Autoloop](https://github.com/KKKKhazix/agent-autoloop)。它通过原项目的 HTTP 协议、命令行和插件接口连接已有中台。

> **项目来源：**本工作台围绕 [KKKKhazix/agent-autoloop](https://github.com/KKKKhazix/agent-autoloop) 开发。感谢原项目作者数字生命卡兹克；本仓库是独立客户端，并非原项目官方发行版。原项目的 MIT 许可见 [third_party/AGENT-AUTOLOOP-LICENSE](third_party/AGENT-AUTOLOOP-LICENSE)。

## 功能

- 在一个窗口中查看运行、待处理卡片、Agent、通道、用量和规则；基于快照和事件流更新。
- 回答或结案卡片，按规则查询历史轮次，停止轮次，暂停、恢复或手动运行规则；支持查看并补跑暂停期间跳过的事件。
- 使用表单新建和编辑任务，填写描述、选择目录、Agent、模型、思考强度、权限及触发方式；支持会话标题、并发上限和 Codex 服务档位。
- 定时向已有的本机 Codex 会话发送消息并运行一轮，查看额度恢复时间、任务标签、唤醒统计和通知投递失败。
- 发送、预演和查询事件进展，通过逐项表单管理规则、连接设置与环境变量，无需手写配置文件。
- 初始化或连接中台，临时启动中台，管理登录服务、密钥、插件、备份和恢复；提供提问、协议检查和 MCP 接入信息。

## V2 前端

2.0 版本使用 React + TypeScript + Vite 重构了完整前端，提供：

- Linear 风格的深色、浅色与系统主题。
- 可折叠、可调整宽度的分组导航和 `Ctrl+K` 命令面板。
- 工作概览、待处理事项、任务与规则、运行记录、执行详情、调度、Codex 续跑、事件、Agent、用量、设置与诊断页面。
- 可调整宽度的右侧详情面板、草稿自动保存、配置冲突差异、持久化筛选和完整离线/空/错误状态。
- 独立 API 客户端、SSE 重连与节流刷新，实时更新不会重置表单或筛选。

默认页面为 V2。旧版页面保留在 `/?legacy=1`。V2 的「设置 → 中台连接」可直接打开连接、规则与通道的配置表单。

新任务的模型列表取自本机 Codex 的模型缓存，也可以填写其他受所选 Agent 支持的模型。模型和思考强度能否生效取决于 Agent 接入方式：Codex 和 Claude Code 支持；未提供相应能力的接入方式会使用其自身设置。为单个任务修改模型、思考强度或权限时，工作台会创建独立的 Agent 配置，避免改动其他任务。

工作台按本机 Agent Autoloop 的实际能力显示对应选项：例如 ZCode、默认通知通道、会话标题、Agent 和规则并发上限。为有限制的 Agent 单独更改模型等设置会创建独立 Agent，其并发上限单独计算，界面会在保存前说明。查询事件进展需要该事件所属来源的密钥。外部定时任务的模型和强度仅作展示，不由中台设置。

交付 Agent 的表单可选择已有的共享审查策略、审查状态和自动合并选项。工作台只保存本机接单规则；交付插件仍从项目或策略仓库的可信 `main` 读取设置，工作台不会替用户修改 GitHub 项目。

使用 v1.14.7 时，可在任务高级设置中开启「完成回执」。缺少有效回执可能触发重试，适合可以安全重复执行或先核对上次结果的任务。交付 Agent 支持按可信开发来源分配审查，开启后使用共享策略，忽略本地风险判断程序。

## 定时续跑 Codex 会话

使用 Agent Autoloop v1.12.4 或更新的本机中台和本机 Codex 接单程序。在「Codex 会话续跑 → 新建续跑」粘贴会话 ID 或 `codex://threads/<ID>`，填写消息，选择会话的工作目录和定时周期。也可以从已有的 Codex 运行详情带入会话 ID。首次保存会在数据目录安装 `codex-thread` 插件。

接单程序调用 `codex exec resume`，每一轮都用同一个 ID 和已有上下文。如果该会话对本机 CLI 不可用，运行记录会显示失败。请避免在定时任务运行期间手动使用同一个会话。关闭工作台后，独立运行的中台会继续调度。

任务使用本机 Codex 的登录和额度。触发额度限制时，中台按 Codex 返回的恢复时间安排重试。会话任务使用独立 Agent 并保留原会话，普通规则可以配置额度耗尽时的替补 Agent。

## 安装与启动

1. 安装 [Agent Autoloop](https://github.com/KKKKhazix/agent-autoloop#上手)，或准备已有的 Agent Autoloop 数据目录。工作台安装包包含自己的 Node 运行时，但**不包含 Agent Autoloop 中台程序**。
2. 从本仓库的 [Releases](https://github.com/BorisPeng/agent-autoloop-workbench/releases) 下载 Windows x64 安装包并运行。
3. 从桌面或开始菜单打开 **Agent Autoloop Workbench**。若未自动找到原项目，选择其数据目录；必要时再选择包含 `bin/agent-autoloop.ts` 的程序目录。

可以在窗口菜单「连接 → 更换 Agent Autoloop 数据目录」切换安装。关闭工作台会停止由它临时启动的中台；原本独立运行的中台或登录服务不受影响。安装包目前没有代码签名，Windows 可能显示发布者未知提示。

桌面程序优先使用系统里符合要求的 Node 24 或更新版本；没有时，会将安装包内的 Node 复制到工作台用户数据目录并使用它。项目原有的配置、数据库、密钥和 Agent 不会被打包或上传。

## 从源码运行

需要 Node.js 24 或更新版本、Git，以及一个已有的 Agent Autoloop 安装。设置 `AGENT_AUTOLOOP_HOME` 指向数据目录，`AGENT_AUTOLOOP_APP` 指向包含 `bin/agent-autoloop.ts` 的原项目目录：

```powershell
git clone https://github.com/BorisPeng/agent-autoloop-workbench.git
cd agent-autoloop-workbench
npm ci
$env:AGENT_AUTOLOOP_HOME = 'C:\path\to\agent-autoloop-data'
$env:AGENT_AUTOLOOP_APP = 'C:\path\to\agent-autoloop-app'
npm run build
npm run desktop
```

只运行浏览器版可先执行 `npm run build`，再使用 `npm start`，然后打开终端显示的本机地址。开发前端可使用 `npm run dev`。也可以通过 `AGENT_AUTOLOOP_RULES` 和 `WORKBENCH_PORT` 覆盖规则文件和浏览器版端口。

## 构建与验证

Windows x64 安装包使用官方 **Node.js v24.16.0 x64** 构建；构建脚本将该 Node 可执行文件复制进安装包。安装依赖后运行：

```powershell
npm ci
npm test
npm run test:e2e
npm run build:win
```

前端单独验证：

```powershell
npm run typecheck
npm run build
npm run test:unit
npm run test:e2e
```

完整开发文档、功能对照、API 映射和三轮视觉审查记录见 [docs/frontend-v2](docs/frontend-v2/FINAL_REPORT.md)。

安装包输出到 `dist/`。测试需要将 `AGENT_AUTOLOOP_APP` 指向原项目的完整源码目录；测试使用临时安装和测试 Agent，不操作现有中台。CI 覆盖 v1.14.7 和两个旧版协议基线。源码和随包分发的 `public/v2/` 都跟踪在 Git 里，修改前端后使用 `npm run build` 更新产物。桌面包的专项测试可以在构建后执行：

```powershell
$env:WORKBENCH_DESKTOP_EXE = "$PWD\dist\win-unpacked\Agent Autoloop Workbench.exe"
node --test tests/desktop.test.mjs
```

## 数据与安全

工作台服务仅监听本机 `127.0.0.1`。访问工作台的用户拥有相应的本机操作权限，不要将它反向代理或共享给不可信用户。连接设置中的密钥默认隐藏；环境变量可以逐项查看或替换，密钥创建操作的输出应妥善保存。

规则、连接设置和环境变量在保存前会检查是否被其他程序改动；连接设置或环境变量变更后需要重启中台。长时间操作的结果保存在当前工作台进程的内存中，关闭窗口后不再保留。备份包含密钥，应放在安全位置。MCP 接入页按项提供可复制的启动信息，MCP 进程由客户端启动。

工作台源码使用 [MIT License](LICENSE)。Windows 安装包包含 Node.js，其许可见 [third_party/NODE-LICENSE](third_party/NODE-LICENSE)；Electron 和 Chromium 的许可随安装包提供。
