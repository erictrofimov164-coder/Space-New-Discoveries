import * as THREE from 'three';
import {
  EARTH_RADIUS_M,
  ROCKET_BOOSTER_STAGE_HEIGHT_M,
  ROCKET_HEIGHT_M,
  ROCKET_UPPER_STAGE_HEIGHT_M,
} from '../core/Constants';
import { Planet } from '../entities/Planet';
import { Rocket } from '../entities/Rocket';
import type {
  OrbitMarker,
  OrbitPrediction,
} from '../physics/OrbitCalculator';
import { Vector3 } from '../physics/Vector3';
import { CameraController } from './CameraController';

interface OrbitMarkerVisual {
  group: THREE.Group;
  sprite: THREE.Sprite;
  label: string;
  color: string;
}

const EMPTY_ORBIT: OrbitPrediction = {
  kind: 'radial',
  points: [],
  apoapsis: null,
  periapsis: null,
  maxRadius: 0,
};

export class SceneManager {
  public readonly scene = new THREE.Scene();
  public readonly camera: THREE.PerspectiveCamera;
  public readonly renderer: THREE.WebGLRenderer;
  public readonly cameraController: CameraController;
  private readonly rocketModel: THREE.Group;
  private readonly boosterModel: THREE.Group;
  private readonly upperStageModel: THREE.Group;
  private readonly decoupler: THREE.Mesh;
  private readonly boosterFlame: THREE.Mesh;
  private readonly boosterFlameMaterial: THREE.MeshBasicMaterial;
  private readonly upperStageFlame: THREE.Mesh;
  private readonly upperStageFlameMaterial: THREE.MeshBasicMaterial;
  private readonly reentryGlow: THREE.Mesh;
  private readonly reentryGlowMaterial: THREE.MeshBasicMaterial;
  private readonly trajectoryLine: THREE.Line;
  private readonly trajectoryPositions: THREE.BufferAttribute;
  private readonly apoapsisMarker: OrbitMarkerVisual;
  private readonly periapsisMarker: OrbitMarkerVisual;
  private readonly planetMesh: THREE.Mesh;

  public constructor(
    private readonly container: HTMLElement,
    rocket: Rocket,
    planet: Planet,
  ) {
    this.scene.background = new THREE.Color(0x030711);
    this.camera = new THREE.PerspectiveCamera(
      55,
      window.innerWidth / window.innerHeight,
      0.1,
      200_000,
    );
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.container.append(this.renderer.domElement);

    this.scene.add(new THREE.HemisphereLight(0xb9d8ff, 0x15121c, 1.1));
    const sunlight = new THREE.DirectionalLight(0xffedca, 2.8);
    sunlight.position.set(-20_000, 15_000, 25_000);
    this.scene.add(sunlight);
    this.addStars();
    this.planetMesh = this.createPlanet(planet);
    this.scene.add(this.planetMesh, this.createAtmosphere(planet));
    this.scene.add(this.createLaunchpad());

    const builtRocket = this.createRocket();
    this.rocketModel = builtRocket.group;
    this.boosterModel = builtRocket.booster;
    this.upperStageModel = builtRocket.upperStage;
    this.decoupler = builtRocket.decoupler;
    this.boosterFlame = builtRocket.boosterFlame;
    this.boosterFlameMaterial = builtRocket.boosterFlameMaterial;
    this.upperStageFlame = builtRocket.upperStageFlame;
    this.upperStageFlameMaterial = builtRocket.upperStageFlameMaterial;
    this.reentryGlow = builtRocket.reentryGlow;
    this.reentryGlowMaterial = builtRocket.reentryGlowMaterial;
    this.scene.add(this.rocketModel);

    this.trajectoryPositions = new THREE.BufferAttribute(
      new Float32Array(241 * 3),
      3,
    );
    const trajectoryGeometry = new THREE.BufferGeometry();
    trajectoryGeometry.setAttribute('position', this.trajectoryPositions);
    trajectoryGeometry.setDrawRange(0, 0);
    this.trajectoryLine = new THREE.Line(
      trajectoryGeometry,
      new THREE.LineBasicMaterial({
        color: 0x7ad8ff,
        transparent: true,
        opacity: 0.78,
      }),
    );
    this.trajectoryLine.name = 'Predicted orbital trajectory';
    this.trajectoryLine.frustumCulled = false;
    this.apoapsisMarker = this.createOrbitMarker('AP', '#ffa66b');
    this.periapsisMarker = this.createOrbitMarker('PE', '#83e7c0');
    this.scene.add(
      this.trajectoryLine,
      this.apoapsisMarker.group,
      this.periapsisMarker.group,
    );
    this.cameraController = new CameraController(
      this.camera,
      this.renderer.domElement,
    );
    this.updateRocket(rocket, 0);
    window.addEventListener('resize', this.handleResize);
  }

