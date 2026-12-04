// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

import { observer } from 'mobx-react-lite';
import { useState } from 'preact/hooks';

import { buttonProps } from 'Common/lib/keyboardActivation';
import { useSettingsStore, useDateFormat, DATE_FORMAT, usePayedFuncsTitle } from 'SettingsLib/hooks';
import { getNotificationSomethingWentWrongText } from 'SettingsLib/utils/translate';
import { NotificationContext, NotificationsQueueType, NotificationsQueueIconType, RouteName, SettingsEvent } from 'SettingsStore/modules';
import theme from 'Theme';
import { ExternalLink, Text, ConsentModal } from 'UILib';

import { SettingsItemSwitch } from '../../../SettingsItem';

import s from './Filter.module.pcss';

import type { Filter as FilterEnt } from 'Apis/types';

export type FilterProps = {
    filter: FilterEnt;
};

/**
 * Filter element for filters and filters group pages
 */
function FilterComponent({
    filter,
}: FilterProps) {
    const [showConsentModal, setShowConsentModal] = useState(false);
    const {
        filters, notification, settings, settings: { settings: { consentFiltersIds } }, router, telemetry,
    } = useSettingsStore();
    const {
        enabledFilters,
        filtersMap,
        filtersIndex: { mailTrackingProtectionId },
    } = filters;
    const definedGroups = filters.filtersIndex.definedGroups || {};

    const format = useDateFormat();

    const payedFuncsTitle = usePayedFuncsTitle(
        SettingsEvent.PrivacyMailProtectionPaywallClick,
        undefined,
        true,
    );

    if (!filter) {
        return null;
    }
    // current filter state from filters library
    const serverFilter = filtersMap.get(filter.id);

    const onFilterUpdate = async (e: boolean) => {
        if (filter.id === mailTrackingProtectionId) {
            telemetry.trackEvent(e
                ? SettingsEvent.PrivacyMailProtectionToggleOnClick
                : SettingsEvent.PrivacyMailProtectionToggleOffClick);
        }

        if (!consentFiltersIds.includes(filter.id) && e && filter.groupId === definedGroups.annoyances) {
            setShowConsentModal(true);
            return;
        }

        const error = await filters.switchFiltersState([filter.id], e);
        if (error) {
            notification.notify({
                message: getNotificationSomethingWentWrongText(),
                notificationContext: NotificationContext.info,
                type: NotificationsQueueType.warning,
                iconType: NotificationsQueueIconType.error,
                closeable: true,
            });
        }
    };

    const onEnableConsent = async () => {
        const newConsent = [...consentFiltersIds, filter.id];
        settings.updateUserConsent(newConsent);

        const error = await filters.switchFiltersState([filter.id], true);
        if (error) {
            notification.notify({
                message: getNotificationSomethingWentWrongText(),
                notificationContext: NotificationContext.info,
                type: NotificationsQueueType.warning,
                iconType: NotificationsQueueIconType.error,
                closeable: true,
            });
        }
        setShowConsentModal(false);
    };

    const timeUpdated = Number(serverFilter?.timeUpdated || filter.timeUpdated) * 1000;
    const date = format(timeUpdated, DATE_FORMAT.hours_minutes_day_month_year);

    const showLanguageSpecificDisabled = filter.groupId === definedGroups.languageSpecific
        && !filters.isGroupEnabled(definedGroups.languageSpecific);
    // A filter of a switched-off group keeps its selection but is not applied.
    const isGroupDisabled = !filters.isGroupEnabled(filter.groupId);
    const showPayedFuncsTitle = !!payedFuncsTitle && filter.id === mailTrackingProtectionId;
    return (
        <>
            <SettingsItemSwitch
                additionalText={(
                    <>
                        <Text className={s.Filter_desc} type="t2">
                            {translate('filters.version', { version: serverFilter?.version || filter.version || ' ' })}
                            {' '}
                            (
                            {date}
                            )
                        </Text>
                        {serverFilter?.rulesCount !== 0 && (
                            <Text className={s.Filter_desc} type="t2">{translate('filters.rules', { rules: serverFilter?.rulesCount })}</Text>
                        )}
                        <ExternalLink
                            className={s.Filter_homepage}
                            href={filter.homepage}
                            textType="t2"
                        >
                            {translate('filters.official.website')}
                        </ExternalLink>
                        {showLanguageSpecificDisabled && (
                            <Text className={cx(s.Filter_warning, theme.color.orange)} type="t2">
                                {translate('filters.language.specific.disabled', {
                                    btn: (text: string) => (
                                        <span
                                            className={cx(s.Filter_link, theme.color.orange)}
                                            {...buttonProps(
                                                () => router.changePath(RouteName.language_specific),
                                                { stopPropagation: true },
                                            )}
                                        >
                                            {text}
                                        </span>
                                    ),
                                })}
                            </Text>
                        )}
                        {showPayedFuncsTitle && payedFuncsTitle}
                    </>
                )}
                description={filter.description}
                id={`filter_${filter.id}`}
                muted={isGroupDisabled}
                setValue={onFilterUpdate}
                title={filter.title}
                value={enabledFilters.has(filter.id)}
            />
            {showConsentModal && (
                <ConsentModal
                    filters={[filter]}
                    onClose={() => setShowConsentModal(false)}
                    onEnable={onEnableConsent}
                />
            )}
        </>
    );
}

export const Filter = observer(FilterComponent);
