<!--
SPDX-FileCopyrightText: AdGuard Software Limited
SPDX-License-Identifier: GPL-3.0-or-later
-->

# AGENTS

## Table of Contents

- [Project Overview](#project-overview)
- [Technical Context](#technical-context)
- [Project Structure](#project-structure)
- [Build And Test Commands](#build-and-test-commands)
    - [Project Setup](#project-setup)
    - [Frontend (TypeScript)](#frontend-typescript)
    - [Platform (Swift/Xcode)](#platform-swiftxcode)
    - [Testing](#testing)
    - [Linting](#linting)
    - [Localization](#localization)
    - [Protobuf Schema](#protobuf-schema)
    - [Dependency Updates](#dependency-updates)
    - [Production Build And Deploy](#production-build-and-deploy)
- [Contribution Instructions](#contribution-instructions)
- [Code Guidelines](#code-guidelines)
    - [System Design](#system-design)
    - [Architecture](#architecture)
    - [Code Quality](#code-quality)
    - [Testing Discipline](#testing-discipline)
    - [Dependency Management](#dependency-management)
    - [Configuration & Documentation](#configuration--documentation)
    - [Markdown Formatting](#markdown-formatting)
    - [Other](#other)

## Project Overview

AdGuard Mini (formerly AdGuard for Safari) is a macOS ad-blocking application
for Safari and Apple Mail. It consists of a platform layer written in Swift
(main app + Safari extensions and the MailKit extension) and a UI layer written
in TypeScript (Preact/MobX modules rendered via WKWebView). The app uses Safari
Content Blocker, Web Extension, and MailKit Content Blocker APIs to block ads,
trackers, and annoyances. It also includes a Safari popup extension for
in-browser controls and a Protobuf-based schema for Swift/TS data
synchronization.

## Technical Context

- **Language/Version**: Swift 6 (platform, including the local SPM packages),
  TypeScript 5.x (UI)
- **Primary Dependencies**:
    - Swift: Sparkle (updates), XMLCoder, FilterListManager (AdGuardFLM),
      Sentry
    - TypeScript: Preact, MobX, esbuild, google-protobuf,
      @adguard/rules-editor, @codemirror/state, @codemirror/view,
      @codemirror/commands, @codemirror/language, @codemirror/search,
      @codemirror/autocomplete (the user-rules editor's direct
      CodeMirror 6 packages), @adg/adguard-rules-autocomplete
      (published package installed from the AdGuard Artifactory npm
      registry; the rule autocompletion behind the user-rules editor
      popup and the settings custom rule field — the CodeMirror 6
      adapter serves the editor and owns its popup keys, while the host
      binds `toggleAutocompletion` to a chord of its own, and the
      `adapters/textarea` string API serves the `Input`-based form),
      @lezer/highlight, vscode-oniguruma (the Oniguruma WASM grammar
      engine, inlined as a data URL), @adg/webview-utils-kit
      (internally-vendored fork at
      `AdguardMini/ui/packages/webview-utils-kit/`; Sciter-coupled
      APIs replaced with W3C/WebKit equivalents),
      @adg/rules-builder (published package installed from the AdGuard
      Artifactory npm registry; sources live in the
      `sciter-rules-builder` repository — the user-rules builder and
      simple tokenizer extracted from rules-editor v1, backed by
      `@adguard/agtree`), classix, date-fns, lodash
- **Storage**: UserDefaults, file-based storage (JSON/plist), Safari and
  MailKit Content Blocker rules (JSON)
- **Testing**: XCTest (Swift), Vitest (TypeScript)
- **Target Platform**: macOS 13+ (deployment), macOS 26+ (development machine),
  Safari extensions
- **Project Type**: single (Xcode project with multiple targets)
- **Performance Goals**: N/A
- **Constraints**: Safari Content Blocker API limits (max rules per extension),
  App Sandbox, Hardened Runtime
- **Scale/Scope**: Consumer macOS application distributed via App Store and
  standalone builds

## Project Structure

```text
adguard-mini/
├── AdguardMini/                          # Xcode project root
│   ├── AdguardMini.xcodeproj/            # Xcode project file
│   ├── AdguardMini/                      # Main app target
│   │   ├── DI/                           # Dependency injection containers
│   │   ├── Sources/                      # App source code
│   │   │   ├── AppDelegate.swift         # App lifecycle entry
│   │   │   ├── AppLifecycle/             # Lifecycle, reset, watchdog
│   │   │   ├── AppStore/                 # App Store / in-app purchase
│   │   │   ├── AppUpdater/               # Sparkle-based app updates
│   │   │   ├── Backend/                  # Backend API, licensing, web flows
│   │   │   ├── BrowserApi/               # Safari / XPC API providers
│   │   │   ├── Core/                     # Core services, protocols, DTOs
│   │   │   ├── CustomUrlSchemes/         # URL scheme / deep link handling
│   │   │   ├── Filters/                  # Filter management and Safari conversion
│   │   │   ├── ImportExport/             # Settings import/export
│   │   │   ├── Legacy/                   # AdGuard for Safari legacy mappers
│   │   │   ├── Licensing/                # License management
│   │   │   ├── LoginItem/                # Launch-at-login management
│   │   │   ├── Mail/                     # Mail Tracking Protection
│   │   │   ├── Migration/                # Versioned + legacy migrations
│   │   │   ├── ProtectionService.swift   # Enables/disables protection
│   │   │   ├── SafariExtensions/         # Safari extension management
│   │   │   ├── Sentry/                   # Sentry crash reporting setup
│   │   │   ├── ServiceSupervisor.swift   # Actor starting/stopping services
│   │   │   ├── Settings/                 # User settings management
│   │   │   ├── Support/                  # Support contact entry point
│   │   │   ├── Telemetry/                # Telemetry event definitions
│   │   │   ├── UI/                       # Native UI (status bar, menus, alerts)
│   │   │   ├── URLFilter/                # URL-filtering configuration
│   │   │   ├── Utils/                    # Utility extensions
│   │   │   ├── WebView/                  # WebView app glue: Services/ bridge impls + WebViewCallbackCoordinator
│   │   │   ├── WebViewAdapter/           # WKWebView hosting/adapter machinery (hosts, windows, message handlers, security)
│   │   │   └── main.swift                # Process entry point
│   │   ├── Resources/                    # Assets, plists, configs
│   │   └── Localization/                 # Swift localization strings
│   ├── PopupExtension/                   # Safari popup extension (toolbar UI)
│   │   ├── Popup/                        # Popup view and view model
│   │   ├── AGSEDesignSystem/             # Design system components
│   │   ├── ContentScript/                # Injected content scripts (npm)
│   │   ├── AdvancedBlocking/             # Advanced blocking logic
│   │   └── ExtensionSafariApi/           # Safari API bridge
│   ├── WebExtension/                     # Safari web extension
│   ├── GeneralContentBlocker/            # Content blocker: general ads
│   ├── PrivacyContentBlocker/            # Content blocker: privacy/trackers
│   ├── SecurityContentBlocker/           # Content blocker: security threats
│   ├── SocialContentBlocker/             # Content blocker: social widgets
│   ├── OtherContentBlocker/              # Content blocker: other annoyances
│   ├── CustomContentBlocker/             # Content blocker: user custom rules
│   ├── MailBlocker/                      # MailKit content blocker (Mail.app)
│   ├── URLFilterExtension/               # Safari URL-filtering web extension
│   ├── SharedSources/                    # Code shared across all targets
│   │   ├── DI/                           # Shared DI containers
│   │   ├── ContentBlockers/              # Content blocker shared logic
│   │   ├── CustomUrlSchemes/             # Shared URL scheme definitions
│   │   ├── ExtensionBrowserApi/          # Browser API abstractions
│   │   ├── FileSystem/                   # File storage protocols
│   │   ├── FiltersCompilation/           # FLM conditional-compilation constants
│   │   ├── ProductInfo/                  # App metadata and version info
│   │   ├── Statistics/                   # CoreData blocking statistics
│   │   ├── Storages/                     # Shared keychain / storage
│   │   ├── URLFilter/                    # URL filtering shared contracts
│   │   └── Utils/                        # Shared utilities
│   ├── MiniResources/                  # Generated Protobuf Swift schema + built WKWebView UI bundle
│   │   ├── ProtoSchema/                   # Generated Protobuf Swift schema (local SPM package)
│   │   └── WebUI/                         # Built WKWebView UI bundle injected into the app
│   ├── AdguardMini Builder/              # Build-time code generation
│   ├── AdguardMini Prebuilder/           # Pre-build scripts (deps, defaults)
│   ├── SafariExtension Builder/          # Safari extension build-time scripts
│   ├── AdguardMiniTests/                 # XCTest unit tests
│   ├── Scripts/                          # Shell scripts for build pipeline
│   ├── Helper/                           # Helper app target
│   ├── Watchdog/                         # Watchdog target
│   └── ui/                               # TypeScript UI source (bundled by esbuild)
├── bin/                                  # Toolchain wrappers generated by configure.sh
├── Support/Scripts/                      # Developer utility scripts (locales, proto schema, deps)
│   └── webview-screenshots/              # Live WebView screenshot tool (tray/settings)
├── .github/skills/                       # Copilot skills (figma-webview-diff, …)
├── docs/                                 # Technical docs (build/deploy, keyboard QA)
├── support-scripts/                      # Internal developer scripts (localization, workflows)
├── sciter-adguard-mini-private-template/ # Private build config template
├── configure.sh                          # Project setup script
├── package.json                          # Node.js dependencies (UI)
├── tsconfig.json                         # TypeScript configuration
├── tsconfig.tests.json                   # Test type-check config
├── vitest.config.mjs                     # Vitest config (aliases, jsdom)
├── vitest.setup.mjs                      # Vitest global setup
├── svgo.config.mjs                       # SVGO config for UI assets
├── Gemfile                               # Ruby dependencies
├── REUSE.toml                            # REUSE/SPDX licensing metadata
├── LICENSE.txt                           # Project license
├── LICENSES/                             # SPDX license texts
├── README.md                             # Project readme
└── DEVELOPMENT.md                        # Development setup guide
```

## Build And Test Commands

### Project Setup

- `./configure.sh dev` - Initialize development environment (captures toolchain,
  generates wrappers in `bin/`, installs protoc tools, sets up dependencies)
- `yarn` - Install frontend dependencies

### Frontend (TypeScript)

- `yarn build:dev` - Development build of UI (esbuild)
- `yarn build:prod` - Production build of UI (esbuild, minified)
- `yarn start` - esbuild watch mode for hot-reload development
- `yarn typecheck` - Type-check the UI with the project `tsconfig.json`
- `yarn esbuild:dev`, `yarn esbuild:prod`, `yarn esbuild:start` - Bundler
  entry points invoked by the commands above
- `yarn syncUI` - Rebuild the UI bundle, inject it into the **existing** built
  `.app` (no Xcode rebuild) and relaunch the app
  (`AdguardMini/Scripts/syncWebUI.sh`)
- `yarn watchProject` - Watch the bundled UI output and hot-swap it into the
  existing built `.app` on every change (run together with `yarn start`)
- `yarn lint` - Run ESLint on TypeScript sources
- `yarn lint:fix` - Auto-fix ESLint issues
- `yarn theme:generate` - Guarded: UI color tokens are vendored from
  `frontend-bundle` (`themes/variables`); the command prints re-copy
  instructions instead of regenerating
- `yarn svgo:optimize` - Optimize every SVG under `AdguardMini/ui` with
  `svgo.config.mjs` (the same config runs on staged SVGs via lint-staged)

### Platform (Swift/Xcode)

- **Preferred (Xcode MCP)**: Use `BuildProject` with
  `tabIdentifier` from `XcodeListWindows`. Requires the Xcode project to be
  open.
- **Fallback (terminal)**:
  `xcodebuild -project AdguardMini/AdguardMini.xcodeproj -scheme AdguardMini
  -configuration Debug-Standalone build`
  `Debug-Standalone` is the native debug variant (backed by
  `ConfigNative.xcconfig`); the project's build configurations are
  `Debug-Standalone`, `Debug-MAS`, `Release`, and `MAS` — `Debug` alone is not
  a valid configuration name.

### Testing

- **Preferred (Xcode MCP)**: Use `RunSomeTests` / `RunAllTests` with
  `tabIdentifier` from `XcodeListWindows`. Note: the active scheme's test plan
  must include `AdguardMiniTests`; if `GetTestList` returns 0 tests, fall back
  to the terminal method.
- **Fallback (terminal)**:
  `xcodebuild test -project AdguardMini/AdguardMini.xcodeproj -scheme
  AdguardMiniTests -configuration Release -derivedDataPath
  build/derived_data -skipPackagePluginValidation
  CODE_SIGNING_ALLOWED=NO`
  (`-scheme AdguardMini` declares no testables and discovers zero tests;
  `AdguardMiniTests` is the scheme that discovers them.)
- **TypeScript (Vitest)**: `yarn test` runs the TypeScript test suite
  (Vitest with the `jsdom` environment). `yarn test:coverage` adds the v8
  coverage report and enforces the thresholds configured in
  `vitest.config.mjs` and fails on both a test failure and a threshold
  breach, so the `ts-test` CI lane runs it alone and a coverage drop fails
  the pull request. The codegen smoke test
  (`tests/codegen/smokeTest.test.ts`) shells out to the vendored
  proto-generator and self-skips unless the project `.venv/bin/python3` can
  run it, so a checkout without that environment, and CI, stay fast.
- **Type-checked tests**: `yarn typecheck` checks production sources through
  `tsconfig.json`; `yarn typecheck:tests` runs `tsc -p tsconfig.tests.json
  --noEmit` over `AdguardMini/ui/tests/`, with `compilerOptions.paths`
  mirroring the `vitest.config.mjs` mock aliases. Vitest only transpiles, so
  the second command is the only thing that reads a test's types; the
  `ts-lint` CI lane runs both.
- **Component tests (Vitest)**: tests that render Preact components rely on the
  global setup in `vitest.setup.mjs` — it defines the bundler-injected globals
  (`translate`, `cx`, `tx`, `DEV`), the `preactHooks` global and
  `navigator.platform`, and `environmentOptions.jsdom.html` provides the
  `#app`/`#notify`/`#tooltip` mount points. `Theme`, `UILib`,
  `react`/`react-dom` resolve through `vitest.config.mjs`: the
  stores/theme/ui-lib mocks in `AdguardMini/ui/tests/mocks/`
  and `preact/compat`, as in the production bundle. Stylesheets are processed
  by the real PostCSS chain (`postcss-mixins` + `postcss-nested`) and read back
  as authored class names (`classNameStrategy: 'non-scoped'`).
  Test files are excluded from ESLint (`.test.ts`/`.test.tsx` ignores).
- **CI**: `yarn lint --quiet`, `yarn typecheck`, `yarn typecheck:tests` and
  `yarn test:coverage` also run on every pull request via the `ts-lint` and
  `ts-test` jobs in `.github/workflows/pr-check.yml` (Linux `team-sciter`
  pool, Node per `.nvmrc`), so TypeScript regressions, type errors and a
  coverage drop fail PR checks like the Swift lanes do. The same workflow
  runs the `proto-check` job, which compiles the schema with
  `protoc --fatal_warnings` through `./Support/Scripts/check_proto_schema.sh`
  using the version pinned in `.protoc-version`; the job downloads that
  `protoc` release for Linux and verifies the archive against
  `.protoc-checksum` before it runs.

### Linting

- Swift: `swiftlint lint --config .swiftlint.yml --working-directory AdguardMini`
  (config: `AdguardMini/.swiftlint.yml`)
- TypeScript: `yarn lint`
  (config: `AdguardMini/ui/scripts/lint/prod.mjs`)
- Pre-commit hook via Husky runs `lint-staged` on TypeScript files

### Localization

- `yarn locales:pull` - Pull translations from TwoSky
- `yarn locales:pushMaster` - Push base locale to TwoSky
- `yarn locales:check` - Validate locale files
- `./Support/Scripts/locales.sh push` - Push Swift base locale
- `./Support/Scripts/locales.sh` - Pull all Swift locales

### Protobuf Schema

- `./Support/Scripts/update_proto_schema.sh` - Regenerate Swift and TypeScript
  schema from Protobuf definitions. The regeneration deletes the generated
  trees first: `AdguardMini/MiniResources/ProtoSchema/Sources/` (except the
  hand-written `WebView/` subtree) and the generated TypeScript under
  `AdguardMini/ui/modules/common/apis/`
- `./Support/Scripts/check_proto_schema.sh` - Compile the schema with
  `protoc --fatal_warnings` as a warning gate; it first requires the exact
  `.protoc-version` pin (`31.1`)
- `.protoc-checksum` - SHA-256 of the pinned
  `protoc-<version>-linux-x86_64.zip` release archive; the `proto-check` job
  verifies the download against it
- Hand-written code lives only outside the generated trees:
  `AdguardMini/ui/modules/common/apis/impl/` (callback
  implementations, seeded once and never overwritten),
  `AdguardMini/MiniResources/ProtoSchema/Initialisers/` (Swift extensions),
  `AdguardMini/MiniResources/ProtoSchema/Sources/WebView/` (bridge), and
  `AdguardMini/AdguardMini/Sources/WebView/` (service implementations)
- `AdguardMini/ui/packages/proto-generator` - Local workspace package
  (`@adg/proto-generator`) holding the Swift and TypeScript codegen, trimmed
  from the upstream package (the C# converter/templates were removed — this
  project only generates Swift + TypeScript). It reads the schema through
  `protoc --descriptor_set_out --include_source_info`, compiled once per
  generator run, so it has no `.proto` parser of its own. Its
  `requirements.txt` pins `Jinja2==3.1.6` and `protobuf==7.36.2` (Python 3.10+),
  which `./configure.sh dev` installs into `.venv`. Yarn workspaces
  (`AdguardMini/ui/packages/*`) link it into `node_modules`
  (`node_modules/@adg/proto-generator`), which is how
  `AdguardMini/Scripts/updateProtoSchema.sh` resolves it; edits here take
  effect on the next regeneration.

### Dependency Updates

- `bin/ruby Support/Scripts/update_third_party_deps.rb` - Update all
  third-party dependencies
- `bin/ruby Support/Scripts/update_third_party_deps.rb`
  `--packages=assistant,safariconverterlib` - Update specific packages
- `bin/ruby Support/Scripts/update_third_party_deps.rb --dry-run` - Check
  for updates without applying

### Production Build And Deploy

Production builds and deployment run entirely in GitHub Actions
(`.github/workflows/`). The entry point is the `Tag & Deploy` workflow
launched with a semver tag (e.g. `v2.5.0`, `v2.6.0-beta.1`); the
prerelease suffix selects the release channel: no suffix = `release`,
`-beta.N` / `-rc.N` = `beta`, `-nightly.N` = `nightly`. Every release
builds the standalone (Developer ID + notarization) and MAS (App Store)
variants and publishes them to the static storage and
TestFlight respectively. For the full pipeline map, variant table, and
release checklist, see `docs/production-build-and-deploy.md`.

### WebView Screenshot Tool

- Live-capture screenshots of the **running** app's WKWebView modules (tray
  popover and settings window) without a dev server. Attaches to the live app
  (usually the DEBUG build launched from Xcode).
- Location: `Support/Scripts/webview-screenshots/` (`webview_screenshot.py` +
  `webview-screenshot` wrapper + `README.md`).
- Requirements: macOS, Python 3 (standard library only), and the **Screen
  Recording** + **Accessibility** privacy permissions granted.
- Commands (run from anywhere; the wrapper resolves the script path):
  - `./Support/Scripts/webview-screenshots/webview-screenshot list` — list
    AdGuard Mini CoreGraphics windows with their ids, titles, and geometry.
  - `./Support/Scripts/webview-screenshots/webview-screenshot capture tray [out.png]` —
    capture the tray popover (defaults to `.screenShotsReview/tray.png`).
  - `./Support/Scripts/webview-screenshots/webview-screenshot capture settings [out.png]` —
    capture the settings window (defaults to `.screenShotsReview/settings.png`).
  - `./Support/Scripts/webview-screenshots/webview-screenshot open tray|settings` —
    open a module via native UI (status-item click for tray, `Cmd+,` for
    settings). Best-effort.
- Notes: Synthetic clicks do NOT reach the tray WebView (non-key status panel),
  so the tool only screenshots/opens modules; use the Web Inspector to drive the
  UI. Window capture is coordinate-independent (`screencapture -l <CGWindowID>`)
  and robust to multi-display / negative-Y layouts.

### Figma ↔ WebView Visual Diff Skill

- Human-in-the-loop skill that compares a **live WKWebView module screenshot**
  (tray/settings) against its **Figma design render** and fixes **layout**
  discrepancies — element placement, sizes, spacing, and colors — rather than
  chasing pixel-perfect parity.
- Location: `.github/skills/figma-webview-diff/SKILL.md` (with `references/`
  docs: a diff-prompt template and a discrepancy→source map).
- Requires: the Figma MCP (`get_screenshot`, `get_design_context`,
  `get_variable_defs`) and Visor MCP (`ui_diff_check`) servers connected, plus
  the WebView Screenshot Tool prerequisites above.
- Invoke: provide a Figma selection URL (must include `node-id`) and the module,
  e.g. `/figma-webview-diff https://www.figma.com/design/<key>/<name>?node-id=1-2 tray`.
- Loop: render the Figma reference (`get_screenshot`) → capture the live WebView
  (`webview-screenshot capture`) → `ui_diff_check` → if differences, use
  `get_design_context`/`get_variable_defs` to fix the Preact/TS source →
  `yarn build:dev` → STOP and ask the user to reopen the exact screen before
  re-capturing. Never trust a stale capture. Apply quality gates (`yarn lint`,
  SwiftLint if Swift touched) before declaring done.
- Scope: only `tray` and `settings` are targetable today; for other modules use
  `webview-screenshot list` + manual `screencapture -l <id>`.

## Contribution Instructions

You MUST follow the following rules for EVERY task that you perform:

- PR title format: `AG-<task number> <summary>`, no colon, summary starts with
  a capital letter (e.g. `AG-59492 Add static PIR service URLs to Info.plist`).

- Before analyzing any TypeScript files, check custom type definitions at
  `AdguardMini/ui/@types`.

- You MUST run `yarn lint` and verify no new ESLint errors are introduced in
  changed TypeScript files.

- You MUST run `swiftlint lint --config .swiftlint.yml --working-directory AdguardMini`
  and verify no new SwiftLint warnings or errors are introduced in changed
  Swift files.

- You MUST build the project (see "Platform" section) and verify it compiles
  without new errors or warnings after making Swift changes.

- You MUST run tests (see "Testing" section) and verify no test failures
  after making Swift changes.

- You MUST update the unit tests for any code you change so they cover the new
  behavior, and verify the whole suite still passes.

- When making changes to the project structure, ensure the Project Structure
  section in `AGENTS.md` is updated and remains valid.

- If the prompt essentially asks you to refactor or improve existing code, check
  if you can phrase it as a code guideline. If it's possible, add it to
  the relevant Code Guidelines section in `AGENTS.md`.

- After completing the task you MUST verify that the code you've written
  follows the Code Guidelines in this file.

- SafariConverterLib and @adguard/safari-extension versions MUST always be
  exactly the same for compatibility. After updating either, verify and
  synchronize both.

- A finding that points to an explicit `// TODO: AG-<task>` trade-off scoped
  to the current change is an acknowledged decision: flag it in the review
  with its severity and the JIRA reference, but it MUST NOT block the merge
  on its own. Unblocked, untracked concerns and ordinary findings still
  apply as usual.

## Code Guidelines

### System Design

AdGuard Mini is a long-running macOS desktop application composed of a Swift
platform layer and a WebView/TypeScript UI. Design for a resource-rich but
long-lived environment:

- The app runs as a long-lived process — release resources (file handles, XPC
  connections, timers, `NotificationCenter` observers) proactively; do not
  rely on process exit to free them.
- Handle multiple WKWebView windows (tray, settings, onboarding) and concurrent
  user actions safely; use Swift Concurrency and `@MainActor` rather than raw
  shared-state mutation (see the Concurrency guideline in Other).
- Persist user preferences and window geometry across restarts via
  `UserDefaults` and the shared App Group storage, and restore them on launch.
- Perform heavy work (filter conversion, downloads, FLM operations) off the
  main thread; keep the UI responsive.
- Support graceful shutdown — cancel in-progress tasks and stop services
  through `ServiceSupervisor` before the app exits.
- Handle crashes gracefully — report through Sentry and never corrupt the
  shared App Group data that Safari extensions depend on.
- Safari extensions and the MailKit extension run in separate sandboxed
  processes and MUST keep working when the main app is absent (see the
  Extension independence guideline in Other).

### Architecture

The codebase should follow these universal design principles:

- **Separation of Concerns** — each module owns one aspect of the system
  (filters, licensing, WebView bridge, storage).
- **Single Responsibility Principle** — every file, class, or function has one
  reason to change.
- **Dependency Direction** — dependencies point downward: UI → services →
  domain / core; lower layers never import higher ones.
- **Explicit Boundaries** — cross-target code goes through `SharedSources/`
  and Protobuf interfaces; do not reach into another module's internals.
- **Data Flow Clarity** — user actions flow TS → Protobuf → Swift service →
  storage, and results flow back via registered callbacks.
- **Minimize Coupling, Maximize Cohesion** — services interact through narrow
  `*Dependent` protocols rather than concrete types.
- **Make Invalid States Impossible** — model state with Swift enums/optionals
  and Protobuf types so illegal combinations fail at compile time.
- **Observability Built-in** — logging (`Subsystem`) and Sentry reporting are
  first-class, not afterthoughts.
- **Keep It Boring** — prefer the established DI + service-supervisor pattern
  over novel abstractions.

The easiest way to achieve these principles is **layered architecture**.
This project's layers, from top to bottom:

```text
Native UI (status bar, menus, alerts) + WebView UI (TypeScript/Preact/MobX)
     ↓
WebView Bridge (Protobuf services + callbacks, window lifecycle)
     ↓
Service Layer (ProtectionService, UserSettingsService, SafariExtensions,
               Mail, URLFilter, LoginItem, AppLifecycle, Migration, Telemetry)
     ↓
Domain + Backend (FiltersSupervisor, SafariConverter, BackendService,
                  LicenseService)
     ↓
Core (KeychainManager, AMFileManager, NetworkManager, EventBus, DTOs)
     ↓
SharedSources (storage, content-blocker handlers, file system, statistics)
```

Each layer may call the layer below it; no layer may depend on a layer above
it. For example, `SettingsServiceImpl` (bridge) calls `UserSettingsService`
(service), which persists through `SharedSettingsStorage` (shared), while
`FiltersSupervisor` (domain) drives `SafariConverter` and writes the Content
Blocker JSON consumed by the extension targets.

**Project-specific architecture conventions:**

1. **Dependency Injection**: The app uses a custom DI container pattern.
   Main app services are registered in `AdguardMini/AdguardMini/DI/`, shared
   services in `AdguardMini/SharedSources/DI/`, and extensions have their own
   `DIContainer.swift` files.

   **Rationale**: Decouples components and enables testability across multiple
   targets.

2. **Multi-target structure**: Code shared between the main app and its Safari
   and MailKit extensions MUST be placed in `SharedSources/`.
   Extension-specific code stays in the respective extension directory.

   **Rationale**: The extensions run in separate processes; shared code
   avoids duplication while respecting target boundaries.

3. **Protobuf schema sync**: Swift and TypeScript communicate via Protobuf.
   Schema definitions live in `AdguardMini/ui/schema/`. Generated Swift
   code goes to `AdguardMini/MiniResources/ProtoSchema/Sources/`, generated
   TypeScript goes to `AdguardMini/ui/modules/common/apis/` (`callbacks/`,
   `requests/`, `types/`). Generated service protocols declare each reply
   `promise` as `sending`: implementations MUST declare the same `sending`
   parameter and hand the promise to the `Task` as is, without re-binding it
   through `nonisolated(unsafe)`.

   Regeneration deletes the generated trees before it writes them, so a file
   inside a generated tree is disposable. Hand-written code MUST live outside
   them: TypeScript callback implementations in
   `AdguardMini/ui/modules/common/apis/impl/` (seeded once by the
   generator, never overwritten), Swift extensions in
   `AdguardMini/MiniResources/ProtoSchema/Initialisers/`, bridge code in
   `AdguardMini/MiniResources/ProtoSchema/Sources/WebView/`, and service
   implementations in `AdguardMini/AdguardMini/Sources/WebView/`. A
   hand-written TypeScript callback MUST implement the generated
   `I<Name>CallbackServiceInternal` interface, so the compiler reports every
   missing method after a schema change.

   **Rationale**: Ensures type-safe communication between Swift platform layer
   and TypeScript UI layer; the `sending` contract states the reply handover
   once, at the protocol, where the compiler checks it. A tree boundary, not a
   filename exception, is what makes the deletion step safe: the cleanup can
   remove a whole directory without having to tell generated files from
   hand-written ones.

4. **UI modules**: Each UI module (`tray`, `settings`, `onboarding`,
   `userrules`) runs independently in its own WKWebView window. Shared
   code lives in `modules/common/`. The `userrules` module opens as a
   Swift-owned child `NSWindow` + `WKWebView` (invoked from either the
   tray or settings modules), unlike the other three modules which open
   as top-level windows.

   The Protobuf bridge is deployed atomically: the Swift platform and the
   WebView UI ship in a single app bundle, and the schema is an in-memory
   wire only — messages are never serialized to durable storage.
   Consequently, removing or renaming fields does not require reserving
   their tag numbers and names; deleted tags may be freely reused in later
   schema revisions.

   **Exception**: if a message is ever persisted (UserDefaults, files,
   CoreData) or crosses a version boundary, mark deleted tags and names as
   `reserved` to prevent silent wire corruption.

   **Rationale**: Module isolation prevents coupling and allows independent
   loading.

5. **Observable window state over custom events**: In TypeScript UI modules,
   window-level state such as visibility or the effective theme SHOULD be
   modeled as MobX observable fields on the module's store rather than
   hand-rolled event/action classes. When a value has multiple sources (for
   example, the theme preference in the settings proto and the platform's
   `OnEffectiveThemeChanged` callback), merge them into the single observable
   in the store (`setSettings` applies explicit preferences immediately and
   resolves `system` against the platform). `observer` components and hooks
   then re-render automatically when the state changes.

   **Rationale**: MobX already drives component updates across these modules;
   custom pub/sub events duplicate that machinery and require manual
   subscribe/unsubscribe wiring. A single merged source of truth keeps
   consumers trivial (`useTheme` becomes a one-line effect on the observable).

6. **Declarative story-frame navigation**: Story frames MUST declare navigation
   and buttons as data (`nextFrameId`, `buttons`) rather than imperative
   navigation callbacks or button components. Back navigation follows the path
   the user took via a per-story history stack; when the stack is empty it
   falls back to the previous linear frame, then the story boundary. Frame
   image sizing is derived from the declared button count (0 → large,
   1 → medium, ≥2 → small), never from the presence of a `component` field.

   **Rationale**: Keeps story configuration declarative and unit-testable;
   history-based back preserves the user's actual journey across non-linear
   jumps, and button-count sizing keeps layouts correct as button counts vary.

7. **WebView adapter vs. app glue separation**: WKWebView hosting/runtime
   machinery (`WKWebViewAppHost`, window controllers, message handlers,
   navigation/security, timeout monitoring, failure presenter) MUST live in
   `Sources/WebViewAdapter/`, structurally separated from the app-domain
   WebView bridge glue that stays in `Sources/WebView/` (the `Services/`
   bridge implementations and `WebViewCallbackCoordinator`). New WebView
   machinery goes in `WebViewAdapter/`; new service bridges go in
   `WebView/Services/`. Both folders are plain (non-package) app-target
   sources today — the separation mirrors the former
   `mac.sp-sciter-sdk`/`SciterSwift` package boundary and keeps a clean
   on-ramp to promoting `WebViewAdapter/` into a local SPM package later.
   The adapter MAY use the generic AML utility `UIUtils` (window
   registration and activation policy are host-level concerns), but MUST
   stay free of app-domain services (`FLM`, app services) and app-specific
   glue.

   **Rationale**: Explicitly separates reusable adapter code from
   application-specific glue so the module boundary is visible in the
   project tree (per PR AG-57496 review), keeps the adapter free of
   app-domain services (`FLM`, app services) — with the sole generic-utility
   exception of AML `UIUtils` — and eases a future package extraction.

8. **Persisted one-time UI flags**: A flag that makes the UI show something
   only once (a tooltip, a hint, a one-off label) MUST be persisted on the
   platform side — a `UserDefaults` key in `Resources/Defaults.plist` exposed
   through `UserSettingsService` and carried to the module over the bridge —
   never held in WebView module state. The module renders the element from
   the persisted value and MUST NOT show it while that value is still unknown
   (an unanswered flag would arm the element on every window open), then
   writes the flag back once the element has been shown or dismissed.

   **Rationale**: WKWebView modules are destroyed with their window, so
   "shown once" state kept in a MobX store is re-armed every time the window
   is reopened, and never survives a relaunch. Persisting the flag in
   `UserDefaults` makes the intended semantics — shown on the first open,
   never again afterwards — hold for every module.

9. **XPC reply sendability and one-shot delivery**: Every reply closure of
   `@objc protocol MainAppApi` MUST be declared `@escaping @Sendable`, and
   both conformers (`SafariApiProvider` and `ExtensionSafariApiClientImpl`)
   MUST repeat the identical type: the compiler accepts a witness that omits
   `@Sendable`, so review checks the repetition. `withSafariApi` takes
   `@Sendable` closures because the reply crosses `DispatchQueue` boundaries
   and a retry. Each forwarder wraps its reply with `OneShotReply.make`
   before the failure path and the remote proxy can deliver it. Do not add
   `nonisolated(unsafe)`: the only permitted binding is the compiler-required
   one in the `CheckedContinuation` callback of `SafariApiInteractor`,
   limited to `resume(returning:)`.

   **Rationale**: `sending` does not fit this path, and a second delivery
   would double-resume a `CheckedContinuation` and trap.

**Known exclusions** (acceptable today, to be improved over time):

- `ServiceLocator` is a large Service Locator / God Object that lazily builds
  and injects ~30 services, hiding the real dependency graph
  (`AdguardMini/AdguardMini/DI/ServiceLocator/ServiceLocator.swift`).
- `WebView/Services/` `*ServiceImpl` bridge classes (e.g.,
  `SettingsServiceImpl`) conform to many `*Dependent` protocols and hold
  business logic, violating Interface Segregation and mixing the bridge and
  service layers.
- `SharedDIContainer.shared` is a global mutable singleton with fixed
  implementations, which complicates testing and isolation.
- Legacy "AdGuard for Safari" migration code lives in the main target without
  isolation (`Sources/Legacy/`, `Sources/Migration/`).

### Code Quality

1. **SwiftLint compliance**: All Swift code MUST pass SwiftLint with the
   configuration at `AdguardMini/.swiftlint.yml`. Key rules:
   - Line length: 120 characters (warning)
   - File length: no enforced limit (`file_length` is disabled in
     `AdguardMini/.swiftlint.yml`); keep files under 400 lines
   - Function body length: 70 lines
   - `force_try` is an error
   - TODOs MUST include a JIRA reference (e.g., `// TODO: AG-1234`)
   - Use `CGRect`/`CGSize`/`CGPoint` instead of `NSRect`/`NSSize`/`NSPoint`
   - SwiftUI state properties MUST be private
   - No `[DBG]` logging
   - Use SPDX license headers, not legacy `Created by` / `Copyright` headers
   - `inclusive_language` is an error
   - No redundant boolean conditions (`== true`, `== false`)
   - Capitalize the first word in comments (a leading code reference in
     backticks is accepted):
     ```swift
     // Good: the first word starts with a capital letter.
     // `SMCopyAllJobDictionaries` is the only way to query login item status.

     // Bad: the first word starts with a lowercase letter.
     // this comment would be flagged by SwiftLint.
     ```
   - Analyzer rules enabled: `unused_declaration`, `unused_import`,
     `capture_variable`, `typesafe_array_init`
   - Every `// swiftlint:disable` command MUST be preceded by a plain
     comment explaining why the rule is suppressed:
     ```swift
     // Labeled parameter makes the role of the closure explicit.
     // swiftlint:disable:next trailing_closure
     ```
   - The `excluded` list in `AdguardMini/.swiftlint.yml` MUST stay in sync
     with the project layout. It currently covers the generated Protobuf
     schema and built WebView bundle (`MiniResources/**`, `**/*.pb.swift`),
     the UI package sources (`ui/packages/**`), Xcode and SPM build products
     (`build/**`, `**/.build`), vendored dependencies (`.bundle/**`), and
     Xcode file templates (`Support/XcodeTemplates/**`). When the layout
     changes — renamed or moved build output directories, new vendored
     dependencies, a new generated-sources location — update the exclusions
     in the same change.

   **Rationale**: Enforces consistent code style and prevents common issues.

2. **ESLint compliance**: All TypeScript code MUST pass ESLint with the
   configuration at `AdguardMini/ui/scripts/lint/prod.mjs`.

   **Rationale**: Ensures consistent TypeScript code style.

3. **SPDX license headers**: New files MUST use SPDX format with a blank
   comment line (`//`) between the two SPDX lines, followed by a file name
   block:
   ```swift
   // SPDX-FileCopyrightText: AdGuard Software Limited
   //
   // SPDX-License-Identifier: GPL-3.0-or-later

   //
   //  FileName.swift
   //  AdguardMini
   //
   ```

   **Rationale**: Required by project licensing policy (GPL-3.0-or-later).

4. **Top-level documentation**: All top-level code declarations (functions,
  components, classes, interfaces, types, enums, and exported constants)
  MUST include documentation comments.
  - TypeScript: JSDoc comments
  - Swift: documentation comments (`///`)
  Documentation SHOULD describe purpose, inputs, outputs, and important usage
  constraints when applicable.

  **Rationale**: Keeps code understandable during maintenance and review,
  and makes API usage clearer for all contributors.

5. **Comments in code**: An in-code comment justifies the statement it
   accompanies; it does not narrate what the code does.
   - Comment only critical, non-obvious places — a constraint, a
     workaround, an invariant that the code cannot express on its own.
     Code that reads clearly stays uncommented; the *what* is already in
     the code.
   - One line maximum. A comment MUST fit on a single `//` line; never
     write multi-line comment blocks. If the reason does not fit on one
     line, restructure the code instead of extending the comment.
   - Documentation comments (`///`, JSDoc) are governed by the
     "Top-level documentation" rule above. SPDX headers and `swiftlint`
     directives are structural, not explanatory, and are exempt.
   - Keep them self-contained: comments are read without the discussion
     that produced them. Do not cite reviews, PRs, or commits, do not say
     "as agreed" or "as discussed", and do not record what was changed or
     reverted.
   - Do not carry a JIRA issue number, with exactly one exception: a
     `TODO`, where it is required (see the `todo_jira` SwiftLint rule
     above). The ticket that prompted the change belongs in the commit
     message and the pull request.
   ```swift
   // Good: one line, self-contained, and explains why.
   // AppKit still owns an ordered-out window, so teardown closes it.

   // Bad: restates what the code already says.
   // Increment the counter and return it.
   counter += 1
   return counter

   // Bad: a multi-line block where one line would do.
   // AppKit still owns an ordered-out window even after the
   // call returns, so teardown closes it.
   self.window.close()

   // Bad: references a discussion that is not part of the code.
   // Per the review thread, we no longer await the reload here.
   self.scheduleReload()

   // Bad: a ticket number readers cannot act on.
   // Close the window on teardown (AG-12345).

   // The one place a ticket belongs:
   // TODO: AG-1234 Validate the icon rect instead of sleeping.
   ```

   **Rationale**: A comment that restates the code is noise that goes
   stale on the next edit, and a comment that references a review thread
   or records the change history is unreadable without that context —
   commits and `git blame` already carry it. A ticket number ages badly
   for the same reason. `TODO` is different: it is a promise about work
   not yet done, so it needs somewhere to track that work. A comment
   that needs several lines marks code that does not read clearly, so
   the one-line limit pushes the explanation back into the code.

6. **Explicit `self` in Swift**: Inside a class, every reference to an
   instance method or stored property MUST be written with `self.` — not
   only in escaping closures, where the compiler already demands it.
   ```swift
   // Good: the receiver is visible on every line.
   private func armIdleTimer() {
       guard self.idleBlocker() == nil else {
           self.cancelIdleTimer()
           return
       }
       self.idleTask?.cancel()
   }

   // Bad: `idleTask` could be a property, a local, or a captured variable.
   private func armIdleTimer() {
       guard idleBlocker() == nil else {
           cancelIdleTimer()
           return
       }
       idleTask?.cancel()
   }
   ```

   **Rationale**: An unqualified name says nothing about what it refers to —
   instance state, a local, a shadowed parameter, a free function — so a
   reader must hold the enclosing scope in their head to know what a line
   touches, and a new local that shadows a property reads as correct. It also
   matches escaping closures, where `self.` is mandatory anyway, so code does
   not change shape when it moves into one. SwiftLint can enforce this with
   the `explicit_self` analyzer rule (`swiftlint analyze`), which is
   correctable and currently not enabled.

7. **Card-based UI composition**: In TypeScript UI modules, card collections
  (for example, health/status cards) SHOULD be split so each card is a
  separate component file in the local `components/` folder. Card-specific
  text, actions, and visual configuration SHOULD live inside that card
  component.

  **Rationale**: Keeps orchestration components small and makes card behavior
  easier to maintain, test, and reuse.

8. **Specification and design fidelity**: When writing feature specifications
  or implementation plans, every requirement, UI element, and design detail
  MUST trace back to an authoritative source: JIRA description, Figma design,
  explicit user confirmation, or a documented assumption. Never invent UX
  details (counts, icons, button text, spacing, layout elements) that are not
  present in the source materials.

  - Design details (icons, button text, spacing, colors) MUST come from Figma.
    If Figma tools are unavailable, use the REST API or flag the gap.
  - When adding something not explicitly in the sources, mark it as
    `[ASSUMPTION]` and seek confirmation before implementing.
  - Example anti-pattern: JIRA says "a Show hidden card appears" → do NOT add
    "showing N hidden stories" unless Figma or JIRA explicitly includes it.

  **Rationale**: Prevents fabricated requirements from entering the codebase
  and ensures the implementation matches the designer's intent.

7. **Doc comments describe the documented type only**: Doc comments MUST
  describe the purpose and behavior of the documented type itself. They
  MUST NOT reveal the internal implementation of other modules — how a
  consumer works, why a consumer exists, or build/test wiring (test target
  membership, "extracted so it can be unit-tested").
  References to other types are allowed only where they are part of the
  documented type's own contract: its data flow (who writes/reads it),
  platform or threading constraints it must respect, or a brief pointer to
  an adjacent type. Testability, consumer wiring, and linker details belong
  in the consumer's own documentation.

  **Rationale**: Keeps documentation stable when consumers change and
  prevents internal wiring and test-infrastructure details from leaking
  into type contracts, while preserving contract-level cross-references.

8. **Fatal errors**: `fatalError` is reserved for failures of a fundamental
   mechanism the process depends on: a missing App Group container or shared
   storage, a failed filter engine initialization. Such a failure
   puts the process in a severely broken state (broken provisioning, missing
   resources) that cannot be recovered at runtime, and degrading would only
   mask it — the same mechanism serves other data, including critical data.
   Ordinary per-operation failures (network, decode, missing file) MUST NOT
   crash: handle them with optionals, errors, and fallbacks.

   Availability of a shared container or storage is a binary, process-wide
   property: if it is missing, every consumer of it is broken, so a failable
   or caller-supplied initializer for a single consumer neither keeps the
   process functional nor prevents a crash — the same precondition already
   fails the other initializers built on that mechanism. Do not soften an
   initializer based on what data it carries today (for example "UI-only"
   metadata): the criterion is the mechanism, not the data, because the same
   mechanism may later carry critical data.

   **Rationale**: Matches the established convention and keeps crashes loud
   and meaningful for genuinely fatal conditions only.

9. **Enforced data contracts**: Values crossing a boundary (wire format,
   shared storage, an endpoint payload) are governed by a contract with the
   producer. Required fields are enforced loudly: the consumer fails and
   logs when they are missing or invalid, and does not silently degrade
   around a contract violation — the same mechanism may carry other,
   critical data. The producer and the consumer validate under one
   contract: the writer MUST NOT persist values the reader would reject.
   Optionality is a deliberate contract decision (absent is a valid state),
   never a fallback that masks a broken producer.

   **Rationale**: Keeps backend and versioning contract violations visible
   instead of papering over them.

10. **Boolean names state the condition they hold (Swift + TS)**: A boolean
    property, flag, or local MUST be named for the condition it carries, in
    the module's own terms — not for the UI region or the element it
    positions. `hasIntroOfferPrice`, not `isOfferBlockVisible`. One concept
    keeps one name across the module: the same value passed to a helper under
    a second name reads as another entity and hides its effect at the call
    site, as a layout flag that silently gated promo-card visibility did.
    Rename a misleading local when the change removes the reason the old name
    existed.

    **Rationale**: A name that describes an area or an element instead of a
    condition forces the reader to open the calculation to learn what the flag
    means, and a second name for one value makes the caller's effect invisible.

11. **Compiler warnings**: A change MUST NOT introduce new compiler warnings.
    Check the build output (see "Platform" section for the Swift command and
    `yarn typecheck` for the TypeScript type check) against the warnings
    present before the change. A warning in a file the change touches MUST be
    fixed when the fix stays local to that file; otherwise report it. A
    warning MUST NOT be silenced with a compiler flag, a cast to `Any`, or an
    `@unchecked` conformance without a rationale.

    **Rationale**: In Swift 6 an isolation-contract violation surfaces as a
    warning long before it becomes an error, so a warning is a defect the
    build has not rejected yet; a migration that leaves them behind hides the
    problems it exists to fix.

12. **Explicit member imports**: The project enables
    `SWIFT_UPCOMING_FEATURE_MEMBER_IMPORT_VISIBILITY = YES` for all Xcode
    targets and configurations in `AdguardMini/CommonConfig.xcconfig`. The
    local Swift packages (`ProtoSchema`, `AGSEDesignSystem`) enable the same
    feature in their `Package.swift`. Import every module whose types or
    members a file uses directly — never rely on a transitive import; a
    missing import fails the build. MAS-only code is type-checked only in the
    `Debug-MAS` and `MAS` configurations; build one of them before you claim
    the flag is clean.

    **Rationale**: Member-import visibility catches code that compiles only
    because the needed module arrived transitively.

13. **Nonisolated async and `@concurrent`**: The project enables
    `SWIFT_UPCOMING_FEATURE_NONISOLATED_NONSENDING_BY_DEFAULT = YES` for all
    Xcode targets and configurations in `AdguardMini/CommonConfig.xcconfig`,
    so a `nonisolated async` function runs on its caller's actor. The local
    Swift packages (`ProtoSchema`, `AGSEDesignSystem`) do not enable the
    feature and keep the off-actor default. A function that does blocking
    work directly in its body MUST be marked `@concurrent` when
    `@MainActor` code can reach it. Blocking work means FLM (a Rust FFI),
    the content blocker converter, keychain access, or file I/O.
    `SWIFT_APPROACHABLE_CONCURRENCY` does not imply the flag in Swift 6
    mode. The annotation goes on the implementation, not on the protocol
    requirement: a `@concurrent` requirement makes `self` a `sending`
    parameter at every call site.

    **Rationale**: With the flag, a `nonisolated async` function called from
    the main actor runs on main, so a blocking body freezes the UI.
    `@concurrent` states the off-actor guarantee at the declaration, which
    the compiler enforces for the declaration itself.

14. **SVG assets**: SVG files under `AdguardMini/ui` are committed already
    optimized. `yarn svgo:optimize` sweeps the whole tree, and
    `.lintstagedrc.js` runs the same config on a staged SVG, so an asset
    committed through the hook is optimized too. The config preserves
    `viewBox` and `<desc>` and keeps `stroke` because some icons take their
    stroke color from `.pcss`; `removeUselessStrokeAndFill` would otherwise
    drop `stroke-width` from files that carry no inline `stroke`.
    `collapseGroups` is off because SVGO 4.1.0 drops a group `opacity` whose
    child has its own, and `opacity` multiplies rather than inherits, so the
    illustrations get denser.

    **Rationale**: Committing optimized assets keeps the WebUI bundle small
    without a build step that rewrites sources, and the three overrides are
    what separates a visually identical file from a broken one.

15. **Feature switches in the page title**: A settings page whose feature can be
    turned on and off renders that switch through `SettingsTitle.controls`
    rather than in a separate row. The switch follows the title (and its "New"
    badge) and precedes the context-menu icons; the page MUST NOT repeat its
    own title as a switch row under the header.

    **Rationale**: The design system's `Title Item` keeps the switch of the
    page's feature next to the heading, so a switch row repeated the heading
    and its description the header already showed, and read as a second,
    unrelated control.

### Testing Discipline

1. **XCTest for Swift**: Unit tests are located in `AdguardMini/AdguardMiniTests/`.
   New logic SHOULD have corresponding tests.

   **Rationale**: Prevents regressions in platform code.

2. **No `@testable import`**: Swift test files MUST NOT use `@testable import`.
   Instead, source files under test MUST be added directly to the
   `AdguardMiniTests` target in Xcode. This means tested code must have
   `internal` or higher access level by default — do not add `public` solely
   to satisfy tests.

   **Rationale**: Avoids bypassing access control, keeps the test build honest,
   and mirrors real client usage of the code under test.

3. **Vitest for TypeScript**: TypeScript tests use Vitest (NOT Jest — see
   "Build And Test Commands" section). Test files SHOULD follow the
   `*.test.ts` / `*.test.tsx` naming convention.

   **Rationale**: Ensures UI logic correctness with one runner for both the
   editor and CI, sharing the config with the production alias set.

4. **Type-checked tests**: Vitest strips types without checking them, and
   test files are excluded from ESLint, so `tsconfig.json` (`yarn typecheck`)
   covers production sources only. Every test tree MUST stay type-checked
   through `yarn typecheck:tests` (`tsconfig.tests.json`, no emit), and CI
   MUST run both: neither replaces the other.

   `tsconfig.tests.json` MUST mirror the `vitest.config.mjs` mock aliases in
   `compilerOptions.paths`, so tests are checked against the modules they
   actually run against. Redirecting the aliases back to the real modules
   breaks the check in both directions: a mock-only export
   (`__resetSettingsTestStore`) is reported as missing, and a writable mock
   field (`store.router`) as read-only, while the mock's ambient
   `declare global` (`translate`, `tx`) collides with the real module's.

   **Rationale**: Without the second check a type error in a test file
   reaches `master` uncaught, because nothing in CI reads a test's types —
   the runner only transpiles it.

5. **Lint-staged test triggers**: `.lintstagedrc.js` maps every
   `AdguardMini/ui/**/*.{ts,tsx}` change to `yarn lint --quiet` and
   `yarn test --silent`, so new TypeScript tests and tested sources are covered
   automatically. Add an entry only for a new input type the tests depend on
   (for example `.twosky.json`).

   **Rationale**: Prevents regressions from slipping through code review by
   catching failures at commit time.

6. **Environment-independent tests**: Tests MUST NOT depend on, or be affected
   by, the developer's local environment — files on disk (`devConfig.json`),
   network availability, system state (UID, macOS version), or ambient
   settings. Make the code under test read an injected value or a pure
   compiled-in default instead of ambient state. Only in exceptional cases
   where ambient state is the very contract under test (for example a
   platform-availability check) may a test consult it, and then it MUST be
   explicit about it.

   **Rationale**: Keeps the suite green and deterministic on every machine and
   in CI, regardless of what a developer happens to have configured locally.

7. **Test-module aliases cover only what the tests reach**: in
   `vitest.config.mjs`, a mock alias (exact or wildcard) MUST cover only the
   module paths a test reaches — directly or through tested source. A path
   that only untested modules import MUST resolve to the real module
   instead of a mock. Enum values SHOULD be re-exported from their
   side-effect-free source rather than copied, so a mock cannot drift from
   the real members.

   **Rationale**: `test:coverage` transforms every measured file. When an
   aliased subpath has no mock file behind it, Vite fails to resolve the
   import, the coverage provider silently falls back to the raw source and
   drops the file (`Failed to parse ... Excluding it from coverage`) — the
   reported percentage then covers only the files that happened to
   resolve. A wildcard alias is always wider than the tests need, so scoping
   it to the tested paths keeps the mock set small and makes an unhandled
   subpath fail loudly instead of vanishing from the report.

   In the current config this is why `SettingsStore` and `SettingsStore/*`
   stay aliased to `tests/mocks/settingsStore/` (a tested callback service
   and `menuLogo.test.tsx` read them) with the single subpath
   `SettingsStore/modules/SettingsRouter` mapped to the real module, whose
   enum carries the routes the mock does not declare — while `OnboardingStore`
   and `TrayStore` are aliased only as exact barrels, their `.../modules`
   subpaths resolving to the real stores because no test imports them.

### Dependency Management

- **Pin dependency versions explicitly** — avoid version ranges that allow
  automatic upgrades to untested releases. For Swift Package Manager, pin to
  exact versions; for the UI, prefer exact versions in `package.json`.
- **Prefer vanilla solutions** — use the Swift standard library / Foundation
  and TypeScript built-ins before adding a dependency.
- **Reputable sources only** — dependencies MUST come from well-established,
  actively maintained projects (judge by downloads, activity, maintainers).
- **Avoid unpopular libraries** — do NOT add niche or obscure packages with
  limited adoption; they add security and maintenance risk.
- **Minimize dependency count** — every dependency increases attack surface,
  bundle size, and maintenance burden. Justify each addition.
- **Use the latest stable version** — check the package registry (npm / SPM)
  for the current stable release instead of copying old version numbers from
  memory or other projects.
- **SafariConverterLib and @adguard/safari-extension versions MUST always
  match exactly** — after updating either, verify and synchronize both.

**Rationale**: Fewer, well-vetted dependencies reduce security
vulnerabilities, supply chain risk, and long-term maintenance cost.

**Known exclusions** (to be fixed): `package.json` currently uses caret (`^`)
ranges for all runtime and dev dependencies rather than exact pins.

### Configuration & Documentation

1. **Build configuration** lives in `.xcconfig` files (`AppConfig.xcconfig`,
   `CommonConfig.xcconfig`, `ConfigMAS.xcconfig`, `ConfigNative.xcconfig`).
   `UserDefaults` defaults are generated by `AdguardMini Prebuilder`, and
   build settings are provided by CI and xcodebuild build arguments.

2. **Version and build number** come from external sources (CI / xcodebuild
   arguments), never hardcoded — see the External version management guideline
   in Other.

3. **No hardcoded secrets** — API keys, certificates, and credentials MUST NOT
   be committed. Use the keychain and CI-provided environment variables.

4. **Keep docs in sync with code** — when you change build commands, the
   project layout, or the Protobuf schema, update `AGENTS.md` (and
   `DEVELOPMENT.md` / `README.md` for environment setup) in the same change.

**Rationale**: Configuration truth stays in CI and per-environment files,
keeping the repository reproducible and free of secrets.

### Markdown Formatting

All Markdown files MUST follow these formatting rules:

- **Line length**: Keep lines at most 80 characters, but don't overwrap the
  lines artificially short just to hit the limit, keep them close to 80
  characters where possible. This is not a hard lint gate, but SHOULD be
  followed for readability. Lines inside fenced code blocks are exempt from
  this limit.
- **Unordered lists**: Use dashes (`-`) for bullet points. Indent nested
  list items by 4 spaces.
- **Continuation lines**: When a list item wraps to the next line, align the
  continuation with the first character of the item text, not the list
  marker. This applies to all list types (ordered and unordered).
- **Emphasis**: Use asterisks (`*`) for emphasis (`*italic*`, `**bold**`).
  Do NOT use underscores.
- **Headings**: Duplicate heading names are allowed only among sibling
  headings (same parent level). Avoid duplicates across different levels.
- **Inline HTML**: Avoid raw HTML in Markdown. The only allowed elements are
  `<a>`, `<p>`, `<details>`, `<summary>`, and `<img>`.
- **Trailing spaces**: Do NOT leave trailing whitespace on any line. Do NOT
  use two-space line breaks — use a blank line instead.
- **Bare URLs**: Bare URLs are permitted and do not need to be wrapped in
  angle brackets.
- **Table formatting**: Align table columns with padding when the table fits
  within 80 characters. If the table exceeds 80 characters or triggers an
  MD060 linter warning, switch to a compact format using single spaces only.
  This applies to the separator row as well — it should be written as
  `| --- |`, not `|--|`.

**Rationale**: Uniform Markdown formatting improves readability for both
humans and AI agents that consume project documentation.

### Other

1. **Localization**: The project supports 35 languages via TwoSky. Base locale
   is English. Swift strings are in `.strings` files, TypeScript strings in
   JSON files under `modules/common/intl/locales/`.

   **Rationale**: Centralized localization management.

2. **Content Blockers**: There are 7 content blocker extensions. Six are
   Safari content blockers (General, Privacy, Security, Social, Other,
   Custom), each with the same structure, with rules split across them due to
   Safari's per-extension rule limit. The seventh is `MailBlocker`, a MailKit
   content blocker that serves WebKit Content Blocking JSON to Mail.app from
   the shared App Group; it is not subject to the Safari rule-splitting.

   **Rationale**: Safari limits the number of rules per content blocker
   extension; splitting across 6 Safari extensions maximizes total capacity.
   `MailBlocker` is a single MailKit extension with a separate rule source.

3. **Concurrency (Swift)**: Use Swift Concurrency (async/await) with proper
   lifecycle management. Avoid uncontrolled `Task { }` without cancellation
   for long-lived or stateful work. Short-lived bridge tasks that only
   dispatch a single call (e.g., `Task { await store.dispatch(.action) }`)
   are acceptable without explicit cancellation tracking.
   Use `@MainActor` for UI-bound code. Do not mix `DispatchQueue.main` with
   `@MainActor` in the same component.

   Mutable state shared between delegate callbacks and background tasks MUST
   be guarded by a single synchronization primitive such as `UnfairLock`;
   hopping
   through `MainActor.run` does not isolate callbacks that arrive from other
   queues. When a framework reads a value synchronously right after a
   delegate callback returns (e.g. Sparkle reads `feedURLString(for:)`
   immediately after `mayPerform`), the value MUST be resolved in advance so
   the callback returns it without blocking the main thread: probe in the
   background (at startup and before each check), cache the resolved value
   under the lock, and return the cached value from the callback. Only if a
   value cannot be resolved in advance may the callback wait, and then with
   a short bounded timeout.

   **Rationale**: Prevents EXC_BAD_ACCESS crashes in Swift Concurrency runtime
   caused by unmanaged task lifecycles and mixed concurrency patterns.

4. **Toolchain wrappers**: All Ruby and Node.js tools MUST be invoked via `bin/`
   wrappers (e.g., `bin/yarn`, `bin/ruby`, `bin/node`). Never hardcode tool
   paths (e.g., `/opt/homebrew/opt/ruby/bin/ruby`) or use `bundle exec` in
   scripts. The `configure.sh` script captures the toolchain and generates
   wrappers that ensure consistent tool versions across all environments
   (Xcode Build Phases, Terminal, CI). Python is the exception: the `.venv`
   embeds the interpreter it was built from, and `configure.sh` creates it
   from `python3` on `PATH` (3.10+, required by the pinned `protobuf`),
   recreating it when that interpreter changes.

   **Rationale**: Eliminates PATH-dependent behavior, removes reliance on shell
   init files and version managers (nvm, rbenv), and ensures reproducible builds
   regardless of developer environment.

5. **Import resolution via bundler injections**: If an import is not found or
   appears to be missing, CHECK the bundler inject configuration: the helpers
   are declared in `AdguardMini/ui/scripts/esbuild/inject/injectLibs.js` and
   `injectPreactHooks.js`. Only the `__mini*` exports of `injectLibs.js`
   produce `define` entries
   (`AdguardMini/ui/scripts/esbuild/esbuild.config.base.js`);
   `injectPreactHooks.js` exports nothing and publishes `window.preactHooks`
   directly. These variables are **globally available** without explicit
   imports in the source code. When reviewing code, do not flag missing
   imports for these injected globals.

   A new globally injected helper MUST be declared as a `__mini*` export in
   `injectLibs.js` to get its `define` entry (`__miniFoo` replaces the global
   `foo`); `injectPreactHooks.js` publishes globals directly and derives
   nothing. Adding bundler-specific magic that bypasses the inject
   modules is not allowed.

   **Rationale**: The inject modules are the single source of truth for the
   helper names, so a global and its replacement cannot drift apart.

6. **Extension independence**: Safari extensions (content blockers, popup,
   web extension) and the MailKit extension MUST remain functional when the
   main app is absent or not running. The current codebase does not fully
   satisfy this goal, but you MUST NOT make it worse. Any new code that causes
   an extension to lose functionality (or fail entirely) solely because the
   main app is unavailable is incorrect and MUST be reworked.

7. **Constants grouping (Swift)**: Repeated literal values within a type MUST
   be extracted into a `private enum Constants` nested type. Each constant gets
   a descriptive name; the raw value appears only once.

   **Rationale**: Eliminates magic numbers, makes intent clear, and simplifies
   future changes.

8. **First-run auto-termination guard**: When `applicationShouldTerminateAfterLastWindowClosed`
   is used to quit the app when the first-run onboarding window closes, it MUST
   also verify that the onboarding host has actually been created (e.g.
   `webViewAppsController.host(for: .onboarding) != nil`). AppKit consults this
   method whenever the app's last window closes — including transient startup
   windows such as the `checkAppLocation()` alert, which closes before the
   onboarding host exists. Without the guard the app terminates during startup,
   before `startAppStep0` runs, so the onboarding window never appears.

   **Rationale**: Prevents AppKit's terminate-after-last-window-closed check from
   killing the app while it still has no windows at startup (first run).

9. **External version management**: Version and build number MUST come from
   external sources (CI, xcodebuild arguments), not hardcoded in
   `CommonConfig.xcconfig`. The xcconfig contains placeholder values
   (`AG_VERSION = 99.9.9`, `AG_BUILD = 999999`) that are overridden at build
   time by passing `AG_VERSION=x.y.z` and `AG_BUILD=N` as xcodebuild arguments.
   The `generateBuildConstants.sh` script reads these from environment
   variables and emits one constant per setting with the phase's prefix:
   `BuildConfig.swift` reflects the `AG_*` overrides (`AG_VERSION`,
   `AG_BUILD`), `SensitiveBuildConfig.swift` reflects the `SENS_*` ones.
   A setting is a `NAME=value` entry whose name is the phase prefix followed
   by letters, digits, or underscores. Entries with any other name are not
   settings and are ignored. The script writes the value as it arrives, so
   `xcodebuild` expands references like `$(AG_TEAM)` before the phase runs.
   The CI Build step assembles the overrides as a local array and passes them
   on the `xcodebuild` command line: overrides MUST NOT be carried through the
   environment, because a multiline variable is enumerated line by line and a
   setting-shaped line inside it becomes a second constant for one name.

   To build with a specific version from the command line:
   ```
   xcodebuild archive ... AG_VERSION=2.5.0 AG_BUILD=1089
   ```

   To pass version/build in CI, use the `version` and `build-number` inputs of
   `build-variant.yml`.

   **Rationale**: Keeps version truth in CI/CD (git tags, KV store) rather than
   requiring manual edits to xcconfig for every release.

10. **Onboarding tray suppression**: The tray (status-bar icon) MUST NOT appear
    while onboarding is in progress (`firstRun == true`). Tray icon visibility
    is derived from `firstRun` in `StatusBarItemControllerImpl` (`updateStatusBarIcon`
    and `updateTrayIconVisibilityBySetting`), so every code path that touches the
    icon — launch, protection-status changes — keeps it hidden during onboarding.
    Making it visible happens only after onboarding completes
    (`OnboardingServiceImpl.onboardingDidComplete`) or when first run skips
    onboarding via a successful legacy migration (`startAppStep2`), both of which
    refresh the icon after clearing `firstRun`.

    **Rationale**: The tray must not be reachable before onboarding finishes;
    deriving visibility from `firstRun` in one place keeps all code paths
    consistent and prevents the icon from reappearing mid-onboarding.

11. **Logging subsystem (Swift)**: `os.Logger` writes to the unified OS log
    only — it never flows through AML's `Logger.shared` handlers (the app's
    log file, OSLog, and last-error store), which is what the app's exported
    diagnostics are built from. To reach the app's logs, route through the
    project-wide `LogDebug`/`LogInfo`/`LogWarn`/`LogError` helpers (AML
    `Logger.shared`). App-target code that uses plain `os.Logger` (e.g.
    `WKWebViewAppHost`) MUST pass `Subsystem.mainApp.name` (equal to
    `BuildConfig.AG_APP_ID`) as the subsystem — not a hardcoded string — so
    it stays reachable in the unified log. `JsLogMessageHandler` routes JS
    `window.log` posts through AML `Logger.shared` (never plain `os.Logger`),
    so TS diagnostics land in the app log file, OSLog stream and last-error
    store alongside Swift lines. Code compiled into a separate
    module that cannot reference `Subsystem`/`BuildConfig`/AML (the
    `ProtoSchema` package) MUST not log on its own: it MUST route bridge
    diagnostics through the `BridgeLog` static sink instead. The app installs
    `BridgeLog.sink` once in `AppLogConfig.setup()` forwarding into
    `LogDebug`/`LogInfo`/`LogWarn`/`LogError`; with no sink configured
    (tests, build tools) the calls are no-ops.

    **Rationale**: Deriving a subsystem alone does not make an `os.Logger`
    call reach the app's log file or last-error store — only AML
    `Logger.shared` handlers do. `BridgeLog.sink` is the configured-callback
    seam that funnels ProtoSchema's codegen-emitted bridge log lines (which
    physically live in the package and cannot call `LogError`) back into the
    app's single logging pipeline.

12. **Renderer-supplied path confinement (Swift)**: Every path-bearing RPC
    that reads or writes the filesystem MUST confine the renderer-supplied
    path via `PathConfiner.isConfinable` against `PathGrantStore.shared` and
    `PathConfiner.containerRoots(appGroupIdentifier: BuildConfig.AG_APP_ID)`
    before touching the filesystem (see `UserRulesServiceImpl`,
    `FiltersServiceImpl.checkCustomFilter`, `InternalServiceImpl.showInFinder`,
    and the `SettingsServiceImpl` export/import/logs methods). Resolve `..`
    and symlinks (`standardizedFileURL.resolvingSymlinksInPath()`) before the
    check, and reject with an error + log when the path is not confinable.
    This matters even though the release sandbox rejects arbitrary paths,
    because DEBUG builds bypass the sandbox via the
    `temporary-exception.files.absolute-path.read-write` entitlement.

    **Rationale**: A compromised WebView page could otherwise read or overwrite
    arbitrary files in DEBUG builds; picker-granted and container-root paths
    are the only legitimate destinations, so the check is applied uniformly
    across every path-bearing service method.

13. **Non-fatal WebView diagnostics (Swift)**: Diagnostics that do not
    represent a WebView load failure MUST NOT surface the native
    `AppAlert.webViewLoadFailureRequest` alert. The `jsRuntimeError` channel
    carries a `kind` classifier: posts tagged `csp-violation` (blocked inline
    styles, e.g. from third-party animation libraries on macOS 12) are routed
    to `WKWebViewFailurePresenter.handleCSPViolation`, which logs and records
    telemetry but presents no modal alert (mirroring the telemetry-only
    `handleRecurringRpcTimeout` surface). New non-fatal diagnostic classes
    MUST follow the same pattern: log + telemetry, never the fatal alert.

    **Rationale**: A CSP violation is not a load failure; presenting the
    "Report issue / Restart" dialog for one interrupts onboarding and
    misleads users. Relaxing the strict module CSPs (which forbid
    `'unsafe-inline'` per the PRD "Web Content Policy") is not an acceptable
    alternative because third-party animation libraries legitimately apply
    inline styles.

14. **Clipboard in WKWebView (Swift + TS)**: The WebKit async clipboard
    *read* API (`navigator.clipboard.readText`) is not granted to `WKWebView`
    pages — every read rejects with a `NotAllowedError` ("The request is not
    allowed by the user agent or the platform in the current context...") —
    so `navigator.clipboard` MUST NOT be used for reads. Text paste MUST go
    through the standard DOM `paste` event, whose `clipboardData` carries the
    text: the user-rules editor relies on that path and MUST NOT intercept
    `Cmd+V` to read the clipboard itself. If a programmatic read is ever
    required, it MUST be reintroduced as a Swift `NSPasteboard` bridge (the
    removed `systemClipboardRead` channel), never attempted from the page.
    Clipboard *writes* are different: `navigator.clipboard.writeText` is
    allowed in WKWebView when triggered by a user gesture, so the editor's
    copy/cut (`Cmd-C` / `Cmd-X`) keep working and are not rerouted; the
    Swift `systemClipboard` write bridge stays the preferred path for
    gesture-less programmatic copies.

    **Rationale**: WebKit offers no permission grant for *reading* the async
    clipboard in embedded `WKWebView` hosts — unlike writes, reads require
    the platform paste callout that an embedded page never shows. A DOM
    `paste` event is user-gesture-driven and carries the data directly, so
    the editor needs no privileged read channel; dropping the old one removes
    a pasteboard-draining RPC surface.

15. **WebUI bundle anti-tampering (Swift)**: The frontend bundle
    (`Contents/Resources/WebUI/`) is sealed with the app's code signature:
    `buildResourcesPhase.sh` copies it in before signing, so every shipped
    variant carries it under the seal. `WebUIIntegrityVerifier` re-validates
    the seal (`SecStaticCodeCheckValidityWithErrors`) against the app's
    team-pinned requirement (`BuildConfig.AG_HELPER_REQ`). Re-signing
    replaces a bundle's signature, so one re-signed ad-hoc or with a
    foreign certificate has a *valid* signature that still fails the
    requirement (`errSecCSReqFailed`) and is rejected just like a broken
    seal (`errSecCSBadResource`). `WKWebViewAppHost` re-checks before EVERY
    load — hosts are reused across shows, so never at init — and on failure
    refuses to load the module, routing to
    `WKWebViewFailurePresenter.handleBundleIntegrityFailure` (log + quit
    alert). The synchronous check is never cached (a cached verdict is
    exactly what tampering while the app runs would exploit) and has no
    timeout: a slow check says nothing about tampering. The seal covers the
    files on disk at check time — the WebContent process reads them
    afterwards — so the guarantee is "modified before the check never
    loads", not "a modified bundle can never execute".

    The verdict is fail-closed in every configuration, dev builds included:
    a dev build is signed by the team exactly like a shipped one — the
    extensions need team provisioning profiles, so an unsigned or
    foreign-signed app cannot be built at all — and `syncWebUI.sh` re-signs
    the app with its existing identity after injecting a fresh bundle, so
    the hot-swap flow passes the check too. An unparseable `AG_HELPER_REQ`
    in `makeProduction()` is a build defect that hits
    `preconditionFailure` in every configuration. CI does not re-verify its
    own export — the runtime check is the actual protection in both
    variants, and for MAS it alone catches a bundle modified after
    installation.

    Threat model: this stops casual and intermediate modification — edited
    bundles, ad-hoc or foreign re-signing, in-place malware patching. It
    cannot stop someone who patches the executable and re-signs the whole
    app; that is inherent to any client-side check.

    **Rationale**: The seal is applied automatically at build time and
    covers every sealed file without a manifest that would go stale on
    in-place WebUI syncs.

16. **Keyboard focus and activation (TS)**: Every control the user can Tab to
    MUST show the shared keyboard focus ring: a 2px outline in
    `--focus-ring-color` (`#7884CB`), drawn for keyboard focus only via
    `:focus-visible`. The ring rule is declared once as the `focus-ring`
    mixin in `AdguardMini/ui/modules/common/theme/default/mixins.css`, which
    `postcss-mixins` loads in the esbuild PostCSS pipeline
    (`AdguardMini/ui/scripts/esbuild/esbuild.config.base.js`); a component MUST
    apply it with `@mixin focus-ring;` and MUST NOT repeat the declaration.
    The tokens stay in the hand-authored
    `AdguardMini/ui/modules/common/theme/default/variables.css`
    (`--focus-ring-width`, `--focus-ring-color`, the component-local
    `--focus-ring-offset` and the per-class offset presets). A component MUST
    reuse those tokens — it MAY override the local offset with its class
    preset but MUST NOT redefine the color or width. Text-entry controls
    (`Input`, `Textarea`, `Select`) are the exception: they keep their
    existing focus border and MUST NOT be double-decorated with the ring.
    Removing the native outline (`outline: none` / `outline: 0`) is allowed
    only when the same stylesheet pairs it with the ring (non-text controls)
    or the text-entry border; an unpaired suppression is a review defect.
    Custom controls activate on Enter and Space, never on `Alt+Space` or
    while the key auto-repeats, and MUST prevent Space from scrolling the
    page. Activation comes from the shared helpers rather than inline
    handlers: `buttonProps(action, options)` for a non-interactive element
    that becomes a button (role, tab stop and both activation paths),
    `activateOnKeyDown(action, options)` where the role or tab stop is
    conditional, and `useToggleControlKeyboard(disabled, action)` for the
    wrapper of a `Checkbox`/`Radio`/`Switch`. All three ignore a keypress
    that came from a control nested inside the wrapper (a link inside a
    label), so the nested control keeps its own Enter/Space behaviour.

    **Rationale**: The v3.0 rewrite dropped the legacy Sciter keyboard layer,
    leaving keyboard users unable to see where focus is. One token-based
    definition keeps the indicator consistent across the four WebView
    modules and makes any outline removal without a replacement reviewable.
    Sharing the ring as a mixin and the activation as helpers keeps a whole
    class of double-activation and nested-control bugs fixable in one place.

17. **Stateful overlays (TS)**: Dropdown lists, selects and context menus
    MUST drive their open state through `useOverlay`
    (`AdguardMini/ui/modules/common/hooks/useOverlay.ts`), which owns the
    `isOpen` state, the `open`/`close`/`toggle` operations, the close paths
    (outside press, Escape, and scroll through `closeOnScroll`) and the focus
    bookkeeping they share. A component keeps only its own placement
    measurement (`onOpen`) and list-specific keyboard handling. Every close
    passes a reason from `Common/lib/overlayFocus`, and the reason alone
    decides where focus goes; focus restore MUST NOT scroll the page.

    **Exemption — a popup anchored to a text caret** (the rule completion of
    the custom rule form,
    `forms/RuleCompletion/useRuleAutocompletion.ts`) owns its state instead:
    focus never leaves the field, rows are `tabIndex={-1}` reached through
    `aria-activedescendant`, so there is no focus to restore, and
    `useOverlay`'s focus restore and outside-press close would fight the
    caret — the press that picks a row is an outside press, and a restored
    focus moves the caret and scrolls. Such a popup owns its close paths,
    for example: the selection moving away from the caret the popup opened
    at (`selectionchange`), a change that no longer triggers completion,
    ArrowLeft/ArrowRight, a navigation key with a modifier, and Escape —
    whose `keyup` it swallows, because the page's `useEscape` listens to
    `keyup` — as well as the `keyup` of the Enter that picks an item, which
    the page's `useEnter` would take as "save". The field's blur and the
    clear button are the host's, which calls `close()` there.

    **Rationale**: The three overlays previously repeated the same close,
    toggle and focus-restore wiring, so a fix to one path (a new close
    reason, a scroll quirk) had to be applied three times and could drift.
    Funnelling the paths through one hook keeps the focus rules — including
    the guard against restoring focus while an outside press is still
    settling — in a single implementation.

18. **Terminology**: `SWP` stands for **System Wide Protection** — the macOS 26+
    URL filter feature (`Sources/URLFilter/`, the URLFilter extension) backed by
    the PIR backend. Do NOT expand SWP as "Safari Web Protection" and do not
    equate SWP with the PIR server: SWP is the on-device filtering feature; PIR
    is only the backend it talks to.

    **Rationale**: "System Wide Protection" is the established product name in
    the UI (`system_wide_protection` route) and code comments; "Safari Web
    Protection" is a stale label that misleads readers about what the feature
    is.

19. **Deduplicated failure notifications (TS)**: When one failure reaches the
    UI through several sources — the request response and one or more
    platform pushes — the notification MUST be owned by the store that owns
    the state and deduplicated by error kind while its snack is shown, so the
    repeated reports of one failure show a single snack. A failure the
    platform reports on its own — a push or a pull — MUST also be collapsed
    per feature-page visit: the platform retries a failed bring-up while the
    page is open and repeats the failure, so such a snack is shown at most
    once per visit, and closing it — auto-closed, dismissed, or dropped by
    another notification — MUST NOT re-arm the report. An explicit user
    attempt always reports its failure, except an attempt whose system prompt
    the user declined: a decision is not a failure. The key also clears when
    the state recovers (a push or a pull reports the feature running, or the
    user's call lands). A different error replaces the shown snack instead of
    stacking another one.

    **Rationale**: A failed System-wide Protection enable arrives as both an
    RPC error and a pushed error state, and the platform repeats the push for
    one change. Notifying from each source replaced identical snacks back to
    back, which reads as blinking; one store-owned, error-keyed slot makes
    the number of reporting sources irrelevant, and the visit is the unit the
    design counts automatic attempts by — a retry that keeps failing no
    longer re-shows the snack after it closed while the page stays open.

20. **Platform state pushes over focus-triggered refreshes**: State that the
    platform owns and a WebView module displays (the main protection switch,
    login item, hardware acceleration, URL filter state) MUST be pushed to
    the module's callback service when it changes. A focus- or
    visibility-triggered recovery MUST NOT be the only way an already-open
    window learns such a value: the window can be open without focus, and
    the writer can debounce the change (the tray uploads settings with a
    trailing debounce), so a refresh fired by focus races the change it is
    meant to show. Keep focus recovery for state that has no change event of
    its own, such as the helper status the user toggles in System Settings.

    **Rationale**: A focus-based sync shows whatever the platform had when
    focus returned and leaves the window stale until the next focus change,
    while a push reaches the open window immediately, focused or not — the
    pattern the settings window already relies on for the login item and
    URL filter state.

21. **Enabled-rule markers (TS)**: The user-rules editor's gutter markers are
    owned by `modules/userrules/lib/breakpoints.ts` and anchored to their
    rule, not to a line number. A command that rearranges whole lines (move,
    copy, delete) MUST report the resulting markers explicitly, as
    `modules/userrules/lib/lineCommands.ts` does, instead of relying on the
    field's positional mapping: it cannot tell a swapped line from a deleted
    one. Copy and delete report the resulting line numbers through
    `replaceBreakpoints`; move reports an invertible line-number permutation
    through `permuteBreakpoints`, since its markers cannot be mapped
    positionally and its undo must replay the reverse permutation against
    the markers present at that moment. Those transactions MUST be isolated
    in history (`isolateHistory.of('full')`): their effects carry line
    numbers of the document they were built from, and merging with the
    surrounding edits would replay those numbers against another document.
    Ordinary edits keep their markers through the mapping, and the
    `invertedEffects` provider restores them when a change is undone: it
    MUST report only the markers a change actually loses — dropped, or
    merged into the line above — or the reverse permutation, never a full
    snapshot, which accumulates one full marker set per transaction in the
    history. A marker toggle MUST be a history event of its own: the same
    provider reports its inverse, and the module resyncs the working set
    from the toggle effect, because an effect-only transaction fires no
    document-change listener. Every marker effect history stores — a toggle,
    a line-number enable/disable, or a permutation — MUST carry the marker
    generation it was made in, and the `setEditorValue` re-seed MUST advance
    that generation through `loadBreakpoints`: the re-seed replaces the
    document without recording history, so an event recorded for the
    replaced rules would otherwise be replayed onto the loaded set and
    change whichever rules now occupy the recorded line numbers. The field
    MUST drop an effect whose generation does not match. The `onToggle`
    report MUST come from the number of toggles the field applied, not from
    the effect being present in the transaction, so a discarded toggle
    reports nothing.

    **Rationale**: Positional mapping left markers on the line number instead
    of the rule, so a moved, copied or deleted rule silently changed its
    enabled state; an explicit line-number payload keeps the enabled flags
    with the rules the user enabled, a relative inverse keeps the undo tied
    to the change rather than to a snapshot of every marker, and an isolated
    history event keeps those line numbers tied to the document they
    describe. Without the toggle inverse a toggle never becomes a history
    event, so `Cmd-Z` after disabling a rule undoes an earlier edit instead.
    The generation is what keeps a marker event tied to the document it
    describes when the history was loaded for another one.

22. **Localizing library UI (TS)**: A third-party widget that renders its own
    UI MUST be localized through that library's own mechanism, with the
    strings kept in the module locale files — CodeMirror's search panel and
    its screen-reader announcements take their labels from
    `EditorState.phrases`, registered by the user-rules editor
    (`modules/userrules/Editor/Editor.tsx`). The same applies to the widget's
    chrome: the panel's CodeMirror theme is a dark gradient toolbar built for
    a standalone editor, so its panel, fields and buttons are styled from the
    design system (`Editor.cm6.pcss`) instead of being left at the library
    defaults.

    **Rationale**: Library UI is visible product surface: leaving it English
    and unstyled ships a screen that ignores both the app's localization and
    its design system, and neither gap is visible from the library's own
    documentation.

23. **Vendored UI color tokens (TS/CSS)**: The color stylesheets
    `AdguardMini/ui/modules/common/theme/default/{blocker,light,dark}.css`
    are vendored, generated from the Figma design tokens exported to
    `designteam-materials` via `frontend-bundle`
    (`themes/variables/{products,themes}`). Do NOT hand-edit them and do
    NOT regenerate them with `sciter-infra-utils`: `yarn theme:generate`
    is a guard that prints re-copy instructions and exits non-zero.
    Re-copy the three files from `frontend-bundle` instead. One recorded
    deviation: `dark.css` uses `html[theme="dark"]` to match Mini's root
    attribute. The re-copied files carry no SPDX header of their own, so
    their licensing stays declared by the vendored color-token annotation
    in `REUSE.toml`.

    **Rationale**: The old generator emits the deprecated v1.0.4 palette
    and would silently overwrite the vendored files; a single source of
    truth keeps the WebView UI on the current design system.
    
24. **DI containers and `Sendable` (Swift)**: A DI container
    (`ServiceLocator`, `SharedDIContainer`, `WebExtensionDIContainer`,
    `DIContainer`) MUST NOT declare `@unchecked Sendable`. Keep the container
    non-Sendable and mark only the global access —
    `nonisolated(unsafe) static let shared` — so the compiler still rejects
    passing an instance between isolation domains. A service that an actor
    takes in its initializer MUST be `Sendable` at its protocol level. Put
    the thread-safety rationale (`UserDefaults`-backed, stateless,
    serialized access) on the implementation that carries the state.

    **Rationale**: `@unchecked Sendable` on a container claims the whole
    container is safe to share and suppresses real region-isolation
    diagnostics in its lazy service initializers. The narrow global marker
    states only that the singleton access is unchecked. Services shared with
    actors are shared by design, so their protocols carry the `Sendable`
    contract, and the escape hatch stays next to the state it excuses.

25. **URL filter install prompt and enable state (Swift)**: One user enable
    attempt MUST raise the macOS URL filter install/allow prompt at most
    once, because an enable's configuration write is terminal for that
    attempt when it fails. A declined install/allow prompt — the system
    reports the permission as denied — MUST clear the persisted user intent,
    so the app never retries on its own: the automatic enable paths and the
    page-open/focus retry stop, and the install is attempted again only by a
    new explicit user enable. Every other failure keeps the intent, a
    bring-up the extension cancelled included, and a relaunch whose
    preferences load confirms that no configuration exists clears it. A state
    rebuild that a failed preferences load produced MUST NOT replace the
    state the service serves, because a failed save leaves staged,
    never-persisted values on the manager.

    **Rationale**: `saveToPreferences()` is the call that raises the prompt,
    and the bounded retry loop re-ran it, so one decline asked the user three
    times. The same failed save leaves staged values that the UI could read
    back as ON for a filter that was never installed. A declined prompt is a
    decision about the feature, not a transient fault, so it must not leave
    an intent that makes the platform retry the prompt behind the user's
    back.

26. **CodeMirror surfaces under the module CSP (TS)**: CodeMirror injects
    its base themes and tooltip styles through `style-mod`, which the module
    CSP blocks (`style-src` carries no `'unsafe-inline'`), so a CodeMirror
    surface that must look styled — the autocomplete popup, the search
    panel — needs its chrome transcribed as static CSS in the module
    stylesheet (`Editor.cm6.pcss`), keyed off the classes that reach the DOM:
    CodeMirror's own `.cm-tooltip*` and `.cm-panel*`, plus the classes the
    package's adapter renders (`adg-completion-popup`, `adg-completion-item`,
    `adg-completion-ghost`). Colors go through theme tokens there, because a
    package stylesheet ships one palette. Keys split by kind: the adapter
    binds the keys the popup itself needs (pick, navigate, close), the host
    binds the gesture that enables the feature, since that chord is
    platform-specific — on macOS the whole `Ctrl-Space` family goes to the
    input source switch, so the editor uses `Cmd-Shift-Space`.

    The tree MUST hold exactly one `@codemirror/view` copy. `showTooltip` is
    a `Facet`, and every copy owns a distinct facet object, so a nested copy
    publishes the tooltip into a facet the editor never reads and the popup
    never renders — without an error. `resolutions` in `package.json` pins
    the version for every requester, because the CodeMirror packages ask for
    ranges of their own and yarn nests a second copy again. The
    `dependencies` and `resolutions` entries carry the same range and MUST be
    bumped together; otherwise the resolution holds the old version while the
    manifest declares a newer one. A real-editor smoke test
    (`AdguardMini/ui/tests/userrules/autocompletion.test.ts`) fails when a
    duplicate returns.

    **Rationale**: Without the transcription the popup renders unstyled and
    unreadable in one of the two themes, and the gap is invisible in the
    package's own tests; a key baked into a shared package cannot be right
    for both the macOS app and the Sciter client, and a chord the system
    intercepts silently disables the feature it toggles. A duplicated
    `@codemirror/view` breaks the popup just as silently, so only a test
    that renders one can catch it.
