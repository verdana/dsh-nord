# dsh-nord × dsh 0.3.0-rc.3 兼容性核查

- 审计对象：`dsh-nord` 0.4.5（本仓库工作树，本轮无运行时代码改动，版本号不动），原基线 dsh `0.3.0-rc.1`
- 目标版本：dsh `0.3.0-rc.3`（本机安装 `C:\Users\Verdana\scoop\persist\nodejs\bin\node_modules\@deepseek-ai\dsh`，`package.json` 版本行已是 `0.3.0-rc.3`）
- 审计日期：2026-12-17
- 结论：**契约面零变化，插件运行时代码零改动**。rc.1 → rc.3 的 4,269 个文件里，主力是 computer use（cua）从可选 bundle 迁入与清理、以及会话 / 模型目录相关改动，不触及插件用到的任何接口。插件消费的 14 个包只有 README / `package.json` 变化（`dsh-client-ui-settings` 多一处 `src/client/index.ts` 注释，`dsh-session` 多一处测试文件）；壳与加载器相关包同样只有文档 / 包元数据 / 注释。唯一要动的是**安装期**：发布包的 peer 范围随 workspace 协议更新为 `@deepseek-ai/cordis@~4.2.1` 与 `@deepseek-ai/schemastery@~3.20.1`，`dsh-credentials` 还带精确 peer `@deepseek-ai/dsh-launch-environment@0.3.0-rc.3`，因此 devDependencies 同步升到 `0.3.0-rc.3` + cordis 4.2.1 + schemastery 3.20.1。旧锁里的 rc.1 树会 `ERESOLVE`，干净重装后恢复。

| # | 变化 | 对插件的影响 | 处理 |
|---|---|---|---|
| 1 | 上游 `dsh-v0.3.0-rc.1..rc.3` 共 4,269 个文件（26,090 增 / 58,207 删），主要是 cua 迁入与清理 | 插件不注册 cua / computer use 相关槽位或工具，不消费 cua 包 | 无代码改动 |
| 2 | 升级指南：`v0.3.0-rc.1` 只有 `cua-bundle-retired`；`v0.3.0-rc.2` 11 项（`agent-testing-register`、`chat-session-stats`、`chat-tools`、`computer-use-skill`、`cua-default-enabled`、`cua-native-cleanup`、`pi-ai-1-10-model-catalog`、`pi-image-dimensions`、`session-fork-origin-removed`、`session-fork-stored-cut`、`session-persistence-fork-continuation`） | 均不涉及插件使用的 UI 槽位 / 主题 token / 设置 / webserver / credentials / store | 无代码改动 |
| 3 | 插件消费的 14 个包 diff：全部只有 `package.json` 与 README（6 个包仅 `package.json`；`ui-settings` 另有一处注释、`dsh-session` 另有一处测试文件） | 槽位声明与出口、`settings.section`、token、`overrideTokens`、`webServer.register`、`credentialRef`、`settings.configure` 全部未变 | 无代码改动 |
| 4 | 壳与加载器相关包（`packages/client/modules`、`ui-react`、`client/web`、`web/web`）：文档 / `package.json` / 一处注释，无运行时改动 | 模块表、React 19.3 运行时、动态 client 包机制均未变 | 无代码改动 |
| 5 | 发布包 peer 随 workspace 协议变为 `cordis@~4.2.1` / `schemastery@~3.20.1`；`dsh-credentials` 带精确 peer `dsh-launch-environment@0.3.0-rc.3` | 增量安装旧 rc.1 树会 `ERESOLVE`（先撞 cordis `~4.2.1`，再撞 credentials 的 launch-environment）；旧锁里仍是 rc.1 的包 | 14 个 dsh devDeps 升 `0.3.0-rc.3`，`cordis` 升 4.2.1、`schemastery` 升 3.20.1；删 `node_modules` + `package-lock.json` 干净重装 |

## 1. 差异范围

