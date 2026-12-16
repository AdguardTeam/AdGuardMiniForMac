// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

import assert from 'node:assert/strict';
import { afterEach, onTestFinished, test } from 'vitest';

import { render } from 'preact';

import { SettingsTitle } from 'Modules/settings/components/SettingsTitle/SettingsTitle';
import { store, __resetSettingsTestStore } from 'SettingsStore';

afterEach(() => {
    __resetSettingsTestStore();
});

/**
 * Renders the page title with a feature switch and a context menu.
 *
 * @returns The container the title is rendered into.
 */
function mountTitle(): HTMLElement {
    __resetSettingsTestStore();
    store.router = { changePath() {} };
    store.settings = { settings: { language: 'enUS' } };
    store.telemetry = { trackEvent() {} };

    const container = document.createElement('div');
    document.body.appendChild(container);
    render(
        <SettingsTitle
            controls={<button data-test="title-control" type="button">On</button>}
            elements={[{ text: 'Open rule editor', action() {} }]}
            title="User rules"
        />,
        container,
    );
    onTestFinished(() => {
        render(null, container);
        container.remove();
    });
    return container;
}

test('the title control renders before the context menu', () => {
    const container = mountTitle();
    const title = container.querySelector('.SettingsTitle_title');
    const control = container.querySelector('[data-test="title-control"]');
    const menu = container.querySelector('.ContextMenu');

    assert.ok(title, 'expected the title to render');
    assert.ok(control, 'expected the control to render');
    assert.ok(menu, 'expected the context menu to render');
    assert.ok(
        title.compareDocumentPosition(control) & Node.DOCUMENT_POSITION_FOLLOWING,
        'expected the control after the title',
    );
    assert.ok(
        control.compareDocumentPosition(menu) & Node.DOCUMENT_POSITION_FOLLOWING,
        'expected the control before the context menu icons',
    );
});
