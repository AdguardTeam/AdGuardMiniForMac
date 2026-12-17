// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

//
//  MailExtension.swift
//  BlockerMail
//

import AML
import MailKit

/// Mail extension entry point. Configures shared logger and provides
/// the content blocker handler.
///
/// The members are `nonisolated` because MailKit creates the principal object
/// and requests the blocker on an XPC queue, while `MEExtension` is declared
/// `NS_SWIFT_UI_ACTOR` and otherwise infers main-actor isolation.
final class MailExtension: NSObject, MEExtension {
    override nonisolated init() {
        super.init()
        LogConfig.setupSharedLogger(for: .mailBlocker)
    }

    nonisolated func handlerForContentBlocker() -> MEContentBlocker {
        ContentBlocker.shared
    }
}
