# 爱老虎油 · 油价观测站

全国 31 省今日油价 + 下次调价倒计时、实时原油行情调价预测与影响测算。一个 Next.js 页面，今日油价由本地零售快照模块解析 `qiyoujiage.com` 省页，调价预测由服务端按 10 个工作日机制实时测算。

线上地址：<https://oil.impyc.cn>

## 功能

- **今日油价**：导航栏下拉切换 31 省（默认浙江），92# / 95# / 98# / 0# 最高零售价；每个标号价格下方带小字预计涨跌（公告发布后显示官方结果）；油品默认选中 95#，点击油品卡切换测算口径。
- **下次调价**：倒计时到「12月24日 24:00」这类窗口点，附本轮周期进度条；临近时在日期旁自动加「今天 / 明天 / 后天」标。
- **预计涨跌**：服务端以布伦特 / WTI / 上海原油 SC 实时行情按 10 个工作日移动均价测算，折合当前标号的元/L 区间与元/吨点值；官方公告发布后直接切换为官方结果（含调控后实际值）。预计搁浅时主视觉直接放大「预计搁浅」与「未达 50 元/吨调整线」（官方搁浅为「本次不作调整」），不再展示 0 元大数字；影响测算合并为一句说明。
- **估算置信度**：环形仪表盘；按周期进度、数据质量、50 元/吨阈值安全度、多源一致度、政策稳定度、节假日日历六因子加权计算，非官方概率；官方公告态显示 100%。窗口跨入尚未配置节假日安排的年份（如 2028）时，置信度下调并在数字旁提醒“YYYY 年节假日未配置”。
- **调价影响测算**：加 50L 少花/多花多少钱、加 200 元多加/少加多少升，并按 7.8 L/100km 平均油耗换算多跑/少跑多少公里。
- **全国对比**：31 省 92# 相对全国均价的差值条（Recharts），0 线为 31 省均价，Y 轴左侧为省名与现价，柱端不再叠加价格标签；点击柱条直接切省。移动端默认折叠为最高/最低 5 省 + 当前省，可展开全部 31 省。
- **七套皮肤**：机械废土 / 赛博朋克 / 柴油朋克 / 液态金属 / 工业灯箱 / 极简未来·黑 / 极简未来·白，导航栏下拉切换；皮肤只存 localStorage，不写 URL 参数，所选省份、油品同样记在 localStorage。地区/皮肤下拉为自绘 Select（图标块 + 箭头 + 主题色点/说明 + 选中勾，支持完整键盘操作与 `listbox` 语义），无原生 `<select>` 与原生 outline。
- **主题细节与动效**：每套皮肤按自身关键词保留专属元素（锈蚀钢铁、霓虹都市数字、重型机械与黄铜、银色流体、工业灯箱玻璃灯管、黑白灰极简）与拟物动效：废土是风沙漂移、警示带慢爬、信标呼吸与仪表刻度环；赛博是光束下扫、天际线呼吸、霓虹偶闪与价格轻跳；柴油是重型齿轮对转、压力灯呼吸、黄铜反光与铜管暖光；液态是徽记流体形变、镜面扫光、金属滴悬浮与铬字流动；灯箱是 hero 扫光、面板灯管偶闪、仪表环与倒计时暖光。循环节奏在 2–22s 档位、幅度可感知，离屏/后台自动暂停、`prefers-reduced-motion` 降级；极简未来·黑/白保持静止，仅保留按压/悬停等功能反馈。切换皮肤是斜向擦除揭示：旧皮肤定格，新皮肤从左上往右下被一条白芯 + 主题色光晕的光刃揭开（View Transitions 新旧快照各挂斜向 mask、缝里透出跟随进度移动的光带，114°、720ms；极简未来·黑用白光、白用墨色），不支持 View Transitions 的浏览器退回纯 CSS 即时换肤 + 光刃；`prefers-reduced-motion` 直接换肤不播动画。
- **排版与图标**：标题中文用 Noto Sans SC 700 子集（`public/fonts/noto-sans-sc-display-700.woff2`，按实际标题用字裁剪约 18KB，缺失字回退系统字体），拉丁/数字继续走各皮肤 display/num 字体；正文行高 1.6、中文小字 ≥12px；Lucide 图标线宽统一 1.8。
- **移动端**：顶部导航栏固定单行（320px 也不换行），地区/皮肤/刷新三个控件一行排开；地区菜单自动切 4 列网格。页面锁定缩放（viewport `maximum-scale=1` + `touch-action: pan-y` + iOS `gesturestart`/多指 `touchmove` 拦截），保留单指纵向滚动。
- **下拉刷新**：手机端在页面顶部单指下拉，整页按阻尼跟手位移，顶部露出状态胶囊（下拉刷新 → 松开刷新 → 正在刷新… → 已刷新 / 刷新失败），七套皮肤各有对应的材质细节；松手未过阈值自动回弹，过阈值调用同一个 `/api/oil?refresh=1`（只强刷预测，31 省仍吃缓存）。仅 `scrollY = 0` 时生效，页面滚到中段不会误触；`overscroll-behavior-y: none` 屏蔽浏览器原生整页刷新，`prefers-reduced-motion` 自动降级。
- **添加到主屏幕**：石墨钢灰底 + 锈红油滴 + 三道黑虎纹的独立 App 图标（无圆环、无刻度、无文字、无 ¥；`src/app/icon.svg` 为母版，`src/app/apple-icon.png` 180×180、`public/icons/icon-192.png`、`icon-512.png` 均由它直接光栅化，全部不透明），配套 `manifest.webmanifest`（standalone、主题色 `#0a1512`、512 同时声明 `maskable`）；主屏名称「爱老虎油」。iOS 不吃 SVG，必须靠 `apple-touch-icon`，否则只会显示标题首字。
- **说明收纳**：全页只保留 2 处 `ⓘ`（顶栏来源/缓存、置信度六因子；悬停或键盘聚焦查看，手机端固定底部气泡）；其余来源与预测口径直接写在页脚，面板不再设重复小标签。

