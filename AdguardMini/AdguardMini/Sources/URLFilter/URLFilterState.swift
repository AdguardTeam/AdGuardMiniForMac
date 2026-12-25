// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

//
//  URLFilterState.swift
//  AdguardMini
//

// MARK: - URLFilterState

/// Represents the state of the URL filter extension.
struct URLFilterState {
    let enabled: Bool
    let status: URLFilterRawStatus
    /// Whether a System-wide Protection configuration is installed.
    let isInstalled: Bool
    let lastDisconnectError: URLFilterError?
}

// MARK: - URLFilterConfigurationPresence

/// Detects whether a stored URL filter configuration exists from the
/// non-deprecated control-provider bundle identifier.
enum URLFilterConfigurationPresence {
    /// Whether the control provider identifier belongs to our extension.
    static func isPresent(controlProviderBundleIdentifier: String?) -> Bool {
        controlProviderBundleIdentifier == BuildConfig.AG_NETWORK_EXTENSION_BUNDLEID
    }
}
