// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

import assert from 'node:assert/strict';
import { onTestFinished, test } from 'vitest';

import { render } from 'preact';

import {
    AppStoreSubscription,
    AppStoreSubscriptionInfo,
    AppStoreSubscriptionOfferPeriod,
    AppStoreSubscriptionOfferPeriodUnit,
    AppStoreSubscriptionOfferType,
    AppStoreSubscriptions,
} from 'Apis/types';
import { SubscriptionPrices } from 'Modules/settings/components/Paywall/AppStoreVersionActions/SubscriptionPrices';
import { store, __resetSettingsTestStore } from 'SettingsStore';
import { SettingsEvent } from 'SettingsStore/modules';

/**
 * Builds plan info carrying a paid intro offer, as the platform sends it for a
 * plan the user can buy at a discount.
 *
 * @param displayPrice Regular price the plan charges
 * @param offerPrice Intro price charged for the offer period
 * @param unit Length of one offer period
 * @param periodCount Number of periods the offer covers
 */
function planWithOffer(
    displayPrice: string,
    offerPrice: string,
    unit: AppStoreSubscriptionOfferPeriodUnit,
    periodCount = 1,
): AppStoreSubscriptionInfo {
    return new AppStoreSubscriptionInfo({
        displayPrice,
        introOfferDisplayPrice: offerPrice,
        introOfferType: AppStoreSubscriptionOfferType.pay_up_front,
        introOfferPeriod: new AppStoreSubscriptionOfferPeriod({ unit, value: 1 }),
        introOfferPeriodCount: periodCount,
    });
}

/**
 * Prices the platform reports while an offer runs: the annual plan carries an
 * intro price for its first year, the monthly one carries none.
 */
function subscriptionsWithAnnualOffer(): AppStoreSubscriptions {
    return new AppStoreSubscriptions({
        annual: planWithOffer('$50', '$25', AppStoreSubscriptionOfferPeriodUnit.year),
        monthly: new AppStoreSubscriptionInfo({ displayPrice: '$5' }),
    });
}

/**
 * Installs a `translate` stub that resolves the price rows and applies the tag
 * renderer the component passes, as the real translator does.
 */
function installTranslate() {
    (globalThis as unknown as { translate: unknown }).translate = (
        key: string,
        params: {
            standard?(text: string): unknown;
            price?: string;
            withDiscount?: string;
            currencyAndPrice?: string;
            period?: string;
        } = {},
    ) => {
        if (key === 'settings.paywall.plan.with.discount.period') {
            return [
                'Yearly (',
                params.standard?.(params.price ?? ''),
                ` ${params.withDiscount} for the first ${params.period})`,
            ];
        }

        if (key === 'settings.paywall.plan.with.discount.month.period') {
            return [
                'Monthly (',
                params.standard?.(params.price ?? ''),
                ` ${params.withDiscount} for the first ${params.period})`,
            ];
        }

        if (key === 'settings.paywall.plan') {
            return 'Subscription plan';
        }

        if (key === 'settings.paywall.payment.plan.yearly') {
            return `Yearly (${params.currencyAndPrice}/year)`;
        }

        if (key === 'settings.paywall.payment.plan.monthly') {
            return `Monthly (${params.currencyAndPrice}/month)`;
        }

        return key;
    };
}

/**
 * Renders the plan selectors into a fresh container and registers the teardown.
 *
 * @param prices Payload the platform reported.
 * @param onSelect Records the plan a click selects.
 * @param trackedEvents Collects the telemetry events the component reports.
 * @returns The rendered container.
 */
