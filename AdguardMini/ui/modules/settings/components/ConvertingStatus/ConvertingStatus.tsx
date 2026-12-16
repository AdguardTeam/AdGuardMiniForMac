// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

import { observer } from 'mobx-react-lite';

import { useSettingsStore } from 'SettingsLib/hooks';

import { TooltipArea } from '../Tooltip';

import s from './ConvertingStatus.module.pcss';

/**
 * ConvertingStatus - loader on top of the pages, that is used for showing process of rules convertation.
 *
 * The runner stands for work in progress, so it is driven by the in-progress
 * flags only: the platform reports `loading` for a System-wide Protection
 * filter that is merely switched off, and a bare status check would leave the
 * runner animating forever.
 */
function ConvertingStatusComponent() {
    const store = useSettingsStore();

    const { settings: { safariExtensionsLoading }, advancedBlocking: { isSystemWideProtectionEnabling } } = store;

    if (!safariExtensionsLoading && !isSystemWideProtectionEnabling) {
        return <div className={s.ConvertingStatus_tooltipContainer} />;
    }

    return (
        <TooltipArea
            className={cx(s.ConvertingStatus_tooltipContainer, s.ConvertingStatus_background)}
            showTooltip={safariExtensionsLoading}
            tooltip={translate('tray.home.title.converting')}
        >
            <div className={s.ConvertingStatus_runner} />
        </TooltipArea>
    );
}

export const ConvertingStatus = observer(ConvertingStatusComponent);
