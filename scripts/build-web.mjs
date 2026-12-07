import { cp, mkdir, rm } from 'node:fs/promises';

await rm('www', { recursive: true, force: true });
await mkdir('www', { recursive: true });
for (const path of ['index.html', 'css', 'js', 'vendor', 'codek.svg']) {
  await cp(path, `www/${path}`, { recursive: true });
}
await mkdir('resources', { recursive: true });
await cp('codek.svg', 'resources/icon.svg');
