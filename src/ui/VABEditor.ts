import * as THREE from 'three';
import {
  PART_CATEGORIES,
  PARTS_CATALOG,
  getPartDefinition,
} from '../data/partsCatalog';
import type { PartCategory } from '../data/partsCatalog';
import {
  createDefaultRocketDesign,
  createRocketDesign,
} from '../entities/RocketDesign';
import type { RocketDesign } from '../entities/RocketDesign';

const CATEGORY_LABELS: Record<PartCategory, string> = {
  Command: 'COMMAND',
  FuelTank: 'FUEL TANKS',
  Engine: 'ENGINES',
  Decoupler: 'DECOUPLERS',
  Aero: 'AERODYNAMICS',
};

const GRID_SIZE = 0.25;
const SEA_LEVEL_GRAVITY = 9.80665;

export class VABEditor {
  private readonly root: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly rocketModel = new THREE.Group();
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();
  private readonly totalMass: HTMLElement;
  private readonly totalFuel: HTMLElement;
  private readonly twr: HTMLElement;
  private readonly stagesReadout: HTMLElement;
  private readonly stackList: HTMLElement;
  private readonly launchButton: HTMLButtonElement;
  private readonly notification: HTMLElement;
  private readonly partIds: string[];
  private launchHandler: ((design: RocketDesign) => void) | null = null;
  private animationFrame = 0;
  private notificationTimeout = 0;
  private readonly resizeObserver: ResizeObserver;

  public constructor(
    container: HTMLElement,
    initialDesign: RocketDesign = createDefaultRocketDesign(),
  ) {
    this.partIds = initialDesign.parts.map((part) => part.partId);
    this.root = document.createElement('section');
    this.root.className = 'vab-screen';
    this.root.innerHTML = `
      <header class="vab-header">
        <div class="vab-title">
          <span class="brand-mark">S</span>
          <span>VEHICLE ASSEMBLY BUILDING<small>ORBITAL SYSTEMS · BAY 04</small></span>
        </div>
        <div class="vab-engineering">
          <div class="vab-stat"><span>TOTAL MASS</span><strong id="vab-mass">0.00 <small>t</small></strong></div>
          <div class="vab-stat"><span>SEA-LEVEL TWR</span><strong id="vab-twr">0.00</strong></div>
          <div class="vab-stat"><span>FUEL MASS</span><strong id="vab-fuel">0.00 <small>t</small></strong></div>
        </div>
      </header>
      <aside class="vab-palette">
        <div class="vab-panel-title"><span>PARTS CATALOG</span><small>CLICK TO ADD</small></div>
        <div id="vab-parts"></div>
        <div class="vab-tip">CLICK A ROCKET PART TO REMOVE IT</div>
      </aside>
      <main class="vab-workspace">
        <div class="vab-bay-label"><i></i> VEHICLE ASSEMBLY BAY <span>GRID SNAP · ${GRID_SIZE.toFixed(2)} M</span></div>
        <div id="vab-canvas"></div>
        <div class="vab-stack-hint">BUILD TOP TO BOTTOM <span>RIGHT-CLICK PART TO REMOVE</span></div>
      </main>
      <aside class="vab-staging">
        <div class="vab-panel-title"><span>STAGING</span><small>ENGINE-BASED</small></div>
        <div id="vab-stages"></div>
        <div class="vab-stack-title">VEHICLE STACK <small id="vab-part-count">0 PARTS</small></div>
        <ol id="vab-stack"></ol>
        <button id="vab-launch" class="vab-launch" type="button">LAUNCH VEHICLE <span>→</span></button>
      </aside>
      <div class="vab-notification" id="vab-notification" role="status"></div>
    `;
    container.append(this.root);

    this.totalMass = this.requireElement('vab-mass');
    this.totalFuel = this.requireElement('vab-fuel');
    this.twr = this.requireElement('vab-twr');
    this.stagesReadout = this.requireElement('vab-stages');
    this.stackList = this.requireElement('vab-stack');
    this.launchButton = this.requireButton('vab-launch');
    this.notification = this.requireElement('vab-notification');

    const canvasContainer = this.requireElement('vab-canvas');
    this.scene.background = new THREE.Color(0x080e17);
    this.camera = new THREE.PerspectiveCamera(
      42,
      Math.max(canvasContainer.clientWidth, 1) /
        Math.max(canvasContainer.clientHeight, 1),
      0.1,
      1_000,
    );
    this.camera.position.set(17, 15, 24);
    this.camera.lookAt(0, 3, 0);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(
      canvasContainer.clientWidth,
      canvasContainer.clientHeight,
    );
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    canvasContainer.append(this.renderer.domElement);

    this.scene.add(new THREE.HemisphereLight(0xb9d8ff, 0x15121c, 1.5));
    const workLight = new THREE.DirectionalLight(0xffedca, 2.7);
    workLight.position.set(-12, 20, 10);
    this.scene.add(workLight);
    this.createHangar();
    this.scene.add(this.rocketModel);
    this.createPalette();
    this.root.addEventListener('contextmenu', this.handleContextMenu);
    this.renderer.domElement.addEventListener(
      'contextmenu',
      this.handleCanvasContextMenu,
    );
    this.launchButton.addEventListener('click', this.launch);
    this.resizeObserver = new ResizeObserver(this.resize);
    this.resizeObserver.observe(canvasContainer);
    this.renderDesign();
    this.animate();
  }

