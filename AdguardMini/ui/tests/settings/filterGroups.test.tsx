// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

import assert from 'node:assert/strict';
import { afterEach, onTestFinished, test } from 'vitest';

import { render } from 'preact';

import { FiltersDefinedGroups, FiltersIds, FiltersIndex, OptionalError } from 'Apis/types';
import { FilterGroup } from 'Modules/settings/components/Filters/components/FilterGroup/FilterGroup';
import { Filters } from 'Modules/settings/store/modules/Filters';
import { store, __resetSettingsTestStore } from 'SettingsStore';

const AD_BLOCKING_GROUP_ID = 1;
const LANGUAGE_SPECIFIC_GROUP_ID = 7;
const BASE_FILTER_ID = 2;

type RecordedRequest = {
    FQN: string;
    getRequestMessage(): { groupId?: number; isEnabled?: boolean };
};

afterEach(() => {
    delete (globalThis as unknown as { window?: { API?: unknown } }).window?.API;
});

/**
 * Builds a Filters store with the ad-blocking and language-specific groups and
 * the base filter selected.
 *
 * @param options Store state to start from.
 * @returns The Filters store.
 */
function createFilters(options: { disabledGroupIds?: number[] } = {}): Filters {
    const filters = new Filters();
    filters.setEnabledFilters([BASE_FILTER_ID]);
    filters.setIndex(new FiltersIndex({
        definedGroups: new FiltersDefinedGroups({
            adBlocking: AD_BLOCKING_GROUP_ID,
            languageSpecific: LANGUAGE_SPECIFIC_GROUP_ID,
        }),
        recommendedFiltersIdsByGroupDict: new Map([
            // `setIndex` spreads the annoyances group, which defaults to group 0.
            [0, new FiltersIds({ ids: [] })],
        ]),
        otherFiltersIdsByGroupDict: new Map([
            [0, new FiltersIds({ ids: [] })],
        ]),
        disabledGroupIds: options.disabledGroupIds ?? [],
    }));
    return filters;
}

/**
 * Installs an API stub that answers group and filter requests.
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
 * Renders the group row on top of the given store.
 *
 * @param filters Store the row reads from.
 * @param onOpen Records that the row opened the group.
 * @returns The container the row is rendered into.
 */
function mountFilterGroup(filters: Filters, onOpen: () => void): HTMLElement {
    __resetSettingsTestStore();
    store.filters = filters;
    store.notification = { notify() {} };

    const container = document.createElement('div');
    document.body.appendChild(container);
    render(<FilterGroup groupId={AD_BLOCKING_GROUP_ID} onClick={onOpen} />, container);
    onTestFinished(() => {
        render(null, container);
        container.remove();
    });
    return container;
}

test('a group is on until the platform reports it switched off', () => {
    assert.equal(createFilters().isGroupEnabled(AD_BLOCKING_GROUP_ID), true);
    assert.equal(
        createFilters({ disabledGroupIds: [AD_BLOCKING_GROUP_ID] }).isGroupEnabled(AD_BLOCKING_GROUP_ID),
        false,
    );
});

test('switching a group off keeps the filters selected inside it', async () => {
    const calls = installApi(false);
    const filters = createFilters();

    await filters.switchFiltersGroup(AD_BLOCKING_GROUP_ID, false);

    assert.equal(filters.isGroupEnabled(AD_BLOCKING_GROUP_ID), false);
    assert.deepEqual([...filters.enabledFilters], [BASE_FILTER_ID]);
    assert.equal(calls[0].FQN, 'FiltersService.UpdateFiltersGroup');
    assert.deepEqual(calls[0].getRequestMessage().groupId, AD_BLOCKING_GROUP_ID);
    assert.equal(calls[0].getRequestMessage().isEnabled, false);
});

test('a failed group switch is rolled back', async () => {
    installApi(true);
    const filters = createFilters();

    await filters.switchFiltersGroup(AD_BLOCKING_GROUP_ID, false);

    assert.equal(filters.isGroupEnabled(AD_BLOCKING_GROUP_ID), true);
});

test('the language-specific group switches through the group request', async () => {
    const calls = installApi(false);
    const filters = createFilters();

    await filters.switchFiltersGroup(LANGUAGE_SPECIFIC_GROUP_ID, false);

    assert.equal(filters.isGroupEnabled(LANGUAGE_SPECIFIC_GROUP_ID), false);
    assert.equal(calls[0].FQN, 'FiltersService.UpdateFiltersGroup');
    assert.equal(calls[0].getRequestMessage().groupId, LANGUAGE_SPECIFIC_GROUP_ID);
    assert.equal(calls[0].getRequestMessage().isEnabled, false);
});

test('the group row shows the group state', () => {
    const filters = createFilters({ disabledGroupIds: [AD_BLOCKING_GROUP_ID] });
    const container = mountFilterGroup(filters, () => {});

    const switchElement = container.querySelector('[role="switch"]');

    assert.equal(switchElement?.getAttribute('aria-checked'), 'false');
});

test('the row switch switches the group off without opening it', async () => {
    installApi(false);
    const filters = createFilters();
    const opened: string[] = [];
    const container = mountFilterGroup(filters, () => opened.push('opened'));

    (container.querySelector('[role="switch"]') as HTMLElement).click();
    await Promise.resolve();

    assert.deepEqual(opened, []);
    assert.equal(filters.isGroupEnabled(AD_BLOCKING_GROUP_ID), false);
});

test('the row title opens the group', () => {
    const filters = createFilters();
    const opened: string[] = [];
    const container = mountFilterGroup(filters, () => opened.push('opened'));

    (container.querySelector('[role="button"]') as HTMLElement).click();

    assert.deepEqual(opened, ['opened']);
});

test('switching a group back on clears it from the disabled set', async () => {
    const calls = installApi(false);
    const filters = createFilters({ disabledGroupIds: [AD_BLOCKING_GROUP_ID] });

    await filters.switchFiltersGroup(AD_BLOCKING_GROUP_ID, true);

    assert.equal(filters.isGroupEnabled(AD_BLOCKING_GROUP_ID), true);
    assert.deepEqual(filters.disabledGroupIds, []);
    assert.equal(calls[0].getRequestMessage().isEnabled, true);
});

test('a group switch before the index loads is ignored', async () => {
    const calls = installApi(false);
    const filters = new Filters();

    await filters.switchFiltersGroup(AD_BLOCKING_GROUP_ID, false);

    assert.deepEqual(calls, []);
    assert.equal(filters.isGroupEnabled(AD_BLOCKING_GROUP_ID), true);
});
