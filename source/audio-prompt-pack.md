# 《丰城建设路》音效提示词包 · 第二轮

**49 条音效，89 个交付文件，另附 4 条 ACE-Step 原创音乐 caption。** [先试 12 条 P0](#第一批试音建议) ｜ [语言设计](#语言设计) ｜ [区域索引](#环境分层索引) ｜ [采样预算](#采样预算) ｜ [音效清单与整合规范](AUDIO-SFX-BIBLE.md)

## 语言设计

- **默认中文。** 001、002、036 是听不清词的普通话群杂，010 是摊主叫卖，026 是中文惊叹，044–047 是前景中文招呼、争执、报警与调解。普通话带轻微江西市井语气，方言读法以用户后续录音为准。只有 048、049 两名指定游客可低概率说英文。纯哨声 027、碰撞 025 不夹台词。
- **中文和方言语音**用用户自己的 Colab 运行 CosyVoice、F5-TTS、GPT-SoVITS 类模型或采用获授权配音。英文代码块给表演方向，标为「朗读文本」的代码块才是目标台词。若模型只有文本、参考音频与参考文本栏，只填目标台词、对应参考 WAV 和该 WAV 的逐字稿。拼音、提示词和 Negative 均不要朗读。026 每行单录再混。英文例外只读英文原句，中文为字幕。
- **参考数据边界。** `reference_voice` 是待提供的文件名占位。原始录音、截段、逐字稿、声音特征与克隆权重只留在用户自己的 Colab／Drive，不上传 Pirten，不送外部音效模型，不放进游戏。试音未收到参考时可用本地通用中文声线核台词，不宣称已复现方言。环境群杂用无可懂词的中文采样，或在私有 Colab 内混制。若只用外部文本音效模型试群杂，只复制英文环境描述，绝不传参考素材。

## 环境分层索引

|区域|主层与时段|附近叠层|
|---|---|---|
|夜市主街|036 清晨、001 白天、002 黄昏与旺夜、003 深夜|011–012 脚步，040 车流|
|摊位近距|007 炒锅、008 烧烤，按营业状态|009 剁肉、010 中文叫卖|
|港口码头|004 水岸、005 系泊|006 清晨与白天海鸥|
|沙滩林子|037 白天林风与远鸟，夜间轻叠 038|临水渐入 004|
|坡上住宅区|042 日间檐风、038 夜间庭院虫声|按坡屋与台阶距离定位|
|仓库与住宅室内|039 一至四号仓、029 五号仓|030 入睡、013 棚顶雨|
|建设路车流|040 外送骑手实际移动|020、021 只跟玩家载具|
|天气覆盖|043 露天硬地雨，013 棚顶雨|041 湿路、014 远雷，037、042 随天气改变风感|

时段为游戏钟，淡变与冷却为现实活跃秒。区域、时段、天气与距离由代码调制。**禁止用一条白噪声或底声覆盖全图，缺文件时也按区回退。** 下表后的每条均标注「现有发声点」或「需新增触发点」。已有声音的分时、车型区分和采样播放仍待接入。单次声的淡入用于防爆音，淡出指被中断或离开时的释放，正常播放保留完整尾音。

## 生成与验收

1. **音效模型**可直接复制每条英文代码块到 ElevenLabs SFX 或 Stable Audio 类工作流。有负面框再填本条 Negative，无负面框可在提示末尾追加 `Avoid` 和排除项。对白按上节的独立语音路线处理。只对循环打开 Loop 选项。
2. **每个文件独立生成**，多变体换种子、保持距离和视角。时长为每份净长，短音可多生成 1–2 秒后裁出单次动作，模型时长不足可用同提示的独立片段错接。`sampled` 表示采样，`hybrid` 表示采样叠代码控制，纯 `procedural` 的动态层不另交文件。录音棚干声与游戏内听距分开处理。
3. **循环**匹配首尾纹理、频谱和电平，比较首尾各 0.5 秒，电平差目标 ≤1 dB。文件本体不淡入淡出，不留周期性标记事件。解码后连听 8 圈。机械层保留真实齿频，杜绝每圈同一处突出的重拍。区域淡变由播放端完成。
4. **逐条淘汰**可辨旋律、歌曲片段、广告音乐、语言错误和提示外对白。群杂若能辨出任何完整词、出现英文人群声或有单人突出，整版退回。听清对白的条目逐字对照字幕。Negative 仅为约束，仍需人工复听。

## 采样预算

按十进制 **1 MB = 1,000 kB**。48 kHz MP3 CBR，S128 为立体声合计 128 kb/s，M96 和 M56 为单声道 96 和 56 kb/s。每条 kB = 码率 × 单份净秒数 × 文件数 ÷ 8。例如 002 为 128 × 22 × 2 ÷ 8 = 704 kB。表内各档秒数已乘变体数。

|批次|条目 / 文件|S128 秒 × 16|M96 秒 × 12|M56 秒 × 7|压缩音频 kB|纯 Base64 约 MB|含 5% 余量约 MB|
|---|---:|---:|---:|---:|---:|---:|---:|
|P0 必做|29 / 63|110|103.55|0|3,002.60|4.00347|4.20364|
|P1 补充|16 / 22|0|3.70|50.95|401.05|0.53473|0.56147|
|P2 可选|4 / 4|0|0|15.20|106.40|0.14187|0.14896|
|**全量**|**49 / 89**|**110**|**107.25**|**66.15**|**3,510.05**|**4.68007**|**4.91407**|

P0 压缩音频 **3.00260 MB**，全量 **3.51005 MB**。按 `压缩 MB × 4/3` 估算 Base64，再乘 1.05 给编码帧、标签和清单留余量。合计以未舍入数计算。正式验收按每个成品 `4 × ceil(字节数 / 3)` 求和，再加清单与标签，实测口径不重复加 5%。原有街声及 76 条语音计为基线，不抵扣。参考录音、模型、母版、落选变体和单独试音的 BGM 不入游戏包。

**压缩取舍**　若把现清单 M56 项都按 M96 发布，内嵌含余量约 5.28451 MB。保留四个核心场景的立体声和高频操作的 M96，001、003 缩为 8/7 秒单声道，远景、低频次台词及部分短音用 M56，减少次要变体。这样共省 264.6 kB 压缩音频。P1/P2 只改变交付顺序，全部文件都参与全量核算。若实测超过 5 MB，优先减 003（压缩 49 kB），再减 014（35 kB），保留中文对白和雨地反馈。

## 街区分时与海港

### SFX-001 · 建设路白天散客

`market_day_01.mp3`

**P1** · loop 循环 · hybrid 混合 · M 56 kb/s · 8 秒 × 1 变体 · **56 kB**

**需新增触发点**　`main.js:advanceSky()` 调 `trade(sky.hour)`。拟在 `atmosphere.js:updateSpatial()` 用时段、附近在勤人数与营业比例选本层。

**区域与时段**　主街白天 09:00–16:00。**淡入 / 淡出**　进出区各 2 秒，换时段各 6 秒。**叠加**　接 036，交给 002。人群稀少时压低，局部留 007–012 和 040。

环境人声 · 中文群杂采样或用户 Colab 内多轨中文 TTS。仅供私有混制的中文原文「这边看看。」「慢慢挑。」方言注音提示「看看」kàn kan，后字轻读，混后两个字也不能辨清。`reference_voice` = `ref_voice_chat_01.wav`。

```text
Daytime food street in Jiangxi, China. Distant indistinct Mandarin Chinese speech only, soft overlapping shoppers 12 to 25 meters away, tiny crockery sounds on an open lane. Relaxed, airy mono ambience. No words can be made out. No English voices. Seamless loop, matched start and end levels and texture, no fades or obvious periodic events. No music or intelligible dialogue.
```

Negative · `music, copyrighted melodies, recognizable tunes, singing, English speech, non-Mandarin voices, English crowd, other languages, intelligible words, lead speaker, sales calls, close footsteps, frying, horns, prominent bird calls, loop seam, level jump, obvious periodic events, fade-in, fade-out`

### SFX-002 · 建设路黄昏至夜市旺场

`market_peak_01.mp3`、`market_peak_02.mp3`

**P0** · loop 循环 · hybrid 混合 · S 128 kb/s · 22 秒 × 2 变体 · **704 kB**

**现有发声点，需新增分层条件**　`atmosphere.js:startAudio()` 原播 `MARKET_SOUND`。在 `updateSpatial()` 读取 `main.js:advanceSky()` 更新的 `state.climate.sky.hour`，16:00 起按人流混入。两版交替。

**区域与时段**　主街黄昏 16:00–19:00、旺夜 19:00–23:00。**淡入 / 淡出**　进出区各 2 秒，换时段各 6 秒。**叠加**　接 001，19:00 增密不重启，23:00 交给 003。007–010 与 040 在近处独立定位，离街向 004 或 037 过渡。

环境人声 · 中文群杂采样或用户 Colab 内多轨中文 TTS。仅供私有混制的中文原文「往里走。」「这边还有位。」「好嘞。」方言注音提示「嘞」lei 轻短，三组声线错开，成品听不出整词。`reference_voice` = `ref_voice_chat_01.wav`、`ref_voice_laugh_01.wav`。

```text
Evening food market in Fengcheng, Jiangxi, China. Overlapping distant Mandarin Chinese speech only, diffuse crowd walla 10 to 25 meters away, faint shoe shuffles and tiny ceramic ticks. Welcoming, lively outdoor stereo ambience with space in the center. All words blurred beyond recognition. No English voices. Seamless loop, matched start and end levels and texture, no fades or obvious periodic events. No music or intelligible dialogue.
```

Negative · `music, copyrighted melodies, recognizable tunes, singing, English speech, non-Mandarin voices, English crowd, other languages, understandable words, solo voice, chants, distinctive laughs, loud vendors, close frying, horns, public address system, loop seam, level jump, obvious periodic events, fade-in, fade-out`

### SFX-003 · 建设路深夜收摊

`market_late_01.mp3`

**P2** · loop 循环 · hybrid 混合 · M 56 kb/s · 7 秒 × 1 变体 · **49 kB**

**需新增触发点**　`trading.js:setupTrading()` 返回的更新器逐小时写 `s.closed`。拟在 `atmosphere.js:updateSpatial()` 读 `state.climate.sky.hour`，闭市后降低残响。

**区域与时段**　主街深夜 23:00–次日 06:00。**淡入 / 淡出**　进出区各 2 秒，换时段各 6 秒。**叠加**　替下 002，02:00 再降 5 dB，仍营业的摊按实际状态单算，06:00 转 036。无群声。

```text
After midnight on a narrow paved street in Jiangxi, China. Faint city air drifting under distant fabric awnings 25 meters away between closed shopfronts. Quiet, safe, sleepy mono ambience with no distinct events or voices. Seamless loop, matched start and end levels and texture, no fades or obvious periodic events. No music, voices or intelligible dialogue.
```

Negative · `music, copyrighted melodies, recognizable tunes, singing, voices, intelligible speech, dialogue, crowd chatter, active food stalls, shutter slams, distinct motor passes, sirens, crickets on a beat, dawn chorus, loop seam, level jump, obvious periodic events, fade-in, fade-out`

### SFX-004 · 港口水岸与沙滩浪涌

`coast_wash_01.mp3`

**P0** · loop 循环 · hybrid 混合 · S 128 kb/s · 22 秒 × 1 变体 · **352 kB**

**现有发声点，需新增分层条件**　`main.js:view()` → `atmosphere.js:updateSpatial()` 已计算 `shore` 和 `swell`。只在水岸权重内叠水花，保留代码控制的低频起伏。

**区域与时段**　港口水岸全天，沙滩复用水面层。**淡入 / 淡出**　各 2 秒。**叠加**　替下主街声，近桥加 005，清晨可疏叠 006。林缘让给 037，仓内低通，坡屋核心归零。

```text
Small irregular waves on a sheltered harbor edge in coastal China, heard 6 meters from the waterline. Soft wavelets fold over and fine bubbles drain back between stones, continuous soft water underneath. Broad natural stereo, relaxed and open, no people. Seamless loop, matched start and end levels and texture, no fades or obvious periodic events. No music, voices or intelligible dialogue.
```

Negative · `music, copyrighted melodies, recognizable tunes, singing, voices, intelligible speech, dialogue, crowd chatter, storm surf, single huge breaker, seagulls, boat motors, shouting, gusts hitting the microphone, loop seam, level jump, obvious periodic events, fade-in, fade-out`

### SFX-005 · 栈桥系泊声

`pier_mooring_01.mp3`

**P0** · loop 循环 · sampled 采样 · M 96 kb/s · 14 秒 × 1 变体 · **168 kB**

**需新增触发点**　`atmosphere.js:updateSpatial()` 结合 `crossing.js:inPort()`、`offsetX`、`offsetZ` 和 `portSurface.js:pierCentres` 求最近桥段。现无系泊声。

**区域与时段**　港口码头全天，清晨更清晰。**淡入 / 淡出**　0.8 秒 / 1.2 秒。**叠加**　叠 004，每次仅一处，离最近桥段 8–12 m 退出。夜间降 3 dB，咬钩让位。

```text
One small fishing boat tugging gently on a damp mooring rope beside a concrete pier, heard from 3 meters away. Soft rope fibers stretching, occasional muted rubber fender rub and hollow hull ticks. Quiet working harbor, patient and weathered, isolated mono detail. Seamless loop, matched start and end levels and texture, no fades or obvious periodic events. No music, voices or intelligible dialogue.
```

Negative · `music, copyrighted melodies, recognizable tunes, singing, voices, intelligible speech, dialogue, crowd chatter, heavy chain crashes, engine, ship horn, obvious rhythm, large waves, birds, crowd, loop seam, level jump, obvious periodic events, fade-in, fade-out`

### SFX-006 · 港口远处海鸥

`gull_01.mp3`

**P1** · one-shot 单次 · sampled 采样 · M 56 kb/s · 1.6 秒 × 1 变体 · **11.2 kB**

**需新增触发点**　`main.js:view()` 调 `showHarbor(inPort(player.x),…)`。在 `atmosphere.js:updateSpatial()` 结合 `sky.hour`、`shore` 和遮蔽标志调度，间隔 22–55 秒，咬钩时跳过。

**区域与时段**　港口清晨、白天 06:00–16:00，户外近水。**淡入 / 淡出**　10 ms / 150 ms。**叠加**　在 004、005 上偶发。浓雾、大雨和咬钩期间停发，不作全区循环。

```text
One distant gull gives a single short, airy, slightly raspy call above a sheltered harbor, 25 meters away across open water. A calm bright morning, natural airy decay, isolated mono call with quiet background. One shot, clean natural tail. No music, voices or intelligible dialogue.
```

Negative · `music, copyrighted melodies, recognizable tunes, singing, voices, intelligible speech, dialogue, crowd chatter, flock, repeated calls, piercing close screech, cartoon bird, surf bed, wind rumble`

## 摊位与脚步

### SFX-007 · 炒锅与铁板

`wok_01.mp3`

**P0** · loop 循环 · hybrid 混合 · M 96 kb/s · 8 秒 × 1 变体 · **96 kB**

**现有发声点，需新增分层条件**　替换 `atmosphere.js:setupSpatial()` → `updateSpatial()` 最近三摊的带通声。按 `world.stalls` 的名称与 `s.closed` 细分铁板豆腐、铁板鱿鱼等营业热摊。

**区域与时段**　近距铁板或煎炒摊，实际营业时。**淡入 / 淡出**　0.15 秒 / 0.3 秒。**叠加**　与 008 按摊互斥，共用最近三槽。靠近从主街底声中浮现，15–20 m 退净。

```text
Hot oil and moist vegetables sizzling in a thin steel wok at an open street stall, 0.6 meter from the rim. Fine rapid wet crackles, a soft steamy hiss and tiny changes as food shifts. Appetizing and energetic, close dry mono, steady heat. Seamless loop, matched start and end levels and texture, no fades or obvious periodic events. No music, voices or intelligible dialogue.
```

Negative · `music, copyrighted melodies, recognizable tunes, singing, voices, intelligible speech, dialogue, crowd chatter, metal utensil bangs, chopping, open flames, running water, crowd, harsh white noise, loop seam, level jump, obvious periodic events, fade-in, fade-out`

### SFX-008 · 炭火烧烤

`grill_01.mp3`

**P0** · loop 循环 · hybrid 混合 · M 96 kb/s · 10 秒 × 1 变体 · **120 kB**

**现有发声点，需新增分层条件**　在 `atmosphere.js:updateSpatial()` 原热食摊槽位中按营业摊名细分。丰城烧烤、绝味烤串等优先，排除冰粉、面包，铁板鱿鱼归 007。

**区域与时段**　炭烤摊近场，实际营业时。**淡入 / 淡出**　0.15 秒 / 0.3 秒。**叠加**　与 007 分摊，压在 010 下，关摊或超过 20 m 退出。

```text
Skewers slowly grilling above glowing charcoal at a street stall, heard from 0.8 meter. Dry low ember crackles with irregular short bright fat pops and a restrained bed of heat. Cozy and appetizing, close natural mono, stable fire. Seamless loop, matched start and end levels and texture, no fades or obvious periodic events. No music, voices or intelligible dialogue.
```

Negative · `music, copyrighted melodies, recognizable tunes, singing, voices, intelligible speech, dialogue, crowd chatter, wet boiling, wok steam, roaring bonfire, explosive sparks, metal clanks, rain, loop seam, level jump, obvious periodic events, fade-in, fade-out`

### SFX-009 · 砧板剁肉

`cleaver_01.mp3`、`cleaver_02.mp3`

**P1** · one-shot 单次 · sampled 采样 · M 56 kb/s · 1 秒 × 2 变体 · **14 kB**

**需新增触发点**　`social.js:buy(s,g)` 成功写 `seller.served=state.time` 后，或 `ecology.js:BrowseStallState.execute()` 首次到摊写 `cook.served` 时，限老北京烤鸭、丰城烤鸭、天天卤味等营业熟食摊。现无刀落事件。

**区域与时段**　指定熟食摊 8 m 内，营业期。**淡入 / 淡出**　3 ms / 80 ms。**叠加**　全摊共用 6 秒冷却。避开感谢台词与 010，仍在店旁才响，超时丢弃。

```text
Two quick uneven cleaver cuts through cooked roast duck onto a thick wooden chopping block, recorded at 0.7 meter in an open food stall. A light crisp skin cut then a short woody knock, brisk matter-of-fact kitchen work, dry mono. One shot, clean natural tail. No music, voices or intelligible dialogue.
```

Negative · `music, copyrighted melodies, recognizable tunes, singing, voices, intelligible speech, dialogue, crowd chatter, gore, wet squelch, metal blade ring, prolonged chopping, chopping vegetables, plate crash`

### SFX-010 · 摊主中文吆喝

`vendor_01.mp3`、`vendor_02.mp3`、`vendor_03.mp3`

**P0** · one-shot 单次 · sampled 采样 · M 96 kb/s · 1.6 秒 × 3 变体 · **57.6 kB**

**需新增触发点**　`ecology.js:BrowseStallState.execute()` 中 `!a.arrived` 转到摊、摊主可接待且写入 `cook.served` 才抽一次，20%，全街冷却 12 秒。`social.js:say()` 有前景台词时让路。

**区域与时段**　有在勤摊主的营业摊，6 m 内可辨，12–18 m 退出。**淡入 / 淡出**　15 ms / 100 ms。**叠加**　近处干声，远处低通仅留中文语势。与 009 错开，前景台词开始就让路。

中文 TTS / 方言配音采样 · `reference_voice` = `ref_voice_hawking_01.wav`。中文原文（新增叫卖）「现做的，来一份喽！」方言注音提示「喽」lou 轻声略上扬，「现做的」一气带过。三版同句换嗓音，单录清楚，远处只留听不清词的中文语势。

```text
Mandarin Chinese speech, one adult street vendor at a Jiangxi food stall. Warm projecting call, slight local market cadence, quick pickup and a gently lifted ending. Dry mono microphone 0.5 meter away, clean isolated voice for distance filtering. Speak the supplied Chinese line once, without singing or added words. No English, music or background noise.
```

朗读文本

```text
现做的，来一份喽！
```

Negative · `music, copyrighted melodies, recognizable tunes, singing, English speech, non-Mandarin voices, English words, code switching, exaggerated accent, repeated call, extra prices, chanting, megaphone, other speakers, street bed`

### SFX-011 · 主角硬地脚步

`sneaker_01.mp3`、`sneaker_02.mp3`、`sneaker_03.mp3`、`sneaker_04.mp3`、`sneaker_05.mp3`

**P0** · one-shot 单次 · sampled 采样 · M 96 kb/s · 0.35 秒 × 5 变体 · **21 kB**

**现有发声点**　替换 `main.js` 的 `update()` 中 `!jump` 且 `Math.floor(phase/PI)!==step` 的噪声。每跨一步选一条，跑步由现有步态定时。

**区域与时段**　主角步行，硬地全天。**淡入 / 淡出**　2 ms / 25 ms。**叠加**　与 041 按湿度混合，保留原步态节拍。

```text
One single rubber sneaker footfall on worn concrete paving in a pedestrian lane, microphone 0.5 meter from the shoe. A rounded heel contact and short gritty sole roll in one step. Grounded, casual and light, dry centered mono. One shot, clean natural tail. No music, voices or intelligible dialogue.
```

Negative · `music, copyrighted melodies, recognizable tunes, singing, voices, intelligible speech, dialogue, crowd chatter, second step, walking sequence, hard heels, heavy boots, splash, squeal, cloth flapping`

### SFX-012 · 人群近身脚步

`passerby_01.mp3`、`passerby_02.mp3`、`passerby_03.mp3`、`passerby_04.mp3`

**P0** · one-shot 单次 · sampled 采样 · M 96 kb/s · 0.4 秒 × 4 变体 · **19.2 kB**

**需新增触发点**　在 `crowd.js:advanceCrowd()` 的 `p.phase+=phaseDelta(...)` 前后比较半周期。`gait.js:phaseDelta()` 驱动步态，限确在走动、未离岗的近处行人。

**区域与时段**　主街附近在岗步行者，全天随作息。**淡入 / 淡出**　2 ms / 35 ms。**叠加**　只取最近两人，5–7 m 退净，湿路共用 041。不可把每个远人都渲染成独立脚步。

```text
One soft passerby shoe scuff and weight transfer on smooth paving, about 2 meters to the side in an open market lane. Thin casual sole with a tiny sand grain scrape, unobtrusive and relaxed, isolated mono footfall. One shot, clean natural tail. No music, voices or intelligible dialogue.
```

Negative · `music, copyrighted melodies, recognizable tunes, singing, voices, intelligible speech, dialogue, crowd chatter, multiple people in the clip, marching, repeated steps, close bass thump, running, luggage wheels, chatter`

## 天气

### SFX-013 · 雨打棚顶

`roof_rain_01.mp3`

**P0** · loop 循环 · hybrid 混合 · S 128 kb/s · 14 秒 × 1 变体 · **224 kB**

**需新增触发点**　`main.js:view()` 已把 `uniforms.rain.value` 与 `weather.js:sheltered(player)` 传给 `atmosphere.js:updateSpatial()`。棚顶采样只在 `rainLevel>0.02` 且 `covered` 时进入。

**区域与时段**　街边檐下、店内和五仓，微雨或大雨。**淡入 / 淡出**　各 0.25 秒。**叠加**　与 043 随遮蔽交叉，叠 029 或 039。室内露天雨只留低通远声。

```text
Steady moderate rain tapping a thin corrugated canopy about 2 meters overhead, heard from underneath an outdoor arcade. Uneven fine ticks and a soft hollow roof patter, sheltered and comforting, natural stereo spread, even rainfall throughout. Seamless loop, matched start and end levels and texture, no fades or obvious periodic events. No music, voices or intelligible dialogue.
```

Negative · `music, copyrighted melodies, recognizable tunes, singing, voices, intelligible speech, dialogue, crowd chatter, thunder, gutter torrent, hail, leaks, hard metal ringing, street voices, wind blasts, rain intensity sweep, loop seam, level jump, obvious periodic events, fade-in, fade-out`

### SFX-014 · 远雷

`thunder_01.mp3`

**P2** · one-shot 单次 · sampled 采样 · M 56 kb/s · 5 秒 × 1 变体 · **35 kB**

**需新增触发点**　`climate.js:createClimate()` 的 `advance()` 更新 `sky.rain`。在 `main.js:advanceSky()` 后按 `state.climate.mode==='rain'` 且 `sky.rain>0.85` 持续 12 秒后调度，间隔 45–90 秒。没有雷电事件。

**区域与时段**　户外大雨稳定段，昼夜均可。**淡入 / 淡出**　80 ms / 0.6 秒。**叠加**　叠在 043 或远海上。拟取 1–4 km 虚拟距离，低通 3.2→0.9 kHz、相对增益 −3→−12 dB，入屋再遮挡。无闪电同步要求。

```text
A single distant rolling thunder rumble several kilometers beyond a low coastal town. Soft rounded onset, two low clouds of sound merging into one natural fading tail, spacious yet restrained and safe, isolated mono far perspective. One shot, clean natural tail. No music, voices or intelligible dialogue.
```

Negative · `music, copyrighted melodies, recognizable tunes, singing, voices, intelligible speech, dialogue, crowd chatter, nearby lightning crack, explosions, cinematic bass drop, rain bed, roar, wind noise, sudden cutoff`

## 海钓

### SFX-015 · 抛竿放线

`cast_01.mp3`、`cast_02.mp3`、`cast_03.mp3`

**P0** · one-shot 单次 · hybrid 混合 · M 96 kb/s · 0.55 秒 × 3 变体 · **19.8 kB**

**现有发声点**　替换 `fishing.js` 的 `release(code)` 在蓄力来源匹配、`castLine()` 返回后的一次上扫噪声。随 `f.power` 调音色，`f.grade===2` 保留金星提示。

**区域与时段**　临水抛竿，全天。**淡入 / 淡出**　2 ms / 50 ms。**叠加**　保留金星音，和 016 分开。

```text
A single flexible fishing rod casts forward beside an open pier, recorded 0.5 meter from the hand. Quick airy rod swish followed by a fine thread of monofilament slipping through the guides, nimble and anticipatory, close dry mono. One shot, clean natural tail. No music, voices or intelligible dialogue.
```

Negative · `music, copyrighted melodies, recognizable tunes, singing, voices, intelligible speech, dialogue, crowd chatter, water impact, reel cranking, whip crack, sword, birds, ocean background, voice, multiple casts`

### SFX-016 · 浮漂入水

`float_in_01.mp3`、`float_in_02.mp3`、`float_in_03.mp3`

**P0** · one-shot 单次 · sampled 采样 · M 96 kb/s · 0.8 秒 × 3 变体 · **28.8 kB**

**现有发声点**　替换 `fishing.js` 的 `onPhase()` 首次进入 `wait` 的噪声。由 `anglingRules.js` 的 `tickLine()` 完成 `cast → wait`，在落点播，和抛竿分开。

**区域与时段**　沙滩、岸边或栈桥落点，全天。**淡入 / 淡出**　2 ms / 80 ms。**叠加**　叠 004，按浮漂落点定位，不替代 017。

```text
A tiny weighted fishing float lands once in calm harbor water 4 meters away. One compact hollow plip, a few fine droplets and a quick circular ripple settling. Light, precise, expectant, isolated mono splash outdoors. One shot, clean natural tail. No music, voices or intelligible dialogue.
```

Negative · `music, copyrighted melodies, recognizable tunes, singing, voices, intelligible speech, dialogue, crowd chatter, large rock, body dive, second splash, dripping sequence, birds, breaking waves, reel sound`

### SFX-017 · 真咬钩

`bite_01.mp3`、`bite_02.mp3`、`bite_03.mp3`

**P0** · one-shot 单次 · hybrid 混合 · M 96 kb/s · 0.45 秒 × 3 变体 · **16.2 kB**

**现有发声点**　替换 `fishing.js` 的 `onPhase()` 进入 `bite` 时的噪声，保留上行正弦提示。`nibble` 仍用轻下行音，提前提竿不播本条。

**区域与时段**　钓点水面，全天。**淡入 / 淡出**　2 ms / 50 ms。**叠加**　压低 004、005 和雨声，留原居中提示。

```text
A small fishing float is abruptly tugged under still water 3 meters away beside a pier. One tight sucking gulp and a tiny taut line tick with a crisp immediate attack. Urgent, distinct, clean mono detail in open air. One shot, clean natural tail. No music, voices or intelligible dialogue.
```

Negative · `music, copyrighted melodies, recognizable tunes, singing, voices, intelligible speech, dialogue, crowd chatter, gentle landing plop, repeated bites, large splash, alarm beep, bell, sonar, birds, sea bed`

### SFX-018 · 收线与拉力

`reel_01.mp3`

**P0** · loop 循环 · hybrid 混合 · M 96 kb/s · 4 秒 × 1 变体 · **48 kB**

**现有发声点**　替换 `fishing.js` 的 `advance()` 中 `f.phase==='reel' && f.holding` 时约 9 Hz 的短噪声。采样只供机械底层，`anglingRules.js` 的 `reelStep()` 已更新 `f.tension`、`f.strain`，另用代码表现绷紧。

**区域与时段**　钓点近手，进入收线后。**淡入 / 淡出**　20 ms / 50 ms。**叠加**　叠代码绷线声，松手收机械层，退钓清两层。

```text
Small spinning fishing reel turning at a constant moderate speed on a quiet pier, microphone 0.25 meter from the handle. Fine gears meshing, soft bearing whirr and evenly spaced restrained ratchet teeth. Focused, tactile, dry mono, constant torque. Seamless loop, matched start and end levels and texture, no fades or obvious periodic events. No music, voices or intelligible dialogue.
```

Negative · `music, copyrighted melodies, recognizable tunes, singing, voices, intelligible speech, dialogue, crowd chatter, start or stop click, automatic acceleration, pitch sweep, loud drag scream, motor engine, water, loop seam, level jump, obvious periodic events, fade-in, fade-out`

### SFX-019 · 上鱼出水

`land_fish_01.mp3`、`land_fish_02.mp3`、`land_fish_03.mp3`

**P0** · one-shot 单次 · hybrid 混合 · M 96 kb/s · 1.25 秒 × 3 变体 · **45 kB**

**现有发声点**　在 `fishing.js` 的 `onPhase()` 进入 `caught` 时加入出水声，保留并压低原成功上行音。只在本次上鱼播一次，卖鱼和刷新图鉴不重播。

**区域与时段**　钓点出水，全天。**淡入 / 淡出**　3 ms / 100 ms。**叠加**　退掉 018，保留弱成功音。

```text
One medium fish lifted clear of harbor water beside a pier, about 1 meter away. A compact wet flutter, one lively tail flick and a short spray of fine falling droplets. Satisfying, bright and natural, close mono detail. One shot, clean natural tail. No music, voices or intelligible dialogue.
```

Negative · `music, copyrighted melodies, recognizable tunes, singing, voices, intelligible speech, dialogue, crowd chatter, long thrashing, impact on deck, slapping meat, cheers, reward chime, repeated splashes, breaking surf`

## 载具与滑板

### SFX-020 · 电动车轮毂

`scooter_01.mp3`

**P0** · loop 循环 · hybrid 混合 · M 96 kb/s · 7 秒 × 1 变体 · **84 kB**

**现有发声点，需新增分层条件**　现有 `main.js` 的 `view()` → `atmosphere.js` 的 `motor(speed,riding)`。拟以 `state.ride` 存在且 `!v.car && !v.skate` 分流。`world.js` 的 `drive()` 提供速度，保留代码转速层。

**区域与时段**　玩家骑电动车，全天。**淡入 / 淡出**　0.15 秒 / 0.2 秒。**叠加**　叠合成转速，借来的同车排除 040。

```text
An electric scooter hub motor and a narrow rubber tire rolling at a steady low cruising speed on smooth asphalt, recorded 0.7 meter from the rear wheel on a quiet street. Light bearing texture and fine tread hiss, agile and understated, dry mono. Seamless loop, matched start and end levels and texture, no fades or obvious periodic events. No music, voices or intelligible dialogue.
```

Negative · `music, copyrighted melodies, recognizable tunes, singing, voices, intelligible speech, dialogue, crowd chatter, gasoline engine, loud electric whine, horn, gear shift, acceleration, deceleration, pass-by Doppler, wind buffeting, loop seam, level jump, obvious periodic events, fade-in, fade-out`

### SFX-021 · 汽车胎噪与车身

`car_01.mp3`

**P0** · loop 循环 · hybrid 混合 · M 96 kb/s · 8 秒 × 1 变体 · **96 kB**

**现有发声点，需新增分层条件**　现有 `world.js` 的 `drive()` → `main.js` 的 `view()`，拟按 `v.car` 叠匀速滚动层。`car.js` 的 `carProfile()` 仅供车型参考，音高仍由 `atmosphere.js` 的 `motor()` 跟速。

**区域与时段**　玩家驾驶汽车，全天。**淡入 / 淡出**　0.15 秒 / 0.2 秒。**叠加**　按车型变速滤波，湿路提胎噪细节，车笛另算。

```text
A compact passenger car cruising steadily on fine city asphalt, close perspective 1 meter from a rear wheel arch. Wide tire contact noise and low restrained body-panel vibration, composed and weighty, isolated mono texture on an empty road. Seamless loop, matched start and end levels and texture, no fades or obvious periodic events. No music, voices or intelligible dialogue.
```

Negative · `music, copyrighted melodies, recognizable tunes, singing, voices, intelligible speech, dialogue, crowd chatter, revving, fuel combustion, gear changes, aggressive exhaust, acceleration, horn, siren, pass-by Doppler, bumps, loop seam, level jump, obvious periodic events, fade-in, fade-out`

### SFX-022 · 滑板轮滚动

`skate_roll_01.mp3`

**P0** · loop 循环 · hybrid 混合 · M 96 kb/s · 6 秒 × 1 变体 · **72 kB**

**需新增触发点**　`skate.js:drive()` 更新 `v.speed`、`v.lift`、`v.vy`，`main.js:view()` 已分出 `skate`。接地且速度大于 0.3 时播，腾空、停板或 `hide()` 时收掉。

**区域与时段**　硬地接地滑行，全天。**淡入 / 淡出**　60 ms / 80 ms。**叠加**　腾空消失，起落由 023 点出。

```text
Four small hard polyurethane skateboard wheels rolling evenly on fine grained concrete, recorded 0.4 meter above a quiet plaza. Close textured granular buzz and slight loose truck vibration, breezy and playful, steady speed, dry mono. Seamless loop, matched start and end levels and texture, no fades or obvious periodic events. No music, voices or intelligible dialogue.
```

Negative · `music, copyrighted melodies, recognizable tunes, singing, voices, intelligible speech, dialogue, crowd chatter, push foot, ollie, joint knocks, tricks, stop, pitch ramp, motor, crowd, wind blasts, loop seam, level jump, obvious periodic events, fade-in, fade-out`

### SFX-023 · 板尾触地与落板

`deck_01.mp3`、`deck_02.mp3`

**P1** · one-shot 单次 · sampled 采样 · M 96 kb/s · 0.4 秒 × 2 变体 · **9.6 kB**

**现有发声点**　替换 `skate.js` 的 `pop()` 成功起跳及 `drive()` 空中分支 `v.lift<=0`。同组单响，起跳短亮、落板偏低。`main.js` 的 `toggleBoard()` 保持原声。

**区域与时段**　滑板近场，全天。**淡入 / 淡出**　2 ms / 45 ms。**叠加**　在 022 停启边缘播放，取收板沿用原声。

```text
One short maple skateboard deck slap against concrete and an almost simultaneous wheel clack, recorded from 0.6 meter in a quiet plaza. Dry woody snap with a little truck rattle, quick and playful, isolated mono transient. One shot, clean natural tail. No music, voices or intelligible dialogue.
```

Negative · `music, copyrighted melodies, recognizable tunes, singing, voices, intelligible speech, dialogue, crowd chatter, full trick sequence, separate launch and landing, rolling run-up, long scrape, broken wood`

### SFX-024 · 载具碰硬障碍

`barrier_01.mp3`、`barrier_02.mp3`、`barrier_03.mp3`

**P0** · one-shot 单次 · hybrid 混合 · M 96 kb/s · 0.7 秒 × 3 变体 · **25.2 kB**

**现有发声点**　替换 `main.js` 的 `update()` 中 `world.drive()` 或 `board.drive()` 返回 `impact>2.3` 的噪声，留少量低频。`contacts.js` 的 `drive()` 处理碰人，不能重复触发本条。

**区域与时段**　车或板撞障碍，全天。**淡入 / 淡出**　2 ms / 60 ms。**叠加**　搭配短低频，180 ms 内同一障碍只响一次。

```text
One rubber bumper and rigid panel knock against a low concrete curb on an empty city street, about 1 meter away. Compact dull thud, short dry plastic rattle, surprising but minor and controlled, isolated mono. One shot, clean natural tail. No music, voices or intelligible dialogue.
```

Negative · `music, copyrighted melodies, recognizable tunes, singing, voices, intelligible speech, dialogue, crowd chatter, car crash sequence, glass shattering, tire skid, metal destruction, bodily impact, scream, siren`

## 纠纷、巡逻与开枪

### SFX-025 · 挤撞与推搡

`bump_01.mp3`、`bump_02.mp3`、`bump_03.mp3`、`bump_04.mp3`

**P0** · one-shot 单次 · sampled 采样 · M 96 kb/s · 0.4 秒 × 4 变体 · **19.2 kB**

**需新增触发点**　`contacts.js:begin()` 非 `traffic` 分支和 `escalate()` 的 `warn → shove` 各播一次衣料声。避开多次执行的 `solve()`。

**区域与时段**　玩家身边的挤撞，全天。**淡入 / 淡出**　3 ms / 55 ms。**叠加**　给 026 和 045 留出中频，与载具撞障碍分离。

```text
One shoulder bump between two people in light cotton jackets on an open pedestrian street, 0.7 meter away. Brief cloth brush, muted padded thump and tiny shuffle, awkward and restrained, isolated dry mono. One shot, clean natural tail. No music, voices or intelligible dialogue.
```

Negative · `music, copyrighted melodies, recognizable tunes, singing, voices, intelligible speech, dialogue, crowd chatter, fight punches, wet impact, bone sounds, voiced grunt, shouting, repeated scuffle, ambient crowd`

### SFX-026 · 围观者的中文惊叹

`onlookers_01.mp3`、`onlookers_02.mp3`

**P0** · one-shot 单次 · sampled 采样 · M 96 kb/s · 1.6 秒 × 2 变体 · **38.4 kB**

**需新增触发点**　`contacts.js:begin()` 建立 `state.dispute` 后，仅在 `watch.length>0` 时从人群中心播一次。`finish()` 取消余音。`advance()` 的 `watch[0]` 劝解文字不重复触发。

**区域与时段**　纠纷现场实际围观者，全天。**淡入 / 淡出**　20 ms / 150 ms。**叠加**　在 025 后混入。045、046 或 047 发声时让路，围观者散去即退。

中文 TTS / 方言配音采样 · `reference_voice` = `ref_voice_surprise_01.wav`。中文原文（新增群体反应）甲「哎？」乙「哎呀……」。方言注音提示「哎」éi 短促上挑，「呀」ya 轻收。每人分轨，错开 100–180 ms，合成两版，避免冒出清楚的整句。

```text
Mandarin Chinese speech, two adults reacting to a small street dispute in Jiangxi. Short overlapping exclamations and a breath, concerned but restrained, heard from 4 meters in an open lane. Soft mono group detail, no individual sentence stands out. Use only the supplied interjections. No English, music or crowd bed.
```

朗读文本

```text
哎？
哎呀……
```

Negative · `music, copyrighted melodies, recognizable tunes, singing, English speech, non-Mandarin voices, English crowd, extra words, full sentences, protagonist voice, exaggerated dialect, laughter, screams, chanting, siren`

### SFX-027 · 巡逻警示短哨

`whistle_01.mp3`、`whistle_02.mp3`

**P0** · one-shot 单次 · hybrid 混合 · M 96 kb/s · 0.8 秒 × 2 变体 · **19.2 kB**

**现有发声点**　替换 `patrol.js` 的 `addHeat()` 中 `state.heat>prev` 的 `noteAt()`，保留弱提示音。`reactions.js` 的 `next()` 完成 `call_police` 只加 9 分，未升星不吹。

**区域与时段**　升星时的玩家位置，全天。**淡入 / 淡出**　3 ms / 80 ms。**叠加**　仅哨声，无台词。低电平保留原正弦，不替代 046 或车载警笛。

```text
One short peal from a small metal pedestrian patrol whistle heard about 6 meters down an open shopping street. Slight pea flutter, a firm clean onset and a tiny alley reflection. Authoritative, alert, controlled high end, isolated mono. One shot, clean natural tail. No music, voices or intelligible dialogue.
```

Negative · `music, copyrighted melodies, recognizable tunes, singing, voices, intelligible speech, dialogue, crowd chatter, police car siren, sports crowd, shrill sustained squeal, repeated blasts, voice commands, radio chatter`

### SFX-028 · 常规枪械单发

`shot_01.mp3`、`shot_02.mp3`、`shot_03.mp3`、`shot_04.mp3`

**P0** · one-shot 单次 · hybrid 混合 · M 96 kb/s · 0.55 秒 × 4 变体 · **26.4 kB**

**现有发声点**　在 `action.js` 的 `attack()` 常规分支、`Math.min(gun,3)` 之前区分 `gun` 1–4，采样替换枪响的噪声层，叠 `atmosphere.js` 的 `shot()` 低频轮廓。0 徒手、5 脉冲和 6 震荡不播。

**区域与时段**　角色开火，全天。**淡入 / 淡出**　1 ms / 45 ms。**叠加**　最多三发保留尾音，不把目击者反应烘进枪响。

```text
A single gunshot from a compact firearm heard from 2 meters away on an otherwise empty open city street. A short dry crack, solid brief body and one subdued facade reflection. Startling yet controlled for a game, clean mono transient with headroom. One shot, clean natural tail. No music, voices or intelligible dialogue.
```

Negative · `music, copyrighted melodies, recognizable tunes, singing, voices, intelligible speech, dialogue, crowd chatter, burst, second shot, ricochet, bullet impact, shell drop, screams, explosion, cinematic sub boom, clipping, long reverb`

## 住宅与 UI

### SFX-029 · 五号仓室内

`home_01.mp3`

**P0** · loop 循环 · hybrid 混合 · S 128 kb/s · 14 秒 × 1 变体 · **224 kB**

**需新增触发点**　`residence.js:prompt()` 只提供交互提示。拟在 `main.js:view()` 用 `portGround.js:homeBay`、`residence.js` 的 `homeX/homeZ` 及 `weather.js:sheltered()` 独立判断。睡眠、读档也能进入。

**区域与时段**　五号仓住宅全天，夜间主导。**淡入 / 淡出**　各 0.6 秒。**叠加**　与 039 互斥。外港声降 8 dB 并低通到 1.8 kHz，棚雨 013 单算。清晨开亮滤波。

```text
Inside a small converted harbor warehouse apartment, listening from a sofa 3 meters from the wall. Soft room air, barely audible low appliance ventilation and faint air moving past a distant doorway. Intimate, calm and lived-in, narrow natural stereo, even room tone. Seamless loop, matched start and end levels and texture, no fades or obvious periodic events. No music, voices or intelligible dialogue.
```

Negative · `music, copyrighted melodies, recognizable tunes, singing, voices, intelligible speech, dialogue, crowd chatter, TV audio, ticking clock, recognizable people, audible melody, door slam, continuous hum on one pitch, surf, rain, loop seam, level jump, obvious periodic events, fade-in, fade-out`

### SFX-030 · 坐下入睡

`bedding_01.mp3`

**P1** · one-shot 单次 · sampled 采样 · M 56 kb/s · 1.8 秒 × 1 变体 · **12.6 kB**

**需新增触发点**　`residence.js:use()` 进入 `case 'bed'` 后，`tick()` 中 `nightFrame()` 的 `sit` 首次大于零时播一次。`bedside()` 也用于读档，不能触发入睡。

**区域与时段**　五号仓入睡动作，任意时段。**淡入 / 淡出**　15 ms / 150 ms。**叠加**　叠 029，随睡眠黑场收淡，早晨读档不响。

```text
A cotton quilt rustles as someone settles onto a mattress, recorded 0.6 meter away in a quiet small bedroom. One gentle fabric slide, subtle mattress compression and a soft settling tail, safe and restful, close dry mono. One shot, clean natural tail. No music, voices or intelligible dialogue.
```

Negative · `music, copyrighted melodies, recognizable tunes, singing, voices, intelligible speech, dialogue, crowd chatter, breathing, snoring, voice, squeaky springs, alarm clock, footsteps, birds, fade to music`

### SFX-031 · UI 确认触感

`ui_press_01.mp3`、`ui_press_02.mp3`

**P1** · one-shot 单次 · hybrid 混合 · M 96 kb/s · 0.2 秒 × 2 变体 · **4.8 kB**

**现有发声点**　在 `social.js` 的 `buy()` 成功、`use()` 原提示分支及 `fishing.js` 的 `sell()` 非空结算处加触感，保留各自音高。主菜单静音时卖鱼不补播。

**区域与时段**　交易、背包或卖鱼，全天。**淡入 / 淡出**　1 ms / 20 ms。**叠加**　留原确认音，静音菜单不播。

```text
One very short tactile button click from a small wooden counter device, heard straight ahead at 0.2 meter in a dry quiet room. A rounded tap with a tiny crisp edge, subtle, reassuring, centered mono. One shot, clean natural tail. No music, voices or intelligible dialogue.
```

Negative · `music, copyrighted melodies, recognizable tunes, singing, voices, intelligible speech, dialogue, crowd chatter, keyboard sequence, double click, metallic ring, coin jingle, digital beep, speech, room tail`

## 四款小游戏

### SFX-032 · 炭火五子棋落子

`stone_01.mp3`、`stone_02.mp3`

**P1** · one-shot 单次 · sampled 采样 · M 96 kb/s · 0.3 秒 × 2 变体 · **7.2 kB**

**现有发声点**　替换 `arcade.js` 的 `stone(i)` 中 `place()` 成功后的 `feedback()`。含 `frame()` 中对手 `reply()` 落子，预览与非法位置静音。

**区域与时段**　炭火五子棋局内。**淡入 / 淡出**　1 ms / 25 ms。**叠加**　只换落子声，结算保留。

```text
One smooth glass Go stone placed firmly on a thin wooden board, tabletop perspective 0.35 meter away in a quiet sheltered stall. Crisp rounded contact and a very short woody resonance, deliberate and satisfying, dry mono. One shot, clean natural tail. No music, voices or intelligible dialogue.
```

Negative · `music, copyrighted melodies, recognizable tunes, singing, voices, intelligible speech, dialogue, crowd chatter, dice rolling, multiple stones, tile shuffle, high bell, victory sound, nearby diners`

### SFX-033 · 底片配对翻牌

`flip_01.mp3`、`flip_02.mp3`

**P1** · one-shot 单次 · sampled 采样 · M 96 kb/s · 0.35 秒 × 2 变体 · **8.4 kB**

**现有发声点**　替换 `arcade.js` 的 `select(i)` 中 `id==='linwan'` 经合法性检查后 `flip(g,i)` 旁的 `feedback()`。两张失配后 `frame()` 自动合回不再响。

**区域与时段**　底片配对局内。**淡入 / 淡出**　2 ms / 35 ms。**叠加**　只换主动翻牌声，结算保留。

```text
One stiff glossy photo card flipped face up by a fingertip on a tabletop, 0.25 meter away in a quiet indoor booth. Soft quick flex and one tiny paper edge tap, light and curious, clean dry mono. One shot, clean natural tail. No music, voices or intelligible dialogue.
```

Negative · `music, copyrighted melodies, recognizable tunes, singing, voices, intelligible speech, dialogue, crowd chatter, deck shuffle, repeated flips, camera shutter, page tearing, plastic snap, success chime`

### SFX-034 · 广场鼓点敲击

`drum_01.mp3`、`drum_02.mp3`、`drum_03.mp3`

**P0** · one-shot 单次 · hybrid 混合 · M 96 kb/s · 0.45 秒 × 3 变体 · **16.2 kB**

**现有发声点**　替换 `arcade.js` 的 `strike()` 里 `beat(g,elapsed,true)` 后的三角波起音，保留弱鼓身。有效游戏中的每次敲击即时反馈，`frame()` 判漏拍时不播。

**区域与时段**　广场鼓点局内。**淡入 / 淡出**　1 ms / 40 ms。**叠加**　保留原鼓身，压低世界声，停周叔和可选 BGM。

```text
One isolated stick strike on a small taut wooden barrel drum with a hide head, recorded 0.5 meter away in a quiet open plaza. Fast clear attack and short warm damped body, punchy and encouraging, dry close mono, instant onset. One shot, clean natural tail. No music, voices or intelligible dialogue.
```

Negative · `music, copyrighted melodies, recognizable tunes, singing, voices, intelligible speech, dialogue, crowd chatter, beat pattern, drum roll, backing track, cymbal, second hit, count-in, crowd, long bass tail`

### SFX-035 · 沙滩寻贝挖沙

`dig_01.mp3`、`dig_02.mp3`

**P1** · one-shot 单次 · sampled 采样 · M 96 kb/s · 0.6 秒 × 2 变体 · **14.4 kB**

**现有发声点**　替换 `arcade.js` 的 `select(i)` 中 `id==='hai'` 且 `possible(g,i)` 通过后 `dig(g,i)` 旁的 `feedback()`。命中彩贝另走 `done()`。

**区域与时段**　沙滩寻贝局内。**淡入 / 淡出**　2 ms / 50 ms。**叠加**　一铲一响，命中另走结算。

```text
One small hand shovel scoops slightly damp coarse sand on a quiet beach, 0.4 meter away. A short grainy scrape and a few grains falling back, playful and exploratory, isolated dry mono with no distant background. One shot, clean natural tail. No music, voices or intelligible dialogue.
```

Negative · `music, copyrighted melodies, recognizable tunes, singing, voices, intelligible speech, dialogue, crowd chatter, waves, wind, gulls, metal clang, repeated digging, reward chime`

## 清晨、林地、坡屋、仓库与车流

### SFX-036 · 建设路清晨开摊

`market_dawn_01.mp3`

**P1** · loop 循环 · hybrid 混合 · M 56 kb/s · 7 秒 × 1 变体 · **49 kB**

**需新增触发点**　在 `main.js:advanceSky()` 更新 `sky.hour` 和 `trade()` 后，由 `atmosphere.js:updateSpatial()` 取早餐摊开门比例。早鸟仅作远景，无现有鸟叫回调。

**区域与时段**　主街清晨 06:00–09:00。**淡入 / 淡出**　进出区各 2 秒，换时段各 6 秒。**叠加**　接 003，衔接 001。保留微弱早鸟与早餐摊，禁止叠 002 旺场。

环境人声 · 中文群杂采样或用户 Colab 内多轨中文 TTS。仅供私有混制的中文原文「早啊。」「来碗粉。」方言注音提示「早」zǎo 短起，「啊」a 轻收，混后不可懂。`reference_voice` = `ref_voice_chat_01.wav`。

```text
First light on a small food street in Jiangxi, China. Distant indistinct Mandarin Chinese speech only, two soft overlapping breakfast conversations 18 meters away, faint sparrow rustle and diffuse morning air. Fresh, sparse, unhurried mono background. No words can be understood. No English voices. Seamless loop, matched start and end levels and texture, no fades or obvious periodic events. No music or intelligible dialogue.
```

Negative · `music, copyrighted melodies, recognizable tunes, singing, English speech, non-Mandarin voices, English crowd, other languages, intelligible words, featured speakers, loud bird calls, fixed chirp pattern, vendor shout, shutters slamming, loop seam, level jump, obvious periodic events, fade-in, fade-out`

### SFX-037 · 沙滩林缘日间

`beach_grove_01.mp3`

**P1** · loop 循环 · hybrid 混合 · M 56 kb/s · 8 秒 × 1 变体 · **56 kB**

**需新增触发点**　在 `main.js:view()` → `atmosphere.js:updateSpatial()` 中按 `crossing.js:onCoast()`、`trail(x)`、`trees` 和 `seam` 计算林缘权重。`coast.js:surfaces()` 是地表参考。

**区域与时段**　沙滩林子，06:00–19:00。**淡入 / 淡出**　各 2 秒。**叠加**　林中叶声和鸟声主导，走向沙滩提升 004。入夜降掉日鸟，林缘借 038 轻虫声。

```text
Coastal grove beside a quiet sandy beach in southern China. Light sea breeze through leafy branches 4 meters away, diffuse tiny daytime bird chatter deep in the trees about 20 meters away. Fresh, easygoing mono nature texture with gentle irregular movement. Seamless loop, matched start and end levels and texture, no fades or obvious periodic events. No music, voices or intelligible dialogue.
```

Negative · `music, copyrighted melodies, recognizable tunes, singing, voices, intelligible speech, dialogue, crowd chatter, surf, gulls, people, footsteps, thunder, tonal wind, whistled tune, prominent solo bird, repeating bird call, loop seam, level jump, obvious periodic events, fade-in, fade-out`

### SFX-038 · 坡屋庭院晚虫

`hill_crickets_01.mp3`

**P1** · loop 循环 · hybrid 混合 · M 56 kb/s · 8 秒 × 1 变体 · **56 kB**

**需新增触发点**　`portGround.js:portHeight()` 在港区局部 z 小于 −29 时考虑 `hillSteps.js:porch()`。拟在 `atmosphere.js:updateSpatial()` 读 `hillside` 与 `sky.night`，给屋前庭院增加晚虫声。

**区域与时段**　坡上住宅区黄昏后 16:00–次日 06:00。**淡入 / 淡出**　进出区各 2 秒，换时段各 6 秒。**叠加**　黄昏渐入，叠当地 042，深夜主导。沙滩林缘仅夜间低电平借用，雨大压低。

```text
A quiet hillside courtyard above a harbor in Jiangxi at night. Several soft insects in shrubs 6 to 15 meters away, a fine uneven field of tiny overlapping chirrs, restful, distant mono texture, no distinct pulse or lead call. Seamless loop, matched start and end levels and texture, no fades or obvious periodic events. No music, voices or intelligible dialogue.
```

Negative · `music, copyrighted melodies, recognizable tunes, singing, voices, intelligible speech, dialogue, crowd chatter, individual loud cricket, periodic chirps, electronic buzz, human voices, birds, road traffic, waves, loop seam, level jump, obvious periodic events, fade-in, fade-out`

### SFX-039 · 一至四号仓室内

`warehouse_01.mp3`

**P0** · loop 循环 · hybrid 混合 · M 96 kb/s · 10 秒 × 1 变体 · **120 kB**

**需新增触发点**　`portGround.js` 的 `sheds` 前四个建筑用世界偏移还原。`main.js:view()` 中叠加 `weather.js:sheltered()` 和仓体范围判断，显式排除 `homeBay`。

**区域与时段**　一至四号仓，全天。**淡入 / 淡出**　各 0.6 秒。**叠加**　入仓压低室外港声，雨时叠 013。五号仓只开 029，不能同响。

```text
Inside a mostly empty harbor storage shed. Very soft air passing a large open doorway 5 meters away, slight diffuse sheet metal resonance, cool spacious concrete reflections, quiet utilitarian mono interior air, no distinct activity. Seamless loop, matched start and end levels and texture, no fades or obvious periodic events. No music, voices or intelligible dialogue.
```

Negative · `music, copyrighted melodies, recognizable tunes, singing, voices, intelligible speech, dialogue, crowd chatter, residential appliances, talking, latches, impacts, forklift, footsteps, surf, humming pitch, rain, loop seam, level jump, obvious periodic events, fade-in, fade-out`

### SFX-040 · 建设路外送车流

`courier_01.mp3`

**P1** · loop 循环 · hybrid 混合 · M 56 kb/s · 4 秒 × 1 变体 · **28 kB**

**需新增触发点**　`world.js:pedestrians()` 调内部 `traffic()`。在 `atmosphere.js:updateSpatial()` 读 `world.couriers`，用 `bike.x/z` 实际位移求速。排除 `borrowed`、停等、受阻和 `state.ride`，不假设存在汽车流。

**区域与时段**　建设路车道和骑手经过的弯道，有真实运动时。**淡入 / 淡出**　0.18 秒 / 0.35 秒。**叠加**　最近两车独立移动，8–16 m 退出。叠主街或路边底声，行人和摊位之间穿行，避免与 020 双响。

```text
A delivery e-bike rolling beside a pedestrian street, fixed microphone 2 meters from the moving wheel. Quiet thin tire hiss, a faint irregular cargo rack vibration and restrained electric hub texture. Purposeful, everyday mono detail at constant speed, no change of perspective. Seamless loop, matched start and end levels and texture, no fades or obvious periodic events. No music, voices or intelligible dialogue.
```

Negative · `music, copyrighted melodies, recognizable tunes, singing, voices, intelligible speech, dialogue, crowd chatter, baked pass-by, Doppler effect, speed ramp, brakes, horn, combustion engine, busy highway, music from shops, loop seam, level jump, obvious periodic events, fade-in, fade-out`

## 湿地、风与露天雨

### SFX-041 · 湿路脚步

`wet_step_01.mp3`、`wet_step_02.mp3`、`wet_step_03.mp3`、`wet_step_04.mp3`

**P0** · one-shot 单次 · hybrid 混合 · M 96 kb/s · 0.4 秒 × 4 变体 · **19.2 kB**

**需新增触发点**　沿用 `main.js:update()` 的着地半周期和 `crowd.js:advanceCrowd()` 拟增的 012 事件，读取 `climate.js:advance()` 更新的 `sky.wet`。仅暴露的硬路面使用，在干脚步上按湿度混入。

**区域与时段**　露天硬路面，全天随湿度。**淡入 / 淡出**　2 ms / 35 ms。**叠加**　与 011 或 012 同一步混合。雨停后随 wet 衰减，沙地、干燥室内不叠。

```text
One rubber shoe presses off damp stone paving on a quiet street just after rain. Very thin water film squeezes out in a close crisp wet tick, 0.4 meter away, natural restrained mono detail suitable to layer over a dry step. No music, voices or intelligible dialogue.
```

Negative · `music, copyrighted melodies, recognizable tunes, singing, voices, intelligible speech, dialogue, crowd chatter, deep puddle, standing water, multiple steps, continuous rain bed, storm, boots, large splash`

### SFX-042 · 坡屋檐风

`wind_eaves_01.mp3`

**P1** · loop 循环 · hybrid 混合 · M 56 kb/s · 7 秒 × 1 变体 · **49 kB**

**需新增触发点**　`hillSteps.js:terraces()` 给出住宅前墙与台阶局部坐标，`portGround.js` 导出 `hillside`。拟在 `atmosphere.js:updateSpatial()` 以最近屋檐和 `sky.clouds/rain` 调风感。无独立风速字段。

**区域与时段**　坡上住宅区室外，日间主导。**淡入 / 淡出**　各 2 秒。**叠加**　最近檐口定位，清晨轻风，黄昏退到 038 后方。与港口层交叉，进仓停用。

```text
Light irregular hillside breeze passing the tiled eaves of a quiet harbor home, heard from an outdoor stone stair 3 meters away. Soft air eddies at an uneven roof edge and a faint leaf rustle. Clear, calm mono air movement with no pitched whistle. Seamless loop, matched start and end levels and texture, no fades or obvious periodic events. No music, voices or intelligible dialogue.
```

Negative · `music, copyrighted melodies, recognizable tunes, singing, voices, intelligible speech, dialogue, crowd chatter, constant white noise, whistling, bells, wind chimes, storm howl, roof bangs, traffic, rain, loop seam, level jump, obvious periodic events, fade-in, fade-out`

### SFX-043 · 街面露天雨

`road_rain_01.mp3`

**P0** · loop 循环 · hybrid 混合 · S 128 kb/s · 16 秒 × 1 变体 · **256 kB**

**需新增触发点**　`city.js:setSkyUniforms()` 写 `uniforms.rain.value`，`main.js:view()` 传给 `atmosphere.js:updateSpatial()`。拟在露天硬地按雨量混入真实雨点。原滤波雨仅作局部动态补层。

**区域与时段**　街区、码头或坡道露天硬地，雨量大于 0.02。**淡入 / 淡出**　进出地面各 0.5 秒，过屋檐各 0.25 秒。**叠加**　与 013 互补，按雨量改变音量和滤波。湿脚步 041 独立触发，禁止铺进海面和卧室。

```text
Moderate rainfall landing on uneven paved stone along a Chinese pedestrian street. A broad stereo field of small scattered droplets 1 to 6 meters away, soft granular patter with dark wet reflections, immersive and calm, steady intensity, no isolated hits. Seamless loop, matched start and end levels and texture, no fades or obvious periodic events. No music, voices or intelligible dialogue.
```

Negative · `music, copyrighted melodies, recognizable tunes, singing, voices, intelligible speech, dialogue, crowd chatter, roof resonance, gutter, foreground splash, footsteps, thunder, wind buffeting, car pass, pure white noise, increasing rain, loop seam, level jump, obvious periodic events, fade-in, fade-out`

## NPC 中文对白与报警

### SFX-044 · 街坊日常招呼

`hello_zh_01.mp3`、`hello_zh_02.mp3`

**P0** · one-shot 单次 · sampled 采样 · M 96 kb/s · 1.8 秒 × 2 变体 · **43.2 kB**

**现有发声点**　`social.js:talk()` 普通非愤怒招呼走 `say(p,'hello')`。只在 `say()` 已选中 `lines.json` 的 `hello[3]` 时替换 `atmosphere.js:voice()` 对应片段。按角色固定分配两版，不改原字幕与索引。

**区域与时段**　普通街坊交谈，全天。**淡入 / 淡出**　10 ms / 80 ms。**叠加**　使用原前景台词通道，抑制摊声。原 MP3 与新版二选一。

中文 TTS / 方言配音采样 · `reference_voice` = `ref_voice_chat_01.wav`。中文原文（现有）「哟，这么巧啊。」方言注音提示「哟」yō 轻扬，「巧」qiǎo 稍重，「啊」a 自然落下。两版用不同基础声线。

```text
Mandarin Chinese speech, one adult neighbor recognizing a friend on a market street in Fengcheng, Jiangxi. Light local inflection, spontaneous friendly surprise, conversational pace. Dry isolated mono voice 0.4 meter from the microphone, for playback at arm's length. Say the supplied line once. No English, singing, music or street noise.
```

朗读文本

```text
哟，这么巧啊。
```

Negative · `music, copyrighted melodies, recognizable tunes, singing, English speech, non-Mandarin voices, English, extra words, repeated words, advertising delivery, exaggerated accent, crowd, room echo, radio hiss`

### SFX-045 · 推搡纠纷

`protest_zh_01.mp3`

**P1** · one-shot 单次 · sampled 采样 · M 56 kb/s · 2.4 秒 × 1 变体 · **16.8 kB**

**需新增触发点**　`contacts.js:escalate()` 从 `warn` 升为 `shove` 时，限 `line()` 的普通街坊末分支，排除巡逻员与豆豆。当前只有文字。

**区域与时段**　发生推搡的街坊面前，全天。**淡入 / 淡出**　10 ms / 80 ms。**叠加**　让 025 先响，压低 026。调解接管时让出语音。

中文 TTS / 方言配音采样 · `reference_voice` = `ref_voice_dispute_01.wav`。中文原文（现有气泡）「还推人？叫巡逻员来评评理！」方言注音提示「还」hái，问号停半拍，「评评理」píng ping lǐ，第二个「评」读轻。

```text
Mandarin Chinese speech, one adult local resident protesting a shove in a Jiangxi market lane. Firm, irritated but controlled, pause briefly at the question. Clear dry mono recording 0.5 meter away for a 2 meter encounter. Speak only the supplied line once. No English, singing, music or crowd noise.
```

朗读文本

```text
还推人？叫巡逻员来评评理！
```

Negative · `music, copyrighted melodies, recognizable tunes, singing, English speech, non-Mandarin voices, English, extra insults, additional speakers, screams, slap, megaphone, comedy caricature, overlapping words`

### SFX-046 · 目击者报警

`report_zh_01.mp3`

**P1** · one-shot 单次 · sampled 采样 · M 56 kb/s · 1.15 秒 × 1 变体 · **8.05 kB**

**需新增触发点**　`reactions.js:startle()` 选出 `caller` 且过 5 秒报告冷却，执行 `enter(caller,'call_police',1.18)` 时起声。`next()` 的加 9 分不重播。现无报警台词。

**区域与时段**　目击者位置，报警动作开始时。**淡入 / 淡出**　8 ms / 70 ms。**叠加**　报警人独播，优先于英文惊呼和围观。不触发升星短哨。

中文 TTS / 方言配音采样 · `reference_voice` = `ref_voice_surprise_01.wav`。中文原文（拟新增字幕）「喂，出事了！」方言注音提示接电话的「喂」wéi 短促，「了」le 轻收。音长不越过 1.18 秒动作。

```text
Mandarin Chinese speech, one concerned adult witness speaking briefly into a phone in a Jiangxi street. Urgent, low, steady voice with a slight local accent. Dry mono microphone 0.3 meter away for spatial playback at the caller. Deliver the supplied line once within one breath. No English, singing, music or other voices.
```

朗读文本

```text
喂，出事了！
```

Negative · `music, copyrighted melodies, recognizable tunes, singing, English speech, non-Mandarin voices, English, extra words, repeated call, operator response, dialing, siren, radio, screaming, crowd bed`

### SFX-047 · 巡逻员现场调解

`mediate_zh_01.mp3`

**P2** · one-shot 单次 · sampled 采样 · M 56 kb/s · 2.6 秒 × 1 变体 · **18.2 kB**

**需新增触发点**　`patrol.js:update()` 促成 `contacts.js:mediate(officer)` 时，仅 `officer` 非空的 `line()` 现场分支播。远程 `mediate(null)` 保留原中文广播文字，不配英文。

**区域与时段**　巡逻员现场调解，全天。**淡入 / 淡出**　10 ms / 100 ms。**叠加**　替代争执声，和升星提示各自判断。调解清理争端时不截断新句。

中文 TTS / 方言配音采样 · `reference_voice` = `ref_voice_chat_01.wav`。中文原文（现有气泡）「各退一步，别堵着路。都散了吧！」方言注音提示「一」在「步」前读 yí，「散」sàn，末尾「吧」ba 收短。

```text
Mandarin Chinese speech, one adult foot patrol officer resolving a street dispute in Jiangxi. Calm authority, clear projection and short pauses, slight regional color. Dry isolated mono microphone 0.6 meter away for outdoor playback 3 meters away. Say only the supplied line once. No English, music, singing or background voices.
```

朗读文本

```text
各退一步，别堵着路。都散了吧！
```

Negative · `music, copyrighted melodies, recognizable tunes, singing, English speech, non-Mandarin voices, English, additional commands, radio, siren, whistle, threatening shout, crowd, long reverb`

## 限定游客英文例外

### SFX-048 · 码头游客问路

`visitor_en_01.mp3`

**P0** · one-shot 单次 · sampled 采样 · M 96 kb/s · 2 秒 × 1 变体 · **24 kB**

**需新增触发点**　`pierFolk.js:addPierFolk()` 的 `update()` 遍历 `strollers`。限定 `s.spec.index===6` 的游客，拟新增双语白名单。步行玩家由 6 m 外首次进入 3 m、双方空闲且视线通畅时抽 3%。`social.js:target()` 会过滤 `post`，不可当成现有交谈。

**区域与时段**　港区步道，06:00–19:00，指定游客 6。**淡入 / 淡出**　10 ms / 90 ms。**叠加**　只在中文台词空闲时响。与 049 共享 300 秒冷却，每人每局最多一次。

英文例外 · 用户 Colab 本地英文 TTS 或授权英文配音采样。`reference_voice` = `null`，不用方言参考。英文原句「Excuse me, where’s the market?」中文对照字幕「请问，夜市怎么走？」方言注音提示不适用，轻读 me，重读 market。

```text
English speech, a single adult visitor asking a passerby for directions on an open Chinese harbor promenade. Polite and slightly hesitant, short conversational rise. Dry isolated mono voice recorded 0.4 meter away for a nearby 2 meter encounter. Speak only the supplied line once. No crowd, singing, music or extra words.
```

朗读文本

```text
Excuse me, where’s the market?
```

Negative · `music, copyrighted melodies, recognizable tunes, singing, other languages, repeated question, additional dialogue, answer, background English crowd, tourist announcement, exaggerated accent, room echo`

### SFX-049 · 游客短惊呼

`surprise_en_01.mp3`

**P2** · one-shot 单次 · sampled 采样 · M 56 kb/s · 0.6 秒 × 1 变体 · **4.2 kB**

**需新增触发点**　`reactions.js:startle()` 对 `pierFolk.js:addPierFolk()` 注册的 `job==='pier'`、`name==='游客'`、`i===4` 的另一名白名单游客，本次新进入 `duck` 或 `flee` 且最终未被选为 `caller`，在 6 m 内抽 2%。每起事件只抽一次。

**区域与时段**　港区步道，06:00–19:00，指定游客 4。**淡入 / 淡出**　5 ms / 60 ms。**叠加**　只在无报警、中文对白和升星提示时响。与 048 共享 300 秒冷却，每人每局最多一次。

英文例外 · 用户 Colab 本地英文 TTS 或授权英文配音采样。`reference_voice` = `null`，不用方言参考。英文原句「Whoa!」中文对照字幕「哇！」方言注音提示不适用，单拍收住。

```text
English speech, a single visiting adult startled briefly on a harbor promenade. One small reflexive exclamation, quick intake and immediate release, surprised but not panicked. Dry mono 0.5 meter from the microphone for a 4 meter encounter. Speak exactly the supplied word once. No crowd, music, singing or dialogue after it.
```

朗读文本

```text
Whoa!
```

Negative · `music, copyrighted melodies, recognizable tunes, singing, other languages, second speaker, extra syllables, scream, long gasp, repeat, English crowd, shot, siren`

## ACE-Step 专用 · 原创 BGM 与氛围音乐

**ACE-Step 是音乐模型，不是音效模型。不要用它硬凑上面的拟音。** 若 Colab 目前只有 ACE-Step，先试听以下四条音乐，SFX 留给专门的音效模型。以下每个代码块是独立 caption，选择纯器乐，有歌词栏可填 `[Instrumental]`。不要把对白、人群、雨滴、海浪或动作声烘进音乐。

时长按 4/4、每小节 4 拍计算。生成后确认实际速度和小节线，裁到整小节，混响尾巴回卷到开头，复听接缝。下面的循环要求是验收目标，模型不保证自动对齐。四首不打入本轮采样包，若未来四首都按 128 kb/s 发布，300 秒另需约 4.80 MB，内嵌约 6.40 MB，须单算音乐预算。

### BGM-01 · 夜市循环

**96 秒 · 80 BPM · 32 小节**。在建设路旺场低位铺底，靠近周叔或进入节奏游戏时让出节拍。第 32 小节直接回第一拍。

**Caption**

```text
Original instrumental background music for a lantern-lit neighborhood food market in Jiangxi, China. Warm muted plucked strings, soft upright bass and a featherlight brushed pulse, small conversational motifs with plenty of rests. Friendly evening stroll, no dominant lead. 80 BPM, 4/4, 32 bars, 96 seconds. Seamless loop from bar 32 to bar 1, same harmony and pulse at the seam, no intro, ending or fade. Match the levels at both ends. Avoid conspicuous once-per-loop events. No borrowed or recognizable melodies. No vocals, speech, field recordings or sound effects.
```

Negative · `copyrighted melody, recognizable hook, quotation of existing music, lyrics, speech, choir, field recordings, sound effects, abrupt level change, loop marker`

### BGM-02 · 港口清晨

**80 秒 · 72 BPM · 24 小节**。清晨离开五号仓后使用，开头和结尾保持同一片和声与空间。

**Caption**

```text
Original instrumental dawn music for a quiet working harbor just waking up. Felt piano fragments, soft bowed harmonics and a low airy pad, widely spaced chords with gentle forward movement. Fresh, pale, hopeful, understated. 72 BPM, 4/4, 24 bars, 80 seconds. Seamless loop with identical chord color and sustain across the boundary, no opening flourish, final cadence or fade. Match the levels at both ends. Avoid conspicuous once-per-loop events. No borrowed or recognizable melodies. No vocals, speech, waves, gulls, field recordings or effects.
```

Negative · `copyrighted melody, recognizable hook, quotation of existing music, lyrics, speech, choir, field recordings, sound effects, abrupt level change, loop marker`

### BGM-03 · 海钓

**64 秒 · 60 BPM · 16 小节**。留出咬钩和棘轮的高频空间，循环接点不能像一次提竿提示。

**Caption**

```text
Original minimal instrumental underscore for waiting with a fishing rod on a sheltered pier. Sparse low nylon guitar harmonics, a soft breathy synth pad and slowly changing warm bass notes, soft attacks and long gaps. Patient, attentive, lightly curious. 60 BPM, 4/4, 16 bars, 64 seconds. Seamless loop over a common sustained chord, no rhythmic accents at the seam, no intro or fade. Match the levels at both ends. Avoid conspicuous once-per-loop events. No borrowed or recognizable melodies. No vocals, speech, bells, percussion, water or other sound effects.
```

Negative · `copyrighted melody, recognizable hook, quotation of existing music, lyrics, speech, choir, field recordings, sound effects, abrupt level change, loop marker`

### BGM-04 · 住宅夜晚

**60 秒 · 64 BPM · 16 小节**。住宅夜间低位循环，睡眠黑场按游戏状态淡出，音乐本体不写死结束。

**Caption**

```text
Original instrumental ambient music for a cozy bedroom in a converted harbor warehouse at night. Felted electric piano, soft muted strings and a warm low sustained pad, very few notes, gentle breathing dynamics, intimate and restful. 64 BPM, 4/4, 16 bars, 60 seconds. Seamless loop with the last sustain continuing under the first bar, no final chord, intro or fade. Match the levels at both ends. Avoid conspicuous once-per-loop events. No borrowed or recognizable melodies. No vocals, speech, drums, clocks, room recordings or sound effects.
```

Negative · `copyrighted melody, recognizable hook, quotation of existing music, lyrics, speech, choir, field recordings, sound effects, abrupt level change, loop marker`

## 第一批试音建议

先取以下 **12 条 P0，各 1 版**。净长 **119.8 秒**，交付规格合计 **1,789.6 kB**。先做同响度的单听，再按组叠听，合格后补齐变体。试听英文用单独文件直听，运行时维持低概率。

|顺序|编号与内容|验收重点|
|---|---|---|
|1|002 主街旺夜、004 港口浪涌、005 系泊|对比 002 与 004＋005。盲听能区分中文夜市与港口，港区听不到叫卖，主街辨不出群杂台词。连播 8 圈无明显接点。|
|2|007 炒锅、010 中文叫卖、044 中文招呼|010 近处听出江西市井语气，远处听不清词。044 与字幕逐字一致，与摊主音色不同，前景说话时锅声退后。|
|3|029 五号仓、043 露天雨、013 棚雨、041 湿路脚步|由露天进棚再入住宅，听雨点材质与遮蔽。雨停后仍有短暂湿鞋声，屋里不持续响湿脚步。|
|4|018 收线、048 游客英文问路|收线试 0.85、1.0、1.15 倍速，检验接缝。英文只说一句，核对中文字幕、白名单和冷却，不混入环境。|

记录模型、种子、剪辑点、是否有串语或音乐、接缝与单次起音。参考文件只在私人环境记录，试听表只用编号。

## 审查记录

- **范围与触发。** 回查原 001–035，新增 036–049 共 14 条。所有条目补齐场景、时段、淡入淡出、叠加、发声现状和独立 Negative。保留钓鱼阶段、普通枪与特殊武器分流、四款小游戏的原判定。纠纷字幕、雷声、游客英语等无既有播放调用的分支均标为需新增触发点。
- **中文优先。** 重写 001、002、010、026，新增 036、044–047。前景可懂，群杂不可懂。048、049 限两名游客，各自抽 3% 和 2%，共享冷却。没有默认英文路人或英文群杂。
- **环境变化。** 分时调整 001–006，修正 007–014、029–030 的近场与遮蔽，补 036–043。七区按昼夜、五态天气、位置、朝向和附近在勤人数叠加。取消全图常驻底噪及同声回退。
- **方言参考。** 给中文和群杂条目留中文原文、注音与 `reference_voice`，英文例外明确置空。限制在用户自有 Colab／Drive，未收取、上传或生成录音。
- **风险与预算。** 逐条核对声源、语言、音乐与可辨旋律排除项，循环补首尾电平和周期事件限制，四条 BGM 另列原创要求。按 89 个文件复算，含余量预计 4.91407 MB。只做文档与参数核对，听感、实包体积和设备表现待实际制作验证。
