import { execFileSync } from "node:child_process";

const workflowGlob = new Bun.Glob("*.yml");
const workflowDirectory = new URL("../.github/workflows/", import.meta.url);
const immutableAction = /^[\w.-]+\/[\w.-]+@[a-f0-9]{40}(?:\s+#\s+.+)?$/;
const failures: string[] = [];

for await (const fileName of workflowGlob.scan({ cwd: workflowDirectory.pathname, onlyFiles: true })) {
  const source = await Bun.file(new URL(fileName, workflowDirectory)).text();
  const workflow = Bun.YAML.parse(source) as { jobs?: Record<string, { steps?: Array<{ name?: string; run?: string; shell?: string }> }> };
  for (const job of Object.values(workflow.jobs ?? {})) {
    for (const step of job.steps ?? []) {
      if (!step.run || (step.shell && step.shell !== "bash")) continue;
      try {
        execFileSync("bash", ["-n"], { input: step.run.replace(/\$\{\{[\s\S]*?\}\}/g, "expression"), stdio: ["pipe", "pipe", "pipe"] });
      } catch {
        failures.push(`${fileName}: invalid shell syntax in ${step.name ?? "unnamed step"}`);
      }
    }
  }
  for (const [index, line] of source.split("\n").entries()) {
    const action = line.match(/^\s*uses:\s*(\S+(?:\s+#\s+.+)?)\s*$/)?.[1];
    if (!action || action.startsWith("./")) continue;
    if (!immutableAction.test(action)) failures.push(`${fileName}:${index + 1}: ${action}`);
  }
}

if (failures.length > 0) {
  console.error("Workflow validation failed:\n" + failures.join("\n"));
  process.exit(1);
}

console.log("Workflow action pins and shell syntax are valid.");
