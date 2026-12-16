// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

//
//  WebViewAppsControllerTests.swift
//  AdguardMiniTests
//

import XCTest
import ProtoSchema

// Minimal test stub for config-only tests.
private final class TestThemeService: ThemeService, Service, ThemeServiceProtocol {
    func getEffectiveTheme(_ message: EmptyValue, _ promise: @escaping (EffectiveThemeValue) -> Void) {
        // No-op for config-only tests.
    }
}

/// `@MainActor` because the code under test is main-actor isolated.
@MainActor
final class WebViewAppsControllerTests: XCTestCase {
    // Shared factory mirroring AppDelegate wiring with test stubs.
    private func makeController() -> WebViewAppsController {
        let synthURL = URL(fileURLWithPath: "/tmp/WebUI/settings.html")
        return WebViewAppsController { module in
            WKWebViewAppHost(
                module: module,
                entryURL: synthURL,
                onVisibilityChange: nil,
                integrityVerifier: WebUIIntegrityVerifier.noOp
            ) { bridge in
                bridge.register(service: TestThemeService(), serviceName: "ThemeService")
                OnboardingCallbackService().attach(webViewBridge: bridge)
            }
        }
    }

    func testShowSettings_LazilyCreatesHost() {
        let controller = makeController()
        XCTAssertNil(controller.host(for: .settings))
        controller.show(.settings)
        XCTAssertNotNil(controller.host(for: .settings))
    }

    func testShowSettings_OnSecondCallIsNoOp() {
        let controller = makeController()
        controller.show(.settings)
        let firstHost = controller.host(for: .settings)
        controller.show(.settings)
        let secondHost = controller.host(for: .settings)
        XCTAssertIdentical(firstHost, secondHost)
    }

    func testHideSettings_IdempotentWhenNotShown() {
        let controller = makeController()
        controller.hide(.settings)
        XCTAssertNil(controller.host(for: .settings))
    }

    /// Destroying a module must tear the host down and drop it from the map
    /// In the same turn, so no caller can ever be handed a `.destroyed` host.
    func testDestroy_RemovesHostAndTearsItDown() {
        let controller = makeController()
        controller.show(.onboarding)
        let host = controller.host(for: .onboarding)
        XCTAssertNotNil(host)

        controller.destroy(.onboarding)

        XCTAssertNil(controller.host(for: .onboarding))
        XCTAssertEqual(host?.state, .destroyed)
    }

    /// Destroying a module that was never created must be a no-op.
    func testDestroy_IsNoOpWhenHostMissing() {
        let controller = makeController()
        XCTAssertNil(controller.host(for: .settings))

        controller.destroy(.settings)

        XCTAssertNil(controller.host(for: .settings))
    }

    /// A destroyed host must be rebuilt fresh by the next `show`, exactly as
    /// A first launch would build it.
    func testShowAfterDestroy_BuildsAFreshLiveHost() {
        let controller = makeController()
        controller.show(.onboarding)
        let destroyed = controller.host(for: .onboarding)
        controller.destroy(.onboarding)

        controller.show(.onboarding)

        let rebuilt = controller.host(for: .onboarding)
        XCTAssertNotIdentical(rebuilt, destroyed)
        XCTAssertNotEqual(rebuilt?.state, .destroyed)
        XCTAssertNotEqual(rebuilt?.state, .tearingDown)
    }

    /// Opening a windowed module must close the tray popover: the click that
    /// Opens the window lands inside the tray, so the outside-click monitor
    /// Does not fire and the popover would linger over the new window.
    func testShowSettings_HidesTrayHost() {
        let controller = makeController()
        controller.show(.tray)
        let trayHost = controller.host(for: .tray)
        // The fake entry URL never loads, so drive the host to `.shown` via
        // The `didFinishNavigation` test seam.
        trayHost?.didFinishNavigation()
        XCTAssertEqual(trayHost?.state, .shown)

        controller.show(.settings)

        XCTAssertEqual(trayHost?.state, .hidden)
    }

    /// Showing the tray must not hide any other module window.
    func testShowTray_DoesNotHideSettingsHost() {
        let controller = makeController()
        controller.show(.settings)
        let settingsHost = controller.host(for: .settings)
        settingsHost?.didFinishNavigation()
        XCTAssertEqual(settingsHost?.state, .shown)

        controller.show(.tray)

        XCTAssertEqual(settingsHost?.state, .shown)
    }

    /// The visible-windows scan must see a shown settings window and report
    /// False once it is hidden.
    /// The quit path uses this scan to decide whether a keep-running quit
    /// should be swallowed.
    @MainActor
    func testHasAnyVisibleImportantWindow_TracksSettingsVisibility() {
        let controller = makeController()
        controller.show(.settings)
        controller.host(for: .settings)?.didFinishNavigation()

        XCTAssertTrue(controller.hasAnyVisibleImportantWindow())

        controller.hide(.settings)
        XCTAssertFalse(controller.hasAnyVisibleImportantWindow())
    }

    /// A controller with no hosts reports no visible windows.
    @MainActor
    func testHasAnyVisibleImportantWindow_IsFalseWithNoHosts() {
        let controller = makeController()
        XCTAssertFalse(controller.hasAnyVisibleImportantWindow())
    }

    /// The editor is a window of its own, so hiding settings leaves it on screen.
    @MainActor
    func testHasAnyVisibleImportantWindow_CountsVisibleChildWindow() throws {
        let controller = makeController()
        controller.show(.settings)
        try openUserRulesEditor(in: controller)

        controller.hide(.settings)

        XCTAssertTrue(controller.hasAnyVisibleImportantWindow())
    }

    /// A quit hides the editor rather than closing it, so unsaved rules survive.
    @MainActor
    func testHideVisibleChildWindows_HidesTheEditorAndKeepsHostAlive() throws {
        let controller = makeController()
        controller.show(.settings)
        try openUserRulesEditor(in: controller)
        let childHost = try XCTUnwrap(
            controller.childHost(for: ChildWindow.userRuleEditorWindowId)
        )
        XCTAssertTrue(childHost.window.isVisible, "precondition: the editor is on screen")

        controller.hideVisibleChildWindows()

        XCTAssertFalse(childHost.window.isVisible)
        XCTAssertIdentical(
            controller.childHost(for: ChildWindow.userRuleEditorWindowId),
            childHost
        )
    }

    /// A quit into the background must leave no window on screen, the editor
    /// included, and must keep it alive for the next open.
    @MainActor
    func testHideSettingsWindowGroup_HidesSettingsAndEditor() throws {
        let controller = makeController()
        controller.show(.settings)
        try openUserRulesEditor(in: controller)
        let editorHost = try XCTUnwrap(
            controller.childHost(for: ChildWindow.userRuleEditorWindowId)
        )
        XCTAssertTrue(controller.hasAnyVisibleImportantWindow(), "precondition: windows are on screen")

        controller.hideSettingsWindowGroup()

        XCTAssertFalse(controller.isModuleWindowVisible(.settings))
        XCTAssertFalse(editorHost.window.isVisible)
        XCTAssertFalse(controller.hasAnyVisibleImportantWindow())
        XCTAssertIdentical(
            controller.childHost(for: ChildWindow.userRuleEditorWindowId),
            editorHost
        )
    }

    /// Opens the user-rules editor as a child window of settings.
    private func openUserRulesEditor(in controller: WebViewAppsController) throws {
        let params = ChildWindowParams(
            id: ChildWindow.userRuleEditorWindowId,
            width: 400,
            height: 300,
            caption: "editor"
        )
        _ = try controller.openChildWindow(parent: .settings, html: nil, params: params)
    }
}
