// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

//
//  QuitPolicyTests.swift
//  AdguardMiniTests
//

import XCTest

/// Pins each quit reaction to its action.
final class QuitPolicyTests: XCTestCase {
    func testAsk_WithVisibleWindow_PresentsQuitAlert() {
        XCTAssertEqual(
            QuitPolicy.action(for: .ask, hasVisibleWindow: true),
            .presentQuitAlert
        )
    }

    func testAsk_WithoutVisibleWindow_PresentsQuitAlert() {
        XCTAssertEqual(
            QuitPolicy.action(for: .ask, hasVisibleWindow: false),
            .presentQuitAlert
        )
    }

    func testQuit_WithVisibleWindow_TerminatesApp() {
        XCTAssertEqual(
            QuitPolicy.action(for: .quit, hasVisibleWindow: true),
            .terminateApp
        )
    }

    func testQuit_WithoutVisibleWindow_TerminatesApp() {
        XCTAssertEqual(
            QuitPolicy.action(for: .quit, hasVisibleWindow: false),
            .terminateApp
        )
    }

    func testKeepRunning_WithVisibleWindow_KeepsAppRunning() {
        XCTAssertEqual(
            QuitPolicy.action(for: .keepRunning, hasVisibleWindow: true),
            .keepAppRunning
        )
    }

    func testKeepRunning_WithoutVisibleWindow_PresentsQuitAlert() {
        XCTAssertEqual(
            QuitPolicy.action(for: .keepRunning, hasVisibleWindow: false),
            .presentQuitAlert
        )
    }
}
