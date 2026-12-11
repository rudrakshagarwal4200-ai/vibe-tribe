import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { StudioDecor } from '../shared/vibe-studio.ts';

type Finish = string | THREE.Color;
type Furniture = Extract<StudioDecor['kind'], 'sofa' | 'armchair' | 'bed' | 'dining-table' | 'desk'>;

/** One draw call for a complete piece, including the fabric, joinery and accessories. */
export function studioFurniture(kind: Furniture, accent: string): THREE.Mesh {
  const parts: THREE.BufferGeometry[] = [];
  const transform = new THREE.Object3D();
  const tint = new THREE.Color();
  const textile = new THREE.Color(accent);
  const piping = textile.clone().lerp(new THREE.Color('#f9efe1'), .24);
  const shadow = textile.clone().lerp(new THREE.Color('#322e31'), .4);
  const oak = '#b07748', walnut = '#72472f', linen = '#f2e6cd', brass = '#c79b5e';

  function piece(source: THREE.BufferGeometry, finish: Finish, x: number, y: number, z: number,
    rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    const g = source.index ? source.toNonIndexed() : source;
    if (g !== source) source.dispose();
    g.deleteAttribute('uv');
    g.clearGroups();
    transform.position.set(x, y, z);
    transform.rotation.set(rx, ry, rz);
    transform.scale.set(sx, sy, sz);
    transform.updateMatrix();
    g.applyMatrix4(transform.matrix);
    const colors = new Float32Array(g.getAttribute('position').count * 3);
    tint.set(finish);
    for (let i = 0; i < colors.length; i += 3) { colors[i] = tint.r; colors[i + 1] = tint.g; colors[i + 2] = tint.b; }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    parts.push(g);
  }
  function box(x: number, y: number, z: number, w: number, h: number, d: number, color: Finish,
    radius = 0, rx = 0, ry = 0, rz = 0) {
    piece(radius ? new RoundedBoxGeometry(w, h, d, 1, radius) : new THREE.BoxGeometry(w, h, d), color, x, y, z, rx, ry, rz);
  }
  function pole(x: number, y: number, z: number, top: number, base: number, h: number, color: Finish, legs = false) {
    piece(new THREE.CylinderGeometry(top, base, h, legs ? 6 : 16), color, x, y, z);
  }
  function feet(w: number, d: number, h: number, r = .036) {
    for (const x of [-w/2, w/2]) for (const z of [-d/2, d/2]) pole(x, h/2, z, r * 1.18, r * .78, h, walnut, true);
  }
  if (kind === 'sofa' || kind === 'armchair') {
    const couch = kind === 'sofa', w = couch ? 1.96 : .94, seats = couch ? 3 : 1;
    feet(w - .28, .59, .22, .048);
    box(0, .245, 0, w - .07, .12, .76, walnut, .025);
    box(0, .343, 0, w - .06, .19, .79, shadow, .065);
    box(0, .64, -.323, w - .12, .58, .2, textile, .078, -.1);
    for (let i = 0; i < seats; i++) {
      const width = (w - .29) / seats, x = (i - (seats - 1) / 2) * width;
      box(x, .482, .047, width - .014, .16, .66, piping, .063);
      box(x, .745, -.219, width - .015, .36, .139, textile, .069, -.11);
    }
    for (const s of [-1, 1]) {
      box(s*(w/2-.076), .516, .009, .15, .39, .81, textile, .068);
      box(s*(w/2-.076), .69, .004, .141, .069, .73, piping, .033);
    }
    box(-w/2+.28, .673, -.07, couch ? .3 : .27, .29, .105, linen, .045, -.13, .12, .26);
    if (couch) box(.57, .67, -.062, .28, .28, .105, shadow, .05, -.13, -.08, -.19);
  } else if (kind === 'bed') {
    feet(1.15, 1.54, .17, .05);
    box(0, .215, 0, 1.4, .19, 1.86, oak, .032);
    box(0, .562, -.872, 1.43, .84, .106, walnut, .036);
    for (let i = -4; i <= 4; i++) box(i*.145, .72, -.81, .112, .42, .027, oak, .014);
    box(0, .393, .012, 1.35, .215, 1.75, linen, .071);
    box(0, .51, .245, 1.39, .13, 1.23, textile, .05);
    box(0, .573, -.25, 1.39, .059, .205, piping, .026);
    for (const sign of [-1, 1]) box(sign*.346, .542, -.601, .556, .113, .344, linen, .052, .036, sign*.045);
    box(0, .58, .682, 1.4, .044, .215, shadow, .017);
    for (const offset of [-.073, .072]) box(0, .604, .682 + offset, 1.36, .008, .015, piping);
  } else if (kind === 'dining-table') {
    // Two bentwood chairs facing a round pedestal table.
    for (const sign of [-1, 1]) {
      const x = sign*.632;
      for (const dx of [-.134, .134]) for (const z of [-.17,.17])
        pole(x+dx, .204, z, .027, .018, .408, walnut, true);
      box(x, .415, 0, .34, .069, .43, oak, .032);
      box(x, .458, 0, .326, .055, .409, textile, .023);
      for (const z of [-.154, .154]) pole(x+sign*.151, .603, z, .024, .025, .35, walnut, true);
      box(x+sign*.155, .744, 0, .075, .159, .42, oak, .03);
    }
    pole(0, .05, 0, .26, .33, .075, walnut);
    pole(0, .382, 0, .119, .173, .614, oak);
    pole(0, .718, 0, .494, .472, .076, oak);
    pole(0, .763, 0, .478, .478, .018, '#ddbc8f');
    for (const s of [-1, 1]) {
      pole(s*.255, .782, .015, .12, .12, .018, linen);
      pole(s*.255, .794, .015, .073, .082, .01, '#e1cba9');
    }
    pole(0, .85, -.11, .045, .074, .152, textile);
    for (let i = 0; i < 3; i++) {
      const a = i*2.094, x=Math.sin(a)*.041, z=-.11+Math.cos(a)*.041;
      piece(new THREE.CylinderGeometry(.006,.008,.19,5), '#60744c', x, .984, z, Math.sin(a)*.24, 0, Math.cos(a)*.24);
      piece(new THREE.IcosahedronGeometry(.031,0), linen, x*1.5, 1.068+(i%2)*.023, z);
    }
  } else {
    feet(1.24, .55, .698, .037);
    box(0, .72, 0, 1.41, .091, .74, oak, .033);
    box(.377, .574, -.08, .522, .206, .54, walnut, .017);
    box(.377, .581, .198, .48, .155, .033, oak, .008);
    box(.377, .586, .228, .144, .023, .029, brass);
    box(-.2, .773, -.075, .48, .013, .29, shadow, .006);
    box(-.2, .802, -.14, .21, .052, .13, '#47483f', .015);
    box(-.2, .897, -.168, .045, .185, .045, brass);
    box(-.2, 1.06, -.191, .57, .342, .046, '#333e39', .02, -.065);
    box(-.2, 1.06, -.164, .526, .29, .009, piping, .005, -.065);
    box(-.14, .783, .20, .42, .033, .13, '#555951', .008);
    for (let i=0; i<3; i++) box(.435, .783+.036*i, -.14, .203, .032, .28, [textile,linen,shadow][i], 0, 0, (i-1)*.07);
    const cz=.402;
    for (const dx of [-.34,-.02]) for (const dz of [-.131,.131]) pole(dx, .199, cz+dz, .023, .018, .398, walnut, true);
    box(-.18,.426,cz,.432,.085,.36,textile,.039);
    for (const x of [-.335,-.025]) pole(x,.599,cz+.141,.022,.024,.37,oak,true);
    box(-.18,.762,cz+.15,.421,.149,.069,textile,.03);
  }
  const geometry = mergeGeometries(parts, false)!;
  for (const part of parts) part.dispose();
  geometry.computeBoundingSphere();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .82 }));
  mesh.name = 'studio-furniture:' + kind;
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  return mesh;
}
