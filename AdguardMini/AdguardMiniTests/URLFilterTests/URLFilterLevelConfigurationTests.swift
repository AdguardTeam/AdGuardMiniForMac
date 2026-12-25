// SPDX-FileCopyrightText: AdGuard Software Limited
//
// SPDX-License-Identifier: GPL-3.0-or-later

//
//  URLFilterLevelConfigurationTests.swift
//  AdguardMiniTests
//

import XCTest

/// Verifies the compiled-in per-level URL filter configurations:
/// endpoint consistency, bloom-parameter URLs, and PIR token payloads.
///
/// Uses the compiled defaults (``URLFilterLevelConfiguration/compiledDefaultLevels``),
/// never the dev-config-affected ``URLFilterLevelConfiguration/defaultLevels``,
/// so the tests stay independent of any `devConfig.json` on the machine.
/// `@MainActor` because the code under test is main-actor isolated.
@MainActor
final class URLFilterLevelConfigurationTests: XCTestCase {
    /// Database name expected inside the PIR token payload, per protection level.
    private let tokenDatabaseNames: [URLFilterProtectionLevel: String] = [
        .essential: "essential",
        .safe: "safe",
        .family: "family"
    ]

    func testDefaultLevelsContainEveryProtectionLevel() {
        let levels = URLFilterLevelConfiguration.compiledDefaultLevels

        XCTAssertEqual(levels.count, URLFilterProtectionLevel.allCases.count)
        for level in URLFilterProtectionLevel.allCases {
            XCTAssertNotNil(levels[level], "Missing configuration for level \(level)")
        }
    }

    func testAllLevelsShareTheSamePIREndpoints() {
        let levels = URLFilterLevelConfiguration.compiledDefaultLevels

        let serverURLs = Set(levels.values.map(\.pirServerURL))
        XCTAssertEqual(serverURLs.count, 1, "All levels must use the same PIR server URL")

        let issuerURLs = Set(levels.values.compactMap(\.pirPrivacyPassIssuerURL))
        XCTAssertEqual(issuerURLs.count, 1, "All levels must use the same Privacy Pass issuer URL")

        for level in URLFilterProtectionLevel.allCases {
            let configuration = levels[level]
            XCTAssertEqual(configuration?.pirServerURL.scheme, "https")
            XCTAssertEqual(configuration?.pirPrivacyPassIssuerURL?.scheme, "https")
        }
    }

    func testCompiledDefaultEndpointsContainSchemeAndHostOnly() throws {
        // Catches: a compiled endpoint adds a path, port, query, fragment, or trailing slash.
        for (level, configuration) in URLFilterLevelConfiguration.compiledDefaultLevels {
            let issuerURL = try XCTUnwrap(
                configuration.pirPrivacyPassIssuerURL,
                "Level \(level) must define a Privacy Pass issuer URL"
            )
            self.assertEndpointHasSchemeAndHostOnly(
                configuration.pirServerURL,
                level: level,
                field: "pirServerURL"
            )
            self.assertEndpointHasSchemeAndHostOnly(
                issuerURL,
                level: level,
                field: "pirPrivacyPassIssuerURL"
            )
        }
    }

    /// Asserts that a compiled endpoint has only a scheme and a host.
    private func assertEndpointHasSchemeAndHostOnly(
        _ url: URL,
        level: URLFilterProtectionLevel,
        field: String,
        file: StaticString = #filePath,
        line: UInt = #line
    ) {
        XCTAssertEqual(url.scheme, "https", "\(level) \(field) scheme", file: file, line: line)
        XCTAssertFalse(
            url.host?.isEmpty ?? true,
            "\(level) \(field) host must be non-nil and non-empty",
            file: file,
            line: line
        )
        XCTAssertEqual(url.path, "", "\(level) \(field) path", file: file, line: line)
        XCTAssertNil(url.port, "\(level) \(field) port", file: file, line: line)
        XCTAssertNil(url.query, "\(level) \(field) query", file: file, line: line)
        XCTAssertNil(url.fragment, "\(level) \(field) fragment", file: file, line: line)
        XCTAssertFalse(
            url.absoluteString.hasSuffix("/"),
            "\(level) \(field) must not have a trailing slash",
            file: file,
            line: line
        )
    }

