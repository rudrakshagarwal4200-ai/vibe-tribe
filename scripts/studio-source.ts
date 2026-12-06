import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import type { Plugin } from 'vite';

const sourceFolders = ['client', 'server', 'shared', 'scripts'];
const entryFiles = [
  'index.html',
  'profile.html',
  'studio.html',
  'voice-lab.html',
  'public/rules.html',
  'vite.config.ts',
];
const sourceExtension = /\.(?:[cm]?[jt]sx?|css|html)$/;

function filesIn(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name.startsWith('.')) return [];
    const file = join(directory, entry.name);
    if (entry.isDirectory()) return filesIn(file);
    return entry.isFile() && sourceExtension.test(entry.name) ? [file] : [];
  });
}

export function studioSourceSnapshot(): Plugin {
  let root: string;
  return {
    name: 'studio-source-snapshot',
    apply: 'build',
    configResolved(config) {
      root = config.root;
    },
    buildStart() {
      const entries = entryFiles.map((file) => join(root, file)).filter((file) => lstatSync(file).isFile());
      const folders = sourceFolders
        .map((folder) => join(root, folder))
        .filter((folder) => lstatSync(folder).isDirectory());
      const files = [...entries, ...folders.flatMap(filesIn)].sort();
      const source = Object.fromEntries(
        files.map((file) => {
          this.addWatchFile(file);
          return [
            relative(root, file).split(sep).join('/'),
            readFileSync(file, 'utf8').replace(/\r\n/g, '\n'),
          ];
        }),
      );
      // Wrangler embeds this text module in the Worker. It is outside the public assets directory.
      const output = join(root, 'server', '.generated', 'studio-source.snapshot.txt');
      const content = JSON.stringify(source);
      if (existsSync(output) && readFileSync(output, 'utf8') === content) return;
      mkdirSync(dirname(output), { recursive: true });
      writeFileSync(output, content);
    },
  };
}
