// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

//
//  DeveloperConfigUtils.swift
//  AdguardMini
//

import Foundation
import AML

private enum Constants {
    static let devConfigFileName = "devConfig.json"
}

// MARK: DeveloperConfigUtils

/// Helper object for loading any configurations properties from the so-called dev-config.
/// Such properties can be read from the developer config
/// instead of following a customer's build behavior for setting such values
///
/// File **devConfig.json** must be placed in `Shared product data directory`
///
/// It is `/Library/Application Support/AdGuard Software Limited/com.adguard.safari.AdGuard`.
///
/// File must have owner **root** and readonly rights for others.
struct DeveloperConfigUtils {
    // MARK: DeveloperConfigUtils.Property

    enum Property: String {
        /// Value is integer number of seconds.
        case filtersTimerCheckPeriod = "filters_timer_check_period"
        /// Value is integer number of seconds.
        case filtersDiffUpdatePeriod = "filters_diff_update_period"
        /// Value is integer number of seconds.
        case filtersFullUpdatePeriod = "filters_full_update_period"

        /// Value is integer number of seconds.
        case rateUsFirstDuration = "rate_us_first_duration"
        /// Value is integer number of seconds.
        case rateUsSecondDuration = "rate_us_second_duration"
        /// Value is integer number of seconds.
        case rateUsThirdDuration = "rate_us_third_duration"

        /// Value is string with URL to the backend API host.
        case backendApiUrl = "backend_api_url"
        /// Value is string with URL to the web API host.
        case webApiUrl = "web_api_url"
        /// Value is string with URL to the subscription API host.
        case subscribeApiUrl = "subscribe_api_url"
        /// Value is string with URL to the reports API host.
        case reportsApiUrl = "reports_api_url"
        /// Value is string with URL to the telemetry API host.
        case telemetryApiUrl = "telemetry_api_url"

        /// Value is string with url to the adblock filter index file.
        case filtersMetaUrl = "filters_meta_url"
        /// Value is string with url to the adblock filters localization file.
        case filtersI18nUrl = "filters_i18n_url"

        /// Value is a dictionary mapping experiment names to options.
        ///
        /// Example: `{"AG-51019-Advanced-settings": "optA"}`.
        /// Valid options: `"optA"`, `"optB"`, `"notInTest"`
        case abTestOverrides = "ab_tests"

        /// Value is a dictionary overriding URL filter level configurations.
        ///
        /// It is keyed by protection level (`essential`, `safe`, `family`).
        /// Each entry may contain `pir_authentication_token` and
        /// `bloom_params_url`; unset fields keep the compiled-in defaults.
        ///
        /// Example: `{"essential": {"pir_authentication_token": "...", "bloom_params_url": "..."}}`.
        case urlFilterLevelOverrides = "url_filter"

        /// Value is an integer UID overriding the account UID used by the
        /// URL-filter `non501User` check.
        ///
        /// System-wide protection (URL filter) is only available to the first
        /// admin account (UID 501). This override lets a development build on a
        /// non-501 account emulate UID 501 without changing the actual user;
        /// setting it to `501` effectively disables the account check.
        ///
        /// Example: `{"url_filter_override_uid": 501}`.
        case urlFilterOverrideUID = "url_filter_override_uid"

        /// Value is a dictionary with the paywall promo text, shown instead of
        /// the backend promo while it is set.
        ///
        /// Example: `{"promo_override": {"title": "Black Friday", "label": "~50% off"}}`.
        case promoOverride = "promo_override"
    }

    // MARK: Public properties and methods

    static subscript(name: Property) -> Any? {
        Self.queue.sync(flags: .barrier) {
            if !Self.isLoaded {
                Self.config = [:]
                if self.checkFile() {
                    LogDebug("Loading \(Constants.devConfigFileName)")
                    Self.config = self.parse()
                } else {
                    LogDebug("Skipping to load \(Constants.devConfigFileName) - incorrect file permissions")
                }
                Self.isLoaded = true
            }
            return Self.config[name.rawValue]
        }
    }

    /// Returns the paywall promo text from `promo_override`.
    static var promoOverride: (title: String, label: String)? {
        Self.promoOverride(from: Self[.promoOverride])
    }

    /// Maps the `promo_override` value to the paywall promo text.
    ///
    /// - Parameter raw: The `promo_override` value as parsed from JSON.
    /// - Returns: The card text, or `nil` when the value cannot describe one.
    static func promoOverride(from raw: Any?) -> (title: String, label: String)? {
        guard let raw else {
            return nil
        }

        guard let fields = raw as? [String: String] else {
            LogWarn("devConfig promo_override must be an object of strings")
            return nil
        }

        return (fields["title"] ?? "", fields["label"] ?? "")
    }

    /// Returns devConfig.json file url.
    private static let fileUrl: URL! = {
        guard let appSupportURL = try? FileManager.default.url(
            for: .applicationSupportDirectory, in: .localDomainMask,
            appropriateFor: nil, create: false)
        else { return nil }

        let directoryURL: URL? = {
            let directoryURL = appSupportURL.appendingPathComponent("\(BuildConfig.AG_COMPANY)/\(BuildConfig.AG_APP_ID)")

            let exists = try? directoryURL.checkResourceIsReachable()
            do {
                try FileManager.default.createDirectory(
                    at: directoryURL,
                    withIntermediateDirectories: true,
                    attributes: nil
                )
            } catch {
                if exists ?? false {
                    return directoryURL
                }
                LogDebug("Cannot create 'Shared data' directory (\(directoryURL.path)) with error: \(error)")
                return nil
            }
            return directoryURL
        }()
        return directoryURL?.appendingPathComponent(Constants.devConfigFileName)
    }()

    // MARK: Private

    private static let queue = DispatchQueue(label: "dev.config.queue", attributes: .concurrent)
    // Both properties are serialized by `queue`.
    // Reads run inside sync blocks, mutations inside barrier blocks.
    // The compiler-level concurrency check is therefore safely disabled.
    nonisolated(unsafe) private static var config: [String: Any] = [:]
    nonisolated(unsafe) private static var isLoaded = false

    private static func checkFile() -> Bool {
        guard let fileUrl = self.fileUrl else {
            LogDebug("Can't obtain url for dev config file.")
            return false
        }
        var err: NSError?
        guard (fileUrl as NSURL).checkResourceIsReachableAndReturnError(&err) else {
            LogDebug("Dev config file not exists: \(String(describing: err))")
            return false
        }
        var attrs: NSDictionary?
        do {
            attrs = try FileManager.default.attributesOfItem(atPath: fileUrl.path) as NSDictionary
        } catch {
            LogError("Can't get attributes of the \"\(fileUrl)\" with error: \(error)")
            return false
        }
        guard let owner = attrs?.fileOwnerAccountID(),
            owner.intValue == 0 else {
                LogError("Dev config file is not root owned")
                return false
        }
        guard let permission = attrs?.filePosixPermissions(),
            permission != 0,
            (permission & 0o033) == 0 else {
                LogError("Dev config file must have permissions readonly for other")
                return false
        }
        return true
    }

    private static func parse() -> [String: Any] {
        do {
            let data = try Data(contentsOf: fileUrl)
            if let result = try JSONSerialization.jsonObject(with: data) as? [String: Any] {
                return result
            }
            LogError("Valid JSON, but invalid dev config JSON")
        } catch {
            LogError("Can't convert dev config json with error: \(error)")
        }
        return [:]
    }

    /// Prevents instantiating
    private init() {}
}
