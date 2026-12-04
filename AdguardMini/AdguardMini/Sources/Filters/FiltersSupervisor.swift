// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

//
//  FiltersSupervisor.swift
//  AdguardMini
//

import Foundation

import AML
import FLM

// MARK: - Constants

private enum Constants {
    static let baseFilterId = 2
}

// MARK: - FiltersSupervisorError

enum FiltersSupervisorError: Error {
    case cantInstallFilter
    case cantRemoveCustomFilter
    case unsupportedFilterGroup(Int)
}

// MARK: - FLM API

enum FlmApi {
    // MARK: - ReadOnly

    protocol ReadOnly {
        func getAllFilters() async -> [FilterInfo]

        /// Returns stored filter metadata paired with the downloaded rules
        /// count. Filters whose rules were not downloaded yet are still
        /// returned, with a count of 0.
        func getStoredFilterMetadataWithRulesCount() async -> [(meta: FilterInfo, count: Int)]
        func getEnabledFilters() async -> [FilterInfo]
        func getEnabledFilterIds() async -> [Int]
        func getActiveRulesInfo() async -> [ActiveFilterInfo]
        func getGroups() async -> [FilterGroup]
        func getTags() async -> [FilterTag]
        func getRules(for filterId: Int) async -> [FilterRule]
    }

    protocol Interact {
        func setFilters(_ filterIds: [Int], enabled: Bool) async
        func updateCustomFilterMetadata(_ filterId: Int, title: String, trusted: Bool) async
        func removeCustomFilters(_ filterIds: [Int]) async throws
        func installCustomFilter(
            from url: String,
            isTrusted: Bool,
            title: String?,
            description: String?
        ) async throws
        func installCustomFilter(_ filter: CustomFilterDTO) async -> Int
        func fetchFilterMetadata(from url: String) async -> FilterMetadata?
    }

    // MARK: - UserRules

    protocol UserRules {
        func isUserRulesEnabled() async -> Bool
        func getUserRules() async -> [FilterRule]
        func saveUserRules(_ rules: [FilterRule]) async
        func saveUserRules(_ rules: String) async
        func addUserRule(_ newRuleText: String) async -> Bool
        func removeUserRules(_ option: UserRulesRemoveOption) async -> Bool
        func removeUserRules() async

        // Custom

        func getEnabledUserRules() async -> [String]
        func getUserRulesAsString() async -> String
    }

    // MARK: - Transactions

    protocol Transactions {
        func beginTransaction() -> Bool
        func commitTransaction() -> Bool
        func rollbackTransaction() -> Bool
    }

    // MARK: - Update

    protocol Update {
        func filtersForceUpdate()
    }

    // MARK: - Common protocol

    typealias All = ReadOnly & Interact & UserRules & Transactions & Update
}

// MARK: - FiltersSupervisor

/// `Sendable` because the implementation holds only immutable collaborators
/// and its restart state is touched through the service lifecycle.
protocol FiltersSupervisor: RestartableService, FlmApi.All, Sendable, DisabledFilterGroupsProviding {
    var filtersSpecialIds: FLMConstants { get }

    func getFiltersIndex() async -> FiltersIndex

    /// Switches a whole group on or off, keeping the selection of its filters.
    /// - Throws: `FiltersSupervisorError.unsupportedFilterGroup` when the group
    ///   is unknown.
    func setFilterGroup(_ groupId: Int, enabled: Bool) async throws

    func removeFilters() async

    func reset() async
}

// MARK: - FiltersSupervisorImpl

/// `@unchecked Sendable` because `start`/`stop` are serialized by the
/// `ServiceSupervisor` actor and the collaborators are immutable.
final class FiltersSupervisorImpl: RestartableServiceBase, @unchecked Sendable {
    private let safariFiltersStorage: SafariFiltersStorage
    private let safariFiltersUpdater: SafariFiltersUpdater
    private let mailFiltersUpdater: MailFiltersUpdater
    private let filtersUpdateService: FiltersUpdateService
    private let filtersManager: FLMProtocol
    private let userSettingsService: UserSettingsService
    private let eventBus: EventBus
    private let disabledGroupsStorage: DisabledFilterGroupsStorage

