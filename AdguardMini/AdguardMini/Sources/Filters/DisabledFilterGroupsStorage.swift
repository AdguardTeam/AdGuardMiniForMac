// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

//
//  DisabledFilterGroupsStorage.swift
//  AdguardMini
//

import Foundation

import AML

/// Persists the ids of the filter groups the user switched off.
///
/// `@unchecked Sendable`: the stored value is only touched through `lock`.
final class DisabledFilterGroupsStorage: @unchecked Sendable {
    private let lock = UnfairLock()
    private let userSettingsService: UserSettingsService

    /// - Parameter userSettingsService: Persistence for the group switches.
    init(_ userSettingsService: UserSettingsService) {
        self.userSettingsService = userSettingsService
    }

    /// Groups the user switched off.
    var disabledGroupIds: [Int] {
        locked(self.lock) {
            self.userSettingsService.disabledGroupIds
        }
    }

    /// Moves one group to the switched-on or switched-off state.
    /// - Parameters:
    ///   - groupId: Group to switch.
    ///   - enabled: Whether the group should be applied.
    func set(_ groupId: Int, enabled: Bool) {
        // Read and write under one lock, or a second switch drops the first one.
        locked(self.lock) {
            var ids = Set(self.userSettingsService.disabledGroupIds)
            if enabled {
                ids.remove(groupId)
            } else {
                ids.insert(groupId)
            }
            self.userSettingsService.disabledGroupIds = ids.sorted()
        }
    }
}
