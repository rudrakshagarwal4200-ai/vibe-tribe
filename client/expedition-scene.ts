import * as THREE from 'three';
import {
  EXPEDITION_SEATS,
  EXPEDITION_TRAVEL,
  type ExpeditionVessel,
  type ExpeditionView,
} from '../shared/expedition.ts';
import { ExpeditionOcean, oceanSurface } from './expedition-ocean.ts';
import { AscentAir, OrbitalEnvironment, orbitCamera, spaceLaunchProfile } from './expedition-orbit.ts';
import { ExpeditionGrounds } from './mission-grounds.ts';
import { DISTRICT_CLOUD_BANK } from './sky-district.ts';

const TAU = Math.PI * 2;
const clamp = (value: number) => Math.max(0, Math.min(1, value));
const smooth = (a: number, b: number, p: number) => THREE.MathUtils.smoothstep(p, a, b);
const mix = (a: number, b: number, p: number) => THREE.MathUtils.lerp(a, b, p);
const vector = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function model(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  material: THREE.Material,
  at = vector(0, 0, 0),
): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.copy(at);
  parent.add(mesh);
  return mesh;
}

function craft(submarine: boolean): THREE.Group {
  const root = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({
    color: submarine ? '#c98937' : '#6f847e',
    metalness: submarine ? 0.23 : 0.46,
    roughness: 0.43,
  });
  const alloy = new THREE.MeshStandardMaterial({ color: '#253e44', metalness: 0.54, roughness: 0.62 });
  const accent = new THREE.MeshStandardMaterial({
    color: submarine ? '#d89539' : '#93594c',
    metalness: 0.25,
    roughness: 0.58,
  });
  const cabin = new THREE.MeshStandardMaterial({
    color: '#224851',
    emissive: '#446e84',
    emissiveIntensity: 0.3,
    roughness: 0.22,
    metalness: 0.4,
  });
  const lights = new THREE.MeshBasicMaterial({ color: '#86e7ed' });
  const hull = model(root, new THREE.CapsuleGeometry(2.4, 10.6, 7, 16), steel);
  hull.rotation.x = Math.PI / 2;
  const flank = model(root, new THREE.SphereGeometry(1, 16, 10), alloy, vector(0, 0, 1.6));
  flank.scale.set(2.55, 1.75, 5.8);
  const watch = model(root, new THREE.SphereGeometry(1.0, 16, 10), cabin, vector(0, 0.65, -5.4));
  watch.scale.set(1.76, 1.14, 1.73);
  model(root, new THREE.BoxGeometry(1.25, submarine ? 1.32 : 0.48, 3.05), accent, vector(0, 2.0, -0.7));
  for (const side of [-1, 1]) {
    const pod = model(
      root,
      new THREE.CapsuleGeometry(submarine ? 0.5 : 0.84, 5.5, 5, 10),
      accent,
      vector(side * 2.55, -0.28, 2.35),
    );
    pod.rotation.x = Math.PI / 2;
    model(
      root,
      new THREE.BoxGeometry(submarine ? 1.31 : 4.1, 0.28, submarine ? 2.2 : 3.42),
      alloy,
      vector(side * (submarine ? 2.3 : 3.75), -0.14, 3.3),
    );
    model(root, new THREE.SphereGeometry(0.24, 8, 5), lights, vector(side * 1.79, -0.21, -6.31));
    for (let i = 0; i < 7; i++) {
      const window = model(
        root,
        new THREE.CylinderGeometry(0.28, 0.28, 0.16, 10),
        cabin,
        vector(side * 2.45, 0.37, i * 0.99 - 2.5),
      );
      window.rotation.z = Math.PI / 2;
    }
  }
  for (const side of [-1, 1]) {
    const x = side * (submarine ? 2.2 : 2.45);
    const nozzle = model(
      root,
      new THREE.CylinderGeometry(0.74, 0.6, 1.12, 20, 1, true),
      alloy,
      vector(x, -0.25, 5.7),
    );
    nozzle.rotation.x = Math.PI / 2;
    const rim = model(root, new THREE.TorusGeometry(0.63, 0.066, 8, 20), accent, vector(x, -0.25, 6.26));
    rim.rotation.z = Math.PI / 2;
    model(root, new THREE.CircleGeometry(0.47, 16), lights, vector(x, -0.25, 5.97));
  }
  if (submarine) {
    const lamp = new THREE.SpotLight('#d3f5db', 125, 85, 0.47, 0.72, 1.25);
    lamp.position.set(0, -0.42, -6.44);
    lamp.target.position.set(0, -7.9, -35);
    root.add(lamp, lamp.target);
  }
  return root;
}

