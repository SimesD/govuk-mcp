# govuk-mcp

A TypeScript [Model Context Protocol (MCP)](https://modelcontextprotocol.io) server providing access to 46 UK government API tools — all free, no registration required (except Companies House and EPC).

Built as a drop-in replacement for Python-based UK government MCP servers, with a single Node.js process and no runtime dependencies.

## Tools

### 🚇 London Transport (TfL)
| Tool | Description |
|------|-------------|
| `get_tube_status` | Live status of all London Underground lines |
| `get_line_status` | Live status of a specific TfL line |
| `plan_journey` | TfL journey planner between two London locations |
| `get_bike_points` | Santander Cycles docking stations near a location |
| `get_road_status` | Live status and disruptions for a TfL road |
| `search_stops` | Search TfL stops and stations by name |

### 🏛️ UK Parliament
| Tool | Description |
|------|-------------|
| `find_mp` | Find an MP by name, postcode, or constituency |
| `search_hansard` | Search Hansard debates by keyword, date, or speaker |
| `get_voting_record` | Get a parliamentary division/vote by ID |
| `search_divisions` | Search parliamentary divisions by keyword |
| `search_questions` | Search written parliamentary questions |
| `get_questions_by_mp` | Get questions asked by a specific MP |

### 🏢 Companies House
| Tool | Description |
|------|-------------|
| `search_companies` | Search the UK company register by name |
| `get_company` | Get full company profile by company number |
| `get_company_officers` | Get directors and officers of a company |
| `get_company_filing_history` | Get a company's filing history |
| `get_filing_document` | Read a filed document as text. Scans can't be read, but the PDF is saved |
| `get_company_ownership` | Persons with significant control and related statements |
| `get_company_charges` | Secured debts registered against a company |
| `get_company_insolvency` | Insolvency cases and practitioners |
| `get_company_registers` | Statutory registers held at Companies House |
| `get_company_exemptions` | Exemptions from the persons with significant control rules |
| `get_uk_establishments` | UK branches of overseas companies |
| `search_officers` | Search officers by name |
| `get_officer_appointments` | Company appointments under one officer id |
| `search_disqualified_officers` | Search disqualified directors by name |
| `get_officer_disqualifications` | Disqualification details for an officer id |
| `company_due_diligence` | One report with profile, flags, officers, ownership, charges, insolvency and filings |
| `officer_network` | Other companies a company's active officers are involved in |

> Requires `COMPANIES_HOUSE_API_KEY` — free from [developer.company-information.service.gov.uk](https://developer.company-information.service.gov.uk)

### 🏥 Health (NHS & CQC)
| Tool | Description |
|------|-------------|
| `find_gp_surgeries` | Find NHS GP surgeries near a postcode |
| `find_hospitals` | Find NHS hospitals near a postcode |
| `find_pharmacies` | Find NHS pharmacies near a postcode |
| `search_cqc_providers` | Search CQC-registered care providers |
| `get_cqc_provider` | Get full details for a CQC provider |

### 🚨 Public Safety
| Tool | Description |
|------|-------------|
| `get_flood_warnings` | Current Environment Agency flood warnings |
| `get_crime_by_postcode` | Street-level crime data from Police.uk |
| `find_courts` | Find courts and tribunals by postcode or name |
| `search_charities` | Search the Charity Commission register |
| `get_charity` | Get full charity details by registration number |
| `search_food_establishments` | Food hygiene ratings from the FSA |

### 📍 Location & General
| Tool | Description |
|------|-------------|
| `lookup_postcode` | Look up a UK postcode (coordinates, council, constituency) |
| `nearest_postcodes` | Find nearest postcodes to a given postcode |
| `search_epc_by_postcode` | Energy Performance Certificate ratings at a postcode |
| `search_govuk` | Search GOV.UK guidance, forms, and services |
| `get_bank_holidays` | UK bank holidays (England & Wales, Scotland, NI) |
| `search_legislation` | Search UK Acts and Statutory Instruments |

> `search_epc_by_postcode` requires `EPC_API_KEY` — free from [epc.opendatacommunities.org](https://epc.opendatacommunities.org)

## Usage

### With npx (no install)
```bash
npx govuk-mcp
```

### With Claude Desktop
Add to your `claude_desktop_config.json`:
```json
{
  "mcpServers": {
    "govuk": {
      "command": "npx",
      "args": ["-y", "govuk-mcp"],
      "env": {
        "COMPANIES_HOUSE_API_KEY": "your-key-here",
        "TFL_API_KEY": "your-key-here"
      }
    }
  }
}
```

### With any MCP client (stdio)
```bash
node dist/index.js
```

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `COMPANIES_HOUSE_API_KEY` | For company tools | Free from Companies House Developer Hub |
| `COMPANIES_HOUSE_DOWNLOAD_DIR` | No | Where filed PDFs are saved. Defaults to `data/downloads` if it exists, otherwise the system temp folder |
| `EPC_API_KEY` | For EPC tool | Free from Open Data Communities (format: `email:key`) |
| `TFL_API_KEY` | Optional | Increases TfL API rate limits |

## APIs Used

All free, no registration required unless noted:

- [postcodes.io](https://postcodes.io) — Postcode lookups
- [TfL Unified API](https://api.tfl.gov.uk) — London transport
- [Parliament Members API](https://members-api.parliament.uk) — MPs
- [Hansard API](https://hansard-api.parliament.uk) — Parliamentary debates
- [Commons Votes API](https://commonsvotes-api.parliament.uk) — Divisions/votes
- [Written Questions API](https://questions-statements-api.parliament.uk) — Parliamentary questions
- [Companies House API](https://developer.company-information.service.gov.uk) — Company register *(API key required)*
- [NHS Service Search](https://api.nhs.uk) — GP, hospital, pharmacy finder
- [CQC API](https://api.cqc.org.uk) — Care Quality Commission
- [Environment Agency Flood API](https://environment.data.gov.uk/flood-monitoring) — Flood warnings
- [Police API](https://data.police.uk/api) — Crime data
- [Court Finder](https://www.find-court-tribunal.service.gov.uk) — Courts
- [Charity Commission API](https://register-of-charities.charitycommission.gov.uk) — Charities
- [Food Standards Agency API](https://api.ratings.food.gov.uk) — Food hygiene
- [EPC Open Data Communities](https://epc.opendatacommunities.org) — Energy ratings *(API key required)*
- [GOV.UK Search API](https://www.gov.uk/api/search.json) — Government content
- [Legislation API](https://www.legislation.gov.uk) — UK law

## Requirements

- Node.js 18+

## License

MIT
