import * as THREE from 'three';

export class CameraController {
  private azimuth = Math.PI / 4;
  private polar = Math.PI / 2.5;
  private distance = 55;
  private targetDistance = 55;
  private dragging = false;
  private previousPointer = { x: 0, y: 0 };

  public constructor(
    private readonly camera: THREE.PerspectiveCamera,
    private readonly element: HTMLElement,
  ) {
    element.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    element.addEventListener('wheel', this.handleWheel, { passive: false });
  }

  public update(target: THREE.Vector3): void {
    this.distance += (this.targetDistance - this.distance) * 0.12;
    const offset = new THREE.Vector3(
      this.distance * Math.sin(this.polar) * Math.sin(this.azimuth),
      this.distance * Math.cos(this.polar),
      this.distance * Math.sin(this.polar) * Math.cos(this.azimuth),
    );
    this.camera.position.copy(target).add(offset);
    this.camera.lookAt(target);
  }

  public dispose(): void {
    this.element.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    this.element.removeEventListener('wheel', this.handleWheel);
  }

  private handlePointerDown = (event: PointerEvent): void => {
    this.dragging = true;
    this.previousPointer = { x: event.clientX, y: event.clientY };
    this.element.setPointerCapture(event.pointerId);
  };

  private handlePointerMove = (event: PointerEvent): void => {
    if (!this.dragging) return;
    const deltaX = event.clientX - this.previousPointer.x;
    const deltaY = event.clientY - this.previousPointer.y;
    this.azimuth -= deltaX * 0.005;
    this.polar = THREE.MathUtils.clamp(
      this.polar + deltaY * 0.005,
      0.12,
      Math.PI - 0.12,
    );
    this.previousPointer = { x: event.clientX, y: event.clientY };
  };

  private handlePointerUp = (): void => {
    this.dragging = false;
  };

  private handleWheel = (event: WheelEvent): void => {
    event.preventDefault();
    this.targetDistance = THREE.MathUtils.clamp(
      this.targetDistance * (1 + event.deltaY * 0.001),
      18,
      800,
    );
  };
}
