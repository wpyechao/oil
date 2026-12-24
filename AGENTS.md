<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

---

# 爱老虎油 · 油价观测站（项目记忆）

> 接手或上下文压缩后先读这份，再看 `README.md` 与 `GLOSSARY.md`。更新时间：2026-12-24。

## 是什么
- 目录：`C:\Users\pingy\Desktop\proj\oil`；Codex 项目标签「爱老虎油」（`c220586e-8ad6-442b-9b0a-2174ec167dac`）。
- 技术栈：Next.js 16 App Router + React 19 + TypeScript + Recharts 3 + lucide-react；无数据库。
- 页面内容：全国 31 省 92/95/98/0# 最高零售价、下次调价倒计时与临近「今天/明天/后天」标、预计涨跌（主视觉折合元/L，附元/吨原口径）、估算置信度、加 50L 花费变化、加 200 元油量变化、按 7.8L/100km 换算的多跑/少跑公里数、31 省 92# 排行、7 套皮肤。默认地区浙江、油品 95#；地区与皮肤都在顶部导航栏下拉切换；口径/来源/免责等小字收进 `InfoTip` 图标，页面只留核心数字。

## 数据链路（关键）
- **今日油价（不常变）**：`/`（`src/app/page.tsx`，`dynamic = 'force-dynamic'`）→ `src/lib/oil.ts#getOilSnapshot` → `src/lib/retail/index.ts#retailSnapshot` 并发抓 31 个省页 `http://www.qiyoujiage.com/{省页}`（10s 超时、失败每省重试一次）→ `cheerio` 解析 `#youjia dl` 的四标号价 → `OilSnapshot.provinces`。省页结构与解析沿用 `vikiboss/60s` 的 fuel-price（MIT，`src/lib/retail/LICENSE-60s.txt`），但 60s 的路由中间件/FakeCtx/文本出参/死 `parseTrend` 已全部删除；`qiyoujiage` 的涨跌文案不再使用。
- **调价预测（30 分钟级）**：`src/lib/trend/`：`facts.ts` 只定义外部事实形状；`market.ts` 实时行情**只走腾讯 `qt.gtimg.cn`**（`v_hf_OIL` 布伦特、`v_hf_CL` WTI，与新浪 hf 同字段、GBK；新浪实时 `hq.sinajs.cn` 在 ECS 403 且拖 ~5s、东财 `push2` TLS 被断，**两路实时兜底已删，别再捡回来**）；SC 无实时报价时用日 K 收盘（`priceOnOrBefore`）。日 K 取新浪外盘 `OIL`/`CL`、内盘 `SC0`，走 `market-history` 快照（TTL 6 小时、5 分钟失败冷却、单飞；部分源失败时 `partial` 随缓存保留，命中缓存仍标 stale）。`official.ts` 抓国家发改委新闻发布列表与公告（主源，解析“每吨分别上调/下调 X 元、Y 元”“应上调…调控后实际上调…”与“不作调整”，并记录近 3 条标题里的调控标记），商务部石油市场管理网作备用，走 `official` 快照（TTL 10 分钟、失败冷却、回退缓存标 `stale`）。`model.ts` 是**纯测算 module**（不碰网络/缓存/系统时钟）：`computeTrend({official, market?, nowMs})` 按 10 个工作日移动均价测算并生成五因子置信度；`build.ts#buildTrend(nowMs, {force})` 只是采集组合器；`projection.ts#projectGrade(trend, grade)` 是按标号投影（汽/柴油分流、元/L 与元/吨、官方/预测/调控/搁浅文案、InfoTip 说明单点产出）。`src/lib/window.ts` + `src/lib/holidays.json` 统一维护上海时钟、2024–2027 法定节假日与调休上班日、10 工作日窗口、倒计时、今天/明天/后天标与周期进度（含调休周末算工作日；每年国务院公布下一年安排后更新，未知年份退化为周一至周五）。
- **不要再整仓引入 60s**（之前复制全仓并装了 wrangler 等一堆依赖，被要求撤回）。现在运行时只有 `cheerio` 一个额外依赖；60s 路由外壳、`regions.json`、`common.ts`、`oak.d.ts` 均已删除，别再捡回来。
- 缓存与快照：所有缓存策略收敛在 `src/lib/snapshot.ts#createSnapshot(name, policy)`——TTL 命中、失败后 **5 分钟冷却**（冷却期内不重打上游，直接 stale 回退；**别去掉——2026-12-24 新浪 403 时无冷却导致每请求重试、每次卡 5.2s**）、并发 single-flight、stale 回退与 `degrade` 投影都在这一处；状态在 `globalThis.__oilSnapshots[name]`（`entry.data/fetchedAtMs`、`failedAtMs`、`inflight`、`lastError`），不落库、重启重算。快照：`retail`（零售，TTL 30min / 冷却 5min / 失败回退上次快照标 `OilSnapshot.stale`）、`trend`（趋势，TTL 30min / 冷却 5min / 失败回退 `degradeTrend`：预测态 `stale:true` 且置信度封顶 60、官方态只标 stale）、`official`（公告，TTL 10min / 冷却 5min / 回退 `{...data, stale:true}`）、`market-history`（日 K，TTL 6h / 冷却 5min / `isDegraded: partial`，loader 接收 `previous` 用于缺源补齐）。`force` 穿透 TTL 与冷却并下传官方公告/行情/日 K；`?refresh=1` 只强刷趋势及其上游，不重抓零售。
- 地区目录：只在 `src/lib/regions.ts#REGIONS` 维护 31 条 `{name, path}`（顺序即地区下拉顺序），`PROVINCE_NAMES`/`isProvinceName` 由它派生。注意：陕西=`/shanxi-3.shtml`、山西=`/shanxi.shtml`。qiyoujiage 首页已改版、没有 `#youjia`；省页走旧结构（`#youjia dl`），**别改成解析首页**。
- 预测口径：模型按 10 个工作日窗口（含调休上班周末）对比上轮 10 个工作日原油均价，三源按权重 `布伦特 0.35 / WTI 0.25 / SC 0.40` 合成；系数由 `scripts/backtest-trend.mjs` 用 2024-03 至 2026-12 官方公告正常调价轮回测拟合（汽油：布伦特 61.19、WTI 65.40、SC 8.14；柴油：58.91、62.93、7.83）；50 元/吨搁浅阈值、40/130 美元调控边界做规则处理。回测近端正常轮汽油 MAE 约 42.5 元/吨、柴油约 40.7、方向命中约 94%。官方公告发布后（当日 24:00 前）直接展示官方实际调价（含“调控后实际上调”），生效后切下一轮预测；`official.stale` 与 `market.stale` 任一为真即 `Trend.stale=true` 并封顶置信度 60。
- 每升换算：`GRADE_LITERS_PER_TON`：92# 1388、95# 1360、98# 1330、0# 1176；`Trend.literByGrade` 给出各标号 `{point,min,max}`（正幅度，方向/文案由 `projectGrade(trend, grade)` 投影），区间为按工作日进度的模型误差带，公告态收窄为精确值。`Trend` 接口已收紧为 `{nextLabel,nextISO,gas:TrendSide,diesel:TrendSide,literByGrade,status,confidence,confidenceFactors,confidenceSummary,asOf,asOfLabel,elapsedWorkdays,totalWorkdays,official?,stale?}`（没有 `directionLabel`/`raw`/`literMin`/`source` 等派生字段，展示口径只走 projection）。
- 口径：今日油价展示各省最高零售价，不是油站实价；预测非官方，最终以国家发改委公告为准。

