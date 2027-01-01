# 画质迭代第 5 轮 · 海峡检修平台与进场引导

**源码与回滚件已落盘，限堆轻测 29/29 通过，外景着色器 4/4 编译链接通过。** [监工部署清单](outputs/mecha-quality5/DEPLOY.md)包含体积门禁、复测路线和回滚步骤。本轮未构建游戏、拆分、截图、运行全量单测、访问线上或部署。

## 自审与范围

按用户交接采用已部署的[第 4 轮](outputs/mecha-quality4-release/delivery.json)为基线。已在本地核验[正式单页](outputs/mecha-quality5/qa/baseline.log)和[站点 121 个文件](outputs/mecha-quality5/qa/baseline-pages.log)的摘要，线上状态未独立复核。

海面在 WebGL2 和混合 WebGPU 下有两份片元实现，后者涉及受保护的 `materials.js`。两座检修平台原来共用青色圆环、H 标和橙色边条，从海峡两端飞来难以区分。低空贴水时，甲板下方只有两块长方形浮箱。选定 `air/props/` 的检修区，兼顾俯瞄进场、贴水绕行和落地步行。

运行代码只改 [finish.js](air/props/finish.js) 和 [landmarks.js](air/props/landmarks.js)，新增[本目录轻测](air/props/deck_quality_test.mjs)。[82 个只读文件](outputs/mecha-quality5/qa/unchanged.sha256)及第 2 至 4 轮源码清单均[复核通过](outputs/mecha-quality5/qa/integrity.log)。保留 `materials.js`、`sky.js`、`rig.js`、平台支撑网格、海面、飞行控制、地形查询、钓鱼、房间、中继及构建入口。

## 画面变化

|平台中心（X，Z），米|甲板编号|引导颜色|
|---|---|---|
|116，316|01|琥珀橙|
|256，616|02|青蓝|

- **双向进场**　沿甲板长轴，两端编号相差 180°，从各自进场方向正读。每端两侧各有一对朝内的折线箭头。原 H 标和青色圆环保留，环下压暗，内圈加八个方位刻度。标记直接画入原甲板材质，按屏幕像素覆盖范围软化和淡出。
- **夜航与雨天**　圆环和四角灯在甲板上产生局部光斑，湿面增强溢光。抬高 H 标的夜间亮度，降低标漆的镜面反光。细节档开启时，夜间双箭头沿进场方向依次增亮，周期约 4.05 秒，跟随飞行时钟。低细节档保留静态标识。
- **贴水轮廓**　两台共加 12 组钢制斜撑，每组有侧板、深色折边和橙色护面。斜撑高度为 0.52 至 1.84 米，最外侧距中线 7.92 米，均在 16 × 20 米甲板下方。四枚浮标的八边形外壳在接缝处收齐，省去内部端盖和水下底盖，保留封闭灯罩、灯心位置及闪动周期。
- **落点与成本**　甲板仍使用 [platforms.js](air/props/platforms.js) 的原三角形。斜撑合入原有浮标批次，位于五个查询对象之外，不参与碰撞。没有新增场景节点、材质、贴图、灯光实例、外部资源、定时器或逐帧几何重建。混合 WebGPU 仍沿用原外景绘制路径。

## 改前改后对照

[CPU 对照脚本](outputs/mecha-quality5/qa/compare.mjs)用第 4 轮备份与本轮源码分别生成简化外景，使用真实岛数据，街区和港口为空替身。[记录](outputs/mecha-quality5/qa/compare.log)中，除目标批次外，另外 56 个网格的名称、属性、索引及灯实例数据合并摘要一致。

|指标|第 4 轮|第 5 轮|
|---|---:|---:|
|浮标与斜撑批次顶点|960|920|
|同批三角形|560|464|
|同批顶点与索引数组，字节|37,920|35,904|
|夜间装饰组可见网格，低 / 高细节|7 / 17|7 / 17|
|夜间灯晕实例，低 / 高细节|100 / 290|100 / 290|

斜撑用 96 个三角形，浮标省下 192 个，合计减少 **96 个三角形和 2,016 字节数组**。表内统计未做视锥剔除。甲板片元运算有所增加，未测真机帧耗时。

[标识抽样](outputs/mecha-quality5/qa/markings.mjs)用双精度计算着色器中的标量表达式，两台按 5 厘米间距共检查 257,442 点。近距采样中，编号和引导标志互不覆盖，均避开 H 标、原圆环与边缘警戒带。另用实际俯瞄相机和第 4 轮机甲，覆盖两台、两个进场方向、16∶9 与 9∶16、海拔 7 / 16 / 30 米，合计 24 个视角。编号区域 240 条射线均先命中甲板，左右、上下投影顺序正确。[抽样记录](outputs/mecha-quality5/qa/markings.log)只验证取样位置和不透明装甲遮挡。透明尾焰、泛光、HUD 和真机可读性仍待实绘检查。

## 限堆验证

Node 24.22.1，老生代上限 96 MiB，半空间 2 MiB，逐文件单进程执行。[语法 5/5](outputs/mecha-quality5/qa/syntax.tsv)及[轻测 7 组 29/29](outputs/mecha-quality5/qa/light.tsv)通过。原外景脚本按五段独立断言统计，其余为 Node 测试项。

|轻测记录|通过|覆盖|
|---|---:|---|
|[本轮检修区](outputs/mecha-quality5/qa/deck_quality_test.log)|4/4|时钟、分档、斜撑截面与间隔、浮标接缝和灯位|
|[原外景](outputs/mecha-quality5/qa/props_test.log)|5/5|平台原始摘要与射线、39 个远景批次、材质借用、分区、释放|
|[降落](outputs/mecha-quality5/qa/landing_test.log)|7/7|两台支撑、边缘拒降、步行边界、引导落点|
|[贴地](outputs/mecha-quality5/qa/skim_test.log)|2/2|低空跟随、爬升与避障|
|[涉水](outputs/mecha-quality5/qa/water_test.log)|2/2|着水、浮筒、起飞与中止|
|[第四阶段交互](outputs/mecha-quality5/qa/stage4_test.log)|4/4|平台步行、召回、桥下、暂停和房间隔离|
|[后端](outputs/mecha-quality5/qa/backend_test.log)|5/5|设备替身、提交、材质恢复与回退|

另用[本地 ANGLE 轻测](outputs/mecha-quality5/qa/shaders.py)检查 DECK、HARDWARE、BRIDGE、HOUSE，[四套 GLES 3 程序均编译链接通过](outputs/mecha-quality5/qa/shaders.log)。取材质源码的 Node 子进程限堆 80 MiB，半空间 2 MiB。未启动浏览器，无绘制或像素回读。

## 体积与交付

[第 4 轮正式单页](outputs/mecha-quality4-release/offline.sha256) **41,919,759 字节**，距 42,000,000 字节上限余 **80,241 字节**。本轮两个运行源文件合计从 12,694 增至 14,842 字节，净增 **2,148 字节**。测试、报告、QA 和备份均在运行入口之外。[体积记录](outputs/mecha-quality5/qa/size.tsv)区分源文件和发布物，正式单页大小、剩余空间与发布哈希待授权构建后实测。预计站点只换根目录 `game.js`，发布前必须对照 121 个文件。

[源码及轻测脚本摘要](outputs/mecha-quality5/source.sha256) · [回滚件摘要](outputs/mecha-quality5/rollback.sha256) · [部署与回滚清单](outputs/mecha-quality5/DEPLOY.md)