    /// Lock that serializes all access to `isFiltersUpdateInProgress`.
    private let lock = UnfairLock()

    /// Tracks whether any FLM update is currently running.
    /// Used to skip redundant update requests
    private var isFiltersUpdateInProgress = false

    var filtersSpecialIds: FLMConstants

    init(
        safariFiltersStorage: SafariFiltersStorage,
        safariFiltersUpdater: SafariFiltersUpdater,
        filtersUpdateService: FiltersUpdateService,
        filtersManager: FLMProtocol,
        userSettingsService: UserSettingsService,
        eventBus: EventBus,
        mailFiltersUpdater: MailFiltersUpdater
    ) {
        self.safariFiltersStorage = safariFiltersStorage
        self.safariFiltersUpdater = safariFiltersUpdater
        self.filtersUpdateService = filtersUpdateService
        self.filtersManager = filtersManager
        self.userSettingsService = userSettingsService
        self.eventBus = eventBus
        self.mailFiltersUpdater = mailFiltersUpdater
        self.disabledGroupsStorage = DisabledFilterGroupsStorage(userSettingsService)

        self.filtersSpecialIds = filtersManager.constants

        super.init()

        self.filtersManager.delegate = self

        self.setupInitialFilters()
    }

    override func start() {
        super.start()

        Task {
            if await !self.safariFiltersStorage.isAllRulesExists {
                self.safariFiltersUpdater.updateSafariFilters()
            }
            self.safariFiltersUpdater.start()
            self.mailFiltersUpdater.start()
            self.filtersUpdateService.start()
            self.filtersUpdateService.rescheduleTimer()
        }
    }

    override func stop() {
        super.stop()

        self.safariFiltersUpdater.stop()
        self.mailFiltersUpdater.stop()
        self.filtersUpdateService.stop()
    }

    private func setupInitialFilters() {
        let finfos = self.installIndexFilters()

        guard !finfos.isEmpty
        else { return }

        var filterIdsToEnable: [Int] = [Constants.baseFilterId]

        let langs = Locales.filtersPreferredLangs

        for finfo in finfos {
            let langsInFilter = finfo.languages

            for lang in langs
            where !langsInFilter.first(where: { lang.contains($0) }).isNil {
                filterIdsToEnable.append(finfo.filterId)
                break
            }
        }

        self.filtersManager.setFilters(filterIdsToEnable, enabled: true)
    }

    /// Installs index filters that are not yet installed.
    /// New filters appear in the index after a metadata pull but are not
    /// installed by default, which would hide them from the UI.
    /// - Returns: Full filter list on first install, empty array otherwise.
    @discardableResult
    private func installIndexFilters() -> [FilterInfo] {
        let finfos = self.filtersManager.getAllFilters()
        let isFirstInstall = finfos.first { $0.isInstalled }.isNil

        // Custom filters have their own installation lifecycle and are skipped.
        let filterIdsToInstall = finfos
            .filter { !$0.isCustom && !$0.isInstalled }
            .map(\.filterId)

        if !filterIdsToInstall.isEmpty {
            LogInfo("\(LogTag.flm) Installing index filters: \(filterIdsToInstall)")
            self.filtersManager.setIndexFilters(filterIdsToInstall, installed: true)
        }

        return isFirstInstall ? finfos : []
    }

    private func updateContentBlockersOnSuccess(
        _ isSuccess: Bool = true,
        affectsMail: Bool = false
    ) {
        if isSuccess {
            self.safariFiltersUpdater.updateSafariFilters()
        }
        // `affectsMail` defaults to `false`; filter toggles decide via `MailRegenerationDecision`.
        if isSuccess, affectsMail {
            self.mailFiltersUpdater.updateMailFilters()
        }
    }

    private func asyncly<T: Sendable>(_ completion: @escaping () throws -> T) async throws -> T {
        // `nonisolated(unsafe)` because the completion runs once, in this task.
        nonisolated(unsafe) let job = completion
        return try await Task.detached {
            try job()
        }
        .value
    }

