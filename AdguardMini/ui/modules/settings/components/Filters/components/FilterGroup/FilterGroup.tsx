// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

import { observer } from 'mobx-react-lite';
import { useId } from 'preact/hooks';

import { useNotificationSomethingWentWrongText, useSettingsStore } from 'SettingsLib/hooks';
import { Switch } from 'UILib';

import { SettingsItem } from '../../../SettingsItem';

import s from './FilterGroup.module.pcss';

import type { IconType } from 'UILib';

export type FilterGroupProps = {
    groupId: number;
    onClick(): void;
};

/**
 * FilterGroup line for showing filter group
 */
function FilterGroupComponent({
    groupId,
    onClick,
}: FilterGroupProps) {
    const { filters } = useSettingsStore();
    const notifyError = useNotificationSomethingWentWrongText();
    const descriptionId = useId();

    const {
        filtersByGroups,
        enabledFilters,
        filters: { customFilters },
        filtersIndex: { groups, customGroupId },
    } = filters;

    const groupIconMap: Record<number, IconType> = {
        1: 'ads',
        2: 'tracking',
        3: 'share',
        4: 'annoyance',
        5: 'adguard',
        6: 'tune',
        7: 'lang',
        [customGroupId]: 'custom_filter',
    };

    const group = groups.find((g) => g.groupId === groupId);
    const isCustomGroup = groupId === customGroupId;

    let enabled: number;
    let total: number;
    if (!isCustomGroup) {
        total = filtersByGroups[groupId]?.length ?? 0;
        enabled = filtersByGroups[groupId]?.reduce((prev, id) => {
            if (enabledFilters.has(id)) {
                return prev + 1;
            }
            return prev;
        }, 0);
    } else {
        total = (customFilters || []).length;
        enabled = (customFilters || []).reduce((prev, f) => {
            if (f.enabled) {
                return prev + 1;
            }
            return prev;
        }, 0);
    }

    const title = isCustomGroup ? translate('filters.custom.filters') : group?.groupName ?? '';

    const onGroupUpdate = async (value: boolean) => {
        const error = await filters.switchFiltersGroup(groupId, value);
        if (error) {
            notifyError();
        }
    };

    return (
        <SettingsItem
            childrenClassName={s.FilterGroup_switch}
            className={s.FilterGroup}
            description={translate('filters.enabled', { enabled, total })}
            descriptionId={descriptionId}
            icon={groupIconMap[groupId]}
            title={title}
            onContainerClick={onClick}
            onTitleClick={onClick}
        >
            <Switch
                ariaDescribedby={descriptionId}
                ariaLabel={title}
                checked={filters.isGroupEnabled(groupId)}
                id={`filter_group_${groupId}`}
                onChange={onGroupUpdate}
            />
        </SettingsItem>
    );
}

export const FilterGroup = observer(FilterGroupComponent);
