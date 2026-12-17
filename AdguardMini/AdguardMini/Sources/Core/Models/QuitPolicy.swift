// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

//
//  QuitPolicy.swift
//  AdguardMini
//

/// What a quit request must do.
enum QuitAction: Equatable {
    /// Show the quit confirmation alert.
    case presentQuitAlert
    /// Hide the windows and keep the app running.
    case keepAppRunning
    /// Terminate the app without an alert.
    case terminateApp
}

/// Decides what a quit request does.
enum QuitPolicy {
    /// Resolves a quit request into the action to run. A keep-running reaction
    /// asks when there is no window to hide.
    static func action(
        for reaction: QuitReaction,
        hasVisibleWindow: Bool
    ) -> QuitAction {
        switch reaction {
        case .ask:
            .presentQuitAlert
        case .quit:
            .terminateApp
        case .keepRunning:
            hasVisibleWindow ? .keepAppRunning : .presentQuitAlert
        }
    }
}