    private func asyncly<T: Sendable>(_ completion: @escaping () -> T) async -> T {
        // `nonisolated(unsafe)` because the completion runs once, in this task.
        nonisolated(unsafe) let job = completion
        return await Task.detached {
            job()
        }
        .value
    }

    // MARK: - FLM Call Logging

    private func flmLog(_ msg: String, debug: Bool) {
        if debug { LogDebug(msg) } else { LogInfo(msg) }
    }

    private func flmCall<T: Sendable>(
        _ label: String = #function,
        debug: Bool = false,
        _ completion: @escaping () throws -> T
    ) async throws -> T {
        let callId = UUID.shortId
        let start = Date()
        self.flmLog("\(LogTag.flm) \(label) start (id: \(callId))", debug: debug)
        do {
            let result = try await self.asyncly(completion)
            self.flmLog("\(LogTag.flm) \(label) end (id: \(callId)), \(start.elapsedMs())", debug: debug)
            return result
        } catch {
            self.flmLog("\(LogTag.flm) \(label) end (error: \(error), id: \(callId)), \(start.elapsedMs())", debug: debug)
            throw error
        }
    }

    private func flmCall<T: Sendable>(
        _ label: String = #function,
        debug: Bool = false,
        _ completion: @escaping () -> T
    ) async -> T {
        let callId = UUID.shortId
        let start = Date()
        self.flmLog("\(LogTag.flm) \(label) start (id: \(callId))", debug: debug)
        let result = await self.asyncly(completion)
        self.flmLog("\(LogTag.flm) \(label) end (id: \(callId)), \(start.elapsedMs())", debug: debug)
        return result
    }
}

extension FiltersSupervisorImpl: FiltersSupervisor {
    var disabledGroupIds: [Int] {
        self.disabledGroupsStorage.disabledGroupIds
    }

    func getFiltersIndex() async -> FiltersIndex {
        await self.flmCall {
            let tags = self.filtersManager.getTags()
            let groups = self.filtersManager.getGroups()
            let filters = self.filtersManager.getAllFilters()

            let customGroupId = self.filtersSpecialIds.customGroupId

            let defaultGroups = groups.filter {
                $0.id != customGroupId
            }
            return FiltersIndexImpl(
                filters: filters,
                tags: tags,
                groups: defaultGroups,
                customGroupId: customGroupId,
                disabledGroupIds: self.disabledGroupsStorage.disabledGroupIds
            )
        }
    }

    /// Ids of the groups that exist in the current catalog, custom group included.
    private func knownGroupIds(groups: [FilterGroup]) -> Set<Int> {
        var ids = Set(groups.map(\.id))
        ids.insert(self.filtersSpecialIds.customGroupId)
        return ids
    }

    // `@concurrent` so the FLM dispatch stays off the caller's actor.
    @concurrent
    func setFilterGroup(_ groupId: Int, enabled: Bool) async throws {
        try await self.flmCall("setFilterGroup(\(groupId), enabled: \(enabled))") {
            guard self.knownGroupIds(groups: self.filtersManager.getGroups()).contains(groupId) else {
                LogWarn("\(LogTag.flm) setFilterGroup: unknown group \(groupId)")
                throw FiltersSupervisorError.unsupportedFilterGroup(groupId)
            }

            self.disabledGroupsStorage.set(groupId, enabled: enabled)

            // The mail filter's own group also has to regenerate the Mail ruleset.
            let isMailFilterInGroup = self.filtersManager
                .getFilter(AdGuardAdditionalFilterId.mailTrackingProtection)?
                .groupId == groupId
            self.updateContentBlockersOnSuccess(true, affectsMail: isMailFilterInGroup)
        }

        // Platform-owned state: push the new index so an open page shows it.
        let index = await self.getFiltersIndex()
        self.eventBus.post(event: .filtersMetadataUpdated, userInfo: index)
    }

    func removeFilters() async {
        await self.flmCall {
            let activeFilters = self.filtersManager.getActiveRulesInfo().map(\.filterId)
            self.filtersManager.setFilters(activeFilters, enabled: false)
            self.filtersManager.removeUserRules()
            self.filtersManager.removeCustomFilters()
            self.filtersManager.uninstallIndexFilters()
            _ = self.installIndexFilters()
        }
    }
}

