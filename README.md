# last30days4cn-skill

中文生态研究 Skill。默认按北京时间查看最近 30 个自然日，优先检索小红书和抖音，辅助查找 B 站、知乎、微博、公众号和其他公开证据。报告提供可点击原链接、可复核证据 ID、各平台检索状态和时间覆盖缺口。

## 安装和运行

使用 Node.js 22 或以上版本，无需安装 npm 依赖。命令行可从任意检出目录运行。在 Codex 项目中，将仓库克隆到目标项目的 `.agents/skills` 下，回到目标项目后调用 `$last30days4cn-skill`。

```sh
git clone https://github.com/xiaofeilovecoding/last30days4cn-skill.git .agents/skills/last30days4cn-skill
cd .agents/skills/last30days4cn-skill
node bin/research.mjs --prompt "研究最近30天的国产相机实测" --evidence evidence.local.json
node bin/research.mjs --topic "国产相机" --query "国产无反相机 实拍 续航" --query "相机固件升级 测评"
node bin/research.mjs --topic "人工智能政策" --from 2025-08-26 --to 2025-08-26 --url "https://www.gov.cn/zhengce/content/202508/content_7037861.htm" --source none
```

命令适用于 PowerShell 和 Bash。完整示例见 [examples/README.md](examples/README.md)。

## 来源、权限和降级

| 来源 | 接入 | 可解释的覆盖范围 |
| --- | --- | --- |
| 小红书 | Brave 公开网页索引的站点查询。接受用户给的公开原链接，也可导入公开索引条目或正规授权公开数据。 | 未核实通用官方公众笔记搜索 API。通用爬虫在当前 robots.txt 下不能请求笔记页，CLI 会报告该状态。索引能否找到笔记视查询、索引范围和可引用链接而定。 |
| 抖音 | 官方视频垂搜优先。备选为 Brave 站点查询、合规宿主索引和明确提供的公开链接。 | 官方适配器需要已获应用权限的 `DOUYIN_ACCESS_TOKEN` 和 `DOUYIN_DEVICE_ID`。官方接口接受相对日期档位。CLI 读取首屏并依据 `create_time` 按本地日期筛选。 |
| B 站、知乎、微博、公众号 | Brave 站点查询、宿主公开搜索、用户链接和公开证据导入。 | 公共索引召回按平台分别展示。源站访问受限时保留该限制。 |
| Crossref | 无需凭据的补充出版物索引。 | 学术出版物覆盖，不能代表中文社交平台。 |

将 `BRAVE_SEARCH_API_KEY`、`DOUYIN_ACCESS_TOKEN` 和 `DOUYIN_DEVICE_ID` 配在运行进程的环境中。请使用获批应用对应的抖音 client token 和官方要求的设备标识。程序只向固定 API 请求发送各自凭据，日志不写入响应错误正文。没有这些配置时，CLI 保留 Crossref、公开原链接及导入流程。在可用的 Codex 会话中，Skill 可用宿主公开搜索补充。报告会写明优先平台仍有多少证据。

直接链接必须是可公开访问且无令牌的 HTTPS URL。请求前检查 robots.txt，遇到权限、验证码、跳转等限制就记录访问结果。网页解析只读取标题、摘要和明确的发布时间元数据。程序不使用浏览器 Cookie、登录态或私有接口。详细调研与降级证据见 [中文来源调研](docs/chinese-sources.md)。

## 时间、预算与证据

- 默认 30 日，首尾包含。`--days 1` 只选当天。设置 `--as-of` 可固定基准日，`--timezone` 可选其他 IANA 时区。CLI 支持任意明确起止日期与 `--all-time`，社交索引的自身覆盖限制继续适用。
- 中文主题自动补充“实测 亲测”“使用体验 评测”。提供 `--query` 时使用原题与手工子查询。
- 默认 30 日分片、26 个请求预算单位。单次 API 查询占一单位，原链接预留两单位。结果为首屏抽样。可指定 `--shard-days`、`--budget`、`--state run.local.json`。用相同参数加 `--resume` 优先执行未尝试任务，已经成功的任务复用，超时等失败可重试。继续运行可更改预算。
- 全局发布时间区间显示的是成功发出日期过滤查询的覆盖。官方抖音的相对档位、公开网页索引的页面年龄、以及单条原始链接均分别记录。网页抓取时间或索引时间无法确定发布时间。发布日期冲突或未知的证据单独展示。
- `--evidence evidence.local.json` 保存结构化证据。`--format json` 直接输出 JSON。`--source none` 仅使用原链接和导入证据。CLI 将归一化到同一 URL 的观测合并，保留不同渠道的证据，保留候选对照项供复核。

### 导入公开证据

UTF-8 JSON 数组中，每条记录须提供 `title`、无令牌的公开原始 `url` 和 `basis`（来源依据）。可加 `basisUrl` 指向公开出处。索引证据用 `source: "public-index"`，只记录可证实的索引和抓取时间。正规授权数据用 `source: "authorized"` 和 `public: true`，明确核实过的发布时间可写入 `published`。示例见 [examples/public-fixture.json](examples/public-fixture.json)。

## 验证

```sh
node --test
node examples/smoke-fixture.mjs
node examples/smoke-live.mjs
```

本仓库携带与 lastanytime 同步的核心模块，可独立运行。参考 [上游对照](docs/research.md)、[中文来源调研](docs/chinese-sources.md) 和 [CHECKPOINT](CHECKPOINT.md) 查看源码版本、许可证与验证细节。
