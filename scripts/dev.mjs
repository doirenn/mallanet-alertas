import { spawn } from "node:child_process";

const children = [];

function run(name, args) {
  const child = spawn(name, args, {
    stdio: "inherit",
    shell: true,
    env: process.env,
  });
  children.push(child);
  child.on("exit", (code) => {
    for (const c of children) {
      if (!c.killed) c.kill();
    }
    process.exit(code ?? 1);
  });
}

process.on("SIGINT", () => {
  for (const c of children) c.kill();
  process.exit(0);
});

run("npm", ["run", "dev:web"]);
run("npm", ["run", "dev:worker"]);