## 计算与置信度（产品定义，非真实概率）
- `src/lib/window.ts`（上海时钟/工作日历/倒计时/到期标/进度，唯一口径；旧的 14 自然天 `ADJUST_WINDOW_DAYS`/`elapsedRatio` 死策略已删）
  - `getWindowClock(nextISO, nowMs)`：只算剩余毫秒与是否过点；进度只认 `getWindowProgress(trend)`（`elapsedWorkdays / totalWorkdays`，缺失返回 null），`WindowGauge` 不再有自然日 fallback。置信度不再由前端算，直接取投影里的服务端 `confidence`。
  - `getDueTag(nextISO, nowMs)`：按 Asia/Shanghai 日差返回 `今天/明天/后天/null`，用于 hero 日期旁的 `.due-tag`（12/24 24:00 窗口在 12/23 显示「后天」、12/24 显示「明天」）。
  - `getShanghaiParts` / `formatShanghaiDateTime` / `formatShanghaiMonthDay` / `endOfShanghaiDayISO` / `getWindowProgress` / `splitRemaining` / 工作日函数（`isWorkday`/`addWorkdays`/`lastWorkdays`/`workdaysBetween`）全部在此；`holidays.json` 已移到 `src/lib/holidays.json`。`getShanghaiParts` 唯一时区实现，oil/retail/forecast/calc 不再各写一份。
