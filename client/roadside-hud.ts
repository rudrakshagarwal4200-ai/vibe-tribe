import { FULL_TANK, gasStationAt } from '../shared/roadside.ts';
import { roadVehicleKind, type RoadVehicle } from '../shared/road-vehicle.ts';
import type { Vec3 } from '../shared/types.ts';
import './roadside.css';

type RoadsideAction = 'vehicle-pump' | 'vehicle-tow';

export class RoadsideHud {
  private gauge = document.createElement('section');
  private last = '';
  private phoneLast = '';
  private wasTowing = false;
  private transition = document.createElement('div');
  private phoneStatus: HTMLElement;
  private pumpButton: HTMLButtonElement;
  private towButton: HTMLButtonElement;

  constructor(private panel: HTMLElement, private act: (action: RoadsideAction) => void) {
    this.gauge.className = 'gas-hud';
    this.gauge.hidden = true;
    this.gauge.setAttribute('aria-label', 'Vehicle gas');
    this.panel.className = 'vibe-phone__listing roadside-app';
    this.panel.innerHTML = '<h2>Roadside</h2><p data-roadside-status></p><div class="roadside-app__actions">' +
      '<button type="button" data-roadside-action="vehicle-pump" hidden><span></span></button>' +
      '<button type="button" data-roadside-action="vehicle-tow" hidden>Call tow truck</button></div>';
    this.phoneStatus = this.panel.querySelector('[data-roadside-status]')!;
    this.pumpButton = this.panel.querySelector('[data-roadside-action="vehicle-pump"]')!;
    this.towButton = this.panel.querySelector('[data-roadside-action="vehicle-tow"]')!;
    this.transition.className = 'tow-transition';
    document.querySelector('#hud')!.append(this.gauge, this.transition);
    for (const target of [this.gauge, this.panel]) target.addEventListener('click', (event) => {
      const button = (event.target as Element).closest<HTMLButtonElement>('button[data-roadside-action]');
      if (button && !button.disabled) this.act(button.dataset.roadsideAction as RoadsideAction);
    });
    this.update();
  }

  update(position?: Vec3, vehicle?: RoadVehicle, hideGauge = false): void {
    const car = vehicle && roadVehicleKind(vehicle.car, vehicle.kind) === 'car' ? vehicle : undefined;
    const station = car && position && gasStationAt(position.x, position.z);
    const pump = car?.service === 'fueling' || car?.service === 'full' || car?.service === 'spilling';
    const tow = car?.service === 'tow-attach' || car?.service === 'towing';
    const fuel = car?.fuel ?? FULL_TANK;
    const stopped = car && Math.abs(car.speed) <= 0.65;
    const canPump = !!(pump || station && stopped && !tow);
    const canTow = !!(car && fuel <= 0 && stopped && !station && !car.service);
    const percent = Math.ceil(fuel);
    const status = car?.service === 'tow-attach' ? 'Attaching tow truck…'
      : car?.service === 'towing' ? 'On the way to Gas…'
      : car?.service === 'spilling' ? 'Gas is spilling. Stop the pump.'
      : car?.service === 'full' ? 'Tank full. Stop the pump.'
      : pump ? 'Filling gas…'
      : fuel <= 0 && !station ? 'Out of gas · Open Phone → Roadside'
      : station && canPump ? 'Ready to fill at ' + station.name
      : station ? 'Park in the marked Gas bay' : '';
    const button = canPump ? '<button type="button" data-roadside-action="vehicle-pump">' +
      (pump ? 'Stop pump' : 'Fill gas') + '<kbd>E</kbd></button>' : '';
    const mode = car?.service ?? (fuel <= 0 ? 'empty' : fuel < 18 ? 'low' : 'ready');
    const key = JSON.stringify([percent, status, mode, canPump, station && station.id]);
    this.gauge.hidden = !car || hideGauge;
    if (car && this.last !== key) {
      this.gauge.dataset.mode = mode;
      // Maintain button focus while the gauge updates during a fill.
      if (!this.gauge.firstElementChild) this.gauge.innerHTML =
        '<div class="gas-hud__value"><span>Gas</span><b></b></div><progress aria-label="Tank level" max="100"></progress><p></p><div data-pump-control></div>';
      this.gauge.querySelector('b')!.textContent = percent + '%';
      this.gauge.querySelector('progress')!.value = percent;
      this.gauge.querySelector('p')!.textContent = status;
      this.gauge.querySelector('p')!.hidden = !status;
      const controls = this.gauge.querySelector('[data-pump-control]')!;
      const label = pump ? 'Stop pump' : 'Fill gas';
      if (canPump && controls.firstElementChild?.textContent !== label + 'E') controls.innerHTML = button;
      else if (!canPump) controls.replaceChildren();
      this.last = key;
    }
    if (this.wasTowing && !tow && station) {
      this.transition.getAnimations().forEach((animation) => animation.cancel());
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
        this.transition.animate([{ opacity: 0.95 }, { opacity: 0 }], { duration: 520, easing: 'ease-out' });
    }
    this.wasTowing = !!tow;
    const phoneKey = JSON.stringify([!!car, status, canTow, canPump, pump]);
    if (phoneKey === this.phoneLast) return;
    this.phoneLast = phoneKey;
    this.phoneStatus.textContent = car
      ? status || 'Tow service is available when your car runs out of gas.'
      : 'Sit in a car to use the gas pump or request a tow.';
    this.pumpButton.hidden = !canPump;
    this.pumpButton.querySelector('span')!.textContent = pump ? 'Stop pump' : 'Fill gas';
    this.towButton.hidden = !canTow && !tow;
    this.towButton.disabled = !!tow;
    this.towButton.textContent = tow ? 'Tow in progress' : 'Call tow truck';
  }
}
