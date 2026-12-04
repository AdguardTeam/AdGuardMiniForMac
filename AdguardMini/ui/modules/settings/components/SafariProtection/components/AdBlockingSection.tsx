// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

import { observer } from 'mobx-react-lite';

import { useNotificationSomethingWentWrongText, useSettingsStore } from 'SettingsLib/hooks';
import { RouteName, SettingsEvent } from 'SettingsStore/modules';
import theme from 'Theme';
import { Text } from 'UILib';

import { SettingsItemSwitch } from '../../SettingsItem';
import s from '../SafariProtection.module.pcss';

import { AdvancedRulesSwitch } from './AdvancedRulesSwitch';

/**
 * Ad blocking section for Safari protection
 */
function AdBlockingSectionComponent() {
    const { safariProtection, filters, telemetry, settings } = useSettingsStore();
    const notifyError = useNotificationSomethingWentWrongText();

    // The extensions convert the rules after a toggle; the design keeps the
    // ad blocking switch disabled (and showing its target state) meanwhile.
    const isConverting = settings.safariExtensionsLoading;

    const onToggleBlockAds = async (value: boolean) => {
        telemetry.trackEvent(SettingsEvent.BlockAdsProtectionClick);
        const error = await safariProtection.updateBlockAds(value);
        if (error) {
            notifyError();
        }
    };

    const onToggleBlockSearchAds = async (value: boolean) => {
        telemetry.trackEvent(SettingsEvent.BlockSearchAds);
        const error = await safariProtection.updateBlockSearchAds(value);
        if (error) {
            notifyError();
        }
    };

    const definedGroups = filters.filtersIndex.definedGroups || {};

    const onToggleLanguageSpecific = async (value: boolean) => {
        telemetry.trackEvent(SettingsEvent.LanguageAdBlockingClick);
        const error = await filters.switchFiltersGroup(definedGroups.languageSpecific, value);
        if (error) {
            notifyError();
        }
    };

    return (
        <div className={s.SafariProtection_block}>
            <Text className={cx(s.SafariProtection_block_title, theme.layout.content)} type="h5">{translate('safari.protection.part.ad.blocking')}</Text>
            <SettingsItemSwitch
                description={translate('safari.protection.block.ads.desc')}
                disabled={isConverting}
                icon="ads"
                setValue={onToggleBlockAds}
                title={translate('safari.protection.block.ads')}
                value={safariProtection.blockAds}
            />
            <SettingsItemSwitch
                description={translate('safari.protection.block.search.ads.desc')}
                icon="search"
                setValue={onToggleBlockSearchAds}
                title={translate('safari.protection.block.search.ads')}
                value={safariProtection.blockSearchAds}
            />
            <SettingsItemSwitch
                description={translate('safari.protection.block.language.desc')}
                icon="lang"
                routeName={RouteName.language_specific}
                setValue={onToggleLanguageSpecific}
                title={translate('safari.protection.block.language')}
                trackEventOnRouteChange={SettingsEvent.LanguageAdBlockingSettingsClick}
                value={filters.isGroupEnabled(definedGroups.languageSpecific)}
            />
            <AdvancedRulesSwitch />
        </div>
    );
}

export const AdBlockingSection = observer(AdBlockingSectionComponent);
