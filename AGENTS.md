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

> 接手或上下文压缩后先读这份，再看 `README.md`。更新时间：2026-12-23。

## 是什么
- 目录：`C:\Users\pingy\Desktop\proj\oil`；Codex 项目标签「爱老虎油」（`c220586e-8ad6-442b-9b0a-2174ec167dac`）。
- 技术栈：Next.js 16 App Router + React 19 + TypeScript + Recharts 3 + lucide-react；无数据库。
- 页面内容：全国 31 省 92/95/98/0# 最高零售价、下次调价倒计时与临近「今天/明天/后天」标、预计涨跌（主视觉折合元/L，附元/吨原口径）、估算置信度、加 50L 花费变化、加 200 元油量变化、按 7.8L/100km 换算的多跑/少跑公里数、31 省 92# 排行、7 套皮肤。默认地区浙江、油品 95#；地区与皮肤都在顶部导航栏下拉切换；口径/来源/免责等小字收进 `InfoTip` 图标，页面只留核心数字。

## 数据链路（关键）
- `/`（`src/app/page.tsx`，`dynamic = 'force-dynamic'`）→ `src/lib/oil.ts#getOilSnapshot` → 按需引入的 60s 模块 `src/modules/fuel-price/fuel-price.module.ts`（`vikiboss/60s@c09331e`，MIT 原文件）→ 并发抓 31 个省页 `http://www.qiyoujiage.com/{省页}` → `OilSnapshot`。
- **不要整仓引入 60s**（之前复制全仓并装了 wrangler 等一堆依赖，被要求撤回）。只保留：模块原文件、裁剪为 31 省的 `regions.json`、`src/common.ts` 最小适配（chromeUA/buildJson/localeTime）、`src/types/oak.d.ts`（只声明用到的 `RouterMiddleware` 类型）。运行时只多一个依赖 `cheerio`。
- 缓存：60s 模块自身 1h/省；`oil.ts` 快照缓存 10 分钟（globalThis）；抓取失败回退上次快照并标 `stale: true`；每省 `withTimeout` 10s 且失败重试一次；`/api/oil?refresh=1` 带 `force-update=1` 强刷 31 省（手动按钮用，别自动高频调）。
- 地区映射：`PROVINCE_NAMES`（`src/lib/types.ts`）与 `regions.json` 31 条一一对应。注意：陕西=`/shanxi-3.shtml`、山西=`/shanxi.shtml`。qiyoujiage 首页已改版、没有 `#youjia`；60s 走的是省页旧结构（`#youjia dl`、`#youjiaCont`），**别改成解析首页**。
- 口径：展示各省最高零售价，不是油站实价；「预计涨跌」是第三方机构测算，非官方，最终以国家发改委公告为准。

## 计算与置信度（产品定义，非真实概率）
- `src/lib/calc.ts`
  - `getWindowClock`：从下次调价 ISO 和当前时间算 14 天窗口进度；`confidence = round(55 + 40 × elapsedRatio)`，过点封顶 95。这是纯展示启发式，无模型/回测，页面已注明「不是模型预测」。
  - `getDueTag(nextISO, nowMs)`：按 Asia/Shanghai 日差返回 `今天/明天/后天/null`，用于 hero 日期旁的 `.due-tag`（当前 12/24 24:00 窗口在 12/23 显示「后天」）。
  - `AVG_FUEL_PER_100KM = 7.8`、`rangeToKm(range)`（`× 100 / 7.8`）：把 200 元油量差换成续航多跑/少跑公里，测算面板第三列展示「续航 · 7.8L/100km」。
  - `getCostImpact`：按当前选中油品的价格算每升区间、加 50L 花费变化、加 200 元油量变化。颜色：`down` 用 `--down`（绿）、`up` 用 `--up`（红）。预计涨跌主视觉 `.trend__headline` 是大字「预计下调 + 0.25–0.30 元/L」，`.trend__tonnage` 小字保留「约 330 元/吨」。
  - 文案「12月24日24时调整」→ `nextISO = 2026-12-24T16:00:00.000Z`（北京时间 12/25 00:00），`nextLabel = 12月24日 24:00`；年份按上海时区解析，已过则 +1 年。
- 倒计时客户端每秒 `setInterval`；SSR 首帧显示 `--`，挂载后填充，避免 hydration 不一致。

