import { BRAND_ROOMS, type ShowcaseRoomId } from './showcase.ts';
import { EXHIBIT_FIXTURES } from './showcase-exhibit-footprints.ts';
import type { StudioLayoutPiece, StudioProposal } from './vibe-studio.ts';

export const SHOWCASE_STARTER_REVISION = 'showcase-exhibit-3';

// Exact public read-backs from ten scoped Room Studio MCP drafts approved on a disposable Worker.
const LEGACY_INTERIORS: Record<ShowcaseRoomId, StudioProposal> = {
  colateral: {
    title: 'CoLateral Canvas House',
    description:
      'A shared drawing atelier with a community canvas, two work benches and a scale model for discussing a project together.',
    decor: [
      { slot: 'front-right', kind: 'sign', color: '#72c6bd', label: 'Community tools' },
      {
        slot: 'left-wall',
        kind: 'terminal',
        color: '#72c6bd',
        label: 'Atelier pinboard',
        app: {
          kind: 'poll',
          text: 'Which would you build together?',
          options: ['A shared drawing', 'A little tool'],
        },
      },
    ],
    layout: [
      { x: 0, y: 0.5, z: -3.8, w: 8.8, h: 0.9, d: 1.6, color: '#263a4b' },
      { x: 0, y: 2.36, z: -4.35, w: 8.65, h: 2.12, d: 0.18, color: '#203d55' },
      { x: -2.6, y: 2.58, z: -4.21, w: 2.1, h: 0.92, d: 0.12, color: '#75c2bd' },
      { x: 0, y: 2.58, z: -4.21, w: 2.5, h: 0.92, d: 0.12, color: '#4b96b1' },
      { x: 2.61, y: 2.58, z: -4.21, w: 1.96, h: 0.92, d: 0.12, color: '#e6ad5c' },
      { x: -3.75, y: 0.48, z: -0.55, w: 1.25, h: 0.85, d: 2.8, color: '#476077' },
      { x: 3.75, y: 0.48, z: -0.55, w: 1.25, h: 0.85, d: 2.8, color: '#476077' },
      { x: -3.75, y: 0.99, z: -0.55, w: 1.38, h: 0.17, d: 2.94, color: '#75c2bd' },
      { x: 3.75, y: 0.99, z: -0.55, w: 1.38, h: 0.17, d: 2.94, color: '#75c2bd' },
      { x: -3.75, y: 1.13, z: -0.51, w: 1.13, h: 0.11, d: 1.85, color: '#d4c3a1' },
      { x: -3.91, y: 1.32, z: -0.92, w: 0.52, h: 0.28, d: 0.69, color: '#868d82' },
      { x: -3.48, y: 1.25, z: -0.17, w: 0.27, h: 0.14, d: 0.44, color: '#a77756' },
      { x: -3.83, y: 1.25, z: 0.06, w: 0.31, h: 0.12, d: 0.52, color: '#697d76' },
    ],
    projectUrl: 'https://colateralai.com',
  },
  breezedeploy: {
    title: 'breezedeploy Launch House',
    description:
      'A deployment lab with launch controls and a three-stage rack that traces a build from source through release to its live address.',
    decor: [
      { slot: 'front-left', kind: 'sign', color: '#72c6bd', label: 'Build / deploy / live' },
      { slot: 'right-wall', kind: 'sign', color: '#d5cbb3', label: 'Source / build / live' },
    ],
    layout: [
      { x: 0, y: 0.2, z: -3.26, w: 3.85, h: 0.3, d: 2.41, color: '#33454a' },
      { x: 0, y: 1.5, z: -3.3, w: 0.82, h: 2.3, d: 0.82, color: '#e1e5de' },
      { x: 0, y: 2.85, z: -3.3, w: 0.48, h: 0.42, d: 0.48, color: '#4d9d82' },
      { x: -0.56, y: 0.65, z: -3.3, w: 0.3, h: 0.6, d: 0.71, color: '#e0ad59' },
      { x: 0.56, y: 0.65, z: -3.3, w: 0.3, h: 0.6, d: 0.71, color: '#e0ad59' },
      { x: -2.88, y: 0.52, z: -1.56, w: 1.42, h: 0.94, d: 3.1, color: '#29433e' },
      { x: -2.88, y: 1.07, z: -1.56, w: 1.6, h: 0.16, d: 3.25, color: '#6dbd9d' },
      { x: 2.88, y: 0.52, z: -1.56, w: 1.42, h: 0.94, d: 3.1, color: '#29433e' },
      { x: 2.88, y: 1.07, z: -1.56, w: 1.6, h: 0.16, d: 3.25, color: '#6dbd9d' },
      { x: 0, y: 4.56, z: -4.82, w: 5.4, h: 1.1, d: 0.24, color: '#458772' },
      { x: 2.86, y: 1.61, z: -1.82, w: 1.07, h: 0.9, d: 0.75, color: '#385751' },
      { x: 2.86, y: 1.38, z: -1.39, w: 0.88, h: 0.15, d: 0.13, color: '#7da690' },
      { x: 2.86, y: 1.64, z: -1.39, w: 0.88, h: 0.15, d: 0.13, color: '#a8bc94' },
      { x: 2.86, y: 1.9, z: -1.39, w: 0.88, h: 0.15, d: 0.13, color: '#d0b277' },
    ],
    projectUrl: 'https://breezedeploy.dev',
  },
  tommyyipxyz: {
    title: 'TOMMYYIPXYZ Broadcast House',
    description:
      'A working broadcast room with a stage, audience benches and a side mixing desk with preview and program monitors.',
    decor: [
      { slot: 'front-right', kind: 'sign', color: '#a97798', label: 'Live build studio' },
      {
        slot: 'right-wall',
        kind: 'terminal',
        color: '#a97798',
        label: 'Production desk',
        app: {
          kind: 'poll',
          text: 'Choose the next live segment.',
          options: ['Build walkthrough', 'Audience questions'],
        },
      },
    ],
    layout: [
      { x: 0, y: 0.22, z: -3.55, w: 10.3, h: 0.34, d: 3.4, color: '#523241' },
      { x: 0, y: 2.73, z: -5.55, w: 8.2, h: 2.75, d: 0.2, color: '#28252f' },
      { x: 0, y: 2.73, z: -5.41, w: 7.52, h: 2.22, d: 0.12, color: '#744253' },
      { x: 0, y: 2.73, z: -5.32, w: 2.6, h: 0.72, d: 0.1, color: '#dc5861' },
      { x: -3.02, y: 1, z: -3.3, w: 2.2, h: 1.22, d: 0.85, color: '#a15963' },
      { x: 3.7, y: 1.35, z: -3.08, w: 0.35, h: 1.9, d: 0.35, color: '#28252f' },
      { x: 3.7, y: 2.29, z: -3.08, w: 0.88, h: 0.47, d: 0.7, color: '#cd867c' },
      { x: -3.1, y: 0.31, z: 0.55, w: 3.06, h: 0.52, d: 0.82, color: '#6e4054' },
      { x: 3.1, y: 0.31, z: 0.55, w: 3.06, h: 0.52, d: 0.82, color: '#6e4054' },
      { x: -3.1, y: 0.32, z: 2.12, w: 3.06, h: 0.54, d: 0.82, color: '#6e4054' },
      { x: 3.1, y: 0.32, z: 2.12, w: 3.06, h: 0.54, d: 0.82, color: '#6e4054' },
      { x: 5.55, y: 0.52, z: 0.62, w: 1.48, h: 0.93, d: 1.33, color: '#443b41' },
      { x: 5.55, y: 1.05, z: 0.62, w: 1.61, h: 0.14, d: 1.46, color: '#b48378' },
      { x: 5.16, y: 1.37, z: 0.22, w: 0.61, h: 0.52, d: 0.14, color: '#687e86' },
      { x: 5.89, y: 1.37, z: 0.22, w: 0.61, h: 0.52, d: 0.14, color: '#af6671' },
      { x: 5.56, y: 1.19, z: 0.92, w: 0.99, h: 0.12, d: 0.32, color: '#615361' },
    ],
    projectUrl: 'https://www.youtube.com/@TOMMYYIPXYZ',
  },
  vital: {
    title: 'VITAL Training House',
    description:
      'A training hall with a strength rack, hydration station and upholstered recovery bench opposite the progress board.',
    decor: [
      { slot: 'front-right', kind: 'sign', color: '#739a65', label: 'Train / eat / hydrate' },
      { slot: 'left-wall', kind: 'sign', color: '#739a65', label: 'Recover / hydrate / repeat' },
    ],
    layout: [
      { x: -3.85, y: 0.11, z: -1.7, w: 2.26, h: 0.11, d: 4.1, color: '#52764d' },
      { x: -4.57, y: 1.12, z: -2.88, w: 0.19, h: 2.12, d: 0.19, color: '#39433a' },
      { x: -3.03, y: 1.12, z: -2.88, w: 0.19, h: 2.12, d: 0.19, color: '#39433a' },
      { x: -3.8, y: 2.15, z: -2.88, w: 1.9, h: 0.17, d: 0.21, color: '#9aba78' },
      { x: -3.8, y: 1.29, z: -2.68, w: 2.05, h: 0.11, d: 0.11, color: '#899e86' },
      { x: 0, y: 2.42, z: -4.14, w: 4.25, h: 1.72, d: 0.22, color: '#627d5c' },
      { x: -1.27, y: 2.09, z: -3.98, w: 0.55, h: 0.46, d: 0.1, color: '#aac791' },
      { x: 0, y: 2.23, z: -3.98, w: 0.55, h: 0.74, d: 0.1, color: '#aac791' },
      { x: 1.27, y: 2.46, z: -3.98, w: 0.55, h: 1.2, d: 0.1, color: '#aac791' },
      { x: 3.98, y: 0.6, z: -2.63, w: 1.48, h: 1.1, d: 1.16, color: '#5b7571' },
      { x: 3.98, y: 1.3, z: -2.63, w: 0.48, h: 0.3, d: 0.6, color: '#91c6bf' },
      { x: 2.91, y: 0.3, z: 0.78, w: 0.31, h: 0.49, d: 0.66, color: '#536054' },
      { x: 4.42, y: 0.3, z: 0.78, w: 0.31, h: 0.49, d: 0.66, color: '#536054' },
      { x: 3.66, y: 0.63, z: 0.78, w: 2.28, h: 0.19, d: 0.82, color: '#9caf88' },
      { x: 4.32, y: 0.8, z: 0.77, w: 0.61, h: 0.15, d: 0.72, color: '#dfd4b4' },
    ],
    projectUrl: 'https://vital-web-sigma.vercel.app',
  },
  dollarvibeclub: {
    title: 'Dollar Vibe Club Commons',
    description:
      'A neighborhood clubhouse with a demo stage and two cushioned banquettes that face each other for conversation.',
    decor: [
      { slot: 'front-left', kind: 'plant', color: '#739a65', label: '' },
      { slot: 'front-right', kind: 'sign', color: '#e2a362', label: 'Community demo stage' },
      {
        slot: 'left-wall',
        kind: 'terminal',
        color: '#e2a362',
        label: 'Club agenda',
        app: {
          kind: 'poll',
          text: 'Which gathering is next?',
          options: ['Project demos', 'Co-working afternoon'],
        },
      },
    ],
    layout: [
      { x: 0, y: 0.24, z: -3.75, w: 8.6, h: 0.37, d: 2.85, color: '#946841' },
      { x: 0, y: 2.61, z: -5.25, w: 6.1, h: 2.35, d: 0.25, color: '#583f45' },
      { x: 0, y: 2.7, z: -5.06, w: 3.3, h: 0.69, d: 0.12, color: '#e1b269' },
      { x: -4.72, y: 0.4, z: -0.1, w: 1.62, h: 0.69, d: 4, color: '#b88555' },
      { x: 4.72, y: 0.4, z: -0.1, w: 1.62, h: 0.69, d: 4, color: '#b88555' },
      { x: -4.72, y: 0.79, z: -0.1, w: 1.7, h: 0.13, d: 4.08, color: '#bd8071' },
      { x: 4.72, y: 0.79, z: -0.1, w: 1.7, h: 0.13, d: 4.08, color: '#bd8071' },
      { x: 0, y: 0.55, z: -3.33, w: 1.5, h: 0.32, d: 0.69, color: '#d3a16d' },
      { x: -5.44, y: 1.16, z: -0.1, w: 0.25, h: 0.79, d: 3.99, color: '#98675b' },
      { x: 5.44, y: 1.16, z: -0.1, w: 0.25, h: 0.79, d: 3.99, color: '#98675b' },
      { x: -3.06, y: 0.31, z: 0.86, w: 0.52, h: 0.5, d: 0.55, color: '#785644' },
      { x: -3.06, y: 0.64, z: 0.86, w: 1.27, h: 0.16, d: 0.93, color: '#ccb086' },
    ],
    projectUrl: 'https://www.dollarvibeclub.com',
  },
  'b2g-pomodoro': {
    title: 'B2G Pomodoro Retreat',
    description:
      'A shaded study retreat with a painted evening window, a reading companion and a small desk lamp beside a set of paper notebooks.',
    decor: [
      { slot: 'front-right', kind: 'lamp', color: '#e2a362', label: '' },
      { slot: 'left-wall', kind: 'plant', color: '#739a65', label: '' },
    ],
    layout: [
      { x: 0, y: 0.11, z: -1.18, w: 4.8, h: 0.12, d: 3.75, color: '#b39276' },
      { x: -2.45, y: 0.45, z: -2.64, w: 1.93, h: 0.8, d: 0.89, color: '#997053' },
      { x: -2.45, y: 0.89, z: -2.64, w: 2.04, h: 0.12, d: 0.99, color: '#bd9572' },
      { x: -2.54, y: 1.05, z: -2.7, w: 0.39, h: 0.23, d: 0.27, color: '#653c4b' },
      { x: 1.71, y: 2.41, z: -3.85, w: 4.1, h: 1.9, d: 0.19, color: '#654752' },
      { x: 1.71, y: 2.42, z: -3.72, w: 3.84, h: 1.61, d: 0.1, color: '#8287a2' },
      { x: 1.71, y: 1.96, z: -3.65, w: 3.72, h: 0.63, d: 0.13, color: '#527d79' },
      { x: 2.53, y: 2.71, z: -3.63, w: 0.45, h: 0.43, d: 0.12, color: '#eac68d' },
      { x: 2.85, y: 0.27, z: -0.83, w: 0.49, h: 0.43, d: 0.42, color: '#d4a17b' },
      { x: 3, y: 0.53, z: -0.84, w: 0.24, h: 0.16, d: 0.26, color: '#d4a17b' },
      { x: -1.81, y: 1.02, z: -2.69, w: 0.36, h: 0.13, d: 0.33, color: '#8d644c' },
      { x: -1.81, y: 1.3, z: -2.69, w: 0.11, h: 0.44, d: 0.12, color: '#926f52' },
      { x: -1.8, y: 1.56, z: -2.64, w: 0.42, h: 0.13, d: 0.41, color: '#ddbc80' },
      { x: -3.03, y: 1.02, z: -2.41, w: 0.58, h: 0.13, d: 0.41, color: '#819591' },
    ],
    projectUrl: 'https://b2gpomodoro.me',
  },
  novafront: {
    title: 'NovaFront Portfolio Gallery',
    description:
      'A portfolio gallery with a service desk and a stepped material display for visitors to compare a selection in person.',
    decor: [
      { slot: 'front-left', kind: 'sign', color: '#a97798', label: 'Selected work' },
      { slot: 'right-wall', kind: 'shelf', color: '#d5cbb3', label: '' },
    ],
    layout: [
      { x: -4.73, y: 1.61, z: -2.39, w: 0.21, h: 2.82, d: 4.43, color: '#57516f' },
      { x: -4.54, y: 2.21, z: -3.27, w: 0.22, h: 1.17, d: 1.28, color: '#bba9d1' },
      { x: -4.54, y: 2.21, z: -1.41, w: 0.22, h: 0.91, d: 1.52, color: '#9cafa8' },
      { x: 4.55, y: 1.72, z: -2.3, w: 0.19, h: 3.05, d: 5.12, color: '#57516f' },
      { x: 4.35, y: 2.21, z: -3.56, w: 0.22, h: 1.46, d: 1.38, color: '#e4b292' },
      { x: 4.35, y: 2.21, z: -1.4, w: 0.22, h: 1.26, d: 1.96, color: '#748c9f' },
      { x: 0, y: 0.52, z: -4.61, w: 4.05, h: 0.94, d: 1.08, color: '#988172' },
      { x: 0, y: 1.04, z: -4.61, w: 4.18, h: 0.1, d: 1.17, color: '#e7d4b6' },
      { x: 0, y: 2.22, z: -5.72, w: 3.9, h: 0.61, d: 0.1, color: '#9e90af' },
      { x: -3.15, y: 0.31, z: 1.18, w: 1.87, h: 0.51, d: 1.35, color: '#8a827b' },
      { x: -3.15, y: 0.65, z: 1.18, w: 1.67, h: 0.17, d: 1.16, color: '#d6c7aa' },
      { x: -3.55, y: 0.91, z: 1.09, w: 0.49, h: 0.35, d: 0.51, color: '#96829e' },
      { x: -2.91, y: 0.84, z: 1.27, w: 0.45, h: 0.21, d: 0.46, color: '#a7bba9' },
    ],
    projectUrl: 'https://novafront.cc',
  },
  'hey-quad': {
    title: 'Hey Quad Phone Exchange',
    description:
      'A telephone exchange with a reception desk, live switchboard and a quieter felt-lined listening alcove.',
    decor: [
      { slot: 'front-right', kind: 'terminal', color: '#7890bd', label: 'Reception console' },
      { slot: 'left-wall', kind: 'sign', color: '#72c6bd', label: 'Quiet listening booth' },
    ],
    layout: [
      { x: 0, y: 0.6, z: -2.91, w: 5.42, h: 1.09, d: 1.05, color: '#466c7c' },
      { x: 0, y: 1.18, z: -2.91, w: 5.54, h: 0.13, d: 1.21, color: '#b1c5c0' },
      { x: -1.58, y: 1.33, z: -2.85, w: 0.56, h: 0.16, d: 0.37, color: '#697b8e' },
      { x: 1.58, y: 1.33, z: -2.85, w: 0.56, h: 0.16, d: 0.37, color: '#697b8e' },
      { x: 0, y: 2.92, z: -4.4, w: 6.05, h: 2.83, d: 0.3, color: '#203c50' },
      { x: -1.69, y: 3.03, z: -4.19, w: 1.35, h: 1.25, d: 0.12, color: '#6daaa4' },
      { x: 0, y: 3.03, z: -4.19, w: 1.35, h: 1.25, d: 0.12, color: '#87b6c5' },
      { x: 1.69, y: 3.03, z: -4.19, w: 1.35, h: 1.25, d: 0.12, color: '#c8a76d' },
      { x: -3.72, y: 0.27, z: 0.22, w: 1.1, h: 0.43, d: 2.08, color: '#697b8e' },
      { x: 3.94, y: 1.08, z: 0.28, w: 0.64, h: 2.05, d: 1.92, color: '#51706c' },
      { x: 3.23, y: 1.07, z: -0.62, w: 0.84, h: 2.04, d: 0.16, color: '#76918b' },
      { x: 3.38, y: 0.48, z: 0.34, w: 0.63, h: 0.83, d: 0.59, color: '#6f7773' },
      { x: 3.38, y: 0.97, z: 0.34, w: 0.79, h: 0.15, d: 0.73, color: '#ccba98' },
      { x: 3.32, y: 1.12, z: 0.25, w: 0.43, h: 0.14, d: 0.22, color: '#455b60' },
    ],
    projectUrl: 'https://heyquad.com',
  },
  yiplabs: {
    title: 'YipLabs.be Web Workshop',
    description:
      'A small web workshop with sample shop fronts, a two-device test bench and a palette of physical material swatches.',
    decor: [
      { slot: 'front-left', kind: 'shelf', color: '#a97798', label: '' },
      {
        slot: 'right-wall',
        kind: 'terminal',
        color: '#a97798',
        label: 'Client review',
        app: {
          kind: 'poll',
          text: 'Choose a layout to prototype.',
          options: ['Storefront', 'Editorial site'],
        },
      },
    ],
    layout: [
      { x: -3.75, y: 0.5, z: -2.6, w: 2.4, h: 0.88, d: 2.3, color: '#77647a' },
      { x: -3.75, y: 1, z: -2.6, w: 2.5, h: 0.14, d: 2.4, color: '#bb9f83' },
      { x: -3.75, y: 1.32, z: -2.91, w: 1.14, h: 0.49, d: 0.19, color: '#796785' },
      { x: 3.58, y: 0.48, z: -2.6, w: 2.65, h: 0.85, d: 1.76, color: '#9f7b67' },
      { x: 3.58, y: 0.95, z: -2.6, w: 2.77, h: 0.12, d: 1.9, color: '#d8b38e' },
      { x: 0, y: 2.38, z: -4.73, w: 5.64, h: 1.83, d: 0.18, color: '#544c66' },
      { x: -1.43, y: 2.42, z: -4.61, w: 1.58, h: 1.21, d: 0.1, color: '#bab294' },
      { x: 0.2, y: 2.42, z: -4.61, w: 1.35, h: 1.21, d: 0.1, color: '#819aa4' },
      { x: 1.66, y: 2.42, z: -4.61, w: 1.32, h: 1.21, d: 0.1, color: '#9a829c' },
      { x: -3.11, y: 1.25, z: -2.21, w: 0.45, h: 0.33, d: 0.17, color: '#718a8a' },
      { x: 3.08, y: 1.07, z: -2.57, w: 0.54, h: 0.12, d: 0.68, color: '#9f8498' },
      { x: 3.74, y: 1.1, z: -2.57, w: 0.54, h: 0.18, d: 0.68, color: '#9eafa1' },
      { x: 4.39, y: 1.14, z: -2.57, w: 0.53, h: 0.26, d: 0.68, color: '#bc936d' },
    ],
    projectUrl: 'https://yiplabs.be',
  },
  vestige: {
    title: 'Vestige Story Archive',
    description:
      'A reading and listening archive with scroll shelves, a relic plinth and an open facsimile on a study stand.',
    decor: [
      { slot: 'front-left', kind: 'lamp', color: '#e2a362', label: '' },
      { slot: 'front-right', kind: 'sign', color: '#d5cbb3', label: 'Read / listen / explore' },
      { slot: 'right-wall', kind: 'shelf', color: '#d5cbb3', label: '' },
    ],
    layout: [
      { x: 0, y: 0.33, z: -3.78, w: 2.5, h: 0.55, d: 1.88, color: '#ab8966' },
      { x: 0, y: 0.81, z: -3.78, w: 1.34, h: 0.43, d: 1.35, color: '#906c54' },
      { x: 0, y: 1.28, z: -3.78, w: 0.72, h: 0.52, d: 0.67, color: '#c3ae83' },
      { x: 0, y: 1.58, z: -3.78, w: 0.33, h: 0.12, d: 0.35, color: '#d3bb89' },
      { x: -4.9, y: 1.69, z: -2.42, w: 0.55, h: 3.28, d: 5.72, color: '#684b40' },
      { x: 4.9, y: 1.69, z: -2.42, w: 0.55, h: 3.28, d: 5.72, color: '#684b40' },
      { x: -4.54, y: 1.2, z: -2.42, w: 0.2, h: 0.22, d: 5.34, color: '#c3a585' },
      { x: 4.54, y: 1.2, z: -2.42, w: 0.2, h: 0.22, d: 5.34, color: '#c3a585' },
      { x: -4.54, y: 2.39, z: -2.42, w: 0.2, h: 0.22, d: 5.34, color: '#c3a585' },
      { x: 4.54, y: 2.39, z: -2.42, w: 0.2, h: 0.22, d: 5.34, color: '#c3a585' },
      { x: 0, y: 3.4, z: -5.84, w: 7.05, h: 2.16, d: 0.24, color: '#8c7968' },
      { x: -2.85, y: 0.38, z: 0.62, w: 1.3, h: 0.66, d: 2.44, color: '#837467' },
      { x: 2.85, y: 0.38, z: 0.62, w: 1.3, h: 0.66, d: 2.44, color: '#837467' },
      { x: 2.85, y: 0.86, z: 0.55, w: 1.06, h: 0.28, d: 0.98, color: '#986e50' },
      { x: 2.6, y: 1.08, z: 0.55, w: 0.45, h: 0.15, d: 0.8, color: '#d9c69a' },
      { x: 3.1, y: 1.08, z: 0.55, w: 0.45, h: 0.15, d: 0.8, color: '#e0d0ac' },
      { x: 2.85, y: 1.12, z: 0.55, w: 0.11, h: 0.14, d: 0.81, color: '#886c51' },
      { x: -4.36, y: 2.8, z: -2.23, w: 0.16, h: 0.57, d: 1.02, color: '#966d58' },
    ],
    projectUrl: 'https://learnvestige.app',
  },
};

