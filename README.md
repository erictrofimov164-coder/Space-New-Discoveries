# Space — Flight Test 01

A browser-based 3D flight-test scene built with Vite, strict TypeScript, and Three.js.

## Run locally

```sh
npm install
npm run dev
```

`npm run build` runs the strict TypeScript check before creating the production build.

## Flight controls

- **Space** toggles engine ignition.
- **Shift / Ctrl** increases or decreases throttle while held.
- **W / S** pitch and **A / D** yaw.
- **Drag** to orbit the camera; use the **scroll wheel** to zoom.

## Simulation notes

The physics engine owns its own vector and motion types and advances with a fixed 1/120 s RK4 step. Earth uses a 6,000 m game-scale radius; its effective mass is scaled by the squared radius ratio so Newtonian gravity still gives approximately 9.81 m/s² at the surface. The rocket starts with 5,000 kg dry mass, 25,000 kg of propellant, and 600 kN maximum thrust. A local `public/textures/earth.jpg` replaces the generated Earth texture when present.
