# 画质迭代第 10 轮 · 海面潮线与湿润反光

**本轮运行改动为 `air/ocean/index.js` 与对应的 `air/ocean/sea-fragment.wgsl`。** WebGL2 海面源码净增 768 字节，WebGPU 交接片段净增 551 字节。限堆轻测、语法检查、保护文件完整性和 GLES3 编译链接均已通过。按本轮硬令没有构建、拆分、截图、浏览器实绘、全量单测、联网或线上部署。

## 自审与选型

已读取 [HANDOFF.md](HANDOFF.md) 与 [STAGE-REPORT-QUALITY9.md](STAGE-REPORT-QUALITY9.md)。前九轮保护范围保持不变，`air/pipeline/materials.js`、`air/pipeline/sky.js`、`air/flight/rig.js`、`air/terrain/index.js`、`air/terrain/rock.js`、`air/props/cityFinish.js`、`air/props/index.js`、`air/props/lights.js` 和 `air/pulse.js` 均未改。

上一轮修正了击水反馈，海面自身仍有一个可见空档。大范围波形和近距细节在海岸边会逐渐衰减，潮线的湿润高光与细碎泡沫缺少稳定的时间变化。第 10 轮选择已经独立封装的 `air/ocean/` 模块，不改海面网格、四组基础波相位、海岸查表、`createOcean` 接口、96/208 两档索引、涉水判定或钓鱼相位。

## 画面变化

- **潮线湿润带**　以海岸距离和当前像素足迹计算 `shoreline`，在近岸形成有限宽度的湿润带。带宽随镜头足迹变化，远海和低细节档不会出现整片色块。
- **潮汐脉冲**　`tide` 使用时间、海岸距离、世界坐标和浅滩噪声产生缓慢的潮线起伏。`tideLace` 让泡沫亮纹沿岸线断续移动，避免重复的平直边缘。
- **水色反馈**　湿润带使用深青到浅青的低强度混色，夜色下稍微增强，仍由原有雨量衰减和海面颜色分层共同控制。没有新增纹理、材质、场景节点、定时器、外部请求或逐帧几何重建。
- **双后端一致**　同一组潮线系数写入 `sea-fragment.wgsl`。现有轻测的 WebGL2 与 WebGPU 系数对照继续通过，因此没有改动受保护的 `materials.js`。

## 成本与体积

| 项目 | 第 9 轮基线 | 第 10 轮 |
|---|---:|---:|
| `air/ocean/index.js` | 8,983 字节 | 9,751 字节 |
| `air/ocean/sea-fragment.wgsl` | 5,308 字节 | 5,859 字节 |
| WebGL2 源码净增 | — | 768 字节 |
| WebGPU 交接片段净增 | — | 551 字节 |
| 当前 `.mecha/game.html` | 41,933,093 字节 | 41,933,093 字节，未构建 |
| 当前单页余量 | 66,907 字节 | 66,907 字节 |

本轮变更未接入正式构建入口，单页字节保持第 9 轮基线。构建授权后的实际增量需要由监工在限堆环境实测，不能用源码字节替代正式单页体积结论。

## 限堆轻测

| 记录 | 结果 | 覆盖 |
|---|---:|---|
| [海面原有轻测](outputs/mecha-quality10/qa/ocean_test.log) | 7/7 | 波相位、双侧浅滩、网格档位、释放、幂底数、海岸查表、WGSL 系数对照 |
| [第 10 轮专项轻测](outputs/mecha-quality10/qa/ocean_quality10_test.log) | 2/2 | 潮线边界、足迹衰减、源文件增量、单页基线、保护文件哈希 |
| [涉水轻测](outputs/mecha-quality10/qa/water_test.log) | 2/2 | 着水、波面锁定、推进、岸线、转向、离水和中止 |
| [GLES3 检查](outputs/mecha-quality10/qa/shaders.log) | 4/4 | 天空、山体、移动海面和精细海面编译链接 |
| [语法检查](outputs/mecha-quality10/qa/syntax.tsv) | 2/2 | 海面运行源码与专项脚本 |
| [保护文件完整性](outputs/mecha-quality10/qa/integrity.log) | 9/9 | 前九轮保护文件与第 9 轮摘要一致 |

没有运行构建命令、截图命令、浏览器会话或全量单测。当前 `.mecha/game.html` 哈希和大小保持原样，不能视为第 10 轮正式发布包。

## 交付与回滚

- [部署清单](outputs/mecha-quality10/DEPLOY.md)写明构建授权后的体积门禁、复核路线和回滚步骤。
- [源码摘要](outputs/mecha-quality10/source.sha256)记录两个运行源文件和专项脚本。
- [回滚摘要](outputs/mecha-quality10/rollback.sha256)记录第 10 轮前的两份海面原件。
- [隔离暂存](outputs/mecha-quality10/stage/air/ocean/)保留分步落盘前的最终候选源码。

回滚时恢复 `outputs/mecha-quality10/rollback/ocean-index.js` 与 `outputs/mecha-quality10/rollback/sea-fragment.wgsl`，再按部署清单复跑海面与涉水轻测。正式上线前需实测 WebGL2、混合 WebGPU、设备回退和近岸侧视画面，重点观察潮线过亮、雨天反射衰减以及海岸查表边缘。
