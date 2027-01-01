# 画质迭代第 7 轮 · 建设路窗景与丰城港屋顶

**源码、轻测、回滚件和[监工部署清单](outputs/mecha-quality7/DEPLOY.md)已落盘。** 限堆轻测 34/34、语法检查 6/6、GLES 3 编译链接 5/5 通过。未构建、拆分、启动浏览器、截图、执行全量单测、访问线上或部署。现有 `.mecha/game.html` 仍是第 6 轮。

## 自审与范围

已读 [HANDOFF.md](HANDOFF.md)、[第 6 轮报告](STAGE-REPORT-QUALITY6.md)、[海空接口](CONTRACT.md)和[外景交接](air/props/HANDOFF.md)。混合 WebGPU 下的海面使用受保护的 `materials.js`，本轮选取飞行建筑外观。两种后端都在原 WebGL2 场景中绘制这些建筑。变化也适用于复用飞行场景的高处步行。

旧版按世界坐标划分亮窗和竖框，分界可能穿过同一扇玻璃。窗户批次还混有细杆和底层店面。平屋顶、仓库金属顶和望江巷烧制瓦顶原先叠加同一种板纹，额外雨光没有考虑观察方向。

|文件|本轮职责|
|---|---|
|[air/props/cityFinish.js](air/props/cityFinish.js)|识别窗面，在飞行材质副本中加入窗内视差、分材质屋面和雨光|
|[air/props/index.js](air/props/index.js)|仅调整一行释放逻辑。拆下借来的街区属性后，保留自有 `paneChart` 给 Three r171 释放|
|[air/props/cityFinish_quality_test.mjs](air/props/cityFinish_quality_test.mjs)|新增同目录专项轻测，未接入游戏入口|

[完整性记录](outputs/mecha-quality7/qa/integrity.log)核对了第 2 至 6 轮源码清单和 [286 份只读文件](outputs/mecha-quality7/qa/unchanged.sha256)。`materials.js`、`sky.js`、`rig.js`、`finish.js`、`landmarks.js`、`air/terrain/index.js` 和 `air/terrain/rock.js` 均未改动。保留原地面材质、支撑网格、飞行控制、流送、海面、海钓、联机协议、中继和构建入口。

## 从低空能看到什么

- **建设路上层窗景**　从原索引中寻找由两个三角形拼成的直立矩形，按真实窗角和高宽比生成局部坐标。窗底至少 3 米，窄条、矮片和不规则面不参与。窗框固定在玻璃上，每个窗面根据位置稳定选择暗窗、暖光或冷光。原地面着色代码仅在已识别的飞行窗面跳过旧窗帘和室内灯层，避免重复发光。
- **视角与分档**　高细节档把观察射线投进一个浅房间，分别计算后墙、侧壁、上下边界和前方帘幕。横移时窗内光斑与帘褶出现不同幅度的位移，玻璃反光留在前景。转到斜角时限制投影斜率。远处先淡出帘褶、窗框和视差，再把逐窗发光过渡到平均色。低细节档保留分户亮度、外框、天空和雨天掠射反光，跳过室内求交、帘褶及额外方向高光。窗后空间只影响着色，没有可进入的房间。
- **建设路平屋顶**　采用 1.2 × 2.4 米错缝分板，区分接缝和搭边。高细节档依据屋面位置变化雨膜厚度，拉远时淡出细缝和局部积湿。湿斑不参与积水物理。
- **丰城港与望江巷**　仓库顺坡分板，每五道原金属肋对齐一道纵缝，近处补紧固件。瓦顶保留原叠瓦起伏，加成组窑色和较弱的湿面高光。玻璃沿用港区原灯色，避开门灯。屋面反光结合场景平移、相机位置、日月方向、主光颜色和降雨计算。

## 数据和成本

[窗面复核](outputs/mecha-quality7/qa/panes.mjs)流式读取街区档案，仅保留 20 个窗户批次。原通道和索引的合并摘要在飞行副本中一致，释放后地面对象仍保留原材质及几何数据。[记录](outputs/mecha-quality7/qa/panes.log)如下。

|项目|结果|
|---|---:|
|原批次顶点 / 三角形|39,310 / 21,424|
|已识别窗面 / 对应三角形|2,755 / 5,510|
|逐窗灯色分类，暗 / 暖 / 冷|1,151 / 1,098 / 506|
|窗面方向错误 / 高宽比最大绝对误差|0 / 0.03094 以内|
|带坐标的批次 / 共用飞行窗材质|19 / 1|
|坐标数组合计|78,228 字节|

