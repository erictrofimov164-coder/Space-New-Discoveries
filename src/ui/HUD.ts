import type { Planet } from '../entities/Planet';
import type { Rocket } from '../entities/Rocket';
import type { OrbitPrediction } from '../physics/OrbitCalculator';
import type { PhysicsEngine } from '../physics/PhysicsEngine';

export interface HUDActions {
  setTimeWarp(multiplier: number): void;
  toggleMapView(): void;
  returnToVAB(): void;
}

export class HUD {
  private readonly values: Record<string, HTMLElement>;
  private readonly ignitionElement: HTMLElement;
  private readonly mapButton: HTMLButtonElement;
  private readonly returnButton: HTMLButtonElement;
  private readonly warpButtons: HTMLButtonElement[];

  public constructor(
    private readonly root: HTMLElement,
    actions: HUDActions,
  ) {
    root.innerHTML = `
      <header class="brand">
        <span class="brand-mark">S</span>
        <span>SPACE<span class="brand-subtitle"> / FLIGHT TEST 02</span></span>
      </header>
      <div class="top-controls">
        <div class="warp-controls" role="group" aria-label="Time warp">
          <span>TIME</span>
          <button class="selected" type="button" data-warp="1" aria-pressed="true">1x</button>
          <button type="button" data-warp="5" aria-pressed="false">5x</button>
          <button type="button" data-warp="10" aria-pressed="false">10x</button>
          <button type="button" data-warp="50" aria-pressed="false">50x</button>
          <button type="button" data-warp="100" aria-pressed="false">100x</button>
        </div>
        <button id="map-toggle" class="map-toggle" type="button" aria-pressed="false">
          MAP VIEW <kbd>M</kbd>
        </button>
        <button id="vab-return" class="map-toggle" type="button">BUILD ROCKET · VAB</button>
      </div>
      <div class="mission-status"><span class="status-dot"></span><span id="mission-state">PAD READY</span></div>
      <section class="telemetry">
        <div class="telemetry-heading">FLIGHT DATA <span id="orbit-type">RADIAL</span></div>
        <div class="readout"><span>ALTITUDE</span><strong id="altitude">0.0 <small>m</small></strong></div>
        <div class="readout"><span>ORBITAL SPEED</span><strong id="orbital-speed">0.0 <small>m/s</small></strong></div>
        <div class="readout"><span>VERTICAL SPEED</span><strong id="vertical-speed">0.0 <small>m/s</small></strong></div>
        <div class="readout"><span>APOAPSIS · AP</span><strong id="apoapsis">—</strong></div>
        <div class="readout"><span>PERIAPSIS · PE</span><strong id="periapsis">—</strong></div>
        <div class="readout"><span>THROTTLE</span><strong id="throttle">0 <small>%</small></strong></div>
        <div class="readout stage-readout"><span id="stage-name">BOOSTER</span><strong id="stage-number">STAGE 1 / 2</strong></div>
        <div class="fuel-block"><div><span>PROPELLANT</span><strong id="fuel">100%</strong></div><div class="fuel-track"><i id="fuel-bar"></i></div></div>
      </section>
      <div class="coordinates">EARTH<br><span>LAUNCH SITE 00° 00′ 00″ N</span></div>
      <div class="ignition-indicator"><i id="ignition-led"></i><span id="ignition-state">ENGINE OFF</span></div>
    `;

    this.values = {
      altitude: this.requireElement('altitude'),
      orbitalSpeed: this.requireElement('orbital-speed'),
      verticalSpeed: this.requireElement('vertical-speed'),
      apoapsis: this.requireElement('apoapsis'),
      periapsis: this.requireElement('periapsis'),
      orbitType: this.requireElement('orbit-type'),
      throttle: this.requireElement('throttle'),
      stageName: this.requireElement('stage-name'),
      stageNumber: this.requireElement('stage-number'),
      fuel: this.requireElement('fuel'),
      fuelBar: this.requireElement('fuel-bar'),
      missionState: this.requireElement('mission-state'),
      ignitionLed: this.requireElement('ignition-led'),
    };
    this.ignitionElement = this.requireElement('ignition-state');
    this.mapButton = this.requireButton('map-toggle');
    this.returnButton = this.requireButton('vab-return');
    this.warpButtons = Array.from(
      root.querySelectorAll<HTMLButtonElement>('[data-warp]'),
    );
    for (const button of this.warpButtons) {
      button.addEventListener('click', () => {
        actions.setTimeWarp(Number(button.dataset.warp));
      });
    }
    this.mapButton.addEventListener('click', actions.toggleMapView);
    this.returnButton.addEventListener('click', actions.returnToVAB);
  }

