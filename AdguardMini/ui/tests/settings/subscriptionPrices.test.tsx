// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

import assert from 'node:assert/strict';
import { onTestFinished, test } from 'vitest';

import { render } from 'preact';

import {
    AppStoreSubscription,
    AppStoreSubscriptionInfo,
    AppStoreSubscriptions,
    PromoInfo,
} from 'Apis/types';
import { SubscriptionPrices } from 'Modules/settings/components/Paywall/AppStoreVersionActions/SubscriptionPrices';
import { store, __resetSettingsTestStore } from 'SettingsStore';
import { SettingsEvent } from 'SettingsStore/modules';

/**
 * Prices the platform reports while a promo is running: the annual plan
 * carries an intro price, the monthly one does not.
 */
function promoSubscriptions(): AppStoreSubscriptions {
    return new AppStoreSubscriptions({
        annual: new AppStoreSubscriptionInfo({ displayPrice: '$50', introOfferDisplayPrice: '$25' }),
        monthly: new AppStoreSubscriptionInfo({ displayPrice: '$5' }),
        promoInfo: new PromoInfo({
            title: 'Black Friday 2026',
            subtitle: '50% off the first year! For annual subscriptions',
        }),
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
        } = {},
    ) => {
        if (key === 'settings.paywall.plan.with.discount') {
            return ['Yearly (', params.standard?.(params.price ?? ''), ` ${params.withDiscount} for the first year)`];
        }

        if (key === 'settings.paywall.plan.with.discount.month') {
            return ['Monthly (', params.standard?.(params.price ?? ''), ` ${params.withDiscount} for the first month)`];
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
    const container = mountSubscriptionPrices(promoSubscriptions(), () => {});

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
    const container = mountSubscriptionPrices(promoSubscriptions(), () => {});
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
    const container = mountSubscriptionPrices(promoSubscriptions(), () => {});
    const rows = container.querySelectorAll<HTMLElement>('.SubscriptionPrices_btn');

    assert.match(rows[0]?.className ?? '', /SubscriptionPrices_btn__active/, 'the annual plan starts selected');
    assert.doesNotMatch(rows[1]?.className ?? '', /SubscriptionPrices_btn__active/, 'the monthly plan is not selected');
});

test('a click selects each plan and reports the monthly one', () => {
    const selected: AppStoreSubscription[] = [];
    const tracked: SettingsEvent[] = [];
    const container = mountSubscriptionPrices(
        promoSubscriptions(),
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
    const container = mountSubscriptionPrices(promoSubscriptions(), () => {});
    const struck = container.querySelectorAll('.SubscriptionPrices_offer');

    assert.equal(struck.length, 1, 'only the annual plan carries an intro price');
    assert.equal(struck[0]?.textContent, '$50', 'the standard price is the struck-through one');
    assert.match(container.textContent ?? '', /\$25 for the first year/, 'the intro price is the advertised one');
});

test('a monthly intro price gets the wrapping row variant too', () => {
    const container = mountSubscriptionPrices(
        new AppStoreSubscriptions({
            annual: new AppStoreSubscriptionInfo({ displayPrice: '$50', introOfferDisplayPrice: '$25' }),
            monthly: new AppStoreSubscriptionInfo({ displayPrice: '$5', introOfferDisplayPrice: '$3' }),
            promoInfo: new PromoInfo({
                title: 'Black Friday 2026',
                subtitle: '50% off the first year! For annual subscriptions',
            }),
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

test('without a promo the rows show the plain plan prices', () => {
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
