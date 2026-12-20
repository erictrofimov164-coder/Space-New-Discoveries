import { Rocket } from '../entities/Rocket';

export interface InputActions {
  onStage(): void;
  onToggleMap(): void;
  onWarpStep(direction: -1 | 1): void;
}

export class InputManager {
  private readonly pressedKeys = new Set<string>();

  public constructor(
    private readonly rocket: Rocket,
    private readonly onIgnitionChange: (ignition: boolean) => void,
    private readonly actions: InputActions,
  ) {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.clearKeys);
  }

  public update(deltaSeconds: number): void {
    const throttleRate = 0.35 * deltaSeconds;
    if (this.pressedKeys.has('shift')) {
      this.rocket.setThrottle(this.rocket.throttle + throttleRate);
    }
    if (this.pressedKeys.has('control')) {
      this.rocket.setThrottle(this.rocket.throttle - throttleRate);
    }

    this.rocket.steeringPitch =
      Number(this.pressedKeys.has('w')) - Number(this.pressedKeys.has('s'));
    this.rocket.steeringYaw =
      Number(this.pressedKeys.has('d')) - Number(this.pressedKeys.has('a'));
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.clearKeys);
  }

  private handleKeyDown = (event: KeyboardEvent): void => {
    const key = event.key.toLowerCase();
    if (key === ' ' || key === 'shift' || key === 'control') {
      event.preventDefault();
    }

    if (key === ' ' && !event.repeat) {
      this.rocket.ignition = !this.rocket.ignition;
      this.onIgnitionChange(this.rocket.ignition);
    } else if (key === 'enter' && !event.repeat) {
      event.preventDefault();
      this.actions.onStage();
    } else if (key === 'm' && !event.repeat) {
      this.actions.onToggleMap();
    } else if (key === ',' && !event.repeat) {
      this.actions.onWarpStep(-1);
    } else if (key === '.' && !event.repeat) {
      this.actions.onWarpStep(1);
    }
    this.pressedKeys.add(key);
  };

  private handleKeyUp = (event: KeyboardEvent): void => {
    this.pressedKeys.delete(event.key.toLowerCase());
  };

  private clearKeys = (): void => {
    this.pressedKeys.clear();
  };
}
