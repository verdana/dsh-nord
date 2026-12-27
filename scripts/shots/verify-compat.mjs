/**
 * 兼容性探针：把这枚插件在**当前这个 dsh 版本**上用到的每一个上游接口实测一遍。
 *
 *   node scripts/shots/verify-compat.mjs
 *
 * 和 `verify-settings.mjs` 的分工：那个走的是「插件自己那一页 + 字体选择器」这条功能
 * 路径，这个走的是「插件站在哪些上游接口上」这条版本路径 —— 主题 token、字体 token、
 * dock 槽位与它那条 `:has()` 规则、余额面板与「用量信息」座位、三枚插件样式表。
 * 升级 dsh 之后先跑这个，能过的接口就是真的还在，而不是「类型上还在」。
 *
 * 隔离 home（`.shot-lab/home`）与本地余额 mock，真实 home 全程不被触碰。配色偏好写成
 * `system`，于是两套调色板可以用 `emulateMedia` 各驱动一次。
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { zstdDecompressSync } from 'node:zlib'
import { hostOwnsFonts } from '../../lib/fonts.js'
import {
  createBalanceMock, dismissWelcome, dshVersion, ensureProfile, HOME, openPage, prepareHome, ROOT, sleep,
  startServer, stopServer, workspaceSlug, writeBalancePatch,
} from './lab.mjs'

/** 最早的夹具会话；真实 home 迁移到 v4 后它可能已经不在了。 */
const PREFERRED_SESSION_ID = 'session-21e5be96-b57d-4c7d-93bb-a887cbafc64a'
const PREFERRED_TITLE = 'dsh插件多方式安装测试脚本'
const REAL = join(homedir(), '.dsh')

/**
 * 找一个能铺进隔离 home 的会话夹具。
 *
 * 旧夹具是固定 id + 固定标题；dsh 0.2.1 把会话迁到了 v4 格式并删掉部分旧文件，
 * 所以固定夹具可能整个消失。这里保留旧夹具优先，找不到时退回到真实 home 里
 * 第一个「既有会话文件又有投影缓存」的会话，标题取自投影缓存——探针随后点击的
 * 就是侧栏显示的那一行，因此不必再把标题写死在脚本里。
 * @returns `{ id, title, source, projection }`
 */
function findSessionFixture() {
  const root = join(REAL, 'sessions', workspaceSlug(ROOT))
  const projectionOf = (id) => join(REAL, 'storages', 'session_projcache', 'sessions', `${id}.json`)
  /**
   * 一个会话的投影缓存里记着它的会话文件格式版本（`record.identity.formatVersion`，
   * 0.2.1 是 4）。按它去找同名文件，格式不匹配的副本 host 不会读——这正是固定
   * 夹具在迁移后「目录还在、行不出现」的原因。
   */
  const pick = (id) => {
    const projection = projectionOf(id)
    if (!existsSync(projection)) return undefined
    let formatVersion = 3
    try {
      formatVersion = JSON.parse(readFileSync(projection, 'utf8'))?.record?.identity?.formatVersion ?? 3
    } catch {
      return undefined
    }
    const names = [`session.v${formatVersion}.jsonl.zstd`, 'session.v4.jsonl.zstd', 'session.v3.jsonl.zstd']
    for (const name of names) {
      const source = join(root, id, name)
      if (!existsSync(source)) continue
      // 0.4.0-rc.1 的侧栏不再显示 origin=subagent/side 的会话（它们属于父会话的目录或右侧栏）。
      // 投影里没有可靠的 origin，所以只解码首行 header，不把整段对话载入内存。
      try {
        const bytes = readFileSync(source)
        const text = zstdDecompressSync(bytes).toString('utf8')
        const origin = JSON.parse(text.slice(0, text.indexOf('\n'))).origin
        if (origin === 'subagent' || origin === 'side') return undefined
      } catch {
        // 旧格式或损坏文件交给后面的实际加载逻辑判断；探针最终仍会断言会话行出现。
      }
      return { id, source, projection }
    }
    return undefined
  }
  /**
   * 这条会话用过模型没有。
   *
   * 「用量信息」那一行只在 `modelSelection.next` 有 provider 时渲染，而 `next` 是
   * `pending ?? lastUsed`：**新建的空白会话两者都是 null**，选它当夹具就等于让这道
   * 断言必然失败（与 dsh 版本无关，rc.2 与 rc.4 表现一致）。所以优先挑
   * 「投影缓存里记着 lastUsed」的会话。
   * @param projection - 该会话的投影缓存文件。
   * @returns 缓存里有没有一次真实请求留下的模型选择。
   */
  const hasUsedModel = (projection) => {
    try {
      return JSON.parse(readFileSync(projection, 'utf8'))?.record?.rows?.modelSelection?.val?.lastUsed != null
    } catch {
      return false
    }
  }
  const preferred = pick(PREFERRED_SESSION_ID)
  if (preferred !== undefined && hasUsedModel(preferred.projection)) return { ...preferred, title: PREFERRED_TITLE }
  const titled = []
  for (const id of readdirSync(root)) {
    const found = pick(id)
    if (found === undefined) continue
    const title = JSON.parse(readFileSync(found.projection, 'utf8'))?.record?.rows?.title?.val
    if (typeof title === 'string' && title.trim() !== '') titled.push({ ...found, title })
  }
  const used = titled.find((candidate) => hasUsedModel(candidate.projection))
  if (used !== undefined) return used
  if (preferred !== undefined) return { ...preferred, title: PREFERRED_TITLE }
  if (titled.length > 0) return titled[0]
  throw new Error(`找不到可用的会话夹具：${root} 下没有同时具备会话文件与投影缓存的会话`)
}

