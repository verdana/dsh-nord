# dsh 0.4.0-rc.1 兼容性核查报告

- 日期：2026-12-27
- 插件：dsh-nord `0.4.5`（版本号保持不变，不发版）
- 新基线：dsh `0.4.0-rc.1`（上游 checkout `D:\deepseek-harness`，tag `dsh-v0.4.0-rc.1`，工作树干净）
- 上一基线：dsh `0.3.0-rc.3`
- 支持窗口：`0.4.0 / 0.3.0 / 0.2.2`；`0.2.1` / `0.2.0` 出窗，兼容代码本轮保留，下一轮清理时删除
- 结论：**协议与主题接口未发现破坏性变化，插件生产运行时代码零改动。** 本轮修改的是依赖清单 / 锁、探针夹具与错误豁免、兼容性文档。在安装的 `dsh 0.4.0-rc.1` 上，构建、类型检查、38 项单测、真实页面探针、隔离 link / tarball 安装全部通过。

## 1. 依赖升级

| 包 | 上一基线 | 新基线 |
|---|---|---|
| `@deepseek-ai/dsh-*`（14 个直接 devDependencies） | `0.3.0-rc.3` | `0.4.0-rc.1` |
| `@deepseek-ai/cordis` | `4.2.1`（锁 4.2.1） | `4.3.0`（锁 4.3.0） |
| `@deepseek-ai/schemastery` | `3.20.1`（锁 3.20.1） | `3.21.0`（锁 3.21.0） |

14 个 dsh 直接依赖是 `dsh-brand`、`dsh-client-locale`、`dsh-client-store`、`dsh-client-ui-conversation`、`dsh-client-ui-primitives`、`dsh-client-ui-renderer`、`dsh-client-ui-session`、`dsh-client-ui-settings`、`dsh-client-ui-slots`、`dsh-client-ui-theme`、`dsh-credentials`、`dsh-host-webserver`、`dsh-session`、`dsh-settings`。

旧锁中仍是 rc.3 的依赖树，与 rc.1 发布包携带的 `cordis ~4.3.0` / `schemastery ~3.21.0` 范围以及精确 peer 冲突，`npm install` 直接报 `ERESOLVE`。本轮删除可再生的 `node_modules` 与旧的 `package-lock.json` 后做干净安装，没有使用 `--force` / `--legacy-peer-deps`。`npm ls --depth=0` 确认 14 个 dsh 包及 cordis / schemastery 全部为目标版本；其余既有范围允许的传递依赖（如 `@types/*`）随新锁刷新，`package.json` 中这些范围未改。最终工作树相对 HEAD 的 `package-lock.json` 差异为 523 行，其中也包含上一轮尚未提交的 rc.3 锁更新。

## 2. 上游差异范围

`git diff --shortstat dsh-v0.3.0-rc.3..dsh-v0.4.0-rc.1`：

> 6832 files changed, 208685 insertions(+), 130881 deletions(-)

这是跨多个预发布版本的累计差异，绝大多数文件属于插件未消费的包（cua、宿主内部、其他客户端页面等）。逐包统计 dsh 直接依赖如下（「文件」为包内全部改动文件数，「src」为 `src/` 下改动数）：

| 包 | 文件 / src | 插件消费面的审阅结论 |
|---|---:|---|
| `dsh-brand` | 1 / 0 | 无源码变化 |
| `dsh-client-locale` | 3 / 1 | 内部实现调整；插件的文案注册与渲染在页面探针中正常 |
| `dsh-client-store` | 1 / 0 | 无 `src` 变化；客户端模块装载正常 |
| `dsh-client-ui-conversation` | 54 / 32 | 内部组件有较多调整；插件不复制其内部实现，依赖的插槽、设置页、样式与构建传递均通过真实页面检查 |
| `dsh-client-ui-primitives` | 55 / 41 | 新增组件 / 导出及 Menu 内部修复；插件实际使用的 Button、Input、Switch、Menu、SearchField、图标与客户端样式导出保持兼容，原样式不动 |
| `dsh-client-ui-renderer` | 5 / 2 | `src/client/registry.ts`、`src/client/scoped-slots.tsx` 的差异仅有注释，运行时语义不变 |
| `dsh-client-ui-session` | 6 / 1 | `src/client/index.ts` 仅注释 / 命名说明变化 |
| `dsh-client-ui-settings` | 10 / 4 | 内部 inject 标签 / 设置镜像调整；插件的 `ConfigForms` 与 `ConfigForm` 用法、slot 与构建产物仍兼容，真实设置探针全过 |
| `dsh-client-ui-slots` | 2 / 0 | 无源码变化 |
| `dsh-client-ui-theme` | 16 / 5 | `design-platform.css`、`base.css`、`styles.ts` 未变；仅启动 / 本地化 / focus / scrollbar 等外围调整，token 覆盖 API 未变（见下） |
| `dsh-credentials` | 1 / 0 | 无 `src` 变化；探针的凭据读取与页面运行正常 |
| `dsh-host-webserver` | 11 / 3 | 内部调整；自定义 Bearer 路由仍通过 `register` 注册，默认 `auth: 'required'` 语义不变，余额读取在真实服务上通过 |
| `dsh-session` | 8 / 4 | 内部会话逻辑调整；会话夹具与投影加载通过，历史变更摘要的 404 为设计内行为（见 3.3） |
| `dsh-settings` | 3 / 0 | 无源码变化；设置页探针通过 |

