import { preloadResidents } from './coastal-people.ts';
import { accountSession, browserStorage } from './storage.ts';
import { isRoadArrow, movementAxes } from './movement-keys.ts';
import { DistrictRenderScale } from './render-scale.ts';
import { RoomTour } from './room-tour.ts';
import { FieldBook } from './field-book.ts';
import { gameUrl, gameSocket } from './game-origin.ts';
import { districtPhase } from '../shared/district-clock.ts';
import { StudioDecorScene } from './studio-decor.ts';
import { ShowcaseVisit } from './showcase-visit.ts';
import { ShowcaseTerminals } from './showcase-terminals.ts';
import { addTownDevices, aimedTownDevice } from './town-media.ts';
import { ExpeditionScene } from './expedition-scene.ts';
import { addTheater } from './mission-grounds.ts';
import { MissionControl } from './mission-control.ts';
import { Theater } from './theater.ts';
import { insideTheater } from '../shared/theater.ts';
import { islandTarget } from './island-venues.ts';
import { ARENA, atVenue } from '../shared/island-venues.ts';
import { TournamentControls } from './tournament.ts';
import type { EconomyProductId } from '../shared/vibe-economy.ts';
import { TownLife } from './town-life.ts';
import { VibePhone } from './vibe-phone.ts';
import { PhoneQuests } from './phone-quests.ts';
import { RoadsideHud } from './roadside-hud.ts';
import { BICYCLE_STANDS, gasStationAt } from '../shared/roadside.ts';
import { BRAND_ROOMS, SHOWCASE_ISLAND } from '../shared/showcase.ts';
import { AirTravel } from './air-travel.ts';
import { Shuttle } from './shuttle.ts';
import { SessionRetry } from './session-retry.ts';
import { createCarFactory } from './car-model.ts';
import { DistrictVehicles } from './road-vehicle.ts';
import { LocalVehiclePose } from './vehicle-pose.ts';
import { RenderBudget } from './render-budget.ts';
import { StreetColliders } from './street-colliders.ts';
import { cyclePerMetre, walkStyle } from './gait.ts';
import * as THREE from 'three';
import '@fontsource-variable/space-grotesk/wght.css';
import '@fontsource/barlow/400.css';
import '@fontsource/barlow/500.css';
import '@fontsource/barlow/600.css';
import '@fontsource/barlow/700.css';
import '@fontsource/barlow-condensed/500.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/800.css';
import './style.css';
import './coastal.css';
import { City } from './world.ts';
import { createDistrictMap } from './district-map.ts';
import {
  disposeObject,
  makeAvatar,
  updateHumanAvatar,
  makeEntity,
  updateAvatar,
  trackAvatarHeading,
  type Avatar,
} from './entities.ts';
import { GameAudio } from './audio.ts';
import { ProximityVoice } from './voice.ts';
import { UI, type AimTarget } from './ui.ts';
import { faceEntrance, residenceAtRing, residenceExitAt } from './residence-entrance.ts';
import { houseDoorGuidance } from './house-access.ts';
import { EYE_HEIGHT, JOBS, PROPS, PROTOCOL, TICK_RATE, WEAPONS, entitySize } from '../shared/catalog.ts';
import {
  VIBE_BLOCKS,
  HOUSES,
  VIBE_MAINFRAMES,
  canEnterHouse,
  doorBox,
  houseEntryBarriers,
  houseFor,
  onHouseRing,
} from '../shared/map.ts';
import { direction, idleInput, movePlayer, rayBox } from '../shared/movement.ts';
import { driveVehicle, roadVehicleKind, type RoadVehicle } from '../shared/road-vehicle.ts';
import { applyDelta } from '../shared/replication.ts';
import type {
  Box,
  ClientMessage,
  Entity,
  Input,
  Motion,
  Player,
  ServerMessage,
  Snapshot,
  Vec3,
} from '../shared/types.ts';

const ui = new UI();
const fieldBook = new FieldBook();
ui.onFieldBook = () => fieldBook.show();
const tournament = new TournamentControls(send, (playing) => {
  if (playing) {
    ui.close(false);
    releaseControls();
  } else {
    fallbackActive = true;
    resumePointerCapture = true;
  }
});
ui.renderTournament = () => tournament.render();
const audio = new GameAudio();
const voice = new ProximityVoice();
const phone = new VibePhone({
  send: (message) => send(message),
  onUnreadChange: (count) => ui.setPhoneUnread(count),
  onOpenChange(open) {
    ui.root.inert = open;
    if (open) releaseControls();
    else if (me && !cameraInputBlocked()) {
      fallbackActive = true;
      resumePointerCapture = true;
    }
  },
  enableMicrophone: () => {
    void voice.enableMicrophone();
  },
  disableMicrophone: () => voice.disableMicrophone(),
});
const phoneQuests = new PhoneQuests(phone.panel('quests'), (placeId) => {
  phone.setOpen(false);
  ui.locatePlace(placeId);
});
const roadside = new RoadsideHud(phone.panel('roadside'), (name) => action(name));
ui.onPhone = () => {
  if (ui.playing && !airTravel.blocksControls && !shuttle.selectorOpen) phone.setOpen(!phone.isOpen);
};
voice.onChange = (status) => {
  ui.updateVoice(status);
  phone.setVoiceStatus(status);
};
voice.onNotice = (message) => ui.notice(message);
ui.onVoice = (command, id) => {
  if (command === 'mic') {
    if (['ready', 'requesting'].includes(voice.status.microphone)) voice.disableMicrophone();
    else void voice.enableMicrophone();
  } else if (command === 'deafen') voice.toggleDeafened();
  else if (command === 'mute' && id) voice.toggleMute(id);
};
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(ui.settings.fov, innerWidth / innerHeight, 0.06, 760);
const arenaCamera = new THREE.PerspectiveCamera(49, innerWidth / innerHeight, 0.06, 420);
arenaCamera.position.set(ARENA.x, 5.9, ARENA.z + 10.6);
arenaCamera.lookAt(ARENA.x, 0.9, ARENA.z);
window.addEventListener('resize', () => {
  arenaCamera.aspect = innerWidth / innerHeight;
  arenaCamera.updateProjectionMatrix();
});
camera.rotation.order = 'YXZ';
// A multisampled UHD color/depth buffer is expensive on shared-memory GPUs.
// Use display density for edge detail at UHD and keep MSAA on smaller desktops.
const msaa = innerWidth * innerHeight * devicePixelRatio ** 2 < 2560 * 1440;
const renderer = new THREE.WebGLRenderer({ antialias: msaa, powerPreference: 'high-performance' });
const renderBudget = new RenderBudget();
const gl = renderer.getContext();
const bufferLimit = Number(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE));
const renderScale = new DistrictRenderScale();
function resizeWorld(): void {
  const mode = ui.settings.quality;
  renderBudget.configure(mode, innerWidth, innerHeight, devicePixelRatio, bufferLimit);
  renderScale.setQuality(mode === 'low' ? 'low' : 'high');
  const ratio = mode === 'low' ? Math.min(renderBudget.ratio, 1) * renderScale.pixelRatio(1) : renderBudget.ratio;
  if (renderer.getPixelRatio() !== ratio || renderer.domElement.width !== Math.floor(innerWidth * ratio) ||
      renderer.domElement.height !== Math.floor(innerHeight * ratio)) {
    renderer.setDrawingBufferSize(innerWidth, innerHeight, ratio);
  }
  ui.setSceneResolution(renderer.domElement.width, renderer.domElement.height);
}
renderer.domElement.style.width = renderer.domElement.style.height = '100%';
resizeWorld();
renderer.shadowMap.enabled = ui.settings.quality === 'high';
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
let lastShadowFrame = -Infinity;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.13;
renderer.outputColorSpace = THREE.SRGBColorSpace;
// Keep world, shadow and first-person passes in the same frame's telemetry.
renderer.info.autoReset = false;
ui.el('viewport').append(renderer.domElement);
const city = new City(scene, renderer);
const townLife = new TownLife(scene);
void preloadResidents();
const studioDecor = new StudioDecorScene(scene);
const exhibits = new ShowcaseVisit(scene);
const showcaseTerminals = new ShowcaseTerminals(send, (text) => ui.notice(text));
const exhibitSight = new THREE.Vector3();
const roomTour = new RoomTour(() => ui.open('studio'));
let draftInView: Parameters<typeof ui.studio.applyPreview>[0];
addTownDevices(scene);
const theater = new Theater({
  send,
  onControls(open) {
    if (open) {
      ui.close(false);
      releaseControls();
    } else if (me && !mission.overridesMovement) lock();
  },
  notice: (message) => ui.notice(message),
});
theater.attachScreen(addTheater(scene));
ui.venues.attach(scene);
ui.venues.send = send;
ui.venues.notice = (message) => ui.notice(message);
ui.venues.tryOn = (id) => {
  if (!me) return;
  const model = makeAvatar({ ...me, wardrobe: (me.wardrobe ?? 0) | (id === 'threads' ? 1 : 2) });
  const preview = new THREE.Scene();
  preview.background = new THREE.Color('#242a35');
  model.root.position.set(0, 0, 0);
  model.root.rotation.y = -0.24;
  model.label.visible = false;
  updateHumanAvatar(model, { ...me, weapon: 'keys' }, Date.now(), true);
  const key = new THREE.DirectionalLight('#fff0d8', 2);
  key.position.set(-2, 3, -3);
  preview.add(model.root, new THREE.HemisphereLight('#f4edff', '#686d81', 2.2), key);
  const portrait = new THREE.PerspectiveCamera(32, 0.8, 0.05, 12);
  portrait.position.set(0, 1.17, -3.65);
  portrait.lookAt(0, 0.94, 0);
  let output: THREE.WebGLRenderer | undefined;
  try {
    output = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    output.setSize(240, 300);
    output.render(preview, portrait);
    return output.domElement.toDataURL('image/png');
  } catch {
    ui.notice('Could not open the avatar preview.');
  } finally {
    disposeObject(model.root);
    output?.dispose();
    output?.forceContextLoss();
  }
};
ui.venues.buy = (product) => {
  const view = ui.services.view;
  if (view) send({ type: 'economy', action: 'buy-npc', product: product as EconomyProductId, revision: view.revision });
  else send({ type: 'economy', action: 'state' });
};
const expedition = new ExpeditionScene(scene);
const mission = new MissionControl(send, (running) => {
  if (running) {
    if (ui.menu) ui.close(false);
    if (ui.chatOpen) ui.closeChat(false);
    if (phone.isOpen) phone.setOpen(false);
    if (theater.isOpen) theater.close();
    releaseControls();
  } else if (me) {
    // The server acknowledges closing asynchronously, outside a pointer-lock gesture.
    fallbackActive = true;
    resumePointerCapture = true;
  }
});
const carModel = createCarFactory();
const districtVehicles = new DistrictVehicles(scene, carModel);
const vehiclePose = new LocalVehiclePose();
const airTravel = new AirTravel(
  scene,
  (blocked) => {
    if (blocked) releaseControls();
    else if (me) ui.onResume();
  },
  { ...SHOWCASE_ISLAND, x: 0, z: 0 },
);
ui.onDroneView = toggleDroneView;
const shuttle = new Shuttle(scene, {
  send,
  onSelector(open) {
    if (open) {
      ui.close(false);
      if (ui.chatOpen) ui.closeChat(false);
      releaseControls();
    } else if (me) lock();
  },
});
const entityVisuals = new Map<string, THREE.Group>();
const avatars = new Map<string, Avatar>();
let localAvatar: Avatar | undefined;
let thirdPerson = browserStorage.get('camera-view') !== 'first';
const thirdView = new THREE.Vector3();
const viewBoom = new THREE.Vector3();
const viewDirection = new THREE.Vector3();
const viewFocus = new THREE.Vector3();
ui.onMapImage = createDistrictMap;
const keys = new Set<string>();
const movementKeys = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'ShiftLeft',
  'ShiftRight',
  'Space',
  'ControlLeft',
  'ControlRight',
]);
let socket: WebSocket | undefined,
  myId = '',
  state: Snapshot | undefined,
  me: Player | undefined;
