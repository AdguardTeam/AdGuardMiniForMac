// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later
import { makeObservable, computed, action } from 'mobx';

import { SafariProtectionData } from 'Common/stores/SafariProtectionData';

import type { Filters } from './Filters';

/**
 * Turns the group on when the switch enables blocking, then moves the
 * filters: a selected filter of a switched-off group is not applied.
 * @param filtersStore Full Filters store the switch writes through.
 * @param groupId Group the filters belong to.
 * @param filterIds Filter IDs to switch.
 * @param value Whether blocking should be enabled.
 * @returns The request error, if a step failed.
 */
async function switchGroupFilters(
    filtersStore: Filters,
    groupId: number,
    filterIds: number[] | undefined,
    value: boolean,
) {
    if (!filterIds) {
        return;
    }
    if (value) {
        const groupError = await filtersStore.ensureGroupEnabled(groupId);
        if (groupError) {
            return groupError;
        }
    }
    return filtersStore.switchFiltersState(filterIds, value);
}

/**
 * Settings-only Safari Protection store.
 *
 * Extends the shared read-only {@link SafariProtectionData} with
 * Settings-only mutation methods (`updateBlockAds`,
 * `updateBlockSearchAds`, `updateBlockTrackers`, etc.) that toggle
 * filter state on the platform via the full {@link Filters} store's
 * `switchFiltersState` method.
 */
export class SafariProtection extends SafariProtectionData {
    /**
     * The full Filters store (cast from `SafariProtectionData.filters`
     * for mutation-method access to `switchFiltersState`). Safe because
     * `SafariProtection` is only constructed by `SettingsStore`, which
     * always passes a full `Filters` instance.
     */
    public get filtersStore(): Filters {
        return this.filters as Filters;
    }

    /**
     * Ctor
     *
     * @param filters Full Filters store instance (extends `FiltersData`).
     */
    public constructor(filters: Filters) {
        super(filters);
        makeObservable(this, {
            filtersStore: computed,
            updateBlockAds: action,
            updateBlockSearchAds: action,
            updateBlockTrackers: action,
            updateBlockSocialButtons: action,
            updateBlockCookieNotice: action,
            updateBlockPopups: action,
            updateBlockWidgets: action,
            updateBlockOther: action,
            updateBlockEmailTrackers: action,
        });
    }

    /**
     * Update blockAds in safari protection.
     *
     * @param value Whether ad-blocking should be enabled.
     */
    public async updateBlockAds(value: boolean) {
        const { recommendedFiltersByGroups, filtersIndex } = this.filters;
        const definedGroups = filtersIndex.definedGroups || {};
        return switchGroupFilters(
            this.filtersStore,
            definedGroups.adBlocking,
            recommendedFiltersByGroups[definedGroups.adBlocking],
            value,
        );
    }

    /**
     * Update blockSearchAds in safari protection.
     *
     * @param value Whether search-ad blocking should be enabled.
     */
    public async updateBlockSearchAds(value: boolean) {
        const { filtersIndex } = this.filters;
        const definedGroups = filtersIndex.definedGroups || {};
        return switchGroupFilters(
            this.filtersStore,
            definedGroups.other,
            [filtersIndex.unblockSearchAdsFilterId],
            !value,
        );
    }

    /**
     * Update blockTrackers in safari protection.
     *
     * @param value Whether tracker blocking should be enabled.
     */
    public async updateBlockTrackers(value: boolean) {
        const { filtersIndex } = this.filters;
        const definedGroups = filtersIndex.definedGroups || {};
        return switchGroupFilters(
            this.filtersStore,
            definedGroups.privacy,
            this.trackerBlockingFiltersIds,
            value,
        );
    }

    /**
     * Update blockEmailTrackers in safari protection.
     *
     * @param value Whether email-tracker blocking should be enabled.
     */
    public async updateBlockEmailTrackers(value: boolean) {
        const { filtersIndex } = this.filters;
        const definedGroups = filtersIndex.definedGroups || {};
        return switchGroupFilters(
            this.filtersStore,
            definedGroups.privacy,
            [filtersIndex.mailTrackingProtectionId],
            value,
        );
    }

    /**
     * Update blockSocialButtons in safari protection.
     *
     * @param value Whether social-widget blocking should be enabled.
     */
    public async updateBlockSocialButtons(value: boolean) {
        const { recommendedFiltersByGroups, filtersIndex } = this.filters;
        const definedGroups = filtersIndex.definedGroups || {};
        return switchGroupFilters(
            this.filtersStore,
            definedGroups.socialWidgets,
            recommendedFiltersByGroups[definedGroups.socialWidgets],
            value,
        );
    }

    /**
     * Update blockCookieNotice in safari protection.
     *
     * @param value Whether cookie-notice blocking should be enabled.
     */
    public async updateBlockCookieNotice(value: boolean) {
        const { filtersIndex } = this.filters;
        const definedGroups = filtersIndex.definedGroups || {};
        return switchGroupFilters(
            this.filtersStore,
            definedGroups.annoyances,
            [filtersIndex.cookieNoticeFilterId],
            value,
        );
    }

    /**
     * Update blockPopups in safari protection.
     *
     * @param value Whether popup blocking should be enabled.
     */
    public async updateBlockPopups(value: boolean) {
        const { filtersIndex } = this.filters;
        const definedGroups = filtersIndex.definedGroups || {};
        return switchGroupFilters(
            this.filtersStore,
            definedGroups.annoyances,
            [filtersIndex.popUpsFilterId],
            value,
        );
    }

    /**
     * Update blockWidgets in safari protection.
     *
     * @param value Whether widget blocking should be enabled.
     */
    public async updateBlockWidgets(value: boolean) {
        const { filtersIndex } = this.filters;
        const definedGroups = filtersIndex.definedGroups || {};
        return switchGroupFilters(
            this.filtersStore,
            definedGroups.annoyances,
            [filtersIndex.widgetsFilterId],
            value,
        );
    }

    /**
     * Update blockOther in safari protection.
     *
     * @param value Whether other-annoyance blocking should be enabled.
     */
    public async updateBlockOther(value: boolean) {
        const { filtersIndex } = this.filters;
        const definedGroups = filtersIndex.definedGroups || {};
        return switchGroupFilters(
            this.filtersStore,
            definedGroups.annoyances,
            [filtersIndex.otherAnnoyanceFilterId],
            value,
        );
    }
}