审阅方法：上游 `git diff` 逐包统计，对插件直接导入 / 覆盖 / 注入的接口与 CSS 读取新旧源码对比，再用 `npm run typecheck` 暴露类型面变化，最后在真实 rc.1 Web 页面上运行探针。没有把「类型检查通过」单独当作运行时兼容证据，也没有对上游其余包做逐行审计。

## 3. 重点兼容面

### 3.1 主题与 token

- 上游 `packages/client/ui-theme/src/styles/design-platform.css`、`base.css` 与 `styles.ts` 在 rc.1 未变，共 240 枚唯一 `--dsw-*` token，插件无需增删覆盖。
- `overrideTokens(source, tokens): () => void` 及 `ThemeTokenModes` 形状未变；插件运行时仍在主题挂载时覆盖，并用返回函数撤销。
- `focus.css` 将指针聚焦环的选择器从 `html[data-input-modality='pointer'] body :focus-visible:not(:read-write)` 调整为 `html body [data-dsh-pointer-focus]:focus-visible:not(:read-write)`，只影响指针聚焦环，不涉及 Nord 配色层；`scrollbar.css` 为注释调整。
- 真实页面暗 / 亮模式各抽样 12 项 token 全部命中 Nord 值；字体与字号继续由 dsh 自己管理，插件不注入字体层，探针确认 `body` 不是插件字体栈。

### 3.2 插槽、输入区 dock、设置页与基础组件

- `ui-renderer` 的改动只有注释，插槽的包裹 DOM（含 `data-plugin` / `data-slot-item` 与 `display: contents`）未变；`ui-slots` 无源码改动。
- `InputBar` 新增附件 / 模型包装层并重置了部分宽度规则，但 composer dock 仍是直接渲染的 `<div className={css.dock} data-composer-dock>`，在 session / composer 变体下仍调用 `renderSlot('conversation.composer.dock', {})`，随后才是 `ContextMeter`。插件对 dock 与 `.dock` 的样式和 `:has([data-dsh-nord-bar])` 规则仍生效。真实页面断言 `display: flex`、恰好三个子节点，余额读数为 `余额 CNY 42.50`，点击后明细面板 300×185、四行、带「用量信息」链接，Escape 可关闭。
- 设置页仍用 `data-shortcut-modal="settings"` / dialog；左侧行使用 `settings.section` 契约，插件独立页「Nord 主题」位于预期顺序，槽位图标 16×16，宿主不再渲染同名齿轮，标题三组（外观 / 字体 / 余额条）、564×553 无滚动、页脚版本与分隔线均通过探针。
- `ui-primitives` 中插件用到的 Button、Input、Switch、Menu 的 props / 行为、根入口与 `/client` 导出、`dsh.client.immediately` / `inject: []` 及原 CSS 保持兼容。新增导出与 Menu 焦点 / ref 修复未破坏插件用法。Markdown 表格样式上游有增补，但目标仍提供 `.md-table-wide` 等规则，插件注入的宽表格规则（69B）仍加载，探针正常。

### 3.3 旧会话历史摘要是设计内 404

rc.1 的 `workspace/changes` 事件在实时服务只对仍有存活会话的实例保留；一旦会话结束，历史事件序号仍在夹具中，但 `changes.summary(seq)` 查不到，`/api/changes.summary` 会返回 `404 { ok: false, error: 'Not found' }`。历史窗口的旧夹具因此会触发一个预期 404；这是上游「只为存活会话保留改动明细」的策略，不是插件接口失效，也不是可以靠修改插件绕过的新错误。

插件的 `openCodeDiff` 已在 `!response.ok` 时把状态标成 `missing` 并不展示过期卡片，所以用户侧是安全的降级。探针没有放宽为「忽略所有 404」：只在解码夹具后，精确匹配该夹具历史 `workspace/changes` 序号集合、路径 `/api/changes.summary`、对应 sessionId 的 404 网络记录，并为每条这样的记录最多豁免一条精确的 404 console 资源报错。其他网络、console 错误仍失败。本轮实际只出现 1 条这样的预期 404。

### 3.4 首次运行通知迁到 `ui-settings-general`

rc.1 将欢迎 / 预览版通知的读取与确认从旧的 `ui-onboarding` 命名空间移到 `ui-settings-general`，字段仍为 `welcomeNoticeVersion`，当前常量是 `2026-09-28.1`；只有存储值等于当前版本时才视为已确认。旧探针夹具还写着旧命名空间的旧版本，于是在隔离实例里每次都出现「预览版说明」模态遮住界面，这不是插件或 rc.1 的兼容故障。