let predicted: Motion & { crouch: boolean } = { x: 0, y: 0, z: 24, vy: 0, grounded: true, crouch: false };
let driven: RoadVehicle | undefined;
let pending: Input[] = [],
  seq = 0,
  yaw = 0,
  pitch = 0,
  ping = 0,
  lastInputTime = 0;
let clockOffset = 0,
  lastFrame = performance.now(),
  accumulator = 0,
  elapsed = 0,
  hudTimer = 0,
  stepTimer = 0,
  recoil = 0;
let mouseDown = false,
  nextFire = 0,
  lastHealth = 100,
  progressEnd = 0,
  progressStart = 0,
  connectedAt = 0;
let fallbackActive = false,
  fallbackDrag = false;
const cameraPos = new THREE.Vector3(0, EYE_HEIGHT, 24);
const flightPosition = new THREE.Vector3();
const flightLook = new THREE.Vector3();
const arrivalFrom = new THREE.Vector3();
const arrivalRotation = new THREE.Quaternion();
const playerRotation = new THREE.Quaternion();
const playerEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const flight = new THREE.CatmullRomCurve3(
  [
    new THREE.Vector3(4, 133, 124),
    new THREE.Vector3(120, 106, 75),
    new THREE.Vector3(111, 120, -102),
    new THREE.Vector3(-40, 122, -144),
    new THREE.Vector3(-127, 103, -26),
    new THREE.Vector3(-72, 82, 107),
  ],
  true,
);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let arrivalStart: number | undefined;
let arrived = false;
let houseOnEntry: string | undefined;
let fallbackPointer: { x: number; y: number } | undefined;
let captureAnchor: { x: number; y: number } | undefined;
let resumePointerCapture = false;
const beamGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
const beam = new THREE.Line(
  beamGeo,
  new THREE.LineBasicMaterial({ color: '#78d7ff', transparent: true, opacity: 0.9 }),
);
beam.frustumCulled = false;
beam.visible = false;
scene.add(beam);
const shotLines: { object: THREE.Line; until: number }[] = [];
const locked = () => document.pointerLockElement === renderer.domElement;
const cameraInputBlocked = () => Boolean(roomTour.active || fieldBook.isOpen || ui.menu || ui.chatOpen || phone.isOpen || theater.isOpen ||
  mission.overridesMovement || airTravel.blocksControls || shuttle.selectorOpen || tournament.playing);
const controlsActive = () => arrived && !recovering && !cameraInputBlocked() && (locked() || fallbackActive);
const serverNow = () => Date.now() + clockOffset;
let accountToken = accountSession.get();
let intentionallyClosed: WebSocket | undefined;
let recovering = false;
const sessionRetry = new SessionRetry((run, ms) => window.setTimeout(run, ms), id => window.clearTimeout(id));
function send(message: ClientMessage): boolean {
  if (socket?.readyState !== WebSocket.OPEN) return false;
  socket.send(JSON.stringify(message));
  return true;
}
function action(name: string, target?: string, value?: string | number | boolean): void {
  send({ type: 'action', action: name, target, value });
}
function canUseDroneView(): boolean {
  return Boolean(ui.playing && me && airTravel.available && !roomTour.active && !ui.chatOpen && !phone.isOpen &&
    !theater.isOpen && !shuttle.riding && !shuttle.selectorOpen && !mission.overridesMovement &&
    !tournament.playing);
}

function toggleDroneView(): boolean {
  if (airTravel.blocksControls) {
    airTravel.dismiss();
    return true;
  }
  if (!canUseDroneView() || (ui.menu && ui.menu !== 'map')) return false;
  if (ui.menu) ui.close(false);
  airTravel.toggleAerial();
  return true;
}

function lock(): void {
  if (!ui.playing || recovering || cameraInputBlocked()) return;
  const fallback = () => {
    if (ui.playing && !cameraInputBlocked()) {
      fallbackActive = true;
      ui.notice(
        'Mouse capture unavailable in this browser. Hold right mouse to look; Alt + left click for alternate use.',
      );
    }
  };
  try {
    renderer.domElement.requestPointerLock()?.catch(fallback);
  } catch {
    fallback();
  }
}
function releaseControls(): void {
  voice.setTalking(false);
  keys.clear();
  mouseDown = false;
  fallbackActive = fallbackDrag = false;
  resumePointerCapture = false;
  fallbackPointer = captureAnchor = undefined;
  action('release');
  if (locked()) document.exitPointerLock();
  if (me) send({ type: 'input', input: { ...idleInput(), seq: ++seq, yaw, pitch } });
}
ui.onResume = () => {
  if (!arrived && arrivalStart === undefined) {
    if (reducedMotion.matches) arrived = true;
    else {
      arrivalStart = performance.now();
      arrivalFrom.copy(camera.position);
      arrivalRotation.copy(camera.quaternion);
      document.body.classList.add('arriving');
    }
  }
  lock();
};
ui.onMenu = () => {
  releaseControls();
  if (ui.playing && ['studio', 'market', 'insights', 'room'].includes(ui.menu)) send({ type: 'studio', action: 'state' });
  if (ui.playing && ['market', 'bank', 'town-dialog'].includes(ui.menu)) send({ type: 'economy', action: 'state' });
};
ui.studio.send = send;
ui.studio.sessionToken = () => accountToken ?? browserStorage.get('token') ?? undefined;
ui.studio.applyPreview = (draft) => {
  draftInView = draft;
  studioDecor.setPreview(draft);
  exhibits.setPreview(draft);
  showcaseTerminals.setPreviewHouse(draft?.house);
  city.homes.setPreview(draft);
  if (!draft && roomTour.active) { roomTour.reset(); ui.open('studio'); }
};
ui.studio.enterPreview = (name, house) => {
  if (draftInView?.house !== house || !roomTour.open(name, house, draftInView.proposal)) {
    ui.notice('The room preview is not available. Reopen Room Studio to load the latest design.');
    return;
  }
  ui.close(false);
};
ui.studio.drive = (id) => {
  action('vehicle-summon', id);
  ui.close();
  ui.onResume();
};
ui.services.send = send;
ui.services.drive = ui.studio.drive;
ui.onAction = (name, target, value) => {
  if (name === 'house-enter' && target) {
    useResidenceEntrance(target);
    return;
  }
  if (name === 'tournament-queue' && target) {
    send({ type: 'tournament', action: 'queue', style: target });
    return;
  }
  if (name === 'tournament-leave') {
    send({ type: 'tournament', action: 'leave' });
    return;
  }
  action(name, target, value);
  if (name === 'tool') setTimeout(() => action('equip', 'toolgun'), 90);
};
ui.onChat = (text) => send({ type: 'chat', text });
ui.onSettings = () => {
  audio.setVolume(ui.settings.volume);
  voice.setVolume(ui.settings.voiceVolume);
  camera.fov = thirdPerson ? ui.settings.thirdFov : ui.settings.fov;
  camera.updateProjectionMatrix();
  renderer.shadowMap.enabled = ui.settings.quality === 'high';
  resizeWorld();
  city.setQuality(renderBudget.detailedScene ? 'high' : 'low', ui.settings.quality === 'auto');
  if (renderer.shadowMap.enabled) renderer.shadowMap.needsUpdate = true;
};
ui.onSettings();

