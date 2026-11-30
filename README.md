# last30days4cn-skill

查一款相机最近一个月的使用体验，想知道哪些是亲测、哪些只有转述？这个 Codex skill 分开检索小红书、抖音、微博、B 站、知乎和微信公众号，给每条证据保留原链接，并列出每个平台查到了什么、还缺什么。默认时间窗口是北京时间最近 30 个自然日。

## 先看一份报告

装好 Node.js 22 或更高版本即可。从仓库根目录运行这条命令，使用仓库自带的两条合成记录，全程离线。

```sh
node bin/research.mjs --prompt "查询2024年2月29日的国产相机" --source none --import examples/public-fixture.json
```

| 样例中的原文 | 报告如何处理 |
| --- | --- |
| 国产相机续航实测 | 原文标明 2 月 29 日发布，进入当天的证据 |
| 国产相机使用体验 | 只有索引时间，列入「发布时间未知或冲突」 |

报告同时显示导入了 2 条证据、请求预算用量为 0。想看六个平台各自的查询状态，可以运行 `node examples/smoke-live.mjs replay`，离线回放已记录的公开检索。[样例与复核方法](examples/README.md)

## 用自己的题目检索

在想做研究的项目根目录安装，然后在该项目的 Codex 会话里发出请求。

```sh
git clone https://github.com/xiaofeilovecoding/last30days4cn-skill.git .agents/skills/last30days4cn-skill
```

> $last30days4cn-skill 查最近 14 天微博和微信公众号上的国产相机续航体验。把有明确发布日期的亲测列出来，附上原链接。

实时检索需要宿主提供公开搜索，或配置支持的搜索接口。默认六个平台共享 24 个请求单位；零条、来源不可访问和日期未知分别列出。平台登录限制和公开索引的覆盖范围会直接影响结果。[平台覆盖](docs/chinese-sources.md)

## 按需深入

- 从独立 CLI 提交与接收搜索计划，或限制平台、日期和预算。[命令与参数](docs/cli-guide.md) · [宿主协议](docs/host-search.md)
- 核对公开来源的选择及已经做过的验证。[调研记录](docs/research.md) · [验证记录](CHECKPOINT.md)
