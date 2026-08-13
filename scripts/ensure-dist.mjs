import { mkdirSync, existsSync, writeFileSync } from "node:fs";

mkdirSync("dist", { recursive: true });
if (!existsSync("dist/index.html")) {
  writeFileSync(
    "dist/index.html",
    "<!doctype html><title>Mallanet Alertas</title><p>Ejecuta npm run build o npm run dev:web</p>",
  );
}