- `src/lib/calc.ts` + `src/lib/format.ts`
  - `AVG_FUEL_PER_100KM = 7.8`、`rangeToKm(range)`（`× 100 / 7.8`）：把 200 元油量差换成续航多跑/少跑公里，测算面板第三列展示「续航 · 7.8L/100km」。
  - `getCostImpact(view: GradeProjection | null, gradePrice)`：吃标号投影的 `direction` 与 `perLiter`（正幅度区间），算加 50L 花费变化、加 200 元油量变化；92/95/98# 用汽油侧、0# 用柴油侧的投影口径，不再重算方向。颜色：`down` 用 `--down`（绿）、`up` 用 `--up`（红）。hero 主视觉按选中标号展示 `预计/官方 + 方向 + 元/L`（`headline` + `perLiter`）、下方 `约/官方 X 元/吨`（`perTonText`），再下方 `.trend__asof`（`asOfText`）展示行情时间与第 N/10 个工作日。
  - `src/lib/format.ts`：`formatRange` / `formatSigned` / `formatInt`（原在 calc，已拆出，OilDashboard 与 projection 共用）。
  - 图标/文案：`src/lib/trend/projection.ts#projectGrade(trend, grade)` 产出 `GradeProjection`（`direction/directionLabel/headline/perLiter/perTon/caption/perTonText/asOfText/info/confidence/confidenceSummary/confidenceFactors/...`），OilDashboard 的 `directionWord` 与 `buildTrendInfo` 已删；汽柴油分流、官方/预测/调控/搁浅文案只在 projection 写一遍。`grade__forecast` 小字直接用 `caption`（预测态点值，如 `预计下调 0.19 元/L`；官方 `官方下调 0.07 元/L`；`预计搁浅`）。
  - 置信度（`src/lib/trend/model.ts` 纯测算）：全为服务端返回。五因子权重 `周期进度 45% / 数据质量 20% / 阈值安全 15% / 多源一致 10% / 政策稳定 10%`，加权后再乘工作日进度阻尼 `0.55 + 0.45×p`；预测封顶 92%，政策调控/油价极端/降级源另有上限（调控 60、近三轮有调控 78、接近 40/130 边界 75、触及边界 45、行情或公告降级 60）。官方公告态固定 100%。`Trend.confidenceSummary` 与 `confidenceFactors` 进 InfoTip；每轮可用 `node scripts/backtest-trend.mjs` 重跑校准。
  - 文案「12月24日24时调整」→ `nextISO = 2026-12-24T16:00:00.000Z`（北京时间 12/25 00:00），`nextLabel = 12月24日 24:00`；年份按上海时区解析，已过则 +1 年。
- 倒计时客户端每秒 `setInterval`；SSR 首帧显示 `--`，挂载后填充，避免 hydration 不一致。

