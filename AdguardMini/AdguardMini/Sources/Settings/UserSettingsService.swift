// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

//
//  UserSettingsService.swift
//  AdguardMini
//

import Foundation
import AML

// MARK: - UserSettingsService

/// `Sendable` because the implementation holds only immutable collaborators.
protocol UserSettingsService: AnyObject, Sendable {
    var firstRun: Bool { get }

    // MARK: Properties without side effects
    var disabledGroupIds:          [Int] { get set }
    var lastFiltersUpdateTime:     Date { get set }
    var quitReaction:              QuitReaction { get set }
    var userConsent:               [Int] { get set }
    var userActionLastDirectory:   String { get set }
    var allowTelemetry:            Bool { get set }
    var showSafariToolbarBadge:    Bool { get set }
    var urlFilterProtectionLevel:  URLFilterProtectionLevel { get set }
    var urlFilterIsNew:            Bool { get set }
    var mailProtectionIsNew:       Bool { get set }
    var mailOnboardingShown:       Bool { get set }
    var dismissedHealthCheckCards: [String] { get set }
    var dismissedPromoCards:       [String] { get set }
    var hiddenStories:             [String] { get set }
    var reportProblemLabelShown:   Bool { get set }
    /// Resolved experimental System-wide Protection flag.
    var experimentalSystemWideProtectionEnabled: Bool { get set }

    // MARK: Properties with side effects

    var advancedRules: Bool { get set }
    var adguardExtra: Bool { get set }
    var autoFiltersUpdate: Bool { get }
    var realTimeFiltersUpdate: Bool { get }
    var settings: SettingsDTO { get }
    var theme: Theme { get }
    var mailProtection: Bool { get }

    func setAutoFiltersUpdate(_ value: Bool)
    func setRealTimeFiltersUpdate(_ value: Bool)
    func setDebugLogging(_ value: Bool)
    func setHardwareAcceleration(_ value: Bool)
    func setLaunchOnStartup(_ value: Bool)
    func setShowInMenuBar(_ value: Bool)
    func setTheme(_ theme: Theme)
    func setMailProtection(_ value: Bool)

    @discardableResult
    func updateSettings(newSettings: SettingsDTO) -> SettingsDTO
    func resetSettings()
    /// Re-reads the URL filter install state before the experimental flag is read.
    func refreshExperimentalSystemWideProtectionState() async
}

// MARK: - UserSettingsServiceImpl

/// `@unchecked Sendable` because every stored property is an immutable
/// collaborator.
final class UserSettingsServiceImpl: @unchecked Sendable {
    private let keychain: KeychainManager
    private let userSettingsManager: UserSettingsManager
    private let appSettingUpdateHandler: AppSettingUpdateHandler
    private let sharedSettingsStorage: SharedSettingsStorage
    private let sharedKeychainStorage: SharedKeychainStorage
    private let eventBus: EventBus
    private let mailFiltersUpdater: MailFiltersUpdater
    private let urlFilterInstalledState: URLFilterInstalledStateProvider
    private let experimentalFlag: SWPExperimentalFlagStore

    @UserDefault(key: .lastFiltersUpdateTime, defaultValue: Date.distantPast)
    var lastFiltersUpdateTime: Date

    @UserDefault(key: .dismissedHealthCheckCards, defaultValue: [])
    private var dismissedHealthCheckCardsData: [String]

    @UserDefault(key: .dismissedPromoCards, defaultValue: [])
    private var dismissedPromoCardsData: [String]

    @UserDefault(key: .hiddenStories, defaultValue: [])
    private var hiddenStoriesData: [String]

    init(
        keychain: KeychainManager,
        userSettingsManager: UserSettingsManager,
        appSettingUpdateHandler: AppSettingUpdateHandler,
        sharedSettingsStorage: SharedSettingsStorage,
        sharedKeychainStorage: SharedKeychainStorage,
        eventBus: EventBus,
        mailFiltersUpdater: MailFiltersUpdater,
        urlFilterInstalledState: URLFilterInstalledStateProvider
    ) {
        self.keychain = keychain
        self.userSettingsManager = userSettingsManager
        self.appSettingUpdateHandler = appSettingUpdateHandler
        self.sharedSettingsStorage = sharedSettingsStorage
        self.sharedKeychainStorage = sharedKeychainStorage
        self.eventBus = eventBus
        self.mailFiltersUpdater = mailFiltersUpdater
        self.urlFilterInstalledState = urlFilterInstalledState
        self.experimentalFlag = SWPExperimentalFlagStore(
            installedState: urlFilterInstalledState
        ) { [sharedKeychainStorage] in
            sharedKeychainStorage.urlFilterEnabled
        }

        self.setup()

        self.eventBus.subscribe(
            observer: self,
            selector: #selector(self.handlePaidStatusChange),
            event: .paidStatusChanged
        )
    }

