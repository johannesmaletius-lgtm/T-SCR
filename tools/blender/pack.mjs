// Shrinks the raw Blender export for the browser: node tools/blender/pack.mjs in.glb out.glb
// Uses only what three.js reads without extra decoders (KHR_mesh_quantization, 16-bit rotations).
import { statSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, quantize, resample, weld } from '@gltf-transform/functions';

const [input, output] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(input);
const root = doc.getRoot();

await doc.transform(
  weld(),
  resample({ tolerance: 4e-4 }),
  quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeColor: 8, quantizeTexcoord: 10, quantizeWeight: 8 }),
);

// Most bones hold one value through most clips (gripping fingers, unused offsets).
// That value becomes the node's own pose and its tracks are dropped.
const TOLERANCE = { translation: 3e-4, rotation: 6e-4 };
const near = (a, b, path) => {
  const d = Math.max(...a.map((v, i) => Math.abs(v - b[i])));
  const e = path === 'rotation' ? Math.max(...a.map((v, i) => Math.abs(v + b[i]))) : Infinity;
  return Math.min(d, e) < TOLERANCE[path];
};
const held = new Map(); // node -> path -> [{ value, channels }]
for (const animation of root.listAnimations()) {
  for (const channel of animation.listChannels()) {
    const path = channel.getTargetPath();
    const node = channel.getTargetNode();
    if (path === 'scale') {
      channel.dispose();
      continue;
    }
    const out = channel.getSampler().getOutput();
    const first = out.getElement(0, []);
    let still = true;
    for (let i = 1; i < out.getCount() && still; i++) still = near(out.getElement(i, []), first, path);
    if (!still) continue;
    const key = `${node.getName()}/${path}`;
    const groups = held.get(key) ?? held.set(key, []).get(key);
    const group = groups.find((g) => near(g.value, first, path));
    if (group) group.channels.push(channel);
    else groups.push({ node, path, value: first, channels: [channel] });
  }
}
for (const groups of held.values()) {
  // Clips without a track for this bone rely on its current pose, so only bones tracked everywhere may change it.
  const { node, path } = groups[0];
  const tracked = root.listAnimations().filter((a) => a.listChannels().some((c) => c.getTargetNode() === node && c.getTargetPath() === path)).length;
  const best = groups.reduce((a, b) => (b.channels.length > a.channels.length ? b : a));
  const rest = path === 'rotation' ? node.getRotation() : node.getTranslation();
  if (tracked === root.listAnimations().length) {
    if (path === 'rotation') node.setRotation(best.value);
    else node.setTranslation(best.value);
    best.channels.forEach((c) => c.dispose());
  } else {
    groups.filter((g) => near(g.value, rest, path)).forEach((g) => g.channels.forEach((c) => c.dispose()));
  }
}
for (const animation of root.listAnimations()) {
  const live = new Set(animation.listChannels().map((c) => c.getSampler()));
  for (const sampler of animation.listSamplers()) {
    if (!live.has(sampler)) {
      sampler.dispose();
      continue;
    }
    sampler.setName('');
    const out = sampler.getOutput();
    const values = out.getArray();
    if (out.getType() !== 'VEC4' || !(values instanceof Float32Array)) continue;
    out.setArray(Int16Array.from(values, (v) => Math.round(Math.max(-1, Math.min(1, v)) * 32767))).setNormalized(true);
  }
}
// Only the number plate is textured; only the rest carries baked shading.
for (const mesh of root.listMeshes()) {
  for (const prim of mesh.listPrimitives()) {
    const drop = prim.getMaterial().getName() === 'number' ? 'COLOR_0' : 'TEXCOORD_0';
    prim.setAttribute(drop, null);
  }
}
for (const accessor of root.listAccessors()) accessor.setName('');
await doc.transform(dedup(), prune({ keepAttributes: true, keepLeaves: true }));
await io.write(output, doc);

const kb = (f) => `${Math.round(statSync(f).size / 1024)} KB`;
console.log(`${output}: ${kb(input)} -> ${kb(output)}, clips: ${root.listAnimations().map((a) => a.getName()).join(' ')}`);
