// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

/**
 * Test stub for the `SettingsStore/modules` barrel. The real barrel
 * (`modules/settings/store/modules/index.ts`) re-exports the full settings
 * store module chain, which is not Node-loadable in the test runner. The
 * callback `*Internal` services import the notification enums + `RouteName`
 * from this barrel; re-exporting the notification enums from the real
 * `Common/stores/NotificationsQueue` (compiled into the test build) keeps
 * the enum values identical to production.
 */

export {
    NotificationContext,
    NotificationsQueueType,
    NotificationsQueueIconType,
} from 'Common/stores/NotificationsQueue';

/**
 * Minimal route enum covering the members the compiled components reference
 * (`FiltersCallbackServiceInternal.OnCustomFiltersSubscribe`, the context
 * menu's report-problem action, the About screen's documentation links).
 */
export enum RouteName {
    filters = 'filters',
    contact_support = 'contact_support',
    safari_protection = 'safari_protection',
    safari_extensions = 'safari_extensions',
    settings = 'settings',
    language_specific = 'language_specific',
    about = 'about',
}

/**
 * Minimal telemetry event enum covering the events the compiled components
 * reference (the context menu's flag click, the paywall's monthly plan).
 */
export enum SettingsEvent {
    FlagClick = 'flag_click',
    MonthlyClick = 'monthly_click',
    PrivacyMailProtectionPaywallClick = 'privacy_mail_protection_paywall_click',
    PrivacyMailProtectionToggleOffClick = 'privacy_mail_protection_toggle_off_click',
    PrivacyMailProtectionToggleOnClick = 'privacy_mail_protection_toggle_on_click',
}
