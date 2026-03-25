import { apiFetch, ok, err } from "../utils.js";

const TFL = "https://api.tfl.gov.uk";
const apiKey = process.env.TFL_API_KEY ? `?app_key=${process.env.TFL_API_KEY}` : "";
const apiKeyAmp = process.env.TFL_API_KEY ? `&app_key=${process.env.TFL_API_KEY}` : "";

export const transportTools = [
    {
        name: "get_tube_status",
        description: "Get current status of all London Underground lines.",
        inputSchema: { type: "object", properties: {} },
    },
    {
        name: "get_line_status",
        description: "Get current status of a specific TfL line. line_id examples: central, northern, piccadilly, jubilee, victoria, bakerloo, circle, district, hammersmith-city, metropolitan, waterloo-city, elizabeth, dlr, overground, tram.",
        inputSchema: {
            type: "object",
            properties: { line_id: { type: "string", description: "TfL line ID (e.g. piccadilly)" } },
            required: ["line_id"],
        },
    },
    {
        name: "plan_journey",
        description: "Plan a TfL journey within London between two locations (postcodes, station names, or addresses).",
        inputSchema: {
            type: "object",
            properties: {
                from: { type: "string", description: "Origin (postcode, station name, or address)" },
                to: { type: "string", description: "Destination (postcode, station name, or address)" },
                time: { type: "string", description: "Time in HH:MM format (optional)" },
                time_is: { type: "string", enum: ["Arriving", "Departing"], description: "Whether time is arrival or departure (default: Departing)" },
            },
            required: ["from", "to"],
        },
    },
    {
        name: "get_bike_points",
        description: "Get Santander Cycles (Boris Bikes) docking stations near a location.",
        inputSchema: {
            type: "object",
            properties: {
                lat: { type: "number", description: "Latitude" },
                lon: { type: "number", description: "Longitude" },
                radius: { type: "number", description: "Search radius in metres (default: 500)" },
            },
            required: ["lat", "lon"],
        },
    },
    {
        name: "get_road_status",
        description: "Get current status and disruptions for a TfL road (e.g. A2, A13).",
        inputSchema: {
            type: "object",
            properties: { road: { type: "string", description: "Road identifier (e.g. A2, A13, A316)" } },
            required: ["road"],
        },
    },
    {
        name: "search_stops",
        description: "Search for TfL stops and stations by name.",
        inputSchema: {
            type: "object",
            properties: {
                query: { type: "string", description: "Stop or station name to search for" },
                modes: { type: "string", description: "Comma-separated transport modes to filter by (e.g. tube,bus,dlr,overground,elizabeth-line)" },
            },
            required: ["query"],
        },
    },
];

export async function handleTransportTool(name: string, args: any): Promise<string> {
    switch (name) {
        case "get_tube_status": {
            const data = await apiFetch(`${TFL}/Line/Mode/tube/Status${apiKey}`);
            const lines = data.map((l: any) => ({
                line: l.name,
                status: l.lineStatuses?.[0]?.statusSeverityDescription ?? "Unknown",
                reason: l.lineStatuses?.[0]?.reason ?? null,
            }));
            return ok(lines);
        }
        case "get_line_status": {
            const data = await apiFetch(`${TFL}/Line/${encodeURIComponent(args.line_id)}/Status${apiKey}`);
            const line = Array.isArray(data) ? data[0] : data;
            return ok({
                line: line.name,
                status: line.lineStatuses?.[0]?.statusSeverityDescription ?? "Unknown",
                reason: line.lineStatuses?.[0]?.reason ?? null,
                disruption: line.lineStatuses?.[0]?.disruption ?? null,
            });
        }
        case "plan_journey": {
            const timeIs = args.time_is ?? "Departing";
            const timeParam = args.time ? `&time=${args.time}&timeIs=${timeIs}` : "";
            const from = encodeURIComponent(args.from);
            const to = encodeURIComponent(args.to);
            const data = await apiFetch(`${TFL}/Journey/JourneyResults/${from}/to/${to}${apiKey ? `?app_key=${process.env.TFL_API_KEY}${timeParam}` : `?${timeParam.slice(1)}`}`);
            const journeys = (data.journeys ?? []).slice(0, 3).map((j: any) => ({
                duration: j.duration,
                legs: j.legs?.map((l: any) => ({
                    mode: l.mode?.name,
                    from: l.departurePoint?.commonName,
                    to: l.arrivalPoint?.commonName,
                    departs: l.departureTime,
                    arrives: l.arrivalTime,
                    summary: l.instruction?.summary,
                })),
            }));
            return ok(journeys);
        }
        case "get_bike_points": {
            const radius = args.radius ?? 500;
            const data = await apiFetch(`${TFL}/BikePoint?lat=${args.lat}&lon=${args.lon}&radius=${radius}${apiKeyAmp}`);
            const points = (data.places ?? data ?? []).slice(0, 10).map((p: any) => {
                const props = (p.additionalProperties ?? []).reduce((acc: any, x: any) => { acc[x.key] = x.value; return acc; }, {});
                return { id: p.id, name: p.commonName, lat: p.lat, lon: p.lon, bikes: props.NbBikes, empty_docks: props.NbEmptyDocks, total_docks: props.NbDocks };
            });
            return ok(points);
        }
        case "get_road_status": {
            const data = await apiFetch(`${TFL}/Road/${encodeURIComponent(args.road)}${apiKey}`);
            const road = Array.isArray(data) ? data[0] : data;
            return ok({ road: road.displayName, status: road.statusSeverityDescription, url: road.url });
        }
        case "search_stops": {
            const modesParam = args.modes ? `&modes=${encodeURIComponent(args.modes)}` : "";
            const data = await apiFetch(`${TFL}/StopPoint/Search?query=${encodeURIComponent(args.query)}${modesParam}${apiKeyAmp}`);
            const matches = (data.matches ?? []).slice(0, 10).map((m: any) => ({
                id: m.id, name: m.name, modes: m.modes, zone: m.zone, lat: m.lat, lon: m.lon,
            }));
            return ok(matches);
        }
        default:
            return err(`Unknown transport tool: ${name}`);
    }
}
