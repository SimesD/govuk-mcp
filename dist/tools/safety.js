import { apiFetch, ok, err } from "../utils.js";
const FLOOD = "https://environment.data.gov.uk/flood-monitoring";
const POLICE = "https://data.police.uk/api";
const COURTS = "https://www.find-court-tribunal.service.gov.uk";
const CHARITY = "https://register-of-charities.charitycommission.gov.uk/api";
const FOOD = "https://api.ratings.food.gov.uk";
const POSTCODES = "https://api.postcodes.io";
export const safetyTools = [
    {
        name: "get_flood_warnings",
        description: "Get current UK flood warnings and alerts from the Environment Agency.",
        inputSchema: {
            type: "object",
            properties: {
                severity: { type: "number", description: "Filter by severity level: 1=Severe, 2=Warning, 3=Alert, 4=No longer in force (omit for all)" },
                area: { type: "string", description: "Filter by area name (e.g. 'Thames')" },
            },
        },
    },
    {
        name: "get_crime_by_postcode",
        description: "Get recent street-level crime data near a UK postcode from Police.uk.",
        inputSchema: {
            type: "object",
            properties: {
                postcode: { type: "string", description: "UK postcode" },
                date: { type: "string", description: "Month to query in YYYY-MM format (default: most recent available)" },
            },
            required: ["postcode"],
        },
    },
    {
        name: "find_courts",
        description: "Find courts and tribunals by postcode or name.",
        inputSchema: {
            type: "object",
            properties: {
                postcode: { type: "string", description: "UK postcode to find nearby courts" },
                name: { type: "string", description: "Court name to search for" },
            },
        },
    },
    {
        name: "search_charities",
        description: "Search the Charity Commission register for UK charities by name.",
        inputSchema: {
            type: "object",
            properties: {
                query: { type: "string", description: "Charity name to search for" },
                limit: { type: "number", description: "Number of results (default: 10)" },
            },
            required: ["query"],
        },
    },
    {
        name: "get_charity",
        description: "Get full details for a UK charity by charity number.",
        inputSchema: {
            type: "object",
            properties: { charity_number: { type: "string", description: "Charity registration number" } },
            required: ["charity_number"],
        },
    },
    {
        name: "search_food_establishments",
        description: "Search Food Standards Agency hygiene ratings for restaurants, cafes, and food businesses.",
        inputSchema: {
            type: "object",
            properties: {
                name: { type: "string", description: "Business name to search for" },
                postcode: { type: "string", description: "Postcode to search in" },
            },
        },
    },
];
export async function handleSafetyTool(name, args) {
    switch (name) {
        case "get_flood_warnings": {
            const data = await apiFetch(`${FLOOD}/id/floods`);
            let items = data.items ?? [];
            if (args.severity)
                items = items.filter((f) => f.severityLevel === args.severity);
            if (args.area)
                items = items.filter((f) => f.eaAreaName?.toLowerCase().includes(args.area.toLowerCase()));
            const warnings = items.slice(0, 20).map((f) => ({
                severity: f.severity,
                area: f.eaAreaName,
                description: f.description,
                message: f.message,
                raised: f.timeRaised,
                updated: f.timeSeverityChanged,
            }));
            if (warnings.length === 0)
                return ok({ message: "No flood warnings currently in force" });
            return ok(warnings);
        }
        case "get_crime_by_postcode": {
            const pcData = await apiFetch(`${POSTCODES}/postcodes/${encodeURIComponent(args.postcode)}`);
            const { latitude: lat, longitude: lng } = pcData.result;
            const dateParam = args.date ? `&date=${args.date}` : "";
            const crimes = await apiFetch(`${POLICE}/crimes-street/all-crime?lat=${lat}&lng=${lng}${dateParam}`);
            const summary = {};
            for (const c of crimes ?? [])
                summary[c.category] = (summary[c.category] ?? 0) + 1;
            const sorted = Object.entries(summary).sort((a, b) => b[1] - a[1]);
            return ok({
                postcode: args.postcode.toUpperCase(),
                total_crimes: crimes?.length ?? 0,
                breakdown: sorted.map(([category, count]) => ({ category, count })),
                sample: (crimes ?? []).slice(0, 5).map((c) => ({
                    category: c.category,
                    street: c.location?.street?.name,
                    month: c.month,
                    outcome: c.outcome_status?.category ?? "Under investigation",
                })),
            });
        }
        case "find_courts": {
            const params = new URLSearchParams();
            if (args.postcode)
                params.set("postcode", args.postcode);
            if (args.name)
                params.set("q", args.name);
            const data = await apiFetch(`${COURTS}/search/results.json?${params}`);
            return ok((data ?? []).slice(0, 10).map((c) => ({
                name: c.name,
                types: c.types,
                address: c.address,
                postcode: c.postcode,
                distance: c.distance ? `${c.distance} miles` : null,
                dx_number: c.dx_number ?? null,
            })));
        }
        case "search_charities": {
            const limit = args.limit ?? 10;
            const data = await apiFetch(`${CHARITY}/search-charities?q=${encodeURIComponent(args.query)}&take=${limit}`);
            return ok((data.charities ?? []).map((c) => ({
                number: c.charityNumber,
                name: c.charityName,
                status: c.registrationStatus,
                type: c.charityType,
                registered: c.registrationDate?.split("T")[0],
                activities: c.activities,
            })));
        }
        case "get_charity": {
            const data = await apiFetch(`${CHARITY}/charity/${encodeURIComponent(args.charity_number)}`);
            return ok({
                number: data.charityNumber,
                name: data.charityName,
                status: data.registrationStatus,
                type: data.charityType,
                registered: data.registrationDate?.split("T")[0],
                activities: data.activities,
                trustees: (data.trustees ?? []).map((t) => t.name),
                contact: data.contact,
            });
        }
        case "search_food_establishments": {
            if (!args.name && !args.postcode)
                return err("Provide at least one of: name, postcode");
            const params = new URLSearchParams();
            if (args.name)
                params.set("name", args.name);
            if (args.postcode)
                params.set("address", args.postcode);
            const data = await apiFetch(`${FOOD}/Establishments?${params}`, {
                headers: { "x-api-version": "2", Accept: "application/json" },
            });
            return ok((data.establishments ?? []).slice(0, 10).map((b) => ({
                name: b.BusinessName,
                type: b.BusinessType,
                address: [b.AddressLine1, b.PostCode].filter(Boolean).join(", "),
                authority: b.LocalAuthorityName,
                rating: b.RatingValue,
                rated_on: b.RatingDate?.split("T")[0] ?? null,
                hygiene_score: b.scores?.Hygiene,
                structural_score: b.scores?.Structural,
            })));
        }
        default:
            return err(`Unknown safety tool: ${name}`);
    }
}