export interface ExpeditionFrame {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
}

export class ExpeditionScene {
  private readonly camera = new THREE.PerspectiveCamera(64, 1, 0.2, 15000);
  private readonly space = new THREE.Scene();
  private readonly cabin = new THREE.Scene();
  private readonly seatedModels: THREE.InstancedMesh;
  private readonly hull = craft(false);
  private readonly sub = craft(true);
  private readonly clock = { value: 0 };
  private readonly waves = oceanSurface(this.clock);
  private readonly water: THREE.Mesh;
  private readonly grounds: ExpeditionGrounds;
  private readonly orbit = new OrbitalEnvironment();
  private readonly air: AscentAir;
  private readonly cloudBank?: THREE.Object3D;
  private ocean?: ExpeditionOcean;
  private readonly look = new THREE.Vector3();
  private readonly cameraFrom = new THREE.Vector3();
  private readonly cinematicFrom = new THREE.Vector3();
  private readonly districtInOrbit = new THREE.Vector3();
  private readonly orbitEye = new THREE.Vector3();
  private readonly orbitFocus = new THREE.Vector3();
  private readonly seatPlacement = new THREE.Matrix4();
  private readonly vesselPosition = new THREE.Vector3();
  private vesselHeading = 0;
  private visibleVessel?: THREE.Group;
  private startedAt?: number;
  private lastUpdate?: number;
  private dt = 0;
  private lastPhaseKey = '';