    private func setup() {
        if self.userSettingsManager.firstRun {
            Task { await self.keychain.delete(key: .debugLogging) }
        }
    }
}

// MARK: - UserSettingsService implementation

extension UserSettingsServiceImpl: UserSettingsService {
    var firstRun: Bool {
        self.userSettingsManager.firstRun
    }

    // MARK: Properties without side effects

    var disabledGroupIds: [Int] {
        get { self.userSettingsManager.disabledGroupIds }
        set { self.userSettingsManager.disabledGroupIds = newValue }
    }

    var quitReaction: QuitReaction {
        get { self.userSettingsManager.quitReaction }
        set { self.userSettingsManager.quitReaction = newValue }
    }

    var userConsent: [Int] {
        get { self.userSettingsManager.userConsent }
        set { self.userSettingsManager.userConsent = newValue }
    }

    var userActionLastDirectory: String {
        get { self.keychain.userActionLastDirectory }
        set { self.keychain.userActionLastDirectory = newValue }
    }

    var allowTelemetry: Bool {
        get { self.userSettingsManager.allowTelemetry }
        set { self.userSettingsManager.allowTelemetry = newValue }
    }

    var showSafariToolbarBadge: Bool {
        get { self.sharedSettingsStorage.showSafariToolbarBadge }
        set { self.sharedSettingsStorage.showSafariToolbarBadge = newValue }
    }

    var urlFilterProtectionLevel: URLFilterProtectionLevel {
        get { self.sharedKeychainStorage.urlFilterProtectionLevel }
        set { self.sharedKeychainStorage.urlFilterProtectionLevel = newValue }
    }

    var urlFilterIsNew: Bool {
        get { self.userSettingsManager.urlFilterIsNew }
        set { self.userSettingsManager.urlFilterIsNew = newValue }
    }

    var mailProtectionIsNew: Bool {
        get { self.userSettingsManager.mailProtectionIsNew }
        set { self.userSettingsManager.mailProtectionIsNew = newValue }
    }

    var mailOnboardingShown: Bool {
        get { self.userSettingsManager.mailOnboardingShown }
        set { self.userSettingsManager.mailOnboardingShown = newValue }
    }

    var dismissedHealthCheckCards: [String] {
        get { self.dismissedHealthCheckCardsData }
        set { self.dismissedHealthCheckCardsData = newValue }
    }

    var dismissedPromoCards: [String] {
        get { self.dismissedPromoCardsData }
        set { self.dismissedPromoCardsData = newValue }
    }

    var hiddenStories: [String] {
        get { self.hiddenStoriesData }
        set { self.hiddenStoriesData = newValue }
    }

    var reportProblemLabelShown: Bool {
        get { self.userSettingsManager.reportProblemLabelShown }
        set { self.userSettingsManager.reportProblemLabelShown = newValue }
    }

    var experimentalSystemWideProtectionEnabled: Bool {
        get { self.experimentalFlag.isEnabled }
        set { self.experimentalFlag.setStoredValue(newValue) }
    }

    // MARK: Properties with side effects and special setters

    var advancedRules: Bool {
        get {
            self.sharedSettingsStorage.advancedRules
        }
        set(state) {
            self.sharedSettingsStorage.advancedRules = state
        }
    }

    var adguardExtra: Bool {
        get {
            self.userSettingsManager.adguardExtra
        }
        set(state) {
            self.userSettingsManager.adguardExtra = state
        }
    }

    var autoFiltersUpdate: Bool {
        self.userSettingsManager.autoFiltersUpdate
    }

    var realTimeFiltersUpdate: Bool {
        self.userSettingsManager.realTimeFiltersUpdate
    }

    var theme: Theme {
        self.userSettingsManager.theme
    }

    var mailProtection: Bool {
        self.userSettingsManager.mailProtection
    }

    var settings: SettingsDTO {
        get {
            SettingsDTO(
                autoFiltersUpdate:      self.autoFiltersUpdate,
                realTimeFiltersUpdate:  self.realTimeFiltersUpdate,
                debugLogging:           self.keychain.debugLogging,
                hardwareAcceleration:   self.userSettingsManager.hardwareAcceleration,
                launchOnStartup:        self.sharedSettingsStorage.launchOnStartup,
                showInMenuBar:          self.userSettingsManager.showInMenuBar,
                quitReaction:           self.userSettingsManager.quitReaction,
                theme:                  self.theme,
                showSafariToolbarBadge: self.showSafariToolbarBadge,
                mailProtection:         self.mailProtection
            )
        }
        set(obj) {
            self.setAutoFiltersUpdate(obj.autoFiltersUpdate)
            self.setRealTimeFiltersUpdate(obj.realTimeFiltersUpdate)
            self.setTheme(obj.theme)
            self.setMailProtection(obj.mailProtection)

            self.keychain.debugLogging = obj.debugLogging
            self.userSettingsManager.hardwareAcceleration = obj.hardwareAcceleration
            self.sharedSettingsStorage.launchOnStartup = obj.launchOnStartup
            self.userSettingsManager.showInMenuBar = obj.showInMenuBar
            self.userSettingsManager.quitReaction = obj.quitReaction
            self.sharedSettingsStorage.showSafariToolbarBadge = obj.showSafariToolbarBadge
        }
    }

