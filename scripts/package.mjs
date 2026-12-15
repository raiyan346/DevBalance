import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL('..', import.meta.url));
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const args = ['package', '--no-dependencies', '-o', `devbalance-${version}.vsix`];

if (process.platform === 'win32') {
  const source = join(root, 'desktop');
  const runtime = join(source, 'node_modules', 'electron', 'dist');
  if (!existsSync(join(runtime, 'electron.exe'))) {
    throw new Error('Run npm.cmd ci --prefix desktop before packaging the Windows extension.');
  }

  const destination = join(root, 'dist', 'desktop');
  mkdirSync(destination, { recursive: true });
  for (const file of ['main.cjs', 'preload.cjs', 'bounds.ps1', 'package.json']) {
    cpSync(join(source, file), join(destination, file));
  }
  cpSync(runtime, join(destination, 'electron'), { recursive: true });
  args.push('--target', `win32-${process.arch}`);
}

const result = spawnSync(process.execPath, [require.resolve('@vscode/vsce/vsce'), ...args], {
  cwd: root,
  stdio: 'inherit'
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
