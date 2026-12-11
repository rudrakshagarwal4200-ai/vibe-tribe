import * as THREE from 'three';
import { COASTAL_WATER } from './coastal-world.ts';
import {
  EXPEDITION_SEATS,
  expeditionSpaceDeparture,
  expeditionSeafloor,
  type ExpeditionVessel,
  type ExpeditionView,
} from '../shared/expedition.ts';
import { ExpeditionOcean, oceanSheet, oceanSurface } from './expedition-ocean.ts';
import {
  AscentAir,
  OrbitalEnvironment,
  lunarCamera,
  occulted,
  spaceLaunchProfile,
} from './expedition-orbit.ts';
import {
  craftReflections,
  surveyCarrier,
  surveySubmarine,
  type ExpeditionCraft,
} from './expedition-craft.ts';
import { ExpeditionGrounds } from './mission-grounds.ts';
import { DISTRICT_CLOUD_BANK } from './sky-district.ts';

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

export interface ExpeditionFrame {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
}

export class ExpeditionScene {
  private readonly camera = new THREE.PerspectiveCamera(64, 1, 0.2, 15000);
  private readonly space = new THREE.Scene();
  private readonly cabin = new THREE.Scene();
  private readonly seatedModels: THREE.InstancedMesh;
  private hull?: ExpeditionCraft;
  private sub?: ExpeditionCraft;
  private readonly beacon = new THREE.Mesh(
    new THREE.RingGeometry(1.9, 2.12, 32),
    new THREE.MeshBasicMaterial({
      color: '#f5c780',
      depthTest: false,
      depthWrite: false,
      transparent: true,
      opacity: 0.85,
    }),
  );
  private readonly clock = { value: 0 };
  private readonly waves = oceanSurface(this.clock);
  private readonly water: THREE.Mesh;
  private readonly grounds: ExpeditionGrounds;
  private orbitalEnvironment?: OrbitalEnvironment;
  private ascentAir?: AscentAir;
  private get orbital(): OrbitalEnvironment { return this.orbitalEnvironment ??= new OrbitalEnvironment(); }
  private get air(): AscentAir { return this.ascentAir ??= new AscentAir(this.town); }
  private readonly cloudBank?: THREE.Object3D;
  private readonly coast?: THREE.Object3D;
  private ocean?: ExpeditionOcean;
  private readonly look = new THREE.Vector3();
  private readonly cameraFrom = new THREE.Vector3();
  private readonly cinematicFrom = new THREE.Vector3();
  private readonly districtInOrbit = new THREE.Vector3();
  private readonly chaseTarget = new THREE.Vector3();
  private readonly chaseLook = new THREE.Vector3();
  private bank = 0;
  private pitch = 0;
  private lastDeparture = -1;
  private returnFromGround = -1;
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
    this.cloudBank = town.getObjectByName(DISTRICT_CLOUD_BANK);
    this.coast = town.getObjectByName(COASTAL_WATER);
    this.water = model(town, oceanSheet(), this.waves, vector(0, -325, 0));
    this.water.visible = false;
    this.space.background = new THREE.Color('#050914');
    this.beacon.visible = false;
    this.beacon.renderOrder = 9;
    this.space.add(new THREE.HemisphereLight('#d0e3fa', '#7b746b', 1.7), this.beacon);
    const bounce = new THREE.DirectionalLight('#9fbfd8', 1.18);
    bounce.position.set(-110, 48, 180);
    this.space.add(bounce);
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
    this.waves.uniforms.overReef.value = 0;
    const phase = view?.phase ?? 'docked';
    const departing = phase === 'departing';
    const returning = phase === 'returning';
    const transitioning = departing || returning;
    const space = (view?.destination ?? view?.mode) === 'space';
    const p = view?.phaseEndsAt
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
    const impact = !space && transitioning ? (returning ? 1 - p : p) : 0;
    this.waves.uniforms.landing.value = smooth(0.69, 0.79, impact) * (1 - smooth(0.86, 1, impact));
    this.waves.uniforms.pulse.value = smooth(0.71, 0.99, impact);
    this.water.position.y = mix(-355, -9.3, wet);
    this.grounds.stage(seconds, Math.min(throttle, 1), afloat, shield, ignition, phase === 'sea-docked');
    this.ascentAir?.hide();
    this.orbitalEnvironment?.hide();
    const cloudHeight = launch?.ascent ?? (space ? (returning ? 1 - smooth(0.38, 0.88, p) : 1) : 0);
    // Keep the shoreline until the expedition sea reaches it, then render one water surface.
    if (this.coast) this.coast.visible = cloudHeight < 0.94 &&
      (!this.water.visible || this.water.position.y < this.coast.position.y - 0.15);
    if (this.cloudBank) {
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
      this.returnFromGround =
        returning && this.lastDeparture >= 0 && this.lastDeparture < 0.575 ? this.lastDeparture : -1;
      this.lastPhaseKey = key;
      this.cinematicFrom.copy(regular.position);
    }
    if (launch) this.lastDeparture = p;
    else if (!returning) this.lastDeparture = -1;
    const seated = view.crew.find((member) => member.id === resident);
    if (launch) {
      if (p >= 0.575) {
        return this.fly(
          expeditionSpaceDeparture(p, view.course),
          seconds,
          1 - smooth(0.62, 0.87, p),
          launch.boosters,
          true,
        );
      }
      this.visibleVessel = undefined;
      return this.launchDistrict(p, seconds, launch, regular);
    }
    if (space && returning) {
      if (p < 0.69 && this.returnFromGround < 0)
        return this.fly(view.vessel, seconds, smooth(0.39, 0.69, p), 0.46);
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
        this.districtInOrbit.set(view.vessel.x, view.vessel.y, view.vessel.z);
        this.orbital.show(this.town, regular, seconds, 1, this.districtInOrbit);
      }
      return;
    }
    if (phase === 'sea-docked' || phase === 'docked') {
      this.visibleVessel = undefined;
      return this.cabinFrame(view, seated.seat, resident);
    }
    if (phase === 'exploring' || phase === 'submerging' || phase === 'surfacing')
      return atSea
        ? this.dive(
            view.vessel,
            seconds,
            Math.sin(p * Math.PI) * (phase === 'submerging' ? -1 : phase === 'surfacing' ? 1 : 0),
          )
        : this.fly(view.vessel, seconds, 0, 0);
  }

  private launchDistrict(
    p: number,
    time: number,
    launch: ReturnType<typeof spaceLaunchProfile>,
    regular: THREE.PerspectiveCamera,
  ): ExpeditionFrame {
    // The town is also the collision frame. Express a stationary launch camera and the
    // stationary atmosphere in deck coordinates as the carrier climbs along +Y only.
    const lift = launch.ascent * 226;
    this.setLens(59);
    this.cameraFrom.set(251, 99 - lift, 422);
    this.look.set(0, 7 - lift * 0.62, 0);
    this.districtCamera(regular, 1);
    this.air.stage(time, launch.ascent, launch.ascent, launch.wind);
    if (launch.orbit > 0) this.orbital.show(this.town, this.camera, time, Math.min(0.88, launch.orbit));
    return { scene: this.town, camera: this.camera };
  }

  private returnDistrict(p: number, time: number, regular: THREE.PerspectiveCamera): ExpeditionFrame {
    this.setLens(59);
    const start = this.returnFromGround < 0 ? 1 : spaceLaunchProfile(this.returnFromGround).ascent;
    const descent = smooth(this.returnFromGround < 0 ? 0.69 : 0, 0.92, p);
    const height = start * (1 - descent);
    this.cameraFrom.set(251, 99 - height * 226, 422);
    this.look.set(0, 7 - height * 140, 0);
    this.districtCamera(regular, 1 - smooth(0.83, 1, p));
    this.air.stage(time, descent, height, Math.sin(Math.PI * descent) * start, true);
    if (height > 0.15) this.orbital.show(this.town, this.camera, time, height * 0.87);
    return { scene: this.town, camera: this.camera };
  }

  private seaDistrict(p: number, returning: boolean, regular: THREE.PerspectiveCamera): ExpeditionFrame {
    this.setLens(59);
    const descent = returning ? 1 - smooth(0.12, 0.8, p) : smooth(0.15, 0.85, p);
    this.cameraFrom.set(239, 147 - descent * 108, 373);
    this.look.set(0, -8 + descent * 6, 0);
    this.districtCamera(regular, smooth(0, 0.15, p) * (1 - smooth(0.85, 1, p)));
    return { scene: this.town, camera: this.camera };
  }

  private setLens(fov: number) {
    if (Math.abs(this.camera.fov - fov) > 0.01) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }

  private districtCamera(regular: THREE.PerspectiveCamera, amount: number): void {
    this.camera.position.copy(this.cinematicFrom).lerp(this.cameraFrom, amount);
    regular.getWorldDirection(this.cameraFrom).multiplyScalar(18).add(this.cinematicFrom);
    this.cameraFrom.lerp(this.look, amount);
    this.camera.lookAt(this.cameraFrom);
  }

  private cabinFrame(view: ExpeditionView, seat: number, resident: string | undefined): ExpeditionFrame {
    this.setLens(64);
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

  private pose(craft: ExpeditionCraft, vessel: ExpeditionVessel, time: number, burn: number, onRail = false) {
    const fresh = this.visibleVessel !== craft.root;
    const blend = fresh || onRail ? 1 : -Math.expm1(-this.dt * 11);
    this.visibleVessel = craft.root;
    this.vesselPosition.lerp(this.cameraFrom.set(vessel.x, vessel.y, vessel.z), blend);
    const steer = Math.atan2(
      Math.sin(vessel.heading - this.vesselHeading),
      Math.cos(vessel.heading - this.vesselHeading),
    );
    this.vesselHeading += steer * blend;
    const settle = fresh ? 1 : -Math.expm1(-this.dt * 3.7);
    const turnRate = fresh || onRail ? 0 : (steer * blend) / Math.max(0.001, this.dt);
    this.bank = mix(this.bank, THREE.MathUtils.clamp(turnRate * 0.15, -0.25, 0.25), settle);
    this.pitch = mix(this.pitch, THREE.MathUtils.clamp(vessel.verticalSpeed * 0.018, -0.24, 0.24), settle);
    craft.root.position.copy(this.vesselPosition);
    craft.root.rotation.set(this.pitch, this.vesselHeading + Math.PI, this.bank, 'YXZ');
    craft.update(time, this.dt, vessel.speed, vessel.verticalSpeed, burn);
    return fresh;
  }

  private fly(
    vessel: ExpeditionVessel,
    time: number,
    wide: number,
    burn: number,
    onRail = false,
  ): ExpeditionFrame {
    if (!this.hull) {
      this.hull = surveyCarrier();
      this.space.add(this.hull.root);
      this.space.environment = craftReflections(false);
      this.space.environmentIntensity = 0.85;
    }
    this.pose(this.hull, vessel, time, burn, onRail);
    lunarCamera(this.camera, this.vesselPosition, this.vesselHeading, wide);
    this.beacon.visible = occulted(this.vesselPosition);
    if (this.beacon.visible) {
      this.beacon.position.copy(this.vesselPosition);
      this.beacon.quaternion.copy(this.camera.quaternion);
    }
    this.orbital.show(this.space, this.camera, time, 1);
    return { scene: this.space, camera: this.camera };
  }

  private dive(vessel: ExpeditionVessel, time: number, diveDirection: number): ExpeditionFrame {
    this.sub ??= surveySubmarine();
    if (!this.ocean) {
      this.ocean = new ExpeditionOcean(this.waves, this.clock, this.sub.root);
      this.ocean.scene.environment = craftReflections(true);
      this.ocean.scene.environmentIntensity = 0.64;
    }
    const ballast = Math.abs(diveDirection);
    const fresh = this.pose(
      this.sub,
      ballast ? { ...vessel, verticalSpeed: diveDirection * 3.2 } : vessel,
      time,
      0,
    );
    const { x, y, z } = this.vesselPosition,
      sn = Math.sin(this.vesselHeading),
      cs = Math.cos(this.vesselHeading);
    const wake = THREE.MathUtils.clamp(Math.abs(vessel.speed) / 16, 0, 1);
    const distance = 16.4 + 2.3 * wake,
      side = 13.4;
    this.chaseTarget.set(x - sn * distance + cs * side, y + 5.4, z - cs * distance - sn * side);
    // Clear the reef on turns, and keep the lens below the air-water boundary once submerged.
    const floor = expeditionSeafloor(this.chaseTarget.x, this.chaseTarget.z);
    this.chaseTarget.y = Math.max(floor + 2.2, Math.min(this.chaseTarget.y, Math.max(-1.85, y + 1.8)));
    const damp = fresh ? 1 : -Math.expm1(-this.dt * 4.8);
    this.camera.position.lerp(this.chaseTarget, damp);
    this.camera.position.y = Math.max(
      this.camera.position.y,
      expeditionSeafloor(this.camera.position.x, this.camera.position.z) + 1.4,
    );
    this.chaseLook.set(x + sn * 6.1, y - 1.65, z + cs * 6.1);
    this.look.lerp(this.chaseLook, fresh ? 1 : -Math.expm1(-this.dt * 6.2));
    this.camera.lookAt(this.look);
    this.setLens(55 + 2.4 * wake);
    this.ocean.update(time, this.camera.position.y, this.sub.root, vessel.speed, this.dt, ballast);
    return { scene: this.ocean.scene, camera: this.camera };
  }
}
