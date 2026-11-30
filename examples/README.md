# 可运行示例

```sh
node examples/smoke-fixture.mjs
node examples/smoke-live.mjs replay
node bin/research.mjs --prompt "查询2024年2月29日的国产相机" --source none --import examples/public-fixture.json
```

第一个命令使用合成证据。第二个命令通过真实 CLI 按六个默认平台和两个选配平台分别生成任务，离线回放 [实际公开索引观测](platform-observations.json)，验证查询目标、日期与得出的覆盖状态。CI 使用该回放。

## 重新进行公开实测

```sh
node examples/smoke-live.mjs plan cn-probe
node examples/smoke-live.mjs accept cn-probe
```

用空目录运行 `plan`，会生成每个平台的 `*.plan.json` 与本地状态。两条命令之间，使用所在宿主的公开搜索执行各计划，并把各平台响应数组保存为对应的 `*.responses.json`。这一步在正常 Skill 调用中由宿主按 [检索协议](../docs/host-search.md) 执行。`accept` 输出实际结果数量、日期和原链接，并落地 JSON 报告。