    func testCompiledDefaultLevelsUseBuildConfigEndpoints() {
        let levels = URLFilterLevelConfiguration.compiledDefaultLevels

        for level in URLFilterProtectionLevel.allCases {
            XCTAssertEqual(
                levels[level]?.pirServerURL.absoluteString,
                BuildConfig.AG_PIR_SERVER_URL,
                "The PIR server URL must come from the AG_PIR_SERVER_URL build setting"
            )
            XCTAssertEqual(
                levels[level]?.pirPrivacyPassIssuerURL?.absoluteString,
                BuildConfig.AG_PIR_ISSUER_URL,
                "The issuer URL must come from the AG_PIR_ISSUER_URL build setting"
            )
        }
    }

    func testBloomParamsURLIsDistinctPerLevel() {
        let levels = URLFilterLevelConfiguration.compiledDefaultLevels
        let expected: [URLFilterProtectionLevel: String] = [
            .essential: "https://filters.adtidy.org/pir/bloom-essential.json",
            .safe: "https://filters.adtidy.org/pir/bloom-safe.json",
            .family: "https://filters.adtidy.org/pir/bloom-family.json"
        ]

        for (level, urlString) in expected {
            XCTAssertEqual(
                levels[level]?.bloomParamsURL.absoluteString,
                urlString,
                "Unexpected bloom params URL for level \(level)"
            )
        }
    }

    func testAuthenticationTokensAreUniqueAndNonEmpty() {
        let tokens = URLFilterProtectionLevel.allCases.map {
            URLFilterLevelConfiguration.pirAuthenticationToken(for: $0, license: "lic")
        }

        XCTAssertEqual(tokens.count, URLFilterProtectionLevel.allCases.count)
        XCTAssertFalse(tokens.contains(""), "Tokens must not be empty")
        XCTAssertEqual(Set(tokens).count, tokens.count, "Tokens must be unique per level")
    }

    func testAuthenticationTokenEncodesTheLevelDatabaseNameAndLicense() throws {
        let license = "some-license"

        for level in URLFilterProtectionLevel.allCases {
            let token = URLFilterLevelConfiguration.pirAuthenticationToken(
                for: level, license: license
            )
            let payloadData = try XCTUnwrap(
                Data(base64Encoded: token),
                "Token for level \(level) is not valid base64"
            )
            let payload = try XCTUnwrap(
                try JSONSerialization.jsonObject(with: payloadData) as? [String: String],
                "Token payload for level \(level) is not a string dictionary"
            )

            XCTAssertEqual(payload["db"], self.tokenDatabaseNames[level])
            XCTAssertEqual(payload["license"], license)
        }
    }

    func testAuthenticationTokenEncodesAnEmptyLicenseField() throws {
        for level in URLFilterProtectionLevel.allCases {
            let token = URLFilterLevelConfiguration.pirAuthenticationToken(for: level, license: "")
            let payloadData = try XCTUnwrap(
                Data(base64Encoded: token),
                "Token for level \(level) is not valid base64"
            )
            let payload = try XCTUnwrap(
                try JSONSerialization.jsonObject(with: payloadData) as? [String: String],
                "Token payload for level \(level) is not a string dictionary"
            )

            XCTAssertEqual(payload["db"], self.tokenDatabaseNames[level])
            XCTAssertEqual(payload["license"], "", "The license field must be present, even when empty")
        }
    }

    func testAuthenticationTokenEncodesANilLicenseAsAnEmptyField() throws {
        for level in URLFilterProtectionLevel.allCases {
            let token = URLFilterLevelConfiguration.pirAuthenticationToken(for: level, license: nil)
            let payloadData = try XCTUnwrap(
                Data(base64Encoded: token),
                "Token for level \(level) is not valid base64"
            )
            let payload = try XCTUnwrap(
                try JSONSerialization.jsonObject(with: payloadData) as? [String: String],
                "Token payload for level \(level) is not a string dictionary"
            )

            XCTAssertEqual(payload["db"], self.tokenDatabaseNames[level])
            XCTAssertEqual(
                payload["license"], "",
                "A nil license must still emit the license field, encoded as empty"
            )
        }
    }

    func testCompiledDefaultLevelsCarryAnEmptyTokenPlaceholder() {
        let levels = URLFilterLevelConfiguration.compiledDefaultLevels

        for level in URLFilterProtectionLevel.allCases {
            XCTAssertEqual(
                levels[level]?.pirAuthenticationToken,
                "",
                "Compiled defaults must not embed a static token; it is resolved dynamically"
            )
        }
    }

    func testEffectiveAuthenticationTokenPrefersConfiguredOverride() {
        let override = "override-token"

        for level in URLFilterProtectionLevel.allCases {
            let token = URLFilterLevelConfiguration.effectiveAuthenticationToken(
                configured: override,
                for: level,
                license: "lic"
            )

            XCTAssertEqual(token, override, "A non-empty configured token must win verbatim")
        }
    }

