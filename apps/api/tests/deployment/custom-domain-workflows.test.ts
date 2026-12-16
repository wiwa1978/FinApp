import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";

function readWorkflow(name: string) {
  return readFileSync(join(process.cwd(), "../../.github/workflows", name), "utf8");
}

function getStep(workflow: string, name: string) {
  const marker = `      - name: ${name}\n`;
  const stepStart = workflow.indexOf(marker);
  const nextStepStart = workflow.indexOf("\n      - name:", stepStart + marker.length);

  expect(stepStart).toBeGreaterThan(-1);
  return workflow.slice(stepStart, nextStepStart === -1 ? undefined : nextStepStart);
}

describe("Coolify development deployment", () => {
  it("deploys main through the home runner and verifies the requested commit", () => {
    const workflow = readWorkflow("deploy-dev-coolify.yml");

    expect(workflow).toContain("branches:\n      - main");
    expect(workflow).not.toContain("      - dev");
    expect(workflow).toContain("fallback='[\"self-hosted\",\"Linux\",\"X64\",\"home-runner\"]'");
    expect(workflow.indexOf('\"home-runner\"')).toBeLessThan(workflow.indexOf('\"home-omarchy\"'));
    expect(workflow).toContain("COOLIFY_BASE_URL: ${{ vars.COOLIFY_BASE_URL }}");
    expect(workflow).toContain('COOLIFY_WEBHOOK_URL="${COOLIFY_BASE_URL%/}${BASH_REMATCH[1]}"');
    expect(workflow).toContain('BASE_URL="${COOLIFY_BASE_URL%/}"');
    expect(workflow).toContain("/api/v1/deployments/${DEPLOYMENT_UUID}");
    expect(workflow).toContain("failed|cancelled");
    expect(workflow).toContain("finished)");
    expect(workflow).toContain('git_repository: ("git@github.com:" + $repository + ".git")');
    expect(workflow).toContain("git_commit_sha: $sha");
    expect(workflow).toContain('"${commit}" != "${EXPECTED_SHA}"');
  });

  it("accepts healthy endpoints and Cloudflare Access redirects, but rejects other responses", () => {
    const step = getStep(readWorkflow("deploy-dev-coolify.yml"), "Check public dev endpoints");
    expect(step).toContain("github.event_name != 'workflow_dispatch' || inputs.deployment_uuid == ''");
    const script = step.split("\n        run: |\n")[1]?.split("\n").map(line => line.slice(10)).join("\n");
    if (!script) throw new Error("Missing public dev endpoint check script");

    const directory = mkdtempSync(join(tmpdir(), "coolify-readiness-"));
    try {
      const calls = join(directory, "calls");
      writeFileSync(join(directory, "curl"), '#!/bin/sh\nprintf "%s\\n" "$*" >> "$CALLS"\nprintf "%s %s" "$HTTP_STATUS" "$REDIRECT_URL"\n');
      writeFileSync(join(directory, "sleep"), "#!/bin/sh\nexit 0\n");
      chmodSync(join(directory, "curl"), 0o755);
      chmodSync(join(directory, "sleep"), 0o755);
      const env = {
        ...process.env,
        PATH: `${directory}:${process.env.PATH}`,
        CALLS: calls,
        DEV_PUBLIC_WEB_URL: "https://web.example.test",
        DEV_PUBLIC_ADMIN_URL: "https://admin.example.test",
        DEV_PUBLIC_API_URL: "https://api.example.test",
      };
      const healthy = spawnSync("bash", ["-c", script], { encoding: "utf8", env: { ...env, HTTP_STATUS: "200", REDIRECT_URL: "" } });
      expect(healthy.status).toBe(0);
      const requested = readFileSync(calls, "utf8");
      expect(requested).toContain("https://web.example.test/en/login");
      expect(requested).toContain("https://admin.example.test/en/login");
      expect(requested).toContain("https://api.example.test/ready");

      const accessProtected = spawnSync("bash", ["-c", script], {
        encoding: "utf8", env: { ...env, HTTP_STATUS: "302", REDIRECT_URL: "https://wymedia.cloudflareaccess.com/cdn-cgi/access/login" },
      });
      expect(accessProtected.status).toBe(0);

      const blocked = spawnSync("bash", ["-c", script], {
        encoding: "utf8", env: { ...env, HTTP_STATUS: "302", REDIRECT_URL: "https://login.example.test/" },
      });
      expect(blocked.status).toBe(1);
      expect(blocked.stderr).toContain("Public dev endpoints did not become ready.");
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it("keeps dev TOTP enrollment and the shared private API service", () => {
    const compose = readFileSync(join(process.cwd(), "../../docker-compose.coolify.yml"), "utf8");

    expect(compose).toContain("APP_DEPLOYMENT_ENVIRONMENT: development");
    expect(compose).toContain('ADMIN_PORTAL_TOTP_REQUIRED: "false"');
    expect(compose.match(/^\s+INTERNAL_API_URL: http:\/\/api:8787$/gm)).toHaveLength(2);
  });

  it("passes optional dev object-storage settings and runs a dedicated worker", () => {
    const compose = readFileSync(join(process.cwd(), "../../docker-compose.coolify.yml"), "utf8");

    expect(compose).toContain("AZURE_PRIVACY_EXPORT_STORAGE_CONNECTION_STRING: ${AZURE_PRIVACY_EXPORT_STORAGE_CONNECTION_STRING:-}");
    expect(compose).toContain("environment: &api-environment");
    expect(compose).toContain('command: ["bun", "--cwd", "apps/api", "src/worker.ts"]');
    expect(compose).toContain("environment: *api-environment");
  });
});

describe("CI environment", () => {
  it("configures Dodo credentials without a second billing policy", () => {
    const workflow = readWorkflow("test.yml");

    expect(workflow).toContain("DODO_PAYMENTS_API_KEY: test-dodo-api-key");
    expect(workflow).toContain("DODO_PAYMENTS_WEBHOOK_SECRET: test-dodo-webhook-secret");
    expect(workflow).not.toContain("DODO_CREDITS_BRAND_ID:");
    expect(workflow).not.toContain("DODO_PAYMENTS_ENVIRONMENT:");
  });

  it("uses local object storage for API system tests", () => {
    const workflow = readWorkflow("test.yml");

    expect(workflow).toContain("AZURE_PRIVACY_EXPORT_STORAGE_CONNECTION_STRING: UseDevelopmentStorage=true");
    expect(workflow).toContain("AZURE_PRIVACY_EXPORT_STORAGE_CONTAINER: privacy-exports");
  });
});
