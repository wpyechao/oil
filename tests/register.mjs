import { registerHooks } from 'node:module'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('@/')) {
      const base = path.resolve('src', specifier.slice(2))
      const target = existsSync(`${base}.ts`)
        ? `${base}.ts`
        : existsSync(path.join(base, 'index.ts'))
          ? path.join(base, 'index.ts')
          : base
      return nextResolve(pathToFileURL(target).href, context)
    }
    if (
      (specifier.startsWith('./') || specifier.startsWith('../')) &&
      context.parentURL?.endsWith('.ts') &&
      !path.extname(specifier)
    ) {
      return nextResolve(`${specifier}.ts`, context)
    }
    return nextResolve(specifier, context)
  },
})
