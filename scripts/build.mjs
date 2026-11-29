import { mkdir, copyFile, cp, rm } from 'node:fs/promises';
const root = new URL('../', import.meta.url);
const out = new URL('dist/', root);
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
for (const file of ['index.html', 'styles.css', 'app.js', 'game.js','attempt-state.js', 'input.js', 'fighter-sprites.js', 'nest.js', 'bridge.js', 'shrine.js', 'golem.js', 'titan.js', 'canopy.js','nightfang.js','nightfang-geometry.js','nightfang-motion.js','nightfang-sprites.js', 'leaf-spirit.js', 'leaf-spirit-sprites.js', 'canopy-sprites.js', 'canopy-atlas.js', 'golem-sprites.js', 'flame-sprite.js', 'flame-sprites.js', 'encounters.js', 'level-roster.js', 'status-effects.js', 'bat.js', 'sky-sprites.js', 'spider.js', 'spider-sprites.js', 'overdrive-sprites.js','overdrive-combat.js','overdrive-effects.js','crimson-atlas.js', 'overdrive-frames.js', 'combat.js', 'combat-effects.js', 'world.js', 'camera.js', 'enemy-effects.js']) await copyFile(new URL(file, root), new URL(file, out));
await cp(new URL('assets/', root), new URL('assets/', out), { recursive: true });
console.log('Built static game in dist/');