  public update(
    rocket: Rocket,
    planet: Planet,
    physics: PhysicsEngine,
    orbit: OrbitPrediction,
  ): void {
    const altitude = physics.getAltitude(rocket, planet);
    this.values.altitude.innerHTML = `${altitude.toFixed(1)} <small>m</small>`;
    this.values.orbitalSpeed.innerHTML =
      `${physics.getOrbitalSpeed(rocket).toFixed(1)} <small>m/s</small>`;
    this.values.verticalSpeed.innerHTML =
      `${physics.getVerticalSpeed(rocket).toFixed(1)} <small>m/s</small>`;
    this.values.apoapsis.textContent = orbit.apoapsis
      ? this.formatAltitude(orbit.apoapsis.altitude)
      : orbit.kind === 'radial'
        ? '—'
        : 'ESCAPE';
    this.values.periapsis.textContent = orbit.periapsis
      ? this.formatAltitude(orbit.periapsis.altitude)
      : '—';
    this.values.orbitType.textContent = orbit.kind.toUpperCase();
    this.values.throttle.innerHTML = `${Math.round(rocket.throttle * 100)} <small>%</small>`;
    this.values.stageName.textContent = rocket.activeStage.name.toUpperCase();
    this.values.stageNumber.textContent =
      `STAGE ${rocket.activeStageIndex + 1} / ${rocket.stages.length}`;
    this.values.fuel.textContent = `${rocket.fuelPercent.toFixed(1)}%`;
    this.values.fuelBar.style.width = `${rocket.fuelPercent}%`;
    this.values.missionState.textContent =
      altitude > 1
        ? `${rocket.activeStageIndex === 0 ? 'STAGE 1' : 'STAGE 2'} ASCENT`
        : 'PAD READY';
    this.values.ignitionLed.classList.toggle('active', rocket.ignition);
    this.ignitionElement.textContent = rocket.ignition
      ? 'ENGINE ACTIVE'
      : 'ENGINE OFF';
  }

  public setTimeWarp(multiplier: number): void {
    for (const button of this.warpButtons) {
      const selected = Number(button.dataset.warp) === multiplier;
      button.classList.toggle('selected', selected);
      button.setAttribute('aria-pressed', String(selected));
    }
  }

  public setMapView(enabled: boolean): void {
    this.root.classList.toggle('map-active', enabled);
    this.mapButton.classList.toggle('selected', enabled);
    this.mapButton.setAttribute('aria-pressed', String(enabled));
    this.mapButton.innerHTML = enabled
      ? 'FLIGHT VIEW <kbd>M</kbd>'
      : 'MAP VIEW <kbd>M</kbd>';
  }

  private formatAltitude(altitude: number): string {
    return altitude >= 1_000
      ? `${(altitude / 1_000).toFixed(1)} km`
      : `${Math.round(altitude)} m`;
  }

  private requireElement(id: string): HTMLElement {
    const element = this.root.querySelector<HTMLElement>(`#${id}`);
    if (!element) throw new Error(`HUD element #${id} is missing.`);
    return element;
  }

  private requireButton(id: string): HTMLButtonElement {
    const button = this.root.querySelector<HTMLButtonElement>(`#${id}`);
    if (!button) throw new Error(`HUD button #${id} is missing.`);
    return button;
  }
}
