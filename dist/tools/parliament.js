import { apiFetch, ok, err } from "../utils.js";
const HANSARD = "https://hansard-api.parliament.uk";
const MEMBERS = "https://members-api.parliament.uk/api";
const VOTES = "https://commonsvotes-api.parliament.uk/data";
const QUESTIONS = "https://questions-statements-api.parliament.uk/api";
const POSTCODES = "https://api.postcodes.io";
export const parliamentTools = [
    {
        name: "find_mp",
        description: "Find a Member of Parliament by name, postcode, or constituency.",
        inputSchema: {
            type: "object",
            properties: {
                name: { type: "string", description: "MP name to search for" },
                postcode: { type: "string", description: "UK postcode to find the local MP" },
                constituency: { type: "string", description: "Constituency name" },
            },
        },
    },
    {
        name: "search_hansard",
        description: "Search Hansard parliamentary debates by keyword, date range, or speaker.",
        inputSchema: {
            type: "object",
            properties: {
                query: { type: "string", description: "Search term" },
                start_date: { type: "string", description: "Start date (YYYY-MM-DD)" },
                end_date: { type: "string", description: "End date (YYYY-MM-DD)" },
                member_name: { type: "string", description: "Filter by speaker name" },
                limit: { type: "number", description: "Number of results (default: 10)" },
            },
            required: ["query"],
        },
    },
    {
        name: "get_voting_record",
        description: "Get a specific parliamentary division/vote by ID, or list recent divisions.",
        inputSchema: {
            type: "object",
            properties: {
                division_id: { type: "number", description: "Division ID (omit to get recent divisions)" },
                limit: { type: "number", description: "Number of recent divisions to return if no ID given (default: 10)" },
            },
        },
    },
    {
        name: "search_divisions",
        description: "Search parliamentary divisions (votes) by keyword.",
        inputSchema: {
            type: "object",
            properties: {
                query: { type: "string", description: "Search term" },
                limit: { type: "number", description: "Number of results (default: 10)" },
            },
            required: ["query"],
        },
    },
    {
        name: "search_questions",
        description: "Search UK parliamentary written questions by keyword or answering body.",
        inputSchema: {
            type: "object",
            properties: {
                query: { type: "string", description: "Search term" },
                answering_body: { type: "string", description: "Filter by government department (e.g. Treasury, Health)" },
                limit: { type: "number", description: "Number of results (default: 10)" },
            },
            required: ["query"],
        },
    },
    {
        name: "get_questions_by_mp",
        description: "Get written questions asked by a specific MP (by member ID).",
        inputSchema: {
            type: "object",
            properties: {
                member_id: { type: "number", description: "Parliament member ID" },
                limit: { type: "number", description: "Number of results (default: 10)" },
            },
            required: ["member_id"],
        },
    },
];
export async function handleParliamentTool(name, args) {
    switch (name) {
        case "find_mp": {
            let constituencyId = null;
            if (args.postcode) {
                const pc = await apiFetch(`${POSTCODES}/postcodes/${encodeURIComponent(args.postcode)}`);
                const constituencyName = pc.result?.parliamentary_constituency;
                if (constituencyName) {
                    const cs = await apiFetch(`${MEMBERS}/Location/Constituency/Search?searchText=${encodeURIComponent(constituencyName)}&skip=0&take=1`);
                    constituencyId = cs.items?.[0]?.value?.id ?? null;
                }
            }
            else if (args.constituency) {
                const cs = await apiFetch(`${MEMBERS}/Location/Constituency/Search?searchText=${encodeURIComponent(args.constituency)}&skip=0&take=1`);
                constituencyId = cs.items?.[0]?.value?.id ?? null;
            }
            const params = constituencyId
                ? `ConstituencyId=${constituencyId}&IsCurrentMember=true&skip=0&take=1`
                : `Name=${encodeURIComponent(args.name ?? "")}&IsCurrentMember=true&skip=0&take=5`;
            const data = await apiFetch(`${MEMBERS}/Members/Search?${params}`);
            const members = (data.items ?? []).map((item) => {
                const m = item.value;
                return {
                    id: m.id,
                    name: m.nameDisplayAs,
                    party: m.latestParty?.name,
                    constituency: m.latestHouseMembership?.membershipFrom,
                    since: m.latestHouseMembership?.membershipStartDate?.split("T")[0],
                    gender: m.gender,
                };
            });
            return ok(members);
        }
        case "search_hansard": {
            const limit = args.limit ?? 10;
            const params = new URLSearchParams({ searchTerm: args.query, skip: "0", take: String(limit) });
            if (args.start_date)
                params.set("startDate", args.start_date);
            if (args.end_date)
                params.set("endDate", args.end_date);
            if (args.member_name)
                params.set("memberName", args.member_name);
            const data = await apiFetch(`${HANSARD}/search/debates.json?${params}`);
            const results = (data.Results ?? data.results ?? []).map((r) => ({
                date: r.SittingDate ?? r.sittingDate,
                house: r.House ?? r.house,
                title: r.DebateSection ?? r.debateSection ?? r.Title ?? r.title,
                speaker: r.speaker,
                excerpt: r.excerpt,
            }));
            if (results.length === 0)
                return ok({ message: "No debates found matching your search" });
            return ok(results);
        }
        case "get_voting_record": {
            if (args.division_id) {
                const data = await apiFetch(`${VOTES}/division/${args.division_id}.json`);
                return ok({
                    id: args.division_id,
                    title: data.Title,
                    date: data.Date,
                    ayes: data.AyeCount,
                    noes: data.NoCount,
                    aye_members: (data.Ayes ?? []).slice(0, 20).map((m) => m.Name ?? m.DisplayAs),
                    no_members: (data.Noes ?? []).slice(0, 20).map((m) => m.Name ?? m.DisplayAs),
                });
            }
            else {
                const limit = args.limit ?? 10;
                const data = await apiFetch(`${VOTES}/divisions.json/search?take=${limit}`);
                return ok((data ?? []).map((d) => ({ id: d.DivisionId, title: d.Title, date: d.Date, ayes: d.AyeCount, noes: d.NoCount })));
            }
        }
        case "search_divisions": {
            const limit = args.limit ?? 10;
            const data = await apiFetch(`${VOTES}/divisions.json/search?queryParameters=${encodeURIComponent(args.query)}&take=${limit}`);
            return ok((data ?? []).map((d) => ({ id: d.DivisionId, title: d.Title, date: d.Date, ayes: d.AyeCount, noes: d.NoCount })));
        }
        case "search_questions": {
            const limit = args.limit ?? 10;
            const params = new URLSearchParams({ searchTerm: args.query, take: String(limit), skip: "0" });
            if (args.answering_body)
                params.set("answeringBodyName", args.answering_body);
            const data = await apiFetch(`${QUESTIONS}/writtenquestions/questions?${params}`);
            return ok((data.results ?? []).map((q) => ({
                id: q.value?.id,
                date: q.value?.dateTabled?.split("T")[0],
                question: q.value?.questionText,
                asked_by: q.value?.askingMemberPrinted,
                answered_by: q.value?.answeringBodyName,
                answer: q.value?.answerText,
                date_answered: q.value?.dateAnswered?.split("T")[0],
            })));
        }
        case "get_questions_by_mp": {
            const limit = args.limit ?? 10;
            const data = await apiFetch(`${QUESTIONS}/writtenquestions/questions?askingMemberId=${args.member_id}&take=${limit}&skip=0`);
            return ok((data.results ?? []).map((q) => ({
                id: q.value?.id,
                date: q.value?.dateTabled?.split("T")[0],
                question: q.value?.questionText,
                answered_by: q.value?.answeringBodyName,
                answer: q.value?.answerText,
            })));
        }
        default:
            return err(`Unknown parliament tool: ${name}`);
    }
}
