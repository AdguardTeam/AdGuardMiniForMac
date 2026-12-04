// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

//
//  AppStoreRateUs.swift
//  AdguardMini
//

import Foundation
import StoreKit
import SwiftUI
import AML

// MARK: - AppStoreRateUs

protocol AppStoreRateUs {
    /// Notifies the rate-us controller that a rate-us surface was opened.
    ///
    /// The review prompt is shown only after a debounce delay and only if the
    /// `isWindowVisible` closure still reports the surface as on screen and the
    /// app as active.
    /// - Parameter isWindowVisible: A main-actor closure returning `true` when the
    ///   surface is still on screen and the app is in the foreground.
    func onWindowOpened(isWindowVisible: @escaping @MainActor () -> Bool)
}

// MARK: - RateUsPromptPresenting

/// Presents the App Store review prompt.
@MainActor
protocol RateUsPromptPresenting {
    func requestReview()
}

// MARK: - ReviewRequester

/// Shows the App Store review prompt.
///
/// `@MainActor` because every step touches AppKit: the prompt is presented in
/// a window's view controller. The class itself is stateless.
@MainActor
final class ReviewRequester: RateUsPromptPresenting {
    /// `nonisolated` so a nonisolated initializer can use it as a default argument.
    nonisolated static let shared = ReviewRequester()

    func requestReview() {
        guard let window = NSApplication.shared.keyWindow
            ?? NSApplication.shared.mainWindow
            ?? NSApplication.shared.windows.first(where: \.isVisible) else {
            LogWarn("Review request skipped: no window to present in")
            return
        }

        let vc = self.ensureContentViewController(for: window)
        LogInfo("Requesting App Store review")
        AppStore.requestReview(in: vc)
    }

    private func ensureContentViewController(for window: NSWindow) -> NSViewController {
        if let existing = window.contentViewController {
            LogDebug("Using existing window.contentViewController: \(type(of: existing)).")
            return existing
        }

        let wrapper = NSViewController()
        wrapper.view = window.contentView ?? NSView()

        window.contentViewController = wrapper
        LogInfo("Installed wrapper NSViewController as window.contentViewController")
        return wrapper
    }
}

// MARK: - AppStoreRateUsImpl

/// `@unchecked Sendable` because `debounceTask` is touched only from the
/// main-actor visibility callback that drives the rate-us request.
final class AppStoreRateUsImpl: AppStoreRateUs, @unchecked Sendable {
    /// Delay between a rate-us surface opening and the prompt, in seconds.
    static let defaultDebounceDelay: TimeInterval = 3

    private let appMetadata: AppMetadata
    private let presenter: any RateUsPromptPresenting
    private let debounceDelay: TimeInterval
    private let stageInterval: (RateUsStage) -> TimeInterval
    private var debounceTask: Task<Void, Never>?

    /// Creates a new rate-us controller.
    /// - Parameters:
    ///   - appMetadata: Provides the current rate-us stage and the last no-crashes date.
    ///   - presenter: Presents the App Store review prompt.
    ///   - debounceDelay: Delay in seconds between a surface opening and the prompt.
    ///   - stageInterval: Required interval in seconds for a stage; defaults to the configured one.
    init(
        appMetadata: AppMetadata,
        presenter: any RateUsPromptPresenting = ReviewRequester.shared,
        debounceDelay: TimeInterval = AppStoreRateUsImpl.defaultDebounceDelay,
        stageInterval: @escaping (RateUsStage) -> TimeInterval = \.interval
    ) {
        self.appMetadata = appMetadata
        self.presenter = presenter
        self.debounceDelay = debounceDelay
        self.stageInterval = stageInterval
    }

    func onWindowOpened(isWindowVisible: @escaping @MainActor () -> Bool) {
        guard self.canShowRateUs() else {
            return
        }

        self.debounceTask?.cancel()
        self.debounceTask = Task { @MainActor in
            try? await Task.sleep(seconds: self.debounceDelay)

            guard !Task.isCancelled else {
                LogDebug("Rate us request cancelled by debouncer")
                return
            }

            guard isWindowVisible() else {
                LogDebug("Rate us request skipped: window is not visible or app is not active")
                return
            }

            self.callRateUs()
            self.advanceToNextStage()
        }
    }

    private func canShowRateUs() -> Bool {
        guard let noCrashesDate = self.appMetadata.rateUsNoCrashesDate else {
            LogDebug("Rate us check skipped: missing noCrashesDate")
            return false
        }

        let currentStage = self.appMetadata.rateUsStage
        let elapsed = Date.now.timeIntervalSince(noCrashesDate)
        let requiredInterval = self.stageInterval(currentStage)

        let canShow = elapsed >= requiredInterval

        if canShow {
            LogInfo("Rate us conditions met: stage=\(currentStage), elapsed=\(elapsed.fullHours)h")
        } else {
            LogDebug("Rate us conditions not met: stage=\(currentStage), elapsed=\(elapsed.fullHours)h, required=\(requiredInterval.fullHours)h")
        }

        return canShow
    }

    private func advanceToNextStage() {
        let currentStage = self.appMetadata.rateUsStage
        self.appMetadata.rateUsStage = currentStage.next
        self.appMetadata.rateUsNoCrashesDate = .now
        LogInfo("Rate us stage advanced: \(currentStage) → \(currentStage.next)")
    }

    @MainActor
    private func callRateUs() {
        LogInfo("Call rate us")
        self.presenter.requestReview()
    }
}

private extension TimeInterval {
    var fullHours: Int {
        Int(self / 1.hour)
    }
}
