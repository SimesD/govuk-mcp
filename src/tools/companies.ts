import { ok, err } from "../utils.js";

const CH_BASE = "https://api.company-information.service.gov.uk";

function getApiKey(): string {
    const key = process.env.COMPANIES_HOUSE_API_KEY;
    if (!key) throw new Error("COMPANIES_HOUSE_API_KEY environment variable is not set");
    return key;
}

async function chFetch(path: string): Promise<any> {
    const key = getApiKey();
    const credentials = Buffer.from(`${key}:`).toString("base64");
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15_000);
    try {
        const res = await fetch(`${CH_BASE}${path}`, {
            headers: { Authorization: `Basic ${credentials}` },
            signal: controller.signal,
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}: ${res.statusText}`);
        return await res.json();
    } finally {
        clearTimeout(timeout);
    }
}

export const companiesTools = [
    {
        name: "search_companies",
        description: "Search Companies House for UK companies by name. Requires COMPANIES_HOUSE_API_KEY.",
        inputSchema: {
            type: "object",
            properties: {
                query: { type: "string", description: "Company name to search for" },
                limit: { type: "number", description: "Number of results (default: 10)" },
            },
            required: ["query"],
        },
    },
    {
        name: "get_company",
        description: "Get full details for a UK company by Companies House number. Requires COMPANIES_HOUSE_API_KEY.",
        inputSchema: {
            type: "object",
            properties: { company_number: { type: "string", description: "Companies House number (e.g. 12345678)" } },
            required: ["company_number"],
        },
    },
    {
        name: "get_company_officers",
        description: "Get the current and past officers (directors, secretaries) of a UK company. Requires COMPANIES_HOUSE_API_KEY.",
        inputSchema: {
            type: "object",
            properties: { company_number: { type: "string", description: "Companies House number" } },
            required: ["company_number"],
        },
    },
    {
        name: "get_company_filing_history",
        description: "Get the filing history for a UK company (accounts, confirmations, etc.). Requires COMPANIES_HOUSE_API_KEY.",
        inputSchema: {
            type: "object",
            properties: {
                company_number: { type: "string", description: "Companies House number" },
                limit: { type: "number", description: "Number of filings (default: 10)" },
            },
            required: ["company_number"],
        },
    },
];

export async function handleCompaniesTool(name: string, args: any): Promise<string> {
    try {
        switch (name) {
            case "search_companies": {
                const limit = args.limit ?? 10;
                const data = await chFetch(`/search/companies?q=${encodeURIComponent(args.query)}&items_per_page=${limit}`);
                return ok((data.items ?? []).map((c: any) => ({
                    number: c.company_number,
                    name: c.title,
                    status: c.company_status,
                    type: c.company_type,
                    created: c.date_of_creation,
                    address: [c.address?.address_line_1, c.address?.locality, c.address?.postal_code].filter(Boolean).join(", "),
                })));
            }
            case "get_company": {
                const data = await chFetch(`/company/${encodeURIComponent(args.company_number)}`);
                return ok({
                    number: data.company_number,
                    name: data.company_name,
                    status: data.company_status,
                    type: data.company_type,
                    created: data.date_of_creation,
                    jurisdiction: data.jurisdiction,
                    address: data.registered_office_address,
                    sic_codes: data.sic_codes,
                    has_insolvency: data.has_insolvency_history,
                    has_charges: data.has_charges,
                });
            }
            case "get_company_officers": {
                const data = await chFetch(`/company/${encodeURIComponent(args.company_number)}/officers`);
                return ok((data.items ?? []).map((o: any) => ({
                    name: o.name,
                    role: o.officer_role,
                    appointed: o.appointed_on,
                    resigned: o.resigned_on ?? null,
                    nationality: o.nationality,
                    occupation: o.occupation,
                    country: o.country_of_residence,
                })));
            }
            case "get_company_filing_history": {
                const limit = args.limit ?? 10;
                const data = await chFetch(`/company/${encodeURIComponent(args.company_number)}/filing-history?items_per_page=${limit}`);
                return ok((data.items ?? []).map((f: any) => ({
                    date: f.date,
                    category: f.category,
                    description: f.description,
                    type: f.type,
                })));
            }
            default:
                return err(`Unknown companies tool: ${name}`);
        }
    } catch (e: any) {
        return err(e.message);
    }
}