## 页面与皮肤
- `src/components/OilDashboard.tsx`（client）：`data/error/loading/now/theme/provinceName/grade`；localStorage 键：`oil-theme`、`oil-province`、`oil-grade`；默认 `provinceName = '浙江'`、`grade = '95'`、`theme = DEFAULT_THEME`（`'lamp'`），挂载后读 localStorage / `documentElement.dataset.theme` 恢复（旧缓存可能仍是 92#）。地区与皮肤统一用 `src/components/NavSelect.tsx` 自绘下拉（无原生 `<select>`、无原生 outline）：`.nav-field[data-value]` 内 `<button class="nav-field__trigger">`（`.nav-field__ico` 24px 图标块：地区 MapPin / 皮肤 `.nav-field__dot[data-skin]` 色点 + `.nav-field__value` + 旋转 `.nav-field__chev`）与弹出 `.nav-menu`（`role="listbox"`、`role="option"`、`aria-expanded/selected`；主题菜单 `.nav-menu--themes` 带色点/说明 `.nav-menu__note`/选中 Check，地区菜单 `.nav-menu--regions` 桌面 3 列、手机 4 列且当前省滚入可视区）。键盘：ArrowUp/Down/Home/End/Enter/Space/Escape/Tab，外部 pointerdown 关闭，Escape 关闭并还焦点给触发器。皮肤只存 localStorage（`chooseTheme` 仅更新 state、`documentElement.dataset.theme`、`localStorage`），**不写 URL、不改 history、不解析 `?theme=`**，旧 theme 参数直接忽略；地区/油品同样落 localStorage。`src/app/layout.tsx` 首屏 `themeScript` 由 `THEMES` 派生（`JSON.stringify(THEME_IDS)` + `THEME_STORAGE_KEY`），`<html data-theme={DEFAULT_THEME}>`，不再手写数组。柱状图 `onSelect` 直接复用 `chooseProvince`。
- 皮肤 token 全在 `src/app/globals.css` 的 `:root[data-theme=...]`，`src/lib/themes.ts#THEMES` 是**主题目录单一事实源**（每项含 `id/name/note/dot`，`as const satisfies`，`ThemeId`/`THEME_IDS`/`DEFAULT_THEME`/`isThemeId` 全部派生；顺序：`wasteland` 机械废土 → `cyber` 赛博朋克 → `diesel` 柴油朋克 → `liquid` 液态金属 → `lamp` 工业灯箱（默认） → `warm` 极简未来·黑 → `mono` 极简未来·白）。加皮肤只需在 `THEMES` 加一项 + 写该皮肤 token/专属装饰。色点通过 NavSelect 选项的 `dot` 写到行内 `--skin-dot`（`.nav-field__dot { background: var(--skin-dot, var(--accent)) }`），CSS 里旧的 `--dot-*` 变量与 `[data-skin]` 背景表已删。`paper` 报刊已删（2026-12-23 用户要求干掉），别再捡回来。颜色/字体统一走 token，别在组件里写死。id `mono`/`warm` 是历史键名（分别对应未来白/未来黑），为兼容旧 localStorage 不再改 id。
- **用户主题规则（必须遵守）**：每个主题都要按当下风格关键词扩充细节元素，新增皮肤/改动皮肤时同步补该风格的专属装饰与质感，不要所有皮肤只换配色；机械废土=锈蚀/钢铁/荒芜，赛博朋克=霓虹/都市/数字，柴油朋克=重型机械/复古科技，液态金属=银色/流体/精密，工业灯箱=玻璃/灯管/金属框，极简未来·黑/白=黑白灰极简。非未来极简主题都带少量拟物动效（CSS keyframes 挂在皮肤伪元素/元素上，受全局 `prefers-reduced-motion` 降级）；极简未来·黑/白保持静止、只有功能态反馈。
- 废土皮肤（末日废土机械风，2026-12-23 重做）：金属灰底 `--bg #121316`、金属面 `--surface #1a1c20`/`--surface-2 #22252a`、`--ink #e9e7e2`、`--muted #9b9da3`、暗红 `--accent #e65f52`、钢灰 `--accent-2 #919dab`、`--down #8fc47f`、`--up #ff6a5d`、`--gauge-fill` 暗红斜纹；硬边圆角 1–3px、`--font-display/--font-num` 走 Bahnschrift/DIN。战损 craft：顶栏底部断裂暗红警戒条带、hero 顶部 6px 暗红斜纹警戒带 + 底部 mask 断口、`hero__main::after` 斜切拉丝划痕、hero/panel 四角铆钉（伪元素 radial-gradient）、面板金属拉丝底 + 顶部微光、`.hero__trend` 暗色斜纹 + 暗红径向光、`.panel__label` 暗红标签、`.hero__kicker` 黑底红点小牌、active 油品卡暗红描边 + 硬阴影、`.due-tag` 深红底、进度条暗红斜纹。`--page-bg` 也带金属拉丝与暗红径向光。注意四角铆钉伪元素 `pointer-events:none`；`.panel__label` 有 InfoTip 子元素，**不要用 clip-path**（会连带把提示框裁掉）。
- 各皮肤专属细节（Round 4 追加，CSS 在 `globals.css` 末尾「Round 4 craft」段，同选择器后者覆盖前者）：
  - 机械废土：原金属灰拉丝 + 暗红警戒条/铆钉/划痕；追加面板右下锈蚀斑、全页飘尘（`.app::after` 三层尘粒 + `wt-dust`）、警戒斜纹缓慢爬行（hero/topbar）、警示灯闪烁（kicker/active 卡）、仪表虚线环旋转、进度条斜纹流动。
  - 赛博朋克：原霓虹扫描线/切角/色散；追加 hero 右侧数字都市天际线（clip-path 楼群 + 窗格亮线，`.hero__trend::before`）、kicker 数字读数 `0x7F / 24H`、panel label `//SYS.0x`、倒计时单位编号 `01 //`、霓虹闪烁品牌字、active 价格 glitch、due-tag 呼吸辉光、扫描线滚动 + 全屏光束下扫（`.app::after`）、进度条分段流动。
  - 柴油朋克（`diesel`，黄铜 `#d9a441` + 煤烟棕黑 + 奶油字）：黄铜铆钉导轨顶栏、铆接黄铜品牌章 + 斜向高光、hero 顶部黄铜肋条 + 右转大齿轮水印（`dp-gear`）、压力表 LED 呼吸灯、黄铜铭牌 label/铆钉角、active 油品卡琥珀指示灯、铆钉 panel 四角 + 顶部铜管流光、黄铜斜纹进度条 + 高光流动、虚线压力表环反转、通风栅格、底部铜线。
  - 液态金属（`liquid`，银色 `#f4f8fb`–`#4c769c` 铬银 + 钢蓝字）：铬银渐变顶栏/描边流光、不规则液态金属品牌滴（`lm-mark` 形变）、hero 大流体团（`lm-blob`）+ 斜向镜面流光（`lm-streak`）+ 上缘铬边、trend 卡片软流体团 + 悬浮液滴（`lm-drop`）、胶囊/液态渐变 label（`lm-label`）、油品卡顶部镜面线 + 选中铬珠、玻璃管进度条 + 铬流（`lm-flow`）、液态铬渐变数字（`lm-text` background-clip）、旋转镜面环（`lm-ring`）、面板液态扫光（`lm-panel`）。
  - 工业灯箱（默认）：原灯箱琥珀光 + 警示条 + 四角框/凿边标签；追加顶栏金线流光、hero 扫光呼吸、品牌玻璃管高光滑动、panel 灯管随机闪烁（`lp-tube`）、active 卡刻度灯管闪、仪表虚线环旋转、时钟光晕呼吸、进度条流光。
  - 极简未来·黑（`warm`，纯黑白灰 `#090909/#f5f5f5`，无彩色无动效）：自绘 select 中性黑灰、方角品牌章（内嵌细框）、hero 顶部白细线 + 右上同心细环、右缘刻度、panel 顶部白细线 + 右上双刻度线、白描边胶囊 label、白色 due-tag 黑字、油品卡选中白描边 + 白点、灰阶进度条/仪表环、白色时钟；`due-tag::before` 脉冲关闭。
  - 极简未来·白（`mono`，纯白灰 `#f4f4f4/#0a0a0a`，无蓝无动效）：白底黑字、黑灰自绘 select、黑底白字方角品牌章、hero 顶部黑灰渐变细线 + 中性点阵、灰点环、panel 顶部黑灰渐变 tab + 中性点阵纹理、中性胶囊 label、选中黑描边 + 黑点、黑灰进度条/黑环仪表、黑色时钟；`due-tag::before` 脉冲关闭。