## 页面与皮肤
- `src/components/OilDashboard.tsx`（client）：`data/error/loading/now/theme/provinceName/grade`；localStorage 键：`oil-theme`、`oil-province`、`oil-grade`；默认 `provinceName = '浙江'`、`grade = '95'`、`theme = 'lamp'`，挂载后读 localStorage / `documentElement.dataset.theme` 恢复（旧缓存可能仍是 92#）。地区与皮肤统一用 `src/components/NavSelect.tsx` 自绘下拉（无原生 `<select>`、无原生 outline）：`.nav-field[data-value]` 内 `<button class="nav-field__trigger">`（`.nav-field__ico` 24px 图标块：地区 MapPin / 皮肤 `.nav-field__dot[data-skin]` 色点 + `.nav-field__value` + 旋转 `.nav-field__chev`）与弹出 `.nav-menu`（`role="listbox"`、`role="option"`、`aria-expanded/selected`；主题菜单 `.nav-menu--themes` 带色点/说明 `.nav-menu__note`/选中 Check，地区菜单 `.nav-menu--regions` 桌面 3 列、手机 4 列且当前省滚入可视区）。键盘：ArrowUp/Down/Home/End/Enter/Space/Escape/Tab，外部 pointerdown 关闭，Escape 关闭并还焦点给触发器。皮肤只存 localStorage（`chooseTheme` 仅更新 state、`documentElement.dataset.theme`、`localStorage`），**不写 URL、不改 history、不解析 `?theme=`**，旧 theme 参数直接忽略；地区/油品同样落 localStorage。`src/app/layout.tsx` 首屏 `themeScript` 只读 `localStorage.getItem('oil-theme')`（合法 id：`wasteland/cyber/diesel/liquid/lamp/mono/warm`）防闪烁。柱状图 `onSelect` 直接复用 `chooseProvince`。
- 皮肤 token 全在 `src/app/globals.css` 的 `:root[data-theme=...]`，`src/lib/themes.ts#THEMES` 固定顺序：`wasteland` 机械废土 → `cyber` 赛博朋克 → `diesel` 柴油朋克 → `liquid` 液态金属 → `lamp` 工业灯箱（默认） → `warm` 极简未来·黑 → `mono` 极简未来·白。`paper` 报刊已删（2026-12-23 用户要求干掉），别再捡回来。颜色/字体统一走 token，别在组件里写死。id `mono`/`warm` 是历史键名（分别对应未来白/未来黑），为兼容旧 localStorage 不再改 id。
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
- 开发：`npm run dev -- -p 3210`（默认 3000）。**只需 Next 一个进程**，60s 模块在进程内按需调用，不用另起 60s 服务。
- 类型检查：`npm run typecheck`；生产：`npm run build` → `npm run start -- -p 3210`。
- 验收记录（2026-12-23 第四轮：7 套皮肤 / 主题四字重命名 / 新增柴油朋克与液态金属 / 极简未来·黑·白纯黑白灰 / 废土赛博追加关键词细节 / 非未来皮肤拟物动效）：`/api/oil` 31 省正常，当期 trend = `12月24日 24:00` 预计下调 330 元/吨、折合 0.25–0.30 元/L。Headless Chrome **113 项断言**（脚本 `.taste-skill/verify.mjs`，走 `http://localhost:3000/`）：默认浙江/灯箱、日期旁「后天」标、默认选中 95#、浙江四油品 7.99/8.49/9.99/7.67、主视觉 `预计下调 | 0.25–0.30元/L | 约 330 元/吨`、50L 少花 12.50–15.00 元、200 元多加 0.71–0.86 L、续航多跑 9.2–11.1 km、倒计时跳秒、窗口 91%/置信 91%；自绘 Select（无原生 `<select>`、2 触发器、图标块 + Chevron、7 项主题顺序 `wasteland/cyber/diesel/liquid/lamp/warm/mono` 对应 机械废土/赛博朋克/柴油朋克/液态金属/工业灯箱/极简未来·黑/极简未来·白、7 段说明文案、Escape 关闭还焦点、点击外部关闭、键盘选湖南、31 省 3 列网格）；皮肤只写 `localStorage` 且 `location.search === ''`，旧 `?theme=cyber` 被忽略；390/320 单行 header ≤52px、三控件不重叠、刷新仅图标、主题弹层 7 项/地区 4 列在视口内、320 隐藏 `.brand__text`；390 选极简未来·黑（warm）与 320 保持选中且 URL 无 theme；七套皮肤逐个切换 token/名称/localStorage 并在 981/1024 审计 InfoTip 不裁切；**拟物动效审计**：机械废土 `wt-dust/wt-hazard/wt-beacon/wt-spin/wt-fill`、赛博 `cy-beam/cy-scan/cy-neon/cy-glitch/cy-pulse/cy-flow`、柴油 `dp-gear/dp-pipe/dp-lamp/dp-rail/dp-flow`、液态 `lm-mark/lm-blob/lm-flow/lm-ring/lm-text/lm-drop`、灯箱 `lp-tube/lp-flow/lp-sheen/lp-gloss/lp-ring/lp-clock` 均生效；极简未来·黑/白页面内 `animationName` 全部为 `none`（无拟物动效）零 error。
- look 检查：七套皮肤 `preview/skin-{wasteland,cyber,diesel,liquid,lamp,warm,mono}.jpg` 已由 `.taste-skill/previews.mjs` 重新生成并目视确认（柴油朋克齿轮、液态金属流体团与扫光、极简未来黑白灰、赛博天际线/数字、废土飘尘）；`preview/skin-paper.jpg` 已删。
- `next.config.ts` 设了 `devIndicators: false`，预览截图里不再有 Next 开发角标。

