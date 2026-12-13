import { copyFile, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const root = join(import.meta.dir, '..');
const outDir = join(root, 'dist-lib');
const repoSlug = 'nibayramov/sqlite-ts-engine';
const repoUrl = `https://github.com/${repoSlug}`;
const rawBaseUrl = `https://raw.githubusercontent.com/${repoSlug}/main`;
const blobBaseUrl = `${repoUrl}/blob/main`;

await rm(outDir, { recursive: true, force: true });

const buildResult = await Bun.build({
  entrypoints: [
    join(root, 'src/lib/sqlite/index.ts'),
    join(root, 'src/lib/sqlite/browser.ts'),
    join(root, 'src/lib/sqlite/node.ts'),
  ],
  outdir: outDir,
  format: 'esm',
  target: 'browser',
  splitting: true,
  minify: true,
  sourcemap: 'none',
  external: ['node:fs', 'node:fs/promises', 'node:path'],
});

if (!buildResult.success) {
  for (const log of buildResult.logs) console.error(log);
  process.exit(1);
}

const tsc = Bun.spawnSync(['bun', 'x', 'tsc', '-p', 'tsconfig.lib.json'], {
  cwd: root,
  stdout: 'inherit',
  stderr: 'inherit',
});
if (tsc.exitCode !== 0) {
  process.exit(tsc.exitCode);
}

const rootPkg = JSON.parse(
  await readFile(join(root, 'package.json'), 'utf8'),
) as {
  name: string;
  version: string;
  description: string;
  keywords?: string[];
  license?: string;
};

const libPkg = {
  name: rootPkg.name,
  version: rootPkg.version,
  description: rootPkg.description,
  keywords: rootPkg.keywords,
  license: rootPkg.license,
  homepage: `${repoUrl}#readme`,
  repository: {
    type: 'git',
    url: `git+${repoUrl}.git`,
  },
  bugs: {
    url: `${repoUrl}/issues`,
  },
  type: 'module',
  sideEffects: false,
  main: './index.js',
  types: './index.d.ts',
  exports: {
    '.': {
      types: './index.d.ts',
      import: './index.js',
    },
    './node': {
      types: './node.d.ts',
      import: './node.js',
    },
    './browser': {
      types: './browser.d.ts',
      import: './browser.js',
    },
  },
};

await writeFile(
  join(outDir, 'package.json'),
  `${JSON.stringify(libPkg, null, 2)}\n`,
);

// Rewrite relative asset/doc links to absolute GitHub URLs for npmjs.com
const readme = await readFile(join(root, 'README.md'), 'utf8');
const npmReadme = readme
  .replaceAll('](./docs/images/', `](${rawBaseUrl}/docs/images/`)
  .replaceAll('](./docs/', `](${blobBaseUrl}/docs/`)
  .replaceAll('](./LICENSE)', `](${blobBaseUrl}/LICENSE)`);

await writeFile(join(outDir, 'README.md'), npmReadme);
await copyFile(join(root, 'LICENSE'), join(outDir, 'LICENSE'));

console.log(
  'Built publishable library package (bundles, declarations, package.json) into dist-lib/',
);
