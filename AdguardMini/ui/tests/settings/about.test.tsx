// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

import assert from 'node:assert/strict';
import { onTestFinished, test } from 'vitest';

import { render } from 'preact';

import { AppInfo as AppInfoEnt, Channel, ReleaseVariants, ThirdPartyDependency } from 'Apis/types';
import { About, __resetForTests } from 'Modules/settings/components/About';
import { store, __resetSettingsTestStore } from 'SettingsStore';

/** Version line of the installed app info fake. */
const VERSION_LINE = 'AdGuard Mini 2.5.0 (Nightly)';

/** Third party dependencies of the installed app info fake. */
const DEPENDENCIES = [
    { name: 'SafariConverterLib and @adguard/safari-extension', version: '4.3.4' },
    { name: 'Sparkle', version: '2.8.0' },
];

/** The dependency list as the screen prints it, one entry per line. */
const LIBRARY_LINES = DEPENDENCIES.map((dep) => `${dep.name} ${dep.version}`);

type Mounted = {
    container: HTMLElement;
    copied: string[];
    snacks: string[];
    closedSnacks: string[];
    remount(): void;
};

/**
 * Renders the About screen over store fakes and records what the copy action
 * writes to the clipboard and which snacks it opens and closes.
 *
 * @returns The mounted container and the recorded side effects.
 */
function mountAbout(): Mounted {
    __resetSettingsTestStore();
    __resetForTests();

    const copied: string[] = [];
    const snacks: string[] = [];
    const closedSnacks: string[] = [];

    window.SystemClipboard = {
        write: (text) => {
            copied.push(text);
        },
        writeText: (text) => {
            copied.push(text);
        },
    };
    store.settings = { settings: { releaseVariant: ReleaseVariants.standAlone } };
    store.appInfo = {
        appInfo: new AppInfoEnt({
            version: '2.5.0',
            channel: Channel.standalone_nightly,
            dependencies: DEPENDENCIES.map((dep) => new ThirdPartyDependency(dep)),
        }),
        newVersionAvailable: false,
        availableVersion: '',
        checkApplicationVersion() {},
        requestUpdate() {},
    };
    store.notification = {
        notify: (props: { message: string }) => {
            snacks.push(props.message);
            return `snack-${snacks.length}`;
        },
        closeNotify: (uid: string) => closedSnacks.push(uid),
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    render(<About />, container);

    const remount = () => {
        render(null, container);
        render(<About />, container);
    };

    onTestFinished(() => {
        render(null, container);
        container.remove();
        __resetSettingsTestStore();
        __resetForTests();
    });

    return {
        container, copied, snacks, closedSnacks, remount,
    };
}

/**
 * Reads the version row, the screen's only disclosure control.
 *
 * @param container Mounted About container.
 * @returns The version row element.
 */
function versionRow(container: HTMLElement): HTMLElement {
    const row = container.querySelector<HTMLElement>('[aria-expanded]');
    assert.ok(row, 'the version row is the disclosure control');
    return row;
}

/**
 * Text the screen renders.
 *
 * @param container Mounted About container.
 * @returns The container's text content.
 */
function pageText(container: HTMLElement): string {
    return container.textContent ?? '';
}

/** Lets the render scheduled by a state update flush before asserting on it. */
function flushRender(): Promise<void> {
    return new Promise((resolve) => {
        setTimeout(resolve, 0);
    });
}

test('the version line carries the channel and the library versions stay hidden', () => {
    const { container } = mountAbout();
    const row = versionRow(container);

    assert.equal(row.textContent, VERSION_LINE, 'the version line shows the version and the channel');
    assert.equal(row.getAttribute('aria-expanded'), 'false', 'the disclosure starts collapsed');
    assert.equal(pageText(container).includes('Sparkle 2.8.0'), false, 'libraries start hidden');
});

test('a tap on the version line reveals the libraries and copies every version', async () => {
    const { container, copied, snacks } = mountAbout();

    versionRow(container).click();
    await flushRender();

    assert.equal(versionRow(container).getAttribute('aria-expanded'), 'true', 'the tap expands the list');
    LIBRARY_LINES.forEach((line) => {
        assert.ok(pageText(container).includes(line), `the list shows ${line}`);
    });
    assert.deepEqual(copied, [[VERSION_LINE, ...LIBRARY_LINES].join('\n')], 'one copy holds every version');
    assert.deepEqual(snacks, ['copied'], 'the copy is confirmed by the snack');
});

test('a repeated tap collapses the list and copies again', async () => {
    const { container, copied, closedSnacks } = mountAbout();

    versionRow(container).click();
    await flushRender();
    versionRow(container).click();
    await flushRender();

    assert.equal(versionRow(container).getAttribute('aria-expanded'), 'false', 'the second tap collapses the list');
    assert.equal(pageText(container).includes('Sparkle 2.8.0'), false, 'the list is gone');
    assert.equal(copied.length, 2, 'both taps copy');
    assert.deepEqual(closedSnacks, ['snack-1'], 'the previous snack is replaced, not stacked');
});

test('a copy after leaving and re-entering About replaces the earlier snack', async () => {
    const { container, closedSnacks, remount } = mountAbout();

    versionRow(container).click();
    await flushRender();
    remount();
    await flushRender();
    versionRow(container).click();
    await flushRender();

    assert.deepEqual(closedSnacks, ['snack-1'], 'the earlier snack is replaced across mounts, not stacked');
});

test('Enter and Space activate the version row, other keys do not', () => {
    const { container, copied } = mountAbout();
    const row = versionRow(container);

    row.dispatchEvent(new window.KeyboardEvent('keydown', { code: 'KeyA' }));
    assert.equal(copied.length, 0, 'an unrelated key does nothing');

    row.dispatchEvent(new window.KeyboardEvent('keydown', { code: 'Enter' }));
    row.dispatchEvent(new window.KeyboardEvent('keydown', { code: 'Space' }));

    assert.equal(copied.length, 2, 'Enter and Space both activate');
});