上游 checkout `D:\deepseek-harness`：`git diff dsh-v0.3.0-rc.1..dsh-v0.3.0-rc.3` 共 **4,269 个文件**（26,090 增 / 58,207 删）。大头是 computer use（cua）从可选 bundle 迁入内置能力后的清理（与 0.3.0-rc.1 那一轮的大版本改造相衔接），以及会话分叉 / 模型目录相关的指南与文档。升级指南目录 `docs/upgrade-guide/v0.3.0-rc.1` 有 1 项、`v0.3.0-rc.2` 有 11 项，逐项读过后均与插件 surface 无关（见上表第 2 行）；`v0.3.0-rc.3` 目录不存在，rc.2 → rc.3 只剩版本推进。

插件消费的 14 个包在 tag diff 里的文件数：

| 包 | 文件数 | 备注 |
|---|---|---|
| `dsh-brand` | 1 | 只推进 version |
| `dsh-client-locale` | 4 | README×3 + package.json |
| `dsh-client-store` | 1 | 只推进 version |
| `dsh-client-ui-conversation` | 4 | README×3 + package.json，dock 槽位与出口未变 |
| `dsh-client-ui-primitives` | 4 | README×3 + package.json，导出未变 |
| `dsh-client-ui-renderer` | 4 | README×3 + package.json，槽位运行时未变 |
| `dsh-client-ui-session` | 1 | 只推进 version |
| `dsh-client-ui-settings` | 5 | README×3 + package.json + `src/client/index.ts`（仅注释） |
| `dsh-client-ui-slots` | 4 | README×3 + package.json |
| `dsh-client-ui-theme` | 4 | README×3 + package.json；样式 / 源码零变化 |
| `dsh-credentials` | 1 | 只推进 version |
| `dsh-host-webserver` | 1 | 只推进 version |
| `dsh-session` | 5 | README×3 + package.json + `tests/gen-persistence-catalog.spec.ts` |
| `dsh-settings` | 1 | 只推进 version |

壳与加载器相关包：`packages/client/modules` 5 个文件（README×3 + `package.json` + `src/index.ts` 仅一处 `comboReference` 注释改动）、`packages/client/ui-react` / `packages/client/web` / `packages/web/web` 各 4 个文件（README×3 + `package.json`）。**没有任何运行时 / 类型源码变化。**

需要特别说明的是，发布到 npm 的 `package.json` 与上游工作树里的版本不同：上游保留 `workspace:*`，发布时解析成具体范围，所以 `ui-theme` 在 rc.3 里 `peerDependencies` 写的是 `@deepseek-ai/cordis@~4.2.1`、依赖 `@deepseek-ai/schemastery@~3.20.1`，而源码 tag diff 里 `package.json` 只有 version 行变化。这一点只能从安装树（`dsh\node_modules\@deepseek-ai\*\package.json`）看到。

## 2. 受影响的接口与行为

| 面 | 观察（0.3.0-rc.3） | 结论 |
|---|---|---|
| list 槽位 DOM / `[data-slot-item]` 行根 | `ui-renderer` 只有 README 与 `package.json` 变化 | 未变，rc.1 轮改的后代选择器继续有效 |
| `conversation.composer.dock` 槽位 | `ui-conversation` 文件数 4（README×3 + package.json） | 声明、出口、props 未变 |
| `settings.section` / `settings.section.icon` | `ui-settings` 仅 `src/client/index.ts` 一句注释改写 | 未变，注册方式仍兼容 |
| `theme.overrideTokens` / 主题 token | `ui-theme` 4 个文件全为文档与 `package.json` | 141 条覆盖引用的 `--dsw-*` 名称全部有效 |
| 模块表 / React 19.3 运行时 / 动态 client 包 | `packages/client/modules` 仅注释；`ui-react`、`client/web`、`web/web` 只有文档与 `package.json` | 未变；插件仍从模块表 require 同一组 5 个模块 |
| `webServer.register` / 认证 | `dsh-host-webserver` 1 个文件（只推进 version） | 未变；实测 `/nord/balance` 401、未知路径 404、`/` 401 |
| `credentialRef` / `credentials.resolve` | `dsh-credentials` 1 个文件（只推进 version） | 未变 |
| `settings.configure` / Host session | `dsh-settings` 1 个文件；`dsh-session` 只有一处测试文件变化 | 未变 |
| `dsh.client` manifest / bundle patch | `dsh-brand` 只推进 version；上游包元数据只动版本 | 未变；`inject` 四项与 `cordis.patch.yml` 原样 |