- 移动端（`@media (max-width: 720px)`）：`.topbar__inner` 固定单行不换行（`width: calc(100% - 24px)`、`padding: 7px 0`，实测总高 49px）；品牌 mark 30px、标题 0.96rem、隐藏 `small`；地区/皮肤下拉与刷新按钮统一 34px 高，刷新仅图标；地区菜单左右 14px 全宽 4 列网格、主题菜单宽 244px。`≤380px` 隐藏 `.brand__text` 只留品牌图标，320px 仍单行不重叠。
- `InfoTip.tsx`：`<InfoTip label align="start|end|center" side="top|bottom" />`，`span.info[tabindex=0][role=note]`，提示文本在 `data-tip`，CSS `.info::after { content: attr(data-tip) }` 悬停/聚焦（`:focus`/`:focus-visible`）显示；`align="center"` 用 `left: 50%; transform: translateX(-50%)` 居中展开，并单独补了 hover/focus 与媒体查询优先级。`align="end"` 在容器右缘向左展开，**位于 hero 右侧列时别用 `end`/`start` 往单侧硬顶**：`.confidence__text h2` 的提示用 `align="center" side="top"`（此前 `end` 在 768px 单列溢出被 `.hero { overflow:hidden }` 裁掉，改 `start` 又在 1440 溢出右侧，最终居中解决）；`WindowGauge` 的提示也用 `side="top"`，否则被 hero 裁掉。≤720px 时全部改成 `position: fixed` 的底部气泡（左右 14px、bottom 16px），媒体查询里同步重置 `.info--center` 的 transform；它不在带 `backdrop-filter` 的 topbar 内用（topbar 的 stamp 在 ≤720 已隐藏）。
- 图表：Recharts 3（`ProvinceChart.tsx`，31 省 92# 横向排行；`Bar onClick` 取 `entry.payload.name` 切省，已浏览器验证）；参考线为 31 省均价。SVG 自绘：`ConfidenceGauge.tsx`（置信度环）、`WindowGauge.tsx`（周期进度条）。不用 ECharts（用户嫌老）。
- 字体：Instrument Sans 来自设计 skill assets（OFL，见 `public/fonts/OFL.txt`）；中文走系统字体回退；`--font-num` 各皮肤不同（灯箱/废土/柴油/液态/未来黑 Bahnschrift/DIN、极简未来·白 Instrument Sans、赛博等宽）。
- React 约束：不用 `useMemo` / `useCallback`，直接每次渲染计算。
- 视觉验收用 `design-taste-frontend` 的 `look.mjs`；`.taste-skill/` 为临时验收产物（已 gitignore），对外预览图放 `preview/skin-*.jpg`。

