// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

//
//  FilterGroupStateTests.swift
//  AdguardMiniTests
//

import XCTest

final class FilterGroupStateTests: XCTestCase {
    func testGroupStaysEnabledUntilSwitchedOff() {
        let state = FilterGroupState(disabledGroupIds: [2])

        XCTAssertTrue(state.isGroupEnabled(1))
        XCTAssertFalse(state.isGroupEnabled(2))
    }
}
