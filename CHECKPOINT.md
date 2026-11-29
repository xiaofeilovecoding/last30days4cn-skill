# CHECKPOINT

## 工作区与调研
- 在 D:/code 下建立独立仓库，本地分支 main。
- GitHub 凭据与连接器均核验为 xiaofeilovecoding；同名仓库查询返回 404。
- 下一步：记录上游源码与接口核验结果，实现命令行、来源适配器和 DSH 包。
- 远端分支与 SHA：尚未创建。

## 2026-11-30 范围更新
- 交付范围为两个独立 Skill 仓库。lastanytime 支持中英输入、查询和报告。last30days4cn-skill 面向中文生态，优先小红书、抖音。
- 验收顺序为上游调研、CLI 与 Skill 实现、可复现测试与真实公开来源试跑、文档、Windows/Linux CI 与普通 push。
- DSH 工作终止。
- 本地 main，远端分支和 SHA 待建立。

## 上游和实现

- 完成 [上游对照](docs/research.md) 和 [中文来源调研](docs/chinese-sources.md)。核实指定抖音视频垂搜接口及其限于相对日期档位的行为。小红书优先走公开索引和正规授权导入。
- 完成默认北京时间最近 30 日、中文子查询、平台优先级、公开原链接、来源覆盖和可追踪证据。
- 远端为 `xiaofeilovecoding/last30days4cn-skill` 私有仓库。目标为 `origin/main`，此里程碑记录时远端分支为空。

## 本地验收

- Windows Node.js v24.18.0 的 12 项测试、中文离线样例和 UTF-8 Skill 校验通过。Codex CLI 0.171.0-alpha.13.2 的 `skills/list` 从隔离项目的 `.agents/skills` 发现并启用该 Skill。
- 真实 CLI 样例从中国政府网获取了 2025-08-26 的范围内原始发布记录。小红书原链接受 robots.txt 限制，公开论文引文可作为二手证据导入，发布时间维持未知。抖音匿名链接未提供可用元数据。
- 抖音视频垂搜和 Brave 查询适配器使用合成响应测试了契约和覆盖标注，缺少凭据，未做认证联网测试。
- 下一步是普通 push 到 `origin/main` 并核查 Windows 与 Ubuntu CI 的实际结果。

## 远端验收

- 已普通推送到私有仓库的 `origin/main`，通过 GitHub 分支接口核对功能提交 `95ba91599cc71e0b79f6f77d3582ffe014c65e97`。
- Windows Node 24 与 Ubuntu Node 22 均通过 12 项测试、CLI 帮助和离线样例。[推送 CI](https://github.com/xiaofeilovecoding/last30days4cn-skill/actions/runs/46284348571)
- 两个平台都通过中文公开来源、社交平台限制标注和公开二手证据导入样例。[联网 CI](https://github.com/xiaofeilovecoding/last30days4cn-skill/actions/runs/46284389542)
- 剩余的认证验证取决于抖音和 Brave 凭据。功能版本的公开验收已完成。本节为验收记录更新。
