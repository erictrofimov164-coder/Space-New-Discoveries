# Space — Flight Test 02

A browser-based 3D flight simulator built with Vite, strict TypeScript, and Three.js.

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
- **Enter** separates the booster and ignites the upper stage.
- **M** toggles the orbital map; use the **1x–100x** buttons or **, / .** to adjust time warp.
- **Drag** to orbit the camera; use the **scroll wheel** to zoom.

## Simulation notes

The physics engine owns its vector and motion types and advances with a fixed 1/120 s RK4 step. Earth uses a 6,000 m game-scale radius; its effective mass is scaled by the squared radius ratio so Newtonian gravity still gives approximately 9.81 m/s² at the surface. The two stages share 5,000 kg dry mass and 25,000 kg of propellant. Atmospheric density tapers to zero at a game-scaled 70 km altitude. Orbital elements and apsides are recomputed from the current state; open trajectories are displayed to a finite map-scale extent. A local `public/textures/earth.jpg` replaces the generated Earth texture when present.
