import * as THREE from 'three';
import {
  BILLBOARD_COLORS,
  BILLBOARD_POST_HEIGHT,
  BILLBOARD_SITES,
  billboardPosts,
  sampleBillboard,
  type BillboardCampaign,
} from '../shared/billboards.ts';
import type { City } from './world.ts';

type Art = Pick<BillboardCampaign, 'brand' | 'line' | 'theme'>;
type Display = { key: string; texture: THREE.CanvasTexture; canvas: HTMLCanvasElement };

function paint(canvas: HTMLCanvasElement, art: Art, id: string, paid: boolean) {
  const c = canvas.getContext('2d')!;
  const { width: w, height: h } = canvas;
  const { bg, mid, ink, accent } = BILLBOARD_COLORS[art.theme];
  const bgFill = c.createLinearGradient(0, 0, w, h);
  bgFill.addColorStop(0, bg);
  bgFill.addColorStop(1, mid);
  c.fillStyle = bgFill;
  c.fillRect(0, 0, w, h);
  c.save();
  c.translate(w * 0.81, h * 0.54);
  c.strokeStyle = accent;
  c.globalAlpha = 0.47;
  for (let i = 0; i < 11; i++) {
    c.lineWidth = 2.8;
    c.beginPath();
    c.ellipse(6 + i * 4, 0, 105 + i * 14, 51 + i * 9, -0.57, 0, Math.PI * 2);
    c.stroke();
  }
  c.globalAlpha = 0.88;
  c.fillStyle = accent;
  c.beginPath();
  c.arc(48, -8, 29, 0, Math.PI * 2);
  c.fill();
  c.restore();
  c.fillStyle = accent;
  c.fillRect(0, 0, w, 8);
  c.textBaseline = 'alphabetic';
  c.font = '700 22px Barlow, sans-serif';
  c.fillText(paid ? 'SPONSORED' : 'VIBE COAST / HOUSE AD', 52, 64);
  c.textAlign = 'right';
  c.fillText(id, w - 44, 64);
  c.textAlign = 'left';
  const title = art.brand.toLocaleUpperCase('en');
  const max = w * 0.71;
  let font = 109;
  do {
    c.font = '800 ' + font-- + 'px "Barlow Condensed", sans-serif';
  } while (c.measureText(title).width > max && font > 22);
  c.fillStyle = bg;
  c.fillRect(36, h * 0.31, Math.min(max + 40, c.measureText(title).width + 33), h * 0.33);
  c.fillStyle = ink;
  c.fillText(title, 52, h * 0.59, max);
  c.fillStyle = accent;
  let subtitle = 33;
  do {
    c.font = '600 ' + subtitle-- + 'px Barlow, sans-serif';
  } while (c.measureText(art.line).width > max && subtitle > 16);
  c.fillText(art.line, 53, h * 0.75, max);
  c.fillRect(53, h * 0.87, 128, 3);
}

export class CoastalBillboards {
  private readonly displays = new Map<string, Display>();
  private campaigns = new Map<string, BillboardCampaign>();
  private lastSecond = -1;

  constructor(city: City) {
    for (const site of BILLBOARD_SITES) {
      const { x, z, base, yaw, width, height } = site;
      for (const post of billboardPosts(site)) {
        city.box(post.x, base + 0.22, post.z, 0.62, 0.44, 0.62, 'concrete');
        city.cylinder(
          post.x,
          base + BILLBOARD_POST_HEIGHT / 2,
          post.z,
          0.123,
          0.21,
          BILLBOARD_POST_HEIGHT,
          'metal',
          9,
        );
      }
      const centre = base + BILLBOARD_POST_HEIGHT + height / 2 - 0.16;
      city.box(x, centre, z, width + 0.34, height + 0.34, 0.29, '#283e45', yaw);
      city.box(x, centre - height / 2 - 0.24, z, width + 0.52, 0.18, 0.5, 'metal', yaw);
      city.box(x, centre + height / 2 + 0.19, z, width + 0.23, 0.125, 0.29, 'coast-mint', yaw);
      const canvas = document.createElement('canvas');
      canvas.width = 1024;
      canvas.height = Math.round((1024 * height) / width);
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 4;
      this.displays.set(site.id, { canvas, texture, key: '' });
      const panel = new THREE.PlaneGeometry(width, height);
      const material = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false });
      for (const sign of [1, -1]) {
        const mesh = new THREE.Mesh(panel, material);
        mesh.position.set(x + sign * Math.sin(yaw) * 0.154, centre, z + sign * Math.cos(yaw) * 0.154);
        mesh.rotation.y = yaw + (sign < 0 ? Math.PI : 0);
        mesh.name = 'Billboard ' + site.id;
        city.scene.add(mesh);
      }
    }
    this.update(Date.now());
    void document.fonts
      .load('800 100px "Barlow Condensed"')
      .then(() => {
        for (const display of this.displays.values()) display.key = '';
        this.lastSecond = -1;
      })
      .catch(() => {});
  }

  receive(campaigns: BillboardCampaign[]) {
    this.campaigns = new Map(campaigns.map((c) => [c.site, c]));
    this.lastSecond = -1;
  }

  update(now: number) {
    const second = Math.floor(now / 1000);
    if (this.lastSecond === second) return;
    this.lastSecond = second;
    for (const site of BILLBOARD_SITES) {
      const display = this.displays.get(site.id)!;
      const booked = this.campaigns.get(site.id);
      const active = booked && booked.expiresAt > now ? booked : undefined;
      const art = active ?? sampleBillboard(site.id, now);
      const key = JSON.stringify([art.brand, art.line, art.theme, Boolean(active)]);
      if (display.key === key) continue;
      paint(display.canvas, art, site.id, Boolean(active));
      display.texture.needsUpdate = true;
      display.key = key;
    }
  }
}