function mountSubscriptionPrices(
    prices: AppStoreSubscriptions,
    onSelect: (plan: AppStoreSubscription) => void,
    trackedEvents: SettingsEvent[] = [],
): HTMLElement {
    installTranslate();
    __resetSettingsTestStore();
    store.telemetry = {
        layersRelay: {
            trackEvent(event: SettingsEvent) {
                trackedEvents.push(event);
            },
        },
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    render(
        <SubscriptionPrices
            appStoreSubscriptions={prices}
            currentSelectedPlan={AppStoreSubscription.annual}
            setCurrentSelectedPlan={onSelect}
        />,
        container,
    );

    onTestFinished(() => {
        render(null, container);
        container.remove();
        __resetSettingsTestStore();
    });

    return container;
}

test('every plan row keeps the slot for the selected-plan mark', () => {
    const container = mountSubscriptionPrices(subscriptionsWithAnnualOffer(), () => {});

    const rows = container.querySelectorAll<HTMLElement>('.SubscriptionPrices_btn');
    assert.equal(rows.length, 2, 'the annual and the monthly plan are rendered');

    rows.forEach((row, index) => {
        assert.ok(
            row.querySelector('[data-icon="check"]'),
            `row ${index} reserves the mark, so the label keeps its width in both rows`,
        );
    });
});

test('the plans form a radio group that reports the selected plan', () => {
    const container = mountSubscriptionPrices(subscriptionsWithAnnualOffer(), () => {});
    const group = container.querySelector<HTMLElement>('[role="radiogroup"]');
    const rows = group?.querySelectorAll<HTMLElement>('[role="radio"]') ?? [];

    assert.ok(group, 'the plan selectors are a radio group');
    assert.equal(rows.length, 2, 'both plans are radio options');
    assert.equal(rows[0]?.getAttribute('aria-checked'), 'true', 'the annual plan reports itself as selected');
    assert.equal(rows[1]?.getAttribute('aria-checked'), 'false', 'the monthly plan reports itself as not selected');
    rows.forEach((row, index) => {
        assert.equal(
            row.querySelector('[data-icon="check"]')?.getAttribute('aria-hidden'),
            'true',
            `row ${index} hides its check mark, which only repeats the selection`,
        );
    });
});

test('only the selected plan is marked as active', () => {
    const container = mountSubscriptionPrices(subscriptionsWithAnnualOffer(), () => {});
    const rows = container.querySelectorAll<HTMLElement>('.SubscriptionPrices_btn');

    assert.match(rows[0]?.className ?? '', /SubscriptionPrices_btn__active/, 'the annual plan starts selected');
    assert.doesNotMatch(rows[1]?.className ?? '', /SubscriptionPrices_btn__active/, 'the monthly plan is not selected');
});

test('a click selects each plan and reports the monthly one', () => {
    const selected: AppStoreSubscription[] = [];
    const tracked: SettingsEvent[] = [];
    const container = mountSubscriptionPrices(
        subscriptionsWithAnnualOffer(),
        (plan) => selected.push(plan),
        tracked,
    );
    const rows = container.querySelectorAll<HTMLElement>('.SubscriptionPrices_btn');

    rows[1]?.click();
    rows[0]?.click();

    assert.deepEqual(
        selected,
        [AppStoreSubscription.monthly, AppStoreSubscription.annual],
        'each row reports its own plan',
    );
    assert.deepEqual(tracked, [SettingsEvent.MonthlyClick], 'only the monthly row reports its click');
});

test('an intro price strikes through the standard one', () => {
    const container = mountSubscriptionPrices(subscriptionsWithAnnualOffer(), () => {});
    const struck = container.querySelectorAll('.SubscriptionPrices_offer');

    assert.equal(struck.length, 1, 'only the annual plan carries an intro price');
    assert.equal(struck[0]?.textContent, '$50', 'the standard price is the struck-through one');
    assert.match(container.textContent ?? '', /\$25 for the first year/, 'the intro price is the advertised one');
});

test('the copy spells the offer period the plan reports', () => {
    const container = mountSubscriptionPrices(
        new AppStoreSubscriptions({
            annual: planWithOffer('$50', '$25', AppStoreSubscriptionOfferPeriodUnit.month, 3),
            monthly: new AppStoreSubscriptionInfo({ displayPrice: '$5' }),
        }),
        () => {},
    );

    assert.match(
        container.textContent ?? '',
        /\$25 for the first 3 months/,
        'a three-month offer spells its whole length, not one period',
    );
});

test('a free trial alone leaves the standard price unstruck', () => {
    const trial = new AppStoreSubscriptionInfo({ displayPrice: '$50' });
    trial.introOfferType = AppStoreSubscriptionOfferType.free_trial;
    trial.introOfferPeriod = new AppStoreSubscriptionOfferPeriod({
        unit: AppStoreSubscriptionOfferPeriodUnit.week,
        value: 2,
    });

    const container = mountSubscriptionPrices(
        new AppStoreSubscriptions({
            annual: trial,
            monthly: new AppStoreSubscriptionInfo({ displayPrice: '$5' }),
        }),
        () => {},
    );

    assert.equal(container.querySelectorAll('.SubscriptionPrices_offer').length, 0, 'nothing is struck through');
    assert.match(container.textContent ?? '', /Yearly \(\$50\/year\)/, 'the annual row states its price');
});

test('a monthly intro price gets the wrapping row variant too', () => {
    const container = mountSubscriptionPrices(
        new AppStoreSubscriptions({
            annual: planWithOffer('$50', '$25', AppStoreSubscriptionOfferPeriodUnit.year),
            monthly: planWithOffer('$5', '$3', AppStoreSubscriptionOfferPeriodUnit.month),
        }),
        () => {},
    );
    const rows = container.querySelectorAll<HTMLElement>('.SubscriptionPrices_btn');

    assert.equal(rows[0]?.tagName, 'DIV', 'the annual row wraps its long label');
    assert.equal(rows[1]?.tagName, 'DIV', 'the monthly row wraps its long label too');
    assert.equal(
        container.querySelectorAll('.SubscriptionPrices_offer').length,
        2,
        'both standard prices are struck through',
    );
    assert.match(container.textContent ?? '', /\$3 for the first month/, 'the monthly intro price is advertised');
});

test('without an intro offer the rows show the plain plan prices', () => {
    const container = mountSubscriptionPrices(
        new AppStoreSubscriptions({
            annual: new AppStoreSubscriptionInfo({ displayPrice: '$50' }),
            monthly: new AppStoreSubscriptionInfo({ displayPrice: '$5' }),
        }),
        () => {},
    );

    assert.equal(container.querySelectorAll('.SubscriptionPrices_offer').length, 0, 'nothing is struck through');
    assert.match(container.textContent ?? '', /Yearly \(\$50\/year\)/, 'the annual row states its price');
    assert.match(container.textContent ?? '', /Monthly \(\$5\/month\)/, 'the monthly row states its price');
});