统计单位为网格窗面，同一建筑可能包含内外两面。分类按分辨率淡出前的灯色参数计数。两个无符号字节分别存放角点与高宽比、角点与灯色编号。数据在建立外景时生成，未识别出窗面的批次沿用原材质。数组大小未计 GPU 副本和驱动开销。沿用原网格、批次和时钟，未增加贴图、纹理采样、外部资源、逐帧 CPU 求交或额外绘制通道。

- **投影复核**　用实际 24 种量化高宽比、25 个窗内位置和 15 个观察方向，按着色公式与 Three.Ray 独立求交比较。共 9,000 条射线，6,722 条落在侧壁或上下边界，2,278 条到达后墙。以窗高为单位，CPU 双精度深度最大差约为 2.36 × 10⁻¹⁶。参考盒朝相机一侧延伸了 0.01 倍窗高，保证射线从盒内出发，避免把起点当成室内交点。该结果只验证几何公式。
- **屋面复核**　[抽查脚本](outputs/mecha-quality7/qa/roof.mjs)从港区 GLB 读取 299,452 字节，抽取仓库一排的 4 个建筑节点，另取望江巷原有 16 栋坡屋的基础网格。[记录](outputs/mecha-quality7/qa/roof.log)覆盖 5 座仓库斜顶、64 个烧制瓦面三角形、港口坐标平移和 301 处正负板缝相位。统计在开门裁切之前，未加载完整港区。

## 验证和发布边界

[串行脚本](outputs/mecha-quality7/qa/light.sh)使用 Node 24.22.1，老生代上限 96 MiB、半空间 2 MiB。通过[语法检查](outputs/mecha-quality7/qa/syntax.tsv)和[七组轻测](outputs/mecha-quality7/qa/light.tsv)。外景原脚本按五段独立断言计数。

|记录|通过|覆盖|
|---|---:|---|
|[建筑专项](outputs/mecha-quality7/qa/cityFinish_quality_test.log)|5/5|窗角与转角窗、排除面、兼容回退、屋面分支、共享资源释放|
|[外景](outputs/mecha-quality7/qa/props_test.log)|5/5|材质拼接、借用关系、平台支撑、分区显隐及重复释放|
|[检修平台](outputs/mecha-quality7/qa/deck_quality_test.log)|4/4|甲板、支撑和浮标|
|[降落](outputs/mecha-quality7/qa/landing_test.log)|7/7|流送屋面、山地、岸线、拒降和步行边界|
|[第四阶段](outputs/mecha-quality7/qa/stage4_test.log)|4/4|召回、涉水、平台步行、过桥和房间隔离|
|[管线](outputs/mecha-quality7/qa/pipeline_test.log)|4/4|分档、昼夜、天气和共享参数|
|[后端](outputs/mecha-quality7/qa/backend_test.log)|5/5|设备替身、回退和材质恢复|

[ANGLE 轻测](outputs/mecha-quality7/qa/shaders.py)通过[街区、门面、贴图立面、窗户和港区 5 个 GLES 3 程序编译链接](outputs/mecha-quality7/qa/shaders.log)。取源码的 Node 子进程老生代上限 80 MiB。没有绘制或回读像素。帘幕明暗、远距闪烁、夜雨反光、GPU 合成、手机帧耗时、进场峰值和完整玩法仍待实机复核。

第 6 轮[本地正式单页](outputs/mecha-quality7/qa/baseline.log) **41,923,430 字节**，距 42,000,000 字节上限余 **76,570 字节**。[站点 121 项](outputs/mecha-quality7/qa/baseline-pages.log)核验通过。按用户交接采用已部署的第 6 轮作为基线，未独立核验线上状态。两份运行源码合计从 10,960 增至 16,146 字节，**净增 5,186 字节**。第 7 轮成品大小及余量均[待正式构建实测](outputs/mecha-quality7/qa/size.tsv)。预计站点仅根目录 `game.js` 变化，发布前须复核全站差异。

[源码与脚本摘要](outputs/mecha-quality7/source.sha256) · [回滚件摘要](outputs/mecha-quality7/rollback.sha256) · [部署、实机复核和回滚清单](outputs/mecha-quality7/DEPLOY.md)
