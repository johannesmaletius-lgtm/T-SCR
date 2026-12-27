// Writes dist/THIRD-PARTY-NOTICES.txt; part of `npm run build`, linked from "Über das Spiel".
import fs from 'node:fs';

const LICENSES = ['three/LICENSE', 'meshoptimizer/LICENSE.md', '@fontsource/barlow/LICENSE', '@fontsource/barlow-condensed/LICENSE'];
const intro = `T-SCR: unofficial fan project, beta. Not affiliated with SC Riessersee. Fictional player and career data.

3D model source: Mint Ice Hockey Player (CC0), adapted and animated. https://mint.gg/free-3d-models/ice-hockey-player

`;
fs.writeFileSync('dist/THIRD-PARTY-NOTICES.txt', intro + LICENSES.map((p) => `\nnode_modules/${p}\n${fs.readFileSync(`node_modules/${p}`, 'utf8')}`).join(''));
