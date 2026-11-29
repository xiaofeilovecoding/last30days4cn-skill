# 中文来源调研

核验日期 2026-11-30。以下是公开文档与可访问性结论。接口需遵守各自权限、额度和使用条款，代码不复制来源站实现。

| 来源 | 官方资料与已查范围 | 采用方式 |
| --- | --- | --- |
| 小红书 | 对照电商开放平台、账号授权、分享 SDK 与小程序公开入口。已查的文档没有提供通用第三方的公众笔记检索 API。主站 robots.txt 为部分明确列名的搜索索引代理放行 `/explore`，通用爬虫规则禁止访问。 | 合规公开索引站点检索、用户公开链接的权限检查，以及正规授权公开数据导入。CLI 不模拟获准的索引代理。索引受召回范围限制。 |
| 抖音 | 用户指定的 `aweme.dy.video_search` 为 GET `/dy_open_api/v1/search/video/`，要求具备垂搜权限、client token、设备 ID。日期档位为不限、1 日、7 日、180 日，后续页需要 cursor 和首刷 search_id。另一个 `video.search` 接口是需用户授权且管理关键词的特定用途接口，官方标明只返回近 1 日。 | 使用指定垂搜接口，按预算取首屏，记录首屏上限，使用 `create_time` 本地判定。接口的相对过滤无法证明历史逐日覆盖。欠缺凭据时使用公开索引或原链接。未启用旧的管理型接口。 |
| B 站 | 开放平台是开发者接入和授权入口。本次未验证面向通用第三方的全站公开检索能力。 | 公开索引 `site:bilibili.com` 与可访问的用户原链接。 |
| 知乎 | 核查开放入口与站内公开搜索页面，未验证可供通用第三方使用的全站 API。 | 公开索引 `site:zhihu.com`、原链接。 |
| 微博 | 开放平台有授权和商业数据等能力，未验证可公开通用的跨账号内容搜索 API。 | 公开索引 `site:weibo.com`、原链接。 |
| 微信公众号 | 公众平台开发文档面向公众号运营与权限；已查能力不能当作跨公众号历史全文搜索。 | 公开索引 `site:mp.weixin.qq.com`、原链接。 |
| 网页公开索引 | Brave Web Search 提供站点运算符、中文语言运算符、自定义 freshness 与抓取元数据。freshness 采用页面年龄，由发布或最后修改等日期决定。 | 小红书、抖音优先的独立站点查询。只把抓取和索引字段当作对应的观测。未配置凭据时允许从宿主的公开搜索导入候选。 |

- 小红书入口。[电商开放平台](https://open.xiaohongshu.com/)、[账号授权](https://openaccount.xiaohongshu.com/docs/quick-start)、[分享开放平台](https://agora.xiaohongshu.com/)、[小程序开放平台](https://miniapp.xiaohongshu.com/)、[robots.txt](https://www.xiaohongshu.com/robots.txt)。
- 抖音入口。[抖音视频垂搜](https://developer.open-douyin.com/docs/resource/zh-CN/dop/develop/openapi/douyin-search-capability/aweme-dy-video-search/)、[关键词视频搜索](https://open.douyin.com/platform/resource/docs/openapi/search-management/keywords-video-list/keywords-video/)、[robots.txt](https://www.douyin.com/robots.txt)。
- 补充入口。[哔哩哔哩开放平台](https://open.bilibili.com/)、[知乎公开搜索](https://www.zhihu.com/search)、[微博开放平台](https://open.weibo.com/)、[微信公众平台开发概述](https://developers.weixin.qq.com/doc/offiaccount/Getting_Started/Overview.html)。
- 公开索引。[Brave 查询参数](https://api-dashboard.search.brave.com/api-reference/web/search/get)、[搜索运算符](https://api-dashboard.search.brave.com/documentation/resources/search-operators)。

## 公开证据路径

优先利用官方 API 或获准的公开索引，再用原始页面确认。当只有转载、论文引文、搜索摘要或日期提示时，保存其出处并将证据保留在未确定发布时间的位置。公开文件的署名日期、成文日期和发布日可能不同。来源报告保留这些区别。

导入机制不绑定未经核实的数据商。用户可以提交有正规授权、能共享的公开证据与出处。小红书即使出现在公开文献引文中，也可能无法匿名打开原笔记。引用使用不含令牌的原链接，并在 JSON 中注明二手出处与来源覆盖。
