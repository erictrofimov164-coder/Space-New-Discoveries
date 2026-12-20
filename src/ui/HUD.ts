import { Planet } from '../entities/Planet';
import { Rocket } from '../entities/Rocket';
import { PhysicsEngine } from '../physics/PhysicsEngine';

export class HUD {
  private readonly values: Record<string, HTMLElement>;
  private readonly ignitionElement: HTMLElement;

  public constructor(private readonly root: HTMLElement) {
    root.innerHTML = `
      <header class="brand">
        <span class="brand-mark">S</span>
        <span>SPACE<span class="brand-subtitle"> / FLIGHT TEST 01</span></span>
      </header>
      <div class="mission-status"><span class="status-dot"></span><span id="mission-state">PAD READY</span></div>
      <section class="telemetry">
        <div class="telemetry-heading">FLIGHT DATA <span>METRIC</span></div>
        <div class="readout"><span>ALTITUDE</span><strong id="altitude">0.0 <small>m</small></strong></div>
        <div class="readout"><span>ORBITAL SPEED</span><strong id="orbital-speed">0.0 <small>m/s</small></strong></div>
        <div class="readout"><span>VERTICAL SPEED</span><strong id="vertical-speed">0.0 <small>m/s</small></strong></div>
        <div class="readout"><span>THROTTLE</span><strong id="throttle">0 <small>%</small></strong></div>
        <div class="fuel-block"><div><span>PROPELLANT</span><strong id="fuel">100%</strong></div><div class="fuel-track"><i id="fuel-bar"></i></div></div>
      </section>
      <div class="coordinates">EARTH<br><span>LAUNCH SITE 00° 00′ 00″ N</span></div>
      <div class="ignition-indicator"><i id="ignition-led"></i><span id="ignition-state">ENGINE OFF</span></div>
    `;

    this.values = {
      altitude: this.requireElement('altitude'),
      orbitalSpeed: this.requireElement('orbital-speed'),
      verticalSpeed: this.requireElement('vertical-speed'),
      throttle: this.requireElement('throttle'),
      fuel: this.requireElement('fuel'),
      fuelBar: this.requireElement('fuel-bar'),
      missionState: this.requireElement('mission-state'),
      ignitionLed: this.requireElement('ignition-led'),
    };
    this.ignitionElement = this.requireElement('ignition-state');
  }

  public update(rocket: Rocket, planet: Planet, physics: PhysicsEngine): void {
    const altitude = physics.getAltitude(rocket, planet);
    this.values.altitude.innerHTML = `${altitude.toFixed(1)} <small>m</small>`;
    this.values.orbitalSpeed.innerHTML =
      `${physics.getOrbitalSpeed(rocket).toFixed(1)} <small>m/s</small>`;
    this.values.verticalSpeed.innerHTML =
      `${physics.getVerticalSpeed(rocket).toFixed(1)} <small>m/s</small>`;
    this.values.throttle.innerHTML = `${Math.round(rocket.throttle * 100)} <small>%</small>`;
    this.values.fuel.textContent = `${rocket.fuelPercent.toFixed(1)}%`;
    this.values.fuelBar.style.width = `${rocket.fuelPercent}%`;
    this.values.missionState.textContent =
      altitude > 1 ? 'ASCENT' : rocket.ignition ? 'ENGINE ARMED' : 'PAD READY';
    this.values.ignitionLed.classList.toggle('active', rocket.ignition);
    this.ignitionElement.textContent = rocket.ignition ? 'ENGINE ACTIVE' : 'ENGINE OFF';
  }

  private requireElement(id: string): HTMLElement {
    const element = this.root.querySelector<HTMLElement>(`#${id}`);
    if (!element) throw new Error(`HUD element #${id} is missing.`);
    return element;
  }
}
