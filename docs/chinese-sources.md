# 中文平台矩阵与实测

2026-11-30 用宿主公开搜索逐平台执行 CLI 生成的独立任务，完成后提交同一任务 ID 的响应并聚合。表中日期来自公开索引提供的原内容页面所显示的发布时间。只取得引用的样例保留原链接和引用出处，发布时间未知。本次保留代表性样例，搜索引擎的输出会变化。

| 平台 | 默认查询与合格原内容 | 实测结果 |
| --- | --- | --- |
| 小红书 | 搜索 `explore` 或 `discovery/item` 下的笔记，另检索引用这些路径的公开文献。 | 站点查询零条。公开索引定位到[论文中的笔记引用](https://jps.library.utoronto.ca/index.php/materialmerge/article/download/47454/34947/132819)。[笔记原页](https://www.xiaohongshu.com/explore/686e83e3000000002201ee27) 的匿名直连被 robots.txt 排除。原帖发布日期未验证。 |
| 抖音 | 搜索 `video`、`note`。有授权时可按平台预算使用抖音官方视频垂搜。 | 宿主搜索原页预览显示[视频](https://www.douyin.com/video/7484467999416651048)发布于 **2025-03-22 11:22**。单独打开动态 HTML 未取得正文。官方凭据接口仅做了合成响应契约测试。 |
| 微博 | 搜索微博帖子和头条文章，识别公开的桌面与移动正文。 | [微博智搜原帖](https://www.weibo.com/7892270010/PfkoukjYf)显示 **2025-02-21 17:00**。宿主对部分微博地址受 robots.txt 限制，该条公开结果仍可读。 |
| B 站 | 搜索公开的视频、动态或专栏原件。 | [Python 3.14 视频](https://www.bilibili.com/video/BV1vtxYzYE8f/)显示 **2025-10-08 18:09:14**。 |
| 知乎 | 搜索知乎专栏和问答原件。 | [DSA 技术专栏](https://zhuanlan.zhihu.com/p/2078529294188409613)显示 **2026-09-02 17:09**。 |
| 微信公众号 | 搜索 `mp.weixin.qq.com/s` 文章，并从公开检索中的转载或目录发现原文链接。 | 站点查询零条。[公开转载](https://developer.volcengine.com/articles/7540135042513633290)提供[公众号原文链接](https://mp.weixin.qq.com/s/u5coDiS5lXKjENlu1ghcoQ)。原页匿名访问被 robots.txt 排除，发布时间未验证。搜狗微信搜索入口可见，本宿主无法读取其查询结果页。 |
| V2EX（选配） | 搜索公开主题原文，参数为 `--source v2ex`。 | [Python 3.14 主题](https://www.v2ex.com/t/1163727)的作者行显示 **2025-10-08**。 |
| 掘金（选配） | 搜索公开技术文章，参数为 `--source juejin`。 | [DeepSeek-V3.2 文章](https://juejin.cn/post/7578760341280604201)的作者行显示 **2025-12-02**。 |

同主题默认入口用预算 6 实跑，六个平台各获 1 次宿主查询，小红书和公众号的站点结果为零，另四个平台发现原帖。逐平台改用目标主题后，小红书和公众号各有一次零条和一次找到未定日期的原链接，源站访问能力受限。六条已核验日期的原内容（含 V2EX、掘金）和两条日期受限的原链接可通过离线回放复核。 [平台观测](../examples/platform-observations.json)

## 官方能力和选择

- 小红书的账号开放平台当前公开 scope 主要为账号基础信息。小程序 AI 文档另描述站内笔记库和检索能力，未核实本项目有权通过该能力做站外公开全量检索。本实现使用宿主索引或获授权的公开数据。 [开放平台授权范围](https://openaccount.xiaohongshu.com/docs/scope) · [小程序 AI 能力](https://miniapp.xiaohongshu.com/doc/DC897827) · [robots.txt](https://www.xiaohongshu.com/robots.txt)
- 抖音官方垂搜为 `GET /dy_open_api/v1/search/video/`，要求应用垂搜权限、client token 与设备 ID。相对档位为不限、1 日、7 日、180 日，程序读取首屏，用 `create_time` 复核。旧的 `video.search` 接口需管理关键词与用户授权，只返回近期一天内容。 [指定官方搜索接口](https://developer.open-douyin.com/docs/resource/zh-CN/dop/develop/openapi/douyin-search-capability/aweme-dy-video-search/) · [旧关键词接口](https://open.douyin.com/platform/resource/docs/openapi/search-management/keywords-video-list/keywords-video/)
- B 站和微博提供各自开放平台，知乎提供公开检索入口。此次在这三家使用公开宿主索引。 [哔哩哔哩开放平台](https://open.bilibili.com/) · [微博开放平台](https://open.weibo.com/) · [知乎搜索](https://www.zhihu.com/search)
- 腾讯公开文档描述微信搜一搜。搜狗公开产品入口提供公众号检索界面。未核实可直接接入本项目的官方跨账号公开搜索 API。 [微信搜一搜](https://www.tencent.net.cn/zh-cn/products/weixin-search/) · [搜狗微信搜索](https://weixin.sogou.com/)
- Brave 是六个平台可选的授权网页索引。其日期筛选使用页面年龄，包含发布或修改等信号。将结果作为证据线索，再依据明确的原帖发布时间归类。该渠道缺少凭据，本轮未做认证联网。 [Brave 搜索 API](https://api-dashboard.search.brave.com/api-reference/web/search/get)
