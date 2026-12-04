// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

//
//  Filters+Utils.swift
//  ProtoSchema
//

import Foundation
import BaseProtoSchema

extension Filters {
    public init(filters: [Filter] = [], customFilters: [Filter] = []) {
        self.init()
        self.filters = filters
        self.customFilters = customFilters
    }
}