## 运行与验证
- 开发：`npm run dev -- -p 3210`（默认 3000）。**只需 Next 一个进程**，零售快照/趋势快照/公告/日 K 都在进程内按需抓取，没有外部服务。
- 测试：`npm test`（`node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --import ./tests/register.mjs --test "tests/*.test.mjs"`，Node 24 原生跑 TS，`tests/register.mjs` 处理无扩展名相对导入与 `@/` 别名）。36 项：纯测算（官方正常/搁浅/调控、9/10 与 10/10、周末截断、50 元阈值、政策/边界/降级封顶、节假日窗口）、快照策略（TTL/冷却/单飞/force/降级/isDegraded/previous）、省页解析与 31 省目录、窗口时钟/到期标/工作日历/进度、标号投影三分支、影响测算与格式化、主题目录。
- 类型检查：`npm run typecheck`；生产：`npm run build` → `npm run start -- -p 3210`。
- 验收记录（2026-12-23 第四轮：7 套皮肤 / 主题四字重命名 / 新增柴油朋克与液态金属 / 极简未来·黑·白纯黑白灰 / 废土赛博追加关键词细节 / 非未来皮肤拟物动效）：`/api/oil` 31 省正常，当期 trend = `12月24日 24:00` 预计下调 330 元/吨、折合 0.25–0.30 元/L。Headless Chrome **113 项断言**（脚本 `.taste-skill/verify.mjs`，走 `http://localhost:3000/`）：默认浙江/灯箱、日期旁「后天」标、默认选中 95#、浙江四油品 7.99/8.49/9.99/7.67、主视觉 `预计下调 | 0.25–0.30元/L | 约 330 元/吨`、50L 少花 12.50–15.00 元、200 元多加 0.71–0.86 L、续航多跑 9.2–11.1 km、倒计时跳秒、窗口 91%/置信 91%；自绘 Select（无原生 `<select>`、2 触发器、图标块 + Chevron、7 项主题顺序 `wasteland/cyber/diesel/liquid/lamp/warm/mono` 对应 机械废土/赛博朋克/柴油朋克/液态金属/工业灯箱/极简未来·黑/极简未来·白、7 段说明文案、Escape 关闭还焦点、点击外部关闭、键盘选湖南、31 省 3 列网格）；皮肤只写 `localStorage` 且 `location.search === ''`，旧 `?theme=cyber` 被忽略；390/320 单行 header ≤52px、三控件不重叠、刷新仅图标、主题弹层 7 项/地区 4 列在视口内、320 隐藏 `.brand__text`；390 选极简未来·黑（warm）与 320 保持选中且 URL 无 theme；七套皮肤逐个切换 token/名称/localStorage 并在 981/1024 审计 InfoTip 不裁切；**拟物动效审计**：机械废土 `wt-dust/wt-hazard/wt-beacon/wt-spin/wt-fill`、赛博 `cy-beam/cy-scan/cy-neon/cy-glitch/cy-pulse/cy-flow`、柴油 `dp-gear/dp-pipe/dp-lamp/dp-rail/dp-flow`、液态 `lm-mark/lm-blob/lm-flow/lm-ring/lm-text/lm-drop`、灯箱 `lp-tube/lp-flow/lp-sheen/lp-gloss/lp-ring/lp-clock` 均生效；极简未来·黑/白页面内 `animationName` 全部为 `none`（无拟物动效）零 error。
- 验收记录（2026-12-23 预测改版：B 方案实时原油行情模型 + 五因子置信度 + 各标号涨跌小字）：`typecheck`/`build` 通过；本地 API 缓存命中 5–7ms、`?refresh=1` 只强刷趋势（零售 `fetchedAt` 不变）；`buildTrend` 边界 15 项全过（`.taste-skill/check-edge.mjs`：官方正常/搁浅/调控、预测 9/10 与窗口日 10/10、周末截断、搁浅归零、近期调控上限 60、布伦特 135 触及边界 45、官方源全挂 → `null`）；无头 Chrome 320–1440 无横向滚动、四卡 `grade__forecast` 均在卡内可见、切 0# hero/测算联动、7 皮肤无报错、点刷新只发 `/api/oil?refresh=1`（`.taste-skill/check-trend2.mjs`、`check-refresh.mjs`）。当前口径：hero 大数字为该标号**区间**、卡片小字为各标号**点值**（95# 区间 0.13–0.24、点值 0.19；0# 区间 0.14–0.27、点值 0.21），用户确认暂不改。
- 验收记录（2026-12-24 预测卡顿修复）：线上曾每请求 ~5.2s（ECS 访问新浪实时 `hq.sinajs.cn` 403/5.15s、东财 `push2` TLS 断，趋势失败无冷却导致每请求重试）；改为腾讯 `qt.gtimg.cn` 单源实时 + SC 走新浪日 K，`oil.ts` 加 single-flight 与 5 分钟失败冷却（`?refresh=1` 可穿透）。`.taste-skill/check-edge.mjs` 15 项、`check-oil-cache.mjs` 10 项全过（并发只建 1 轮、冷却期 0 上游、强刷穿透、过期恢复）；本地 prod 冷 769ms/热 4ms/强刷 101ms；部署后公网 `/` 282ms、`/api/oil` 20–57ms、`?refresh=1` 185ms，`stale=false`、置信度 92、第 10/10 工作日、asOf 11:50、数据因子“3/3 路行情可用，2 路为实时报价”。
- 验收记录（2026-12-24 架构收紧，improve-codebase-architecture 六项全做，本地验收、未提交未部署）：① `src/lib/snapshot.ts` 统一 TTL/冷却/单飞/stale；② `trend/model.ts` 纯测算 + `build.ts` 采集组合器 + `facts.ts`；③ `src/lib/retail/index.ts` 直连省页，删 60s 外壳/FakeCtx/oak/死 parseTrend，省目录合并到 `regions.ts`；④ `trend/projection.ts` 标号投影，Trend 收紧并删 `directionLabel/raw/literMin/source` 等派生字段，OilDashboard 不再拼文案；⑤ `src/lib/window.ts` 统一上海时钟/日历/倒计时/到期标/进度，删 `ADJUST_WINDOW_DAYS*`/`elapsedRatio` 死策略，`holidays.json` 移到 `src/lib/holidays.json`；⑥ `themes.ts` 主题目录含 `dot`，守卫/首屏脚本/默认主题/色点全部派生，删 CSS `--dot-*` 与 `[data-skin]` 背景表。验证：`npm test` 36/36、`typecheck`、`build` 通过；`.taste-skill/check-oil-cache.mjs` 集成 13 项全过（并发 31 省/公告 6/腾讯 1/日 K 3；趋势失败 stale+60、冷却 0 上游、force 穿透；零售失败回退 31 省 stale 且冷却不重抓；日 K 缺 SC 首轮与缓存命中均 stale+封顶 60）；本地 prod 3210 冷 923ms（31 省真实抓取）、热 50/3ms、`?refresh=1` 790ms（只刷趋势，零售 `fetchedAt` 不变）；页面 SSR 含 `grade__forecast`；无头 Chrome 旧 113 项 UI 断言 104 过，余 9 项全是脚本硬编码了 12/23 的旧实时数字/「后天」标（今日 12/24 应显示「明天」、吨价 259、95# 0.14–0.25 元/L、50L 6.75–12.30 元等，均与当前 API 自洽）；7 套主题色点从目录写入 `--skin-dot` 实测全部生效。
- look 检查：七套皮肤 `preview/skin-{wasteland,cyber,diesel,liquid,lamp,warm,mono}.jpg` 已由 `.taste-skill/previews.mjs` 重新生成并目视确认（柴油朋克齿轮、液态金属流体团与扫光、极简未来黑白灰、赛博天际线/数字、废土飘尘）；`preview/skin-paper.jpg` 已删。
- `next.config.ts` 设了 `devIndicators: false`，预览截图里不再有 Next 开发角标。

