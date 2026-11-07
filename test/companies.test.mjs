import test from "node:test";
import assert from "node:assert/strict";
import { officerIdFrom, isAllowedDocumentUrl, xhtmlToText, diligenceFlags, hasActivePscExemption } from "../dist/tools/companies.js";

const BASE = "https://document-api.company-information.service.gov.uk/document/a/content";

test("reads the officer id from a Companies House link", () => {
    assert.equal(officerIdFrom("/officers/AbC-123/appointments"), "AbC-123");
    assert.equal(officerIdFrom(undefined), null);
});

test("only follows document links to Companies House or its S3 region, over https", () => {
    assert.ok(isAllowedDocumentUrl("https://s3.eu-west-2.amazonaws.com/bucket/doc?sig=1", BASE));
    assert.ok(isAllowedDocumentUrl("https://ch-bucket.s3.eu-west-2.amazonaws.com/doc", BASE));
    assert.ok(isAllowedDocumentUrl("/document/a/other", BASE));
    for (const bad of ["http://s3.eu-west-2.amazonaws.com/d", "https://192.168.1.1/x", "https://evil.com/company-information.service.gov.uk", "https://s3.eu-west-2.amazonaws.com.evil.com/d", "https://evil-company-information.service.gov.uk/x", "http://[", ""]) {
        assert.equal(isAllowedDocumentUrl(bad, BASE), null, bad);
    }
});

test("turns filed accounts into readable text without the hidden tagging", () => {
    const text = xhtmlToText(`<html><head><title>x</title><style>p{}</style></head><body><div style="display:none"><ix:header><ix:hidden>SECRET</ix:hidden></ix:header></div>
        <p>Profit &amp; loss</p><table><tr><td><p>Turnover</p></td><td><p>&pound;1,000</p></td><td></td></tr></table></body></html>`);
    assert.ok(!text.includes("SECRET"));
    assert.ok(text.includes("Profit & loss"));
    assert.ok(text.includes("Turnover | £1,000"));
});

const clean = {
    profile: { status: "active", accounts: { overdue: false }, confirmation_statement: { overdue: false } },
    officers: [{ name: "A", resigned: null }],
    ownership: { items: [{ name: "A", ceased: null }], statements: [] },
    charges: { items: [{ status: "satisfied" }] },
    disqualified: [],
    today: new Date("2026-11-07"),
};

test("raises no flags on a company in good order", () => {
    assert.deepEqual(diligenceFlags(clean), []);
});

test("flags what a company check should point out", () => {
    const flags = diligenceFlags({
        profile: { status: "liquidation", has_insolvency: true, accounts: { overdue: true, next_due: "2026-01-01" }, confirmation_statement: { overdue: true } },
        officers: [{ name: "Gone", resigned: "2026-06-01" }, { name: "Old", resigned: "2020-06-01" }],
        ownership: { items: [], statements: [] },
        charges: { items: [{ status: "outstanding" }, { status: "satisfied" }] },
        disqualified: [{ name: "Gone" }],
        today: new Date("2026-11-07"),
    }).join(" ");
    for (const part of ["liquidation", "Accounts are overdue", "Confirmation statement is overdue", "insolvency", "1 charge", "No active officers", "1 officer(s) resigned", "Gone", "No active person with significant control", "disqualified"]) assert.ok(flags.includes(part), part);
    assert.ok(!flags.includes("Old"));
});

test("a statement explains having no significant controller", () => {
    assert.deepEqual(diligenceFlags({ ...clean, ownership: { items: [], statements: [{ statement: "no-individual", ceased: null }] } }), []);
});

test("a listed company's exemption explains having no significant controller, but a past one doesn't", () => {
    const current = { psc_exempt_as_trading_on_uk_regulated_market: { exemption_type: "psc-exempt-as-trading-on-uk-regulated-market", items: [{ exempt_from: "2018-06-18" }] } };
    const past = { psc_exempt_as_trading_on_uk_regulated_market: { exemption_type: "psc-exempt-as-trading-on-uk-regulated-market", items: [{ exempt_from: "2018-06-18", exempt_to: "2020-01-01" }] } };
    const other = { disclosure_transparency_rules_chapter_five_applies: { exemption_type: "disclosure-transparency-rules-chapter-five-applies", items: [{ exempt_from: "2017-06-07" }] } };
    assert.equal(hasActivePscExemption(current), true);
    assert.equal(hasActivePscExemption(past), false);
    assert.equal(hasActivePscExemption(other), false);
    assert.equal(hasActivePscExemption(undefined), false);
    assert.deepEqual(diligenceFlags({ ...clean, pscExempt: true, ownership: { items: [], statements: [] } }), []);
});
