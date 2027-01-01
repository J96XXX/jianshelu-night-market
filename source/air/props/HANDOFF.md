# C 车道 · 建筑与道具交接

入口仍是 `createExteriors(root,city,env)`。保留 `port/coast/street/far/floats` 五个查询对象以及 `update(f,islandRoot)`、`dispose()`。接入点在 `air/index.js` 的初始化与 `paint`，无需改线。

## 不可混入查询的细节

- `survey` 直接读取前三组与 `far` 的一级网格和 `floats` 本体，隐藏也会参与查询。附加装饰独立挂在飞行根下，按原分区名同步显隐。不要把装饰合入查询网格。
- `platforms.js` 保留原合并网格。两台中心为 (116,316)、(256,616)，甲板 16 × 20 米，顶面 2.52 米，标线、圆环和角灯仍以原三角形为准。
- A 先更新共享 uniforms，外景只读。近景岛根、城市资源及主时钟始终由上层管理。

## 集成与复测

1. 保留已接入的 A、B 车道。合入本目录的 `index.js`、`architecture.js`、`cityFinish.js`、`finish.js`、`landmarks.js`、`lights.js`。平台文件沿用原件。无新资源或手工注册步骤。
2. 在 `work/game` 运行 `NODE_OPTIONS=--max-old-space-size=384 node air/props/props_test.mjs`。本轮五组通过。测试中平台和远景网格的摘要来自外观修改前的原始数组，不是发布物摘要。不要用新网格直接覆盖基线。
3. 地面材质工厂若改动，注意 `cityFinish.js` 依赖 `surfaceId`、`vLayer` 和位置、法线 varying。识别条件不符时保留原材质，复跑真实源码拼接检查。Three r171 会将材质名写入 GLSL 宏，中文名保留在场景节点上。
4. 同一飞行根可跨航次复用。永久销毁时调用 `dispose()`，无需释放共享环境、贴图或近景岛资源。

## 实绘与玩法复核路线

- 建设路上空转港口，检查女儿墙边缘、仓檐、坡屋窗光、沿海道路灯和港灯方向，昼夜晴雨分别核对。旧货场、栈桥入水边和平台落点保持畅通。
- 掠过两座平台和主拱，确认甲板 H 与圆环可辨，吊索锚具和慢变信号无遮挡。四枚杆形浮标仅作目视提示。复核两处落地、步行、再登机及复飞。
- 进入西礁岛，让近景轮流接管 `bridge-320`、`waterfront`、四个 `marina-*` 与楼块，检查深度冲突和切换空洞。地标灯晕共用同一批实例，近远切换时无需另加一组。
- 真机检查流畅档与精细档回切、夜雨亮度、黑块、闪烁、切区耗时、帧率及 WebGL2 与 WebGPU 合成。此轮仅做限堆源码轻测，上述实绘和完整玩法仍待集成验收。

[阶段报告](STAGE-REPORT-LANEC.md) · [部署与回滚](DEPLOY.md)