async function refreshStatus(): Promise<void> {
  try {
    const response = await fetch(gameUrl('/api/status'));
    if (!response.ok) throw new Error();
    const status = await response.json();
    ui.serverName = status.name;
    ui.el('password-row').hidden = !status.password;
    if (accountToken && !status.password && !ui.playing && !ui.accountBusy && !socket) {
      ui.onConnect('', '', true);
      return;
    }
    if (!ui.playing && !ui.accountBusy && socket?.readyState !== WebSocket.CONNECTING)
      ui.status(`${status.players} residents online · Join the city`);
  } catch {
    if (!ui.playing) ui.status('Server unavailable. Check that the Vibe Tribe server is running.');
  }
}
void refreshStatus();
async function leaveSession(): Promise<void> {
  sessionRetry.reset();
  recovering = false;
  if (!socket || socket.readyState === WebSocket.CLOSED) return;
  const ws = socket;
  intentionallyClosed = ws;
  const closed = new Promise<void>((done) => ws.addEventListener('close', () => done(), { once: true }));
  ws.close();
  await closed;
}
ui.onAccount = async (action, username, password) => {
  if (ui.accountBusy) return;
  ui.status(action === 'register' ? 'Saving your account…' : 'Signing in…', true);
  try {
    const guestToken =
      action === 'register' ? (browserStorage.get('token') ?? undefined) : undefined;
    const response = await fetch(gameUrl('/api/account'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, username, password, token: guestToken }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Could not sign in.');
    await leaveSession();
    accountToken = result.token;
    accountSession.set(accountToken);
    if (action === 'register' && guestToken) browserStorage.remove('token');
    ui.onConnect(result.name, ui.input('server-password').value, true);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not reach the server.';
    ui.status(message);
    ui.notice(message, 'error');
  }
};
ui.onSignOut = async () => {
  if (ui.accountBusy) return;
  ui.setAccountBusy(true);
  try {
    if (ui.username) {
      const response = await fetch(gameUrl('/api/account'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'logout', token: accountToken }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not sign out.');
    }
    await leaveSession();
    accountToken = undefined;
    accountSession.set();
    if (ui.playing) ui.disconnected('Signed out. Your belongings are saved.');
    ui.username = undefined;
    ui.entryMode('login');
    ui.status('Signed out. Your belongings are saved.');
  } catch (error) {
    ui.notice((error as Error).message, 'error');
  } finally {
    ui.setAccountBusy(false);
  }
};
ui.onConnect = (name, password, account = false) => connect(name, password, account, false);
function connect(name: string, password: string, account: boolean, retry: boolean): void {
  if (socket?.readyState === WebSocket.CONNECTING || socket?.readyState === WebSocket.OPEN) return;
  if (!retry) {
    sessionRetry.reset();
    ui.clearSession();
    audio.init();
    void voice.prepare();
    audio.setVolume(ui.settings.volume);
    ui.status('Joining the district…', true);
    if (!account) {
      accountToken = undefined;
      accountSession.set();
      browserStorage.set('name', name);
    }
  }
  seq = 0;
  pending = [];
  myId = '';
  state = undefined;
  me = undefined;
  mouseDown = false;
  keys.clear();
  const ws = (socket = new WebSocket(gameSocket('/ws')));
  let rejection = '';
  let welcomed = false;
  ws.addEventListener('open', () => {
    if (ws !== socket || ws === intentionallyClosed) return;
    send({
      type: 'join',
      name,
      password,
      account,
      token: account ? accountToken : browserStorage.get('token') ?? undefined,
    });
  });
  ws.addEventListener('message', (event) => {
    if (socket !== ws || ws === intentionallyClosed) return;
    let msg: ServerMessage;
    try {
      msg = JSON.parse(event.data);
    } catch {
      return;
    }
    if (msg.type === 'welcome') {
      if (msg.protocol !== PROTOCOL) {
        rejection = 'Client/server version mismatch. Refresh the page.';
        ws.close();
        return;
      }
      myId = msg.id;
      welcomed = true;
      sessionRetry.reset();
      recovering = false;
      phone.setNumber(msg.phoneNumber);
      ui.setHouseRequests([]);
      voice.connect(msg.id, msg.voiceTicket);
      ui.username = msg.username;
      ui.setAdmin(msg.admin === true && !!msg.username);
      if (msg.username) {
        accountToken = msg.token;
        accountSession.set(accountToken);
      } else {
        browserStorage.set('token', msg.token);
        browserStorage.set('name', msg.name);
      }
      ui.setAccountBusy(false);
      ui.serverName = msg.serverName;
      if (!retry || !ui.playing) ui.connected();
      if (retry) {
        ui.notice('Connection restored.');
        ui.studio.reconnected(msg.studioGenerating === true);
      } else {
        connectedAt = performance.now();
        yaw = pitch = 0;
        arrived = false;
        arrivalStart = undefined;
        document.body.classList.remove('arriving');
        // This asynchronous callback cannot rely on a browser user activation.
        ui.open('pause');
      }
      send({ type: 'island', action: 'state' });
    } else if (msg.type === 'billboard-state') {
      city.billboards.receive(msg.campaigns);
      ui.receiveBillboards(msg.campaigns);
    } else if (msg.type === 'state') receiveState(msg);
    else if (msg.type === 'delta' && state) receiveState(applyDelta(state, msg));
    else if (msg.type === 'phone-state') {
      voice.setPhoneCall(msg.call?.state === 'active' ? msg.call : undefined);
      phone.receive(msg);
    } else if (msg.type === 'phone-text' || msg.type === 'phone-text-error') phone.receiveText(msg);
    else if (msg.type === 'studio-state' || msg.type === 'studio-result') {
      if (!showcaseTerminals.receive(msg)) ui.studio.receive(msg);
      if (msg.type === 'studio-state') {
        ui.setStudioView(msg.studio);
        studioDecor.setRooms(msg.studio.rooms);
        exhibits.setRooms(msg.studio.rooms);
        showcaseTerminals.setRooms(msg.studio.rooms);
        city.homes.setPublished(msg.studio.rooms);
      }
    } else if (msg.type === 'theater-state' || msg.type === 'theater-peer' || msg.type === 'theater-signal') theater.receive(msg);
    else if (msg.type === 'economy-state' || msg.type === 'economy-result') {
      ui.services.receive(msg);
      if (ui.menu === 'island') {
        if (msg.type === 'economy-result') ui.notice(msg.message, msg.ok ? 'success' : 'error');
        else ui.renderMenu();
      }
    } else if (msg.type === 'island-state') {
      ui.venues.state = msg;
      if (ui.menu === 'island') ui.renderMenu();
    } else if (msg.type === 'island-group') {
      ui.meetupGroup = msg.group;
      ui.updateChatChannel();
      ui.notice(msg.group ? 'Joined ' + msg.group.name + ' · chat with Y or hold V for voice.' : 'Returned to proximity chat.');
    } else if (msg.type === 'tournament-state' || msg.type === 'tournament-match') {
      tournament.receive(msg);
      if (ui.menu === 'island' && ui.venues.site === ARENA.id) ui.renderMenu();
    }
    else if (msg.type === 'house-requests') ui.setHouseRequests(msg.requests);
    else if (msg.type === 'town-dialog') ui.showTownDialog(msg);
    else if (msg.type === 'quest-journal') {
      phoneQuests.setJournal(msg);
      ui.setMemeCoins(msg.coins);
    }
    else if (msg.type === 'pong') ping = Math.round(Date.now() - msg.time);
    else if (msg.type === 'contract-state') {
      ui.contracts = msg.entries;
      if (ui.menu === 'contracts') ui.renderMenu();
    } else if (msg.type === 'weapon-inspection') ui.showWeaponInspection(msg);
    else if (msg.type === 'notice') {
      if (!myId) rejection = msg.text;
      ui.notice(msg.text, msg.tone);
    } else if (msg.type === 'chat') ui.chat(msg);
    else if (msg.type === 'shot') {
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(msg.from.x, msg.from.y, msg.from.z),
          new THREE.Vector3(msg.to.x, msg.to.y, msg.to.z),
        ]),
        new THREE.LineBasicMaterial({ color: '#eedca2', transparent: true, opacity: 0.7 }),
      );
      scene.add(line);
      shotLines.push({ object: line, until: performance.now() + 75 });
      if (msg.shooter === myId) {
        recoil = 1;
        if (msg.hit) {
          ui.el('hitmarker').hidden = false;
          setTimeout(() => {
            ui.el('hitmarker').hidden = true;
          }, 130);
        }
      }
      if (me) audio.shot(msg.weapon, msg.shooter === myId ? 1 : audio.distanceGain(msg.from, me));
    } else if (msg.type === 'sound' && me) audio.effect(msg.sound, audio.distanceGain(msg.position, me));
    else if (msg.type === 'progress') {
      progressEnd = msg.end;
      progressStart = serverNow();
      ui.el('progress').querySelector('span')!.textContent = msg.label;
    }
  });
  ws.addEventListener('close', (event) => {
    if (socket !== ws) return;
    releaseControls();
    voice.disconnect();
    const retryable = [1001, 1005, 1006, 1011, 1012, 1013].includes(event.code) ||
      ['Heartbeat timed out', 'Join timed out'].includes(event.reason) ||
      (retry && rejection.startsWith('This identity is already connected.'));
    if (ws !== intentionallyClosed && (welcomed || retry) && retryable) {
      if (!recovering) ui.notice('Connection interrupted. Reconnecting…');
      recovering = true;
      pending = [];
      sessionRetry.schedule(() => {
        if (socket === ws && recovering && ws !== intentionallyClosed) connect(name, password, account, true);
      });
      return;
    }
    recovering = false;
    sessionRetry.reset();
    if (event.reason === 'Session ended' || event.reason === 'Account session changed' || rejection.startsWith('Your account session expired.')) {
      accountToken = undefined;
      accountSession.set();
    }
    tournament.receive({ type: 'tournament-state', phase: 'idle' });
    roomTour.reset();
    fieldBook.reset();
    ui.venues.reset();
    exhibits.resetSession();
    showcaseTerminals.reset();
    ui.meetupGroup = null;
    ui.disconnected(
      rejection ||
        (event.code === 1008
          ? `Connection closed: ${event.reason || 'check your identity or server rules'}.`
          : 'Disconnected. Your inventory and belongings are saved. Enter the district to reconnect.'),
    );
    state = undefined;
    me = undefined;
    phone.reset();
    roadside.update();
    phoneQuests.setJournal();
    ui.setMemeCoins(0);
    theater.reset();
    mission.reset();
    airTravel.reset();
    shuttle.reset();
    driven = undefined;
    districtVehicles.prune(new Set());
    districtVehicles.showControls(false);
    ui.setHouseRequests([]);
    if (localAvatar) disposeObject(localAvatar.root);
    localAvatar = undefined;
    houseOnEntry = undefined;
    arrived = false;
    arrivalStart = undefined;
    document.body.classList.remove('arriving');
    pending = [];
    for (const a of avatars.values()) disposeObject(a.root);
    avatars.clear();
    for (const e of entityVisuals.values()) disposeObject(e);
    entityVisuals.clear();
    beam.visible = false;
  });
  ws.addEventListener('error', () => {
    rejection ||= 'Could not reach the server. Check the address and try again.';
  });
}