## 快速开始

要求 Node.js 22+（实测 24.13）。

```bash
npm install
npm run dev -- -p 3210
# 打开 http://localhost:3210
```

生产：

```bash
npm run build
npm run start -- -p 3210
```

测试（Node 24 原生运行 TS，无需额外测试框架）：

```bash
npm test        # 纯测算 / 快照策略 / 省页解析 / 窗口日历 / 标号投影 / 主题目录
npm run typecheck
```

只需要 Next 一个进程，零售快照、调价预测与缓存都在进程内完成。

线上部署（阿里云 ECS + systemd + Nginx + acme.sh）见 `deploy/` 目录与 `AGENTS.md` 的「线上部署（ECS）」。

## 皮肤

默认皮肤工业灯箱，下拉固定顺序：**机械废土 → 赛博朋克 → 柴油朋克 → 液态金属 → 工业灯箱 → 极简未来·黑 → 极简未来·白**。切换皮肤只写 `localStorage`（键 `oil-theme`）与 `documentElement.dataset.theme`，不读写 URL；首屏只有内联脚本读 localStorage 防闪烁。切肤转场优先用 View Transitions 斜向擦除揭示（`OilDashboard#chooseTheme` → `document.startViewTransition` + `flushSync`，CSS 在 `globals.css` 末尾「Theme switch — view transition reveal」段：旧皮肤保持、新皮肤被光刃扫开后揭示）；不支持时退回 `.theme-sweep` 即时换肤 + 光刃（按递增 key 重挂，首次加载不播）。地区下拉默认浙江。

| 机械废土 `wasteland` | 赛博朋克 `cyber` |
| --- | --- |
| ![机械废土皮肤](preview/skin-wasteland.jpg) | ![赛博朋克皮肤](preview/skin-cyber.jpg) |

| 柴油朋克 `diesel` | 液态金属 `liquid` |
| --- | --- |
| ![柴油朋克皮肤](preview/skin-diesel.jpg) | ![液态金属皮肤](preview/skin-liquid.jpg) |

| 工业灯箱 `lamp` | 极简未来·黑 `warm` |
| --- | --- |
| ![工业灯箱皮肤](preview/skin-lamp.jpg) | ![极简未来·黑皮肤](preview/skin-warm.jpg) |

