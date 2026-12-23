// 60s fuel-price 模块只需要这个类型；运行时不会加载 @oak/oak。
declare module '@oak/oak' {
  export type RouterMiddleware<Route extends string = string> = (
    ctx: {
      state: { encoding?: string }
      request: { url: URL }
      response: { body?: unknown }
    },
    next: () => Promise<unknown>,
  ) => Promise<unknown>
}