function heartbeat(): void {
  if (myId) send({ type: 'ping', time: Date.now(), background: document.hidden });
}
window.setInterval(heartbeat, 5000);
// The server stops movement if it hasn't heard from this tab in 500 ms.
// Keep the current walking or driving controls fresh even if drawing a frame takes longer.
window.setInterval(() => {
  const now = performance.now();
  if (!me || !ui.playing || recovering || document.hidden || (!driven && !controlsActive()) ||
      mission.overridesMovement || tournament.playing ||
      socket?.readyState !== WebSocket.OPEN || now - lastInputTime < 150) return;
  send({ type: 'input', input: makeInput() });
  lastInputTime = now;
}, 120);
function entityBox(e: Entity): Box {
  const [w, h, d] = entitySize(e.kind),
    m = new THREE.Matrix4().makeRotationFromQuaternion(
      new THREE.Quaternion(e.q.x, e.q.y, e.q.z, e.q.w),
    ).elements;
  return {
    x: e.x,
    y: e.y,
    z: e.z,
    w: Math.abs(m[0]) * w + Math.abs(m[4]) * h + Math.abs(m[8]) * d,
    h: Math.abs(m[1]) * w + Math.abs(m[5]) * h + Math.abs(m[9]) * d,
    d: Math.abs(m[2]) * w + Math.abs(m[6]) * h + Math.abs(m[10]) * d,
  };
}
const streets = new StreetColliders(VIBE_BLOCKS);
let indexedLayout = studioDecor.colliders;
let interiors = new StreetColliders([...city.homes.colliders, ...indexedLayout]);
function roomColliders(position: Pick<Vec3, 'x' | 'z'>): readonly Box[] {
  if (indexedLayout !== studioDecor.colliders) {
    indexedLayout = studioDecor.colliders;
    interiors = new StreetColliders([...city.homes.colliders, ...indexedLayout]);
  }
  return interiors.around(position);
}
function colliders(position?: Pick<Vec3, 'x' | 'z'>): Box[] {
  return [
    ...(position ? streets.around(position) : VIBE_BLOCKS),
    ...(position ? roomColliders(position) : [...city.homes.colliders, ...studioDecor.colliders]),
    ...(state?.doors.filter((d) => !d.open).map(doorBox) ?? []),
    ...(me && state ? houseEntryBarriers(me, predicted, state.doors, serverNow()) : []),
    ...(state?.entities.filter((e) => !(e.fading && e.fadeUntil > serverNow())).map(entityBox) ?? []),
  ];
}
function receiveState(snapshot: Snapshot): void {
  const self = snapshot.players.find((p) => p.id === myId);
  if (!self) return;
  const p: Player = ui.isAdmin ? { ...self, admin: true } : self;
  const first = !me;
  if (first) {
    yaw = p.yaw;
    pitch = p.pitch;
    airTravel.enable(!!snapshot.districtClock);
  }
  state = snapshot;
  me = p;
  if (first && snapshot.districtClock && ui.menu === 'pause') fieldBook.welcomeResident(p.id, () => ui.close());
  mission.receive(snapshot.expedition, p);
  theater.setAdmin(Boolean(p.admin));
  theater.setNearby(insideTheater(p) && !mission.overridesMovement);
  const wasRiding = shuttle.riding;
  shuttle.receive(snapshot.launchPads ?? [], snapshot.shuttles ?? [], p);
  voice.updateWorld(p, snapshot.players);
  clockOffset = snapshot.time - Date.now() + ping / 2;
  pending = pending.filter((i) => i.seq > p.seq);
  const previousPrediction = predicted, previousVehicle = driven;
  predicted = { x: p.x, y: p.y, z: p.z, vy: p.vy, vx: p.vx, vz: p.vz, grounded: p.grounded, crouch: p.crouch };
  driven = p.vehicle ? { ...p.vehicle } : undefined;
  districtVehicles.prune(new Set(snapshot.players.map((player) => player.id)));
  if (shuttle.riding !== wasRiding) pending = [];
  if (pending.length && !p.deadUntil && !p.arrestedUntil && !shuttle.riding && !mission.overridesMovement && !tournament.playing) {
    let cell = streets.around(predicted);
    let boxes = colliders(predicted);
    for (const input of pending) {
      const next = streets.around(predicted);
      if (next !== cell) { cell = next; boxes = colliders(predicted); }
      predictMovement(input, boxes);
    }
  }
  vehiclePose.reconcile(previousPrediction, previousVehicle, predicted, driven);
  if (
    first ||
    (!shuttle.riding && !wasRiding &&
      cameraPos.distanceTo(new THREE.Vector3(predicted.x, predicted.y + EYE_HEIGHT, predicted.z)) > 4)
  )
    cameraPos.set(predicted.x, predicted.y + (predicted.crouch ? 1.02 : EYE_HEIGHT), predicted.z);
  if (p.health < lastHealth && !first) {
    document.body.classList.add('hurt');
    setTimeout(() => document.body.classList.remove('hurt'), 240);
  }
  lastHealth = p.health;
  city.updateDoors(snapshot.doors);
  const ids = new Set(snapshot.entities.map((e) => e.id));
  for (const [id, visual] of entityVisuals)
    if (!ids.has(id)) {
      disposeObject(visual);
      entityVisuals.delete(id);
    }
  for (const e of snapshot.entities) {
    let visual = entityVisuals.get(e.id);
    if (!visual || visual.userData.color !== e.color) {
      if (visual) disposeObject(visual);
      visual = makeEntity(e);
      visual.position.set(e.x, e.y, e.z);
      visual.quaternion.set(e.q.x, e.q.y, e.q.z, e.q.w);
      entityVisuals.set(e.id, visual);
      scene.add(visual);
    }
    visual.visible = !(e.fading && e.fadeUntil > snapshot.time);
  }
  const playerIds = new Set(snapshot.players.map((p) => p.id));
  for (const [id, a] of avatars)
    if (!playerIds.has(id)) {
      disposeObject(a.root);
      avatars.delete(id);
    }
  for (const other of snapshot.players) {
    if (other.id === myId) continue;
    let a = avatars.get(other.id);
    if (!a || a.job !== other.job || a.wardrobe !== other.wardrobe) {
      if (a) disposeObject(a.root);
      a = makeAvatar(other);
      a.root.position.set(other.x, other.y, other.z);
      avatars.set(other.id, a);
      scene.add(a.root);
    }
    trackAvatarHeading(a, other.yaw);
  }
  if (first) ui.update(snapshot, p, ping);
}
function makeInput(): Input {
  const active = controlsActive() && !ui.menu && !ui.chatOpen && !shuttle.riding && me && !me.deadUntil;
  return {
    seq: ++seq,
    ...(active ? movementAxes(keys, Boolean(driven)) : { forward: 0, right: 0 }),
    yaw,
    pitch,
    jump: !!active && keys.has('Space'),
    sprint: !!active && (keys.has('ShiftLeft') || keys.has('ShiftRight')),
    crouch: !!active && (keys.has('ControlLeft') || keys.has('ControlRight')),
  };
}
function predictMovement(input: Input, boxes: Box[]): void {
  if (driven) {
    predicted.crouch = false;
    driveVehicle(predicted, driven, input, 1 / TICK_RATE, boxes);
  } else predicted.crouch = movePlayer(predicted, input, 1 / TICK_RATE, boxes, Boolean(state?.districtClock));
}
function useResidenceEntrance(id: string): void {
  if (!state || !me || me.deadUntil || driven || shuttle.riding) return;
  const door = residenceAtRing(predicted, state.doors);
  if (!door || door.id !== id) {
    ui.notice('Stand in the entrance ring to enter the house.');
    return;
  }
  if (!canEnterHouse(me, door, serverNow())) {
    ui.showHouse(id);
    return;
  }
  houseOnEntry = id;
  yaw = faceEntrance(predicted, door);
  pitch = -0.04;
  action('interact', id, 'open');
  if (ui.menu) ui.close();
  else if (!controlsActive()) lock();
  ui.notice('Walk forward through the front door.');
}
function aim(): AimTarget | undefined {
  if (tournament.playing) return;
  if (!state || !me || !arrived || me.deadUntil || driven || shuttle.riding || mission.overridesMovement || airTravel.blocksControls) return;
  const expeditionControl = mission.interaction();
  if (expeditionControl) return { kind: 'mission', id: 'mission-control', ...expeditionControl, hint: 'E  Use' };
  const entrance = residenceAtRing(predicted, state.doors);
  if (entrance) return {
    kind: 'entrance', id: entrance.id, title: entrance.name,
    detail: 'Residence entrance',
    hint: canEnterHouse(me, entrance, serverNow()) ? 'E  Enter house     C  Residence' : 'E  Residence options',
  };
  if (predicted.y >= SHOWCASE_ISLAND.y - 0.3) {
    const room = BRAND_ROOMS.find(project => atVenue(predicted, project, -0.16));
    if (room) {
      const obstacles = colliders(predicted);
      const view = camera.getWorldDirection(exhibitSight);
      const wall = exhibits.target(room, predicted, cameraPos, camera.position, view, obstacles);
      if (wall) return wall;
      const terminal = showcaseTerminals.target(predicted, cameraPos, view, 3.5, camera.position, obstacles);
      if (terminal) return terminal;
    }
  }
  const venue = islandTarget(predicted);
  if (venue) return venue;
  const bikes = BICYCLE_STANDS.find(({ x, z }) => Math.hypot(predicted.x - x, predicted.z - z) < 3.25);
  if (bikes && Math.abs(predicted.y) < 0.2) {
    return { kind: 'bike', id: bikes.id, title: bikes.name, detail: 'Shared bicycle', hint: 'E  Borrow' };
  }
  const origin = cameraPos,
    dir = direction(yaw, pitch),
    maxRange = ['physgun', 'toolgun'].includes(me.weapon) ? 12 : 3.4;
  let nearest = maxRange,
    target: AimTarget | undefined;
  const npc = townLife.target(predicted, dir, serverNow(), colliders(predicted));
  if (npc) return { kind: 'npc', id: npc.id, title: npc.name, detail: npc.role, hint: 'E  Talk' };
  for (const b of [...streets.around(origin), ...roomColliders(origin)]) {
    const t = rayBox(origin, dir, b, nearest);
    if (t !== null) nearest = t;
  }
  for (const d of state.doors) {
    const t = rayBox(origin, dir, doorBox(d), nearest);
    if (t === null) continue;
    nearest = t;
    const owner = d.ownerName ?? state.players.find((p) => p.id === d.owner)?.name;
    target = {
      kind: 'door',
      id: d.id,
      title: d.name,
      detail: d.public
        ? 'Shared entrance · open to everyone'
        : d.group
          ? 'Major landmark'
          : d.owner
            ? 'Occupied by ' + (owner ?? 'a district resident') + (d.locked ? ' · Locked' : '')
            : houseFor(d.id)
              ? 'Available to occupy · Entrance ring'
              : 'Entrance',
      hint: houseDoorGuidance(me, predicted, d, serverNow()) ?? ('E  ' + (d.open ? 'Close' : 'Open') + ' door     C  Options'),
    };
  }
  const device = aimedTownDevice(origin, dir, nearest);
  if (device) return { kind: 'media', id: device.id, title: device.name, detail: 'Web and video terminal', hint: 'E  Open browser' };
  if (insideTheater(predicted) && dir.z < -0.26)
    return { kind: 'theater', id: 'union-cinema', title: 'Union Cinema', detail: 'Live projection screen', hint: 'E  Watch or present' };
  for (const mainframe of VIBE_MAINFRAMES) {
    if (rayBox(origin, dir, mainframe.screen, nearest + 0.001) !== null) {
      const room = houseFor(mainframe.id)!;
      target = {
        kind: 'mainframe',
        id: room.id,
        title: room.name,
        detail: 'Room mainframe',
        hint: 'E  View room profile',
      };
      break;
    }
  }
  for (const e of state.entities) {
    if (e.fading && e.fadeUntil > serverNow()) continue;
    const t = rayBox(origin, dir, entityBox(e), nearest);
    if (t === null) continue;
    nearest = t;
    const owner = state.players.find((p) => p.id === e.owner)?.name ?? 'an offline resident';
    const title =
      PROPS.find((v) => v.id === e.kind)?.name ??
      {
        printer: 'Money printer',
        tipjar: 'Tip jar',
        microwave: 'Microwave',
        shipment: `${e.item ? WEAPONS[e.item].name : 'Weapon'} shipment`,
        money: `$${e.cash}`,
        food: 'Meal',
        weapon: e.item ? WEAPONS[e.item].name : 'Dropped firearm',
      }[e.kind as 'printer'];
    target = {
      kind: 'entity',
      id: e.id,
      title,
      detail:
        e.kind === 'tipjar'
          ? `Voluntary tips for ${owner}`
          : e.kind === 'weapon'
            ? `${e.loadedAmmo ?? 0} loaded · ${e.reserveAmmo ?? 0} reserve · E to pick up`
            : e.kind === 'printer'
              ? `$${e.cash} ready · ${owner}`
              : e.kind === 'shipment' || e.kind === 'microwave'
                ? `${e.stock} in stock · $${e.price} each · ${owner}`
                : `Owned by ${owner}${e.frozen ? ' · Frozen' : ''}`,
      hint:
        e.kind === 'tipjar'
          ? 'E  Leave a tip     C  Options'
          : e.kind === 'printer'
            ? 'E  Collect / confiscate     C  Options'
            : ['shipment', 'microwave', 'money', 'weapon'].includes(e.kind)
              ? 'E  Use / buy     C  Options'
              : me.weapon === 'physgun'
                ? 'Hold LMB  Grab     RMB  Freeze'
                : 'Equip Physics Gun to move · Q for tools',
    };
  }
  for (const p of state.players) {
    if (p.id === myId || p.deadUntil) continue;
    const t = rayBox(origin, dir, { x: p.x, y: p.y + 0.9, z: p.z, w: 0.65, h: 1.8, d: 0.65 }, nearest);
    if (t === null) continue;
    nearest = t;
    target = {
      kind: 'player',
      id: p.id,
      title: p.name,
      detail: `${p.jobTitle ? `${p.jobTitle} · ` : ''}${JOBS[p.job].name}${p.wantedUntil ? ` · WANTED: ${p.wantedReason}` : ''}`,
      hint: 'C  Resident actions     V  Voice     Y  Text',
    };
  }
  if (target) return target;
  const exit = residenceExitAt(predicted, state.doors);
  if (exit) return { kind: 'door', id: exit.id, title: exit.name, detail: 'Front door', hint: 'E  ' + (exit.open ? 'Close' : 'Open') + ' door' };
}
document.addEventListener('keydown', (event) => {
  if (fieldBook.isOpen || roomTour.active) return;
  if (event.defaultPrevented || event.isComposing) return;
  if (tournament.playing) {
    tournament.key(event, true);
    return;
  }
  if (event.code === 'Escape' && theater.isOpen) {
    theater.close();
    event.preventDefault();
    return;
  }
  if (mission.keydown(event)) return;
  if (event.code === 'Escape' && phone.isOpen) {
    event.preventDefault();
    phone.setOpen(false);
    return;
  }
  if (event.code === 'Escape' && airTravel.blocksControls) {
    event.preventDefault();
    airTravel.dismiss();
    return;
  }
  if (event.code === 'Escape' && shuttle.selectorOpen) {
    event.preventDefault();
    shuttle.dismiss();
    return;
  }
  if (event.code === 'Escape') {
    if (ui.chatOpen) {
      event.preventDefault();
      ui.closeChat();
    } else if (ui.menu) {
      event.preventDefault();
      ui.close();
    } else if (fallbackActive) ui.open('pause');
    return;
  }
  if (phone.isOpen || ['INPUT', 'TEXTAREA', 'SELECT'].includes((event.target as HTMLElement).tagName)) return;
  // A focused street control owns its native activation and tab navigation.
  if (!locked() && event.target instanceof Element && event.target.closest('#hud button') &&
      ['Enter', 'NumpadEnter', 'Space', 'Tab'].includes(event.code)) return;
  if (isRoadArrow(event.code)) {
    if (driven && controlsActive() && !(event.target as HTMLElement).isContentEditable
        && !event.altKey && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      keys.add(event.code);
    }
    return;
  }
  if (event.repeat) {
    // A held move key can outlive opening a menu, losing focus, or the arrival flight.
    if (controlsActive() && !ui.menu && !ui.chatOpen && movementKeys.has(event.code)) {
      event.preventDefault();
      keys.add(event.code);
    }
    return;
  }
  if (shuttle.selectorOpen) return;
  if (event.code === 'KeyK' && toggleDroneView()) {
    event.preventDefault();
    return;
  }
  if (airTravel.blocksControls) return;
  if (event.code === 'KeyJ' && ui.playing && arrived && !ui.chatOpen && !phone.isOpen && shuttle.activate()) {
    event.preventDefault();
    return;
  }
  if (ui.playing && !ui.menu && !ui.chatOpen && !shuttle.riding && event.code === 'KeyB') {
    event.preventDefault();
    thirdPerson = !thirdPerson;
    browserStorage.set('camera-view', thirdPerson ? 'third' : 'first');
    ui.onSettings();
    return;
  }
  if ((event.code === 'KeyE' || event.code === 'KeyC') && state && me && arrived && !me.deadUntil &&
      !driven && !shuttle.riding && !recovering && !cameraInputBlocked()) {
    const entrance = residenceAtRing(predicted, state.doors);
    if (entrance) {
      event.preventDefault();
      if (event.code === 'KeyC') ui.showHouse(entrance.id);
      else useResidenceEntrance(entrance.id);
      return;
    }
  }
  const menus: Record<string, string> = {
    F1: 'help',
    F2: 'fov',
    ...(ui.isAdmin ? { F3: 'admin' } : {}),
    KeyM: 'map',
    // An open dialog owns Tab even if a server update just replaced its focused control.
    ...(!ui.menu ? { Tab: 'players' } : {}),
    KeyC: 'context',
  };
  if (menus[event.code] && (ui.playing || event.code === 'F1')) {
    event.preventDefault();
    if (event.code === 'KeyM' && ui.menu === 'map') ui.close();
    else ui.open(menus[event.code]);
    return;
  }
  if (!ui.playing || !me || ui.menu) return;
  if (event.code === 'KeyY' || event.code === 'Enter') {
    event.preventDefault();
    ui.openChat();
    return;
  }
  if (!controlsActive()) return;
  if (['Space', 'ControlLeft', 'ControlRight'].includes(event.code)) event.preventDefault();
  keys.add(event.code);
  if (event.code === 'KeyV') {
    event.preventDefault();
    if (voice.status.microphone === 'ready') voice.setTalking(true);
    else {
      ui.open('settings');
      ui.notice('Enable your microphone, return to the streets, then hold V to talk.');
    }
  }
  if (driven) {
    if (event.code === 'KeyE' && roadVehicleKind(driven.car, driven.kind) === 'car' &&
        gasStationAt(predicted.x, predicted.z) && Math.abs(driven.speed) <= 0.65) {
      event.preventDefault();
      action('vehicle-pump');
    }
    if (event.code === 'KeyG' || event.code === 'KeyL') {
      event.preventDefault();
      action(event.code === 'KeyG' ? 'vehicle-exit' : 'vehicle-lights');
    }
    return;
  }
  if (/^Digit[1-9]$/.test(event.code)) {
    const w = me.weapons[Number(event.code.slice(-1)) - 1];
    if (w) action('equip', w);
  }
  if (event.code === 'KeyE') {
    if (predicted.grounded && !me.deadUntil && shuttle.board()) {
      event.preventDefault();
      return;
    }
    const t = aim();
    if (t?.kind === 'exhibit' || t?.kind === 'showcase-terminal') {
      event.preventDefault();
      if (!event.repeat) {
        if (t.kind === 'exhibit') exhibits.activate(t, false, event.shiftKey);
        else showcaseTerminals.activate(t, event.shiftKey);
      }
      return;
    }
    if (t?.kind === 'npc') action('town-talk', t.id);
    else if (t?.kind === 'bike') action('bike-rent', t.id);
    else if (t?.kind === 'mainframe') ui.showRoom(t.id);
    else if (t?.kind === 'mission') mission.interact();
    else if (t?.kind === 'theater') theater.open();
    else if (t?.kind === 'island') {
      ui.venues.site = t.id;
      ui.open('island');
      send({ type: 'economy', action: 'state' });
    }
    else if (t?.kind === 'media') {
      ui.media.title = t.title;
      ui.open('media');
    }
    else if (t?.kind === 'entity' && state?.entities.find((e) => e.id === t.id)?.kind === 'tipjar')
      ui.open('context', t);
    else if (t) action('interact', t.id);
  }
  if (event.code === 'KeyR') action(me.holding ? 'rotate' : 'reload');
  if (event.code === 'KeyF') action('fade');
  if (event.code === 'KeyZ') action('undo');
});
document.addEventListener('keyup', (event) => {
  if (tournament.key(event, false)) return;
  mission.keyup(event);
  keys.delete(event.code);
  if (event.code === 'KeyV') voice.setTalking(false);
});
document.addEventListener('mousemove', (event) => {
  if (!controlsActive() || ui.menu || ui.chatOpen) return;
  let dx = event.movementX;
  let dy = event.movementY;
  if (locked()) {
    if (captureAnchor) {
      // The capture click can be followed by one synthetic recenter event.
      const rebased = Math.hypot(event.clientX - captureAnchor.x, event.clientY - captureAnchor.y);
      captureAnchor = undefined;
      if (rebased > 2 && Math.hypot(dx, dy) > 96) return;
    }
  } else {
    if (!fallbackDrag || !fallbackPointer) return;
    dx = event.clientX - fallbackPointer.x;
    dy = event.clientY - fallbackPointer.y;
    fallbackPointer = { x: event.clientX, y: event.clientY };
  }
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return;
  const sensitivity = 0.002 * ui.settings.sensitivity;
  yaw = (yaw - dx * sensitivity) % (Math.PI * 2);
  pitch = THREE.MathUtils.clamp(pitch - dy * sensitivity, -1.48, 1.48);
});
document.addEventListener('pointerlockchange', () => {
  if (locked()) {
    // A request made while resuming can resolve after a menu has already opened.
    if (!ui.playing || recovering || cameraInputBlocked()) {
      document.exitPointerLock();
      return;
    }
    fallbackActive = fallbackDrag = false;
    resumePointerCapture = false;
    fallbackPointer = undefined;
  } else {
    captureAnchor = undefined;
    keys.clear();
    voice.setTalking(false);
    mouseDown = false;
    action('release');
    if (ui.playing && !cameraInputBlocked()) {
      fallbackActive = true;
      resumePointerCapture = true;
      if (document.hasFocus()) ui.el('phone-launcher').focus({ preventScroll: true });
    }
  }
});
document.addEventListener(
  'pointerdown',
  (event) => {
    if (event.button === 0 && !locked() && !cameraInputBlocked())
      captureAnchor = { x: event.clientX, y: event.clientY };
  },
  true,
);
renderer.domElement.addEventListener('click', () => {
  if (ui.playing && !cameraInputBlocked() && !locked() && (!fallbackActive || resumePointerCapture)) {
    resumePointerCapture = false;
    lock();
  }
});
document.addEventListener('mousedown', (event) => {
  if (!controlsActive() || !me || event.target !== renderer.domElement) return;
  if (fallbackActive && event.button === 2) {
    fallbackDrag = true;
    fallbackPointer = { x: event.clientX, y: event.clientY };
    return;
  }
  if (fallbackActive && event.button === 0 && event.altKey) {
    action('secondary');
    return;
  }
  if (event.button === 0) {
    const target = aim();
    if (target?.kind === 'exhibit' || target?.kind === 'showcase-terminal') {
      if (target.kind === 'exhibit') exhibits.activate(target, true, event.shiftKey);
      else showcaseTerminals.activate(target, event.shiftKey);
      return;
    }
    if (target?.kind === 'entrance') {
      useResidenceEntrance(target.id);
      return;
    }
    if (target?.kind === 'media') {
      ui.media.title = target.title;
      ui.open('media');
      return;
    }
    if (target?.kind === 'theater') {
      theater.open();
      return;
    }
    mouseDown = true;
    nextFire = performance.now() + WEAPONS[me.weapon].delay;
    action('primary');
  }
  if (event.button === 2) action('secondary');
});
document.addEventListener('mouseup', (event) => {
  if (event.button === 2) {
    fallbackDrag = false;
    fallbackPointer = undefined;
  }
  if (event.button === 0) {
    mouseDown = false;
    if (me?.weapon === 'physgun') action('release');
  }
});
document.addEventListener('contextmenu', (event) => {
  if (ui.playing) event.preventDefault();
});
document.addEventListener(
  'wheel',
  (event) => {
    if (!controlsActive() || !me) return;
    event.preventDefault();
    if (me.holding) action('distance', undefined, event.deltaY > 0 ? 0.5 : -0.5);
    else {
      const i = me.weapons.indexOf(me.weapon),
        next = (i + (event.deltaY > 0 ? 1 : -1) + me.weapons.length) % me.weapons.length;
      action('equip', me.weapons[next]);
    }
  },
  { passive: false },
);
window.addEventListener('blur', releaseControls);
window.addEventListener('online', () => sessionRetry.wake());
window.addEventListener('focus', () => sessionRetry.wake());
window.addEventListener('pagehide', () => {
  voice.disconnect();
  theater.reset();
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) sessionRetry.wake();
  heartbeat();
  renderBudget.resetSamples();
  renderScale.pause();
  if (document.hidden) releaseControls();
});
window.addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  airTravel.resize(innerWidth, innerHeight);
  resizeWorld();
  city.setQuality(renderBudget.detailedScene ? 'high' : 'low', ui.settings.quality === 'auto');
});
let graphicsPaused = false;
renderer.domElement.addEventListener('webglcontextlost', (event) => {
  event.preventDefault();
  graphicsPaused = true;
  ui.notice('Graphics paused. Your district session is still connected.');
  releaseControls();
});
renderer.domElement.addEventListener('webglcontextrestored', () => {
  graphicsPaused = false;
  renderBudget.resetSamples();
  renderScale.pause();
  resizeWorld();
  renderer.shadowMap.needsUpdate = true;
  ui.notice('Graphics restored.');
});

