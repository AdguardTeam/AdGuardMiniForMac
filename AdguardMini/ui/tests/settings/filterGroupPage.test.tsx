// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

import assert from 'node:assert/strict';
import { afterEach, onTestFinished, test } from 'vitest';

import { render } from 'preact';

import {
    Filter as FilterEnt,
    FiltersDefinedGroups,
    Filters as FiltersEnt,
    FiltersIds,
    FiltersIndex,
    OptionalError,
} from 'Apis/types';
import { CustomFilter } from 'Modules/settings/components/Filters/components/CustomFilter/CustomFilter';
import { FilterGroupPage } from 'Modules/settings/components/Filters/components/FilterGroupPage/FilterGroupPage';
import { Filters } from 'Modules/settings/store/modules/Filters';
import { store, __resetSettingsTestStore } from 'SettingsStore';

const AD_BLOCKING_GROUP_ID = 1;
const LANGUAGE_SPECIFIC_GROUP_ID = 7;
const BASE_FILTER_ID = 2;
const CUSTOM_GROUP_ID = 0;
const CUSTOM_FILTER_ID = 100;

type RecordedRequest = {
    FQN: string;
    getRequestMessage(): { groupId?: number; isEnabled?: boolean };
};

afterEach(() => {
    delete (globalThis as unknown as { window?: { API?: unknown } }).window?.API;
    __resetSettingsTestStore();
});

/**
 * Builds a Filters store with one ad-blocking filter and one custom filter.
 *
 * @param options Groups the platform reports switched off.
 * @returns The Filters store.
 */
function createFilters(options: { disabledGroupIds?: number[] } = {}): Filters {
    const filters = new Filters();
    filters.setEnabledFilters([BASE_FILTER_ID, CUSTOM_FILTER_ID]);
    filters.setFilters(new FiltersEnt({
        filters: [
            new FilterEnt({
                id: BASE_FILTER_ID,
                groupId: AD_BLOCKING_GROUP_ID,
                title: 'AdGuard Base filter',
                enabled: true,
            }),
        ],
        customFilters: [
            new FilterEnt({
                id: CUSTOM_FILTER_ID,
                groupId: CUSTOM_GROUP_ID,
                title: 'My filter',
                enabled: true,
            }),
        ],
    }));
    filters.setIndex(new FiltersIndex({
        definedGroups: new FiltersDefinedGroups({
            adBlocking: AD_BLOCKING_GROUP_ID,
            languageSpecific: LANGUAGE_SPECIFIC_GROUP_ID,
        }),
        filtersByGroups: new Map([
            [AD_BLOCKING_GROUP_ID, new FiltersIds({ ids: [BASE_FILTER_ID] })],
        ]),
        recommendedFiltersIdsByGroupDict: new Map([
            // `setIndex` spreads the annoyances group, which defaults to group 0.
            [0, new FiltersIds({ ids: [] })],
        ]),
        otherFiltersIdsByGroupDict: new Map([
            [0, new FiltersIds({ ids: [] })],
        ]),
        customGroupId: CUSTOM_GROUP_ID,
        disabledGroupIds: options.disabledGroupIds ?? [],
    }));
    return filters;
}

/**
 * Installs the settings store sub-stores the filters pages read.
 *
 * @param filters Store the page reads from.
 */
function installStore(filters: Filters) {
    __resetSettingsTestStore();
    store.filters = filters;
    store.router = { changePath() {} };
    store.notification = { notify() {} };
    store.settings = { settings: { language: 'enUS' } };
    store.account = {
        isLicenseOrTrialActive: false,
        trialAvailableDays: 0,
        appStoreSubscriptions: [],
        showPaywall() {},
    };
    store.telemetry = { trackEvent() {} };
}

/**
 * Installs an API stub that answers group switches.
 *
 * @param hasError Whether the platform reports a failure.
 * @returns The requests the store sends.
 */
function installApi(hasError: boolean): RecordedRequest[] {
    const calls: RecordedRequest[] = [];
    (globalThis as unknown as { window: { API: unknown } }).window.API = {
        Execute: (request: RecordedRequest) => {
            calls.push(request);
            return Promise.resolve(new OptionalError({ hasError }));
        },
    };
    return calls;
}

/**
 * Mounts the group page on top of the given store.
 *
 * @param filters Store the page reads from.
 * @returns The container the page is rendered into.
 */
function mountGroupPage(filters: Filters): HTMLElement {
    installStore(filters);

    const container = document.createElement('div');
    document.body.appendChild(container);
    render(
        <FilterGroupPage
            backLink={undefined}
            groupId={AD_BLOCKING_GROUP_ID}
            onBack={() => {}}
            setEditCustomFilterId={() => {}}
        />,
        container,
    );
    onTestFinished(() => {
        render(null, container);
        container.remove();
    });
    return container;
}

test('the group page shows the group switch off and mutes its rows', () => {
    const filters = createFilters({ disabledGroupIds: [AD_BLOCKING_GROUP_ID] });
    const container = mountGroupPage(filters);

    const switches = [...container.querySelectorAll('[role="switch"]')];

    assert.equal(switches[0]?.getAttribute('aria-checked'), 'false');
    assert.equal(switches[1]?.getAttribute('data-muted'), 'true');
});

test('the group page switch turns the group back on', async () => {
    const calls = installApi(false);
    const filters = createFilters({ disabledGroupIds: [AD_BLOCKING_GROUP_ID] });
    const container = mountGroupPage(filters);

    (container.querySelector('[role="switch"]') as HTMLElement).click();
    await Promise.resolve();
    await Promise.resolve();

    assert.equal(filters.isGroupEnabled(AD_BLOCKING_GROUP_ID), true);
    assert.equal(calls[0].FQN, 'FiltersService.UpdateFiltersGroup');
    assert.equal(calls[0].getRequestMessage().groupId, AD_BLOCKING_GROUP_ID);
    assert.equal(calls[0].getRequestMessage().isEnabled, true);
});

test('a custom filter row is muted while the custom group is off', () => {
    const filters = createFilters({ disabledGroupIds: [CUSTOM_GROUP_ID] });
    installStore(filters);

    const container = document.createElement('div');
    document.body.appendChild(container);
    render(
        <CustomFilter
            filter={filters.filters.customFilters[0]}
            onUpdate={() => {}}
        />,
        container,
    );
    onTestFinished(() => {
        render(null, container);
        container.remove();
    });

    assert.equal(container.querySelector('[role="checkbox"]')?.getAttribute('data-muted'), 'true');
});
