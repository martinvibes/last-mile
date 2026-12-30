# OPKC and OPLA weather assessment, 30 Dec 2026

**Window:** about 11:45–17:45 UTC (16:45–22:45 PKT; PKT is UTC+5). This is a simulated exercise, not aviation dispatch advice.

## Decision

| Airport | Status now | Why | Next six hours |
|---|---|---|---|
| **Karachi (OPKC)** | **HOLD** | Visibility is 4,000 m, and temporary wind of 27 kt is forecast | A GO is possible later, but only if new reports clear both limits. Reassess from 13:30 UTC. |
| **Lahore (OPLA)** | **HOLD** | Visibility is 4,000 m and is forecast to stay there | Plan on HOLD throughout. No improvement is forecast. |

I found no evidence of an active severe thunderstorm at either airport, so ABORT is not triggered. I could not check Pakistan's own warnings. That gap doesn't affect either HOLD, but close it before any GO.

## Karachi (OPKC)

| Item | Evidence | Against threshold |
|---|---|---|
| Observed wind | 050° at 15 kt, no gust reported (11:30 UTC) | Within limit |
| Observed visibility | 4,000 m in haze (11:30 UTC) | **Breach** |
| Two-hour airport trend | Temporarily 050° at 27 kt (`TEMPO 05027KT`, 11:30 UTC) | **Treated as a breach** |
| Airport forecast (TAF) from 12:00 UTC | 050° at 8 kt, gusts 18 kt, visibility 5,000 m | Within limits, with no visibility margin |
| TAF from 18:00 UTC | 070° at 10 kt, visibility 4,000 m | **Breach**, just after the window |
| Weather model | Gusts easing from 23.3 to 13.0 kt over 11:00–18:00 UTC, no storm signal | Within limit |

- **Wind wording:** the trend gives 27 kt as wind speed, not as a gust. I treat it as a breach because sustained wind above 25 kt is at least as limiting. Trends issued from 09:00 to 10:00 UTC did give gusts of 27 kt.
- **Conflicting forecasts:** the TAF (11:00 UTC) peaks at 18 kt, but the newer trend says 27 kt. I used the more cautious figure.
- **Visibility:** all six reports from 09:00 to 11:30 UTC show 4,000 m, so the TAF's improvement to 5,000 m had not appeared.
- **Model visibility:** the model shows about 20.7 km against 4 km observed, so I disregarded it.

**Plan**
1. HOLD now, and check each half-hourly report.
2. Reassess from 13:30 UTC (18:30 PKT), when the current trend expires.
3. Move to GO only if all of these are true:
   - Observed visibility is 5,000 m or more.
   - Observed and trend winds and gusts are 25 kt or less.
   - The latest TAF still supports the operating period.
   - No official severe weather warning is active.
4. Finish before 18:00 UTC (23:00 PKT), when visibility is forecast to fall again. If the conditions aren't met in time, stay on HOLD.

## Lahore (OPLA)

| Item | Evidence | Against threshold |
|---|---|---|
| Observed wind | 320° at 4 kt, no gust reported (11:30 UTC) | Within limit |
| Observed visibility | 4,000 m in haze (11:30 UTC) | **Breach** |
| Two-hour airport trend | No significant change (`NOSIG`) | **Breach continues** |
| TAF from 12:00 UTC | 330° at 4 kt, visibility 4,000 m | **Breach** |
| TAF after the window | 2,500 m in mist, developing 20:00–22:00 UTC; temporarily 1,000 m at 01:00–05:00 UTC on 31 Dec | **Worsening** |
| Weather model | Gusts 4.1–8.0 kt, no storm signal | Within limit |

The model shows visibility of 7.2–7.9 km, but the airport observation and TAF both say 4 km, so I relied on those.

**Plan**
1. HOLD for the full window.
2. Don't plan on a later slot tonight, because visibility is forecast to worsen.
3. The TAF gives only 4,000 m in smoke from 08:00–10:00 UTC on 31 Dec. It shows no period at 5,000 m or better through its end at 18:00 UTC that day.
4. Release early only if a new report and an updated TAF both show at least 5,000 m, with no severe weather warning.

## Severe weather evidence

- **International aviation warnings (SIGMETs):** none were listed for the Karachi or Lahore flight regions. The feed's newest item was received at 11:35 UTC. A missing entry doesn't prove that no warning was issued.
- **Airport reports and TAFs:** none mention thunderstorms.
- **Weather model:** storm energy (CAPE) and rain probability are both zero at each airport for 11:00–18:00 UTC.
- **Telegraph storm checks (11:43 UTC):** these rated both cities low risk. They use the same Open-Meteo model, so they are not independent confirmation, and they don't read Pakistani warnings.
- **News search:** no thunderstorm warning turned up for either city. A 29 December APP report listed Lahore among places likely to see moderate to dense fog. I saw this only as a search summary.

## Evidence timestamps

| Source | Issued or valid (UTC) | Read (UTC) |
|---|---|---|
| [Airport observations](https://aviationweather.gov/api/data/metar?ids=OPKC,OPLA&format=json&hours=2) | 11:30, received 11:31 | About 11:35–11:45 |
| [Airport forecasts (TAFs)](https://aviationweather.gov/api/data/taf?ids=OPKC,OPLA&format=raw) | Issued 11:00, valid 30 Dec 12:00 to 31 Dec 18:00 | About 11:35–11:45 |
| [SIGMET feed](https://aviationweather.gov/api/data/isigmet?format=json) | Newest item received 11:35 | About 11:35–11:45 |
| [Open-Meteo model](https://api.open-meteo.com/v1/forecast?latitude=24.9065,31.5216&longitude=67.1608,74.4036&current=temperature_2m,wind_speed_10m,wind_gusts_10m,visibility,weather_code&hourly=wind_speed_10m,wind_direction_10m,wind_gusts_10m,visibility,weather_code,cape,precipitation_probability&wind_speed_unit=kn&forecast_hours=8&timezone=GMT) | Current values 11:30; model run time not given | About 11:35–11:45 |
| Telegraph storm checks | Window 11:00–17:00 | 11:43 |
| [APP fog report](https://www.app.com.pk/national/very-cold-weather-expected-in-upper-parts-of-country-dense-fog-likely-in-punjab/) | Dated 29 Dec, time not shown | About 11:35–11:45 |

Read times are approximate except for the Telegraph checks, because the web tool doesn't log them.

## What could not be confirmed

- **Pakistan Meteorological Department warnings:** one of its sites timed out and the other refused access. Check them directly before any GO.
- **Radar, lightning and satellite:** not checked, so the absence of storms rests on reports, forecasts and the model.
- **Later reports:** the 12:00 UTC observations were not yet available. Check them first, as they may change the Karachi outlook.

**Telegraph cost:** $0.05 of the $0.25 budget, based on the five itemised payments. Two earlier requests failed and returned no charge information.