extension FiltersSupervisorImpl: FLMFatalErrorDelegate {
    func onFatalError(_ flm: FLMProtocol) {
        locked(self.lock) {
            self.isFiltersUpdateInProgress = false
        }
        LogError("Fatal error occurred in FLM. See logs above")
        self.eventBus.post(event: .flmFatalError, userInfo: nil)
    }
}

// MARK: - Interact API

extension FiltersSupervisorImpl: FlmApi.Interact {
    // `@concurrent` so the FLM dispatch stays off the caller's actor.
    @concurrent
    func setFilters(_ filterIds: [Int], enabled: Bool) async {
        await self.flmCall("setFilters(\(filterIds), enabled: \(enabled))") {
            self.filtersManager.setFilters(filterIds, enabled: enabled)
            if enabled {
                Task {
                    self.filtersManager.updateFiltersByIds(
                        ids: filterIds,
                        ignoreFiltersExpiration: false,
                        ignoreFiltersStatus: false
                    )
                }
            }
            self.updateContentBlockersOnSuccess(
                true,
                affectsMail: MailRegenerationDecision.includesMailFilter(
                    filterIds,
                    userRulesFilterId: self.filtersSpecialIds.userRulesId
                )
            )
        }
    }

    // `@concurrent` so the FLM dispatch stays off the caller's actor.
    @concurrent
    func updateCustomFilterMetadata(_ filterId: Int, title: String, trusted: Bool) async {
        await self.flmCall("updateCustomFilterMetadata(\(filterId))") {
            self.filtersManager.updateCustomFilterMetadata(filterId, title: title, trusted: trusted)
            self.updateContentBlockersOnSuccess()
        }
    }

    // `@concurrent` so the FLM dispatch stays off the caller's actor.
    @concurrent
    func removeCustomFilters(_ filterIds: [Int]) async throws {
        try await self.flmCall("removeCustomFilters(\(filterIds))") {
            if !self.filtersManager.removeCustomFilters(filterIds) {
                throw FiltersSupervisorError.cantRemoveCustomFilter
            }
            self.updateContentBlockersOnSuccess()
        }
    }

    func installCustomFilter(
        from url: String,
        isTrusted: Bool,
        title: String?,
        description: String?
    ) async throws {
        let filterId = await self.flmCall {
            self.filtersManager.installCustomFilter(
                from: url,
                isTrusted: isTrusted,
                title: title,
                description: description
            )
        }
        if filterId == FLM.constants.invalidFilterId {
            throw FiltersSupervisorError.cantInstallFilter
        }
        self.updateContentBlockersOnSuccess()
    }

    func installCustomFilter(_ filter: CustomFilterDTO) async -> Int {
        await self.flmCall {
            let result = self.filtersManager.installCustomFilterFromString(
                subscriptionUrl: filter.downloadUrl,
                lastDownloadTime: Date(timeIntervalSince1970: Double(filter.lastDownloadTime)),
                isEnabled: filter.isEnabled,
                isTrusted: filter.isTrusted,
                filterBody: filter.filterBody,
                title: filter.customTitle,
                description: filter.customDescription
            )
            self.updateContentBlockersOnSuccess(result > 0)
            return result
        }
    }

    func fetchFilterMetadata(from url: String) async -> FilterMetadata? {
        await self.flmCall {
            self.filtersManager.fetchFilterMetadata(from: url)
        }
    }
}

// MARK: ReadOnly API

extension FiltersSupervisorImpl: FlmApi.ReadOnly {
    func getAllFilters() async -> [FilterInfo] {
        await self.flmCall(debug: true) {
            self.filtersManager.getAllFilters()
        }
    }

    func getStoredFilterMetadataWithRulesCount() async -> [(meta: FilterInfo, count: Int)] {
        await self.flmCall {
            // Rejoin the full stored set with the downloaded rules counts.
            // The combined query drops filters that have no count yet.
            // Count missing rules as zero to keep new filters visible.
            let filters = self.filtersManager.getAllFilters()
            let withRulesCount = self.filtersManager.getStoredFilterMetadataWithRulesCount()
            var countsByFilterId: [Int: Int] = [:]
            withRulesCount.forEach { countsByFilterId[$0.meta.filterId] = $0.count }
            return filters.map { (meta: $0, count: countsByFilterId[$0.filterId] ?? 0) }
        }
    }

