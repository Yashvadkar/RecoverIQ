import assert from "node:assert/strict";
import test from "node:test";
import { startTestRouter, TEST_CASE_ID, TEST_ORG_ID } from "./testHelpers.js";

const { default: recoveryCasesRouter } = await import("../src/routes/recoveryCases.js");

const LOAN_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const LOAN_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const BORROWER_A = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const BORROWER_B = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const CASE_B = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";

const headers = {
  Authorization: "Bearer valid-token",
  "X-Organization-Id": TEST_ORG_ID,
  "Content-Type": "application/json",
};

function caseRow(overrides: Record<string, unknown> = {}) {
  return {
    id: TEST_CASE_ID,
    loan_id: LOAN_A,
    borrower_id: BORROWER_A,
    case_ref: "CASE-1",
    dpd: 45,
    missed_emi_count: 2,
    overdue_amount: 5000,
    status: "OPEN",
    opened_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-02T00:00:00Z",
    ...overrides,
  };
}

interface Fixture {
  cases: Array<Record<string, unknown>>;
  loans: Array<Record<string, unknown>>;
  failTable?: { table: string; status: number; code: string };
}

function handlerFor(fixture: Fixture) {
  return (table: string, method: string) => {
    if (fixture.failTable && fixture.failTable.table === table) {
      return {
        status: fixture.failTable.status,
        data: { code: fixture.failTable.code, message: `${table} is not accessible`, details: null, hint: null },
      };
    }
    if (table === "recovery_cases") return { data: fixture.cases, count: fixture.cases.length };
    if (table === "loan_accounts") return { data: fixture.loans, count: fixture.loans.length };
    if (table === "risk_assessments" && method === "POST") {
      return { status: 201, data: { id: "99999999-9999-4999-8999-999999999999", assessed_at: "2026-11-28T00:00:00Z" } };
    }
    if (method === "POST") return { status: 201, data: [] };
    return { data: [], count: 0 };
  };
}

async function listCases(fixture: Fixture) {
  const server = await startTestRouter("/api/v1/recovery-cases", recoveryCasesRouter, handlerFor(fixture));
  try {
    const res = await fetch(`${server.baseUrl}/api/v1/recovery-cases`, { headers });
    return { status: res.status, body: (await res.json()) as any };
  } finally {
    await server.close();
  }
}

test("riskAndCurrency: valid case gets a deterministic rules-v1 score and its real currency", async () => {
  // DPD 45 (+18), overdue 5% of outstanding (+5), 2 missed EMIs (+6), no other history (0) = 29 => MEDIUM
  const { status, body } = await listCases({
    cases: [caseRow()],
    loans: [{ id: LOAN_A, currency: "INR", outstanding_principal: 100000 }],
  });
  assert.equal(status, 200);
  const item = body.data.cases[0];
  assert.equal(item.riskAssessment.riskScore, 29);
  assert.equal(item.riskAssessment.riskLevel, "MEDIUM");
  assert.equal(item.riskStatus, "ASSESSED");
  assert.equal(item.currency, "INR");
  assert.equal(item.currencyStatus, "AVAILABLE");
  assert.deepEqual(body.data.availability, { risk: "AVAILABLE", currency: "AVAILABLE" });
  assert.deepEqual(body.data.warnings, []);
});

test("riskAndCurrency: each case keeps its own currency (no cross-currency assumption)", async () => {
  const { body } = await listCases({
    cases: [caseRow(), caseRow({ id: CASE_B, loan_id: LOAN_B, borrower_id: BORROWER_B, case_ref: "CASE-2" })],
    loans: [
      { id: LOAN_A, currency: "INR", outstanding_principal: 100000 },
      { id: LOAN_B, currency: "usd ", outstanding_principal: 100000 },
    ],
  });
  const byRef = Object.fromEntries(body.data.cases.map((c: any) => [c.case_ref, c.currency]));
  assert.deepEqual(byRef, { "CASE-1": "INR", "CASE-2": "USD" });
});

test("riskAndCurrency: unreadable loan yields null currency, never a defaulted one", async () => {
  // RLS with no visible loan row returns an empty array rather than an error.
  const { body } = await listCases({ cases: [caseRow()], loans: [] });
  const item = body.data.cases[0];
  assert.equal(item.currency, null);
  assert.equal(item.currencyStatus, "UNAVAILABLE");
  assert.equal(body.data.availability.currency, "UNAVAILABLE");
  assert.ok(body.data.warnings.length > 0);
});

test("riskAndCurrency: invalid stored currency is rejected rather than displayed", async () => {
  const { body } = await listCases({
    cases: [caseRow()],
    loans: [{ id: LOAN_A, currency: "??", outstanding_principal: 100000 }],
  });
  assert.equal(body.data.cases[0].currency, null);
  assert.equal(body.data.cases[0].currencyStatus, "UNAVAILABLE");
});

