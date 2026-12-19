import assert from "node:assert/strict";
import test from "node:test";
import { isCliEntrypoint, validateAuditExit, validateAuditReport } from "./audit-dependencies.mjs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { copyFileSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";

const paths = {
  "node_modules/@typescript-eslint/typescript-estree/node_modules/minimatch": { version: "10.2.4", dev: true },
  "node_modules/eslint": { version: "9.0.0", dev: true },
  "node_modules/@eslint-community/eslint-utils": { version: "4.0.0", dev: true },
};
const counts = (overrides = {}) => {
  const base = { info: 0, low: 0, moderate: 0, high: 0, critical: 0, ...overrides };
  return { ...base, total: base.info + base.low + base.moderate + base.high + base.critical };
};
const retiredAdvisory = () => ({
  source: 1244623,
  name: "minimatch",
  dependency: "minimatch",
  url: "https://github.com/advisories/GHSA-g3hv-75wg-m249",
  severity: "moderate",
  range: ">=7.0.0 <11.0.1",
});
function report(entries = {}, metadata = counts()) {
  return { auditReportVersion: 2, vulnerabilities: entries, metadata: { vulnerabilities: metadata } };
}
function retiredMinimatchGraph() {
  return {
    minimatch: {
      name: "minimatch",
      severity: "moderate",
      range: ">=7.0.0 <11.0.1",
      nodes: ["node_modules/@typescript-eslint/typescript-estree/node_modules/minimatch"],
      via: [retiredAdvisory()],
    },
    eslint: {
      name: "eslint",
      severity: "moderate",
      range: ">=4.1.0",
      nodes: ["node_modules/eslint"],
      via: ["@eslint-community/eslint-utils", "minimatch"],
    },
    "@eslint-community/eslint-utils": {
      name: "@eslint-community/eslint-utils",
      severity: "moderate",
      range: "*",
      nodes: ["node_modules/@eslint-community/eslint-utils"],
      via: ["eslint"],
    },
  };
}

test("clean production and full reports pass", () => {
  assert.deepEqual(validateAuditReport(report({}, counts()), { lockPackages: paths, production: true }), { ok: true, accepted: 0 });
  assert.deepEqual(validateAuditReport(report({}, counts()), { lockPackages: paths }), { ok: true, accepted: 0 });
  assert.equal(validateAuditExit(report({}, counts()), 0, { production: true }).ok, true);
  assert.equal(validateAuditExit(report({}, counts()), 0).ok, true);
});

test("any vulnerability fails closed in both production and full audits including the retired minimatch exception", () => {
  for (const severity of ["info", "low", "moderate", "high", "critical"]) {
    const entries = { example: { name: "example", severity, range: "*", nodes: ["node_modules/eslint"], via: [] } };
    const metadata = counts({ [severity]: 1 });
    assert.match(
      validateAuditReport(report(entries, metadata), { lockPackages: paths, production: true }).reason,
      /production dependencies contain vulnerabilities: example/,
    );
    assert.match(
      validateAuditReport(report(entries, metadata), { lockPackages: paths }).reason,
      /dependencies contain vulnerabilities: example/,
    );
  }
  const retired = retiredMinimatchGraph();
  const retiredResult = validateAuditReport(report(retired, counts({ moderate: 3 })), { lockPackages: paths });
  assert.equal(retiredResult.ok, false);
  assert.match(retiredResult.reason, /minimatch/);
});

test("exit status validation rejects findings and status mismatches for production and full audits", () => {
  const entries = retiredMinimatchGraph();
  assert.match(validateAuditExit(report(entries, counts({ moderate: 3 })), 1, { production: true }).reason, /production audit returned findings/);
  assert.match(validateAuditExit(report(entries, counts({ moderate: 3 })), 1).reason, /full dependency audit returned findings/);
  assert.match(validateAuditExit(report({}, counts()), 1, { production: true }).reason, /status/);
  assert.match(validateAuditExit(report({}, counts()), 1).reason, /status/);
  assert.match(validateAuditExit(report(entries, counts({ moderate: 3 })), 0, { production: true }).reason, /status/);
  assert.match(validateAuditExit(report(entries, counts({ moderate: 3 })), 0).reason, /status/);
  assert.match(validateAuditExit(report({}, counts()), 2).reason, /unexpected status/);
  assert.match(validateAuditExit(report({}, counts()), null).reason, /unexpected status/);
});

