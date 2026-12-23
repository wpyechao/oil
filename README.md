# 爱老虎油 · 油价观测站

全国 31 省今日油价 + 下次调价倒计时与影响测算。一个 Next.js 页面，数据经 60s 的 `fuel-price` 模块按需解析 `qiyoujiage.com`。

线上地址：<https://oil.impyc.cn:8443>

## 功能

- **今日油价**：导航栏下拉切换 31 省（默认浙江），92# / 95# / 98# / 0# 最高零售价；油品默认选中 95#，点击油品卡切换测算口径。
- **下次调价**：倒计时到「12月24日 24:00」这类窗口点，附本轮周期进度条；临近时在日期旁自动加「今天 / 明天 / 后天」标。
- **预计涨跌**：主视觉是折合元/L 区间，下方附原口径的元/吨幅度。
- **估算置信度**：环形仪表盘；按调价窗口时间进度换算（55% → 95%），不是模型回测，页面已注明。
- **调价影响测算**：加 50L 少花/多花多少钱、加 200 元多加/少加多少升，并按 7.8 L/100km 平均油耗换算多跑/少跑多少公里。
- **全国对比**：31 省 92# 横向排行（Recharts），点击柱条直接切省。
- **七套皮肤**：机械废土 / 赛博朋克 / 柴油朋克 / 液态金属 / 工业灯箱 / 极简未来·黑 / 极简未来·白，导航栏下拉切换；皮肤只存 localStorage，不写 URL 参数，所选省份、油品同样记在 localStorage。地区/皮肤下拉为自绘 Select（图标块 + 箭头 + 主题色点/说明 + 选中勾，支持完整键盘操作与 `listbox` 语义），无原生 `<select>` 与原生 outline。
- **主题细节与动效**：每套皮肤按自身关键词扩展专属元素（锈蚀钢铁、霓虹都市数字、重型机械与黄铜、银色流体、工业灯箱玻璃灯管、黑白灰极简）；非未来极简主题带少量拟物化 CSS 动效（齿轮/流体/霓虹/灯管闪烁/粉尘），极简未来·黑/白保持静止。
- **移动端**：顶部导航栏固定单行（320px 也不换行），地区/皮肤/刷新三个控件一行排开；地区菜单自动切 4 列网格。
- **说明收纳**：口径、来源与免责声明收进 `ⓘ` 提示（悬停或键盘聚焦查看；支持左/右/居中与上下弹出，手机端固定底部气泡），页面只留核心数字。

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

只需要 Next 一个进程，不需要单独启动 60s 服务。

线上部署（阿里云 ECS + systemd + Nginx + acme.sh）见 `deploy/` 目录与 `AGENTS.md` 的「线上部署（ECS）」。

## 皮肤

默认皮肤工业灯箱，下拉固定顺序：**机械废土 → 赛博朋克 → 柴油朋克 → 液态金属 → 工业灯箱 → 极简未来·黑 → 极简未来·白**。切换皮肤只写 `localStorage`（键 `oil-theme`）与 `documentElement.dataset.theme`，不读写 URL；首屏只有内联脚本读 localStorage 防闪烁。地区下拉默认浙江。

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

- **机械废土**（锈蚀 / 钢铁 / 荒芜）：金属灰拉丝底、暗红警示斜纹（缓慢爬行）、四角铆钉、斜切划痕战损、右下锈蚀斑、全页飘尘、警示灯闪烁、仪表环旋转、进度条斜纹流动。
- **赛博朋克**（霓虹 / 都市 / 数字）：扫描线与下扫光束、青紫霓虹描边、数字都市天际线、`0x7F / 24H` 与 `//SYS.0x` 数字读数、倒计时单位编号、霓虹闪烁品牌字、价格 glitch、分段流动进度条。
- **柴油朋克**（重型机械 / 复古科技）：黄铜铆钉导轨、铆接黄铜品牌章、旋转大齿轮、压力表呼吸灯、铆钉面板与顶部铜管流光、黄铜斜纹进度条、反转虚线仪表环、通风栅格。
- **液态金属**（银色 / 流体 / 精密）：铬银流光边线、不规则液态金属品牌滴、hero 大流体团与镜面流光、悬浮液滴、液态渐变胶囊标签、玻璃管进度条、液态铬渐变数字、旋转镜面环、面板液态扫光。
- **工业灯箱**（玻璃 / 灯管 / 金属框）：琥珀径向光、顶部警示条、四角框与凿边标签、金线流光、扫光呼吸、灯管随机闪烁、玻璃高光滑动、进度条流光、仪表虚线环旋转。
- **极简未来·黑 / 白**（黑白灰）：纯黑白灰无彩色、极简细线/同心环/点阵与胶囊标签、白/黑描边选中态；不做拟物动效（`due-tag` 脉冲也关闭）。

所有动效均为 CSS keyframes，并受全局 `prefers-reduced-motion: reduce` 降级。

## 数据与口径

- 来源：`http://www.qiyoujiage.com/` 各省页，经 `vikiboss/60s` 的 `fuel-price` 模块（MIT，`@c09331e`）抓取解析，按需只引入该模块与 31 省 `regions.json`。
- 服务端缓存 10 分钟；源站失败回退上次快照并标 stale；点「刷新」会触发 60s 强制更新（31 个省页各抓一次）。
- 展示的是各省**最高零售价**，实际油站挂牌可能更低；预计涨跌是第三方测算，最终以国家发改委公告为准。
- 置信度是页面内置的展示性估算（按 14 天调价窗口时间进度从 55% 映射到 95%），不代表真实概率。

## 结构

```
src/
  app/                  layout/page/api/globals.css/icon.svg
  components/           OilDashboard、NavSelect、ProvinceChart、ConfidenceGauge、WindowGauge、InfoTip
  lib/                  types.ts（类型+31省）、calc.ts（窗口/置信度/测算）、oil.ts（抓取缓存）、themes.ts
  modules/fuel-price/   60s fuel-price.module.ts + 31省 regions.json + 许可证/说明
  common.ts             60s 模块最小适配（chromeUA/buildJson/localeTime）
  types/oak.d.ts        60s 模块用到的 RouterMiddleware 类型声明
public/fonts/           Instrument Sans（OFL）
preview/                七套皮肤预览截图
```

接口：`GET /api/oil` 返回当前快照；`GET /api/oil?refresh=1` 强制刷新。

## 致谢

- [vikiboss/60s](https://github.com/vikiboss/60s)：`fuel-price` 模块（MIT，见 `src/modules/fuel-price/LICENSE-60s.txt`）
- [qiyoujiage.com](http://www.qiyoujiage.com/)：油价与调价预告数据
- Instrument Sans（SIL OFL，见 `public/fonts/OFL.txt`）
