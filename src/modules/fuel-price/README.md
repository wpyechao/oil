# 60s fuel-price 模块（按需引入）

- 来源：`vikiboss/60s` @ `c09331e6f6adb28c8ed55149642c398887850d24`（MIT，见 `LICENSE-60s.txt`）
- `fuel-price.module.ts`：上游原文件，未改动
- `regions.json`：从上游 3078 条地区映射裁剪为页面支持的 31 个省级地区
- `src/common.ts`：仅提供该模块用到的 `Common.chromeUA / buildJson / localeTime`
- `src/types/oak.d.ts`：仅保留该模块需要的 `RouterMiddleware` 类型

调用方式：`src/lib/oil.ts` 通过 `serviceFuelPrice.handle()` 传入最小 ctx，一次请求解析一个省。
