# Solvis for Gladys Assistant

Reads a **Solvis heating** (SolvisMax, SolvisBen with the **SolvisControl 2**
regulation) in local, without any cloud, through the web interface of the
regulation (SolvisRemote), and brings it into
[Gladys Assistant](https://gladysassistant.com): buffer, hot water, solar,
outdoor, flow and room temperatures, flow rates, pumps, mixers and burner
(outputs A1 to A14), burner hours and starts, solar yield and power.
Read-only.

> **Developed without the hardware: feedback welcome.** Tested against a real
> measurement frame of a SolvisMax served by a test server with the same HTTP
> Digest login, not against a regulation.

## Features

- One device per regulation, one feature per measurement ticked in the
  configuration (40 to choose from, by the code of the terminal: S1, A12…);
  temperature sensors that are not wired (250 °C) are left out.
- The container reads the regulation itself, every minute by default, and
  only sends what changed.
- Widget **Solvis regulation**: four temperatures and a status list.
- Scene triggers: **Regulation unreachable**, **Regulation readable again**,
  **Sensor fault** (a sensor that stops reading). Scene action: **Read a
  Solvis measurement**.
- Actions: **Test the connection**, **List the connected sensors**.
- Feature names and messages in English, French, German and Spanish.

## Requirements

- A Solvis heating with the SolvisControl 2 regulation and its web access
  (SolvisRemote), its user name and password.
- Gladys 5.1 or later on the same local network.

## Installation

In Gladys: **Integrations → Install from GitHub**, address
`https://github.com/guim31/gladys-solvis`. Then enter the address, user name
and password of the regulation in the **Configuration** tab and add the
regulation from the **Discovery** tab. The full guide is in
[`docs/en.md`](docs/en.md) ([fr](docs/fr.md), [de](docs/de.md),
[es](docs/es.md)).

## How it works

- `GET /sc2_val.xml` on the regulation, behind HTTP Digest authentication
  (MD5, qop `auth`; Basic accepted when asked), answers
  `<xml><data>AA5555AA…</data></xml>`: one string of little-endian
  hexadecimal values (temperatures in tenths of °C, outputs 0 to 100,
  counters). `src/solvis/frame.js` documents the positions.
- An unwired temperature sensor reads 2500 (250.0 °C), an unfitted room
  sensor exactly 0: both are "not connected", never published.
- The device is published with `should_poll: false`: the container polls on
  its own timer; the core's `onPoll` is only a fallback.
- Two failed readings in a row mark the regulation unreachable.

## Limitations

- One regulation per integration, read-only.
- The role of a terminal depends on how the heating was wired and
  configured: names follow a usual SolvisMax with solar and fresh-water
  station.
- The burner counters (Z1 to Z4) and the unit of the hot water flow (S18)
  are described by some of the community projects only.
- The SolvisControl 3 is not known to serve `sc2_val.xml`.
- Developed without the hardware (see above).

## Development

Node.js 22+, ESM, no build step. The only runtime dependency is
[`@gladysassistant/integration-sdk`](https://github.com/GladysAssistant/integration-sdk-js).

```bash
npm install
npm test              # node --test: fake Gladys (SDK) + fake SolvisRemote on 127.0.0.1
npm run lint
npm run format:check
npx github:GladysAssistant/integration-store .   # store validator
```

```
index.js                  SDK wiring (src/app.js registers the handlers)
src/app.js                handlers: discovery, actions, scene action, widget, lifecycle
src/regulation.js         discovery, reading cycle, triggers, actions
src/poller.js             the container's own refresh timer
src/channels.js           the measurements of the frame, their names
src/devices.js            regulation -> Gladys device, features and states
src/widgets.js            "Solvis regulation" dashboard widget
src/solvis/client.js      HTTP client with Digest authentication
src/solvis/frame.js       parser of the sc2_val.xml frame
src/i18n.js               every text, in four languages
test/                     node --test; fixtures/sc2_val.xml: a real frame
```

`test/gladys-rules.test.js` checks every discovered device against the
category/type table extracted from the Gladys core.

Releases are made by the **Release** workflow (Actions → Release); never edit
the versions by hand. See [`CLAUDE.md`](CLAUDE.md) for the project rules.

## Credits

The frame layout was cross-checked between three community projects, all MIT
licensed; their code is not copied:

- [SolvisSmartHomeServer](https://github.com/GollmerSt/SolvisSmartHomeServer)
  by GollmerSt (positions and roles of the channels, `control.xml`);
- [sc2xmlreader](https://github.com/Lurchi70/sc2xmlreader_pypi_package) and
  [ha-solvis-heating](https://github.com/Lurchi70/ha-solvis-heating) by
  Lurchi70 (burner counters; the real frame of `test/fixtures/sc2_val.xml`
  comes from its tests);
- [SolvisRemoteFetcher](https://github.com/okrause/SolvisRemoteFetcher) by
  Oliver Krause.

Cover: the official Solvis logo, from [solvis.de](https://www.solvis.de/).

## Disclaimer

This project is not affiliated with, endorsed or sponsored by Solvis.
"Solvis", "SolvisMax", "SolvisBen", "SolvisControl" and "SolvisRemote" are
trademarks of their owners.

## License

[Apache-2.0](LICENSE).
