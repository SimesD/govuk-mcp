import { apiFetch, ok, err } from "../utils.js";

const NHS = "https://api.nhs.uk";
const CQC = "https://api.cqc.org.uk/public/v1";
const POSTCODES = "https://api.postcodes.io";
const CQC_PARTNER = "govuk-mcp-ts";

async function postcodeToLatLon(postcode: string): Promise<{ lat: number; lon: number }> {
    const data = await apiFetch(`${POSTCODES}/postcodes/${encodeURIComponent(postcode)}`);
    return { lat: data.result.latitude, lon: data.result.longitude };
}

export const healthTools = [
    {
        name: "find_gp_surgeries",
        description: "Find NHS GP surgeries near a UK postcode.",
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
        name: "find_hospitals",
        description: "Find NHS hospitals near a UK postcode.",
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
        name: "find_pharmacies",
        description: "Find NHS pharmacies near a UK postcode.",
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
        name: "search_cqc_providers",
        description: "Search CQC-registered care providers by name or postcode.",
        inputSchema: {
            type: "object",
            properties: {
                name: { type: "string", description: "Provider name to search for" },
                postcode: { type: "string", description: "Postcode to search near" },
                limit: { type: "number", description: "Number of results (default: 10)" },
            },
        },
    },
    {
        name: "get_cqc_provider",
        description: "Get full details for a CQC-registered care provider by location ID.",
        inputSchema: {
            type: "object",
            properties: { location_id: { type: "string", description: "CQC location ID" } },
            required: ["location_id"],
        },
    },
];

async function nhsSearch(serviceType: string, postcode: string, limit: number): Promise<string> {
    const { lat, lon } = await postcodeToLatLon(postcode);
    const params = new URLSearchParams({
        "api-version": "1",
        search: serviceType,
        latitude: String(lat),
        longitude: String(lon),
        top: String(limit),
    });
    const data = await apiFetch(`${NHS}/service-search/search?${params}`);
    return ok((data.value ?? []).map((s: any) => ({
        name: s.OrganisationName,
        address: [s.Address1, s.City, s.Postcode].filter(Boolean).join(", "),
        phone: s.Contacts?.find((c: any) => c.ContactType === "Primary")?.ContactValue ?? null,
        distance_miles: s.Distance ? (s.Distance * 0.621371).toFixed(1) : null,
    })));
}

export async function handleHealthTool(name: string, args: any): Promise<string> {
    switch (name) {
        case "find_gp_surgeries":
            return nhsSearch("GP", args.postcode, args.limit ?? 5);
        case "find_hospitals":
            return nhsSearch("Hospital", args.postcode, args.limit ?? 5);
        case "find_pharmacies":
            return nhsSearch("Pharmacy", args.postcode, args.limit ?? 5);
        case "search_cqc_providers": {
            const limit = args.limit ?? 10;
            const params = new URLSearchParams({ partnerId: CQC_PARTNER, perPage: String(limit), page: "1" });
            if (args.name) params.set("name", args.name);
            if (args.postcode) params.set("postcode", args.postcode);
            const data = await apiFetch(`${CQC}/locations?${params}`);
            return ok((data.locations ?? []).map((l: any) => ({
                id: l.locationId,
                name: l.name,
                type: l.type,
                address: [l.postalAddressLine1, l.postalAddressTownCity, l.postalCode].filter(Boolean).join(", "),
                rating: l.currentRatings?.overall?.rating ?? "Not yet rated",
                last_inspection: l.lastInspection?.date ?? null,
            })));
        }
        case "get_cqc_provider": {
            const data = await apiFetch(`${CQC}/locations/${encodeURIComponent(args.location_id)}?partnerId=${CQC_PARTNER}`);
            return ok({
                id: data.locationId,
                name: data.name,
                type: data.type,
                status: data.registrationStatus,
                address: [data.postalAddressLine1, data.postalAddressTownCity, data.postalCode].filter(Boolean).join(", "),
                phone: data.mainPhoneNumber,
                rating: data.currentRatings?.overall?.rating ?? "Not yet rated",
                last_inspection: data.lastInspection?.date ?? null,
            });
        }
        default:
            return err(`Unknown health tool: ${name}`);
    }
}