    func setAutoFiltersUpdate(_ value: Bool) {
        let old = self.userSettingsManager.autoFiltersUpdate
        self.userSettingsManager.autoFiltersUpdate = value
        self.appSettingUpdateHandler.handleAutoFiltersUpdateUpdates(old, value)
    }

    func setRealTimeFiltersUpdate(_ value: Bool) {
        let old = self.userSettingsManager.realTimeFiltersUpdate
        self.userSettingsManager.realTimeFiltersUpdate = value
        self.appSettingUpdateHandler.handleRealTimeFiltersUpdateUpdates(old, value)
    }

    func setTheme(_ theme: Theme) {
        let old = self.theme
        self.userSettingsManager.theme = theme
        self.appSettingUpdateHandler.handleThemeUpdates(old, theme)
    }

    func setDebugLogging(_ value: Bool) {
        let old = self.keychain.debugLogging
        self.keychain.debugLogging = value
        self.appSettingUpdateHandler.handleDebugLoggingUpdates(old, value)
    }

    /// Dispatches to the appropriate handler based on license availability.
    @objc func handlePaidStatusChange(notification: Notification) {
        defer { self.mailFiltersUpdater.updateMailFilters() }

        let license: AppStatusInfo? = self.eventBus.parseNotification(notification)

        if let license {
            applyPremiumState(license.isPaid)
        } else {
            LogWarn("License is nil, treating as free version (backend error fallback)")
            applyFallbackState()
        }
    }

    /// Applies premium (paid) or non-premium state derived from a valid license.
    /// Updates storage and notifies downstream handlers.
    private func applyPremiumState(_ isPaid: Bool) {
        self.setRealTimeFiltersUpdate(isPaid)
        self.userSettingsManager.adguardExtra = isPaid
    }

    /// Applies fallback state when the license is unavailable (e.g. backend error).
    /// Does NOT persist the real-time-filters-update preference — only notifies the handler
    /// with the current stored value so the system can react without mutating user intent.
    private func applyFallbackState() {
        self.appSettingUpdateHandler.handleRealTimeFiltersUpdateUpdates(
            self.realTimeFiltersUpdate,
            false
        )
        self.userSettingsManager.adguardExtra = false
    }

    func setHardwareAcceleration(_ value: Bool) {
        let old = self.userSettingsManager.hardwareAcceleration
        self.userSettingsManager.hardwareAcceleration = value
        self.appSettingUpdateHandler.handleHardwareAccelerationUpdates(old, value)
    }

    func setLaunchOnStartup(_ value: Bool) {
        self.sharedSettingsStorage.launchOnStartup = value
    }

    func setShowInMenuBar(_ value: Bool) {
        let oldValue = self.userSettingsManager.showInMenuBar
        self.userSettingsManager.showInMenuBar = value
        self.appSettingUpdateHandler.handleShowInMenuUpdates(oldValue, value)
    }

    func setMailProtection(_ value: Bool) {
        let oldValue = self.userSettingsManager.mailProtection
        self.userSettingsManager.mailProtection = value
        self.appSettingUpdateHandler.handleMailProtectionUpdates(oldValue, value)
        if oldValue != value {
            self.eventBus.post(event: .mailProtectionChanged, userInfo: value)
        }
    }

    func updateSettings(newSettings: SettingsDTO) -> SettingsDTO {
        let oldSettings = self.settings
        self.settings = newSettings

        self.appSettingUpdateHandler.handleUpdates(oldSettings, newSettings)

        return newSettings
    }

    func refreshExperimentalSystemWideProtectionState() async {
        await self.urlFilterInstalledState.refreshInstalledState()
    }

    func resetSettings() {
        let oldSettings = self.settings
        self.userSettingsManager.resetSettings()
        self.experimentalFlag.reset()
        let newSettings = self.settings
        self.keychain.delete(key: .userActionLastDirectory)
        self.appSettingUpdateHandler.handleUpdates(oldSettings, newSettings)
    }

    func saveUserDefaults(_ dict: [String: Any]) {
        self.userSettingsManager.updatePersistentDomain(dict)
    }
}
