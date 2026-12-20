import './style.css';
import { EARTH_RADIUS_M } from './core/Constants';
import { InputManager } from './controls/InputManager';
import { Planet } from './entities/Planet';
import { Rocket } from './entities/Rocket';
import { createDefaultRocketDesign } from './entities/RocketDesign';
import type { RocketDesign } from './entities/RocketDesign';
import { SceneManager } from './graphics/SceneManager';
import { OrbitCalculator } from './physics/OrbitCalculator';
import { Vector3 } from './physics/Vector3';
import { PhysicsEngine } from './physics/PhysicsEngine';
import { HUD } from './ui/HUD';
import { VABEditor } from './ui/VABEditor';

const vabMount = document.querySelector<HTMLElement>('#vab-mount');
const flightScreen = document.querySelector<HTMLElement>('#flight-screen');
const viewport = document.querySelector<HTMLElement>('#viewport');
const hudRoot = document.querySelector<HTMLElement>('#hud');
const notification = document.querySelector<HTMLElement>('#notification');
if (!vabMount || !flightScreen || !viewport || !hudRoot || !notification) {
  throw new Error('The simulator screen mount elements are missing.');
}
const vabHost = vabMount;
const flightRoot = flightScreen;
const flightViewport = viewport;
const flightHud = hudRoot;
const flightNotification = notification;

const planet = Planet.createEarth();
const orbitCalculator = new OrbitCalculator();
const timeWarpFactors = [1, 5, 10, 50, 100] as const;
let vab: VABEditor | null = null;
let rocket: Rocket | null = null;
let physics: PhysicsEngine | null = null;
let scene: SceneManager | null = null;
let hud: HUD | null = null;
let input: InputManager | null = null;
let orbit = orbitCalculator.calculate(
  new Vector3(),
  new Vector3(),
  planet.mu,
  planet.radius,
);
let mapView = false;
let warpIndex = 0;
let previousTime = performance.now();
let notificationTimeout = 0;

const notify = (message: string): void => {
  flightNotification.textContent = message;
  flightNotification.classList.add('visible');
  window.clearTimeout(notificationTimeout);
  notificationTimeout = window.setTimeout(
    () => flightNotification.classList.remove('visible'),
    1_500,
  );
};

const showVAB = (design: RocketDesign): void => {
  input?.dispose();
  scene?.dispose();
  input = null;
  scene = null;
  rocket = null;
  physics = null;
  hud = null;
  flightHud.replaceChildren();
  flightRoot.hidden = true;
  vabHost.hidden = false;
  document.title = 'Space — Vehicle Assembly Building';
  vab = new VABEditor(vabHost, design);
  vab.setLaunchHandler(launch);
};

function launch(design: RocketDesign): void {
  vab?.dispose();
  vab = null;
  vabHost.hidden = true;
  flightRoot.hidden = false;
  document.title = 'Space — Flight Test 03';

  rocket = new Rocket(design);
  rocket.position = new Vector3(
    0,
    EARTH_RADIUS_M + rocket.height / 2,
    0,
  );
  physics = new PhysicsEngine();
  orbit = orbitCalculator.calculate(
    rocket.position,
    rocket.velocity,
    planet.mu,
    planet.radius,
  );
  scene = new SceneManager(flightViewport, rocket, planet);
  mapView = false;
  warpIndex = 0;
  hud = new HUD(flightHud, {
    setTimeWarp: (multiplier) => {
      const selectedIndex = timeWarpFactors.findIndex(
        (factor) => factor === multiplier,
      );
      if (selectedIndex >= 0) {
        warpIndex = selectedIndex;
        hud?.setTimeWarp(multiplier);
      }
    },
    toggleMapView: () => {
      mapView = !mapView;
      scene?.setMapView(
        mapView,
        orbit.maxRadius || planet.radius,
      );
      hud?.setMapView(mapView);
    },
    returnToVAB: () => showVAB(design),
  });
  input = new InputManager(
    rocket,
    (ignition) => notify(ignition ? 'ENGINE IGNITION' : 'ENGINE SHUTDOWN'),
    {
      onStage: () => {
        if (rocket?.advanceStage()) {
          notify('STAGE SEPARATION · UPPER STAGE IGNITION');
        } else {
          notify('NO FURTHER STAGES');
        }
      },
      onToggleMap: () => {
        mapView = !mapView;
        scene?.setMapView(
          mapView,
          orbit.maxRadius || planet.radius,
        );
        hud?.setMapView(mapView);
      },
      onWarpStep: (direction) => {
        const nextIndex = Math.max(
          0,
          Math.min(timeWarpFactors.length - 1, warpIndex + direction),
        );
        warpIndex = nextIndex;
        hud?.setTimeWarp(timeWarpFactors[warpIndex]);
      },
    },
  );
  previousTime = performance.now();
}

function animate(now: number): void {
  const deltaSeconds = Math.min((now - previousTime) / 1_000, 0.1);
  previousTime = now;

  if (rocket && physics && scene && hud && input) {
    input.update(deltaSeconds);
    const altitude = physics.getAltitude(rocket, planet);
    if (
      (rocket.throttle > 0 || altitude < planet.atmosphereHeight) &&
      warpIndex !== 0
    ) {
      warpIndex = 0;
      hud.setTimeWarp(timeWarpFactors[warpIndex]);
    }

    const warpWasInterrupted = physics.step(
      deltaSeconds,
      rocket,
      planet,
      timeWarpFactors[warpIndex],
    );
    if (warpWasInterrupted) {
      warpIndex = 0;
      hud.setTimeWarp(timeWarpFactors[warpIndex]);
    }
    orbit = orbitCalculator.calculate(
      rocket.position,
      rocket.velocity,
      planet.mu,
      planet.radius,
    );
    scene.updateRocket(rocket, physics.elapsedSeconds, orbit);
    hud.update(rocket, planet, physics, orbit);
    scene.render();
  }
  requestAnimationFrame(animate);
}

window.addEventListener('beforeunload', () => {
  input?.dispose();
  scene?.dispose();
  vab?.dispose();
});

showVAB(createDefaultRocketDesign());
requestAnimationFrame(animate);