const fixture = findSessionFixture()
const SESSION_TITLE = fixture.title

/**
 * 旧会话历史里宣布过改动的序号。
 *
 * 0.4.0-rc.1 的「显示代码改动」默认开启，Deliverables 会为这些历史事件请求
 * `/api/changes.summary`。上游只为**当前存活的会话**保留明细，所以旧会话得到 404
 * 是设计内结果，界面收到后不显示那张已过期的改动卡片。浏览器仍会把这条 404
 * 记到 console，因此错误闸只放行与这份夹具历史事件一一对应的摘要请求。
 * @param source - 夹具会话的 v4 文件。
 * @returns 历史 `workspace/changes` 事件的序号集合。
 */
function historicalChangeSeqs(source) {
  try {
    const text = zstdDecompressSync(readFileSync(source)).toString('utf8')
    return new Set(text.trim().split('\n').map((line) => JSON.parse(line))
      .filter((event) => event.type === 'workspace/changes' && Number.isSafeInteger(event.seq))
      .map((event) => event.seq))
  } catch {
    return new Set()
  }
}

const historicalChanges = historicalChangeSeqs(fixture.source)

/** mock 返回的余额，用来确认读数已经到位。 */
const EXPECTED = '42.50'

/**
 * 主题层的抽样：`[token, 亮色, 暗色]`。覆盖三层里的每一层 —— alias（语义面）、
 * static（绕过 alias 的裸色阶）、specific（具名表面），外加那枚超出 Nord 十六色的
 * `faint` 台阶。
 */
const TOKENS = [
  ['--dsw-alias-bg-base', '#ECEFF4', '#2E3440'],
  ['--dsw-alias-label-primary', '#2E3440', '#ECEFF4'],
  ['--dsw-alias-label-tertiary', '#4C566A', '#8E9AAD'],
  ['--dsw-alias-brand-primary', '#5E81AC', '#88C0D0'],
  // error 与 done 文本都是 color-mix：自定义属性在计算样式里保留声明原文，所以这里比的是同一条式子
  ['--dsw-alias-state-error-primary', 'color-mix(in srgb, #bf616a 75%, #2e3440)', 'color-mix(in srgb, #bf616a 65%, #eceff4)'],
  ['--dsw-alias-state-done-primary', 'color-mix(in srgb, #b48ead 55%, #2e3440)', 'color-mix(in srgb, #b48ead 85%, #eceff4)'],
  ['--dsw-static-neutral-00', '#ECEFF4', '#2E3440'],
  ['--dsw-static-deepseek-500', '#5E81AC', '#88C0D0'],
  ['--dsw-specific-sidebar-fill', '#E5E9F0', '#3B4252'],
  ['--dsw-specific-input-major', '#ECEFF4', '#3B4252'],
  // 0.2.2 的空状态插画套件：六个 token 里取两枚代表（正片与细节线）
  ['--dsw-alias-illustration-surface', '#ECEFF4', '#434C5E'],
  ['--dsw-alias-illustration-detail', 'color-mix(in srgb, #d8dee9 75%, #4c566a)', 'color-mix(in srgb, #d8dee9 35%, #434c5e)'],
]

