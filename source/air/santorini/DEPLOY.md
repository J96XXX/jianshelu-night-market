# 圣托里尼白蓝海岛新区 · 部署清单

本阶段只交付源码和文档，未构建、未生成发布包、未上传线上。集成方获得明确接线和验证许可后再执行下面的清单。

## 合入前

1. 保留现有入口、A/B/C 车道、地面碰撞、飞行时钟和中继协议。只合入 `air/santorini/`，不复制到 `air/pipeline/` 或其他共享目录。
2. 在宿主初始化阶段创建一次 `createSantoriniDistrict(root, options)`，把新区根节点挂到现有飞行场景。主循环按原顺序调用 `district.update(focus, dt)`，禁止为新区另开循环或输入监听。
3. 将 `connectivity.onExit` 连接到现有地图进入回调，将 `connectivity.onEnter` 连接到港湾或返回入口回调。回调携带 `portal`、`target`、`position` 和宿主上下文，不发送网络事件。
4. 进入步行或落地碰撞前调用 `surfaceAt` 或 `heightAt`，使用同一个新区配置和 `origin`。不要把远景区块当作原地图的碰撞层。
5. 由集成方在独立输出目录生成同一次构建的离线单页和拆分站点。发布前记录真实文件大小和 SHA-256，禁止用本报告推测哈希。

## 发布前轻量复核

```bash
NODE_OPTIONS=--max-old-space-size=384 node --test air/santorini/santorini_test.mjs
for f in air/santorini/*.js; do node --check "$f" || exit 1; done
```

复核区块首载预算、移动焦点后的回收、门户回调、NPC 点位、白墙蓝顶和重复 `dispose()`。本阶段已经运行上述轻测和语法检查，结果通过。

## 浏览器与真机复核

获准构建后再检查新区入口、昼夜材质、航行切区、落地高度、活动区块峰值、远景回收和移动端流畅档。当前没有浏览器截图、GPU 实绘、手机帧率或完整航程结果。

## 回滚

- 若只合入本车道，移除宿主对 `createSantoriniDistrict` 的导入和初始化即可，旧地图不需要恢复文件。
- 若已生成多文件发布包，整包回切到发布前备份，并核对发布前清单。不要只回切一个拆分片段。
- 若出现材质黑块、区块错位、碰撞高度异常或回调重复，先调用 `district.dispose()`，再禁用新区入口。保留本目录源码供修复，不能覆盖现有车道资产。