  public updateRocket(
    rocket: Rocket,
    elapsedSeconds: number,
    orbit: OrbitPrediction = EMPTY_ORBIT,
  ): void {
    this.rocketModel.position.copy(this.toThree(rocket.position));
    this.rocketModel.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      this.toThree(rocket.orientation).normalize(),
    );
    this.rocketModel.scale.setScalar(
      this.cameraController.isMapView
        ? Math.max(1, this.cameraController.distance / 400)
        : 1,
    );
    this.upperStageModel.position.y =
      rocket.activeStageIndex === 0 ? 3.5 : 0;
    this.decoupler.visible = rocket.activeStageIndex === 0;

    if (rocket.detachedStage) {
      if (this.boosterModel.parent !== this.scene) {
        this.scene.add(this.boosterModel);
      }
      this.boosterModel.position.copy(this.toThree(rocket.detachedStage.position));
      this.boosterModel.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        this.toThree(rocket.detachedStage.orientation).normalize(),
      );
      this.boosterModel.scale.setScalar(
        this.cameraController.isMapView
          ? Math.max(1, this.cameraController.distance / 400)
          : 1,
      );
    }

    const flameLength =
      rocket.thrust > 0
        ? 1 +
          rocket.throttle * (0.75 + Math.sin(elapsedSeconds * 34) * 0.12)
        : 0.01;
    const flameWidth = 0.65 + rocket.throttle * 0.25;
    const engineFlame =
      rocket.activeStageIndex === 0
        ? this.boosterFlame
        : this.upperStageFlame;
    const engineFlameMaterial =
      rocket.activeStageIndex === 0
        ? this.boosterFlameMaterial
        : this.upperStageFlameMaterial;
    this.boosterFlame.visible = rocket.activeStageIndex === 0;
    this.upperStageFlame.visible = rocket.activeStageIndex === 1;
    engineFlame.scale.set(flameWidth, flameLength, flameWidth);
    engineFlameMaterial.opacity =
      rocket.thrust > 0 ? 0.72 + Math.random() * 0.25 : 0;

    this.reentryGlow.visible = rocket.reentryHeat > 0.015;
    this.reentryGlowMaterial.opacity = rocket.reentryHeat * 0.36;
    this.reentryGlow.scale.setScalar(1 + rocket.reentryHeat * 0.6);
    this.updateOrbit(orbit);
    const markerScale = this.cameraController.isMapView
      ? this.cameraController.distance / 6_000
      : 1;
    this.updateOrbitMarker(
      this.apoapsisMarker,
      orbit.apoapsis,
      'AP',
      markerScale,
    );
    this.updateOrbitMarker(
      this.periapsisMarker,
      orbit.periapsis,
      'PE',
      markerScale,
    );
    this.cameraController.includeOrbitExtent(orbit.maxRadius);
    this.cameraController.update(this.rocketModel.position);
  }

  public setMapView(enabled: boolean, orbitExtent: number): void {
    this.cameraController.setMapView(enabled, orbitExtent);
  }

  public render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  public dispose(): void {
    window.removeEventListener('resize', this.handleResize);
    this.cameraController.dispose();
    this.renderer.dispose();
    this.container.replaceChildren();
  }

  private createPlanet(planet: Planet): THREE.Mesh {
    const geometry = new THREE.SphereGeometry(planet.radius, 96, 64);
    const material = new THREE.MeshStandardMaterial({
      map: this.createProceduralEarthTexture(),
      roughness: 0.92,
      metalness: 0,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = 'Earth';
    mesh.rotation.z = Math.PI / 2;

    void fetch('/textures/earth.jpg', { method: 'HEAD' })
      .then((response) => {
        if (!response.ok) return;
        new THREE.TextureLoader().load('/textures/earth.jpg', (texture) => {
          texture.colorSpace = THREE.SRGBColorSpace;
          material.map = texture;
          material.needsUpdate = true;
        });
      })
      .catch(() => undefined);

    return mesh;
  }

  private createProceduralEarthTexture(): THREE.CanvasTexture {
    const width = 1024;
    const height = 512;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Unable to create the procedural Earth texture.');

    const image = context.createImageData(width, height);
    for (let y = 0; y < height; y += 1) {
      const latitude = (y / height) * Math.PI - Math.PI / 2;
      for (let x = 0; x < width; x += 1) {
        const longitude = (x / width) * Math.PI * 2 - Math.PI;
        const continentField =
          Math.sin(longitude * 2.1 + Math.cos(latitude * 3.2)) * 0.48 +
          Math.cos(latitude * 4.3 - longitude * 1.25) * 0.32 +
          Math.sin(longitude * 5.4 + latitude * 2.1) * 0.2;
        const polar = Math.abs(latitude) > 1.22;
        const land = continentField > 0.12;
        const index = (y * width + x) * 4;
        const color = polar
          ? [210, 224, 231]
          : land
            ? [Math.round(75 + Math.max(0, latitude) * 23), 116, 72]
            : [Math.round(18 + (Math.cos(latitude) + 1) * 7), 76, 126];
        image.data[index] = color[0];
        image.data[index + 1] = color[1];
        image.data[index + 2] = color[2];
        image.data[index + 3] = 255;
      }
    }
    context.putImageData(image, 0, 0);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  private createAtmosphere(planet: Planet): THREE.Mesh {
    const atmosphere = new THREE.Mesh(
      new THREE.SphereGeometry(planet.radius * 1.018, 96, 64),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.BackSide,
        blending: THREE.AdditiveBlending,
        vertexShader: `
          varying vec3 vNormal;
          varying vec3 vViewDirection;
          void main() {
            vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
            vNormal = normalize(normalMatrix * normal);
            vViewDirection = normalize(-viewPosition.xyz);
            gl_Position = projectionMatrix * viewPosition;
          }
        `,
        fragmentShader: `
          varying vec3 vNormal;
          varying vec3 vViewDirection;
          void main() {
            float rim = pow(1.0 - max(dot(normalize(vNormal), normalize(vViewDirection)), 0.0), 3.0);
            gl_FragColor = vec4(0.18, 0.48, 1.0, rim * 0.55);
          }
        `,
      }),
    );
    atmosphere.name = 'Atmosphere';
    return atmosphere;
  }

  private createLaunchpad(): THREE.Group {
    const pad = new THREE.Group();
    pad.name = 'Launchpad';
    const surface = new THREE.Mesh(
      new THREE.CylinderGeometry(11, 12, 1.4, 12),
      new THREE.MeshStandardMaterial({ color: 0x565e68, roughness: 0.72 }),
    );
    surface.position.set(0, EARTH_RADIUS_M - 0.7, 0);
    pad.add(surface);

    const markings = new THREE.Mesh(
      new THREE.CylinderGeometry(7.5, 7.5, 0.04, 4),
      new THREE.MeshBasicMaterial({ color: 0xe9a64a, wireframe: true }),
    );
    markings.position.set(0, EARTH_RADIUS_M + 0.02, 0);
    pad.add(markings);

    for (const [x, z] of [[-8, -8], [-8, 8], [8, -8], [8, 8]]) {
      const tower = new THREE.Mesh(
        new THREE.BoxGeometry(1.4, 17, 1.4),
        new THREE.MeshStandardMaterial({ color: 0x87919b, metalness: 0.55 }),
      );
      tower.position.set(x, EARTH_RADIUS_M + 8.5, z);
      pad.add(tower);
    }
    return pad;
  }

  private createRocket(): {
    group: THREE.Group;
    booster: THREE.Group;
    upperStage: THREE.Group;
    decoupler: THREE.Mesh;
    boosterFlame: THREE.Mesh;
    boosterFlameMaterial: THREE.MeshBasicMaterial;
    upperStageFlame: THREE.Mesh;
    upperStageFlameMaterial: THREE.MeshBasicMaterial;
    reentryGlow: THREE.Mesh;
    reentryGlowMaterial: THREE.MeshBasicMaterial;
  } {
    const group = new THREE.Group();
    group.name = 'Rocket';
    const booster = new THREE.Group();
    booster.name = 'Stage 1 booster tank';
    booster.position.y =
      -(ROCKET_HEIGHT_M - ROCKET_BOOSTER_STAGE_HEIGHT_M) / 2;
    const boosterMaterial = new THREE.MeshStandardMaterial({
      color: 0xc3cbd3,
      metalness: 0.5,
      roughness: 0.38,
    });
    const boosterTank = new THREE.Mesh(
      new THREE.CylinderGeometry(1.35, 1.5, 5.7, 16),
      boosterMaterial,
    );
    booster.add(boosterTank);

    for (let index = 0; index < 4; index += 1) {
      const fin = new THREE.Mesh(
        new THREE.BoxGeometry(0.3, 1.8, 2.1),
        new THREE.MeshStandardMaterial({ color: 0xb83a34, metalness: 0.3 }),
      );
      fin.position.set(0, -2.45, 1.2);
      fin.rotation.y = (index * Math.PI) / 2;
      booster.add(fin);
    }

    const boosterBand = new THREE.Mesh(
      new THREE.CylinderGeometry(1.53, 1.53, 0.42, 16),
      new THREE.MeshStandardMaterial({ color: 0xc43e36, metalness: 0.4 }),
    );
    boosterBand.position.y = 2.65;
    booster.add(boosterBand);
    const boosterNozzle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.72, 0.95, 1, 12),
      new THREE.MeshStandardMaterial({ color: 0x596573, metalness: 0.65 }),
    );
    boosterNozzle.position.y = -3.25;
    booster.add(boosterNozzle);

    const upperStage = new THREE.Group();
    upperStage.name = 'Stage 2 upper tank and capsule';
    upperStage.position.y =
      (ROCKET_HEIGHT_M - ROCKET_UPPER_STAGE_HEIGHT_M) / 2;
    const upperTank = new THREE.Mesh(
      new THREE.CylinderGeometry(1.12, 1.28, 4, 16),
      new THREE.MeshStandardMaterial({
        color: 0xe2e7ec,
        metalness: 0.42,
        roughness: 0.34,
      }),
    );
    upperTank.position.y = -1.5;
    upperStage.add(upperTank);
    const capsule = new THREE.Mesh(
      new THREE.CylinderGeometry(0.88, 1.12, 1.1, 16),
      new THREE.MeshStandardMaterial({ color: 0xe9a64a, metalness: 0.38 }),
    );
    capsule.position.y = 1;
    upperStage.add(capsule);
    const capsuleNose = new THREE.Mesh(
      new THREE.ConeGeometry(0.88, 2.1, 16),
      new THREE.MeshStandardMaterial({ color: 0xc43e36, metalness: 0.3 }),
    );
    capsuleNose.position.y = 2.55;
    upperStage.add(capsuleNose);
    const viewport = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0x6bbbe7 }),
    );
    viewport.position.set(0, 1.25, 1.03);
    upperStage.add(viewport);
    const vacuumNozzle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.38, 0.72, 0.85, 12),
      new THREE.MeshStandardMaterial({ color: 0x596573, metalness: 0.7 }),
    );
    vacuumNozzle.position.y = -3.85;
    upperStage.add(vacuumNozzle);

    const decoupler = new THREE.Mesh(
      new THREE.CylinderGeometry(1.54, 1.54, 0.45, 16),
      new THREE.MeshStandardMaterial({ color: 0x65727e, metalness: 0.72 }),
    );
    decoupler.position.y = -0.9;

    const createFlame = (): {
      mesh: THREE.Mesh;
      material: THREE.MeshBasicMaterial;
    } => {
      const material = new THREE.MeshBasicMaterial({
        color: 0xff7a22,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(
        new THREE.ConeGeometry(0.8, 3.5, 12),
        material,
      );
      mesh.rotation.z = Math.PI;
      return { mesh, material };
    };
    const boosterFlame = createFlame();
    boosterFlame.mesh.position.y = -3.9;
    booster.add(boosterFlame.mesh);
    const upperStageFlame = createFlame();
    upperStageFlame.mesh.position.y = -4.45;
    upperStage.add(upperStageFlame.mesh);

    const reentryGlowMaterial = new THREE.MeshBasicMaterial({
      color: 0xff542b,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const reentryGlow = new THREE.Mesh(
      new THREE.SphereGeometry(2.4, 16, 12),
      reentryGlowMaterial,
    );
    reentryGlow.visible = false;

    group.add(booster, upperStage, decoupler, reentryGlow);
    return {
      group,
      booster,
      upperStage,
      decoupler,
      boosterFlame: boosterFlame.mesh,
      boosterFlameMaterial: boosterFlame.material,
      upperStageFlame: upperStageFlame.mesh,
      upperStageFlameMaterial: upperStageFlame.material,
      reentryGlow,
      reentryGlowMaterial,
    };
  }

  private updateOrbit(orbit: OrbitPrediction): void {
    for (let index = 0; index < orbit.points.length; index += 1) {
      const point = orbit.points[index];
      this.trajectoryPositions.setXYZ(index, point.x, point.y, point.z);
    }
    this.trajectoryPositions.needsUpdate = orbit.points.length > 0;
    this.trajectoryLine.geometry.setDrawRange(0, orbit.points.length);
    this.trajectoryLine.visible = orbit.points.length > 1;
    if (orbit.points.length > 1) {
      this.trajectoryLine.geometry.computeBoundingSphere();
    }
  }

  private createOrbitMarker(label: string, color: string): OrbitMarkerVisual {
    const group = new THREE.Group();
    const marker = new THREE.Mesh(
      new THREE.SphereGeometry(18, 12, 10),
      new THREE.MeshBasicMaterial({ color }),
    );
    group.add(marker);

    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Unable to create an orbital marker label.');
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: texture,
        transparent: true,
        depthTest: false,
      }),
    );
    sprite.scale.set(420, 105, 1);
    sprite.position.y = 90;
    group.add(sprite);
    group.visible = false;
    return { group, sprite, label, color };
  }

  private updateOrbitMarker(
    visual: OrbitMarkerVisual,
    marker: OrbitMarker | null,
    prefix: string,
    mapScale: number,
  ): void {
    visual.group.visible = marker !== null;
    if (!marker) return;

    visual.group.position.copy(this.toThree(marker.position));
    visual.group.scale.setScalar(Math.max(1, mapScale));
    const altitude =
      marker.altitude >= 1_000
        ? `${(marker.altitude / 1_000).toFixed(1)} km`
        : `${Math.round(marker.altitude)} m`;
    const label = `${prefix}  ${altitude}`;
    if (visual.label === label) return;

    visual.label = label;
    const texture = visual.sprite.material.map;
    const canvas = texture?.image;
    const context = canvas instanceof HTMLCanvasElement
      ? canvas.getContext('2d')
      : null;
    if (!context || !texture) return;

    context.clearRect(0, 0, canvas.width, canvas.height);
    context.globalAlpha = 0.86;
    context.fillStyle = '#07101c';
    context.fillRect(6, 12, canvas.width - 12, canvas.height - 24);
    context.globalAlpha = 1;
    context.strokeStyle = visual.color;
    context.lineWidth = 5;
    context.strokeRect(6, 12, canvas.width - 12, canvas.height - 24);
    context.fillStyle = '#edf4ff';
    context.font = '500 42px ui-monospace, monospace';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(label, canvas.width / 2, canvas.height / 2);
    texture.needsUpdate = true;
  }

  private addStars(): void {
    const positions = new Float32Array(2_400 * 3);
    for (let index = 0; index < positions.length; index += 3) {
      const radius = 30_000 + Math.random() * 45_000;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[index] = radius * Math.sin(phi) * Math.cos(theta);
      positions[index + 1] = radius * Math.cos(phi);
      positions[index + 2] = radius * Math.sin(phi) * Math.sin(theta);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    const stars = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({ color: 0xc8d7ff, size: 18, sizeAttenuation: true }),
    );
    this.scene.add(stars);
  }

  private toThree(vector: Vector3): THREE.Vector3 {
    return new THREE.Vector3(vector.x, vector.y, vector.z);
  }

  private handleResize = (): void => {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  };
}
