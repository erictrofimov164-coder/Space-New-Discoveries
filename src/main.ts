import './style.css';
import { EARTH_RADIUS_M } from './core/Constants';
import { InputManager } from './controls/InputManager';
import { Planet } from './entities/Planet';
import { Rocket } from './entities/Rocket';
import { SceneManager } from './graphics/SceneManager';
import { OrbitCalculator } from './physics/OrbitCalculator';
import { Vector3 } from './physics/Vector3';
import { PhysicsEngine } from './physics/PhysicsEngine';
import { HUD } from './ui/HUD';

const viewport = document.querySelector<HTMLElement>('#viewport');
const hudRoot = document.querySelector<HTMLElement>('#hud');
if (!viewport || !hudRoot) {
  throw new Error('The simulator mount elements are missing.');
}

const planet = Planet.createEarth();
const rocket = new Rocket();
rocket.position = new Vector3(0, EARTH_RADIUS_M + rocket.height / 2, 0);

const physics = new PhysicsEngine();
const orbitCalculator = new OrbitCalculator();
let orbit = orbitCalculator.calculate(
  rocket.position,
  rocket.velocity,
  planet.mu,
  planet.radius,
);
const scene = new SceneManager(viewport, rocket, planet);
let hud: HUD | null = null;
let mapView = false;
let warpIndex = 0;
const timeWarpFactors = [1, 5, 10, 50, 100] as const;

const notification = document.querySelector<HTMLElement>('#notification');
if (!notification) throw new Error('The notification element is missing.');

let notificationTimeout = 0;
const notify = (message: string): void => {
  notification.textContent = message;
  notification.classList.add('visible');
  window.clearTimeout(notificationTimeout);
  notificationTimeout = window.setTimeout(
    () => notification.classList.remove('visible'),
    1_500,
  );
};

const setTimeWarp = (multiplier: number): void => {
  const selectedIndex = timeWarpFactors.findIndex(
    (factor) => factor === multiplier,
  );
  if (selectedIndex < 0) return;
  warpIndex = selectedIndex;
  hud?.setTimeWarp(multiplier);
};

const stepTimeWarp = (direction: -1 | 1): void => {
  const nextIndex = Math.max(
    0,
    Math.min(timeWarpFactors.length - 1, warpIndex + direction),
  );
  setTimeWarp(timeWarpFactors[nextIndex]);
};

const toggleMapView = (): void => {
  mapView = !mapView;
  scene.setMapView(
    mapView,
    orbit.maxRadius || planet.radius,
  );
  hud?.setMapView(mapView);
};

hud = new HUD(hudRoot, {
  setTimeWarp,
  toggleMapView,
});
const input = new InputManager(
  rocket,
  (ignition) => notify(ignition ? 'ENGINE IGNITION' : 'ENGINE SHUTDOWN'),
  {
    onStage: () => {
      if (rocket.advanceStage()) {
        notify('STAGE SEPARATION · UPPER STAGE IGNITION');
      } else {
        notify('NO FURTHER STAGES');
      }
    },
    onToggleMap: toggleMapView,
    onWarpStep: stepTimeWarp,
  },
);

let previousTime = performance.now();
function animate(now: number): void {
  const deltaSeconds = Math.min((now - previousTime) / 1_000, 0.1);
  previousTime = now;
  input.update(deltaSeconds);

  const altitude = physics.getAltitude(rocket, planet);
  if (
    (rocket.throttle > 0 || altitude < planet.atmosphereHeight) &&
    warpIndex !== 0
  ) {
    setTimeWarp(1);
  }
  const warpWasInterrupted = physics.step(
    deltaSeconds,
    rocket,
    planet,
    timeWarpFactors[warpIndex],
  );
  if (warpWasInterrupted) setTimeWarp(1);
  orbit = orbitCalculator.calculate(
    rocket.position,
    rocket.velocity,
    planet.mu,
    planet.radius,
  );
  scene.updateRocket(rocket, physics.elapsedSeconds, orbit);
  hud?.update(rocket, planet, physics, orbit);
  scene.render();
  requestAnimationFrame(animate);
}
requestAnimationFrame(animate);

window.addEventListener('beforeunload', () => {
  input.dispose();
  scene.dispose();
});
