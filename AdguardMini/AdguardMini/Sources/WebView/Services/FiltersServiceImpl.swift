// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

//
//  FiltersServiceImpl.swift
//  AdguardMini
//

import Foundation
import ProtoSchema
import AML
import FLM

extension FiltersServiceImpl:
    FiltersSupervisorDependent {}

/// Filters service bridge.
///
/// `@unchecked Sendable` because the injected services are assigned once
/// during DI setup and only read afterwards.
final class FiltersServiceImpl: FiltersService.ServiceType, @unchecked Sendable {
    var filtersSupervisor: FiltersSupervisor!

    override init() {
        super.init()
        self.setupServices()
    }

    func updateFilters(_ message: FiltersUpdate, _ promise: sending @escaping (OptionalError) -> Void) {
        self.applyFilterUpdate(promise) {
            await self.filtersSupervisor.setFilters(message.ids.map(Int.init), enabled: message.isEnabled)
        }
    }

    func updateFiltersGroup(_ message: FilterGroupUpdate, _ promise: sending @escaping (OptionalError) -> Void) {
        self.applyFilterUpdate(promise) {
            try await self.filtersSupervisor.setFilterGroup(Int(message.groupID), enabled: message.isEnabled)
        }
    }

    /// Runs one filter state RPC and resolves the caller's promise with its outcome.
    /// - Parameters:
    ///   - promise: Reply of the bridge request.
    ///   - update: RPC to run; a thrown error is reported to the UI.
    private func applyFilterUpdate(
        _ promise: sending @escaping (OptionalError) -> Void,
        _ update: @escaping @Sendable () async throws -> Void
    ) {
        Task {
            do {
                try await update()
                promise(OptionalError(hasError: false))
            } catch {
                let message = "Failed to apply filter state: \(error)"
                LogError(message)
                promise(OptionalError(hasError: true, message: message))
            }
        }
    }

    func getFiltersMetadata(_ message: EmptyValue, _ promise: sending @escaping (Filters) -> Void) {
        Task {
            let filters = await self.filtersSupervisor.getStoredFilterMetadataWithRulesCount()
            var customFilters: [Filter] = []
            var basicFilters: [Filter] = []
            filters.forEach { filter in
                if filter.meta.filterId == self.filtersSupervisor.filtersSpecialIds.userRulesId {
                    return
                }
                let toAppend = filter.meta.toFilterProto(rulesCount: filter.count)
                if filter.meta.isCustom {
                    customFilters.append(toAppend)
                } else {
                    basicFilters.append(toAppend)
                }
            }
            promise(
                Filters(
                    filters: basicFilters,
                    customFilters: customFilters
                )
            )
        }
    }

    func getEnabledFiltersIds(_ message: EmptyValue, _ promise: sending @escaping (FiltersEnabledIds) -> Void) {
        Task {
            var ids = await self.filtersSupervisor.getEnabledFilterIds()
            var data = FiltersEnabledIds()
            ids = ids.filter { id in
                id != self.filtersSupervisor.filtersSpecialIds.userRulesId
            }
            data.ids = ids.map(Int32.init)
            promise(data)
        }
    }

    func checkCustomFilter(_ message: Path, _ promise: sending @escaping (FilterOrError) -> Void) {
        enum Internal {
            // Write-once shared formatter, read-only after construction.
            nonisolated(unsafe) static let dateFormatter = ISO8601DateFormatter()
        }

        Task {
            var filter = FilterOrError()
            // Compromised page cannot probe arbitrary files (mirrors
            // `UserRulesServiceImpl.importUserRules` + `showInFinder`).
            if let confinementPath = PathConfiner.confinementPath(for: message.path) {
                guard PathConfiner.isConfinable(
                    confinementPath,
                    granted: PathGrantStore.shared,
                    containerRoots: PathConfiner.containerRoots(appGroupIdentifier: BuildConfig.AG_APP_ID)
                ) else {
                    LogError("checkCustomFilter rejected: path not confined")
                    filter.error = true
                    promise(filter)
                    return
                }
            }
            guard let meta = await self.filtersSupervisor.fetchFilterMetadata(from: message.path) else {
                LogError("Failed to check custom filter")
                filter.error = true
                promise(filter)
                return
            }

            let timeUpdated = Internal.dateFormatter.date(from: meta.timeUpdated)?.timeIntervalSince1970 ?? 0

            filter.filter = Filter(
                id: 0,
                groupID: Int32(self.filtersSupervisor.filtersSpecialIds.customGroupId),
                enabled: false,
                timeUpdated: Int64(timeUpdated),
                title: meta.name,
                description_p: meta.summary,
                version: meta.version,
                homepage: meta.homepage,
                rulesCount: Int32(meta.rulesCount),
                languages: [],
                trusted: false
            )
            promise(filter)
        }
    }