本轮只更新测试夹具：`scripts/shots/lab.mjs` 的默认设置写入新命名空间 / 版本，`scripts/shots/verify-compat.mjs` 的会话夹具同步。生产代码不读写这个设置。修正后模态不再出现，两个真实页面探针均正常到达插件界面。

### 3.5 侧栏不再展示子会话 / 右侧栏会话

rc.1 的侧栏不显示 `origin` 为 `subagent` 或 `side` 的会话。兼容探针原来按投影缓存挑最近的会话，可能挑到这两种，导致找不到侧栏行。现在会解压夹具会话文件并只解析首行 header，跳过这两种 origin，选择普通会话；探针最终仍断言所选会话行实际出现，不会以跳过代替断言。这也是测试夹具选择逻辑，不改变生产代码。

## 4. 插件侧改动

- `package.json`、`package-lock.json`：升级上表的 devDependencies 与锁；其余依赖范围、`version: 0.4.5`、`engines.dsh: ">=0.2.0-0"` 未改（旧代代码仍保留，下限留到下一轮清理时收窄）。
- `scripts/shots/lab.mjs`：夹具默认设置迁到 `ui-settings-general.welcomeNoticeVersion = 2026-09-28.1`；`openPage` 同时收集 HTTP `>= 400` 响应，供探针与 console / pageerror 一起过错误闸。
- `scripts/shots/verify-compat.mjs`：夹具通知命名空间同步；按首行 header 的 `origin` 跳过侧栏不展示的 `subagent` / `side` 会话；只精确豁免夹具历史变更摘要 404，捕获的其余 HTTP 与 console 错误仍全部失败。全部是探针逻辑，无生产逻辑。
- `README.md`、`README.en.md`、`DEVELOPMENT.md`、`CHANGELOG.md`：基线改为 `0.4.0-rc.1`，窗口改为 `0.4.0 / 0.3.0 / 0.2.2`，记录本轮结果与后续清理项，加入本报告。
- **`src/`、插件运行时导出、内置 CSS、菜单 / 样式构建产物、既有单测均未改动。** 没有新增功能，没有提升版本号或发布。

## 5. 验证记录

环境：Windows，工作目录 `D:\dsh-nord`；安装的 dsh 为 `0.4.0-rc.1`（`%APPDATA%\npm\node_modules\@deepseek-ai\dsh`），Node 26；探针用无头 Microsoft Edge，启动隔离的 `DSH_HOME` / 工作区，不碰用户正在使用的配置与会话数据。子进程型测试在默认文件沙箱的 `EPERM` 是沙箱限制，经授权的 `danger-full-access` 运行属于同一代码 / 同一机器上的真实执行。

| 检查 | 结果 | 说明 |
|---|---|---|
| `npm run build` | 通过 | 重新生成 client / menu 产物，全部样式与 bundle 成功 |
| `npm run typecheck` | 通过 | rc.1 类型面下零错误 |
| `npm test` | 38 / 38 通过 | 官方脚本先跑 pretest 构建，再跑 `node --test "tests/*.test.mjs"`；38 pass、0 fail、0 cancelled、0 skipped |
| `scripts/shots/verify-settings.mjs` | 全过 | 真实 rc.1 + 插件独立设置页；左栏顺序、通用页无插件行、标题 / 三组、无滚动几何、槽位图标、齿轮未渲染、页脚、字体委托、零 console 报错 |
| `scripts/shots/verify-compat.mjs` | 全过 | 插件样式 2,413B、宽表格规则 69B、字体委托、暗 / 亮各 12 token、dock flex 三子节点 / 余额读数、四行明细面板与用量链接、Escape、唯一预期历史 404、零意外 console 报错 |
| `node scripts/release-lab.mjs link tarball` | link 与 tarball 均通过 | 两个真实隔离 DSH_HOME 中分别执行 `dsh plugin add`；bundles 追加、`dsh-nord` 层挂载、解析出 `dsh-nord@0.4.5`、两边齐、首屏载荷含插件与 4 个 inject 项、浏览器资产 HTTP 200 / 91,097B |

本轮没有复跑 `0.3.0` 与 `0.2.2` 回退代（仅有旧轮记录），也没有删除它们的兼容代码。真实探针覆盖功能、样式生效与部分几何断言，不包含截图 / 像素级视觉基线对比。

## 6. 后续事项

- 下一轮清理再删除 `0.2.1` / `0.2.0` 的共用兼容分支，并在届时把 `engines.dsh` 下限抬到 `>=0.2.1-0`；本轮按仓库既定窗口策略保留代码和下限。
- 上游若再改 `ui-settings-general` 的通知字段 / 版本，测试夹具需要同步更新；生产代码不受影响。
- 旧会话历史摘要在上游仍可能返回设计内 404；若上游未来支持持久化历史摘要，探针的精确豁免可以随之删除，以收窄而非放松错误闸。