function updateThirdCamera(boxes: Box[]): void {
  viewDirection.set(0, 0, -1).applyQuaternion(playerRotation);
  viewFocus.copy(cameraPos).addScaledVector(viewDirection, 11);
  viewBoom.copy(viewDirection).multiplyScalar(-4.1);
  viewBoom.x += Math.cos(yaw) * 0.66;
  viewBoom.z -= Math.sin(yaw) * 0.66;
  viewBoom.y += 0.62;
  let distance = viewBoom.length();
  viewBoom.normalize();
  if (viewBoom.y < 0) distance = Math.min(distance, (cameraPos.y - 0.16) / -viewBoom.y);
  for (const b of boxes) {
    const hit = rayBox(cameraPos, viewBoom, b, distance);
    if (hit !== null) distance = Math.min(distance, Math.max(0.04, hit - 0.18));
  }
  thirdView.copy(cameraPos).addScaledVector(viewBoom, distance);
  camera.position.copy(thirdView);
  camera.lookAt(viewFocus);
}

function updateDrivingCamera(boxes: Box[], heading: number, bicycle: boolean): void {
  viewDirection.set(Math.sin(heading), 0, Math.cos(heading));
  viewFocus.copy(cameraPos).addScaledVector(viewDirection, bicycle ? 1.9 : 5.4);
  viewBoom.copy(viewDirection).multiplyScalar(bicycle ? -3.25 : -5.2);
  if (bicycle) {
    viewFocus.y -= 0.28;
    viewBoom.x -= Math.cos(heading) * 1.32;
    viewBoom.z += Math.sin(heading) * 1.32;
  }
  viewBoom.y = bicycle ? 0.8 : 1.1;
  let distance = viewBoom.length();
  viewBoom.normalize();
  for (const box of boxes) {
    // Only nearby boxes can shorten a chase camera this close to its target.
    if (Math.abs(box.x - cameraPos.x) > box.w / 2 + distance ||
        Math.abs(box.z - cameraPos.z) > box.d / 2 + distance) continue;
    const hit = rayBox(cameraPos, viewBoom, box, distance);
    if (hit !== null) distance = Math.min(distance, Math.max(0.14, hit - 0.2));
  }
  thirdView.copy(cameraPos).addScaledVector(viewBoom, distance);
  camera.position.copy(thirdView);
  camera.lookAt(viewFocus);
}