## 已知限制 / 待办
- 未部署、无线上地址；部署需要能访问 `http://www.qiyoujiage.com` 的 Node 运行时（serverless 冷启动会 31 连抓，需评估）；无持久化，调价历史/曲线未做。
- 60s 模块上游 `fetch` 无超时，由 `oil.ts` 的 `withTimeout` 兜底；超时后的后台请求可能仍在跑，别调高自动刷新频率。
- 解析依赖省页旧 DOM，源站改版会失败 → 回退 last-good 缓存并展示 stale 横幅；届时更新 vendor 模块或改用官方源。
- 预测/置信度都非官方口径；要严谨可加发改委通知校验、机构预测对比。
- Git 仓库：`https://github.com/wpyechao/oil.git`，默认/跟踪分支 `main`，仓库级身份 `wpyechao <37333513+wpyechao@users.noreply.github.com>`；已推送到 `origin/main`。提交信息用中文，用户说“提交代码”= commit + push。

## 线上部署（ECS）
- 公网入口：`https://oil.impyc.cn:8443`；SSH 别名 `fund-ecs`（`root@47.117.183.134`）。阿里云 DNS `oil` A 记录已指向 `47.117.183.134`（TTL 600，`impyc.cn` 区，acme.sh `dns_ali` 凭据在 `/root/.acme.sh/account.conf` 的 `SAVED_Ali_Key/Secret`，别打印）。
- 目录：`/opt/oil`，`git clone https://github.com/wpyechao/oil.git`，`origin/main`；ECS 可直连 GitHub（HTTPS 与 `ssh.github.com:443` 都通）。
- systemd：`oil.service` → `/usr/local/bin/node /opt/oil/node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3002`（`MemoryMax=1000M`）。`3001` 属 `fund-genius`，别占；ECS 只有 1.7G 内存 + 4G swap，不要并发跑构建。
- Nginx：`/etc/nginx/conf.d/oil.conf`，`8443 ssl` 反代 `127.0.0.1:3002`，`server_name oil.impyc.cn`，`proxy_read_timeout 90s`（31 省并发抓取较慢）；证书 `/etc/nginx/certs/oil-impyc.crt` / `.key`，`/root/.acme.sh/acme.sh --issue --dns dns_ali -d oil.impyc.cn --keylength ec-256` 后用 `--install-cert ... --reloadcmd "systemctl reload nginx"` 安装，acme cron 自动续期。同机 `fund-genius`、`ha`、`vr` 共用 8443，别动它们配置；443 不启用。
- 部署脚本：仓库 `deploy/deploy-remote.sh`（首次 `git clone` 后执行 `ssh fund-ecs "bash /opt/oil/deploy/deploy-remote.sh"`；脚本依次 git fetch/pull、npm ci、build、缺证书才签、安装 `deploy/oil.service` 与 `deploy/nginx-oil.conf`、重启服务并轮询 `127.0.0.1:3002/api/oil` 与 `https://oil.impyc.cn:8443/api/oil` 返回 200）。本地改动先 commit + push，再上 ECS 跑脚本。
- 验证：本机 `Invoke-WebRequest https://oil.impyc.cn:8443/` 与 `/api/oil`（31 省、`stale` 非 true）；ECS 上 `curl -s http://127.0.0.1:3002/api/oil`、`journalctl -u oil -n 50`。
- 当前状态（2026-12-23 首次部署完成）：ECS `/opt/oil` HEAD `936c798`（加后续文档提交）；`oil.service`/`nginx`/`fund-genius` 均 active，nginx -t 通过；证书 Let's Encrypt YE2，到期 2027-03-23，acme 下次续期 2027-02-21（dns_ali 自动续期 + reload nginx，root crontab 已有 `acme.sh --cron`）；公网实测 `https://oil.impyc.cn:8443/` 200、`/api/oil` 200（31 省、浙江 95# 8.49、预计下调 330 元/吨、0.25–0.30 元/L、无 stale），同机 `ha`/`vr` 200、`fund-genius` 307。ECS 进程 RSS：oil 约 150MB。本机 PowerShell `Invoke-WebRequest` 对 8443 会报 SSL 错，用 `curl.exe` 实测即可。
