# dsh-nord

[![npm latest version](https://img.shields.io/npm/v/dsh-nord.svg)](https://www.npmjs.com/package/dsh-nord)

[中文](https://github.com/verdana/dsh-nord/blob/main/README.md) | **English**

A Nord repaint for the [dsh](https://github.com/deepseek-ai/deepseek-harness) Web GUI: the Nord palette, a settings page of its own, and a DeepSeek balance readout under the composer. From dsh **0.2.1** the host manages fonts and sizes itself; on 0.2.0 this plugin still provides font replacement. The build baseline is dsh **0.4.0**, with **0.4.0 / 0.3.0 / 0.2.2** supported; `0.2.1` and `0.2.0` have dropped out of the window (their code is kept this round and removed in the next cleanup), and `0.1.7` and older are no longer supported.

> Version and per-release changes live in [CHANGELOG.md](./CHANGELOG.md); the latest version on npm is the badge above.

![Nord theme (dark)](assets/01-theme.png)

## Features

- **Nord palette** —— 141 design tokens (103 semantic aliases, 9 named surfaces, 29 raw-scale patches), one set for light and one for dark, following dsh's own *Appearance* setting. No hard-coded colors, no DOM surgery, and uninstalling restores everything.
- **Selectable fonts** —— Interface font and code font are chosen separately: follow the system, one of eight presets (Maple Mono, JetBrains Mono, Cascadia Code, Fira Code, Sarasa Gothic, LXGW WenKai, HarmonyOS Sans, MiSans), or your own CSS `font-family` string. A preset is a full fallback stack, so a family you don't have installed drops through to the next one, with CJK fallbacks appended by the plugin; every row in the dropdown renders in its own font, so you see the real result before you pick it. The UI font size still derives from dsh's *Font size* setting.

  > Starting with dsh **0.2.1**, the host ships its own font and size settings (Settings → General settings → Font size as of 0.2.2), and this plugin steps aside: it injects no font stylesheet at all and the settings page's font group keeps a single explanatory line. On the other supported host (0.2.0) the plugin still provides font replacement.
- **Balance readout** —— Below the composer, on the same row as the official turn/step stats. Click it for a detail panel. The figures come from the DeepSeek account currently signed in to DSH, using the same wallet data as the official account settings; `DEEPSEEK_API_KEY` is no longer read. When signed out or when the read fails, the bar shows the corresponding error message and leaves theme, fonts, and settings unaffected. The panel keeps a *Usage* row linking to [platform.deepseek.com/usage](https://platform.deepseek.com/usage).

  ![Balance detail](assets/03-balance.png)

- **A settings page of its own** —— The settings panel's left nav gains a *Nord theme* entry after the official sections; the plugin no longer squeezes rows into *General*. The entry draws its own palette glyph, and the page ends with a divider and the current version number. The page is grouped into appearance, fonts, and the balance bar; from dsh 0.2.1 on, the font group becomes one line stating the delegation (fonts are managed by dsh's own settings).

  ![Settings](assets/02-settings.png)

> The screenshots show the dark scheme (light is driven by the other half of the same token set). All three are re-shot in an isolated instance by `node scripts/shots/capture.mjs` — see [DEVELOPMENT.md](DEVELOPMENT.md#截图怎么来的) (Chinese). The settings shot is from dsh 0.2.1, where the font group is a single delegation line.

- **No more jittering wide tables** —— Fixes a layout bug in dsh itself: hovering the bottom edge of a wide markdown table makes it flicker, because the hover state reserves a different height than the resting state. The patch pins `md-table-wide` at a plain `overflow-x: auto` — no DOM writes, restored on uninstall. The cost is that a wide table too wide to fit now always shows a horizontal scrollbar (wide tables that do fit keep showing none). Details in [DEVELOPMENT.md](DEVELOPMENT.md#宽表格为什么被钉在-auto) (Chinese).

## Requirements

- Supported dsh: **`0.4.0-rc.1`** (the current build baseline; this round's build, type check, 38 unit tests, real-page probes, and link / tarball install checks are all green), **`0.3.0`**, and **`0.2.2`** (the two fallback generations in the support window, tested in earlier rc rounds and not re-run this round); **`0.2.1` / `0.2.0`** have dropped out of the window — their code is kept this round but not re-run; **`0.1.7` and older are no longer supported** (the `engines.dsh` floor is still `>=0.2.0-0`, narrowed in the next cleanup) — see [Compatibility](#compatibility).
- The balance readout needs a DeepSeek account signed in to DSH; it reads ordinary and promotional wallets through the host's `deepseekAccount` service. When signed out or when the read fails, the bar shows an error message; theme, fonts, and settings are unaffected.

### Compatibility

| dsh | Status | Fonts |
|---|---|---|
| `0.4.0` | Build baseline (`rc.1` tested this round) | Font family and size are managed by dsh's own settings; the plugin injects none |
| `0.3.0` | Fallback generation in the support window (`rc.3` tested earlier, not re-run this round) | Same as above |
| `0.2.2` | Fallback generation in the support window (`rc.5` tested earlier, not re-run this round) | Same as above |
| `0.2.1` | Out of window; code kept (`rc.5` tested earlier, not re-run this round) | Same as above |
| `0.2.0` | Out of window; code kept (`rc.2` tested earlier, not re-run this round) | The plugin provides font replacement (interface / code fonts) |
| `0.1.7` and older | **Unsupported** (`0.4.0` dropped the `≤ 0.1.5` generation, `0.4.4` dropped `0.1.7`) | — |

The 0.4.0 generation removed the 0.1.5 compatibility code: that generation exposed the settings namespace through a different pair of interfaces (Host `installSection` plus browser `settingsScope`), which the plugin had to support with two schemas and two transports. **dsh releases very frequently, so the plugin only keeps the current baseline plus two generations of fallback and does not maintain compatibility with older releases.** With the baseline now at `0.4.0`, that window is `0.4.0` / `0.3.0` / `0.2.2`; `0.2.1` and `0.2.0` therefore drop out, but their font layer and nav-icon patch share the same code path as 0.2.2, so this compatibility-audit round keeps them and the next cleanup removes them (the 0.1.7 generation was removed in plugin 0.4.4).

The floor is also declared in `package.json` as `engines.dsh` (`>=0.2.0-0`): dsh 0.2.1 and newer refuse older hosts at install and startup, pointing at `dsh plugin allow-version` for an exact-version exemption (for temporary verification only; it does not restore compatibility). 0.2.0 does not read that field, so it keeps working as before. **0.1.7 / 0.1.5 do not read it either, so it cannot block a 0.4.x install — do not upgrade below 0.2.0; stay on plugin 0.3.x.** The floor is unchanged this round because the 0.2.0 code is still present; the next cleanup raises it to `>=0.2.1-0`. The fuller version history is in [DEVELOPMENT.md](DEVELOPMENT.md#版本现实) (Chinese).

## Install

From npm:

```sh
dsh plugin --profile web add dsh-nord
dsh web
```

Without a version, pnpm resolves the `latest` tag. Note that pnpm 11 introduces a 24-hour "new version cooldown": while a release is less than a day old, `@latest` does not resolve to it and silently installs the previous version instead (an easy trap right after publishing). For an exact version, spell it out — the number is in the badge above or in [CHANGELOG.md](./CHANGELOG.md), e.g. `dsh-nord@<version>`.

From this repository's source:

```sh
npm install && npm run build
dsh plugin --profile web add .
dsh --profile web --dump-config   # should show "# == dsh-nord"
dsh web
```

Straight from GitHub:

```sh
dsh plugin --profile web add github:verdana/dsh-nord#main
```

`#main` takes the tip of the branch; replace `main` with a commit sha to pin one.

Installing from git requires you to approve the package's build script (`allowBuilds`) in your profile's `pnpm-workspace.yaml`. dsh prints the exact line to paste on the first failure — that approval means letting the package run code at install time, so only do it for sources you trust. If you don't want users to take that step, install from npm or a local path as above.

Uninstall: `dsh plugin --profile web remove dsh-nord`.

### Upgrade

0.4.0 narrows the supported range and changes how fonts are owned, so remove before installing (on HMR-loaded profiles since dsh 0.2.1 an `add` over an installed package is refused):

```sh
dsh plugin --profile web remove dsh-nord
dsh plugin --profile web add dsh-nord
```

If dsh is still below `0.2.0`, do not move to 0.4.x: upgrade dsh to 0.2.0 or newer first, or stay on plugin 0.3.x (a pre-0.2.0 host does not read `engines.dsh`, so it will not block this install).

After installing, open Settings and confirm the *Nord theme* page is there: on 0.2.1 the font group is one explanatory line and fonts are chosen in Settings → General settings → Font size; on 0.2.0 the plugin's own font menus remain and keep their stored choices.

## Settings

Settings panel → left nav *Nord theme* (after General, Models, Built-in Plugins, and Agent presets):

| Field | Default | Meaning |
|---|---|---|
| `themeEnabled` | true | Apply the Nord palette |
| `fontEnabled` | true | Replace the font stacks; turn off to go back to dsh's own fonts |
| `uiFont` | `maple` | Interface font: preset id, `system`, or `custom` |
| `uiFontCustom` | empty | CSS `font-family` list used when `uiFont: custom` |
| `codeFont` | `maple` | Code font: preset id, `system`, `inherit` (follow the interface font), or `custom` |
| `codeFontCustom` | empty | CSS `font-family` list used when `codeFont: custom` |
| `balanceEnabled` | true | Show the balance bar at the bottom |
| `refreshSeconds` | 60 | Balance refresh interval, 15–3600 |
| `baseURL` | `https://api.deepseek.com` | Kept for compatibility; no longer used to read the balance |

Preset ids: `maple`, `jetbrains`, `cascadia`, `fira`, `sarasa`, `lxgw`, `harmony`, `misans`.

> `fontEnabled` / `uiFont` / `uiFontCustom` / `codeFont` / `codeFontCustom` only take effect on dsh **< 0.2.1**. From 0.2.1 the host manages fonts and sizes in its own settings (Settings → General settings → Font size as of dsh 0.2.2) and the plugin injects no font token at all; the fields stay so old documents still resolve and a downgrade keeps the previous choices.

You can also override by `id: dsh-nord` in the profile's `cordis.patch.yml`. A patch **replaces** the target row's whole `config`, so restate every key (missing keys fall back to schema defaults, so an old patch still boots):

```yaml
- id: dsh-nord
  config:
    themeEnabled: true
    fontEnabled: true
    uiFont: maple
    uiFontCustom: ''
    codeFont: inherit
    codeFontCustom: ''
    balanceEnabled: true
    refreshSeconds: 60
    baseURL: https://api.deepseek.com # kept for compatibility; no longer used to read the balance
```

`uiFontCustom` / `codeFontCustom` take CSS `font-family` syntax, comma-separated, e.g. `'LXGW WenKai', 'Microsoft YaHei'`. The plugin keeps only the family names it can recognize (semicolons, braces, quotes, parentheses and the like are dropped), re-quotes them, and appends CJK fallbacks; generic families such as `sans-serif` stay unquoted.

## License

[MIT](LICENSE)