function applyEmote(avatar: Avatar, player: Player): void {
  if (player.arenaPose) {
    avatar.leftArm.rotation.x = -1.12;
    avatar.rightArm.rotation.x = player.arenaPose === 1 ? -1.59 : -1.12;
    avatar.leftForearm.rotation.x = -1.29;
    avatar.rightForearm.rotation.x = player.arenaPose === 1 ? -0.10 : -1.34;
    return;
  }
  if (!player.emote || player.emote.end < serverNow()) return;
  const time = (serverNow() - player.emote.start) / 1000;
  const up = THREE.MathUtils.smoothstep(time, 0, 0.19);
  avatar.rightArm.rotation.x = THREE.MathUtils.lerp(avatar.rightArm.rotation.x, -2.12, up);
  avatar.rightForearm.rotation.x = player.emote.name === 'salute' ? -0.72 : -0.33;
  if (player.emote.name === 'cheer') {
    avatar.leftArm.rotation.x = -2.32;
    avatar.rightArm.rotation.x = -2.32 + Math.sin(time * 12) * 0.16;
  } else if (player.emote.name === 'wave') avatar.rightArm.rotation.z = 0.29 + Math.sin(time * 13) * 0.28;
}

function flyover(): void {
  const progress = reducedMotion.matches ? 0 : (elapsed / 48) % 1;
  flight.getPointAt(progress, flightPosition);
  flight.getPointAt((progress + 0.09) % 1, flightLook);
  camera.position.copy(flightPosition);
  camera.lookAt(flightLook.x * 0.25, 3, flightLook.z * 0.24);
}

