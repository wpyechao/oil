import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_THEME,
  isThemeId,
  THEME_IDS,
  THEME_STORAGE_KEY,
  THEMES,
} from '../src/lib/themes.ts'

test('主题目录顺序、名称与默认值', () => {
  assert.deepEqual([...THEME_IDS], ['wasteland', 'cyber', 'diesel', 'liquid', 'lamp', 'warm', 'mono'])
  assert.deepEqual(
    THEMES.map((theme) => theme.name),
    ['机械废土', '赛博朋克', '柴油朋克', '液态金属', '工业灯箱', '极简未来·黑', '极简未来·白'],
  )
  assert.equal(DEFAULT_THEME, 'lamp')
  assert.equal(THEME_STORAGE_KEY, 'oil-theme')
  assert.ok(THEMES.every((theme) => theme.dot.length > 0))
  assert.equal(new Set(THEME_IDS).size, THEME_IDS.length)
})

test('主题守卫由目录派生', () => {
  for (const id of THEME_IDS) assert.equal(isThemeId(id), true)
  assert.equal(isThemeId('paper'), false)
  assert.equal(isThemeId(null), false)
})
