import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const script = process.argv[2] === 'i18n' ? 'build_i18n.py' : 'build_landing.py';
const file = fileURLToPath(new URL(script, import.meta.url));
for (const command of process.platform === 'win32' ? ['python','py','python3'] : ['python3','python']) {
  const result = spawnSync(command,[file],{stdio:'inherit'});
  if (result.error?.code === 'ENOENT') continue;
  if(result.error) console.error(result.error.message);
  process.exit(result.status ?? 1);
}
console.error('Install Python 3 to build application assets.');process.exit(1);
