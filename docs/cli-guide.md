# 命令与检索参数

以下命令从仓库根目录运行。

## 命令行

```sh
node bin/research.mjs --help
node bin/research.mjs --topic "国产相机实测" --source weibo --source wechat --state camera.local.json --host-plan camera-plan.local.json
node bin/research.mjs --topic "国产相机实测" --source weibo --source wechat --state camera.local.json --resume --host-results camera-results.local.json --evidence camera-evidence.local.json
```

两个命令之间，宿主使用公开搜索工具执行计划并写出各任务响应。在 Codex 中该步骤由 Skill 执行。命令适用于 PowerShell 和 Bash。独立 CLI 可配置一个本机宿主搜索可执行文件，以直接完成请求和响应，无需分步运行。[宿主检索协议](host-search.md)

| 平台 | 单独检索参数 | 当前查询渠道 |
| --- | --- | --- |
| 小红书 | `--source xiaohongshu` | 宿主公开索引或 Brave |
| 抖音 | `--source douyin` | 授权官方垂搜、宿主公开索引或 Brave |
| 微博 | `--source weibo` | 宿主公开索引或 Brave |
| B 站 | `--source bilibili` | 宿主公开索引或 Brave |
| 知乎 | `--source zhihu` | 宿主公开索引或 Brave |
| 微信公众号 | `--source wechat` | 宿主公开索引或 Brave |

可重复指定 `--source`，也可使用对应的中文名称。延续上游的选配方式，V2EX 和掘金分别用 `--source v2ex` 和 `--source juejin`。`--source none` 只处理明确提供的链接和授权导入。`--source crossref` 可单独查询学术出版物，其覆盖独立记录。

## 预算、回退与日期

- 默认总预算 24，六个平台各 4 单位。每次 API 或宿主搜索计 1 单位。首轮任务每个平台先获得一个主题查询，再进行扩展。自定预算按选中平台平分，余数按配置顺序分配。明确提供的补充来源和原链接从六个平台首轮份额以外预留预算。
- 每次搜索只取首屏。在抖音平台内可使用 `DOUYIN_ACCESS_TOKEN` 和 `DOUYIN_DEVICE_ID` 调用获批的官方接口。配置 `BRAVE_SEARCH_API_KEY` 后可调用 Brave。未配置或接口失败、零条、只有索引线索时，可在平台预算内走宿主搜索。纯 CLI 未连接宿主或 API 时会明确报告未配置。小红书及公众号的计划还可让宿主在公开索引中发现原文引用链接。
- 默认 30 个自然日且包含首尾。`--days 1` 仅当天，`--from` 和 `--to` 支持历史同日或区间，`--all-time` 省略时间边界。`--query` 增加子查询，`--shard-days` 控制长区间分片，`--resume` 复用已完成任务并保持首次计算的基准日期。
- 逐平台状态区分有结果、成功零条、失败、未配置、等待宿主和未选择。零条表示本次索引未返回合格原文。成功发出检索只证明已抽样。若命中缺少已核验发布时间，结果会保留为未知。
- 使用 `--evidence` 或 `--format json` 获取结构化证据。发布时间只来自原页的明确字段或可信发布接口，索引时间、抓取时间和修改时间独立。多个渠道发现同一平台内容会合并，并保留各渠道证据及原始 URL。

可用 `--url` 提供公开 HTTPS 原链接，遇到 robots.txt 排除、登录、验证码、跳转或权限限制时记录状态。可用 `--import` 补充合规授权的公开证据。采集路径不读取浏览器 Cookie。凭据由环境变量提供。

## 验证

```sh
node --test
node examples/smoke-fixture.mjs
node examples/smoke-live.mjs replay
```

`replay` 在离线 CI 回放本次宿主检索的脱敏观测。真实查询与日期可从 [平台矩阵](chinese-sources.md)、[可运行示例](../examples/README.md) 和 [CHECKPOINT](../CHECKPOINT.md) 复核。上游采用与取舍见 [调研](research.md)。
