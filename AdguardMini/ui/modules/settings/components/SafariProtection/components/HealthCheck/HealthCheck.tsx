// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

import { observer } from 'mobx-react-lite';
import { useState } from 'preact/hooks';

import { Text, Button, Icon } from 'Modules/common/components';
import { useSettingsStore, useSafariExtensionsStatus } from 'SettingsLib/hooks';

import {
    AdBlockingDisabledCard,
    AnnoyanceBlockingDisabledCard,
    BackgroundDisabledCard,
    ExtensionsBrokenCard,
    ExtensionsDisabledCard,
    HealthCheckDismissId,
    NoUpdatesCard,
    RulesLimitExceededCard,
    SystemWideProtectionUnavailableCard,
} from './components';
import s from './HealthCheck.module.pcss';

/**
 * Props for the HealthCheck component.
 * @param setShowConsent - Callback function to show consent dialog for filter installation
 */
type HealthCheckProps = {
    setShowConsent(filterIds: number[]): void;
};

/**
 * Health check component that displays issues with AdGuard Mini and possible solutions.
 * Shows various alert cards based on the current state of extensions, settings, and filter updates.
 * Supports expanding to show all issues or collapsing to show only the primary issue.
 * @param props - Component props
 */
function HealthCheckComponent({ setShowConsent }: HealthCheckProps) {
    const [showAllIssues, setShowAllIssues] = useState(false);

    const { settings, safariProtection, advancedBlocking, account } = useSettingsStore();

    const {
        dismissedHealthCheckCards,
        healthCheckDismissedLoaded,
        loginItemEnabled,
        settings: {
            experimentalSystemWideProtectionEnabled,
            lastUpdateMoreSevenDays,
        },
    } = settings;

    const { isLicenseOrTrialActive } = account;

    const filtersLoaded = safariProtection.filters.isLoaded;

    const {
        blockAds,
        blockSocialButtons,
        blockCookieNotice,
        blockPopups,
        blockWidgets,
        blockOtherAnnoyance,
    } = safariProtection;

    const {
        hasExtensionsDisabled,
        hasExtensionsBroken,
        hasRestartableExtensionsError,
        hasRulesLimitExceeded,
    } = useSafariExtensionsStatus();

    const isReady = settings.isSettingsLoaded
        && filtersLoaded
        && settings.safariExtensionsStore.isLoaded
        && advancedBlocking.isURLFilterStateLoaded
        && healthCheckDismissedLoaded;

    if (!isReady) {
        return null;
    }

    const hasBackgroundDisabled = !loginItemEnabled;

    const hasSystemWideProtectionUnavailable = isLicenseOrTrialActive && experimentalSystemWideProtectionEnabled
        && advancedBlocking.isSystemWideProtectionUnavailable;

    const hasAdBlockingDisabled = !blockAds;

    const filters = safariProtection.filters;
    const definedGroups = filters.filtersIndex.definedGroups || {};
    const areAnnoyanceGroupsEnabled = filters.isGroupEnabled(definedGroups.annoyances)
        && filters.isGroupEnabled(definedGroups.socialWidgets);
    const hasAnnoyanceBlockingDisabled = !areAnnoyanceGroupsEnabled
        || (!blockSocialButtons
            && !blockCookieNotice
            && !blockPopups
            && !blockWidgets
            && !blockOtherAnnoyance);

    const cards = [
        hasExtensionsDisabled && (
            <ExtensionsDisabledCard key="extensionsDisabled" />
        ),
        hasBackgroundDisabled && (
            <BackgroundDisabledCard key="backgroundDisabled" />
        ),
        hasSystemWideProtectionUnavailable && (
            <SystemWideProtectionUnavailableCard key="systemWideProtectionUnavailable" />
        ),
        hasExtensionsBroken && (
            <ExtensionsBrokenCard
                key="extensionsBroken"
                showRestart={hasRestartableExtensionsError}
            />
        ),
        hasRulesLimitExceeded && (
            <RulesLimitExceededCard key="rulesLimitExceeded" />
        ),
        lastUpdateMoreSevenDays && !dismissedHealthCheckCards.has(HealthCheckDismissId.NoUpdates) && (
            <NoUpdatesCard key={HealthCheckDismissId.NoUpdates} />
        ),
        hasAdBlockingDisabled && !dismissedHealthCheckCards.has(HealthCheckDismissId.AdBlockingDisabled) && (
            <AdBlockingDisabledCard key={HealthCheckDismissId.AdBlockingDisabled} />
        ),
        hasAnnoyanceBlockingDisabled
        && !dismissedHealthCheckCards.has(HealthCheckDismissId.AnnoyanceBlockingDisabled) && (
            <AnnoyanceBlockingDisabledCard
                key={HealthCheckDismissId.AnnoyanceBlockingDisabled}
                setShowConsent={setShowConsent}
            />
        ),
    ].filter(Boolean);

    if (cards.length === 0) {
        return null;
    }

    const primaryCard = cards[0];
    const hiddenCards = cards.slice(1);
    const hasHiddenCards = hiddenCards.length > 0;

    return (
        <div className={s.HealthCheck}>
            {primaryCard}
            {hasHiddenCards && (
                <Button
                    className={cx(s.HealthCheck_showMore)}
                    type="text"
                    onClick={() => setShowAllIssues((prev) => !prev)}
                >
                    <Text type="t2" semibold>
                        {showAllIssues
                            ? translate('safari.protection.health.show.less')
                            : translate('safari.protection.health.show.more', { more: hiddenCards.length })}
                    </Text>
                    <Icon
                        className={cx(
                            s.HealthCheck_showMore_icon,
                            showAllIssues && s.HealthCheck_showMore_icon__active,
                        )}
                        icon="arrow_left"
                    />
                </Button>
            )}
            {showAllIssues && hiddenCards}
        </div>
    );
}

export const HealthCheck = observer(HealthCheckComponent);