    func testEffectiveAuthenticationTokenGeneratesFromLicenseWhenNoOverride() throws {
        let license = "some-license"

        for level in URLFilterProtectionLevel.allCases {
            let token = URLFilterLevelConfiguration.effectiveAuthenticationToken(
                configured: "",
                for: level,
                license: license
            )
            let payloadData = try XCTUnwrap(
                Data(base64Encoded: token),
                "Token for level \(level) is not valid base64"
            )
            let payload = try XCTUnwrap(
                try JSONSerialization.jsonObject(with: payloadData) as? [String: String],
                "Token payload for level \(level) is not a string dictionary"
            )

            XCTAssertEqual(payload["db"], self.tokenDatabaseNames[level])
            XCTAssertEqual(payload["license"], license)
        }
    }
}

// MARK: - Dev-config overrides

extension URLFilterLevelConfigurationTests {
    /// Builds a default configuration to apply overrides on top of.
    private func makeDefaultConfiguration() -> URLFilterLevelConfiguration {
        URLFilterLevelConfiguration(
            pirServerURL: URL(string: "https://default.example")!,
            pirPrivacyPassIssuerURL: URL(string: "https://issuer.example")!,
            pirAuthenticationToken: "default-token",
            bloomParamsURL: URL(string: "https://bloom.example")!
        )
    }

    /// Builds a dictionary with a single `.essential` keyed configuration.
    private func makeLevelsDictionary() -> [URLFilterProtectionLevel: URLFilterLevelConfiguration] {
        [.essential: self.makeDefaultConfiguration()]
    }

    func testEndpointOverrideKeysAreIgnoredByDecodeAndApply() throws {
        // Catches: endpoint override keys change runtime endpoints beyond the compiled defaults.
        let defaults = self.makeDefaultConfiguration()
        var levels = self.makeLevelsDictionary()
        let bloomURL = URL(string: "https://bloom-override.example")!
        let json = """
        {
            "essential": {
                "pir_server_url": "https://override.example",
                "pir_privacy_pass_issuer_url": "https://issuer-override.example",
                "pir_authentication_token": "override-token",
                "bloom_params_url": "https://bloom-override.example"
            }
        }
        """

        let overrides = try JSONDecoder().decode(URLFilterLevelOverrides.self, from: Data(json.utf8))
        let applied = URLFilterLevelConfiguration.apply(overrides.essential, to: .essential, in: &levels)

        XCTAssertTrue(applied)
        XCTAssertEqual(levels[.essential]?.pirServerURL, defaults.pirServerURL)
        XCTAssertEqual(levels[.essential]?.pirPrivacyPassIssuerURL, defaults.pirPrivacyPassIssuerURL)
        XCTAssertEqual(levels[.essential]?.pirAuthenticationToken, "override-token")
        XCTAssertEqual(levels[.essential]?.bloomParamsURL, bloomURL)
    }

    func testApplyOverridesWithPartialFieldsFallsBackToDefaults() {
        // Catches: applying a token override without a bloom URL replaces the bloom default.
        let defaults = self.makeDefaultConfiguration()
        var levels = self.makeLevelsDictionary()
        let overrides = URLFilterLevelOverrides.Level(
            pirAuthenticationToken: "override-token",
            bloomParamsURL: nil
        )

        let applied = URLFilterLevelConfiguration.apply(overrides, to: .essential, in: &levels)

        XCTAssertTrue(applied, "Partial overrides must report that a field was applied")
        XCTAssertEqual(levels[.essential]?.pirAuthenticationToken, "override-token")
        XCTAssertEqual(levels[.essential]?.pirServerURL, defaults.pirServerURL)
        XCTAssertEqual(levels[.essential]?.pirPrivacyPassIssuerURL, defaults.pirPrivacyPassIssuerURL)
        XCTAssertEqual(
            levels[.essential]?.bloomParamsURL, defaults.bloomParamsURL,
            "Omitted override must keep the default bloom params URL"
        )
    }

    func testApplyOverridesWithAllFieldsOverridesEverything() {
        // Catches: applying overrides drops the token or bloom params URL.
        var levels = self.makeLevelsDictionary()
        let bloomURL = URL(string: "https://bloom-override.example")!
        let overrides = URLFilterLevelOverrides.Level(
            pirAuthenticationToken: "override-token",
            bloomParamsURL: bloomURL
        )

        let applied = URLFilterLevelConfiguration.apply(overrides, to: .essential, in: &levels)

        XCTAssertTrue(applied)
        XCTAssertEqual(levels[.essential]?.pirAuthenticationToken, "override-token")
        XCTAssertEqual(levels[.essential]?.bloomParamsURL, bloomURL)
    }