| 极简未来·白 `mono` | |
| --- | --- |
| ![极简未来·白皮肤](preview/skin-mono.jpg) | |

各皮肤按关键词扩展专属元素：

- **机械废土**（锈蚀 / 钢铁 / 荒芜）：金属灰拉丝底、暗红警示斜纹、四角铆钉、斜切划痕战损、右下锈蚀斑、警示灯；动效是全页风沙 9s 漂移（幅度 ±52px、不透明度 0.58–0.86）、hero 警示带 6.5s 慢移、信标 3.6/4.2s 呼吸、仪表刻度环 16s 慢转、进度条斜纹 4.8s 流动。
- **赛博朋克**（霓虹 / 都市 / 数字）：单一青色主色徽记、青紫霓虹描边、数字都市天际线、`0x7F / 24H` 数字读数、分段进度条；动效是 8s 光束下扫（36vh 青紫渐变）、天际线 6s 呼吸、品牌字 7s 偶闪、选中价 6s 轻跳、进度条 2.6s 分段流动、到期标 3.2s 呼吸；扫描线仍静止。
- **柴油朋克**（重型机械 / 复古科技）：黄铜铆钉导轨、铆接黄铜品牌章、旋转大齿轮、压力表呼吸灯、铆钉面板与铜管、虚线仪表环、通风栅格；动效是 hero 大齿轮 22s、仪表环 16s 反向慢转、压力灯 3.4s 呼吸、品牌黄铜反光 6s、面板铜管暖光 4.6s、选中卡指示灯 3.2s、进度条高光 3.8s。
- **液态金属**（银色 / 流体 / 精密）：铬银流光边线、不规则液态金属品牌滴、液态渐变胶囊标签、玻璃管进度条、液态铬数字、镜面环、trend 卡片镜面液滴；动效是徽记 6s 流体形变、hero 镜面 8s 轻扫、液滴 5s 悬浮、仪表镜面环 14s、倒计时铬字 7s、进度条 4.4s 铬流，大流体团仍静止。
- **工业灯箱**（玻璃 / 灯管 / 金属框）：琥珀径向光、顶部警示条、四角框与凿边标签、面板灯管、倒计时呼吸光晕；动效是 hero 扫光 6s、三块面板灯管 6s 错相偶闪（延迟 0/-2/-4s）、仪表环 16s、倒计时暖光 4.8s、品牌章高光 5.2s、选中卡刻度灯管 5.4s、进度条高光 4.2s。
- **极简未来·黑 / 白**（黑白灰）：纯黑白灰无彩色、极简细线/同心环/点阵与胶囊标签、白/黑描边选中态；0 循环动效（`due-tag` 脉冲也关闭）。

所有动效均为 CSS keyframes，挂在伪元素/现有元素上；`visibilitychange` 切后台、`IntersectionObserver` 离屏（含 80px 预判）时暂停，全局 `prefers-reduced-motion: reduce` 降级为静态。

## 数据与口径

