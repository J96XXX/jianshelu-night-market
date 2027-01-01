# 圣托里尼白蓝海岛新区 · 阶段报告

**本阶段已完成程序化新区源码和部署清单。只写入 `air/santorini/` 以及本报告，未改变现有地图、画质链、海洋车道、构建产物和权重。** 交接见 [`air/santorini/HANDOFF.md`](air/santorini/HANDOFF.md)，部署清单见 [`air/santorini/DEPLOY.md`](air/santorini/DEPLOY.md)。

## 交付范围

|能力|实现|边界|
|---|---|---|
|新区地形|`terrain.js` 的固定种子解析高度函数、火山口台地和海岸边缘，每个 64 米区块独立网格|只提供新区 `heightAt`、`surfaceAt`，不替换原地图地形|
|白墙蓝顶建筑|`architecture.js` 生成 48 栋白墙建筑，按种子选择蓝顶圆穹或蓝色平顶，带蓝门和区块归属|使用 Three 程序几何，无模型、贴图或网络资源|
|石板巷|`alleys.js` 生成 9 条石板巷分段和入口、广场、观景台、教堂、港湾、露台节点图|路线图只做新区寻路数据，不写全局导航|
|NPC 点位|`npcs.js` 提供 8 个固定点位、角色、交互半径、时段和对话键，可选低成本点位标记|不实例化现有 NPC，不修改 NPC 生态或任务系统|
|连通接口|`connectivity.js` 提供世界与局部坐标转换、3 个门户、出生点、最近门户和 `onEnter`/`onExit` 回调|宿主决定如何进入现有地图，新区不导入共享地图模块|
|分块流送|`streaming.js` 管理活动半径、预取半径、每次加载预算、远区回收和幂等释放|同步、确定性、无循环。宿主在原有帧循环中调用 `update`|

## 文件清单

- `air/santorini/config.js`　配置、固定哈希、区块索引和释放工具。
- `air/santorini/terrain.js`　地形高度、地表查询和地形区块生成。
- `air/santorini/architecture.js`　建筑数据和白墙蓝顶几何生成器。
- `air/santorini/alleys.js`　石板巷数据、几何和路线图。
- `air/santorini/npcs.js`　NPC 点位和可选标记。
- `air/santorini/connectivity.js`　新区与现有地图的无依赖连接接口。
- `air/santorini/streaming.js`　分块流式加载器。
- `air/santorini/index.js`　统一生命周期入口 `createSantoriniDistrict`。
- `air/santorini/santorini_test.mjs`　限堆串行轻测。
- `air/santorini/HANDOFF.md`、`air/santorini/DEPLOY.md`　接入和部署说明。

## 轻测结果

执行命令如下。

```bash
NODE_OPTIONS=--max-old-space-size=384 node --test air/santorini/santorini_test.mjs
for f in air/santorini/*.js; do node --check "$f" || exit 1; done
```

结果为通过。测试覆盖固定种子重建、48 栋建筑、白墙与蓝顶材质节点、9 条巷道路线、8 个 NPC 点位、首载预算、预取和回收、世界与局部坐标、门户回调、地表高度以及重复释放。语法检查覆盖全部运行模块。

## 未执行项目

遵照本轮限制，未运行构建、打包、拆分、浏览器、截图、GPU 实绘、全量单测、真机性能、线上访问或部署。没有真实发布目录、文件哈希、帧率和切区峰值可供填写。新区尚未接入主入口，集成方需按 [`DEPLOY.md`](air/santorini/DEPLOY.md) 在获准发布阶段复核。

## 部署结论

源码与轻测已正常收尾，当前状态为 **待集成、未部署**。回滚只需要移除宿主对新区入口的导入和初始化，现有地图和权重保持原样。
