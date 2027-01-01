# 画质迭代第 8 轮 · 丰城港和西礁岛夜航灯光

**运行改动仅 [air/props/lights.js](air/props/lights.js)，净增 2,110 字节。** 已交付[专项测试](air/props/lights_quality_test.mjs)、[监工部署清单](outputs/mecha-quality8/DEPLOY.md)和[回滚件](outputs/mecha-quality8/rollback/lights.js)。限堆串行轻测 32/32、语法检查 4/4、GLES 3 编译链接 1/1 通过。

没有构建、拆分、启动浏览器、截图、执行全量单测、联网或部署。当前 `.mecha/game.html` 仍属第 7 轮，第 8 轮实际单页大小与余量待正式构建核验。

## 自审与范围

已读 [HANDOFF.md](HANDOFF.md)、[第 7 轮报告](STAGE-REPORT-QUALITY7.md)、[海空接口](CONTRACT.md)、[海面交接](air/ocean/HANDOFF.md)和[外景交接](air/props/HANDOFF.md)。混合 WebGPU 的海面改动需与受保护的 `materials.js` 同步，故本轮选择飞行外景中的夜航灯光。WebGL2 和混合 WebGPU 均由原 WebGL2 场景绘制这批透明灯光。

自审发现三处问题。丰城港透镜按游戏时钟旋转，原灯晕另按 5.8 秒独立脉动，两者亮度峰值会错开。灯晕只沿相机 Z 轴前推，靠近屏幕边缘时会偏离灯罩。远处灯核小于一个像素时，采样位置的小幅变化也会明显改变亮度。

[完整性记录](outputs/mecha-quality8/qa/integrity.log)核对第 2 至 7 轮源码清单及 [287 份只读文件](outputs/mecha-quality8/qa/unchanged.sha256)。`air/pipeline/materials.js`、`air/pipeline/sky.js`、`air/flight/rig.js`、`air/props/finish.js`、`air/props/landmarks.js`、`air/terrain/index.js`、`air/terrain/rock.js`、`air/props/cityFinish.js` 和 `air/props/index.js` 均未改动。保留原入口、碰撞、流送、地面光照、海面、钓鱼相位、房间协议、中继与构建脚本。

## 飞行中能看到什么

- **丰城港灯塔**　灯晕和高细节扫光随原透镜每秒旋转 0.55 弧度，约 11.42 秒一圈。沿用地面灯塔的俯角，光轴从 14.2 米高处指向水平距离 38 米的静水面。原 5.8 秒参数仍保存在实例中，已取消独立脉动。
- **西礁岛灯塔**　沿用 6.4 秒周期，按观察方向改变灯核亮度。本轮为高细节光束选用 88 米轴长、每水平米下降 0.1 米的缓坡，末端中心约在海拔 18.24 米。浮标和主拱继续按原节奏慢闪。
- **灯罩与雨晕**　灯晕沿观察射线前移，保持投影中心。根据相机视场和深度限制近景尺寸、为远灯保留可采样的宽度，再按像素覆盖范围调节高斯灯核。雨天降低中心峰值、展宽外晕。远处按相机与灯的实际距离在 420 至 645 米间淡出。
- **分档与遮挡**　低细节保留两塔的方向性灯核。高细节为每座塔增加一个朝向相机的光束面，沿光轴逐渐展宽，向两侧与末端淡出。镜头接近光轴或顺轴观察时降低光束亮度，减少面片翻转。继续做深度测试，关闭深度写入。光束只模拟空气散射，没有投射到地面或海面的动态光斑，也不计算沿光路的体积阴影。

## 数据和开销

[外景抽查脚本](outputs/mecha-quality8/qa/lamps.mjs)在两个限堆进程中分别载入[第 7 轮灯光](outputs/mecha-quality8/qa/previous.log)与[第 8 轮灯光](outputs/mecha-quality8/qa/lamps.log)。使用相同的地标生成逻辑、六盏沿海道路灯、岛桥数据和港口坐标。港口以小网格挂载真实材质，无需加载完整街区或港区。

|同一外景样本|第 7 轮|第 8 轮|
|---|---:|---:|
|灯位数，含 8 个带周期参数的灯|332|332|
|低细节实例 / 三角形|118 / 236|118 / 236|
|高细节实例 / 三角形|332 / 664|334 / 668|
|灯光实例矩阵和颜色数组合计|25,232 字节|25,384 字节|
|灯光网格 / 材质|1 / 1|1 / 1|

