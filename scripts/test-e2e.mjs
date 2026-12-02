import { spawnSync } from 'node:child_process';
import { dirname, delimiter } from 'node:path';

// Никакие браузерные проверки не обращаются к production-облаку из .env.local.
// Локальные сценарии и общий документ проверяются отдельными сборками, без изменения dist/.
function run(entry, args, env) {
  const result = spawnSync(process.execPath, [entry, ...args], { stdio: 'inherit', env });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

const baseEnv = { ...process.env, PATH: `${dirname(process.execPath)}${delimiter}${process.env.PATH}`, TOFO_E2E: '1' };
const local = { ...baseEnv, VITE_SUPABASE_URL: '', VITE_SUPABASE_PUBLISHABLE_KEY: '', TOFO_E2E_DIST: 'artifacts/e2e-local' };
const cloud = { ...baseEnv, VITE_SUPABASE_URL: 'https://tofo-sync-test.supabase.co', VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test_key', TOFO_E2E_DIST: 'artifacts/e2e-cloud' };

run('node_modules/typescript/bin/tsc', ['-b'], local);
run('node_modules/vite/bin/vite.js', ['build', '--outDir', local.TOFO_E2E_DIST], local);
run('node_modules/@playwright/test/cli.js', ['test', 'tasks.spec.ts', 'board.spec.ts', 'boardZoom.spec.ts'], local);
run('node_modules/vite/bin/vite.js', ['build', '--outDir', cloud.TOFO_E2E_DIST], cloud);
run('node_modules/@playwright/test/cli.js', ['test', 'sync.spec.ts'], cloud);
