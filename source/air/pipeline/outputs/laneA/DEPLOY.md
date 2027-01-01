# A 车道 · 部署与回滚清单

**状态为源码交付，当前没有可上传的新包。** 本文件位于 `air/pipeline/outputs/laneA/`。以下路径和命令以 `work/game` 为起点。先按[阶段报告](../../STAGE-REPORT-LANEA.md)完成两处共享入口的接线。A 车道只改独占目录，不直接部署。

## 基线和替换集合

按[第三阶段交付记录](../../../../outputs/mecha-stage3/DEPLOY.md)使用瘦身版作为线上基线。本次把 `~/tmp/jsl-deploy/` 本地副本与 `outputs/mecha-slim/pages.sha256` 的 121 个清单项逐一核对，均匹配。未查询生产站点，发布人需确认现网未漂移。

|站点路径|瘦身版字节|瘦身版 SHA-256，亦为回滚核验值|接入 A 后|
|---|---:|---|---|
|`/index.html`|88,700|`9cabb9279ea0915e48dd3765b6616d13062e09c5ce375edc8d2f8d9fe97f5b20`|与脚本同批更新，目标哈希待构建|
|`/game.js`|2,220,767|`7a48ff2a18b3d194ae0ab7acdd575c8e0e5a121cb5e450f67b6888a10874e7a4`|含 A 及共享接线，目标哈希待构建|

- 由瘦身版升至当前第三阶段加 A，预计成对更换上表两项。第三阶段入口已经增加降落、瞄准和触控元素。A 的 WGSL、GLSL 和画质逻辑随主脚本内联，无额外外链资源。不要单独上传源码、测试文件或本目录。
- 已对照两份历史 `pages.sha256`，瘦身版与第三阶段之间其余 119 个路径的摘要一致。第三阶段历史版入口摘要为 `50c467bbeb56d136b2125f9e31be847e7e93e0751c4939152e8a0c8a84c1124a`，脚本摘要为 `6236dc40e32eca1eb297baca99c2c31db2b4a38a2a592cedae077af00de23dc3`。这两个历史文件均未包含本轮接线，不能作为 A 的成品或目标哈希。
- 若线上已有第三阶段，按实际摘要判断入口是否还要换。若其他车道同时改了资源，须按整站清单重新计算差异。只有两个根文件的差异得到确认时才能做双文件更新。
- 本轮 8 份运行源码和 2 份轻测的实际 SHA-256 见 [source.sha256](source.sha256)。契约禁止猜测未构建发布物的哈希。成品字节数、摘要及最终差异清单由集成方在获准构建后补齐。

## 复核方法

本轮已执行基线清单核验。源码改动后从同一工作目录执行下列只读核验。

```bash
set -eu
sha256sum -c air/pipeline/outputs/laneA/source.sha256
baseline="$PWD/outputs/mecha-slim/pages.sha256"
(cd "$HOME/tmp/jsl-deploy" && sha256sum --quiet -c "$baseline")
```

集成方完成同一次正式单页与同源拆分、逐文件回拼后，令 `RELEASE` 指向新交付目录。该目录应有 `pages/` 和 `pages.sha256`。以下是未来核验命令，本轮未运行。

```bash
set -eu
: "${RELEASE:?需提供新交付目录}"
(
  cd "$RELEASE/pages"
  sha256sum --quiet -c ../pages.sha256
  sha256sum index.html game.js
  wc -c index.html game.js
  test -z "$(find . -type f -size +26214399c -print -quit)"
)
diff -u outputs/mecha-slim/pages.sha256 "$RELEASE/pages.sha256" || test "$?" = 1
```

1. 复核清单覆盖目录全部文件，所有分片严格小于 25 MiB，回拼与同次正式单页逐字节相同。确认正式页面无检查入口且中继仍为 `wss://minigames-relay.prong-jackrabbit.workers.dev`。记录新旧摘要、文件大小、差异和可回滚版本。
2. 在发布前环境复核 HTTPS 下真实 WebGPU 管线创建、WebGL2 回退、设备丢失与尺寸变化。查看 `graphics.backend`、`graphics.fallbackReason` 与实际绘制，检查画面上下方向、海陆交界、装甲高亮、尾焰遮挡、HUD 和触控。按四档、昼夜、晴雨雾对照固定机位，分列绘制帧耗时与模拟耗时。
3. 复测夜市、港口钓鱼、跨岛往返与中止、落地再登机、双端联机及移动默认流畅。仅通过后由发布人一次切换整套版本并复核线上入口与脚本哈希。
4. 若出现黑屏、画面错位、输入异常或版本混用，恢复发布前备份的同版入口和脚本。其他资源同时变更时恢复整版。刷新相应缓存并按备份清单复核，不能以旧脚本搭配新入口。
