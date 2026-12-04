// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

//
//  FLMMailRulesSourceTests.swift
//  AdguardMiniTests
//

import FLM
import XCTest

/// Verifies the Mail rules gate: the mail filter yields nothing while its
/// group is switched off, whatever its own selection says.
final class FLMMailRulesSourceTests: XCTestCase {
    /// Locally assigned filter catalog.
    private final class FakeFilterList: MailFilterListLookup {
        var groupsByFilterId: [Int: Int] = [:]
        var enabledFilterIds: Set<Int> = []

        func groupId(of filterId: Int) -> Int? {
            self.groupsByFilterId[filterId]
        }

        func isFilterEnabled(_ filterId: Int) -> Bool {
            self.enabledFilterIds.contains(filterId)
        }

        func getRules(for filterId: Int) -> [FilterRule] {
            [FilterRule(ruleText: "rule-\(filterId)", isEnabled: true)]
        }

        func getUserRules() -> [FilterRule] {
            []
        }

        func isUserRulesEnabled() -> Bool {
            true
        }
    }

    private final class FakeSettings: DisabledFilterGroupsProviding {
        var disabledGroupIds: [Int] = []
    }

    private let privacyGroupId = FiltersDefinedGroup.privacy.id
    private let mailFilterId = AdGuardAdditionalFilterId.mailTrackingProtection

    func testEnabledFilterOfSwitchedOnGroupIsEnabled() {
        let filterList = FakeFilterList()
        filterList.groupsByFilterId = [self.mailFilterId: self.privacyGroupId]
        filterList.enabledFilterIds = [self.mailFilterId]
        let settings = FakeSettings()
        let source = FLMMailRulesSource(filterList, userSettings: settings)

        XCTAssertTrue(source.isFilterEnabled(self.mailFilterId))
    }

    func testEnabledFilterOfSwitchedOffGroupIsNotEnabled() {
        let filterList = FakeFilterList()
        filterList.groupsByFilterId = [self.mailFilterId: self.privacyGroupId]
        filterList.enabledFilterIds = [self.mailFilterId]
        let settings = FakeSettings()
        settings.disabledGroupIds = [self.privacyGroupId]
        let source = FLMMailRulesSource(filterList, userSettings: settings)

        XCTAssertFalse(source.isFilterEnabled(self.mailFilterId))
    }

    func testUnknownFilterIsNotEnabled() {
        let filterList = FakeFilterList()
        filterList.enabledFilterIds = [self.mailFilterId]
        let source = FLMMailRulesSource(filterList, userSettings: FakeSettings())

        XCTAssertFalse(source.isFilterEnabled(self.mailFilterId))
    }
}