  public setLaunchHandler(handler: (design: RocketDesign) => void): void {
    this.launchHandler = handler;
  }

  public dispose(): void {
    cancelAnimationFrame(this.animationFrame);
    window.clearTimeout(this.notificationTimeout);
    this.resizeObserver.disconnect();
    this.root.removeEventListener('contextmenu', this.handleContextMenu);
    this.renderer.domElement.removeEventListener(
      'contextmenu',
      this.handleCanvasContextMenu,
    );
    this.launchButton.removeEventListener('click', this.launch);
    this.scene.traverse((object) => {
      if (object instanceof THREE.Mesh || object instanceof THREE.Line) {
        object.geometry.dispose();
        const materials = Array.isArray(object.material)
          ? object.material
          : [object.material];
        for (const material of materials) {
          if (material instanceof THREE.Material) {
            if ('map' in material && material.map instanceof THREE.Texture) {
              material.map.dispose();
            }
            material.dispose();
          }
        }
      }
    });
    this.renderer.dispose();
    this.root.remove();
  }

  private createPalette(): void {
    const palette = this.requireElement('vab-parts');
    for (const category of PART_CATEGORIES) {
      const section = document.createElement('section');
      section.className = 'vab-category';
      section.innerHTML = `<h2>${CATEGORY_LABELS[category]}</h2>`;
      for (const part of PARTS_CATALOG.filter(
        (candidate) => candidate.category === category,
      )) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'vab-part';
        button.dataset.partId = part.id;
        button.innerHTML = `
          <i style="--part-color:#${part.color.toString(16).padStart(6, '0')}"></i>
          <span>${part.name}<small>${part.mass.toLocaleString()} KG · ${part.height.toFixed(1)} M</small></span>
          <b>+</b>
        `;
        button.addEventListener('click', () => this.addPart(part.id));
        section.append(button);
      }
      palette.append(section);
    }
  }

  private createHangar(): void {
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(60, 70),
      new THREE.MeshStandardMaterial({
        color: 0x111a26,
        metalness: 0.28,
        roughness: 0.7,
      }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.07;
    this.scene.add(floor);

    const gridPoints: THREE.Vector3[] = [];
    for (let x = -10; x <= 10; x += 1) {
      gridPoints.push(new THREE.Vector3(x, 0, -26));
      gridPoints.push(new THREE.Vector3(x, 0, 26));
    }
    for (let z = -26; z <= 26; z += 1) {
      gridPoints.push(new THREE.Vector3(-10, 0, z));
      gridPoints.push(new THREE.Vector3(10, 0, z));
    }
    const gridGeometry = new THREE.BufferGeometry().setFromPoints(gridPoints);
    const grid = new THREE.LineSegments(
      gridGeometry,
      new THREE.LineBasicMaterial({ color: 0x293848, transparent: true, opacity: 0.8 }),
    );
    this.scene.add(grid);

    for (const x of [-10.5, 10.5]) {
      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(0.35, 40, 0.35),
        new THREE.MeshStandardMaterial({ color: 0x273442, metalness: 0.7 }),
      );
      rail.position.set(x, 19.9, 0);
      this.scene.add(rail);
      for (let y = 1; y < 40; y += 2) {
        const marker = new THREE.Mesh(
          new THREE.BoxGeometry(0.5, 0.045, 0.05),
          new THREE.MeshBasicMaterial({ color: 0x64768a }),
        );
        marker.position.set(x > 0 ? x - 0.28 : x + 0.28, y, 0);
        this.scene.add(marker);
      }
    }

    const verticalGridPoints: THREE.Vector3[] = [];
    for (let y = 0; y <= 40; y += 2) {
      verticalGridPoints.push(new THREE.Vector3(0, y, -0.06));
      verticalGridPoints.push(new THREE.Vector3(0, y, -0.06));
      verticalGridPoints.push(new THREE.Vector3(-9, y, -0.06));
      verticalGridPoints.push(new THREE.Vector3(9, y, -0.06));
    }
    const verticalGrid = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(verticalGridPoints),
      new THREE.LineBasicMaterial({ color: 0x41586e, transparent: true, opacity: 0.7 }),
    );
    this.scene.add(verticalGrid);
  }

  private addPart(partId: string): void {
    if (this.partIds.length >= 24) {
      this.showMessage('ASSEMBLY LIMIT · REMOVE A PART FIRST');
      return;
    }
    const category = getPartDefinition(partId).category;
    if (category === 'Command' || partId === 'nose-cone') {
      this.partIds.unshift(partId);
    } else {
      this.partIds.push(partId);
    }
    this.renderDesign();
  }

  private removePart(index: number): void {
    if (this.partIds.length <= 1) {
      this.showMessage('ADD ANOTHER PART BEFORE REMOVING THIS ONE');
      return;
    }
    this.partIds.splice(index, 1);
    this.renderDesign();
  }

  private renderDesign(): void {
    this.clearRocketModel();
    const design = this.currentDesign();
    let totalMass = 0;
    let totalFuel = 0;
    let totalThrust = 0;
    for (const stage of design.stages) {
      totalMass += stage.dryMass + stage.maxFuel;
      totalFuel += stage.maxFuel;
      totalThrust += stage.maxThrust;

      const group = new THREE.Group();
      group.name = stage.name;
      group.position.y = stage.geometryCenterY;
      for (const instance of stage.parts) {
        const definition = getPartDefinition(instance.partId);
        const mesh = this.createPartMesh(definition);
        mesh.position.y = instance.y - stage.geometryCenterY;
        mesh.userData.partIndex = instance.instanceId;
        group.add(mesh);
      }
      this.rocketModel.add(group);
    }

    this.stagesReadout.replaceChildren();
    for (const [stageIndex, stage] of design.stages.entries()) {
      const engine = stage.parts
        .map((part) => getPartDefinition(part.partId))
        .find((part) => part.category === 'Engine');
      const stageElement = document.createElement('div');
      stageElement.className = 'vab-stage';
      stageElement.innerHTML = `
        <span class="vab-stage-number">${String(stageIndex + 1).padStart(2, '0')}</span>
        <span><strong>STAGE ${stageIndex + 1}</strong><small>${engine?.name ?? 'NO ENGINE'} · ${stage.maxFuel.toLocaleString()} KG FUEL</small></span>
        <b>${(stage.maxThrust / 1_000).toFixed(0)} KN</b>
      `;
      this.stagesReadout.append(stageElement);
    }

    const twr = totalMass > 0
      ? totalThrust / (totalMass * SEA_LEVEL_GRAVITY)
      : 0;
    this.totalMass.innerHTML = `${(totalMass / 1_000).toFixed(2)} <small>t</small>`;
    this.totalFuel.innerHTML = `${(totalFuel / 1_000).toFixed(2)} <small>t</small>`;
    this.twr.textContent = twr.toFixed(2);
    this.twr.classList.toggle('below-thrust', twr < 1);
    this.renderStack();
    const maxY = design.height;
    this.camera.position.set(
      Math.max(12, maxY * 0.78),
      maxY * 0.65 + 7,
      Math.max(18, maxY * 1.1),
    );
    this.camera.lookAt(0, maxY / 2, 0);
    this.camera.far = Math.max(1_000, maxY * 20);
    this.camera.updateProjectionMatrix();
  }

  private createPartMesh(
    definition: ReturnType<typeof getPartDefinition>,
  ): THREE.Group {
    const group = new THREE.Group();
    const material = new THREE.MeshStandardMaterial({
      color: definition.color,
      metalness: 0.42,
      roughness: 0.38,
    });
    let mesh: THREE.Mesh;
    if (definition.category === 'Command') {
      mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(
          definition.radius * 0.86,
          definition.radius,
          definition.height * 0.65,
          16,
        ),
        material,
      );
      const capsuleTop = new THREE.Mesh(
        new THREE.ConeGeometry(
          definition.radius * 0.86,
          definition.height * 0.35,
          16,
        ),
        material,
      );
      capsuleTop.position.y = definition.height * 0.5;
      group.add(capsuleTop);
    } else if (definition.id === 'nose-cone') {
      mesh = new THREE.Mesh(
        new THREE.ConeGeometry(definition.radius, definition.height, 16),
        material,
      );
    } else if (definition.category === 'Engine') {
      mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(
          definition.radius * 0.72,
          definition.radius,
          definition.height,
          16,
        ),
        material,
      );
    } else if (definition.category === 'Decoupler') {
      mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(
          definition.radius,
          definition.radius,
          definition.height,
          16,
        ),
        material,
      );
    } else {
      mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(
          definition.radius * 0.9,
          definition.radius,
          definition.height,
          16,
        ),
        material,
      );
    }
    group.userData.partIndex = -1;
    group.add(mesh);

    if (definition.category === 'Aero' && definition.id === 'stability-fin') {
      for (let index = 0; index < 4; index += 1) {
        const fin = new THREE.Mesh(
          new THREE.BoxGeometry(0.18, 1.4, 1.35),
          material,
        );
        fin.position.set(0, -definition.height / 2, definition.radius * 0.8);
        fin.rotation.y = (index * Math.PI) / 2;
        group.add(fin);
      }
    }
    return group;
  }

  private renderStack(): void {
    this.stackList.replaceChildren();
    const partCount = this.requireElement('vab-part-count');
    partCount.textContent = `${this.partIds.length} PART${this.partIds.length === 1 ? '' : 'S'}`;
    for (const [index, partId] of this.partIds.entries()) {
      const part = getPartDefinition(partId);
      const item = document.createElement('li');
      item.innerHTML = `
        <span>${String(index + 1).padStart(2, '0')}</span>
        <i style="--part-color:#${part.color.toString(16).padStart(6, '0')}"></i>
        <strong>${part.name}</strong>
        <button type="button" aria-label="Remove ${part.name}">×</button>
      `;
      item.addEventListener('click', (event) => {
        if ((event.target as HTMLElement).closest('button')) {
          this.removePart(index);
        }
      });
      item.addEventListener('contextmenu', (event) => {
        event.preventDefault();
        this.removePart(index);
      });
      this.stackList.append(item);
    }
  }

  private currentDesign(): RocketDesign {
    return createRocketDesign(this.partIds);
  }

  private launch = (): void => {
    if (this.partIds.length === 0) {
      this.showMessage('ADD ROCKET PARTS BEFORE LAUNCH');
      return;
    }
    if (!this.partIds.some((partId) => getPartDefinition(partId).category === 'Command')) {
      this.showMessage('ADD A COMMAND CAPSULE BEFORE LAUNCH');
      return;
    }
    if (!this.partIds.some((partId) => getPartDefinition(partId).category === 'Engine')) {
      this.showMessage('ADD AN ENGINE BEFORE LAUNCH');
      return;
    }
    this.launchHandler?.(this.currentDesign());
  };

  private showMessage(message: string): void {
    this.notification.textContent = message;
    this.notification.classList.add('visible');
    window.clearTimeout(this.notificationTimeout);
    this.notificationTimeout = window.setTimeout(
      () => this.notification.classList.remove('visible'),
      2_000,
    );
  }

  private clearRocketModel(): void {
    for (const child of [...this.rocketModel.children]) {
      child.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        object.geometry.dispose();
        const materials = Array.isArray(object.material)
          ? object.material
          : [object.material];
        for (const material of materials) material.dispose();
      });
      this.rocketModel.remove(child);
    }
  }

  private animate = (): void => {
    this.rocketModel.rotation.y += 0.0014;
    this.renderer.render(this.scene, this.camera);
    this.animationFrame = requestAnimationFrame(this.animate);
  };

  private resize = (): void => {
    const canvasContainer = this.requireElement('vab-canvas');
    const width = Math.max(canvasContainer.clientWidth, 1);
    const height = Math.max(canvasContainer.clientHeight, 1);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

  private handleContextMenu = (event: MouseEvent): void => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const partId = target.closest<HTMLElement>('[data-part-id]')?.dataset.partId;
    if (!partId) return;
    event.preventDefault();
    const partIndex = this.partIds.lastIndexOf(partId);
    if (partIndex >= 0) this.removePart(partIndex);
  };

  private handleCanvasContextMenu = (event: MouseEvent): void => {
    event.preventDefault();
    const bounds = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set(
      ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
      -((event.clientY - bounds.top) / bounds.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(this.pointer, this.camera);
    for (const intersection of this.raycaster.intersectObject(
      this.rocketModel,
      true,
    )) {
      let candidate: THREE.Object3D | null = intersection.object;
      while (candidate && candidate !== this.rocketModel) {
        const index: unknown = candidate.userData.partIndex;
        if (typeof index === 'number' && index >= 0) {
          this.removePart(index);
          return;
        }
        candidate = candidate.parent;
      }
    }
  };

  private requireElement(id: string): HTMLElement {
    const element = this.root.querySelector<HTMLElement>(`#${id}`);
    if (!element) throw new Error(`VAB element #${id} is missing.`);
    return element;
  }

  private requireButton(id: string): HTMLButtonElement {
    const button = this.root.querySelector<HTMLButtonElement>(`#${id}`);
    if (!button) throw new Error(`VAB button #${id} is missing.`);
    return button;
  }
}
