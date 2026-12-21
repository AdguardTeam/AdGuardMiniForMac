// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

import { observer } from 'mobx-react-lite';

import { useMailProtectionToggle } from 'SettingsLib/hooks';
import { Switch } from 'UILib';

import { useMailProtectionInactiveNotification } from '../../hooks';

/**
 * Props for Apple Mail tracking protection header switch
 */
type ProtectionSwitchProps = {
    /**
     * Whether the "Enable AdGuard in Apple Mail" dialog is on screen.
     */
    isOnboardingDialogOpen: boolean;
    /**
     * Called on the first enable attempt, to show the Apple Mail extension
     * onboarding dialog.
     */
    onShowOnboarding(): void;
};

/**
 * Apple Mail tracking protection switch shown in the page title.
 */
function ProtectionSwitchComponent({ isOnboardingDialogOpen, onShowOnboarding }: ProtectionSwitchProps) {
    const {
        isFree, isInactive, mailProtection, onUpdate, onEnableFilter,
    } = useMailProtectionToggle({ onShowOnboarding });

    useMailProtectionInactiveNotification({
        isInactive,
        isOnboardingDialogOpen,
        onEnableFilter,
    });

    return (
        <Switch
            ariaLabel={translate('advanced.blocking.mail.tracking.protection')}
            checked={isFree ? false : mailProtection}
            id="mail_protection_enabled"
            muted={isFree || isInactive}
            onChange={onUpdate}
        />
    );
}

export const ProtectionSwitch = observer(ProtectionSwitchComponent);
