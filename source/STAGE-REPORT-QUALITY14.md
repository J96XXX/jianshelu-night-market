# 画质迭代第 14 轮 · 建设路行人雨伞

本轮只改运行文件 [rainGear.js](rainGear.js)。建设路行人的雨伞补上了 **12 根弯折伞骨和 12 根撑杆**，伞冠抬高 20 毫米，伞沿增加浅色饰带与深色包边。六种配色、伞具挂点、开合条件和原有雨滴贴图保持不变。

**已完成源码落盘，限堆串行轻测 30/30、语法检查 5/5 通过。** 对 25 名持伞行人采样 600 个姿态，旧伞有 77 个姿态测到头部附近顶点穿出伞布，本轮采样未见穿出。最小伞布间隙为 10.786 毫米。

[部署与回滚清单](outputs/mecha-quality14/DEPLOY.md) · [源码摘要](outputs/mecha-quality14/source.sha256) · [回滚摘要](outputs/mecha-quality14/rollback.sha256) · [轻测汇总](outputs/mecha-quality14/qa/light.tsv) · [体积记录](outputs/mecha-quality14/qa/size.tsv)

## 自审与改动

已读 [HANDOFF.md](HANDOFF.md)、[第 13 轮报告](STAGE-REPORT-QUALITY13.md)与 [CONTRACT.md](CONTRACT.md)。按[第 13 轮发行记录](outputs/mecha-quality13-release/delivery.json)核对基线。选取由地面行人模块直接调用的 `makeUmbrella()`，沿用场景时钟、动作、材质和天气控制。

- **伞下结构**　旧中杆顶端离伞布中心约 30 毫米，伞下缺少支撑。新中杆带滑套和上巢，黄铜色伞尖穿过伞冠。折槽伞骨沿布缝展开，短撑杆从滑套接到伞骨。握把改用现有防滑材质，保留握把底端与伞尖高度。预检时等宽撑杆与伞骨的侧边接合不稳定，将撑杆宽度从 6 毫米收至 4.8 毫米后，12 组两侧接合检查均通过。
- **轮廓与配色**　重新分配伞面顶点，抬高伞冠中段，为安全帽留出空间。伞沿半径仍为 0.46 米。每瓣边缘中央内收 16 毫米、上提 11 毫米。保留原来的明暗交替，伞面沿伞轴投影的面积减少约 0.063%，按投影面积加权的线性 RGB 顶点色均值各通道变化均低于 1%。
- **雨滴**　沿十二瓣的接缝展开原有 2∶1 贴图，保留凹凸强度、粗糙度和阴影设置。按每个三角形从纹理像素到布面距离的最大与最小缩放比衡量拉伸，1 表示等比例。按布面面积加权的平均值由 3.215 降至 1.140，峰值由 3.676 降至 1.300。该测量不包含相机透视或屏幕着色。

## 限堆验证

沿用中断前的[隔离候选](outputs/mecha-quality14/stage/rainGear.js)和[原件](outputs/mecha-quality14/rollback/rainGear.js)。续跑先核对差异、原件与快照，再运行[候选预检](outputs/mecha-quality14/qa/stage/light.tsv)。通过后再次核对原件，单独替换运行文件，按正常模块路径[复验](outputs/mecha-quality14/qa/light.tsv)。两次[测量记录](outputs/mecha-quality14/qa/measures.log)逐字节相同。下表只计落盘一次。

[轻测脚本](outputs/mecha-quality14/qa/light.sh)采用 Node 24.22.1，老生代上限 96 MiB、半空间 2 MiB，依次运行各组。另有 [5 项语法检查](outputs/mecha-quality14/qa/syntax.tsv)。

| 检查 | 通过 | 验证内容 |
|---|---:|---|
| [常规雨滴](outputs/mecha-quality14/qa/dew.log) | 7/7 | 256 × 128，几何接合、贴图、配色、锚点及开销 |
| [紧凑雨滴](outputs/mecha-quality14/qa/compact.log) | 7/7 | 160 × 80，另起进程避免缓存互用 |
| [行人净空](outputs/mecha-quality14/qa/clearance.log) | 5/5 | 5 种现有 Rocketbox 行人模型，站立、交谈、行走与停步 |
| [人物选测](outputs/mecha-quality14/qa/person.log) | 2/2 | 雨伞挂点、共享材质与服装着色器 |
| [行人行为选测](outputs/mecha-quality14/qa/ecology.log) | 5/5 | 避雨、离桌、排队、恐慌收伞与复位 |
| [贴图选测](outputs/mecha-quality14/qa/market.log) | 1/1 | 两档露珠高度和粗糙度通道 |
| [天气选测](outputs/mecha-quality14/qa/climate.log) | 3/3 | 天气过渡、场景光照和降雨分档 |

[结构测试](outputs/mecha-quality14/qa/umbrella_test.mjs)每档检查 768 个支撑面采样点，均位于伞布下方。伞骨沿折线支撑，采样点距伞布最大约 10.4 毫米。[净空测试](outputs/mecha-quality14/qa/clearance_test.mjs)只读第 13 轮站点的人群和动画分片，按主角加载流程去除骨盆水平位移。每名行人采样 24 个姿态，对角色局部高度至少 1.6 米的 441,896 个顶点样本沿伞轴检测。旧伞最大穿入 22.204 毫米，本轮 31,706 次支架投影命中的最小间隙为 12.995 毫米。结果仅覆盖采样姿态和顶点，仍需实机检查连续动作与近景遮挡。

## 体积与交付边界

| 项目 | 第 13 轮 | 本轮 | 变化 |
|---|---:|---:|---:|
| 每把伞的不透明网格 | 2 | 2 | 0 |
| 顶点 | 631 | 624 | −7 |
| 索引三角形 | 720 | 714 | −6 |
| 伞布缓冲，字节 | 26,064 | 16,320 | −9,744 |
| 支架缓冲，字节 | 5,131 | 13,236 | +8,105 |
| 共享几何与索引缓冲合计，字节 | 31,195 | 29,556 | −1,639 |
| 运行源码，字节 | 2,274 | 3,595 | +1,321 |

共享缓冲只计一份。未新增外部资产、独立时钟或逐帧几何更新。[完整性记录](outputs/mecha-quality14/qa/baseline.log)覆盖[原始快照](outputs/mecha-quality14/qa/before.sha256)中其余 459 项、其中的 [16 个保护文件](outputs/mecha-quality14/qa/protected.sha256)、第 13 轮单页和站点 121 项。并行目录 `air/santorini/` 已排除，未改动或纳入交付。

**第 13 轮单页为 41,935,491 字节，距 42,000,000 字节上限余 64,509 字节。** 本轮单页及拆分体积待监工实测，不能由源码增量推算。本轮未构建、拆分、截图、运行全量单测、启动浏览器、访问线上或部署。伞沿远距闪烁、雨夜高光、低档手机帧耗时和实绘穿插仍待按清单复核。
