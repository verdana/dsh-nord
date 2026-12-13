# dsh-nord × dsh 0.3.0-rc.1 兼容性核查

- 审计对象：`dsh-nord` 0.4.4（本仓库工作树；版本号留待下一次发版抬到 0.4.5），原基线 dsh `0.2.2-rc.5`
- 目标版本：dsh `0.3.0-rc.1`（本机安装 `C:\Users\Verdana\scoop\persist\nodejs\bin\node_modules\@deepseek-ai\dsh`，`package.json` 版本行已是 `0.3.0-rc.1`）
- 审计日期：2026-12-13
- 结论：**有 3 处必须适配的契约变化，均已处理**。0.3.0 把 React 客户端从 18.3 升到 19.3、把 `ui-slots` / `ui-primitives` / `ui-dockkit` 改为 `immediately` 动态插件、并重写了槽位渲染与认证模型：
  1. **list 槽位新增 `[data-slot-item]` 行根**（0.2.3-alpha.2 起的指南，0.3.0 成为主形态）。composer dock 的样式原来写成直接子选择器（`> [data-dsh-nord-bar]`），在 0.3.0 上不再命中；已改成后代选择器（行根是 `display: contents`，不影响布局）。
  2. **`WebRoute.auth` 默认 `required`**。`/nord/balance` 不再匿名可读，浏览器同源 `fetch` 会带上会话 cookie；路由显式钉上 `auth: 'required'`，把「只经登录后的页面可读」从默认值变成契约。
  3. **新增 3 枚主题 alias token**：`--dsw-alias-bg-presentation-stage`、`--dsw-alias-appearance-selected-fill`、`--dsw-alias-appearance-selected-border`（无删除）。三枚都补进了 Nord 覆盖表，否则 0.3.0 新加的演示舞台与外观选择卡会露出上游蓝灰色。

  其余契约面（`settings.section` 与 `settings.section.icon` 形状、`overrideTokens`、dock 槽位声明与出口、primitives 导出、store 静态模块、`credentialRef` / `settings.configure` / `webServer.register`）未破。devDependencies 已升到 `0.3.0-rc.1`，构建、类型检查与 38 项单测全绿；宿主侧插件行 `active`。

| # | 变化 | 对插件的影响 | 处理 |
|---|---|---|---|
| 1 | list 槽位把每个胜出组件包进 `[data-slot-item]` 行根（`scoped-slots.tsx` 的 `Anchor`，`display: contents`），出口与注册 API 不变 | **命中失效**：dock 规则用 `div[data-slot="conversation.composer.dock"]:has(> [data-dsh-nord-bar])`，直接子元素已是行根而不是余额条 | 改成 `:has([data-dsh-nord-bar])`（后代）。行根 `display: contents`，flex 布局不受影响 |
| 2 | `WebRoute` / `WebResourceRoute` / `WebFallback` 的 `auth` 文档变为 **Defaults to required**；`WebAuthPolicy = 'anonymous' \| 'required' \| 'deny'`；新增 `webserver/authorize` bail 事件 | `/nord/balance` 从 200 变 401；浏览器同源请求仍带 cookie，页面内读数不受影响；插件注释里「只经同一道浏览器会话围栏」从描述变成事实 | 路由显式写 `auth: 'required'`，避免未来默认值变化把余额读数变成匿名接口 |
| 3 | `design-platform.css` 新增 3 枚 alias token，无删除 | 外观选择卡（`.selected`）与演示舞台背景会露出上游默认蓝灰/纯黑，与 Nord 不符 | 补 3 条覆盖：选中填充复用 ghost-active 的 `nord5/nord2`，选中描边用 `nord9`，舞台底色用 `nord0` |
| 4 | 客户端运行时 React 18.3 → **React 19.3**，`@types/react` 19.3；React 与 `react-dom` 仍由模块表提供 | 插件只从模块表 require React，devDeps 早已是 19.3.1 / `~19.3`，无自带的 React 副本；`createPortal`、`useRef`、ref-as-prop 用法均兼容 | devDependencies 保持 19.3.1 一线；tsdown externals 不变 |
| 5 | `ui-slots` / `ui-primitives` / `ui-dockkit` 改为 `immediately: true` 动态插件包，推荐 `<包名>/client`；浏览器 `require('<包名>')` 仍返回与 `/client` 相同的导出（有测试守住的兼容承诺） | 插件按包根 import 值与类型，浏览器侧仍可解析；primitives 改为动态行后，把 `@deepseek-ai/dsh-client-ui-primitives` 写进 `dsh.client.inject` 以标明真实依赖与到达顺序 | `package.json` 的 `dsh.client.inject` 增加 primitives；源码 import 不动 |
| 6 | `dsh-client-store` 把契约移到 `src/client/contract.ts`，包根 `src/index.ts` 改为 `export * from './client/index.ts'`；壳内静态模块 id 仍是 `@deepseek-ai/dsh-client-store` | 插件 `require('@deepseek-ai/dsh-client-store')` 命中的仍是同一张静态模块表，`defineStore` 等导出不变 | 无代码改动 |
| 7 | `dsh-credentials` 新增 `api-key.ts`、`resolveCredentialRef` / `credentialRefConfigured`；`service.resolve(ref)` 语义不变 | 插件用 `credentialRef('DEEPSEEK_API_KEY')` + `credentials.resolve()`，不经过新增的便捷函数 | 无代码改动 |
| 8 | `dsh-client-ui-settings` 的 `settings.section` owner props 增加 `close`，图标 owner props 仍为 `{ size, active }`；`general.group` 槽位属于上游自己的设置页 | 插件注册的 `settings.section` / `settings.section.icon` 组件按标准 props 接收，类型检查通过；不会重复进「通用设置」 | 无代码改动 |
| 9 | `dsh-client-ui-conversation` 大改（98 个文件）：dock 出口移到 flex 的 `.dock` 容器内，槽位声明与 `renderSlot` 调用未变 | 余额条仍渲染在 composer 下方；`.dock` 的 flex 与插件自己的 flex 规则叠加无害（保留兜底） | 无代码改动 |
| 10 | 全仓 504 个 `package.json` 推进版本；`cordis` 4.1.0 → 4.2.0、`schemastery` 3.19.0 → 3.20.0 | 安装期 peer 需要同步升；`~4.2.0` 的 cordis peer 与旧 4.1.0 混装会 `ERESOLVE` | 14 个 devDependencies 一起升到 `0.3.0-rc.1`，连带 cordis / schemastery |

