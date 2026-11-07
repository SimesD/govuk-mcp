import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { PDFParse } from "pdf-parse";
import { ok, err } from "../utils.js";

const CH_BASE = "https://api.company-information.service.gov.uk";
const DOC_BASE = "https://document-api.company-information.service.gov.uk";
const MAX_DOCUMENT_BYTES = 50 * 1024 * 1024;
const MAX_REDIRECTS = 3;
const DEFAULT_TEXT_CHARS = 30_000;
const MIN_TEXT_CHARS_PER_PAGE = 20; // less than this and a PDF is a scan, or nearly all images

// Companies House hands out signed links on its own S3 region. Anything else isn't followed, so a bad
// redirect can't point this server at another address, including one on the private network.
const ALLOWED_DOCUMENT_HOSTS = [".company-information.service.gov.uk", ".s3.eu-west-2.amazonaws.com", "s3.eu-west-2.amazonaws.com"];

function getApiKey(): string {
    const key = process.env.COMPANIES_HOUSE_API_KEY;
    if (!key) throw new Error("COMPANIES_HOUSE_API_KEY environment variable is not set");
    return key;
}

const authHeader = () => `Basic ${Buffer.from(`${getApiKey()}:`).toString("base64")}`;

async function withTimeout<T>(ms: number, run: (signal: AbortSignal) => Promise<T>): Promise<T> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), ms);
    try {
        return await run(controller.signal);
    } finally {
        clearTimeout(timeout);
    }
}