原 332 盏灯的位置、尺寸、深度偏移参数、周期参数、颜色与顺序合并摘要一致。两束光追加在原批次末尾，多用 152 字节的实例数组，未计 GPU 副本及驱动开销。没有增加纹理、外部资源、逐帧 CPU 遍历、绘制批次或新时钟。灯光程序多了两次指数计算，像素成本及手机帧率待实测。

丰城港透镜方向取自真实飞行材质副本。在 60 秒中抽查 721 个时刻，按实例中单精度角速度算出的水平方向与透镜方向最大向量差约 **7.15 × 10⁻⁷**。当前以带周期的 11 米和 14 米灯晕宽度识别两塔，后续调整 `landmarks.js` 的灯光规格时需同步复核。

## 投影与小灯采样

[CPU 数值对照](outputs/mecha-quality8/qa/optics.mjs)及[记录](outputs/mecha-quality8/qa/optics.log)按新旧着色公式计算，未绘制或回读像素。

- 以 720 行为基准，横竖屏、四种视场角、五种深度和 11 种偏移共 6,600 次投影。相对未前移的锚点，旧公式最大偏移 78.64 像素，新公式双精度计算最大偏移小于 10⁻⁹ 像素。这是几何公式误差，未含实际深度缓冲和灯罩遮挡。
- 每版抽查 2,640 组远灯条件，覆盖 320、360、540、720、1080 行，视场角 46° 至 69°，距离 220 至 620 米，11 种灯及晴雨两端。每组平移单灯 25 个亚像素位置，把各位置的线性加色采样权重分别求和，再以最大值和最小值之差除以最大值。该指标只反映单灯采样对位置的敏感度，不含曝光、泛光、遮挡、运动以及多灯叠加。

|采样权重的相对波动|第 7 轮|第 8 轮|
|---|---:|---:|
|全部样本中位数|55.200%|0.005%|
|全部样本第 95 百分位|93.049%|0.923%|
|全部样本最大值|99.632%|0.923%|

## 轻测与交付

[串行脚本](outputs/mecha-quality8/qa/light.sh)使用 Node 24.22.1，老生代上限 96 MiB、半空间 2 MiB。[语法检查](outputs/mecha-quality8/qa/syntax.tsv)和[七组轻测](outputs/mecha-quality8/qa/light.tsv)均通过。外景原脚本按五段独立断言计数。

|记录|通过|复核内容|
|---|---:|---|
|[夜航灯光专项](outputs/mecha-quality8/qa/lights_quality_test.log)|5/5|批次顺序、静态缓冲、时钟、光轴、三角形朝向、轴向退化和着色参数|
|[外景](outputs/mecha-quality8/qa/props_test.log)|5/5|支撑面、原灯光节奏、分区、材质借用和重复释放|
|[检修平台](outputs/mecha-quality8/qa/deck_quality_test.log)|4/4|甲板、支撑和浮标灯位|
|[窗景屋顶](outputs/mecha-quality8/qa/cityFinish_quality_test.log)|5/5|飞行材质、共享资源及释放|
|[第四阶段](outputs/mecha-quality8/qa/stage4_test.log)|4/4|召回、涉水、平台步行、过桥及房间隔离|
|[管线](outputs/mecha-quality8/qa/pipeline_test.log)|4/4|分档、昼夜与天气|
|[后端](outputs/mecha-quality8/qa/backend_test.log)|5/5|设备替身、回退及材质恢复|

[ANGLE 检查](outputs/mecha-quality8/qa/shaders.py)读取实际灯光程序的 Node 子进程老生代上限 80 MiB。[GLES 3 编译链接通过](outputs/mecha-quality8/qa/shaders.log)。两种档位共用同一程序。实机仍需重点复核扫光遮挡、密集灯列亮度、近距掠塔、雨夜反光、手机帧耗时、混合后端合成与完整玩法。

按用户交接采用已部署的第 7 轮作为基线。[本地单页](outputs/mecha-quality8/qa/baseline.log) **41,927,807 字节**，距 **42,000,000 字节**上限余 **72,193 字节**。[站点 121 项](outputs/mecha-quality8/qa/baseline-pages.log)均已核验，未独立访问线上。本轮运行源码从 2,591 增至 4,701 字节。测试、报告和回滚件均未接入游戏入口。第 8 轮[单页与余量](outputs/mecha-quality8/qa/size.tsv)须以正式构建结果为准，预计站点仅根目录 `game.js` 变化。

[源码与脚本摘要](outputs/mecha-quality8/source.sha256) · [回滚件摘要](outputs/mecha-quality8/rollback.sha256) · [部署、实机复核和回滚清单](outputs/mecha-quality8/DEPLOY.md)