test("riskAndCurrency: a risk-engine configuration failure does not hide currency", async () => {
  const { status, body } = await listCases({
    cases: [caseRow()],
    loans: [{ id: LOAN_A, currency: "INR", outstanding_principal: 100000 }],
    failTable: { table: "borrower_interactions", status: 404, code: "42P01" },
  });
  assert.equal(status, 200);
  const item = body.data.cases[0];
  assert.equal(item.riskAssessment, null);
  assert.equal(item.riskStatus, "UNAVAILABLE");
  assert.equal(item.currency, "INR");
  assert.equal(body.data.availability.risk, "CONFIGURATION_ERROR");
  assert.equal(body.data.availability.currency, "AVAILABLE");
  assert.ok(body.data.warnings.some((w: string) => /migrations/i.test(w)));
});

test("riskAndCurrency: risk recovers on the next request once the schema is fixed (no process-lifetime latch)", async () => {
  const fixture: Fixture = {
    cases: [caseRow()],
    loans: [{ id: LOAN_A, currency: "INR", outstanding_principal: 100000 }],
    failTable: { table: "borrower_interactions", status: 404, code: "42P01" },
  };
  const first = await listCases(fixture);
  assert.equal(first.body.data.cases[0].riskAssessment, null);

  delete fixture.failTable; // migration applied; API NOT restarted
  const second = await listCases(fixture);
  assert.equal(second.body.data.cases[0].riskAssessment.riskScore, 29);
  assert.equal(second.body.data.availability.risk, "AVAILABLE");
});

test("riskAndCurrency: a transient failure is reported as temporary, not as a configuration problem", async () => {
  const { body } = await listCases({
    cases: [caseRow()],
    loans: [{ id: LOAN_A, currency: "INR", outstanding_principal: 100000 }],
    failTable: { table: "payment_promises", status: 500, code: "XX000" },
  });
  assert.equal(body.data.availability.risk, "TEMPORARY_ERROR");
  assert.equal(body.data.cases[0].currency, "INR");
});

test("riskAndCurrency: invalid case metrics produce no fabricated score", async () => {
  const { body } = await listCases({
    cases: [caseRow({ dpd: null })],
    loans: [{ id: LOAN_A, currency: "INR", outstanding_principal: 100000 }],
  });
  const item = body.data.cases[0];
  assert.equal(item.riskAssessment, null);
  assert.equal(item.riskStatus, "INVALID_CASE_DATA");
  assert.equal(body.data.availability.risk, "AVAILABLE");
});

test("riskAndCurrency: zero overdue lowers risk and CLOSED cases are forced low", async () => {
  const { body } = await listCases({
    cases: [caseRow({ dpd: 0, missed_emi_count: 0, overdue_amount: 0, status: "CLOSED" })],
    loans: [{ id: LOAN_A, currency: "INR", outstanding_principal: 100000 }],
  });
  // overdue 0 (-6) + closed (-20) clamps to 0
  assert.equal(body.data.cases[0].riskAssessment.riskScore, 0);
  assert.equal(body.data.cases[0].riskAssessment.riskLevel, "LOW");
});

test("riskAndCurrency: risk-assessment endpoint returns 503 on configuration error and recovers", async () => {
  const fixture: Fixture = {
    cases: [caseRow()],
    loans: [{ id: LOAN_A, currency: "INR", outstanding_principal: 100000 }],
    failTable: { table: "borrower_interactions", status: 404, code: "42P01" },
  };
  const call = async () => {
    const server = await startTestRouter("/api/v1/recovery-cases", recoveryCasesRouter, (table, method, url) => {
      if (table === "recovery_cases" && fixture.cases.length) return { data: fixture.cases[0] };
      return handlerFor(fixture)(table, method);
    });
    try {
      return await fetch(`${server.baseUrl}/api/v1/recovery-cases/${TEST_CASE_ID}/risk-assessment`, { headers });
    } finally {
      await server.close();
    }
  };
  const failing = await call();
  assert.equal(failing.status, 503);
  delete fixture.failTable;
  const ok = await call();
  assert.equal(ok.status, 200);
  assert.equal(((await ok.json()) as any).data.riskScore, 29);
});

test("riskAndCurrency: case detail warns when the loan is not readable instead of implying a currency", async () => {
  const server = await startTestRouter("/api/v1/recovery-cases", recoveryCasesRouter, (table) => {
    if (table === "recovery_cases") return { data: caseRow({ resolved_at: null, closed_at: null, created_at: "2026-01-01T00:00:00Z" }) };
    if (table === "loan_accounts") return { data: null };
    return { data: [], count: 0 };
  });
  try {
    const res = await fetch(`${server.baseUrl}/api/v1/recovery-cases/${TEST_CASE_ID}`, { headers });
    assert.equal(res.status, 200);
    const body = (await res.json()) as any;
    assert.equal(body.data.loan, null);
    assert.match(body.data.financialWarning, /loan currency/i);
  } finally {
    await server.close();
  }
});
