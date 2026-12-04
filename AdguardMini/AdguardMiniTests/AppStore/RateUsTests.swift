// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

//
//  RateUsTests.swift
//  AdguardMiniTests
//

import XCTest
import Foundation

/// Pins the rate-us decision: stage intervals and cycling, the default delay,
/// the marker and interval gates, the surface-visibility check, and the single
/// prompt per debounce window.
@MainActor
final class RateUsTests: XCTestCase {
    /// Long enough for a scheduled prompt, short enough to fail a regression
    /// instead of waiting for the XCTest timeout.
    private static let waitDeadlineSeconds: TimeInterval = 5

    /// Bounded wait that proves a prompt was not requested.
    private static let negativeWaitSeconds: TimeInterval = 1

    // MARK: - Doubles

    /// Metadata double holding the rate-us state the controller reads.
    /// `@unchecked Sendable` because one test drives it single-threaded.
    private final class FakeAppMetadata: AppMetadata, @unchecked Sendable {
        var firstStartDate: Date?
        var wasMigratedFromLegacyApp = false
        var didAttemptLegacyMigration = false
        var rateUsNoCrashesDate: Date?
        var rateUsStage: RateUsStage = .first
    }

    /// Records each prompt request and fulfils its expectation every time, so a second prompt over-fulfils it.
    @MainActor
    private final class FakeRateUsPresenter: RateUsPromptPresenting {
        private let expectation: XCTestExpectation

        private(set) var promptCount = 0

        /// Creates a presenter that fulfils `expectation` when a prompt is requested.
        init(expectation: XCTestExpectation) {
            self.expectation = expectation
            self.expectation.assertForOverFulfill = true
        }

        func requestReview() {
            self.promptCount += 1
            self.expectation.fulfill()
        }
    }

    // MARK: - Helpers

    /// Builds the controller under test with an injected presenter and delay.
    /// The injected interval keeps the decision independent of the machine's `devConfig.json`.
    private func makeSubject(
        metadata: AppMetadata,
        presenter: any RateUsPromptPresenting,
        debounceDelay: TimeInterval = 0,
        stageInterval: @escaping (RateUsStage) -> TimeInterval = { $0.defaultInterval }
    ) -> AppStoreRateUsImpl {
        AppStoreRateUsImpl(
            appMetadata: metadata,
            presenter: presenter,
            debounceDelay: debounceDelay,
            stageInterval: stageInterval
        )
    }

    // MARK: - Intervals

    /// The compiled-in intervals are 5, 40 and 210 days and read no override.
    func testDefaultIntervalsAreFiveFortyAndTwoHundredTenDays() {
        XCTAssertEqual(RateUsStage.first.defaultInterval, 5 * 86_400)
        XCTAssertEqual(RateUsStage.second.defaultInterval, 40 * 86_400)
        XCTAssertEqual(RateUsStage.third.defaultInterval, 210 * 86_400)
    }

    /// The stage cycle stays first to second to third and back to first.
    func testNextStageCyclesFirstSecondThirdFirst() {
        XCTAssertEqual(RateUsStage.first.next, .second)
        XCTAssertEqual(RateUsStage.second.next, .third)
        XCTAssertEqual(RateUsStage.third.next, .first)
    }

    /// The default delay between a surface opening and the prompt is three seconds.
    func testDefaultDebounceDelayIsThreeSeconds() {
        XCTAssertEqual(AppStoreRateUsImpl.defaultDebounceDelay, 3)
    }

    // MARK: - Gates

    /// A missing no-crash marker suppresses the prompt and leaves the state untouched.
    func testMissingMarkerSuppressesPrompt() async {
        let metadata = FakeAppMetadata()
        let expectation = XCTestExpectation(description: "No prompt without a marker")
        expectation.isInverted = true
        let presenter = FakeRateUsPresenter(expectation: expectation)
        let subject = self.makeSubject(metadata: metadata, presenter: presenter)

        subject.onWindowOpened { true }

        await self.fulfillment(of: [expectation], timeout: Self.negativeWaitSeconds)

        XCTAssertEqual(presenter.promptCount, 0)
        XCTAssertEqual(metadata.rateUsStage, .first)
        XCTAssertNil(metadata.rateUsNoCrashesDate)
    }

