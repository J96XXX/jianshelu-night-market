# P1 光影串行集成报告

2027-01-01 · **本地门禁通过，已生成发布包及续发脚本。按要求未部署、未访问生产环境。** 实际生产基线、部署 ID、线上 HTTP 状态及响应体摘要由监工在沙箱外确认。

[站点 ZIP](outputs/mecha-p1-release/jianshelu-night-market-pages.zip) · [离线单页](outputs/mecha-p1-release/丰城建设路夜市-海隼07光影P1.html) · [发行清单](outputs/mecha-p1-release/delivery.json) · [最终核验](outputs/mecha-p1-release/qa/final.log) · [监工续发与回滚](outputs/mecha-p1-release/DEPLOY.md)

## 合入与保护

按 [P1 报告](STAGE-REPORT-P1.md)及[部署清单](outputs/mecha-p1/DEPLOY.md)核对日月软影、高度雾、灯光微晕、纹理过滤及装甲高光。工作区已含 8 个运行文件和 1 个测试文件，核对候选、原件和[合入态副本](outputs/mecha-p1-release/backup/source.sha256)后直接构建。保留 P0 稳帧及圣托里尼新区。本轮未改游戏源码、构建脚本、资源权重和中继配置。

[构建前记录](outputs/mecha-p1-release/qa/baseline.log)与[最终复核](outputs/mecha-p1-release/qa/final.log)确认 20 个保护项、519 项其他文件、23 个整合文件、125 个外部输入和 3 个岛屿生成文件均保持原摘要，各组有重叠。上一版[本地整合包](outputs/mecha-p0-santorini-release/)的离线页、121 个文件与 ZIP 均完好。

## 发行门禁

[独立副本构建](outputs/mecha-p1-release/qa/build.log)仅执行一次 `npm run build`。Node 24.22.1 老生代 96 MiB、半空间 2 MiB，关闭 core dump，`GOMAXPROCS=1`、`GOMEMLIMIT=48MiB`。通过体积和输入复核后原子替换 `.mecha/game.html`。[拆分脚本](outputs/mecha-p1-release/split-p1.py)沿用上版逻辑，仅更换输入站点、输出目录、离线名。入口和 10 组载荷逐字节回拼一致。

|门禁|实测|结果|
|---|---:|---|
|单页 ≤ 42,000,000 字节|41,961,681|余 38,319 字节|
|相对本地 41,960,323 字节净增 < 5,000|+1,358|通过|
|站点单文件 < 26,214,400 字节|最大 15,210,366|两片城市数据并列最大|
|站点完整性|121 项，共 50,823,578 字节|仅根目录 game.js 改变，其余 120 项一致|
|站点 ZIP|38,374,020 字节|入口在根目录，逐项核对长度、CRC 和 SHA-256|

[拆分记录](outputs/mecha-p1-release/qa/split.log) · [ZIP 复核](outputs/mecha-p1-release/qa/zip.log) · [单页摘要](outputs/mecha-p1-release/offline.sha256) · [站点摘要](outputs/mecha-p1-release/pages.sha256) · [ZIP 摘要](outputs/mecha-p1-release/pages-zip.sha256) · [脚本及清单摘要](outputs/mecha-p1-release/release.sha256)

|本地文件|SHA-256|
|---|---|
|离线单页|`efe4531336adb2aedd7a20e9f64810b33e315b468b00e50459dd80986c815fda`|
|game.js（2,342,869 字节）|`5fbc414e48f612ead13cb17516a7527d369354bc450e29669d9d0f7120af8295`|
|index.html|`493249cf86e3f69acea1501d8cbdc53d674251fa24731664b5fcbfb2f24cd706`|
|loader.js|`7783c46de5285a98b1ad9309bf68000f11dbc3bfcbea7f2a03ffc5adc7e146e9`|
|站点 ZIP|`927df7ac874bc592e5a25ed54b65ece35eae727d9ab2f6202cf2675f4abe54b2`|

## 限堆串行验收

- 老生代 80 MiB、半空间 2 MiB。P1 [源码语法](outputs/mecha-p1-release/qa/p1/syntax.tsv) 9/9、[定向轻测](outputs/mecha-p1-release/qa/p1/light.tsv) 35/35、[双端房间模拟](outputs/mecha-p1-release/qa/room.log) 3/3。P1 的语法、用例汇总、指标及程序日志与交付记录逐字节一致。
- [GLES3](outputs/mecha-p1-release/qa/p1/programs.log) 编译链接 13/13，关闭光栅化。[数值复核](outputs/mecha-p1-release/qa/p1.log)覆盖 1,920 组阴影状态、1,056 条雾层视线、128 组装甲回传及 5,184 次动态分辨率采样，旧区采样占比为零。
- [新区往返及步行切区模拟](outputs/mecha-p1-release/qa/route.log)与上一版结果相同。[加载器模拟](outputs/mecha-p1-release/qa/loader.log)核对正式脚本中的 P1、P0、新区标记和固定中继 `wss://minigames-relay.prong-jackrabbit.workers.dev`，无 `window.sim=`。10 片载荷写入 9 个标签，进度到 100%，只追加一次 game.js。缺片时阻止启动。正式 game.js 和 loader.js 语法通过。
- [离线预检](outputs/mecha-p1-release/qa/check-only.log)与[脚本演练](outputs/mecha-p1-release/qa/rehearsal.log)通过。演练仅用临时副本、模拟 Wrangler 和本地文件响应，覆盖生产 ID、站点范围、只读重试、两种缓存键及错误拦截。未调用真实发布命令或公网服务。

未截图、未跑全量单测。真机 WebGL2 / WebGPU、切档与返地、夜间字边、雾层交界、低视角路纹、帧耗时、内存峰值和公网联机尚待实测。

## 沙箱外续发

从 work/game 运行 `bash outputs/mecha-p1-release/publish.sh --check-only` 可离线复验。监工按[续发清单](outputs/mecha-p1-release/DEPLOY.md)确认真机表现、当前生效部署 ID 及完整回滚包后，执行 [publish.sh](outputs/mecha-p1-release/publish.sh) 仅上传 [pages/](outputs/mecha-p1-release/pages/) 至原 `jianshelu-night-market` 项目。若生产基线另有差异，先核准范围，使用 `--all` 复验全站。只读线上复核用 [verify-production.sh](outputs/mecha-p1-release/verify-production.sh)，单独运行不会上传。
