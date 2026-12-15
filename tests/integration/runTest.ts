import { runTests } from '@vscode/test-electron';
import path from 'node:path';
runTests({
  extensionDevelopmentPath: path.resolve(__dirname, '../../..'),
  extensionTestsPath: require.resolve('./suite/index'),
  vscodeExecutablePath: process.env.DEVBALANCE_CODE,
  launchArgs: ['--disable-extensions', '--skip-welcome', '--skip-release-notes']
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
