// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

//
//  MailRuleProvider.swift
//  AdguardMini
//

import Foundation
import FLM

protocol MailRuleProvider {
    func mailFilterRules() async -> [String]
    func enabledUserRules() async -> [String]
}

/// Filter data the Mail ruleset is built from.
protocol MailRulesProviding {
    func isFilterEnabled(_ filterId: Int) -> Bool
    func isUserRulesEnabled() -> Bool
    func getRules(for filterId: Int) -> [FilterRule]
    func getUserRules() -> [FilterRule]
}

/// The filter-list manager surface the Mail rules source reads.
protocol MailFilterListLookup: MailRulesProviding {
    /// Group a stored filter belongs to; `nil` when the filter is unknown.
    func groupId(of filterId: Int) -> Int?
}

/// Adapts the filter-list manager to the lookup the Mail rules source reads.
struct MailFilterList: MailFilterListLookup {
    private let manager: FLMProtocol

    init(_ manager: FLMProtocol) {
        self.manager = manager
    }

    func groupId(of filterId: Int) -> Int? {
        self.manager.getFilter(filterId)?.groupId
    }

    func isFilterEnabled(_ filterId: Int) -> Bool {
        self.manager.isFilterEnabled(filterId)
    }

    func getRules(for filterId: Int) -> [FilterRule] {
        self.manager.getRules(for: filterId)
    }

    func getUserRules() -> [FilterRule] {
        self.manager.getUserRules()
    }

    func isUserRulesEnabled() -> Bool {
        self.manager.isUserRulesEnabled()
    }
}

/// Adapts the filter-list manager to the narrow Mail rules source.
struct FLMMailRulesSource: MailRulesProviding {
    private let filterListManager: MailFilterListLookup

    /// Group switches, read from `UserDefaults` through the stateless, thread-safe settings manager.
    private let userSettings: DisabledFilterGroupsProviding

    init(_ filterListManager: MailFilterListLookup, userSettings: DisabledFilterGroupsProviding) {
        self.filterListManager = filterListManager
        self.userSettings = userSettings
    }

    func isFilterEnabled(_ filterId: Int) -> Bool {
        // A selected filter of a switched-off group is not applied.
        let groupState = FilterGroupState(disabledGroupIds: self.userSettings.disabledGroupIds)
        guard let groupId = self.filterListManager.groupId(of: filterId),
              groupState.isGroupEnabled(groupId)
        else {
            return false
        }
        return self.filterListManager.isFilterEnabled(filterId)
    }

    func isUserRulesEnabled() -> Bool {
        self.filterListManager.isUserRulesEnabled()
    }

    func getRules(for filterId: Int) -> [FilterRule] {
        self.filterListManager.getRules(for: filterId)
    }

    func getUserRules() -> [FilterRule] {
        self.filterListManager.getUserRules()
    }
}

final class MailRuleProviderImpl: MailRuleProvider {
    private let filterListManager: MailRulesProviding

    init(filterListManager: MailRulesProviding) {
        self.filterListManager = filterListManager
    }

    // `@concurrent` so the blocking FLM read stays off the caller's actor.
    @concurrent
    func mailFilterRules() async -> [String] {
        let filterId = AdGuardAdditionalFilterId.mailTrackingProtection
        // A disabled filter must yield no rules, or Mail keeps blocking with the stale ruleset.
        guard self.filterListManager.isFilterEnabled(filterId) else {
            return []
        }
        let rules = self.filterListManager.getRules(for: filterId)
        return rules.map(\.ruleText)
    }

    // `@concurrent` so the blocking FLM read stays off the caller's actor.
    @concurrent
    func enabledUserRules() async -> [String] {
        // The list-wide switch turns every rule off, including the individually enabled ones.
        guard self.filterListManager.isUserRulesEnabled() else {
            return []
        }
        let rules = self.filterListManager.getUserRules()
        return rules.filter { $0.isEnabled }.map(\.ruleText)
    }
}