const frameTarget = new THREE.Vector3();
const entityTurn = new THREE.Quaternion();
const voiceUp = new THREE.Vector3();
let localWalkId = '', localWalk = walkStyle('');
function frame(now: number): void {
  requestAnimationFrame(frame);
  if (document.hidden || graphicsPaused) { lastFrame = now; accumulator = 0; return; }
  const frameSeconds = (now - lastFrame) / 1000;
  let resized = false;
  if (ui.settings.quality === 'low') {
    if (me && ui.playing && arrived && !recovering && !ui.menu) resized = renderScale.sample(frameSeconds * 1000);
    else renderScale.pause();
  } else if (ui.menu !== 'map') resized = renderBudget.sample(frameSeconds);
  if (resized) {
    resizeWorld();
    city.setQuality(renderBudget.detailedScene ? 'high' : 'low', ui.settings.quality === 'auto');
  }
  const dt = THREE.MathUtils.clamp(frameSeconds, 0, 0.1);
  lastFrame = now;
  elapsed += dt;
  accumulator = Math.min(accumulator + dt, 0.12);
  hudTimer += dt;
  if (me && state && ui.playing && !recovering) {
    const boxes = colliders(predicted);
    const beforeX = predicted.x;
    const beforeZ = predicted.z;
    while (accumulator >= 1 / TICK_RATE) {
      accumulator -= 1 / TICK_RATE;
      if (mission.overridesMovement || tournament.playing) continue;
      const input = makeInput();
      send({ type: 'input', input });
      lastInputTime = now;
      if (driven) vehiclePose.beforeStep(predicted, driven);
      if (!me.deadUntil && !me.arrestedUntil && !shuttle.riding) predictMovement(input, boxes);
      pending.push(input);
      if (pending.length > 90) pending.shift();
    }
    if (mouseDown && WEAPONS[me.weapon].damage && now >= nextFire) {
      action('primary');
      nextFire = now + WEAPONS[me.weapon].delay;
    }
    const travel = Math.hypot(predicted.x - beforeX, predicted.z - beforeZ);
    if (localWalkId !== me.id) { localWalkId = me.id; localWalk = walkStyle(me.id); stepTimer = 0; }
    if (!driven && !shuttle.riding && controlsActive() && !ui.menu && predicted.grounded) {
      stepTimer += travel * cyclePerMetre(Math.hypot(predicted.vx ?? 0, predicted.vz ?? 0), Number(predicted.crouch), localWalk);
    }
    if (stepTimer >= Math.PI) {
      audio.footstep();
      stepTimer %= Math.PI;
    }
    const moving =
      !driven &&
      !shuttle.riding &&
      controlsActive() &&
      !ui.menu &&
      predicted.grounded &&
      (keys.has('KeyW') || keys.has('KeyS') || keys.has('KeyA') || keys.has('KeyD'));
    const worldTime = serverNow();
    const rider = shuttle.riderPosition(me, worldTime);
    const ridePose = driven ? vehiclePose.at(predicted, driven, accumulator * TICK_RATE, dt) : undefined;
    const roadModel = districtVehicles.update(me.id, ridePose ?? predicted, driven, dt, ridePose?.heading);
    const anchor = roadModel?.position ?? rider ?? predicted;
    const bicycle = !!driven && roadVehicleKind(driven.car, driven.kind) === 'bike';
    const bob = moving && !reducedMotion.matches ? Math.sin(stepTimer) ** 2 * 0.023 : 0;
    const targetCamera = frameTarget.set(anchor.x, anchor.y + (bicycle ? 1.13 : predicted.crouch ? 1.02 : EYE_HEIGHT) + bob, anchor.z);
    if (rider || ridePose) cameraPos.copy(targetCamera);
    else cameraPos.lerp(targetCamera, 1 - Math.exp(-25 * dt));
    playerRotation.setFromEuler(playerEuler.set(pitch, yaw, 0, 'YXZ'));
    if (arrived) {
      if (driven && ridePose) {
        const heading = bicycle ? ridePose.heading : districtVehicles.cameraHeading(driven, ridePose.heading, dt);
        updateDrivingCamera(boxes, heading, bicycle);
      }
      else if (thirdPerson) updateThirdCamera(boxes);
      else {
        camera.position.copy(cameraPos);
        camera.quaternion.copy(playerRotation);
      }
    } else if (arrivalStart !== undefined) {
      const progress = THREE.MathUtils.smootherstep(now - arrivalStart, 0, 1550);
      camera.position.lerpVectors(arrivalFrom, cameraPos, progress);
      camera.quaternion.slerpQuaternions(arrivalRotation, playerRotation, progress);
      if (progress === 1) {
        arrived = true;
        document.body.classList.remove('arriving');
      }
    } else flyover();
    for (const e of state.entities) {
      const visual = entityVisuals.get(e.id);
      if (visual) {
        visual.position.lerp(frameTarget.set(e.x, e.y, e.z), 1 - Math.exp(-18 * dt));
        visual.quaternion.slerp(entityTurn.set(e.q.x, e.q.y, e.q.z, e.q.w), 1 - Math.exp(-18 * dt));
      }
    }
    for (const other of state.players) {
      const a = avatars.get(other.id);
      const self = other.id === myId;
      if (!self) districtVehicles.update(other.id, other, other.vehicle, dt);
      if (a && other.vehicle) {
        a.root.visible = false;
        a.root.position.set(other.x, other.y, other.z);
        a.last.copy(a.root.position);
      } else if (a) {
        a.root.visible = true;
        updateAvatar(a, other, dt, cameraPos, worldTime, colliders, shuttle.riderPosition(other, worldTime));
        applyEmote(a, other);
        updateHumanAvatar(a, other, worldTime);
      }
    }
    if ((thirdPerson || tournament.playing) && arrived && !me.deadUntil && !driven) {
      const local = { ...me, ...predicted, yaw: tournament.playing ? me.yaw : yaw, pitch };
      if (!localAvatar || localAvatar.wardrobe !== local.wardrobe) {
        if (localAvatar) disposeObject(localAvatar.root);
        localAvatar = makeAvatar(local);
        scene.add(localAvatar.root);
      }
      localAvatar.root.visible = true;
      updateAvatar(localAvatar, local, dt, cameraPos, worldTime, colliders, shuttle.riderPosition(me, worldTime));
      applyEmote(localAvatar, local);
      updateHumanAvatar(localAvatar, local, worldTime);
      localAvatar.label.visible = false;
    } else if (localAvatar) localAvatar.root.visible = false;
    if (hudTimer > 0.1) {
      hudTimer = 0;
      ui.update(
        { ...state, time: serverNow() },
        { ...me, x: predicted.x, y: predicted.y, z: predicted.z, yaw },
        ping,
        driven?.heading,
      );
      districtVehicles.showControls(!!driven && controlsActive() && !ui.menu && !ui.chatOpen);
      phoneQuests.update(serverNow());
      roadside.update(predicted, driven, Boolean(ui.menu || ui.chatOpen || phone.isOpen));
      shuttle.updateHud(!driven && !me.deadUntil ? predicted : undefined,
        arrived && !airTravel.blocksControls && !shuttle.selectorOpen && !phone.isOpen &&
        !ui.chatOpen && (!ui.menu || ui.menu === 'pause'));
      ui.target(aim());
      const house = HOUSES.find((candidate) => onHouseRing(predicted, candidate));
      if (!house) {
        // Crossing the ring on the way out should never interrupt a resident's walk.
        const leaving = residenceExitAt(predicted, state.doors);
        if (leaving) houseOnEntry = leaving.id;
        else if (houseOnEntry && !onHouseRing(predicted, houseFor(houseOnEntry)!, 2.2)) houseOnEntry = undefined;
      }
      else if (arrived && !driven && !roomTour.active && !shuttle.riding && !phone.isOpen && !airTravel.blocksControls && !ui.menu && !ui.chatOpen && houseOnEntry !== house.id) {
        houseOnEntry = house.id;
        ui.showHouse(house.id);
      }
      voice.updateListener(
        cameraPos,
        direction(yaw, pitch),
        voiceUp.set(0, 1, 0).applyQuaternion(camera.quaternion),
      );
    }
    ui.el('progress').hidden = progressEnd <= serverNow();
    if (progressEnd > serverNow())
      (ui.el('progress').querySelector('progress') as HTMLProgressElement).value =
        (serverNow() - progressStart) / (progressEnd - progressStart);
    if (now - connectedAt > 1000 && now - lastInputTime > 1000) keys.clear();
  } else {
    accumulator = 0;
    // Hold the last playable view through reconnect and the gap before the first
    // replacement snapshot. The attract camera is only for the entry screen.
    if (!ui.playing || !arrived && !recovering) flyover();
  }
  for (let i = shotLines.length - 1; i >= 0; i--)
    if (shotLines[i].until <= now) {
      const { object } = shotLines.splice(i, 1)[0];
      object.geometry.dispose();
      (object.material as THREE.Material).dispose();
      object.removeFromParent();
    }
  const droneAvailable = canUseDroneView();
  ui.setDroneAvailable(droneAvailable);
  if (!droneAvailable && airTravel.blocksControls) airTravel.dismiss();
  if (ui.menu === 'map' && !mission.overridesMovement) return;
  const worldNow = serverNow();
  mission.update(worldNow);
  const expeditionView = state?.expedition;
  city.billboards.update(worldNow);
  city.setDaylight(expeditionView?.mode === 'space' ? 0.75 : state?.districtClock ? districtPhase(state.districtClock, worldNow) : 0.40);
  const airCamera = airTravel.update(worldNow);
  const missionFrame = expedition.update(expeditionView, me?.id, worldNow, camera);
  document.body.classList.toggle('expedition-in-progress', Boolean(missionFrame));
  const view = missionFrame?.camera ?? airCamera ?? roomTour.view(camera.aspect) ?? (tournament.playing ? arenaCamera : camera);
  const renderWorld = missionFrame?.scene ?? scene;
  document.body.classList.toggle('air-world-camera', !!airCamera);
  townLife.update(worldNow, view.position, view);
  city.events.update(worldNow, view.position);
  ui.venues.update(serverNow(), view.position);
  shuttle.updateVisuals(worldNow, dt, view.position);
  city.update(elapsed, dt, view.position);
  renderer.info.reset();
  if (renderer.shadowMap.enabled && now - lastShadowFrame >= 1000 / 30) {
    renderer.shadowMap.needsUpdate = true;
    lastShadowFrame = now;
  }
  renderer.autoClear = true;
  const fog = scene.fog;
  if ((airCamera || missionFrame) && renderWorld === scene && fog instanceof THREE.FogExp2) {
    const density = fog.density;
    fog.density = airCamera ? 0.5 / airCamera.far : 0.00115;
    renderer.render(renderWorld, view);
    fog.density = density;
  } else renderer.render(renderWorld, view);
}
requestAnimationFrame(frame);

// Read-only, development-only telemetry for reproducible browser QA. No game authority lives here.
if (import.meta.env.DEV)
  Object.defineProperty(window, '__VIBE_TRIBE_DEBUG__', {
    get: () => ({
      me,
      state,
      predicted: { ...predicted },
      drawCalls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      drawingBuffer: [renderer.domElement.width, renderer.domElement.height],
      graphicsMode: ui.settings.quality,
      locked: locked(),
      menu: ui.menu,
      entities: entityVisuals.size,
      avatars: avatars.size,
    }),
  });
