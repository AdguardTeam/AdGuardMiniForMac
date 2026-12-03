// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

/**
 * Test stub for the `Theme` module alias. The real module
 * (`modules/common/theme/index.ts`) imports CSS modules, which resolve only
 * through the bundler pipeline. Production resolves `Theme` via the bundler
 * alias; `testMockAliases()` in `vitest.config.mjs` points it here.
 *
 * The real module declares the ambient `tx` global (the bundler's `define`
 * also injects it into every bundle), so the mock declares and installs it
 * too: components read `tx.typo` at render time.
 */

type ThemeStub = {
    typo: Record<string, string | undefined>;
    layout: { content: string };
    button: { greenSubmit: string; redSubmit: string; underline: string; grayIcon: string };
    color: { linkGreen: string };
};

declare global {
    // eslint-disable-next-line no-var
    var tx: ThemeStub;
}

/** Theme token stand-ins; only the tokens read in tests need values. */
const theme: ThemeStub = {
    typo: {},
    layout: { content: 'content' },
    button: { greenSubmit: 'greenSubmit', redSubmit: 'redSubmit', underline: 'underline', grayIcon: 'grayIcon' },
    color: { linkGreen: 'linkGreen' },
};

globalThis.tx = theme;

export default theme;