    func getEnabledFilters() async -> [FilterInfo] {
        await self.flmCall(debug: true) {
            self.filtersManager.getEnabledFilters()
        }
    }

    func getEnabledFilterIds() async -> [Int] {
        await self.flmCall(debug: true) {
            let filters = self.filtersManager.getEnabledFilters()
            return filters.map(\.filterId)
        }
    }

    func getActiveRulesInfo() async -> [ActiveFilterInfo] {
        await self.flmCall {
            self.filtersManager.getActiveRulesInfo()
        }
    }

    func getGroups() async -> [FilterGroup] {
        await self.flmCall(debug: true) {
            self.filtersManager.getGroups()
        }
    }

    func getTags() async -> [FilterTag] {
        await self.flmCall(debug: true) {
            self.filtersManager.getTags()
        }
    }

    func getRules(for filterId: Int) async -> [FilterRule] {
        await self.flmCall("getRules(filterId: \(filterId))") {
            self.filtersManager.getRules(for: filterId)
        }
    }
}

// MARK: Transactions Api

extension FiltersSupervisorImpl: FlmApi.Transactions {
    func beginTransaction() -> Bool {
        self.filtersManager.beginTransaction()
    }

    func commitTransaction() -> Bool {
        self.filtersManager.commitTransaction()
    }

    func rollbackTransaction() -> Bool {
        self.filtersManager.rollbackTransaction()
    }
}

// MARK: - User rules API

extension FiltersSupervisorImpl: FlmApi.UserRules {
    func isUserRulesEnabled() async -> Bool {
        await self.flmCall(debug: true) {
            self.filtersManager.isUserRulesEnabled()
        }
    }

    func getUserRules() async -> [FilterRule] {
        await self.flmCall(debug: true) {
            self.filtersManager.getUserRules()
        }
    }

    func getUserRulesAsString() async -> String {
        await self.flmCall(debug: true) {
            self.filtersManager.getRulesContent(for: self.filtersSpecialIds.userRulesId)?.rules ?? ""
        }
    }

    func getEnabledUserRules() async -> [String] {
        await self.getUserRules().compactMap { $0.isEnabled ? $0.ruleText : nil }
    }

    func saveUserRules(_ rules: [FilterRule]) async {
        await self.flmCall("saveUserRules(rules: [\(rules.count) items])") {
            self.filtersManager.saveUserRules(rules)
            self.updateContentBlockersOnSuccess(affectsMail: true)  // user rules affect mail
        }
    }

    func saveUserRules(_ rules: String) async {
        await self.flmCall("saveUserRules(string)") {
            self.filtersManager.saveUserRules(rules)
            self.updateContentBlockersOnSuccess(affectsMail: true)
        }
    }

    func addUserRule(_ newRuleText: String) async -> Bool {
        await self.flmCall {
            let result = self.filtersManager.addUserRule(newRuleText, toBeggining: true)
            self.updateContentBlockersOnSuccess(result, affectsMail: true)
            return result
        }
    }

    func removeUserRules(_ option: UserRulesRemoveOption) async -> Bool {
        await self.flmCall("removeUserRules(\(option))") {
            let result = self.filtersManager.removeUserRules(option)
            self.updateContentBlockersOnSuccess(result, affectsMail: true)
            return result
        }
    }

    func removeUserRules() async {
        await self.flmCall {
            self.filtersManager.removeUserRules()
            self.updateContentBlockersOnSuccess(affectsMail: true)
        }
    }
}

// MARK: - Update API