  constructor(private readonly town: THREE.Scene) {
    this.grounds = new ExpeditionGrounds(town);
    this.air = new AscentAir(town);
    this.cloudBank = town.getObjectByName(DISTRICT_CLOUD_BANK);
    this.water = model(
      town,
      new THREE.PlaneGeometry(8900, 8900).rotateX(-Math.PI / 2),
      this.waves,
      vector(0, -325, 0),
    );
    this.water.visible = false;
    this.space.background = new THREE.Color('#050914');
    this.space.add(new THREE.HemisphereLight('#d0e3fa', '#494960', 1.58), this.hull);
    const sun = new THREE.DirectionalLight('#ffdfb4', 2.7);
    sun.position.set(65, 50, -780);
    this.space.add(sun);

    this.cabin.background = new THREE.Color('#172d31');
    this.cabin.add(new THREE.HemisphereLight('#b1d8d0', '#5b5046', 2.45));
    const lining = new THREE.MeshStandardMaterial({
      color: '#456265',
      roughness: 0.81,
      side: THREE.BackSide,
    });
    const tube = model(
      this.cabin,
      new THREE.CylinderGeometry(3.3, 3.3, 16.9, 22, 1, true),
      lining,
      vector(0, 1.15, 0),
    );
    tube.rotation.x = Math.PI / 2;
    const carpet = new THREE.MeshStandardMaterial({ color: '#493c2e', roughness: 0.97 });
    model(this.cabin, new THREE.BoxGeometry(6.1, 0.09, 16.9), carpet, vector(0, -0.05, 0));
    const bulkhead = new THREE.MeshStandardMaterial({ color: '#7a8984', roughness: 0.75 });
    for (const z of [-8.4, 8.4])
      model(this.cabin, new THREE.BoxGeometry(5.8, 4.2, 0.17), bulkhead, vector(0, 1.5, z));
    const instrument = new THREE.MeshBasicMaterial({ color: '#89e0d6' });
    model(this.cabin, new THREE.BoxGeometry(2.9, 0.83, 0.53), bulkhead, vector(0, 0.57, 7.03));
    model(this.cabin, new THREE.BoxGeometry(2.6, 0.28, 0.064), instrument, vector(0, 1.08, 6.74));
    for (const side of [-1, 1])
      model(this.cabin, new THREE.BoxGeometry(0.11, 0.08, 15.8), instrument, vector(side * 2.0, 2.75, 0));
    const seatMaterial = new THREE.MeshStandardMaterial({ color: '#8f7257', roughness: 0.83 });
    const seatBases = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.6, 0.41, 0.58),
      seatMaterial,
      EXPEDITION_SEATS.length,
    );
    const seatBacks = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.63, 0.63, 0.095),
      seatMaterial,
      EXPEDITION_SEATS.length,
    );
    const pose = new THREE.Matrix4();
    EXPEDITION_SEATS.forEach((seat, index) => {
      seatBases.setMatrixAt(index, pose.makeTranslation(seat.x, 0.32, seat.z));
      seatBacks.setMatrixAt(index, pose.makeTranslation(seat.x, 0.68, seat.z - 0.315));
    });
    this.seatedModels = new THREE.InstancedMesh(
      new THREE.CapsuleGeometry(0.21, 0.59, 3, 7),
      new THREE.MeshStandardMaterial({ color: '#c0ae92' }),
      EXPEDITION_SEATS.length,
    );
    this.seatedModels.count = 0;
    this.cabin.add(seatBases, seatBacks, this.seatedModels);
  }

  update(
    view: ExpeditionView | undefined,
    resident: string | undefined,
    time: number,
    regular: THREE.PerspectiveCamera,
  ): ExpeditionFrame | undefined {
    this.startedAt ??= time;
    this.dt = Math.max(0, Math.min(0.12, (time - (this.lastUpdate ?? time)) * 0.001));
    this.lastUpdate = time;
    const seconds = (time - this.startedAt) * 0.001;
    this.clock.value = seconds;
    const phase = view?.phase ?? 'docked';
    const departing = phase === 'departing';
    const returning = phase === 'returning';
    const transitioning = departing || returning;
    const space = (view?.destination ?? view?.mode) === 'space';
    const p =
      transitioning && view?.phaseEndsAt
        ? clamp((time - view.phaseStartedAt) / Math.max(1, view.phaseEndsAt - view.phaseStartedAt))
        : 1;
    const atSea = view?.mode === 'sea';
    const wet =
      !space && transitioning
        ? departing
          ? smooth(0.3, 0.89, p)
          : 1 - smooth(0.15, 0.76, p)
        : Number(atSea);
    const afloat =
      !space && transitioning
        ? departing
          ? smooth(0.7, 0.92, p)
          : 1 - smooth(0.06, 0.41, p)
        : Number(atSea);
    const launch = space && departing ? spaceLaunchProfile(p) : undefined;
    const shield = launch?.shield ?? (space ? (returning ? 1 - smooth(0.68, 0.93, p) : 1) : 0);
    const ignition = launch?.boosters ?? (space ? (returning ? 0.62 * (1 - smooth(0.58, 0.9, p)) : 0.24) : 0);
    const throttle = space
      ? 0.2 + ignition * 0.65
      : !transitioning
        ? atSea
          ? 0
          : 0.32
        : returning
          ? 0.9
          : 0.1 + 0.9 * (1 - smooth(0.21, 0.31, p) + smooth(0.69, 0.77, p) * (1 - smooth(0.87, 0.99, p)));
    this.water.visible = wet > 0.02;
    this.water.position.y = mix(-355, -9.3, wet);
    this.grounds.stage(seconds, Math.min(throttle, 1), afloat, shield, ignition, phase === 'sea-docked');
    this.air.hide();
    this.orbit.hide();
    if (this.cloudBank) {
      const cloudHeight = launch?.ascent ?? (space ? (returning ? 1 - smooth(0.38, 0.88, p) : 1) : 0);
      this.cloudBank.visible = cloudHeight < 0.94;
      this.cloudBank.position.y = -cloudHeight * 410;
    }
    if (!view) {
      this.visibleVessel = undefined;
      return;
    }
    if (this.camera.aspect !== regular.aspect) {
      this.camera.aspect = regular.aspect;
      this.camera.updateProjectionMatrix();
    }

    const key = [phase, view.phaseStartedAt].join(':');
    if (this.lastPhaseKey !== key) {
      this.lastPhaseKey = key;
      this.cinematicFrom.copy(regular.position);
    }
    const seated = view.crew.find((member) => member.id === resident);
    if (launch) {
      if (launch.handoff > 0 && seated) {
        const t = launch.handoff;
        return this.follow(
          false,
          {
            x: 0,
            y: mix(54, EXPEDITION_TRAVEL.space.y, t),
            z: mix(-42, 0, t),
            heading: 0,
            speed: 26 * (1 - t),
            verticalSpeed: 6 * (1 - t),
          },
          seconds,
        );
      }
      this.visibleVessel = undefined;
      return this.launchDistrict(p, seconds, launch, regular);
    }
    if (space && returning) {
      if (p < 0.28 && seated) return this.follow(false, view.vessel, seconds);
      this.visibleVessel = undefined;
      return this.returnDistrict(p, seconds, regular);
    }
    if (transitioning) {
      this.visibleVessel = undefined;
      return this.seaDistrict(p, returning, regular);
    }
    if (!seated) {
      this.visibleVessel = undefined;
      if (view.mode === 'space') {
        orbitCamera(1, this.districtInOrbit, this.orbitEye, this.orbitFocus);
        this.orbit.show(this.town, regular, seconds, 1, this.districtInOrbit);
      }
      return;
    }
    if (phase === 'sea-docked' || phase === 'docked') {
      this.visibleVessel = undefined;
      return this.cabinFrame(view, seated.seat, resident);
    }
    if (phase === 'exploring' || phase === 'submerging' || phase === 'surfacing')
      return this.follow(atSea, view.vessel, seconds);
  }

  private launchDistrict(
    p: number,
    time: number,
    launch: ReturnType<typeof spaceLaunchProfile>,
    regular: THREE.PerspectiveCamera,
  ): ExpeditionFrame {
    const under = smooth(0.22, 0.37, p);
    const enterOrbit = smooth(0.56, 0.68, p);
    orbitCamera(launch.flyby, this.districtInOrbit, this.orbitEye, this.orbitFocus);
    this.cameraFrom.set(
      mix(286, 236, under),
      mix(233, -82, under) - launch.ascent * 136,
      mix(474, 481, under),
    );
    this.cameraFrom.lerp(this.orbitEye, enterOrbit);
    this.look.set(0, 9 - 65 * launch.ascent, 0).lerp(this.orbitFocus, enterOrbit);
    this.districtCamera(regular, smooth(0, 0.1, p));
    this.air.stage(time, launch.ascent, launch.ascent, launch.wind);
    if (launch.orbit > 0)
      this.orbit.show(
        this.town,
        this.camera,
        time,
        launch.orbit,
        p >= 0.64 ? this.districtInOrbit : undefined,
      );
    return { scene: this.town, camera: this.camera };
  }

  private returnDistrict(p: number, time: number, regular: THREE.PerspectiveCamera): ExpeditionFrame {
    const descent = smooth(0.28, 0.83, p);
    const spaceFade = 1 - smooth(0.34, 0.72, p);
    orbitCamera(1, this.districtInOrbit, this.orbitEye, this.orbitFocus);
    this.cameraFrom.set(
      mix(this.orbitEye.x, 318, descent),
      mix(-154, 224, descent),
      mix(this.orbitEye.z, 483, descent),
    );
    this.look.set(0, mix(-47, 6, descent), 0);
    this.districtCamera(regular, 1 - smooth(0.84, 1, p));
    const streaks = smooth(0.37, 0.48, p) * (1 - smooth(0.67, 0.82, p));
    this.air.stage(time, descent, 1 - descent, streaks, true);
    if (spaceFade > 0)
      this.orbit.show(this.town, this.camera, time, spaceFade, p < 0.48 ? this.districtInOrbit : undefined);
    return { scene: this.town, camera: this.camera };
  }

  private seaDistrict(p: number, returning: boolean, regular: THREE.PerspectiveCamera): ExpeditionFrame {
    const angle = -0.25 + 1.08 * smooth(0.06, 0.92, p);
    const distance = mix(307, 428, Math.sin(p * Math.PI));
    const altitude = returning ? mix(-28, 145, smooth(0.2, 0.78, p)) : mix(165, 36, smooth(0.1, 0.82, p));
    this.cameraFrom.set(Math.sin(angle) * distance, altitude, Math.cos(angle) * distance);
    this.look.set(0, -13, 0);
    this.districtCamera(regular, smooth(0, 0.14, p) * (1 - smooth(0.85, 1, p)));
    return { scene: this.town, camera: this.camera };
  }

  private districtCamera(regular: THREE.PerspectiveCamera, amount: number): void {
    this.camera.position.copy(this.cinematicFrom).lerp(this.cameraFrom, amount);
    regular.getWorldDirection(this.cameraFrom).multiplyScalar(18).add(this.cinematicFrom);
    this.cameraFrom.lerp(this.look, amount);
    this.camera.lookAt(this.cameraFrom);
  }

  private cabinFrame(view: ExpeditionView, seat: number, resident: string | undefined): ExpeditionFrame {
    this.seatedModels.count = 0;
    for (const member of view.crew) {
      if (member.id === resident) continue;
      const location = EXPEDITION_SEATS[member.seat];
      if (location)
        this.seatedModels.setMatrixAt(
          this.seatedModels.count++,
          this.seatPlacement.makeTranslation(location.x, 1, location.z),
        );
    }
    this.seatedModels.instanceMatrix.needsUpdate = true;
    const location = EXPEDITION_SEATS[seat];
    this.camera.position.set(location.x * 0.2, 1.72, Math.min(5.75, location.z + 0.28));
    this.camera.lookAt(0, 1.35, seat < 2 ? -6.7 : 7.4);
    return { scene: this.cabin, camera: this.camera };
  }

  private follow(marine: boolean, vessel: ExpeditionVessel, time: number): ExpeditionFrame {
    const boat = marine ? this.sub : this.hull;
    const blend = this.visibleVessel === boat ? 1 - Math.exp(-this.dt * 10) : 1;
    this.visibleVessel = boat;
    this.vesselPosition.lerp(this.cameraFrom.set(vessel.x, vessel.y, vessel.z), blend);
    const steering = Math.atan2(
      Math.sin(vessel.heading - this.vesselHeading),
      Math.cos(vessel.heading - this.vesselHeading),
    );
    this.vesselHeading += steering * blend;
    const { x, y, z } = this.vesselPosition;
    const sin = Math.sin(this.vesselHeading),
      cos = Math.cos(this.vesselHeading);
    boat.position.copy(this.vesselPosition);
    boat.rotation.set(vessel.verticalSpeed * 0.028, this.vesselHeading + Math.PI, -steering * 0.44, 'YXZ');
    const distance = marine ? 23 : 28;
    const side = marine ? 7.9 : 5.8;
    this.camera.position.set(
      x - sin * distance + cos * side,
      y + (marine ? 6.4 : 8.5),
      z - cos * distance - sin * side,
    );
    this.look.set(x + sin * 15, y + (marine ? -1.7 : 0.75), z + cos * 15);
    this.camera.lookAt(this.look);
    if (marine) {
      this.ocean ??= new ExpeditionOcean(this.waves, this.clock, this.sub);
      this.ocean.update(time, this.camera.position.y);
      return { scene: this.ocean.scene, camera: this.camera };
    }
    this.orbit.show(this.space, this.camera, time, 1);
    return { scene: this.space, camera: this.camera };
  }
}
