# 宿主公开检索

Skill 在宿主中自动执行该流程。CLI 先出任务，再接收与任务 ID 绑定的响应。计划与断点记录在用户指定的本地目录。该流程直接调用宿主搜索工具，导入用户已持有的证据使用另外的 `--import` 入口。

## 计划和响应

- 启动步骤使用 `--state FILE --host-plan FILE`。计划含时区和 `tasks` 数组。每条任务给出 `id`、平台、`searchQuery`、`domains`、首尾日期和最多接收的结果数。使用宿主的原生公开搜索工具。`searchQuery` 已携带适当的站点提示。只有工具不支持该语法时才改用域名字段配合原主题，如果工具支持时间边界则传入。仍以原帖发布日期做最后筛选。
- 在同一批次优先完成每个平台的主题查询。每条任务一次搜索。允许宿主将多个独立任务发送到同一批工具请求。只保留明确属于该任务平台的原始内容链接。对于 `find_public_original_links`，搜索公开索引上的引用并提供原帖 `url` 及引用页 `basisUrl`。引用页或转发的日期不用于确定原帖的发布时间。
- 查询成功时发送 `{"id":"对应任务 ID","status":"ok","results":[]}`。空数组表示成功但没有合格结果。最多 12 条，必要时用 `capped: true` 表明采样上限。
- 遇到限制时用对应的 `status`，例如 `robots_excluded`、`login_required`、`captcha_required`、`access_denied`、`rate_limited`、`timeout`、`network_error`、`provider_error` 或 `host_unavailable`。失败响应省略 `results`。限流可附绝对 ISO `retryAfter`。停止使用限流渠道，未发出的既有计划任务记录 `rate_limit_not_attempted`。
- 条目必填标题 `title` 和公开 HTTPS 原链接 `url`。可附简短 `excerpt`、明确的 `indexed` 或 `crawled` 时间、以及来源给出的 `providerAge`。只在原始内容明确显示发布日期时附 `publication`，其中包含同一原内容的 `url`、可见的短日期文字 `text` 和规范化 `value`。带可靠时区时用 ISO 时间戳，只有当地日期时用 YYYY-MM-DD。
- 无明确日期可用 `verification` 标记 `not_checked`、`no_publication_date` 或已观测的访问限制。搜索结果年龄、文章正文中事件的日期和“编辑于”不属于发布日期。
- 将响应数组交给 `--resume --host-results FILE`。CLI 拒绝未知、重复或已完成的任务 ID，滤掉不属于平台的页面和非法链接。可以提交部分已完成的任务，再用 `--resume --host-plan FILE` 取回剩余计划。

## 配置独立 CLI 的宿主命令

通过环境变量 `LAST30DAYS4CN_HOST_SEARCH_COMMAND` 指定受信任的本机可执行文件，`LAST30DAYS4CN_HOST_SEARCH_ARGS` 可传 JSON 字符串数组。Windows 使用可执行文件路径或 Node.js 与脚本路径。CLI 直接启动进程，从 stdin 发送单个 JSON 任务，接收 stdout 的单个 JSON 响应。响应与上述单条结构一致。超时由 CLI 控制，子进程不接收配置给抖音或 Brave 的凭据。适配程序应调用所在宿主已有的公开索引。

原地执行时同一渠道请求串行，遇到限流停止该渠道。请求预算按平台分配，覆盖按任务而非摘要计数。