extension FiltersSupervisorImpl: FlmApi.Update {
    func filtersForceUpdate() {
        let shouldStart = locked(self.lock) {
            guard !self.isFiltersUpdateInProgress else { return false }
            self.isFiltersUpdateInProgress = true
            return true
        }
        guard shouldStart else {
            LogInfo("\(LogTag.flm) filtersForceUpdate skipped — update already in progress")
            return
        }
        LogInfo("\(LogTag.flm) filtersForceUpdate start")
        self.filtersManager.update(ignoringFiltersExpiration: true, pullMetadata: false)
        LogInfo("\(LogTag.flm) filtersForceUpdate dispatched")
    }
}

// MARK: - Reset API

extension FiltersSupervisorImpl {
    func reset() async {
        let isStartedNow = self.isStarted
        self.stop()

        // The DB is about to be wiped and the service restarted.
        // Any in-flight update state is meaningless, so clear the flag.
        locked(self.lock) {
            self.isFiltersUpdateInProgress = false
        }

        do {
            let dbPath = self.filtersManager.dbPath.deletingLastPathComponent
            try FileManager.default.removeItem(atPath: dbPath)
        } catch {
            LogError("Can't remove db: \(error)")
        }
        self.safariFiltersStorage.resetStorage()
        if isStartedNow {
            self.start()
        }
    }
}

// MARK: - FiltersDelegate implementation
extension FiltersSupervisorImpl: FLMDelegate {}

// MARK: - FiltersUpdateDelegate implementation

extension FiltersSupervisorImpl: FLMUpdateDelegate {
    func willStartFiltersUpdate() {
        locked(self.lock) {
            self.isFiltersUpdateInProgress = true
        }
        self.eventBus.post(event: .filtersUpdateStarted, userInfo: nil)
    }

    func didUpdateFilters(_ result: Result<FiltersUpdateResult, Error>) {
        locked(self.lock) {
            self.isFiltersUpdateInProgress = false
        }

        switch result {
        case .success(let updated):
            self.userSettingsService.lastFiltersUpdateTime = Date()
            LogInfo("\(LogTag.flm) filtersUpdate end (updated: \(updated.updatedList.count))")
            if updated.hasAnyUpdates {
                // Every successful update triggers Safari regeneration.
                // Mail regenerates only for the mail and user-rules filters.
                self.updateContentBlockersOnSuccess(true, affectsMail: false)
                if MailRegenerationDecision.includesMailFilter(
                    updated.updatedList.map(\.filterId),
                    userRulesFilterId: self.filtersSpecialIds.userRulesId
                ) {
                    self.mailFiltersUpdater.updateMailFilters()
                }
                self.eventBus.post(event: .filtersRulesUpdated, userInfo: nil)
            }
            self.eventBus.post(event: .filterStatusResolved, userInfo: updated)
        case .failure(let error):
            LogInfo("\(LogTag.flm) filtersUpdate end (error: \(error))")
            self.eventBus.post(event: .filterStatusResolved, userInfo: nil)
        }
    }

    func didPullMetadata(_ error: Error?) {
        if let error {
            LogError("\(LogTag.flm) didPullMetadata error: \(error)")
            return
        }

        LogInfo("\(LogTag.flm) didPullMetadata success")
        Task {
            // Pulled metadata may contain filters that are new to the index.
            // Install them so their rules get downloaded and counted.
            await self.asyncly {
                _ = self.installIndexFilters()
            }
            let newIndex = await self.getFiltersIndex()
            self.eventBus.post(event: .filtersMetadataUpdated, userInfo: newIndex)
        }
    }
}

// MARK: - UpdatePeriodStorageProtocol implementation

extension FiltersSupervisorImpl: FLMUpdatePeriodDelegate {
    var filtersTimerCheckPeriod: Double? {
        DeveloperConfigUtils[.filtersTimerCheckPeriod] as? Double
    }

    var filtersDiffUpdatePeriod: Double? {
        DeveloperConfigUtils[.filtersDiffUpdatePeriod] as? Double
    }

    var filtersFullUpdatePeriod: Double? {
        DeveloperConfigUtils[.filtersFullUpdatePeriod] as? Double
    }
}

// MARK: - UUID + shortId

private extension UUID {
    /// Generates a new UUID and returns its first 8 characters, used as a short identifier in logs.
    static var shortId: String { String(UUID().uuidString.prefix(8)) }
}