test("schema, metadata, malformed entries and missing lockPackages fail closed", () => {
  assert.match(validateAuditReport(null, { lockPackages: paths }).reason, /malformed/);
  assert.match(validateAuditReport({ auditReportVersion: 1, vulnerabilities: {}, metadata: { vulnerabilities: counts() } }, { lockPackages: paths }).reason, /malformed/);
  assert.match(validateAuditReport({ ...report({}, counts()), error: {} }, { lockPackages: paths }).reason, /error/);
  assert.match(validateAuditReport({ auditReportVersion: 2, vulnerabilities: {}, metadata: {} }, { lockPackages: paths }).reason, /missing/);
  assert.match(validateAuditReport(report({}, { ...counts(), low: -1, total: -1 }), { lockPackages: paths }).reason, /invalid/);
  assert.match(validateAuditReport(report({}, { ...counts(), total: 1 }), { lockPackages: paths }).reason, /total/);
  assert.match(validateAuditReport(report({ bad: null }, counts()), { lockPackages: paths }).reason, /malformed vulnerability entry/);
  assert.match(validateAuditReport(report({ bad: [] }, counts()), { lockPackages: paths }).reason, /malformed vulnerability entry/);
  assert.match(validateAuditReport(report({ bad: { severity: "extreme" } }, counts()), { lockPackages: paths }).reason, /malformed vulnerability entry/);
  assert.match(validateAuditReport(report({ a: { severity: "low" } }, counts({ moderate: 1 })), { lockPackages: paths }).reason, /do not match/);
  for (const invalidLock of [undefined, null, [], "bad"]) {
    assert.match(validateAuditReport(report({}, counts()), { lockPackages: invalidLock, production: true }).reason, /package-lock/);
    assert.match(validateAuditReport(report({}, counts()), { lockPackages: invalidLock }).reason, /package-lock/);
  }
  assert.equal(isCliEntrypoint(import.meta.url, fileURLToPath(import.meta.url)), true);
  assert.equal(isCliEntrypoint(import.meta.url, fileURLToPath(new URL("./audit-dependencies.mjs", import.meta.url))), false);
  assert.equal(isCliEntrypoint(import.meta.url, undefined), false);
});

test("CLI entrypoints with spaces and symlinks fail visibly when their lockfile is absent or malformed", () => {
  const directory = mkdtempSync(resolve(tmpdir(), "qa audit gate "));
  const entry = resolve(directory, "audit-dependencies.mjs");
  try {
    copyFileSync(fileURLToPath(new URL("./audit-dependencies.mjs", import.meta.url)), entry);
    const alias = resolve(directory, "alias.mjs");
    symlinkSync(entry, alias);
    for (const cliPath of [entry, alias]) {
      const result = spawnSync(process.execPath, [cliPath], { cwd: directory, encoding: "utf8", timeout: 10_000 });
      assert.ifError(result.error);
      assert.equal(result.signal, null);
      assert.equal(result.status, 1);
      assert.match(result.stderr, /Dependency audit gate failed/);
      assert.match(result.stderr, /package-lock\.json/);
    }
    for (const invalidJson of ["null", "42", "{}"]) {
      writeFileSync(resolve(directory, "package-lock.json"), invalidJson);
      const result = spawnSync(process.execPath, [entry], { cwd: directory, encoding: "utf8", timeout: 10_000 });
      assert.ifError(result.error);
      assert.equal(result.signal, null);
      assert.equal(result.status, 1);
      assert.match(result.stderr, /Dependency audit gate failed/);
      assert.match(result.stderr, /package-lock\.json/);
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
