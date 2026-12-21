// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

/**
 * Test stub for the `SettingsLib/hooks` barrel. The real hooks read the
 * settings store through a preact context that only the running settings
 * module provides. Tests install the sub-stores they need on the shared
 * `SettingsStore` stub and read them through this hook.
 */

import { useCallback } from 'preact/hooks';

import type { Channel, ThirdPartyDependency } from 'Apis/types';
import { DATE_FORMAT } from 'Common/lib/date';
import {
    NotificationContext,
    NotificationsQueueIconType,
    NotificationsQueueType,
} from 'Common/stores/NotificationsQueue';
import type { Filters } from 'Modules/settings/store/modules/Filters';
import { store } from 'SettingsStore';

import { getNotificationSomethingWentWrongText } from './utils/translate';

export { DATE_FORMAT };

/**
 * App info sub-store as components read it: the About screen renders the
 * fetched entity and offers the update the platform reported.
 */
type AppInfoStoreStub = {
    appInfo: {
        version: string;
        channel: Channel;
        dependencies: ThirdPartyDependency[];
    };
    newVersionAvailable: boolean | undefined;
    availableVersion: string;
    checkApplicationVersion(): void;
    requestUpdate(): void;
};

/**
 * Store stub as components read it: the filters store keeps its real type, so
 * component callbacks and collection helpers infer from it; every other
 * sub-store stays loose because each test installs its own fake.
 */
type SettingsStoreStub = {
    filters: Filters;
    appInfo: AppInfoStoreStub;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    [key: string]: any;
};

/**
 * Returns the settings store installed by the current test case.
 *
 * @returns The shared settings store stub.
 */
export function useSettingsStore(): SettingsStoreStub {
    return store;
}

/**
 * Mirrors the production "something went wrong" notifier over the installed
 * store stub, so tests can assert the snack a failed action shows.
 *
 * @returns Notifier that pushes one warning snack.
 */
export function useNotificationSomethingWentWrongText() {
    return useCallback(() => {
        store.notification?.notify({
            message: getNotificationSomethingWentWrongText(),
            notificationContext: NotificationContext.info,
            type: NotificationsQueueType.warning,
            iconType: NotificationsQueueIconType.error,
            closeable: true,
        });
    }, []);
}

/**
 * Date formatter stand-in: rendered dates are irrelevant to the behaviour
 * these tests assert, so it returns the raw value.
 *
 * @returns Formatting function that stringifies its input.
 */
export function useDateFormat() {
    return (date: string | number, _format?: unknown) => String(date);
}

/**
 * Paywall title stand-in: the trial and license titles are not rendered in
 * the cases asserted here.
 *
 * @returns `null`, so no paywall action renders.
 */
export function usePayedFuncsTitle(
    _trackTelemetryEvent?: unknown,
    _textClassName?: string,
    _appleMailText?: boolean,
) {
    return null;
}
