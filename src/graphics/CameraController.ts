import * as THREE from 'three';
import { EARTH_RADIUS_M } from '../core/Constants';

export class CameraController {
  private azimuth = Math.PI / 4;
  private polar = Math.PI / 2.5;
  private cameraDistance = 55;
  private targetDistance = 55;
  private dragging = false;
  private previousPointer = { x: 0, y: 0 };
  private mapView = false;
  private autoFitMap = false;
  private flightTargetDistance = 55;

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
    this.cameraDistance += (this.targetDistance - this.cameraDistance) * 0.12;
    const focus = this.mapView ? new THREE.Vector3() : target;
    const offset = new THREE.Vector3(
      this.cameraDistance * Math.sin(this.polar) * Math.sin(this.azimuth),
      this.cameraDistance * Math.cos(this.polar),
      this.cameraDistance * Math.sin(this.polar) * Math.cos(this.azimuth),
    );
    this.camera.position.copy(focus).add(offset);
    this.camera.lookAt(focus);
  }

  public setMapView(enabled: boolean, orbitExtent: number): void {
    if (enabled === this.mapView) {
      if (enabled) this.includeOrbitExtent(orbitExtent);
      return;
    }

    if (enabled) {
      this.flightTargetDistance = this.targetDistance;
      this.targetDistance = Math.max(
        EARTH_RADIUS_M * 3,
        orbitExtent * 2.2,
      );
      this.autoFitMap = true;
    } else {
      this.targetDistance = this.flightTargetDistance;
      this.autoFitMap = false;
    }
    this.mapView = enabled;
    this.updateFarPlane();
  }

  public includeOrbitExtent(orbitExtent: number): void {
    if (!this.mapView || !this.autoFitMap) return;
    this.targetDistance = Math.max(
      this.targetDistance,
      orbitExtent * 2.2,
    );
    this.updateFarPlane();
  }

  public get isMapView(): boolean {
    return this.mapView;
  }

  public get distance(): number {
    return this.cameraDistance;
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
      this.mapView ? EARTH_RADIUS_M * 1.15 : 18,
      this.mapView ? 10_000_000 : 800,
    );
    if (this.mapView) this.autoFitMap = false;
  };

  private updateFarPlane(): void {
    this.camera.far = this.mapView
      ? Math.max(200_000, this.targetDistance * 2.5)
      : 200_000;
    this.camera.updateProjectionMatrix();
  }
}
