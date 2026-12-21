// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

import { observer } from 'mobx-react-lite';

import { SettingsEvent } from 'Modules/settings/store/modules';
import { usePayedFuncsTitle, useSettingsStore } from 'SettingsLib/hooks';

import { SettingsTitle } from '../../../SettingsTitle';

import { ProtectionSwitch } from './ProtectionSwitch';
import s from './Title.module.pcss';

/**
 * Props for Apple Mail tracking protection title component
 */
type TitleProps = {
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
 * Apple Mail tracking protection title component for settings module
 */
function TitleComponent({ isOnboardingDialogOpen, onShowOnboarding }: TitleProps) {
    const { advancedBlocking } = useSettingsStore();
    const { mailProtectionNew } = advancedBlocking;

    const payedFuncsTitle = usePayedFuncsTitle(SettingsEvent.MailProtectionPaywallClick);

    return (
        <SettingsTitle
            controls={(
                <ProtectionSwitch
                    isOnboardingDialogOpen={isOnboardingDialogOpen}
                    onShowOnboarding={onShowOnboarding}
                />
            )}
            description={translate('advanced.blocking.mail.tracking.protection.desc')}
            newLabel={mailProtectionNew}
            title={translate('advanced.blocking.mail.tracking.protection')}
        >
            {payedFuncsTitle && (
                <div className={s.Title_payedTitle}>
                    {payedFuncsTitle}
                </div>
            )}
        </SettingsTitle>
    );
}

export const Title = observer(TitleComponent);
