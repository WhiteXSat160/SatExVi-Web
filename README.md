# SatExVi-Web

Public static frontend for the SatExVi satellite catalog.

## Public contents

- `index.html`: responsive satellite catalog explorer.
- `data/satellites.json`: sanitized catalog snapshot published from the private source project.
- `scripts/validate_public_site.py`: validates the public dataset and frontend data contract.
- `.github/workflows/validate-site.yml`: runs catalog checks and JavaScript syntax validation on pushes and pull requests.

The source extractor, raw LyngSat captures, internal project files and credentials remain in the private [SatExVi repository](https://github.com/WhiteXSat160/SatExVi).

## Explorer features

- Search by satellite, orbital position, frequency, transponder, service, provider, system, modulation and service metadata.
- Filter by service type (TV, Radio, Feed, Data and other), orbital position, band, DVB system, polarization, modulation and frequency range.
- Optional free-to-air and populated-transponder filters.
- Sort by orbital position, satellite name, service count or transponder count.
- Expand satellites and transponders to inspect service metadata and open LyngSat reference pages.
- Export every filtered result (across all pages) as a UTF-8 plain-text `.txt` file, including satellite, transponder, tuning and service details.
- Responsive layout for desktop and mobile.

## Data model

The published JSON is an array of satellites. Each satellite contains `name`, `position_deg` and `transponders`. Each transponder contains tuning metadata and a `channels` array. Only the approved public fields are published by the private repository's sanitizer.

## Deployment

The site is designed for static hosting and reads `./data/satellites.json` at runtime. Cloudflare deployment is handled by the hosting project's Git integration or deployment configuration; a successful GitHub commit alone does not prove that the live domain has refreshed.

## Attribution

Data source: [LyngSat](https://www.lyngsat.com/). Verify source terms and redistribution permissions before reuse. SatExVi is an independent catalog interface and is not affiliated with LyngSat.
