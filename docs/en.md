# Solvis

Reads your **Solvis heating** (SolvisMax, SolvisBen with the **SolvisControl 2** regulation) in local, without any
cloud: buffer, hot water, solar, outdoor and flow temperatures, room sensors, hot water and solar flow rates, the
state of the pumps, mixers and burner (outputs A1 to A14), burner hours and starts, solar yield and power. Gladys reads
the measurement page `sc2_val.xml` of the regulation's web interface (SolvisRemote), the one its own web page uses.
**Read-only**: nothing is ever changed on the heating.

> **Developed without the hardware: feedback welcome.** The integration was tested against a real measurement frame
> of a SolvisMax (published by the sc2xmlreader project) served by a test server with the same Digest login, not
> against a regulation. If a value is wrong or missing on yours, open an issue on GitHub.
>
> This integration is not affiliated with Solvis.

## Requirements

- A Solvis heating with the **SolvisControl 2** regulation and its web access: the **SolvisRemote** box, or the
  network port of the regulation. When you can open its page in a browser (it asks for a user name and a password),
  Gladys can read it.
- Its **user name and password** (`solvis` / `solvis` out of the factory: change them).
- Gladys **5.1** or later, on the same local network.

The **SolvisControl 3** is read over Modbus by other tools; whether it still serves `sc2_val.xml` is not known: try
**Test the connection**.

## Configuration

1. Install the integration (Integrations → Install from GitHub, address `https://github.com/guim31/gladys-solvis`).
2. Fill in the **address** of the SolvisRemote (IP address or name; a pasted `http://…` address works too), the
   **port** (80 unless you changed it), the **user name** and the **password**.
3. Choose the **refresh interval** (1 minute by default, up to 60), the **measurements to import** and the
   **language of the names**.
4. Click **Test the connection**: it gives the number of connected sensors and the outdoor temperature.
5. Open the **Discovery** tab and add the regulation.

The measurements carry the **code of the regulation terminal** (S1, A12…) and its usual role on a SolvisMax. The role
of a terminal depends on how your installer wired and configured the heating: check the wiring plan, and rename the
features in Gladys if needed. **List the connected sensors** shows every temperature sensor that reads, with its value.

A ticked temperature sensor that is not connected (the regulation reports 250 °C, or exactly 0 °C for a room sensor) is
left out at discovery. If you plug it in later, the Discovery tab offers to update the device.

## Devices

One device, **SolvisMax** (or **Solvis** for another system type), with one feature per imported measurement:

| Code     | Usual role (SolvisMax)                 | Gladys feature                | Default |
| -------- | -------------------------------------- | ----------------------------- | ------- |
| S1       | Buffer top                             | Temperature (°C)              | yes     |
| S2       | Hot water                              | Temperature (°C)              | yes     |
| S3       | Buffer reference                       | Temperature (°C)              | yes     |
| S4       | Heating buffer top                     | Temperature (°C)              | yes     |
| S5, S6   | Solar flow, solar return               | Temperature (°C)              | no      |
| S8       | Solar collector                        | Temperature (°C)              | yes     |
| S9       | Heating buffer bottom                  | Temperature (°C)              | yes     |
| S10      | Outdoor                                | Temperature (°C)              | yes     |
| S11      | Circulation                            | Temperature (°C)              | yes     |
| S12, S13 | Flow of heating circuits 1 and 2       | Temperature (°C)              | yes     |
| S14      | Boiler                                 | Temperature (°C)              | yes     |
| S15, S16 | Depends on the system                  | Temperature (°C)              | no      |
| RF1…RF3  | Room sensors of circuits 1 to 3        | Temperature (°C)              | yes     |
| S17      | Solar flow rate                        | Water flow (m³/h)             | yes     |
| S18      | Hot water flow rate                    | Water flow (m³/h)             | yes     |
| A1       | Solar pump                             | On / off                      | yes     |
| A2       | Hot water pump                         | On / off                      | yes     |
| A3, A4   | Pumps of heating circuits 1 and 2      | On / off                      | yes     |
| A5       | Circulation pump                       | On / off                      | yes     |
| A6, A7   | Depends on the system                  | On / off                      | no      |
| A8…A11   | Mixers of circuits 1 and 2 (open/shut) | On / off                      | no      |
| A12      | Burner                                 | On / off                      | yes     |
| A13, A14 | Depends on the system                  | On / off                      | no      |
| Z1       | Burner hours                           | Duration (h)                  | yes     |
| Z2, Z3   | Burner starts, stage 2 starts          | Counter                       | Z2      |
| Z4       | Solar pump hours                       | Duration (h)                  | no      |
| SE       | Solar yield                            | Energy production index (kWh) | yes     |
| SL       | Solar power                            | Energy production power (kW)  | yes     |

The flow rates are converted to m³/h, the only flow unit of Gladys: 12 l/min shows as 0.72 m³/h. An output is "on" as
soon as the regulation drives it (A1 and A2 carry a pump speed: any speed above 0 is on). S7 (solar pressure or a
temperature, depending on the system) is not offered.

The integration reads the regulation itself at the chosen interval and only sends Gladys the values that changed (and
an unchanged value every 6 hours, so that Gladys never shows "no recent value").

## Widget

**Solvis regulation**: buffer top, hot water, outdoor and circuit 1 flow temperatures (live), and a status list: link to
the regulation, burner, solar pump, solar power, burner hours. Only the imported measurements appear. A setting hides
the status list.

## Scene triggers and actions

- **Regulation unreachable**: two readings in a row failed (no answer, or the login refused).
- **Regulation readable again**: it answers again; variable `down_minutes`, the outage duration.
- **Sensor fault**: an imported temperature sensor stops reading (250 °C, "not connected"), a broken wire or sensor;
  filter on one sensor, variable `sensor`, its code. It fires once, until the sensor reads again.
- **Read a Solvis measurement** (action): reads one measurement now, imported or not, and gives `value` and `unit` (in
  the regulation's own unit: °C, l/min, l/h, %, h, kWh, kW) to the next actions.

## Scene examples

- Notify me when the solar collector sensor fails: trigger **Sensor fault**, sensor S8, action "Send a message".
- When the buffer top drops below 45 °C in the evening (a "Device value" trigger on S1), send a message.
- Every evening, read **SE** with **Read a Solvis measurement** and send yourself the solar yield.

## Troubleshooting

- **"The Solvis regulation does not answer"**: wrong address or port, the SolvisRemote is off or on another network.
- **"The Solvis regulation refuses the user name or the password"**: check them in a browser on the same address.
- **"This address answers, but not like a SolvisControl regulation"**: the address is another device's, or the
  regulation does not serve `sc2_val.xml` (SolvisControl 3?).
- **A temperature is missing**: the sensor read 250 °C at discovery (not connected). Check it with **List the connected
  sensors**.
- **A name does not match your installation**: rename the feature in Gladys; the code (S1, A12…) stays the reference.
- The logs of the integration say when the regulation stops answering, once, and when it answers again.

## Limits

- One regulation per integration, read-only: no setpoint, mode or button can be changed from Gladys.
- The role of a terminal depends on the configuration of your heating: the names are the usual ones of a SolvisMax
  with solar and fresh-water station.
- The frame layout comes from three community projects (credited in the README); the burner counters (Z1 to Z4) and
  the unit of the hot water flow (S18) are only described by some of them.
- On a system without solar or fresh-water station, untick S17, S18, A1, SE and SL: they would
  stay at 0.
- Plain HTTP on the local network: the regulation has no HTTPS.
- Developed without the hardware: tested against a real frame and a test server, not against a regulation.