/** 一个颜色字符串的规范形，用于跨 hex / rgb() 比较。 */
const normalize = (value) => {
  const text = value.trim().toLowerCase()
  const hex = /^#([0-9a-f]{6})$/.exec(text)
  if (hex === null) return text
  const n = Number.parseInt(hex[1], 16)
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`
}

/** 屏幕上的一行断言。 */
const ok = (label, value) => console.log(`  ✔ ${label}: ${value}`)

/** 等到条件成立，否则报错。 */
async function waitFor(page, label, check, timeoutMs = 20_000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (await check()) return
    await sleep(300)
  }
  throw new Error(`等不到「${label}」`)
}

/** 按 `document.body` 上的内联覆盖读取一批 token。 */
const readTokens = (names) => {
  const style = getComputedStyle(document.body)
  return Object.fromEntries(names.map((name) => [name, style.getPropertyValue(name)]))
}

prepareHome({
  workspace: ROOT,
  session: {
    id: fixture.id,
    title: 'dsh-nord',
    source: fixture.source,
    projection: fixture.projection,
  },
})
// 配色写成 system，这样两套调色板都能用 emulateMedia 驱动。
writeFileSync(join(HOME, 'settings.yaml'), [
  'ui-theme:',
  '  preference: system',
  'locale:',
  '  preference: zh',
  'ui-settings-general:',
  '  welcomeNoticeVersion: 2026-09-28.1',
  '',
].join('\n'))
await ensureProfile()
writeBalancePatch()
const mock = await createBalanceMock()
const server = await startServer({ workspace: ROOT })

// 先亮明这一轮测的是哪一对版本：探针半路炸掉时，报告里也得看得出跑的是哪个 dsh。
const pluginVersion = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version
console.log(`dsh ${await dshVersion()} × dsh-nord ${pluginVersion}\n`)

let browser, page, problems, networkErrors
try {
  ;({ browser, page, problems, networkErrors } = await openPage(server.url))
  await sleep(2500)
  await dismissWelcome(page)

  // ── 插件在页面上活着 ───────────────────────────────────────────────────
  await waitFor(page, '模块加载器', () => page.evaluate(() => typeof window.__ModuleLoader__ === 'object'))
  // 0.2.1 起字体归 dsh 自己管（字体设置 + body 级字体 token），插件不再注入字体层。
  // 判定信号与插件运行时一致：页面启动图里的 Host release。
  const hostFonts = hostOwnsFonts(await page.evaluate(() => globalThis.__DSH_BOOT__?.release?.version))
  const sheets = await page.evaluate(() => ({
    fonts: document.querySelector('#dsh-nord-fonts')?.textContent ?? '',
    surfaces: document.querySelector('#dsh-nord-surfaces')?.textContent?.length ?? 0,
    tables: document.querySelector('#dsh-nord-tables')?.textContent ?? '',
  }))
  if (sheets.surfaces < 500) throw new Error(`余额表面样式表缺失或过短：${sheets.surfaces}`)
  if (!sheets.tables.includes('.md-table-wide')) throw new Error(`宽表格补丁缺失：${sheets.tables}`)
  if (hostFonts) {
    if (sheets.fonts !== '') throw new Error(`0.2.1 上不应再有插件字体样式表：${sheets.fonts.slice(0, 200)}`)
    ok('两枚插件样式表', `表面 ${sheets.surfaces}B / 宽表格 ${sheets.tables.length}B，字体层已交给 dsh`)
  } else {
    if (!sheets.fonts.includes('--dsw-font-family') || !sheets.fonts.includes('--ds-font-family-code')) {
      throw new Error(`字体规则不对（字体 ${sheets.fonts.length}B / 表面 ${sheets.surfaces}B / 宽表格 ${sheets.tables.length}B）：${sheets.fonts.slice(0, 400)}`)
    }
    ok('三枚插件样式表', `字体 ${sheets.fonts.length}B / 表面 ${sheets.surfaces}B / 宽表格 ${sheets.tables.length}B`)
  }

  if (hostFonts) {
    // 委托断言：真实元素吃到的字体不再来自插件，body 上也不是 Maple。
    const delegation = await page.evaluate(() => {
      const probe = document.querySelector('#dsh-nord-settings') ?? document.body
      const style = getComputedStyle(probe)
      return {
        bodyFamily: getComputedStyle(document.body).getPropertyValue('--dsw-font-family').trim(),
        bodyCode: getComputedStyle(document.body).getPropertyValue('--ds-font-family-code').trim(),
        hostDefault: getComputedStyle(document.body).getPropertyValue('--dsh-font-family-text-default').trim(),
        family: style.fontFamily,
      }
    })
    if (delegation.hostDefault === '') throw new Error('0.2.1 的 body 上没有 --dsh-font-family-text-default，宿主字体系统不在')
    if (delegation.bodyFamily.includes('Maple Mono') || delegation.bodyCode.includes('Maple Mono')) {
      throw new Error(`插件仍在写字体 token：${JSON.stringify(delegation)}`)
    }
    if (delegation.family.includes('Maple Mono')) throw new Error(`页面元素仍是插件字体：${delegation.family}`)
    ok('字体层交给 dsh', `body 字体 token = ${delegation.bodyFamily.slice(0, 40)}…`)
  } else {
    const font = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--dsw-font-family').trim())
    if (!font.startsWith("'Maple Mono'")) throw new Error(`字体 token 没生效：${font}`)
    ok('字体 token', font.slice(0, 34) + '…')
  }

  // ── 主题层：两套调色板 ─────────────────────────────────────────────────
  const names = TOKENS.map(([name]) => name)
  for (const [scheme, index] of [['dark', 2], ['light', 1]]) {
    await page.emulateMedia({ colorScheme: scheme })
    await waitFor(page, `${scheme} 调色板`, () => page.evaluate(([probe, want]) => {
      const got = getComputedStyle(document.body).getPropertyValue(probe).trim().toLowerCase()
      return got === want.toLowerCase()
    }, [TOKENS[0][0], TOKENS[0][index]]))
    const actual = await page.evaluate(readTokens, names)
    const wrong = TOKENS.filter(([name, light, dark]) => normalize(actual[name]) !== normalize(index === 1 ? light : dark))
    if (wrong.length > 0) {
      throw new Error(`${scheme} 下这些 token 不是 Nord：\n${wrong.map(([n, l, d]) => `  ${n} = ${actual[n]}（应为 ${index === 1 ? l : d}）`).join('\n')}`)
    }
    ok(`${scheme === 'dark' ? '暗色' : '亮色'} token 抽样`, `${TOKENS.length} 项全部命中`)
  }

  // 回到暗色（后面截图/读数按暗色核对）
  await page.emulateMedia({ colorScheme: 'dark' })

  // ── 打开载体会话：dock 槽位与余额条 ────────────────────────────────────
  // 侧栏那一行同时依赖 workspace 存储与投影缓存。dsh 0.2.1 把会话文件升到 v4，
  // 隔离 home 里的 workspace 夹具若被新版丢弃，这里会明确报「没列出来」，而不是干等。
  const sessionRow = page.locator('div, button, li, a').filter({ hasText: SESSION_TITLE })
  try {
    await waitFor(page, '会话夹具出现在侧栏', () => sessionRow.count().then((n) => n > 0), 10_000)
  } catch {
    const sidebar = await page.evaluate(() => (document.body.innerText ?? '').slice(0, 600))
    throw new Error(`会话夹具没有出现在侧栏（标题「${SESSION_TITLE.slice(0, 24)}…」）：\n${sidebar}`)
  }
  await sessionRow.last().click()
  await waitFor(page, 'composer.dock 挂载', () => page.evaluate(() =>
    document.querySelector('[data-slot="conversation.composer.dock"]') !== null))

  const dock = await page.evaluate(() => {
    const outlet = document.querySelector('[data-slot="conversation.composer.dock"]')
    const bar = outlet?.querySelector('[data-dsh-nord-bar]')
    return {
      outletDisplay: outlet === null ? null : getComputedStyle(outlet).display,
      barTag: bar?.tagName ?? null,
      barText: bar?.innerText ?? '',
      siblings: outlet?.children.length ?? 0,
    }
  })
  if (dock.barTag !== 'BUTTON' && dock.barTag !== 'SPAN') throw new Error(`余额条没挂在 dock 里：${JSON.stringify(dock)}`)
  // 插件自己那条 :has() 规则把出口从 contents 掰成 flex
  if (dock.outletDisplay !== 'flex') throw new Error(`dock 出口的计算值仍是 ${dock.outletDisplay}，:has() 规则没生效`)
  ok('dock 槽位', `出口 display=${dock.outletDisplay}，${dock.siblings} 个子节点，读数「${dock.barText.trim()}」`)

  await waitFor(page, `余额读数 ${EXPECTED}`, () => page.evaluate((total) => {
    const bar = document.querySelector('[data-dsh-nord-bar]')
    return bar !== null && bar.tagName === 'BUTTON' && (bar.innerText ?? '').includes(total)
  }, EXPECTED))
  ok('余额读数', (await page.locator('[data-dsh-nord-bar]').first().innerText()).replace(/\s+/g, ' '))

  // ── 明细面板与「用量信息」座位 ─────────────────────────────────────────
  await page.locator('button[data-dsh-nord-bar]').first().click()
  await waitFor(page, '余额明细面板', () => page.evaluate(() =>
    document.querySelector('[data-dsh-nord-panel]') !== null))
  // The 「用量信息」 row is conditional on the Session's model-selection
  // projection, which arrives on its own schedule — the panel is up before it
  // lands, so wait for the row instead of reading the panel the instant it
  // appears. A seat that has genuinely gone away still fails, just later.
  await waitFor(page, '「用量信息」行', () => page.evaluate(() =>
    document.querySelector('[data-dsh-nord-usage] a') !== null))
  const panel = await page.evaluate(() => {
    const el = document.querySelector('[data-dsh-nord-panel]')
    const r = el.getBoundingClientRect()
    const link = el.querySelector('[data-dsh-nord-usage] a')
    return {
      role: el.getAttribute('role'),
      width: Math.round(r.width),
      height: Math.round(r.height),
      rows: [...el.querySelectorAll('dt')].map((dt) => dt.innerText.trim()),
      usage: link?.getAttribute('href') ?? null,
    }
  })
  if (panel.role !== 'dialog') throw new Error(`面板不是 dialog：${panel.role}`)
  if (panel.rows.length !== 4) throw new Error(`明细行数不对：${JSON.stringify(panel.rows)}`)
  // 这一行活着就说明 ui-session 的 useProjection 座位还在投递
  if (panel.usage === null) throw new Error('「用量信息」行没渲染 —— ui-session 的 modelSelection 座位可能变了')
  ok('余额明细面板', `${panel.width}×${panel.height}，${panel.rows.join(' / ')}`)
  ok('用量信息座位', panel.usage)

  await page.keyboard.press('Escape')
  await sleep(600)
  const closed = await page.evaluate(() => document.querySelector('[data-dsh-nord-panel]') === null)
  if (!closed) throw new Error('Escape 没有关掉面板')
  ok('Escape 关闭面板', 'ok')

  // ── 页面无意外报错 ─────────────────────────────────────────────────────
  // 历史改动摘要的 404 是 rc.1 上游的预期结果：只豁免夹具自己宣布过的序号，
  // 插件或其他路由的 404、脚本错误和其余 console 报错仍全部经过同一道闸。
  const knownMissing = networkErrors.filter((line) => {
    if (!line.startsWith('404 GET ')) return false
    try {
      const url = new URL(line.slice('404 GET '.length))
      return url.pathname === '/api/changes.summary'
        && url.searchParams.get('sessionId') === fixture.id
        && historicalChanges.has(Number(url.searchParams.get('seq')))
    } catch {
      return false
    }
  })
  const unexpectedNetwork = networkErrors.filter((line) => !knownMissing.includes(line))
  const genericHttp404 = 'console: Failed to load resource: the server responded with a status of 404 (Not Found)'
  let accounted404 = knownMissing.length
  const unexpectedProblems = problems.filter((line) => {
    if (line === genericHttp404 && accounted404 > 0) {
      accounted404 -= 1
      return false
    }
    return true
  })
  const unexpected = [...unexpectedProblems, ...unexpectedNetwork]
  if (unexpected.length > 0) throw new Error(`页面报错：\n${unexpected.join('\n')}`)
  if (knownMissing.length > 0) {
    ok('历史改动摘要已优雅降级', `${knownMissing.length} 条上游预期 404（夹具历史 workspace/changes）`)
  }
  ok('页面无意外 console 报错', `${problems.length} 条，其中 ${knownMissing.length} 条为已知历史摘要 404`)

  const version = readFileSync(join(ROOT, 'package.json'), 'utf8').match(/"version": "([^"]+)"/)?.[1]
  console.log(`\n全部通过（dsh-nord ${version}）`)
} catch (error) {
  // 「无 console 报错」那道闸在最后，前面任何一道先炸就看不到浏览器说了什么 ——
  // 而换 dsh 版本时，报错原文正是最该看的东西。
  if (problems?.length) console.error(`\n浏览器报错（${problems.length}）：\n${problems.join('\n')}`)
  if (networkErrors?.length) console.error(`\nHTTP 错误（${networkErrors.length}）：\n${networkErrors.join('\n')}`)
  throw error
} finally {
  await browser?.close()
  await stopServer(server)
  mock.server.close()
}
