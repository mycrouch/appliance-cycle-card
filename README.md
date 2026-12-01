# Appliance Cycle Card

A Home Assistant Lovelace card for a washing machine, dryer or dishwasher: a drawn appliance (the drum spins while it runs, the dishwasher door opens), cycle progress with phases and finish time, the last result or error, start/stop/power controls and energy. Built for LG ThinQ appliances; works with any integration that exposes similar entities.

| Wide | Phone |
| --- | --- |
| ![Wide](images/wide.png) | ![Narrow](images/narrow.png) |

## Features

- **Running:** minutes left, finish time, a progress bar from remaining vs total time, and phases (Wash → Rinse → Spin → End; Dry → Cool → End; Wash → Rinse → Dry → End) from the current status.
- **Idle:** the last notification ("Washing complete · 51 min ago") for up to a week; an error event shows as a red chip for a day.
- **Controls:** Start and Stop via the operation select (Start is only enabled while Remote Start is on, as LG requires), Power, and a "done in" stepper for delayed end.
- **Dishwasher extras:** door, current cycle, delayed start, rinse refill needed, machine-clean reminder, softening level.
- **Live power** in the header from a smart plug, **energy** footer (yesterday, this month, last month).
- **GUI editor.**

## Installation

### HACS (custom repository)

1. In HACS, open the menu and choose **Custom repositories**.
2. Add `https://github.com/mycrouch/appliance-cycle-card` with the type **Dashboard**.
3. Install **Appliance Cycle Card** and reload your browser.

### Manual

Copy `appliance-cycle-card.js` to `/config/www/` and add it as a dashboard resource (`/local/appliance-cycle-card.js`, type **JavaScript module**).

## Configuration

```yaml
type: custom:appliance-cycle-card
kind: washer                 # washer, dryer or dishwasher
name: Washing machine
brand: LG
status: sensor.washing_machine_current_status
power_switch: switch.washing_machine_power
operation: select.washing_machine_operation
remaining: sensor.washing_machine_remaining_time
total: sensor.washing_machine_total_time
delayed_end: number.washing_machine_delayed_end
remote_start: binary_sensor.washing_machine_remote_start
notification: event.washing_machine_notification
error: event.washing_machine_error
cycles: sensor.washing_machine_cycles
energy:
  yesterday: sensor.washing_machine_energy_yesterday
  month: sensor.washing_machine_energy_this_month
  last_month: sensor.washing_machine_energy_last_month
```

Dishwasher-only options: `door`, `cycle`, `delayed_start`, `rinse_refill`, `clean_reminder`, `softening`. Any card: `power` (a W sensor), `error_hours` (24), `notify_days` (7).

## Licence

MIT
