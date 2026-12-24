# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.1.1] - 2026-12-24

### Security

- Runtime dependency `ws` updated to 8.23.4 (GHSA-37g9-w4hg-h9qr: memory exhaustion through unbounded automatic pong replies).

## [1.1.0] - 2026-12-18

### Added

- Smart #1 / #3 / #5 integration: one device per vehicle of the Hello Smart account (battery level, range, charging, plugged in, charging power), read from the Smart cloud.
- Scene triggers `charging_started`, `charging_finished` and `battery_low`, scene action `refresh_vehicle` and dashboard widget `vehicle_status`.
- Descriptions and texts in English, French, German and Spanish.

### Changed

- `@gladysassistant/integration-sdk` checked against the latest release (0.16.1).

### Removed

- The demo devices, weather provider, scene entries and widget of the template.

[Unreleased]: https://github.com/gboulvin/gladys-smart-1-3-5/compare/v1.1.1...HEAD
[1.1.1]: https://github.com/gboulvin/gladys-smart-1-3-5/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/gboulvin/gladys-smart-1-3-5/releases/tag/v1.1.0