// Each of the three editable solids now describes a real workstation. These markers are
// ordinary, valid Studio geometry, so existing MCP clients can keep, remove or replace one.
export const SHOWCASE_INTERIORS = Object.fromEntries(BRAND_ROOMS.map(room => [
  room.id, { ...LEGACY_INTERIORS[room.id], layout: EXHIBIT_FIXTURES[room.id].map(({ x, z, w, h, d }) => ({
    x, z, w, h, d, y: Math.ceil((0.05 + h / 2) * 100) / 100, color: room.color,
  })) },
])) as Record<ShowcaseRoomId, StudioProposal>;

const pieceKey = (p: StudioLayoutPiece) => [p.x, p.y, p.z, p.w, p.h, p.d, p.color.toLowerCase()].join('/');
const kitKeys = new Map(BRAND_ROOMS.map(({ id }) => [id as string, {
  legacy: LEGACY_INTERIORS[id].layout!.map(pieceKey), current: SHOWCASE_INTERIORS[id].layout!.map(pieceKey),
}]));

export function showcaseKit(house: string, layout: readonly StudioLayoutPiece[] = []) {
  const kits = kitKeys.get(house);
  if (!kits) return;
  const values = layout.map(pieceKey);
  // Saved, unmodified starter kits can have extra pieces, and field or array order may differ.
  const legacy = new Set(kits.legacy);
  if (values.length >= legacy.size && kits.legacy.every(key => values.includes(key))) {
    // Consume a single copy of each kit part. Duplicates added by the curator remain editable.
    return { fixtures: [0, 1, 2], extra: layout.filter((_, i) => !legacy.delete(values[i])) };
  }
  const fixtures: number[] = [];
  const extra = layout.filter((_, i) => {
    const index = kits.current.indexOf(values[i]);
    if (index < 0 || fixtures.includes(index)) return true;
    fixtures.push(index);
    return false;
  });
  return { fixtures, extra };
}
