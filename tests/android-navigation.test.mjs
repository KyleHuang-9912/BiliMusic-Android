import { test } from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'

// The Android shell merges the old home page into the profile page, so the
// bottom bar is driven by this table alone. Keep both platforms pinned here.
async function load(isAndroid) {
  const { outputFiles: [output] } = await build({
    entryPoints: ['src/app/navigation.ts'],
    bundle: true,
    write: false,
    format: 'esm',
    plugins: [{
      name: 'shell-stubs',
      setup(builder) {
        builder.onResolve({ filter: /services\/platform$/ }, () => ({ path: 'platform', namespace: 'platform-stub' }))
        builder.onLoad({ filter: /.*/, namespace: 'platform-stub' }, () => ({ contents: `export const isAndroid=${isAndroid}` }))
        builder.onResolve({ filter: /^lucide-react$/ }, () => ({ path: 'icons', namespace: 'icons-stub' }))
        builder.onLoad({ filter: /.*/, namespace: 'icons-stub' }, () => ({
          contents: 'const icon=()=>null; export { icon as Home, icon as Library, icon as ListMusic, icon as Radio, icon as Search, icon as UserRound };',
        }))
      },
    }],
  })
  return import(`data:text/javascript;base64,${Buffer.from(output.text).toString('base64')}`)
}

test('Android keeps three destinations: the search page becomes 主页, followed live creators sit in the middle, and the profile page becomes 我的', async () => {
  const { navigation, HOME_ROUTE, PROFILE_ROUTE } = await load(true)
  assert.deepEqual(navigation.map(item => [item.id, item.label]), [['搜索', '主页'], ['直播', '正在直播'], ['此刻', '我的']])
  assert.equal(HOME_ROUTE, '搜索')
  assert.equal(PROFILE_ROUTE, '此刻')
})

test('other platforms keep their destinations plus the live page and land on 此刻', async () => {
  const { navigation, HOME_ROUTE, PROFILE_ROUTE } = await load(false)
  assert.deepEqual(navigation.map(item => [item.id, item.label]),
    [['此刻', '此刻'], ['搜索', '搜索'], ['直播', '正在直播'], ['音乐库', '音乐库'], ['收藏库', '收藏库'], ['我的', '我的']])
  assert.equal(HOME_ROUTE, '此刻')
  assert.equal(PROFILE_ROUTE, '我的')
})
