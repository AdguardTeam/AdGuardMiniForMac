// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

//
//  WebFlowServiceTests.swift
//  AdguardMiniTests
//

import Foundation
import XCTest

/// Covers the license key validation of the bind web flow.
final class WebFlowServiceTests: XCTestCase {
    /// The bind flow must not open with an empty license key.
    func testBindLicenseRejectsEmptyLicenseKey() async {
        let webSession = RecordingWebSession()
        let service = WebFlowServiceImpl(productInfo: FakeProductInfoStorage(), webSession: webSession)

        do {
            _ = try await service.bindLicense(licenseKey: "", from: "account")
            XCTFail("Empty license key must not open the bind flow")
        } catch WebFlowServiceError.emptyLicenseKey {
            // Expected outcome.
        } catch {
            XCTFail("Unexpected error: \(error)")
        }

        XCTAssertTrue(webSession.startedURLs.isEmpty, "The bind flow must not start a web session")
    }

    /// A non-empty license key opens the bind flow with the key in the URL.
    func testBindLicensePassesLicenseKeyToBindUrl() async throws {
        let webSession = RecordingWebSession()
        let service = WebFlowServiceImpl(productInfo: FakeProductInfoStorage(), webSession: webSession)

        let result = try await service.bindLicense(licenseKey: "TEST-LICENSE-KEY", from: "account")
        guard case .success = result else {
            XCTFail("The bind flow must succeed")
            return
        }

        let url = try XCTUnwrap(webSession.startedURLs.first)
        let queryItems = try XCTUnwrap(URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems)
        XCTAssertEqual(queryItems.first { $0.name == "action" }?.value, "bind")
        XCTAssertEqual(queryItems.first { $0.name == "license_key" }?.value, "TEST-LICENSE-KEY")
    }
}

/// Returns a fixed application identifier for the backend factory.
private struct FakeProductInfoStorage: ProductInfoStorage {
    var applicationId: String {
        get async { "test-app-id" }
    }
}

/// Records started web sessions and completes each one with a valid callback URL.
private final class RecordingWebSession: WebSession {
    private(set) var startedURLs: [URL] = []

    var canStart: Bool { true }

    func start(
        url: URL,
        callbackURLScheme: String,
        timeout: TimeInterval?,
        completionHandler: @escaping (Result<URL, WebAuthServiceError>) -> Void
    ) throws {
        self.startedURLs.append(url)
        let callbackURL = try XCTUnwrap(URL(string: "adguardmini://webflow"))
        completionHandler(.success(callbackURL))
    }

    func cancel() {}
}