## 3. 验证记录

本机 Windows / Node 26.14.0，devDependencies 全线 `0.3.0-rc.3`、`cordis` 4.2.1、`schemastery` 3.20.1 之后：

- 增量安装先后两次 `ERESOLVE`：先报 `@deepseek-ai/cordis@4.2.0` 不满足 `~4.2.1`，升 cordis / schemastery 后又报 `@deepseek-ai/dsh-credentials@0.3.0-rc.3` 的精确 peer `@deepseek-ai/dsh-launch-environment@0.3.0-rc.3` 与树里 rc.1 版本冲突。未用 `--force`，删除 `node_modules` 与 `package-lock.json` 后 `npm install --no-audit --no-fund --cache D:/dsh-nord/.npm-cache` → `added 116 packages`（本机镜像较慢，约 11 分钟），exit 0，`prepare` 自动构建通过。`package-lock.json` 中 `0.3.0-rc.3` 28 处、`cordis` 4.2.1、`schemastery` 3.20.1、`react` 19.3.1、`@types/react` ~19.3.3。
- `npm run build`（tsdown）：绿。`lib/client.js` 91.95 kB / gzip 26.87 kB、map 156.88 kB；ESM 4 files 55.09 kB；Build complete 91 ms / 137 ms。
- `npx tsc -p tsconfig.json`：退出码 0。
- `node --test --experimental-test-isolation=none "tests/*.test.mjs"`：**38 pass / 0 fail**（45.4 ms）。默认 `npm test` 的逐文件隔离要 spawn 子进程，本机沙箱拒绝并抛 `EPERM`；`--experimental-test-isolation=none` 跑的是同一批用例。
- 运行中的宿主实测（0.3.0-rc.3，端口 3080）：`GET /nord/balance` → **401**，`GET /nord/nope-xyz` → **404**，`GET /` → **401**。404 与 401 的差别证明路由仍在、认证先于分发。
- 浏览器半边的实机验证本轮未重跑，原因与残余风险和 rc.1 轮相同：登录页要求 43 字符 token，本机沙箱既起不了隔离实例也拿不到会话 cookie；结论建立在「逐包 diff 零运行时变化 + rc.1 轮证据 + 本插件 bundle 只 require 模块表已有模块」之上，写在 [COMPAT-0.3.0-rc.1.md](./COMPAT-0.3.0-rc.1.md) 的残余风险仍然适用。

## 4. 处置

- `devDependencies`：14 个 `@deepseek-ai/dsh-*` 从 `0.3.0-rc.1` 升到 `0.3.0-rc.3`；`@deepseek-ai/cordis` 4.2.0 → 4.2.1；`@deepseek-ai/schemastery` 3.20.0 → 3.20.1；`react` 19.3.1、`@types/react` ~19.3.3、`typescript` 6.0.3 不变。
- 插件运行时代码零改动：`src/`、`cordis.patch.yml`、`dsh.client` 清单、`engines.dsh` 全部不动；`lib/` 重新构建。
- 版本号保持 `0.4.5`（本轮无运行时代码改动，不发版）；`CHANGELOG.md` 新增 `[未发布]` 段记录本轮。
- README / README.en / DEVELOPMENT 的构建基线改写为 `0.3.0-rc.3`；支持窗口仍为 `0.3.0 / 0.2.2 / 0.2.1`，`0.2.0` 出窗但代码本轮保留。