## 已知限制 / 待办
- 调价预测基于公开免费行情接口（实时只走腾讯 `qt.gtimg.cn`，日 K 走新浪 `stock2.finance.sina.com.cn`；2026-12-24 实测 ECS 机房 IP 访问新浪实时 `hq.sinajs.cn` 403 且 TTFB ~5.15s、东财 `push2` TLS 被断，两路实时兜底已删）与官方公告解析，接口字段/反爬可能变化；失败时 5 分钟冷却 + 回退上次趋势缓存并标 `stale`，无缓存则 `trend: null`（页面显示“预测暂时没算出来”，今日油价不受影响）。
- 政策调控（如 2026 年多轮“调控后实际上调”）无法由模型提前预测：预测态只能给机制测算值并降置信度，官方公告态展示实际值；`holidays.json` 需每年国务院公布下一年放假安排后补录（当前含 2024–2027），否则新年份按周一至周五近似。
- 无数据库，缓存都在 `globalThis.__oilSnapshots`，进程重启后首请求会重新抓 31 省 + 官方公告 + 日 K，可能慢 1–2 秒；未做调价历史曲线/持久化。
- 零售抓取每省用 `AbortController` 10s 超时，首轮并发 31 省、失败省顺序重试一次；超时后后台请求可能仍在收尾，别调高自动刷新频率。日 K 部分源失败会以 `partial` 缓存并持续标 stale 至下次成功刷新（6h TTL 或 `force`）。
- 解析依赖省页旧 DOM `#youjia dl`，源站改版会失败 → 回退 last-good 缓存并展示 stale 横幅；届时改 `src/lib/retail/index.ts#parseProvincePrices` 或换官方源。
- Git 仓库：`https://github.com/wpyechao/oil.git`，默认/跟踪分支 `main`，仓库级身份 `wpyechao <37333513+wpyechao@users.noreply.github.com>`；已推送到 `origin/main`。提交信息用中文，用户说“提交代码”= commit + push。

