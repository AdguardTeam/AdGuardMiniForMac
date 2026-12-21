// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

import { useEffect } from 'preact/hooks';

import { useSettingsStore } from 'SettingsLib/hooks';

/**
 * Parameters of the Apple Mail tracking protection inactive snack hook.
 */
type Params = {
    /**
     * Whether the protection is on while the filter it relies on is off.
     */
    isInactive: boolean;
    /**
     * Whether the "Enable AdGuard in Apple Mail" dialog is on screen.
     */
    isOnboardingDialogOpen: boolean;
    /**
     * Enables the Block email trackers filter.
     */
    onEnableFilter(): void;
};

/**
 * Keeps the "Apple Mail tracking protection is not applied" snack clear of the
 * onboarding dialog.
 *
 * The dialog comes first: while it is open the snack is closed, and the snack
 * is queued once the dialog closes so its whole lifetime starts then.
 *
 * @param params Hook parameters.
 */
export function useMailProtectionInactiveNotification({
    isInactive,
    isOnboardingDialogOpen,
    onEnableFilter,
}: Params) {
    const { advancedBlocking } = useSettingsStore();

    useEffect(() => {
        if (!isInactive || isOnboardingDialogOpen) {
            advancedBlocking.closeMailProtectionInactiveNotification();
            return;
        }

        advancedBlocking.showMailProtectionInactiveNotification(
            translate('advanced.blocking.mail.tracking.protection.inactive', {
                b: (text: string) => <b>{text}</b>,
            }),
            onEnableFilter,
        );
    }, [advancedBlocking, isInactive, isOnboardingDialogOpen, onEnableFilter]);
}
