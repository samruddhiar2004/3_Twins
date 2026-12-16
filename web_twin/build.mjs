import fs from 'node:fs';
import path from 'node:path';
import * as esbuild from 'esbuild-wasm';

const root = process.cwd();
const distDir = path.join(root, 'dist');
const assetsDir = path.join(distDir, 'assets');
const modelsOutDir = path.join(distDir, 'models');
const modelsInDir = path.join(root, 'public', 'models');

fs.rmSync(distDir, { recursive: true, force: true });
fs.mkdirSync(assetsDir, { recursive: true });
fs.mkdirSync(modelsOutDir, { recursive: true });

await esbuild.build({
  entryPoints: [path.join(root, 'src', 'main.ts')],
  bundle: true,
  minify: true,
  sourcemap: false,
  format: 'esm',
  target: ['es2022'],
  outfile: path.join(assetsDir, 'main.js'),
  loader: { '.css': 'css' },
});

for (const file of fs.readdirSync(modelsInDir)) {
  if (file.endsWith('.glb')) {
    fs.copyFileSync(path.join(modelsInDir, file), path.join(modelsOutDir, file));
  }
}

const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <title>Baramati 3D Crop Digital Twin — Polyhouse &amp; Open-Field</title>
    <link rel="stylesheet" href="./assets/main.css" />
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="./assets/main.js"></script>
  </body>
</html>
`;
fs.writeFileSync(path.join(distDir, 'index.html'), html, 'utf-8');
console.log('Built web_twin/dist successfully using esbuild-wasm');
