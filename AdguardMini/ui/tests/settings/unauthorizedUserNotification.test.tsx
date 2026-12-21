// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

import assert from 'node:assert/strict';
import { onTestFinished, test } from 'vitest';

import { render } from 'preact';

import { UnauthorizedUserNotification } from 'Modules/settings/components/License/InfoCard/UnauthorizedUserNotification';
import { SettingsEvent } from 'Modules/settings/store/modules/SettingsTelemetry';
import { store, __resetSettingsTestStore } from 'SettingsStore';

/**
 * Account state the notification branches read.
 */
type AccountState = {
    isAppStoreSubscription: boolean;
    isLicenseExist: boolean;
    trialAvailableDays: number | null;
};

/**
 * Installs the settings store stub and renders the notification.
 *
 * @param account Account state driving the notification branch.
 * @param isStandaloneReleaseVariant Whether the standalone release variant is active.
 * @returns Render container with the recorded calls.
 */
function mountNotification(
    account: AccountState,
    isStandaloneReleaseVariant: boolean,
) {
    const calls = {
        requestBindLicense: 0,
        requestLoginOrActivate: 0,
        trackedEvents: [] as SettingsEvent[],
    };

    __resetSettingsTestStore();
    store.account = {
        ...account,
        requestBindLicense() {
            calls.requestBindLicense++;
        },
        requestLoginOrActivate() {
            calls.requestLoginOrActivate++;
        },
    };
    store.settings = { isStandaloneReleaseVariant };
    store.telemetry = {
        trackEvent(event: SettingsEvent) {
            calls.trackedEvents.push(event);
        },
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    render(<UnauthorizedUserNotification />, container);

    onTestFinished(() => {
        render(null, container);
        container.remove();
        __resetSettingsTestStore();
    });

    return { container, calls };
}

test('the freeware-without-trial notification opens the login flow', () => {
    const { container, calls } = mountNotification({
        isAppStoreSubscription: false,
        isLicenseExist: false,
        trialAvailableDays: 0,
    }, true);

    const button = container.querySelector<HTMLButtonElement>('button');
    assert.ok(button, 'the notification renders an action button');
    assert.equal(button.textContent, 'license.notification.action.login.or.signup');

    button.click();

    assert.equal(calls.requestLoginOrActivate, 1, 'the button opens the login page');
    assert.equal(calls.requestBindLicense, 0, 'the button must not open the bind flow');
    assert.deepEqual(calls.trackedEvents, [SettingsEvent.LogInClick], 'the click is reported as a login click');
});

test('the App Store subscription notification binds the license', () => {
    const { container, calls } = mountNotification({
        isAppStoreSubscription: true,
        isLicenseExist: false,
        trialAvailableDays: null,
    }, true);

    const button = container.querySelector<HTMLButtonElement>('button');
    assert.ok(button, 'the notification renders an action button');
    assert.equal(button.textContent, 'license.notification.action.bind.license');

    button.click();

    assert.equal(calls.requestBindLicense, 1, 'the button opens the bind flow');
    assert.equal(calls.requestLoginOrActivate, 0, 'the button must not open the login flow');
    assert.deepEqual(
        calls.trackedEvents,
        [SettingsEvent.BindLicenseClick],
        'the click is reported as a bind click',
    );
});

test('the key-activated license notification binds the license', () => {
    const { container, calls } = mountNotification({
        isAppStoreSubscription: false,
        isLicenseExist: true,
        trialAvailableDays: null,
    }, true);

    const button = container.querySelector<HTMLButtonElement>('button');
    assert.ok(button, 'the notification renders an action button');
    assert.equal(button.textContent, 'license.notification.action.bind.license');

    button.click();

    assert.equal(calls.requestBindLicense, 1, 'the button opens the bind flow');
    assert.equal(calls.requestLoginOrActivate, 0, 'the button must not open the login flow');
    assert.deepEqual(
        calls.trackedEvents,
        [SettingsEvent.BindLicenseClick],
        'the click is reported as a bind click',
    );
});