- **今日油价**：`src/lib/retail/` 直接并发抓取 `http://www.qiyoujiage.com/` 31 个省页并解析 `#youjia dl`（省页结构与解析沿用 `vikiboss/60s` 的 `fuel-price`，MIT）；省名与省页路径只在 `src/lib/regions.ts` 维护一份。展示各省最高零售价，实际油站挂牌可能更低。每省 10s 超时、失败重试一次，零售快照缓存 30 分钟。
- **调价预测**：服务端 `src/lib/trend/` 实时行情只走腾讯 `qt.gtimg.cn`（`v_hf_OIL` 布伦特、`v_hf_CL` WTI，GBK；ECS 机房 IP 访问新浪实时 `hq.sinajs.cn` 会 403 且拖 ~5s、东财 `push2` TLS 不通，这两路实时兜底已移除）；上海原油无实时报价时用新浪日 K 最新收盘。日 K 取新浪外盘 `OIL`/`CL`、内盘 `SC0`（6 小时缓存，ECS 可通）；按 10 个工作日窗口（`holidays.json` 含 2024–2027 法定节假日与调休上班日）对比上轮 10 个工作日原油均价，用 2024-03 至 2026-12 官方公告回测拟合的系数合成元/吨预测（布伦特 0.35 / WTI 0.25 / SC 0.40），套用 50 元/吨搁浅阈值；各标号按密度系数折算元/L（92# 1388、95# 1360、98# 1330、0# 1176 L/吨）。窗口落入未配置年份时工作日按周一至周五近似，并在置信度处提醒、封顶 60%。
- **官方公告**：国家发改委新闻发布列表与公告为主源，商务部石油市场管理网备用；公告发布后至生效前直接展示官方实际调价（含“调控后实际上调”），生效后进入下一轮预测。
- **缓存与刷新**：所有快照共用 `src/lib/snapshot.ts` 的快照获取 module（TTL + 5 分钟失败冷却 + 并发 single-flight + stale 回退），状态挂在 globalThis，无数据库。零售快照、趋势快照各缓存 **30 分钟**；官方公告缓存 10 分钟；日 K 缓存 6 小时（部分源失败时缓存命中仍保留 `stale` 标记）。点「刷新」/ 下拉刷新 / `?refresh=1` 带 `force` 只强刷趋势及其上游公告/行情，不会重抓 31 个省页。行情/公告源失败时回退上次趋势缓存并标 `stale`、下调预测置信度；无缓存则只影响预测展示，今日油价照常。零售失败同理：回退上次快照 + 5 分钟冷却。
- **置信度**：不是官方概率。预测态按 `周期进度 40% / 数据质量 20% / 阈值安全 15% / 多源一致 10% / 政策稳定 10% / 节假日日历 5%` 加权，再乘工作日进度阻尼 `0.55 + 0.45×p`；预测封顶 92%，政策调控/油价极端/降级源/节假日日历缺失另有上限（缺失时封顶 60% 并在置信度处提醒）。官方公告态固定 100%。InfoTip 展开各因子得分。
- 回测：`node scripts/backtest-trend.mjs` 会抓近两年官方公告与行情重算系数、权重及分工作日误差（当前正常轮汽油 MAE 约 42.5 元/吨、方向命中约 94%）。

## 结构

```
src/
  app/                  layout/page/api/globals.css/icon.svg
  components/           OilDashboard、NavSelect、ProvinceChart、ConfidenceGauge、WindowGauge、InfoTip
  lib/                  types.ts（领域类型+油品）、regions.ts（31 省目录单点）、format.ts（格式化）
                        snapshot.ts（快照获取策略）、window.ts + holidays.json（上海时钟/工作日历/倒计时/到期标）、
                        calc.ts（影响测算）、pull-refresh.ts（下拉阻尼常量与纯函数）、
                        oil.ts（组合零售快照与趋势快照）、themes.ts（主题目录单点）
  lib/retail/           index.ts（省页抓取+解析+零售快照策略）、LICENSE-60s.txt（解析来源 MIT）
  lib/trend/            facts.ts（外部事实形状）、market.ts（腾讯实时+新浪日K快照）、
                        official.ts（发改委/商务部公告快照）、model.ts（纯测算+置信度，无 IO）、
                        build.ts（采集组合器 buildTrend）、projection.ts（按标号的展示投影与文案）
tests/                  node:test 单测（register.mjs 解析 TS/别名，fixtures.mjs 公共夹具）
scripts/backtest-trend.mjs  模型系数/置信度回测脚本（需联网）
public/fonts/           Instrument Sans（OFL）、Noto Sans SC 700 标题子集（OFL）
preview/                七套皮肤预览截图
```

接口：`GET /api/oil` 返回当前快照；`GET /api/oil?refresh=1` 只强制刷新调价预测。

## 致谢

- [vikiboss/60s](https://github.com/vikiboss/60s)：`fuel-price` 省页解析（MIT，见 `src/lib/retail/LICENSE-60s.txt`）
- [qiyoujiage.com](http://www.qiyoujiage.com/)：油价与调价预告数据
- Instrument Sans（SIL OFL，见 `public/fonts/OFL.txt`）
- Noto Sans SC 700 标题子集（SIL OFL，按标题用字裁剪，说明见 `public/fonts/NOTO-SANS-SC-DISPLAY.txt`）
