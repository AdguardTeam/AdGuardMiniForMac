// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

//
//  RateUsStage.swift
//  AdguardMini
//

import Foundation
import AML

enum RateUsStage: Int {
    case first
    case second
    case third

    /// Interval used when `devConfig.json` carries no override, by stage.
    var defaultInterval: TimeInterval {
        switch self {
        case .first:  5.days
        case .second: 40.days
        case .third:  210.days
        }
    }

    /// Interval actually applied; the debug override wins when present.
    var interval: TimeInterval {
        switch self {
        case .first:
            self.getDevConfigVal(forKey: .rateUsFirstDuration, or: self.defaultInterval)
        case .second:
            self.getDevConfigVal(forKey: .rateUsSecondDuration, or: self.defaultInterval)
        case .third:
            self.getDevConfigVal(forKey: .rateUsThirdDuration, or: self.defaultInterval)
        }
    }

    var next: RateUsStage {
        switch self {
        case .first:  .second
        case .second: .third
        case .third:  .first
        }
    }

    private func getDevConfigVal(
        forKey key: DeveloperConfigUtils.Property,
        or defaultValue: TimeInterval
    ) -> TimeInterval {
        if let seconds = DeveloperConfigUtils[key] as? Int {
            return TimeInterval(seconds)
        }
        return defaultValue
    }
}