## 线上部署（ECS）
- 公网入口：`https://oil.impyc.cn:8443`；SSH 别名 `fund-ecs`（`root@47.117.183.134`）。阿里云 DNS `oil` A 记录已指向 `47.117.183.134`（TTL 600，`impyc.cn` 区，acme.sh `dns_ali` 凭据在 `/root/.acme.sh/account.conf` 的 `SAVED_Ali_Key/Secret`，别打印）。
- 目录：`/opt/oil`，`git clone https://github.com/wpyechao/oil.git`，`origin/main`；ECS 可直连 GitHub（HTTPS 与 `ssh.github.com:443` 都通）。
- systemd：`oil.service` → `/usr/local/bin/node /opt/oil/node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3002`（`MemoryMax=1000M`）。`3001` 属 `fund-genius`，别占；ECS 只有 1.7G 内存 + 4G swap，不要并发跑构建。
- Nginx：`/etc/nginx/conf.d/oil.conf`，`8443 ssl` 反代 `127.0.0.1:3002`，`server_name oil.impyc.cn`，`proxy_read_timeout 90s`（31 省并发抓取较慢）；证书 `/etc/nginx/certs/oil-impyc.crt` / `.key`，`/root/.acme.sh/acme.sh --issue --dns dns_ali -d oil.impyc.cn --keylength ec-256` 后用 `--install-cert ... --reloadcmd "systemctl reload nginx"` 安装，acme cron 自动续期。同机 `fund-genius`、`ha`、`vr` 共用 8443，别动它们配置；443 不启用。
- 部署脚本：仓库 `deploy/deploy-remote.sh`（首次 `git clone` 后执行 `ssh fund-ecs "bash /opt/oil/deploy/deploy-remote.sh"`；脚本依次 git fetch/pull、npm ci、build、缺证书才签、安装 `deploy/oil.service` 与 `deploy/nginx-oil.conf`、重启服务并轮询 `127.0.0.1:3002/api/oil` 与 `https://oil.impyc.cn:8443/api/oil` 返回 200）。本地改动先 commit + push，再上 ECS 跑脚本。
- 验证：本机 `Invoke-WebRequest https://oil.impyc.cn:8443/` 与 `/api/oil`（31 省、`stale` 非 true）；ECS 上 `curl -s http://127.0.0.1:3002/api/oil`、`journalctl -u oil -n 50`。
- 当前状态（2026-12-24 卡顿修复上线）：ECS `/opt/oil` HEAD `353c2d9`；`oil.service`/`nginx`/`fund-genius` 均 active；证书 Let's Encrypt YE2，到期 2027-03-23，acme 下次续期 2027-02-21（dns_ali 自动续期 + reload nginx，root crontab 已有 `acme.sh --cron`）；公网实测 `https://oil.impyc.cn:8443/` 200/282ms、`/api/oil` 200/20–57ms、`?refresh=1` 185ms（只刷趋势、零售不变），31 省、浙江 7.99/8.49/9.99/7.67、无 stale；预测 forecast/model、12月24日 24:00、第 10/10 工作日、下调 257 元/吨区间 182–332、95# 区间 0.13–0.24 点值 0.189、0# 区间 0.15–0.27 点值 0.210、置信度 92%、行情截至 11:50；ECS 本机 `/api/oil` 4ms、`/` 25ms。ECS 进程 RSS：oil 约 160MB。**注意**：本机 `curl.exe`（Schannel）与 `Invoke-WebRequest` 连 8443 均会被 reset，但 Node/OpenSSL 握手正常（TLSv1.3），公网验证用 `node .taste-skill/check-prod.mjs` 或 SSH 到 ECS 用 `curl` 自测。
