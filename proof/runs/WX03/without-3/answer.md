# OPKC and OPLA: six-hour weather assessment

**Window:** about 11:50–17:50 UTC (16:50–22:50 PKT), 30 December 2026. This is for a simulation only and is not aviation dispatch advice.

## Decision

| Airport | Decision now | Reason | Outlook in the window |
|---|---|---|---|
| **Karachi (OPKC)** | **HOLD** | Visibility is 4,000 m, and temporary 27 kt wind is forecast | Possible GO after about 13:30 UTC, but only if a new report clears it |
| **Lahore (OPLA)** | **HOLD** | Visibility is 4,000 m and forecast to stay there | HOLD for the whole window |

**ABORT is not triggered at either airport.** No thunderstorm appears in the airport reports, the airport forecasts or the SIGMETs (international severe-weather warnings) I checked. Pakistan's own warning pages could not be read.

## Evidence against your thresholds

| Check | Karachi (OPKC) | Lahore (OPLA) |
|---|---|---|
| **Observed wind, 11:30 UTC** | 050° at 15 kt, no gust reported | 320° at 4 kt, no gust reported |
| **Observed visibility, 11:30 UTC** | 4,000 m in haze: **below 5 km** | 4,000 m in haze: **below 5 km** |
| **Two-hour trend, to about 13:30 UTC** | Temporarily 050° at 27 kt: **above 25 kt** | No significant change |
| **Airport forecast wind, 12:00–18:00 UTC** | 050° at 8 kt, gusts 18 kt | 330° at 4 kt, no gusts forecast |
| **Airport forecast visibility, 12:00–18:00 UTC** | 5,000 m in haze: exactly at the limit | 4,000 m in haze: **below 5 km** |
| **Just after the window** | 4,000 m from 18:00 UTC | 2,500 m in mist, developing 20:00–22:00 UTC |
| **Thunderstorm** | None reported or forecast | None reported or forecast |
| **SIGMET for the airport's flight region** | None found | None found |

The 27 kt at Karachi is forecast as sustained wind, not as a gust. I count it as breaching your gust limit because the sustained wind alone would exceed 25 kt.

## Where the sources disagree

- **Karachi wind:** The airport forecast (8 kt, gusts 18 kt) is milder than the 15 kt observed and the 27 kt trend. I used the trend because it is newer and more cautious.
- **Visibility:** The Open-Meteo model shows about 20.7 km at Karachi and 7.2–7.9 km at Lahore. Both airports were reporting 4 km in haze, so I did not use the model for visibility.
- **Model wind, 12:00–17:00 UTC:**

| Model | Karachi | Lahore |
|---|---|---|
| Open-Meteo peak gust | 21 kt | 6 kt |
| MET Norway sustained wind (no gust data) | 10–11 kt | About 4 kt |

- **Storm potential:** Open-Meteo shows zero storm energy (CAPE) and 0% rain probability at both airports.

## Plan for each airport

**Karachi (OPKC): HOLD, then reassess**
1. Hold until at least 13:30 UTC (18:30 PKT), when the current wind trend expires.
2. Check each new half-hourly report. Move to GO only if all of these are true:
   - Visibility is 5,000 m or more.
   - Wind and gusts are 25 kt or less.
   - The trend shows no breach of either limit.
   - No thunderstorm or relevant SIGMET is active.
3. Finish before 18:00 UTC (23:00 PKT), when visibility is forecast to fall to 4,000 m. The forecast sits exactly on your limit, so there is no margin.
4. If the conditions are not met, stay on HOLD.

**Lahore (OPLA): HOLD for the full window**
1. Do not plan a GO in this window. Wind is well within limits, but visibility is not.
2. Reconsider only if a new report shows 5,000 m or more and an amended forecast supports it.
3. Do not count on a delay overnight. Visibility may temporarily drop to 1,000 m between 01:00 and 05:00 UTC on 31 December. The forecast stays below 5 km through its end at 18:00 UTC that day.

**Both airports:** Change to ABORT if a report shows an active severe thunderstorm, or a SIGMET for one covers the airport.

## Evidence timestamps

Read times are approximate, because my tools do not log exact times.

| Source | Issued or valid (30 Dec, UTC) | Read (UTC) |
|---|---|---|
| [Airport reports (METAR)](https://aviationweather.gov/api/data/metar?ids=OPKC,OPLA&format=raw&hours=0) | Observed 11:30 | About 11:50 |
| [Airport forecasts (TAF)](https://aviationweather.gov/api/data/taf?ids=OPKC,OPLA&format=raw) | Issued 11:00, valid 12:00 to 18:00 on 31 Dec | About 11:50 |
| [International SIGMETs](https://aviationweather.gov/api/data/isigmet?format=raw) | Latest received 11:50 | About 11:50 |
| [Open-Meteo model](https://api.open-meteo.com/v1/forecast?latitude=24.9065,31.5216&longitude=67.1608,74.4036&current=temperature_2m,wind_speed_10m,wind_gusts_10m,visibility,weather_code&hourly=wind_speed_10m,wind_gusts_10m,visibility,weather_code,cape,precipitation_probability&wind_speed_unit=kn&forecast_hours=9&timezone=UTC) | Current values at 11:45; run time not given | About 11:50 |
| MET Norway model: [Karachi](https://api.met.no/weatherapi/locationforecast/2.0/complete?lat=24.9065&lon=67.1608), [Lahore](https://api.met.no/weatherapi/locationforecast/2.0/complete?lat=31.5216&lon=74.4036) | Updated 11:23 | About 11:50 |

**Raw airport reports**
- `METAR OPKC 301130Z 05015KT 4000 HZ NSC 22/M09 Q1020 TEMPO 05027KT`
- `METAR OPLA 301130Z 32004KT 4000 HZ NSC 15/03 Q1021 NOSIG RMK QFE995 A30.17`

## What I could not confirm

- **Pakistan Meteorological Department warnings:** Both official sites refused access (errors 503 and 403), so a local wind, fog or storm warning could exist that I did not see. This does not change either HOLD. Check it before any GO, because your rule requires all essential evidence.
- **Live lightning or radar data:** I did not obtain any. "No active thunderstorm" rests on the 11:30 reports, the forecasts and the SIGMET check.
- **Airport notices and operating status:** I did not check these, as they were outside the request.

**Telegraph spend:** $0.00 of the $0.25 budget. I made no paid queries because the primary aviation sources were free.