    func confirmAddCustomFilter(_ message: CustomFilterToAdd, _ promise: sending @escaping (OptionalError) -> Void) {
        Task {
            do {
                try await self.filtersSupervisor.installCustomFilter(
                    from: message.url,
                    isTrusted: message.trusted,
                    title: message.title,
                    description: nil
                )
                promise(OptionalError(hasError: false))
            } catch {
                let message = "Failed to add custom filter \(error)"
                promise(OptionalError(hasError: true, message: message))
                LogError(message)
            }
        }
    }

    func deleteCustomFilters(_ message: CustomFiltersToDelete, _ promise: sending @escaping (OptionalError) -> Void) {
        Task {
            do {
                try await self.filtersSupervisor.removeCustomFilters(message.filtersIds.map(Int.init))
                promise(OptionalError(hasError: false))
            } catch {
                let message = "Failed to delete custom filter \(error)"
                promise(OptionalError(hasError: true, message: message))
                LogError(message)
            }
        }
    }

    func getFiltersIndex(_ message: EmptyValue, _ promise: sending @escaping (ProtoSchema.FiltersIndex) -> Void) {
        Task {
            let index = await self.filtersSupervisor.getFiltersIndex()
            promise(index.toProto())
        }
    }

    func updateCustomFilter(
        _ message: CustomFilterUpdateRequest,
        _ promise: sending @escaping (OptionalError) -> Void
    ) {
        Task {
            await self.filtersSupervisor.updateCustomFilterMetadata(
                Int(message.filterID),
                title: message.title,
                trusted: message.isTrusted
            )
            promise(OptionalError(hasError: false))
        }
    }

    func requestFiltersUpdate(_ message: EmptyValue, _ promise: @escaping (EmptyValue) -> Void) {
        self.filtersSupervisor.filtersForceUpdate()
        promise(EmptyValue())
    }

    func getFiltersGroupedByExtensions(_ message: EmptyValue,
                                       _ promise: sending @escaping (FiltersGroupedByExtensions) -> Void) {
        Task {
            var filters = await self.filtersSupervisor.getActiveRulesInfo()
            let groupState = FilterGroupState(disabledGroupIds: self.filtersSupervisor.disabledGroupIds)
            filters = groupState.active(
                filters,
                userRulesId: self.filtersSupervisor.filtersSpecialIds.userRulesId
            )
            let res = self.groupFilters(filters: filters)

            var data = FiltersGroupedByExtensions()
            data.general = (res[SafariBlockerType.general] ?? []).map(Int32.init)
            data.privacy = (res[SafariBlockerType.privacy] ?? []).map(Int32.init)
            data.social = (res[SafariBlockerType.socialWidgetsAndAnnoyances] ?? []).map(Int32.init)
            data.security = (res[SafariBlockerType.security] ?? []).map(Int32.init)
            data.other = (res[SafariBlockerType.other] ?? []).map(Int32.init)
            data.custom = (res[SafariBlockerType.custom] ?? []).map(Int32.init)

            promise(data)
        }
    }

    /// Groups filters by Safari blocker type based on their groupId
    private func groupFilters(filters: [ActiveFilterInfo]) -> [SafariBlockerType: [Int]] {
        var result: [SafariBlockerType: [Int]] = [:]

        var filtersGroupedByGroup: [Int: [Int]] = [:]

        for filter in filters {
            filtersGroupedByGroup[filter.groupId, default: []].append(filter.filterId)
        }

        for blocker in SafariBlockerType.allCases {
            var names: [Int] = []
            blocker.filtersGroups.forEach { filterGroup in
                names.append(contentsOf: filtersGroupedByGroup[filterGroup.id] ?? [])
            }
            result[blocker] = names
        }
        return result
    }
}