async function chFetch(path: string, base = CH_BASE): Promise<any> {
    return withTimeout(15_000, async signal => {
        const res = await fetch(`${base}${path}`, { headers: { Authorization: authHeader() }, signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}: ${res.statusText}`);
        return res.json();
    });
}

/** For records a company or officer may simply not have: Companies House answers 404, which here means "none". */
async function chFetchOptional(path: string): Promise<any | null> {
    return withTimeout(15_000, async signal => {
        const res = await fetch(`${CH_BASE}${path}`, { headers: { Authorization: authHeader() }, signal });
        if (res.status === 404) return null;
        if (!res.ok) throw new Error(`HTTP ${res.status}: ${res.statusText}`);
        return res.json();
    });
}

const seg = (v: unknown) => encodeURIComponent(String(v ?? "").trim());
const page = (args: any, fallback: number) => `items_per_page=${Math.min(Math.max(Number(args.limit) || fallback, 1), 100)}&start_index=${Math.max(Number(args.start) || 0, 0)}`;
const addressText = (a: any) => [a?.premises, a?.address_line_1, a?.address_line_2, a?.locality, a?.region, a?.postal_code, a?.country].filter(Boolean).join(", ");
const birthMonth = (d: any) => (d?.year ? `${d.year}${d.month ? `-${String(d.month).padStart(2, "0")}` : ""}` : null);

/** The officer id inside a Companies House link such as /officers/AbC123/appointments. */
export function officerIdFrom(link: unknown): string | null {
    return typeof link === "string" ? (link.match(/\/officers\/([^/]+)/)?.[1] ?? null) : null;
}

export function isAllowedDocumentUrl(candidate: string, base: string): URL | null {
    if (!candidate) return null;
    try {
        const url = new URL(candidate, base);
        if (url.protocol !== "https:") return null;
        return ALLOWED_DOCUMENT_HOSTS.some(h => (h.startsWith(".") ? url.hostname.endsWith(h) : url.hostname === h)) ? url : null;
    } catch {
        return null;
    }
}

/** Filed accounts come as iXBRL pages. Keeps the words people read, drops the hidden tagging data. */
export function xhtmlToText(html: string): string {
    return html
        .replace(/<ix:header[\s\S]*?<\/ix:header>/gi, " ")
        .replace(/<(head|style|script)\b[\s\S]*?<\/\1>/gi, " ")
        .replace(/<t([dh])\b[^>]*>[\s\S]*?<\/t\1>/gi, cell => cell.replace(/<\/(p|div)>|<br\s*\/?>/gi, " ")) // a table row stays on one line
        .replace(/<\/(p|div|tr|h[1-6]|li|table)>|<br\s*\/?>/gi, "\n")
        .replace(/<\/t[dh]>/gi, " | ")
        .replace(/<[^>]+>/g, " ")
        .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
        .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
        .replace(/&nbsp;/g, " ").replace(/&pound;/g, "£").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&")
        .replace(/[ \t ]+/g, " ")
        .replace(/ ?\n ?/g, "\n")
        .replace(/(?:\| ?)+$/gm, "")
        .replace(/(?:\| )+\|/g, "|")
        .replace(/[ \t]+$/gm, "")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
}

async function fetchDocument(documentId: string, accept: string): Promise<Uint8Array> {
    return withTimeout(60_000, async signal => {
        let url = `${DOC_BASE}/document/${seg(documentId)}/content`;
        let res = await fetch(url, { headers: { Authorization: authHeader(), Accept: accept }, redirect: "manual", signal });
        for (let hop = 0; res.status >= 300 && res.status < 400; hop++) {
            if (hop >= MAX_REDIRECTS) throw new Error("The document service redirected too many times.");
            const target = isAllowedDocumentUrl(res.headers.get("location") ?? "", url);
            if (!target) throw new Error("The document service redirected somewhere unexpected, so the document wasn't fetched.");
            url = target.toString();
            res = await fetch(url, { redirect: "manual", signal }); // no credentials: the link is signed, and S3 rejects a second kind of auth
        }
        if (!res.ok) throw new Error(`HTTP ${res.status}: ${res.statusText}`);
        const declared = Number(res.headers.get("content-length") ?? 0);
        if (declared > MAX_DOCUMENT_BYTES) throw new Error(`The document is ${Math.round(declared / 1e6)} MB, over the 50 MB limit.`);
        const bytes = new Uint8Array(await res.arrayBuffer());
        if (bytes.byteLength > MAX_DOCUMENT_BYTES) throw new Error("The document is over the 50 MB limit.");
        return bytes;
    });
}

function downloadDir(): string {
    const dir = process.env.COMPANIES_HOUSE_DOWNLOAD_DIR || (existsSync("data/downloads") ? resolve("data/downloads") : tmpdir());
    mkdirSync(dir, { recursive: true });
    return dir;
}

function textPage(text: string, args: any) {
    const offset = Math.max(Number(args.offset) || 0, 0);
    const size = Math.max(Number(args.max_chars) || DEFAULT_TEXT_CHARS, 1000);
    return { format: "text", total_chars: text.length, offset, next_offset: offset + size < text.length ? offset + size : null, text: text.slice(offset, offset + size) };
}

/** Text from a digital PDF, or null for a scan. */
export async function pdfText(bytes: Uint8Array, pages: number | null): Promise<string | null> {
    const parser = new PDFParse({ data: bytes });
    try {
        const text = (await parser.getText()).text.replace(/\n-- \d+ of \d+ --\n/g, "\n").trim();
        return text.length >= MIN_TEXT_CHARS_PER_PAGE * Math.max(pages ?? 1, 1) ? text : null;
    } finally {
        await parser.destroy();
    }
}

async function filingDocument(args: any): Promise<unknown> {
    const documentId = String(args.document_id ?? "").trim().replace(/\/content$/, "").split("/").pop() ?? "";
    if (!documentId) throw new Error("document_id is required");
    const meta = await chFetch(`/document/${seg(documentId)}`, DOC_BASE);
    const formats = Object.keys(meta.resources ?? {});
    const base = { document_id: documentId, company_number: meta.company_number, category: meta.category, created: meta.created_at, pages: meta.pages ?? null, formats };

    if (args.format !== "pdf" && formats.includes("application/xhtml+xml")) {
        return { ...base, ...textPage(xhtmlToText(new TextDecoder().decode(await fetchDocument(documentId, "application/xhtml+xml"))), args) };
    }
    if (!formats.includes("application/pdf")) throw new Error(`No PDF for this document. Available: ${formats.join(", ") || "none"}`);
    const bytes = await fetchDocument(documentId, "application/pdf");
    const file = `companies-house-${meta.company_number ?? "filing"}-${documentId.replace(/[^\w-]/g, "_")}.pdf`;
    const path = join(downloadDir(), file);
    writeFileSync(path, bytes);
    const saved = { file, path, bytes: bytes.byteLength };
    if (args.format === "pdf") return { ...base, format: "pdf", ...saved };
    const text = await pdfText(bytes, meta.pages ?? null);
    if (text) return { ...base, ...saved, ...textPage(text, args) };
    return { ...base, format: "scan", ...saved, note: "This filing is a scan with no readable text, so its contents can't be read here. The PDF has been saved." };
}

const officerSummary = (o: any) => ({
    officer_id: officerIdFrom(o.links?.officer?.appointments),
    name: o.name,
    role: o.officer_role,
    appointed: o.appointed_on,
    resigned: o.resigned_on ?? null,
    nationality: o.nationality,
    occupation: o.occupation,
    country: o.country_of_residence,
    born: birthMonth(o.date_of_birth),
});

const companyProfile = (d: any) => ({
    number: d.company_number,
    name: d.company_name,
    status: d.company_status,
    status_detail: d.company_status_detail ?? null,
    type: d.type,
    created: d.date_of_creation,
    ceased: d.date_of_cessation ?? null,
    jurisdiction: d.jurisdiction,
    address: d.registered_office_address,
    sic_codes: d.sic_codes,
    previous_names: (d.previous_company_names ?? []).map((p: any) => ({ name: p.name, from: p.effective_from, to: p.ceased_on })),
    has_insolvency: d.has_insolvency_history,
    has_charges: d.has_charges,
    accounts: { last_made_up_to: d.accounts?.last_accounts?.made_up_to ?? null, type: d.accounts?.last_accounts?.type ?? null, next_due: d.accounts?.next_due ?? null, overdue: d.accounts?.overdue ?? false },
    confirmation_statement: { last_made_up_to: d.confirmation_statement?.last_made_up_to ?? null, next_due: d.confirmation_statement?.next_due ?? null, overdue: d.confirmation_statement?.overdue ?? false },
    registered_office_in_dispute: d.registered_office_is_in_dispute ?? false,
    undeliverable_office_address: d.undeliverable_registered_office_address ?? false,
});

const ownership = (psc: any, statements: any) => ({
    total: psc?.total_results ?? psc?.items?.length ?? 0,
    active: psc?.active_count ?? null,
    ceased: psc?.ceased_count ?? null,
    items: (psc?.items ?? []).map((p: any) => ({
        name: p.name,
        kind: p.kind,
        control: p.natures_of_control,
        notified: p.notified_on,
        ceased: p.ceased_on ?? null,
        nationality: p.nationality ?? null,
        country: p.country_of_residence ?? p.identification?.country_registered ?? null,
        born: birthMonth(p.date_of_birth),
    })),
    statements: (statements?.items ?? []).map((s: any) => ({ statement: s.statement, notified: s.notified_on, ceased: s.ceased_on ?? null })),
});

const chargeSummary = (data: any) => ({
    total: data?.total_count ?? 0,
    satisfied: data?.satisfied_count ?? 0,
    part_satisfied: data?.part_satisfied_count ?? 0,
    items: (data?.items ?? []).map((c: any) => ({
        code: c.charge_code ?? c.charge_number,
        status: c.status,
        created: c.created_on,
        delivered: c.delivered_on,
        satisfied: c.satisfied_on ?? null,
        entitled: (c.persons_entitled ?? []).map((p: any) => p.name),
        secures: c.secured_details?.description ?? null,
        over: c.particulars?.description ?? null,
    })),
});

const disqualification = (d: any) => ({
    name: d.name ?? [d.forename, d.other_forenames, d.surname].filter(Boolean).join(" "),
    nationality: d.nationality ?? null,
    born: d.date_of_birth ?? null,
    disqualifications: (d.disqualifications ?? []).map((q: any) => ({
        from: q.disqualified_from,
        until: q.disqualified_until,
        reason: q.reason ? [q.reason.act, q.reason.section, q.reason.description_identifier].filter(Boolean).join(" ") : null,
        court: q.court_name ?? null,
        heard: q.heard_on ?? null,
        companies: q.company_names ?? [],
    })),
});

async function disqualificationsFor(officerId: string, kind?: string): Promise<any | null> {
    const kinds = kind === "natural" || kind === "corporate" ? [kind] : ["natural", "corporate"];
    for (const k of kinds) {
        const found = await chFetchOptional(`/disqualified-officers/${k}/${seg(officerId)}`);
        if (found) return { kind: k, ...disqualification(found) };
    }
    return null;
}

export interface DiligenceFacts { profile: any; officers: any[]; ownership: any; charges: any; disqualified: any[]; pscExempt?: boolean; today?: Date }

/** Listed companies and some others are exempt from the persons with significant control rules. */
export function hasActivePscExemption(exemptions: any): boolean {
    return Object.values(exemptions ?? {}).some((e: any) => String(e?.exemption_type ?? "").startsWith("psc-") && (e?.items ?? []).some((i: any) => !i.exempt_to));
}

/** What someone checking this company would want pointed out. Register facts only: no judgement on the company. */
export function diligenceFlags(f: DiligenceFacts): string[] {
    const flags: string[] = [];
    const p = f.profile;
    if (p.status && p.status !== "active") flags.push(`Company status is ${p.status}.`);
    if (p.accounts?.overdue) flags.push(`Accounts are overdue (due ${p.accounts.next_due ?? "date unknown"}).`);
    if (p.confirmation_statement?.overdue) flags.push(`Confirmation statement is overdue (due ${p.confirmation_statement.next_due ?? "date unknown"}).`);
    if (p.has_insolvency) flags.push("Has an insolvency history.");
    if (p.registered_office_in_dispute) flags.push("Registered office is in dispute.");
    if (p.undeliverable_office_address) flags.push("Registered office address is marked undeliverable.");
    const outstanding = (f.charges?.items ?? []).filter((c: any) => c.status === "outstanding" || c.status === "part-satisfied").length;
    if (outstanding) flags.push(`${outstanding} charge(s) outstanding or part satisfied.`);
    const active = f.officers.filter(o => !o.resigned);
    if (!active.length) flags.push("No active officers on the register.");
    const yearAgo = (f.today ?? new Date()).getTime() - 365 * 86_400_000;
    const left = f.officers.filter(o => o.resigned && Date.parse(o.resigned) >= yearAgo);
    if (left.length) flags.push(`${left.length} officer(s) resigned in the last 12 months: ${left.map(o => o.name).join("; ")}.`);
    if (!f.pscExempt && !f.ownership.items.some((x: any) => !x.ceased) && !f.ownership.statements.some((s: any) => !s.ceased)) flags.push("No active person with significant control, and no statement explaining why.");
    for (const d of f.disqualified) flags.push(`${d.name} is on the disqualified directors register under this officer's id.`);
    return flags;
}

async function companyDueDiligence(number: string): Promise<unknown> {
    const n = seg(number);
    const [profile, officerData, psc, statements, charges, insolvency, filings, exemptions] = await Promise.all([
        chFetch(`/company/${n}`),
        chFetchOptional(`/company/${n}/officers?items_per_page=100`),
        chFetchOptional(`/company/${n}/persons-with-significant-control?items_per_page=100`),
        chFetchOptional(`/company/${n}/persons-with-significant-control-statements?items_per_page=100`),
        chFetchOptional(`/company/${n}/charges?items_per_page=100`),
        chFetchOptional(`/company/${n}/insolvency`),
        chFetchOptional(`/company/${n}/filing-history?items_per_page=5`),
        chFetchOptional(`/company/${n}/exemptions`),
    ]);
    const prof = companyProfile(profile);
    const officers = (officerData?.items ?? []).map(officerSummary);
    const own = ownership(psc, statements);
    const pscExempt = hasActivePscExemption(exemptions?.exemptions);
    const chg = chargeSummary(charges);
    const activeIds = [...new Set(officers.filter((o: any) => !o.resigned && o.officer_id).map((o: any) => o.officer_id as string))] as string[];
    const checked = activeIds.slice(0, 25);
    const disqualified = (await Promise.all(checked.map(id => disqualificationsFor(id)))).filter(Boolean);
    return {
        profile: prof,
        flags: diligenceFlags({ profile: prof, officers, ownership: own, charges: chg, disqualified, pscExempt }),
        officers: { total: officerData?.total_results ?? officers.length, resigned: officerData?.resigned_count ?? null, items: officers },
        ownership: { ...own, exempt_from_psc_rules: pscExempt },
        charges: chg,
        insolvency_cases: (insolvency?.cases ?? []).map((c: any) => ({ type: c.type, dates: c.dates, practitioners: (c.practitioners ?? []).map((p: any) => p.name) })),
        recent_filings: (filings?.items ?? []).map((f: any) => ({ date: f.date, type: f.type, description: f.description })),
        disqualification_check: { officers_checked: checked.length, of_active: activeIds.length, matches: disqualified, note: "Checked by officer id only. One person can hold several ids, so no match doesn't prove someone was never disqualified." },
    };
}

async function officerNetwork(number: string, limit: number): Promise<unknown> {
    const n = seg(number);
    const data = await chFetch(`/company/${n}/officers?items_per_page=100`);
    const active = (data.items ?? []).map(officerSummary).filter((o: any) => !o.resigned && o.officer_id);
    const unique = [...new Map(active.map((o: any) => [o.officer_id, o])).values()].slice(0, Math.min(Math.max(limit, 1), 25)) as any[];
    const companies = new Map<string, { number: string; name: string; officers: string[] }>();
    const officers = await Promise.all(unique.map(async o => {
        const appts = await chFetch(`/officers/${seg(o.officer_id)}/appointments?items_per_page=50&filter=active`);
        const others = (appts.items ?? []).filter((a: any) => a.appointed_to?.company_number !== number.trim());
        for (const a of others) {
            const num = a.appointed_to?.company_number;
            if (!num) continue;
            const entry = companies.get(num) ?? { number: num, name: a.appointed_to?.company_name as string, officers: [] as string[] };
            if (!entry.officers.includes(o.name)) entry.officers.push(o.name);
            companies.set(num, entry);
        }
        return { officer_id: o.officer_id, name: o.name, total_active_appointments: appts.active_count ?? appts.items?.length ?? 0, other_companies: others.length };
    }));
    return {
        company_number: number.trim(),
        officers,
        shared_companies: [...companies.values()].filter(c => c.officers.length > 1),
        companies: [...companies.values()],
        note: "Active appointments only, up to 50 per officer. One person can hold several officer ids, so this may not show everything.",
    };
}

const companyNumber = { company_number: { type: "string", description: "Companies House number (e.g. 12345678)" } };
const paging = {
    limit: { type: "number", description: "Number of results, up to 100" },
    start: { type: "number", description: "Results to skip, for the next page" },
};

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
        description: "Get a UK company's profile by number: status, address, SIC codes, previous names, and when accounts and the confirmation statement are due or overdue. Requires COMPANIES_HOUSE_API_KEY.",
        inputSchema: { type: "object", properties: companyNumber, required: ["company_number"] },
    },
    {
        name: "get_company_officers",
        description: "Get the current and past officers (directors, secretaries) of a UK company, with the officer_id used by the other officer tools. Requires COMPANIES_HOUSE_API_KEY.",
        inputSchema: { type: "object", properties: { ...companyNumber, ...paging }, required: ["company_number"] },
    },
    {
        name: "get_company_filing_history",
        description: "Get a UK company's filing history (accounts, confirmations, etc.), with the document_id for reading a filing. Requires COMPANIES_HOUSE_API_KEY.",
        inputSchema: {
            type: "object",
            properties: {
                ...companyNumber,
                ...paging,
                category: { type: "string", description: "Optional filter, e.g. accounts, confirmation-statement, officers, capital, charges" },
            },
            required: ["company_number"],
        },
    },
    {
        name: "get_filing_document",
        description: "Read a filed document using a document_id from get_company_filing_history. Returns its text, a section at a time for long documents. A scanned filing can't be read, but its PDF is saved. Requires COMPANIES_HOUSE_API_KEY.",
        inputSchema: {
            type: "object",
            properties: {
                document_id: { type: "string", description: "document_id from get_company_filing_history" },
                format: { type: "string", enum: ["auto", "pdf"], description: "auto (default) returns the text; pdf only saves the PDF, to send as a file" },
                offset: { type: "number", description: "Character to start from, for long documents (use next_offset)" },
                max_chars: { type: "number", description: "Characters to return (default: 30000)" },
            },
            required: ["document_id"],
        },
    },
    {
        name: "get_company_ownership",
        description: "Who owns or controls a UK company: its persons with significant control (PSCs), including corporate owners, and any statements filed instead. Requires COMPANIES_HOUSE_API_KEY.",
        inputSchema: { type: "object", properties: companyNumber, required: ["company_number"] },
    },
    {
        name: "get_company_charges",
        description: "Charges (secured debts such as mortgages and debentures) registered against a UK company, and who holds them. Requires COMPANIES_HOUSE_API_KEY.",
        inputSchema: { type: "object", properties: { ...companyNumber, ...paging }, required: ["company_number"] },
    },
    {
        name: "get_company_insolvency",
        description: "Insolvency cases for a UK company: type, dates and practitioners. Requires COMPANIES_HOUSE_API_KEY.",
        inputSchema: { type: "object", properties: companyNumber, required: ["company_number"] },
    },
    {
        name: "get_company_registers",
        description: "Which of a UK company's statutory registers are held at Companies House rather than at the company. Requires COMPANIES_HOUSE_API_KEY.",
        inputSchema: { type: "object", properties: companyNumber, required: ["company_number"] },
    },
    {
        name: "get_company_exemptions",
        description: "Exemptions a UK company has from the persons with significant control rules. Requires COMPANIES_HOUSE_API_KEY.",
        inputSchema: { type: "object", properties: companyNumber, required: ["company_number"] },
    },
    {
        name: "get_uk_establishments",
        description: "UK branches registered by an overseas company. Requires COMPANIES_HOUSE_API_KEY.",
        inputSchema: { type: "object", properties: companyNumber, required: ["company_number"] },
    },
    {
        name: "search_officers",
        description: "Search Companies House for company officers by name, to find the officer_id for their appointments. Requires COMPANIES_HOUSE_API_KEY.",
        inputSchema: { type: "object", properties: { query: { type: "string", description: "Person or corporate officer name" }, ...paging }, required: ["query"] },
    },
    {
        name: "get_officer_appointments",
        description: "All the company appointments held under one officer_id. Requires COMPANIES_HOUSE_API_KEY.",
        inputSchema: {
            type: "object",
            properties: {
                officer_id: { type: "string", description: "officer_id from search_officers or get_company_officers" },
                active_only: { type: "boolean", description: "Leave out resigned appointments" },
                ...paging,
            },
            required: ["officer_id"],
        },
    },
    {
        name: "search_disqualified_officers",
        description: "Search the register of disqualified company directors by name. A name match alone doesn't show it's the same person. Requires COMPANIES_HOUSE_API_KEY.",
        inputSchema: { type: "object", properties: { query: { type: "string", description: "Name to search for" }, ...paging }, required: ["query"] },
    },
    {
        name: "get_officer_disqualifications",
        description: "Disqualification details for an officer_id: dates, legal reason, court and companies named. No record doesn't prove someone was never disqualified, as one person can hold several ids. Requires COMPANIES_HOUSE_API_KEY.",
        inputSchema: {
            type: "object",
            properties: {
                officer_id: { type: "string", description: "officer_id from another officer tool, or the id from search_disqualified_officers" },
                kind: { type: "string", enum: ["natural", "corporate"], description: "Person or corporate officer. Checks both if left out." },
            },
            required: ["officer_id"],
        },
    },
    {
        name: "company_due_diligence",
        description: "One full report on a UK company for due diligence or a general company check: profile, flags to look at, officers, ownership, charges, insolvency, recent filings and a disqualification check on active officers. Requires COMPANIES_HOUSE_API_KEY.",
        inputSchema: { type: "object", properties: companyNumber, required: ["company_number"] },
    },
    {
        name: "officer_network",
        description: "What other companies a UK company's active officers are involved in, and which they share. Requires COMPANIES_HOUSE_API_KEY.",
        inputSchema: {
            type: "object",
            properties: { ...companyNumber, limit: { type: "number", description: "Officers to include, up to 25 (default: 10)" } },
            required: ["company_number"],
        },
    },
];

export async function handleCompaniesTool(name: string, args: any): Promise<string> {
    try {
        const number = seg(args.company_number);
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
            case "get_company":
                return ok(companyProfile(await chFetch(`/company/${number}`)));
            case "get_company_officers": {
                const data = await chFetch(`/company/${number}/officers?${page(args, 35)}`);
                return ok({ total: data.total_results ?? null, active: data.active_count ?? null, resigned: data.resigned_count ?? null, items: (data.items ?? []).map(officerSummary) });
            }
            case "get_company_filing_history": {
                const category = args.category ? `&category=${encodeURIComponent(args.category)}` : "";
                const data = await chFetch(`/company/${number}/filing-history?${page(args, 10)}${category}`);
                return ok({
                    total: data.total_count ?? null,
                    items: (data.items ?? []).map((f: any) => ({
                        date: f.date,
                        category: f.category,
                        description: f.description,
                        details: f.description_values ?? null,
                        type: f.type,
                        pages: f.pages ?? null,
                        document_id: f.links?.document_metadata?.split("/").pop() ?? null,
                    })),
                });
            }
            case "get_filing_document":
                return ok(await filingDocument(args));
            case "get_company_ownership": {
                const [psc, statements] = await Promise.all([
                    chFetchOptional(`/company/${number}/persons-with-significant-control?items_per_page=100`),
                    chFetchOptional(`/company/${number}/persons-with-significant-control-statements?items_per_page=100`),
                ]);
                return ok(ownership(psc, statements));
            }
            case "get_company_charges":
                return ok(chargeSummary(await chFetchOptional(`/company/${number}/charges?${page(args, 25)}`)));
            case "get_company_insolvency": {
                const data = await chFetchOptional(`/company/${number}/insolvency`);
                return ok(data ? { has_cases: true, status: data.status ?? null, cases: (data.cases ?? []).map((c: any) => ({ type: c.type, dates: c.dates, practitioners: (c.practitioners ?? []).map((p: any) => ({ name: p.name, role: p.role, address: addressText(p.address) })) })) } : { has_cases: false });
            }
            case "get_company_registers": {
                const data = await chFetchOptional(`/company/${number}/registers`);
                return ok(data ? { registers: data.registers } : { registers: null, note: "No registers held at Companies House." });
            }
            case "get_company_exemptions": {
                const data = await chFetchOptional(`/company/${number}/exemptions`);
                return ok(data ? { exemptions: data.exemptions } : { exemptions: null, note: "No exemptions recorded." });
            }
            case "get_uk_establishments": {
                const data = await chFetchOptional(`/company/${number}/uk-establishments`);
                return ok({ items: (data?.items ?? []).map((e: any) => ({ number: e.company_number, name: e.company_name, status: e.company_status, locality: e.locality })) });
            }
            case "search_officers": {
                const data = await chFetch(`/search/officers?q=${encodeURIComponent(args.query)}&${page(args, 20)}`);
                return ok({
                    total: data.total_results ?? null,
                    items: (data.items ?? []).map((o: any) => ({
                        officer_id: officerIdFrom(o.links?.self),
                        name: o.title,
                        appointments: o.appointment_count,
                        born: birthMonth(o.date_of_birth),
                        address: o.address_snippet,
                    })),
                });
            }
            case "get_officer_appointments": {
                const filter = args.active_only ? "&filter=active" : "";
                const data = await chFetch(`/officers/${seg(args.officer_id)}/appointments?${page(args, 35)}${filter}`);
                return ok({
                    name: data.name,
                    total: data.total_results ?? null,
                    active: data.active_count ?? null,
                    born: birthMonth(data.date_of_birth),
                    items: (data.items ?? []).map((a: any) => ({
                        company_number: a.appointed_to?.company_number,
                        company_name: a.appointed_to?.company_name,
                        company_status: a.appointed_to?.company_status,
                        role: a.officer_role,
                        appointed: a.appointed_on ?? a.appointed_before ?? null,
                        resigned: a.resigned_on ?? null,
                        occupation: a.occupation ?? null,
                    })),
                });
            }
            case "search_disqualified_officers": {
                const data = await chFetch(`/search/disqualified-officers?q=${encodeURIComponent(args.query)}&${page(args, 20)}`);
                return ok({
                    total: data.total_results ?? null,
                    items: (data.items ?? []).map((o: any) => {
                        const [, kind, id] = String(o.links?.self ?? "").match(/disqualified-officers\/(natural|corporate)\/([^/]+)/) ?? [];
                        return { officer_id: id ?? null, kind: kind ?? null, name: o.title, born: o.date_of_birth ?? null, address: o.address_snippet ?? null, description: o.description ?? null };
                    }),
                    note: "A name match alone doesn't show it's the same person. Compare the date of birth and address.",
                });
            }
            case "get_officer_disqualifications": {
                const found = await disqualificationsFor(String(args.officer_id ?? ""), args.kind);
                return ok(found ?? { disqualifications: [], note: "No disqualification recorded under this id. One person can hold several ids, so this doesn't prove someone was never disqualified." });
            }
            case "company_due_diligence":
                return ok(await companyDueDiligence(String(args.company_number ?? "")));
            case "officer_network":
                return ok(await officerNetwork(String(args.company_number ?? ""), Number(args.limit) || 10));
            default:
                return err(`Unknown companies tool: ${name}`);
        }
    } catch (e: any) {
        return err(e.message);
    }
}