    func testApplyOverridesWithAllNilFieldsKeepsConfiguration() {
        // Catches: empty overrides report applied or change the configuration.
        let defaults = self.makeDefaultConfiguration()
        var levels = self.makeLevelsDictionary()
        let overrides = URLFilterLevelOverrides.Level()

        let applied = URLFilterLevelConfiguration.apply(overrides, to: .essential, in: &levels)

        XCTAssertFalse(applied, "Empty overrides must not report as applied")
        XCTAssertEqual(levels[.essential], defaults, "Empty overrides must not change the configuration")
    }

    func testApplyOverridesWithNilSkipsTheLevel() {
        let defaults = self.makeDefaultConfiguration()
        var levels = self.makeLevelsDictionary()

        let applied = URLFilterLevelConfiguration.apply(nil, to: .essential, in: &levels)

        XCTAssertFalse(applied, "Nil overrides must not report as applied")
        XCTAssertEqual(levels[.essential], defaults, "Nil overrides must not change the configuration")
    }

    func testApplyOverridesForMissingLevelReportsNotApplied() {
        // Catches: overrides insert a missing level or report applied.
        var levels: [URLFilterProtectionLevel: URLFilterLevelConfiguration] = [:]
        let overrides = URLFilterLevelOverrides.Level(
            pirAuthenticationToken: "override-token",
            bloomParamsURL: nil
        )

        let applied = URLFilterLevelConfiguration.apply(overrides, to: .essential, in: &levels)

        XCTAssertFalse(applied, "Applying overrides for a missing level must not crash or report as applied")
        XCTAssertTrue(levels.isEmpty, "Missing level must not be inserted by the override flow")
    }

    func testOverridesDecodeUsesSnakeCaseCodingKeys() throws {
        // Catches: snake_case CodingKeys drift from the dev-config field names.
        let json = """
        {
            "essential": {
                "bloom_params_url": "https://override.example",
                "pir_authentication_token": "override-token"
            },
            "safe": {}
        }
        """

        let overrides = try JSONDecoder().decode(URLFilterLevelOverrides.self, from: Data(json.utf8))

        XCTAssertEqual(overrides.essential?.pirAuthenticationToken, "override-token")
        XCTAssertEqual(overrides.essential?.bloomParamsURL, URL(string: "https://override.example")!)
        XCTAssertNotNil(overrides.safe, "An empty level object is decoded as present with all fields nil")
        XCTAssertNil(overrides.family)
    }

    func testOverridesDecodeRejectsMalformedLevel() throws {
        // Catches: a malformed bloom params URL is ignored instead of aborting the whole decode.
        let json = """
        {
            "essential": {
                "bloom_params_url": 12345,
                "pir_authentication_token": "override-token"
            }
        }
        """

        let overrides = try? JSONDecoder().decode(URLFilterLevelOverrides.self, from: Data(json.utf8))

        XCTAssertNil(overrides, "Malformed level must abort the whole override decode")
    }
}

// MARK: - Info.plist wiring

extension URLFilterLevelConfigurationTests {
    /// macOS 27.3+ rejects a runtime configuration that differs from the
    /// `Info.plist` values, so the plist must expand the same build settings
    /// the runtime reads through `BuildConfig`.
    func testAppInfoPlistExpandsTheBuildConfigEndpoints() throws {
        let repoRoot = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent()  // URLFilterTests
            .deletingLastPathComponent()  // AdguardMiniTests
            .deletingLastPathComponent()  // AdguardMini
            .deletingLastPathComponent()  // repo root
        let plistURL = repoRoot
            .appendingPathComponent("AdguardMini")
            .appendingPathComponent("AdguardMini")
            .appendingPathComponent("Info.plist")

        let data = try Data(contentsOf: plistURL)
        let plist = try XCTUnwrap(
            try PropertyListSerialization.propertyList(from: data, format: nil) as? [String: Any],
            "Info.plist at \(plistURL.path) is not a dictionary"
        )
        let configuration = try XCTUnwrap(
            plist["NSPIRConfiguration"] as? [String: Any],
            "Info.plist must declare a top-level NSPIRConfiguration dictionary"
        )

        XCTAssertEqual(configuration["PIRServerURL"] as? String, "$(AG_PIR_SERVER_URL)")
        XCTAssertEqual(configuration["PrivacyPassIssuerURL"] as? String, "$(AG_PIR_ISSUER_URL)")
    }
}
