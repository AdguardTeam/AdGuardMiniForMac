// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

import { observer } from 'mobx-react-lite';

import { useSettingsStore } from 'SettingsLib/hooks';
import { SettingsEvent } from 'SettingsStore/modules';
import { Switch } from 'UILib';

/**
 * Props for System-wide Protection title switch component
 */
type ProtectionSwitchProps = {
    onNeedInstall(): void;
};

/**
 * System-wide Protection switch shown in the page title.
 */
function ProtectionSwitchComponent({ onNeedInstall }: ProtectionSwitchProps) {
    const { account, advancedBlocking, telemetry, settings } = useSettingsStore();
    const {
        urlFilterState: { isInstalled, userIntentEnabled },
        isSystemWideProtectionInactive,
        isSystemWideProtectionEnabling,
    } = advancedBlocking;

    const { isLicenseOrTrialActive } = account;

    const isFree = !isLicenseOrTrialActive;

    const { settings: { macos25OrLower, non501User, protectionEnabled } } = settings;
    const isDisabled = macos25OrLower || non501User || !protectionEnabled;

    const onUpdateSystemWideProtection = (value: boolean) => {
        telemetry.trackEvent(SettingsEvent.SystemWideProtectionToggleClick);
        if (isFree) {
            account.showPaywall();
            return;
        }
        if (!isInstalled && value) {
            onNeedInstall();
            return;
        }
        advancedBlocking.updateSystemWideProtection(value);
    };

    return (
        <Switch
            ariaLabel={translate('advanced.blocking.system.wide')}
            checked={isLicenseOrTrialActive && userIntentEnabled}
            disabled={isDisabled}
            enabling={isSystemWideProtectionEnabling}
            id="system_wide_protection_enabled"
            muted={!isLicenseOrTrialActive || isSystemWideProtectionInactive}
            onChange={onUpdateSystemWideProtection}
        />
    );
}

export const ProtectionSwitch = observer(ProtectionSwitchComponent);
