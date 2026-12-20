import * as THREE from 'three';
import { EARTH_RADIUS_M, ROCKET_HEIGHT_M } from '../core/Constants';
import { Planet } from '../entities/Planet';
import { Rocket } from '../entities/Rocket';
import { Vector3 } from '../physics/Vector3';
import { CameraController } from './CameraController';

export class SceneManager {
  public readonly scene = new THREE.Scene();
  public readonly camera: THREE.PerspectiveCamera;
  public readonly renderer: THREE.WebGLRenderer;
  public readonly cameraController: CameraController;
  private readonly rocketModel: THREE.Group;
  private readonly flame: THREE.Mesh;
  private readonly flameMaterial: THREE.MeshBasicMaterial;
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
    this.flame = builtRocket.flame;
    this.flameMaterial = builtRocket.flameMaterial;
    this.scene.add(this.rocketModel);
    this.cameraController = new CameraController(
      this.camera,
      this.renderer.domElement,
    );
    this.updateRocket(rocket, 0);
    window.addEventListener('resize', this.handleResize);
  }

  public updateRocket(rocket: Rocket, elapsedSeconds: number): void {
    this.rocketModel.position.copy(this.toThree(rocket.position));
    this.rocketModel.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      this.toThree(rocket.orientation).normalize(),
    );

    const flameLength = rocket.thrust > 0
      ? 1 + rocket.throttle * (0.75 + Math.sin(elapsedSeconds * 34) * 0.12)
      : 0.01;
    this.flame.scale.set(0.65 + rocket.throttle * 0.25, flameLength, 0.65 + rocket.throttle * 0.25);
    this.flameMaterial.opacity = rocket.thrust > 0 ? 0.72 + Math.random() * 0.25 : 0;
    this.cameraController.update(this.rocketModel.position);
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
    flame: THREE.Mesh;
    flameMaterial: THREE.MeshBasicMaterial;
  } {
    const group = new THREE.Group();
    group.name = 'Rocket';
    const hullMaterial = new THREE.MeshStandardMaterial({
      color: 0xe2e7ec,
      metalness: 0.42,
      roughness: 0.34,
    });
    const hull = new THREE.Mesh(
      new THREE.CylinderGeometry(1.25, 1.5, ROCKET_HEIGHT_M - 2, 16),
      hullMaterial,
    );
    hull.position.y = 0;
    group.add(hull);

    const nose = new THREE.Mesh(
      new THREE.ConeGeometry(1.25, 2.2, 16),
      new THREE.MeshStandardMaterial({ color: 0xc43e36, metalness: 0.25, roughness: 0.4 }),
    );
    nose.position.y = ROCKET_HEIGHT_M / 2 - 0.9;
    group.add(nose);

    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(1.54, 1.54, 0.6, 16),
      new THREE.MeshStandardMaterial({ color: 0xc43e36, metalness: 0.4 }),
    );
    band.position.y = -ROCKET_HEIGHT_M / 2 + 5;
    group.add(band);

    for (let index = 0; index < 4; index += 1) {
      const fin = new THREE.Mesh(
        new THREE.BoxGeometry(0.3, 2.1, 1.9),
        new THREE.MeshStandardMaterial({ color: 0xb83a34, metalness: 0.25 }),
      );
      fin.position.set(0, -ROCKET_HEIGHT_M / 2 + 1.4, 1.1);
      fin.rotation.y = (index * Math.PI) / 2;
      group.add(fin);
    }

    const flameMaterial = new THREE.MeshBasicMaterial({
      color: 0xff7a22,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.8, 3.5, 12),
      flameMaterial,
    );
    flame.position.y = -ROCKET_HEIGHT_M / 2 - 1.6;
    flame.rotation.z = Math.PI;
    group.add(flame);

    return { group, flame, flameMaterial };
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
