// The coverage reports name files relative to their workspace, with backslashes on Windows
// (src\app.ts). The scanner runs in a Linux container at the repo root, so it needs
// backend/src/app.ts. Writes a converted copy next to each report.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);

for (const workspace of ['backend', 'frontend']) {
  const report = readFileSync(new URL(`${workspace}/coverage/lcov.info`, root), 'utf8');
  const converted = report.replace(
    /^SF:(.+)$/gm,
    (_line, file) => `SF:${workspace}/${file.trim().replaceAll('\\', '/')}`,
  );
  const target = new URL(`${workspace}/coverage/sonar.info`, root);
  writeFileSync(target, converted);
  process.stdout.write(`Wrote ${fileURLToPath(target)}\n`);
}
