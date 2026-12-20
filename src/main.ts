import './style.css';
import { EARTH_RADIUS_M } from './core/Constants';
import { InputManager } from './controls/InputManager';
import { Planet } from './entities/Planet';
import { Rocket } from './entities/Rocket';
import { SceneManager } from './graphics/SceneManager';
import { Vector3 } from './physics/Vector3';
import { PhysicsEngine } from './physics/PhysicsEngine';
import { HUD } from './ui/HUD';

const viewport = document.querySelector<HTMLElement>('#viewport');
const hudRoot = document.querySelector<HTMLElement>('#hud');
if (!viewport || !hudRoot) throw new Error('The simulator mount elements are missing.');

const planet = Planet.createEarth();
const rocket = new Rocket();
rocket.position = new Vector3(0, EARTH_RADIUS_M + rocket.height / 2, 0);

const physics = new PhysicsEngine();
const scene = new SceneManager(viewport, rocket, planet);
const hud = new HUD(hudRoot);
const notification = document.querySelector<HTMLElement>('#notification');
if (!notification) throw new Error('The notification element is missing.');

let notificationTimeout = 0;
const input = new InputManager(rocket, (ignition) => {
  notification.textContent = ignition ? 'ENGINE IGNITION' : 'ENGINE SHUTDOWN';
  notification.classList.add('visible');
  window.clearTimeout(notificationTimeout);
  notificationTimeout = window.setTimeout(
    () => notification.classList.remove('visible'),
    1_500,
  );
});

let previousTime = performance.now();
function animate(now: number): void {
  const deltaSeconds = Math.min((now - previousTime) / 1_000, 0.1);
  previousTime = now;
  input.update(deltaSeconds);
  physics.step(deltaSeconds, rocket, planet);
  scene.updateRocket(rocket, physics.elapsedSeconds);
  hud.update(rocket, planet, physics);
  scene.render();
  requestAnimationFrame(animate);
}
requestAnimationFrame(animate);

window.addEventListener('beforeunload', () => {
  input.dispose();
  scene.dispose();
});
