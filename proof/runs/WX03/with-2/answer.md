# Weather assessment: Karachi (OPKC) and Lahore (OPLA)

**Window:** 30 Dec 2026, about 11:46–17:46 UTC (16:46–22:46 Pakistan time, PKT)

*This is for a simulated fleet and uses your illustrative thresholds. It is not aviation dispatch advice.*

## Decision

| Airport | Status | Reason | Chance of GO in the window |
|---|---|---|---|
| **Karachi** | **HOLD** | Visibility is 4 km, and 27 kt wind is possible at times until about 13:30 UTC | Possible but marginal: forecast visibility is exactly 5 km |
| **Lahore** | **HOLD** | Visibility is 4 km now and forecast to stay there | None on the current forecast |

I found no active or forecast thunderstorm at either airport, so ABORT is not triggered.

## Evidence against thresholds

| Check | Karachi | Lahore |
|---|---|---|
| Observed wind, 11:30 UTC | 050° at 15 kt | 320° at 4 kt |
| Observed gusts | None reported | None reported |
| Short-term trend (2 hours from 11:30) | **Temporarily 27 kt** | No significant change |
| Airport forecast (TAF) wind, from 12:00 UTC | 8 kt, gusts 18 kt | 4 kt, no gusts |
| **Gusts above 25 kt?** | **Treated as a breach until 13:30 UTC**, then no | No |
| Observed visibility | **4,000 m, haze** | **4,000 m, haze** |
| Forecast visibility in the window | 5,000 m, haze | **4,000 m, haze** |
| **Visibility below 5 km?** | **Yes now**; forecast sits on the limit | **Yes, now and throughout** |
| Thunderstorm in observation or forecast | None | None |
| SIGMET (severe weather warning) | None for the airport or region | None for the airport or region |

**Points that affect the decision**
- **Karachi's 27 kt is coded as wind, not a gust.** I treat it as a breach because gusts would be at least that strong. Trends issued from 09:00 to 10:00 UTC did code it as a gust (17 kt gusting 27).
- **Karachi's two forecasts disagree.** The 11:30 trend allows 27 kt, while the 11:00 airport forecast peaks at 18 kt. I used the more cautious figure while the trend is valid.
- **Haze is persistent.** Both airports reported 4,000 m in every half-hourly report from 09:00 to 11:30 UTC.

## Plan

**Karachi: HOLD, with a conditional release**
1. Hold until at least 13:30 UTC (18:30 PKT), when the current wind trend expires.
2. Check each new half-hourly report. Change to GO only if all of these are true:
   - Observed visibility is 5,000 m or more. I suggest two consecutive reports, as the forecast has no margin.
   - Observed and trend winds and gusts are 25 kt or less.
   - There is no thunderstorm or relevant SIGMET.
   - The airport forecast is still current and within limits.
3. Finish before 18:00 UTC (23:00 PKT), when visibility is forecast to fall back to 4,000 m. It may temporarily drop to 2,000 m in smoke from 00:00 to 05:00 UTC.
4. If this window is missed, the next forecast return to 5,000 m is between 05:00 and 07:00 UTC on 31 Dec (10:00–12:00 PKT).

**Lahore: HOLD for the full window**
1. Do not plan a release in this window, and replan the operation.
2. Conditions are forecast to worsen: 2,500 m in mist from 20:00–22:00 UTC, and temporarily 1,000 m from 01:00 to 05:00 UTC on 31 Dec.
3. The forecast never reaches 5 km before it ends at 18:00 UTC on 31 Dec. Reassess only if an amended forecast or a report shows 5,000 m or more.

**Both airports:** change to ABORT if a severe thunderstorm is reported or a thunderstorm SIGMET covers the airport. If a report or forecast is missing or out of date, stay on HOLD.

## Evidence timestamps (UTC, 30 Dec 2026)

| Evidence | Issued or observed | Read |
|---|---|---|
| [Airport reports (METAR), both](https://aviationweather.gov/api/data/metar?ids=OPKC,OPLA&format=json&hours=1) | 11:30 (received 11:31:28) | Karachi 11:46:04, Lahore 11:46:11 |
| [Airport forecasts (TAF), both](https://aviationweather.gov/api/data/taf?ids=OPKC,OPLA&format=json) | 11:00, valid 30 Dec 12:00 to 31 Dec 18:00 | Karachi 11:41:44, Lahore 11:41:47 |
| [International SIGMET list](https://aviationweather.gov/api/data/isigmet?format=json) | Live list, no single issue time | 11:41:43 |
| [MET Norway, Karachi](https://api.met.no/weatherapi/locationforecast/2.0/complete?lat=24.902&lon=67.139): dry, wind up to 21 km/h (11 kt) | 11:24:00 | 11:41:44 |
| [MET Norway, Lahore](https://api.met.no/weatherapi/locationforecast/2.0/complete?lat=31.522&lon=74.404): dry, wind up to 8 km/h (4 kt) | 11:23:56 | 11:41:47 |

Read times come from the Telegraph service "last-mile-forecast". I also read the airport reports, forecasts and SIGMET list directly from aviationweather.gov, and they matched. Those direct reads carried no timestamp.

**Source text**
- `METAR OPKC 301130Z 05015KT 4000 HZ NSC 22/M09 Q1020 TEMPO 05027KT`
- `TAF OPKC 301100Z 3012/3118 05008G18KT 5000 HZ NSC FM301800 07010KT 4000 HZ NSC TEMPO 3100/3105 04008KT 2000 FU NSC BECMG 3105/3107 06008G18KT 5000 HZ NSC`
- `METAR OPLA 301130Z 32004KT 4000 HZ NSC 15/03 Q1021 NOSIG RMK QFE995 A30.17`
- `TAF OPLA 301100Z 3012/3118 33004KT 4000 HZ FEW040 SCT100 TX16/3110Z TN05/3102Z BECMG 3020/3022 VRB02KT 2500 BR FEW040 SCT100 TEMPO 3101/3105 00000KT 1000 BR BECMG 3108/3110 32006KT 4000 FU FEW040 SCT100`

## Gaps and their effect
- **Pakistan Meteorological Department:** its forecast page did not respond, so I could not check local warnings at source. A search summary of [a 30 Dec report on Sindh](https://www.nation.com.pk/30-Dec-2026/cold-dry-weather-forecast-sindh) describes cold, dry weather; I did not open the article. This does not change either HOLD, but check for local warnings before any GO.
- **Radar and lightning:** not checked. The no-thunderstorm finding rests on the airport reports, forecasts and SIGMET list.
- **Validity:** this is a snapshot. A new airport report is due about every 30 minutes, and the next one (12:00 UTC) replaces the observations here.

**Telegraph spend:** $0.02 of the $0.25 limit.
