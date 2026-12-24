import test from 'node:test'
import assert from 'node:assert/strict'
import { parseProvincePrices } from '../src/lib/retail/index.ts'
import { isProvinceName, PROVINCE_NAMES, REGIONS } from '../src/lib/regions.ts'

const PAGE = `
  <div id="youjia">
    <dl>
      <dt>92号汽油</dt><dd>7.99</dd>
      <dt>95号汽油</dt><dd>8.49</dd>
      <dt>98号汽油</dt><dd>9.99</dd>
      <dt>0号柴油</dt><dd>7.67</dd>
    </dl>
  </div>
`

test('省页解析：四个标号价格齐全', () => {
  assert.deepEqual(parseProvincePrices(PAGE), { '92': 7.99, '95': 8.49, '98': 9.99, '0': 7.67 })
})

test('省页解析：多组 dl、空白与描述性前缀', () => {
  const html = `
    <div id="youjia">
      <dl><dt> 汽油 </dt><dd>7.99</dd></dl>
      <dl>
        <dt> 92号汽油 </dt><dd> 7.99 </dd>
        <dt> 95号汽油 </dt><dd>8.49</dd>
        <dt>98号汽油</dt><dd> 9.99 元/升 </dd>
        <dt>0号柴油</dt><dd>7.67</dd>
      </dl>
    </div>`
  assert.deepEqual(parseProvincePrices(html), { '92': 7.99, '95': 8.49, '98': 9.99, '0': 7.67 })
})

test('省页解析：缺标号、非数字或非正价格返回 null', () => {
  assert.equal(parseProvincePrices('<div id="youjia"><dl><dt>92号汽油</dt><dd>7.99</dd></dl></div>'), null)
  assert.equal(parseProvincePrices(PAGE.replace('<dd>7.67</dd>', '<dd>0</dd>')), null)
  assert.equal(parseProvincePrices(PAGE.replace('<dd>8.49</dd>', '<dd>--</dd>')), null)
  assert.equal(parseProvincePrices('<html><body>改版了</body></html>'), null)
})

test('31 省目录单点：名称与省页路径一一对应', () => {
  assert.equal(REGIONS.length, 31)
  assert.equal(new Set(REGIONS.map((region) => region.name)).size, 31)
  assert.equal(new Set(REGIONS.map((region) => region.path)).size, 31)
  assert.deepEqual([...PROVINCE_NAMES], REGIONS.map((region) => region.name))
  assert.equal(REGIONS.find((region) => region.name === '陕西')?.path, '/shanxi-3.shtml')
  assert.equal(REGIONS.find((region) => region.name === '山西')?.path, '/shanxi.shtml')
  assert.equal(REGIONS.find((region) => region.name === '浙江')?.path, '/zhejiang.shtml')
  assert.equal(isProvinceName('浙江'), true)
  assert.equal(isProvinceName('香港'), false)
  assert.equal(isProvinceName(null), false)
})
