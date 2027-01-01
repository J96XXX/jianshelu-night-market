# 圣托里尼白蓝海岛新区 · 交接说明

本车道只新增 `air/santorini/`，不接线到主入口，也不改动 `air/pipeline/`、`air/ocean/`、`air/props/`、地图、构建脚本、网络协议和已有权重。模块使用程序几何和固定种子，运行时不请求外部资源。

## 集成接口

```js
import {createSantoriniDistrict} from './air/santorini/index.js'

const santorini=createSantoriniDistrict(flightRoot,{
  origin:{x:420,y:0,z:760},
  onExit:event=>existingMapEnter(event),
  onEnter:event=>harborEnter(event)
})

// 主循环在原有时钟内调用，不由本模块创建循环。
santorini.update({x:flight.x,y:flight.y,z:flight.z},dt)
```

- `createSantoriniDistrict(root, options)` 返回 `root`、`terrain`、`architecture`、`alleys`、`npcs`、`connectivity`、`streamer`、`update`、`stats` 和 `dispose`。
- `update` 接收世界坐标焦点。需要直接用新区局部坐标时传 `{x,z,space:'local'}`。每帧只更新区块显隐并按 `maxLoadsPerUpdate` 逐步生成，不推进游戏时钟。
- 默认边界为 `x -256..256`、`z -192..192`，区块边长 64 米。默认活动半径 1、预取半径 1、每次最多加载 3 个区块。
- `heightAt(x,z)` 和 `surfaceAt(worldX,worldZ)` 提供程序化地形查询。`surfaceAt` 返回新区局部坐标、世界坐标、地面类型和高度。
- `spawnNpc(id,'local'|'world')` 返回固定 NPC 点位。点位数据包含角色、交互半径、对话键和所属区块。
- `connectivity` 提供 `toWorld`、`toLocal`、`nearestPortal`、`spawn`、`transfer`、`routeTo`。新区不导入现有地图，宿主通过 `onExit`、`onEnter` 回调完成交接。

## 组成

- `terrain.js` 使用解析高度函数和固定哈希生成火山台地、火山口和海岸边缘，每个区块独立生成网格。
- `architecture.js` 生成白墙、蓝顶圆穹或蓝色平顶、蓝门，建筑点位与区块清单稳定对应。
- `alleys.js` 生成石板巷分段和无向路线图，包含入口、广场、火山口观景台、教堂、港湾和露台节点。
- `npcs.js` 提供 8 个 NPC 点位，可选低成本圆锥标记。实际 NPC 实例化仍由宿主控制。
- `streaming.js` 负责活动区块、预取区块、预算加载、远离焦点回收和幂等释放。

## 资源和生命周期

所有材质、几何和标记均由本车道创建并在 `dispose()` 中释放。环境对象只读，未修改任何共享 uniform、渲染器、相机、输入或网络状态。宿主销毁场景时只需调用一次 `santorini.dispose()`，重复调用安全。

## 轻测

```bash
NODE_OPTIONS=--max-old-space-size=384 node --test air/santorini/santorini_test.mjs
```

测试覆盖固定种子、白墙蓝顶几何、石板巷路线、NPC 点位、预算流送、世界与局部坐标转换、门户回调和重复释放。当前阶段按要求未构建、未截图、未启动浏览器、未运行全量单测或部署。