## 1. 差异范围

上游 checkout `D:\deepseek-harness` 在 tag `dsh-v0.3.0-rc.1`：`git diff dsh-v0.2.2-rc.5..dsh-v0.3.0-rc.1` 共 **13,184 个文件**（846,773 增 / 178,107 删），其中 **504 个 `package.json`**、**12,680 个其它文件**。这是一轮跨代大版本（React 19、动态 client 包、槽位运行时重写、i18n 文档铺开），不再是 0.2.2 周期那种「只动 version」的补丁轮。

插件消费的 14 个包在 tag diff 里的文件数：

| 包 | 文件数 | 备注 |
|---|---|---|
| `dsh-brand` | 1 | 只推进 version |
| `dsh-client-locale` | 4 | `bind` / `register` API 未变，只改类型 import 路径 |
| `dsh-client-store` | 8 | 契约文件移动到 `src/client/contract.ts`，包根再导出 |
| `dsh-client-ui-conversation` | 98 | dock 槽位声明与出口未变 |
| `dsh-client-ui-primitives` | 337 | 图标库与组件重构；插件用到的导出仍在 |
| `dsh-client-ui-renderer` | 32 | 新增 `[data-slot-item]` 行根与 `useTheme` 标准 prop |
| `dsh-client-ui-session` | 9 | 插件不消费该包的值 |
| `dsh-client-ui-settings` | 6 | `settings.section` 契约微调（`close`） |
| `dsh-client-ui-slots` | 22 | `SlotComponent` 接受 React 19 的返回类型 |
| `dsh-client-ui-theme` | 29 | 新增 3 枚 alias token，无删除；`overrideTokens` 保留 |
| `dsh-credentials` | 9 | 新增 api-key 辅助函数，`resolve` 不变 |
| `dsh-host-webserver` | 7 | `auth` 默认 required、`webserver/authorize` |
| `dsh-session` | 42 | 插件不消费 Host session 服务 |
| `dsh-settings` | 8 | `configure` 签名不变 |

前端壳不再与 0.2.2 逐字节相同（React 19 与动态包重写），因此本轮改用「读 0.3.0 的契约源码 + 类型 + 指南」核对，并逐条落到本文件的接口表里。

## 2. 受影响的接口与行为

