# B 车道集成交接

**飞行入口零接线。WebGPU 发布前需同步一次海面片元源码。** 本轮仅写入 `air/ocean/`。实现与未验证项见[阶段报告](STAGE-REPORT-LANEB.md)，站点差异和回滚见[部署清单](DEPLOY.md)。

## 集成要点

1. [index.js](index.js) 保留原有两个导出、网格名称和档位。沿用 `createOcean(root,pipeline.env)` 与 `ocean.update(focus)`。A 先更新环境，B 只读。对象跨航次复用，宿主最终销毁时调用 `ocean.dispose()`，无需每次落地重建。
2. 当前 A 的 `air/pipeline/surfaces.js` 会用原生渲染结果覆盖有采样的海面。**请由集成方在 `air/pipeline/materials.js` 的 `seaWGSL` 字符串内，从 `fn beach(p:vec2f)` 开始到最后一个片元函数的闭合大括号为止，替换为 [sea-fragment.wgsl](sea-fragment.wgsl) 全文。** 保留模板结束反引号、前面的 `frame`、绑定、四波顶点、`hash` 和 `noise`。不改装甲，不增加跨车道导入或运行时文件请求。该片段复用 A 的 `Water`、`scene`、`shore`、`coastSampler` 与 `packLight`，不能单独编译。未同步时原生覆盖区仍显示旧海面。
3. 保留 `丰城外海`、`course`、`island`、`reef` 和 96/208 两档索引网格。A 的 `weather.x/y` 分别传雨量和细节档，`sunNight` 提供主光及夜色，`pilotPower` 提供位置和速度比例。海面不使用距离雾。

## 验收顺序

- 在 `work/game` 运行 `TMPDIR="$HOME/tmp" NODE_OPTIONS=--max-old-space-size=384 node air/ocean/ocean_test.mjs`。本轮 7/7 通过，含释放、幂底数和片元参数对照。
- 集成后先确认实际后端，再看相同机位的 WebGL2 和 WebGPU。优先检查岛岸、码头后方、日月反光带、高空短浪、低空悬停与转向尾迹，复核覆盖边缘和设备回退。记录移动流畅档绘制帧耗时与切区峰值。
- 本轮没有浏览器、截图、着色器编译实绘、真机帧率、全量回归、构建打包或部署结果。勿将旧发布目录当成本次成品。
