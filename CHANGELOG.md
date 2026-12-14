# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.0.0] - 2026-12-14

### Added

- Solvis heating (SolvisMax, SolvisBen, SolvisControl 2 regulation) read
  locally from the web interface (SolvisRemote), with HTTP Digest login.
- One device per regulation: buffer, hot water, solar, outdoor, flow and room
  temperatures, hot water and solar flow rates, outputs A1 to A14 (pumps,
  mixers, burner), burner hours and starts, solar yield and power; the
  measurements to import are chosen in the configuration, unwired sensors are
  left out.
- Widget "Solvis regulation", scene triggers "Regulation unreachable",
  "Regulation readable again" and "Sensor fault", scene action "Read a Solvis
  measurement", actions "Test the connection" and "List the connected
  sensors".
- Feature names, messages and documentation in English, French, German and
  Spanish.

[Unreleased]: https://github.com/guim31/gladys-solvis/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/guim31/gladys-solvis/releases/tag/v1.0.0