| 面 | 观察（0.3.0-rc.1） | 结论 |
|---|---|---|
| list 槽位 DOM | `packages/client/ui-renderer/src/client/scoped-slots.tsx`：每个条目由 `Anchor` 包成 `[data-slot-item]`，`ANCHOR_STYLE = { display: 'contents' }`；出口仍是 `[data-slot]` | 直接子选择器失效，后代选择器成立（已改） |
| `conversation.composer.dock` 槽位 | `ui-conversation/src/client/contract/slots.ts` 仍声明 list/session；`InputBar.tsx` 在 `.dock` 容器内 `renderSlot('conversation.composer.dock', {})` | 声明、出口、props 未变 |
| `settings.section` | 仍以 `order` / `label` / `locale` / `store` / `inject` 注册；owner props 增加 `close`；`settings.section.icon` 仍 `{ size, active }` | 未破，tsc 通过 |
| `settings.configure` | `dsh-settings` 的签名未变（8 个文件里只有测试/README） | 未变 |
| `theme.overrideTokens` | `ui-theme` 类型仍导出 `overrideTokens(source, tokens)`；`useTheme` 成为所有槽位的标准 prop | 插件不注入私有主题源，只调 `overrideTokens`，未破 |
| 主题 token | 新增 3 枚 alias，无删除；插件 141 条覆盖引用的 `--dsw-*` 名称全部仍在上游样式表里 | 已补 3 枚覆盖 |
| `webServer.register` | 返回 disposer、重复 `(kind, path)` 抛错；`auth` 默认 required；`webserver/authorize` 可 bail | 显式 `auth: 'required'` |
| `credentialRef` / `credentials.resolve` | `credentialRef()` 仍是类型安全的引用构造；`service.resolve()` 返回 `{ value }` 或 `undefined` | 未变 |
| 模块表 | 静态模块仍含 `@deepseek-ai/dsh-client-store`、`react`、`react-dom`、`react/jsx-runtime`；`ui-slots` / `ui-primitives` / `ui-dockkit` 转为动态行 | 插件 require 的 5 个模块全部可解析 |
| `dsh.client` manifest | `inject` 仍是「信息性包名依赖」；新增可选 `external`（精确模块表请求） | 插件无 `external` 需求；补 primitives 进 `inject` |
| 认证 | token 认证读 `Cookie`，登录写 cookie；`/`、`/api/*`、`/nord/balance` 均 401，未知路径 404 | 浏览器同源 fetch 正常，命令行探针需会话 |

## 3. 验证记录

本机 Windows / Node 26.14.0，devDependencies 全线 `0.3.0-rc.1` 之后：

- 干净重装：删 `node_modules` 与 `package-lock.json` 后 `npm install --no-audit --no-fund --cache D:/dsh-nord/.npm-cache`，`added 116 packages`，无 `ERESOLVE`；`package-lock.json` 中 `0.3.0-rc.1` 99 处、`0.2.2-rc.5` 0 处。`cordis` 4.2.0、`schemastery` 3.20.0、`react` 19.3.1、`@types/react` ~19.3.3。
- `npm run build`（tsdown）：绿。`lib/client.js` 91,946 B / gzip 26.8 kB，ESM 4 files 55.09 kB。
- `npx tsc -p tsconfig.json`：退出码 0。
- `node --test --experimental-test-isolation=none "tests/*.test.mjs"`：**38 pass / 0 fail**（最后一次 23.3 ms）。默认 `npm test` 的逐文件隔离要 spawn 子进程，本机沙箱拒绝并抛 `EPERM`；`--experimental-test-isolation=none` 跑的是同一批用例。
- 宿主侧装载：`plugin_manager list_plugins` 里 `include:dsh-nord` 为 `enabled: true`、`fiberPhase: active`；`list_bundles` 中 `dsh-nord`（探测时点 0.4.4）来源 `link:D:\dsh-nord`，已启用、可移除、无 error。宿主插件行与 bundle 兼容门都通过。
- 运行中的宿主实测（0.3.0-rc.1，端口 3080）：`GET /nord/nope-xyz` → **404**（路由未注册），`GET /nord/balance` → **401**（已注册、被会话围栏拦下），`GET /` 与 `/api/plugins` → 401。404 与 401 的差别证明路由仍在、认证先于分发，不是路由丢失。
- 浏览器半边没有重跑 `scripts/shots/verify-compat.mjs`：0.3.0 的登录页要求 43 字符 token（`/^[A-Za-z0-9_-]{43}$/`），token 只出现在 `dsh web` 打印的登录 URL 里，本机沙箱既起不了隔离实例也拿不到会话 cookie；直接 HTTP 探针因此只能看到 401。当前结论由三段拼成：0.3.0 渲染器源码里的行根与出口、`list-item-roots` 指南、以及本插件 `lib/client.js` 只 require 模块表里已有的 5 个模块。**残余风险**：页面内余额条与设置页的实际渲染未在本轮亲眼确认；登录后的浏览器控制台应无 React 错误、余额条在 composer 下方、设置左栏有 Nord 图标与整页设置。

## 4. 处置

- `devDependencies` 从 `0.2.2-rc.5` 升到 `0.3.0-rc.1`（14 个包一起动），`cordis` 4.2.0、`schemastery` 3.20.0、`react` 19.3.1、`@types/react` ~19.3.3 同步。
- 插件代码三处改动：dock 选择器改后代形式；补 3 枚 0.3.0 新增 token；余额路由显式 `auth: 'required'`。
- `package.json` 的 `dsh.client.inject` 增加 `@deepseek-ai/dsh-client-ui-primitives`（真实模块依赖，动态行到达顺序更明确）。
- 版本号本轮不动（仍 `0.4.4`，下一个发布取 `0.4.5`），CHANGELOG 的 `[未发布]` 记本轮修复与适配。
- README / README.en / DEVELOPMENT 的构建基线改写为 `0.3.0-rc.1`；支持窗口改为 `0.3.0` / `0.2.2` / `0.2.1`，`0.2.0` 出窗但代码本轮保留（字体层与导航补丁和 0.2.1 共用，下一轮清理时删除）。
