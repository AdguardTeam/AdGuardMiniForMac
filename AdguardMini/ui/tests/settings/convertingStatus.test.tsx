// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

import assert from 'node:assert/strict';
import { onTestFinished, test } from 'vitest';

import { render } from 'preact';

import { URLFilterState, URLFilterStatus } from 'Apis/types';
import { NotificationsQueue } from 'Common/stores/NotificationsQueue';
import { ConvertingStatus } from 'Modules/settings/components/ConvertingStatus/ConvertingStatus';
import { AdvancedBlocking } from 'Modules/settings/store/modules/AdvancedBlocking';
import { store, __resetSettingsTestStore } from 'SettingsStore';

/**
 * Mount point of the component under test.
 */
let container: HTMLDivElement;

/**
 * Installs the store slices the component reads and mounts it.
 *
 * @param safariExtensionsLoading Whether Safari rules are being converted.
 * @param urlFilterState System-wide Protection state the platform reported.
 */
function renderStatus(
    safariExtensionsLoading: boolean,
    urlFilterState: URLFilterState,
) {
    const advancedBlocking = new AdvancedBlocking(new NotificationsQueue(), () => {});
    advancedBlocking.urlFilterState = urlFilterState;
    store.advancedBlocking = advancedBlocking;
    store.settings = { safariExtensionsLoading };

    container = document.createElement('div');
    document.body.appendChild(container);
    render(<ConvertingStatus />, container);

    onTestFinished(() => {
        render(null, container);
        container.remove();
        __resetSettingsTestStore();
    });
}

/**
 * Reports whether the animated runner is on screen.
 *
 * @returns `true` while the converting runner renders.
 */
function hasRunner(): boolean {
    return container.querySelector('.ConvertingStatus_runner') !== null;
}

test('renders no runner while nothing is in progress', () => {
    renderStatus(false, new URLFilterState({ status: URLFilterStatus.unknown }));

    assert.equal(hasRunner(), false);
});

test('renders the runner while Safari rules are being converted', () => {
    renderStatus(true, new URLFilterState({ status: URLFilterStatus.unknown }));

    assert.equal(hasRunner(), true);
});

test('renders the runner while the user-requested System-wide Protection bring-up runs', () => {
    renderStatus(false, new URLFilterState({
        status: URLFilterStatus.loading,
        userIntentEnabled: true,
    }));

    assert.equal(hasRunner(), true);
});

test('renders no runner for a switched-off System-wide Protection filter that reports loading', () => {
    // The platform reports `loading` for a filter that is not running and has
    // no failure, so the user's intent — not the status — tells a bring-up
    // apart from a filter that is simply off.
    renderStatus(false, new URLFilterState({
        status: URLFilterStatus.loading,
        userIntentEnabled: false,
    }));

    assert.equal(hasRunner(), false);
});
