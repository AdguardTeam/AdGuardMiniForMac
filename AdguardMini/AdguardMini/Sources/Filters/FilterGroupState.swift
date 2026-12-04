// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

//
//  FilterGroupState.swift
//  AdguardMini
//

import Foundation

import FLM

/// Reads the ids of the groups the user switched off.
protocol DisabledFilterGroupsProviding {
    /// Groups the user switched off.
    var disabledGroupIds: [Int] { get }
}

/// Group switch state.
///
/// Switching a group off leaves the selection of its filters untouched: the
/// filters stay enabled in FLM, so the user keeps their choice and the UI can
/// show it, but they are left out of filtering until the group is on again.
struct FilterGroupState: Sendable {
    private let disabledGroupIds: Set<Int>

    init(disabledGroupIds: [Int]) {
        self.disabledGroupIds = Set(disabledGroupIds)
    }

    /// Whether filters of the group are applied.
    func isGroupEnabled(_ groupId: Int) -> Bool {
        !self.disabledGroupIds.contains(groupId)
    }

    /// Keeps filters of switched-on groups. User rules are not group-scoped,
    /// so they survive any group switch.
    /// - Parameters:
    ///   - filters: Filters from the filter-list manager.
    ///   - userRulesId: Id of the user-rules pseudo-filter.
    func active(_ filters: [ActiveFilterInfo], userRulesId: Int) -> [ActiveFilterInfo] {
        filters.filter { $0.filterId == userRulesId || self.isGroupEnabled($0.groupId) }
    }
}
