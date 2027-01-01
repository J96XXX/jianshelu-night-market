# P0 稳帧与圣托里尼新区串行集成报告

2027-01-01 · **本地发行门禁通过。Cloudflare 授权失败，未上传，线上 HTTP 200 和 SHA-256 未验证。** 本次唯一发布目标为 [建设路夜市](https://jianshelu-night-market.pages.dev)。没有改动其他站点或联机中继。

[发行目录](outputs/mecha-p0-santorini-release/) · [站点 ZIP](outputs/mecha-p0-santorini-release/jianshelu-night-market-pages.zip) · [离线单页](outputs/mecha-p0-santorini-release/丰城建设路夜市-海隼07稳帧P0与圣托里尼.html) · [交付清单](outputs/mecha-p0-santorini-release/delivery.json) · [最终核验](outputs/mecha-p0-santorini-release/qa/final.log)

## 集成与保护

按 [P0 报告](STAGE-REPORT-P0.md)、[P0 发布清单](outputs/mecha-p0/DEPLOY.md)、[新区接线报告](STAGE-REPORT-SANTORINI-INTEGRATE.md)和[新区部署清单](air/santorini/DEPLOY.md)串行执行。工作树已含两路改动。核验了 P0 的 12 个运行文件、2 个测试、新区 4 个宿主文件和 8 个 JS 模块。核对了主入口、飞行更新、地表探测与下机判定，构建前保存了[合入态快照](outputs/mecha-p0-santorini-release/backup/source.sha256)。

本次未改游戏源码、构建脚本、资源权重或中继配置。[20 个保护文件](outputs/mecha-p0/qa/protected.sha256)、491 项既有文件、[外部输入](outputs/mecha-p0-santorini-release/qa/inputs.sha256)和[三个岛屿生成文件](outputs/mecha-p0-santorini-release/qa/baked.sha256)前后摘要一致。保留[第 18 轮本地整包](outputs/mecha-quality18-release/)，其离线单页和站点 121 项复验通过。因无法读取生产记录，实际线上基线仍未知。

## 构建与拆分

Node 24.22.1，关闭 core dump，老生代 96 MiB，半空间 2 MiB，`GOMAXPROCS=1`，`GOMEMLIMIT=48MiB`。串行执行一次 [npm run build](outputs/mecha-p0-santorini-release/qa/build.log)。[拆分脚本](outputs/mecha-p0-santorini-release/split-integrated.py)沿用第 18 轮逻辑，只调整输入站点、输出目录和离线文件名。入口与 10 组载荷逐字节回拼一致。

|门禁|实测|结果|
|---|---:|---|
|正式单页 ≤ 42,000,000 字节|41,960,323 字节|比第 18 轮增加 20,896，余 39,677|
|拆分文件逐个 < 26,214,400 字节|最大 15,210,366 字节|两片城市数据并列最大，均约 14.51 MiB|
|站点文件|121 个，合计 50,822,220 字节|仅根目录 game.js 变化，另 120 项一致|
|上传用 ZIP|38,347,881 字节|解包逐项复核大小与 SHA-256，入口位于根目录|

下表为**本地发行摘要**。另见[单页清单](outputs/mecha-p0-santorini-release/offline.sha256)、[全站清单](outputs/mecha-p0-santorini-release/pages.sha256)、[拆分日志](outputs/mecha-p0-santorini-release/qa/split.log)和 [ZIP 摘要](outputs/mecha-p0-santorini-release/pages-zip.sha256)。

|文件|字节|SHA-256|
|---|---:|---|
|离线单页|41,960,323|`618ae35c2b9b2cb52584af35ce281d918c5a4e1a972f407133a31f8a270920ce`|
|index.html|94,353|`493249cf86e3f69acea1501d8cbdc53d674251fa24731664b5fcbfb2f24cd706`|
|loader.js|969|`7783c46de5285a98b1ad9309bf68000f11dbc3bfcbea7f2a03ffc5adc7e146e9`|
|game.js|2,341,511|`d4f41fe308afe5fb108993b5563b54268862bd019db129b10e2f9502e1ad49f9`|

## 限堆定向验收

- [P0](outputs/mecha-p0-santorini-release/qa/p0/light.tsv) 43/43、[新区与旧航线](outputs/mecha-p0-santorini-release/qa/santorini/light.tsv) 20/20、[双端房间模拟](outputs/mecha-p0-santorini-release/qa/room.log) 3/3，合计 **66/66**。首次新区跑法只汇总到文件，切换到逐文件单进程后按用例计数，未重复累计。源码语法 26/26，另验正式 game.js 与 loader.js 语法。
- [GLES3](outputs/mecha-p0-santorini-release/qa/p0/programs.log) 5/5，结果与 P0 交付一致。活动矩形 5,184 次采样旧区占比为零。装甲 128 组最大线性通道误差约 0.00001470。
- [宿主串联模拟](outputs/mecha-p0-santorini-release/qa/route.log)使用原飞行夹具和 main.js 通行代码。流畅档低空东行 75 帧，每帧最多新载 3 块，帧末驻留峰值 9 块，返回清零。中心冷降等待、暂停、下机、日夜灯光参数、白墙蓝顶材质、再登机和返航通过。模拟步行触发三处触控提示，丰城港和西礁岛分别落到 (176.5, 89) 与 (176.5, 825)，港湾和 Esc 取消回到 (0, −98)。旧双向领航、桥下通行、涉水和两处平台由上述定向用例覆盖。
- [加载器模拟](outputs/mecha-p0-santorini-release/qa/loader.log)执行正式 loader.js，磁盘读取 10 个分片写入 9 个模拟 DOM 标签，进度到 100%，只追加一次 game.js。模拟丢失分片时阻止启动。正式脚本含两路标记和原 `wss://minigames-relay.prong-jackrabbit.workers.dev`，无 `window.sim=`。

未截图、未跑全量单测。未验证真机帧耗时、浏览器实绘、WebGPU 实机、真机触摸或公网双端房间。以上模拟结果不能推算实际帧率提升。

## 发布阻塞与续发

[连接器与预检](outputs/mecha-p0-santorini-release/qa/cloudflare-preflight.log)显示沙箱拒绝 Cloudflare 连接。Wrangler 4.177.0 [正式部署](outputs/mecha-p0-santorini-release/qa/deploy.log)及[重试](outputs/mecha-p0-santorini-release/qa/publish-retry.log)均在授权时退出，非交互环境缺少可用的 `CLOUDFLARE_API_TOKEN`。未取得生产部署 ID。[公网 GET](outputs/mecha-p0-santorini-release/qa/production-get.log)对首页、game.js、loader.js 分别检查原地址及新缓存键，6 次均无法连接出站代理。curl 退出码 7，记录中的 000 表示没有 HTTP 响应。

在能访问 Cloudflare API 和目标域名、已为原 Pages 项目配置发布权限的环境中，从 work/game 运行下列命令即可续发同一包。

```bash
bash outputs/mecha-p0-santorini-release/publish.sh
```

[续发脚本](outputs/mecha-p0-santorini-release/publish.sh)先校验本地清单，保存生产历史，再仅上传 pages/。上传后自动重试[线上复核](outputs/mecha-p0-santorini-release/verify-production.sh)，要求原地址和新缓存键均返回 200，解压后响应体摘要均匹配。只复核时可单独运行 `bash outputs/mecha-p0-santorini-release/verify-production.sh`。离线 HTML、ZIP、备份和 QA 均留在站点目录外。

如后续发布需回滚，在同一项目恢复发布前实际生效的完整生产部署，按该版本清单核验。只有确认与第 18 轮相符时，才可用该轮完整 pages/ 作为回退包。两路共用 game.js，单换该文件会同时撤掉两路改动。
