import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const SEVERITIES = ["info", "low", "moderate", "high", "critical"];

function fail(message) {
  return { ok: false, reason: message };
}

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function validateMetadata(report) {
  if (!isRecord(report.metadata) || !isRecord(report.metadata.vulnerabilities)) {
    return "metadata.vulnerabilities is missing";
  }
  const metadata = report.metadata.vulnerabilities;
  if (SEVERITIES.some((severity) => !Number.isInteger(metadata[severity]) || metadata[severity] < 0)) {
    return "metadata vulnerability counts are invalid";
  }
  const total = SEVERITIES.reduce((sum, severity) => sum + metadata[severity], 0);
  if (metadata.total !== total) return "metadata total does not match severity counts";
  return null;
}

/** Validate one npm audit JSON result against the committed lockfile. */
export function validateAuditReport(report, { lockPackages, production = false } = {}) {
  if (!isRecord(report) || report.auditReportVersion !== 2 || !isRecord(report.vulnerabilities)) {
    return fail("npm audit returned an unsupported or malformed report");
  }
  if (Object.hasOwn(report, "error")) return fail("npm audit returned an error report");
  if (!(lockPackages && isRecord(lockPackages))) return fail("package-lock packages are unavailable");
  const metadataError = validateMetadata(report);
  if (metadataError) return fail(metadataError);

  const vulnerabilities = report.vulnerabilities;
  const actualCounts = Object.fromEntries(SEVERITIES.map((severity) => [severity, 0]));
  for (const entry of Object.values(vulnerabilities)) {
    if (!isRecord(entry) || !SEVERITIES.includes(entry.severity)) {
      return fail("npm audit returned a malformed vulnerability entry");
    }
    actualCounts[entry.severity] += 1;
  }
  const names = Object.keys(vulnerabilities);
  if (
    SEVERITIES.some((severity) => report.metadata.vulnerabilities[severity] !== actualCounts[severity])
    || names.length !== report.metadata.vulnerabilities.total
  ) {
    return fail("metadata vulnerability counts do not match report entries");
  }
  if (names.length === 0 && report.metadata.vulnerabilities.total === 0) {
    return { ok: true, accepted: 0 };
  }
  const scope = production ? "production dependencies" : "dependencies";
  return fail(`${scope} contain vulnerabilities: ${names.join(", ")}`);
}

export function validateAuditExit(report, status, { production = false } = {}) {
  if (status !== 0 && status !== 1) return fail(`npm audit exited with unexpected status ${status}`);
  const hasFindings = isRecord(report?.vulnerabilities) && Object.keys(report.vulnerabilities).length > 0;
  if ((status === 0) !== !hasFindings) return fail(`npm audit exit status ${status} does not match report findings`);
  if (hasFindings) {
    return fail(production ? "production audit returned findings" : "full dependency audit returned findings");
  }
  return { ok: true };
}

function runNpmAudit(args, cwd) {
  const npmExec = process.env.npm_execpath;
  const command = npmExec ? process.execPath : "npm";
  if (npmExec && (!npmExec.endsWith(".js") || !existsSync(npmExec))) throw new Error("npm_execpath is not a readable npm CLI file");
  const commandArgs = npmExec ? [npmExec, "audit", ...args] : ["audit", ...args];
  const result = spawnSync(command, commandArgs, { cwd, encoding: "utf8", timeout: 90_000, maxBuffer: 2_000_000, shell: false });
  if (result.error || result.signal || ![0, 1].includes(result.status)) {
    throw new Error(`npm audit execution failed (${result.error?.code ?? result.signal ?? result.status ?? "unknown"})`);
  }
  let report;
  try { report = JSON.parse(result.stdout || ""); } catch { throw new Error("npm audit returned malformed JSON"); }
  if (isRecord(report) && report.error) throw new Error("npm audit returned an error report");
  return { report, status: result.status };
}

export function auditDependencies({ cwd = resolve(".") } = {}) {
  const lock = JSON.parse(readFileSync(resolve(cwd, "package-lock.json"), "utf8"));
  const lockPackages = isRecord(lock) ? lock.packages : null;
  if (!isRecord(lockPackages)) throw new Error("package-lock.json packages are unavailable");

  const productionRun = runNpmAudit(["--json", "--omit=dev", "--include=optional", "--include=peer", "--audit-level=info", "--fetch-retries=0", "--fetch-timeout=20000"], cwd);
  const productionResult = validateAuditReport(productionRun.report, { lockPackages, production: true });
  if (!productionResult.ok) throw new Error(`Production audit failed: ${productionResult.reason}`);
  const productionExit = validateAuditExit(productionRun.report, productionRun.status, { production: true });
  if (!productionExit.ok) throw new Error(`Production audit failed: ${productionExit.reason}`);

  const fullRun = runNpmAudit(["--json", "--include=prod", "--include=dev", "--include=optional", "--include=peer", "--audit-level=info", "--fetch-retries=0", "--fetch-timeout=20000"], cwd);
  const fullResult = validateAuditReport(fullRun.report, { lockPackages });
  if (!fullResult.ok) throw new Error(`Full dependency audit failed: ${fullResult.reason}`);
  const fullExit = validateAuditExit(fullRun.report, fullRun.status);
  if (!fullExit.ok) throw new Error(`Full dependency audit failed: ${fullExit.reason}`);

  return { production: productionResult, full: fullResult };
}

export function isCliEntrypoint(moduleUrl, argvPath) {
  return Boolean(argvPath) && realpathSync(fileURLToPath(moduleUrl)) === realpathSync(resolve(argvPath));
}

if (isCliEntrypoint(import.meta.url, process.argv[1])) {
  try {
    auditDependencies();
    console.log("Production audit: clean");
    console.log("Full audit: clean");
  } catch (error) {
    console.error(`Dependency audit gate failed: ${error instanceof Error ? error.message : "unknown error"}`);
    process.exitCode = 1;
  }
}
