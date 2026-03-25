import { apiFetch, ok, err } from "../utils.js";

const POSTCODES = "https://api.postcodes.io";
const GOVUK_SEARCH = "https://www.gov.uk/api/search.json";
const BANK_HOLIDAYS = "https://www.gov.uk/bank-holidays.json";
const LEGISLATION = "https://www.legislation.gov.uk";

async function epcFetch(path: string): Promise<any> {
    const rawKey = process.env.EPC_API_KEY ?? "";
    const [user, pass] = rawKey.includes(":") ? rawKey.split(":") : [rawKey, ""];
    const credentials = Buffer.from(`${user}:${pass}`).toString("base64");
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15_000);
    try {
        const res = await fetch(`https://epc.opendatacommunities.org/api/v1${path}`, {
            headers: { Authorization: `Basic ${credentials}`, Accept: "application/json" },
            signal: controller.signal,
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}: ${res.statusText}`);
        return await res.json();
    } finally {
        clearTimeout(timeout);
    }
}

export const locationTools = [
    {
        name: "lookup_postcode",
        description: "Look up details for a known UK postcode — returns location, council, constituency, and coordinates. NOTE: requires a valid postcode. If you only have an address or street name, use search_govuk first to find the postcode.",
        inputSchema: {
            type: "object",
            properties: { postcode: { type: "string", description: "UK postcode (e.g. SW1A 1AA)" } },
            required: ["postcode"],
        },
    },
    {
        name: "nearest_postcodes",
        description: "Find nearest postcodes to a given UK postcode.",
        inputSchema: {
            type: "object",
            properties: {
                postcode: { type: "string", description: "UK postcode" },
                limit: { type: "number", description: "Number of results (default: 5)" },
            },
            required: ["postcode"],
        },
    },
    {
        name: "search_epc_by_postcode",
        description: "Search Energy Performance Certificate (EPC) ratings for domestic properties at a postcode. Requires EPC_API_KEY.",
        inputSchema: {
            type: "object",
            properties: { postcode: { type: "string", description: "UK postcode" } },
            required: ["postcode"],
        },
    },
    {
        name: "search_govuk",
        description: "Search GOV.UK for government guidance, forms, services, and publications. Also useful for finding postcodes from addresses or street names.",
        inputSchema: {
            type: "object",
            properties: {
                query: { type: "string", description: "Search query" },
                limit: { type: "number", description: "Number of results (default: 10, max 50)" },
            },
            required: ["query"],
        },
    },
    {
        name: "get_bank_holidays",
        description: "Get UK bank holidays for England & Wales, Scotland, or Northern Ireland.",
        inputSchema: {
            type: "object",
            properties: {
                country: {
                    type: "string",
                    enum: ["england-and-wales", "scotland", "northern-ireland"],
                    description: "Country (default: england-and-wales)",
                },
                upcoming_only: { type: "boolean", description: "Return only upcoming bank holidays (default: true)" },
            },
        },
    },
    {
        name: "search_legislation",
        description: "Search UK legislation (Acts, Statutory Instruments) on legislation.gov.uk.",
        inputSchema: {
            type: "object",
            properties: {
                query: { type: "string", description: "Search term (e.g. 'data protection', 'employment rights')" },
                page: { type: "number", description: "Page number (default: 1)" },
            },
            required: ["query"],
        },
    },
];

export async function handleLocationTool(name: string, args: any): Promise<string> {
    switch (name) {
        case "lookup_postcode": {
            const data = await apiFetch(`${POSTCODES}/postcodes/${encodeURIComponent(args.postcode)}`);
            const r = data.result;
            return ok({
                postcode: r.postcode,
                latitude: r.latitude,
                longitude: r.longitude,
                admin_district: r.admin_district,
                parliamentary_constituency: r.parliamentary_constituency,
                region: r.region,
                country: r.country,
                ward: r.admin_ward,
                parish: r.parish,
                codes: r.codes,
            });
        }
        case "nearest_postcodes": {
            const limit = args.limit ?? 5;
            const data = await apiFetch(`${POSTCODES}/postcodes/${encodeURIComponent(args.postcode)}/nearest?limit=${limit}`);
            return ok((data.result ?? []).map((r: any) => ({
                postcode: r.postcode,
                distance_metres: r.distance,
                lat: r.latitude,
                lon: r.longitude,
                district: r.admin_district,
            })));
        }
        case "search_epc_by_postcode": {
            try {
                const data = await epcFetch(`/domestic/search?postcode=${encodeURIComponent(args.postcode)}`);
                return ok((data.rows ?? []).slice(0, 10).map((r: any) => ({
                    address: r.address,
                    postcode: r.postcode,
                    current_rating: r["current-energy-rating"],
                    potential_rating: r["potential-energy-rating"],
                    current_efficiency: r["current-energy-efficiency"],
                    potential_efficiency: r["potential-energy-efficiency"],
                    property_type: r["property-type"],
                    floor_area_sqm: r["total-floor-area"],
                    inspection_date: r["inspection-date"],
                })));
            } catch (e: any) {
                return err(`EPC lookup failed: ${e.message}. Ensure EPC_API_KEY is set.`);
            }
        }
        case "search_govuk": {
            const limit = Math.min(args.limit ?? 10, 50);
            const data = await apiFetch(`${GOVUK_SEARCH}?q=${encodeURIComponent(args.query)}&count=${limit}`);
            return ok({
                total: data.total,
                results: (data.results ?? []).map((r: any) => ({
                    title: r.title,
                    link: `https://www.gov.uk${r.link}`,
                    description: r.description,
                    format: r.format,
                    updated: r.public_timestamp?.split("T")[0] ?? null,
                    organisation: r.organisations?.[0]?.title ?? null,
                })),
            });
        }
        case "get_bank_holidays": {
            const country = args.country ?? "england-and-wales";
            const data = await apiFetch(BANK_HOLIDAYS);
            let events: any[] = data[country]?.events ?? [];
            if (args.upcoming_only !== false) {
                const today = new Date().toISOString().split("T")[0];
                events = events.filter((e: any) => e.date >= today);
            }
            return ok({ country, holidays: events.slice(0, 20) });
        }
        case "search_legislation": {
            const page = args.page ?? 1;
            const data = await apiFetch(
                `${LEGISLATION}/search?q=${encodeURIComponent(args.query)}&page=${page}`,
                { headers: { Accept: "application/json" } }
            );
            const items = data.results ?? data.feed?.entry ?? [];
            return ok((items).slice(0, 20).map((r: any) => ({
                title: r.title ?? r["dc:title"],
                type: r.type ?? r["ukl:DocumentMainType"],
                year: r.year ?? r["ukl:Year"],
                number: r.number ?? r["ukl:Number"],
                url: r.url ?? (r.id ? `https://www.legislation.gov.uk${r.id}` : null),
            })));
        }
        default:
            return err(`Unknown location tool: ${name}`);
    }
}