    /// A marker written just now suppresses the prompt and leaves the state untouched.
    func testRecentMarkerSuppressesPrompt() async {
        let metadata = FakeAppMetadata()
        let marker = Date.now
        metadata.rateUsNoCrashesDate = marker
        let expectation = XCTestExpectation(description: "No prompt before the interval elapses")
        expectation.isInverted = true
        let presenter = FakeRateUsPresenter(expectation: expectation)
        let subject = self.makeSubject(metadata: metadata, presenter: presenter)

        subject.onWindowOpened { true }

        await self.fulfillment(of: [expectation], timeout: Self.negativeWaitSeconds)

        XCTAssertEqual(presenter.promptCount, 0)
        XCTAssertEqual(metadata.rateUsStage, .first)
        XCTAssertEqual(metadata.rateUsNoCrashesDate, marker)
    }

    /// A surface hidden during the delay suppresses the prompt and leaves the state untouched.
    func testHiddenSurfaceSuppressesPrompt() async {
        let metadata = FakeAppMetadata()
        let marker = Date(timeIntervalSinceNow: -10 * 365 * 86_400)
        metadata.rateUsNoCrashesDate = marker
        let expectation = XCTestExpectation(description: "No prompt while the surface is hidden")
        expectation.isInverted = true
        let presenter = FakeRateUsPresenter(expectation: expectation)
        let subject = self.makeSubject(metadata: metadata, presenter: presenter)

        subject.onWindowOpened { false }

        await self.fulfillment(of: [expectation], timeout: Self.negativeWaitSeconds)

        XCTAssertEqual(presenter.promptCount, 0)
        XCTAssertEqual(metadata.rateUsStage, .first)
        XCTAssertEqual(metadata.rateUsNoCrashesDate, marker)
    }

    // MARK: - Prompt

    /// An elapsed interval with a visible surface prompts once and advances the state.
    func testElapsedIntervalPromptsOnceAndAdvancesState() async throws {
        let metadata = FakeAppMetadata()
        metadata.rateUsNoCrashesDate = Date(timeIntervalSinceNow: -10 * 365 * 86_400)
        let expectation = XCTestExpectation(description: "The prompt is requested")
        let presenter = FakeRateUsPresenter(expectation: expectation)
        let subject = self.makeSubject(metadata: metadata, presenter: presenter)

        subject.onWindowOpened { true }

        await self.fulfillment(of: [expectation], timeout: Self.waitDeadlineSeconds)

        XCTAssertEqual(presenter.promptCount, 1)
        XCTAssertEqual(metadata.rateUsStage, .second)
        let marker = try XCTUnwrap(metadata.rateUsNoCrashesDate)
        XCTAssertLessThan(abs(marker.timeIntervalSinceNow), 60)
    }

    /// An immediate second trigger after a prompt does not prompt again.
    func testImmediateSecondTriggerDoesNotPromptTwice() async {
        let metadata = FakeAppMetadata()
        metadata.rateUsNoCrashesDate = Date(timeIntervalSinceNow: -10 * 365 * 86_400)
        let expectation = XCTestExpectation(description: "The first trigger prompts")
        let presenter = FakeRateUsPresenter(expectation: expectation)
        let subject = self.makeSubject(metadata: metadata, presenter: presenter)

        subject.onWindowOpened { true }
        await self.fulfillment(of: [expectation], timeout: Self.waitDeadlineSeconds)

        let settle = XCTestExpectation(description: "The settle window after the second trigger elapses")
        settle.isInverted = true

        subject.onWindowOpened { true }
        // Settle wait, not a fulfilment proof: a second prompt over-fulfils the presenter expectation.
        await self.fulfillment(of: [settle], timeout: Self.negativeWaitSeconds)

        XCTAssertEqual(presenter.promptCount, 1)
        XCTAssertEqual(metadata.rateUsStage, .second)
    }

    /// Two triggers inside one debounce window prompt exactly once, and the
    /// superseded task stays silent for the rest of the window.
    func testTwoTriggersInOneDebounceWindowPromptOnce() async {
        let metadata = FakeAppMetadata()
        metadata.rateUsNoCrashesDate = Date(timeIntervalSinceNow: -10 * 365 * 86_400)
        let expectation = XCTestExpectation(description: "The debounced prompt is requested")
        let presenter = FakeRateUsPresenter(expectation: expectation)
        let debounceDelay: TimeInterval = 0.05
        let subject = self.makeSubject(
            metadata: metadata,
            presenter: presenter,
            debounceDelay: debounceDelay
        )

        subject.onWindowOpened { true }
        subject.onWindowOpened { true }

        await self.fulfillment(of: [expectation], timeout: Self.waitDeadlineSeconds)

        XCTAssertEqual(presenter.promptCount, 1)

        // Outlives the window so a superseded task that ignored cancellation cannot prompt silently.
        try? await Task.sleep(seconds: debounceDelay + 0.15)
        XCTAssertEqual(presenter.promptCount, 1)
    }
}
