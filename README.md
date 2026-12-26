# Dead City Drive (DCD)

![Dead City Drive main menu](docs/night-intro.jpg)

Drive a 2014 Lamborghini Huracán LP 610-4 through a wet, 600 × 600 metre city at night. Select **New Game** or press **Enter** on the title screen. Options, Controls and Updates are also available here. The car starts facing Harbor Tunnel. Accelerate straight ahead to enter it, or slow down at the first intersection and turn onto the cross street.

![Actual browser capture of the default chase view with the Huracán](docs/night-drive.jpg)

## Run locally

From the directory containing this README, run

```sh
python3 -m http.server 8000
```
 d
Open [localhost:8000](http://localhost:8000/) in a browser with WebGL 2, hardware acceleration and import map support. Use HTTP because ES modules and local asset requests require an origin. Stop the server with Ctrl+C. The game needs no package installation, build step or internet connection. Three.js 0.174.0 and its matching addons are pinned to local files in the import map.

## Motel

From the starting lane, stop and press **X** to get out. Move the mouse left to turn. Cross the road to the orange **MOTEL** sign and walk up the central stairs. The flashlight narrows inside the motel. The stairs, hallway and rooms have flickering lights. The upstairs hall connects rooms **201**, **202** and **203**. Each has a different occupant, furnishings and lighting. You can return to the street by the same stairs.

![Motel across the street from spawn](docs/night-motel.jpg)

## City Garage and map

The green garage is on the right before the overhead Downtown sign. Drive across the curb and into the bay. The car parks automatically. Drag over the car to orbit, scroll to zoom, or select Front, Side or Rear.

![City Garage with the blue widebody fitted](docs/garage.jpg)

| Tab | Customization |
| --- | --- |
| Build | Pick a paint colour or apply a full kit. Factory restores original parts and stance. All presets keep the current body colour. |
| Body | Choose the hood, front and rear bumpers, fenders, skirts, diffuser, splitter, mirrors, headlights, taillights and spoiler. |
| Wheels | Choose rims separately for each axle. Set the rim finish, brake caliper colour and Pirelli, Michelin or Toyo Tires sidewall lettering. |
| Stance | Adjust ride height and rake in millimetres, plus track width and camber per axle. Positive rake raises the rear. Negative camber tips the wheel tops inward. |

For a [front bumper delete](docs/bumper-delete.jpg), choose **Body → Front bumper → Removed**. The splitter comes off with the bumper and returns when you refit it. You can remove the rear bumper, hood, mirrors and wing independently.

The Rocket Bunny and Liberty Walk options are original designs inspired by those styles. Harbor Special pairs a wide body and high wing with exposed rear hardware. Customization is visual. Tire lettering and stance leave traction, handling and collision bounds unchanged. Extreme combinations can cause clipping between tires and fenders.

Changes save in this browser under `harbor.customs.v1`. Older paint and rear bumper settings carry over. Press **Enter** or **Escape** to return to the car and hold **S** to reverse out.

Press **M** on foot or in the car for a paused, north-up map of the city. The green arrow marks your position. The map includes the motel, garage, tunnel, nearby infected and the parked car. Press **M** again or **Escape** to resume.

## Survive on foot

Stop the Lamborghini and press **X**. Infected are already in the street when the game starts. Several stand in the headlight beam. Watch for slow Walkers, fast Runners and long-haired female Screamers. Some infected sit in pools of blood beside building pillars and stay seated. Red dots mark infected. On foot, the minimap limits contacts to 60 metres. Return to the driver’s door and press **X** within 2.5 metres. Your health, ammunition, kills and the horde persist while you drive.

| Input | On foot |
| --- | --- |
| WASD / Shift | Move relative to the camera / sprint |
| Mouse movement | Turn freely. Esc releases the mouse. Click to recapture it. |
| Hold right mouse | Zoom into first-person iron sights. Release to return to third person. |
| Space | Jump |
| 1 / 2 | AK-47 / Desert Eagle |
| Left mouse | Hold for automatic rifle fire or click once per pistol shot |
| R | Reload from reserve, or restart after death |
| V | Switch camera shoulder |
| X | Enter the parked car when prompted |
| G | Pause and adjust settings |

Exiting puts you in third person. Both weapons have [aligned iron sights](docs/iron-sights.jpg). The cursor and hip-fire crosshair disappear while aiming. Opening the map or graphics panel releases aim.

You start with 100 health, 30 rifle rounds loaded and 120 in reserve. The Desert Eagle has its own 7-round magazine and 35 spare rounds, a louder report and stronger recoil. The car protects you from melee attacks. Gunshots and fast driving draw nearby infected. Reduce the maximum horde size, change rifle damage and fire rate, or disable storms under Graphics. Sound starts after keyboard or pointer interaction. The sky flashes during storms and some lights flicker.

## Drive

| Key | Action |
| --- | --- |
| X | Exit below 5 km/h |
| W / ↑ | Accelerate |
| S / ↓ | Brake, then reverse if held |
| A, D / ←, → | Steer |
| Space | Handbrake |
| R | Return to the starting lane |
| C | Switch between two chase distances |
| G or gear icon | Open or close graphics settings. Driving pauses while the panel is open. |
| Sun icon | Toggle daylight |
| F / Escape | Toggle fullscreen / exit fullscreen or close settings |

The north-up map shows the road grid and current heading. The speedometer reads km/h. The gear and tachometer estimate engine state from speed for visual feedback. The arcade model uses drag, speed-sensitive steering, four rotating wheels, box collisions and simulation substeps of at most 1/120 s. A segment test shortens the camera arm near solid structures. Drive over curbs to reach the sidewalks. Parked wrecks, poles, trees and buildings can stop the car. There is no traffic simulation, vehicle damage model or touch steering.

## Graphics and profiling

Medium is the default. In **G → Anti-aliasing**, Temporal uses eight subpixel offsets, reprojects history with camera and vehicle motion, and limits blending near changing silhouettes. Select SMAA for a sharper spatial filter if moving objects leave trails. Browsers without floating-point render targets use SMAA automatically. High enables full physical transmission on the car windows. Medium and Low use thin tinted glass with view-dependent transmission. Presets set the reflection paths, cloud budget, particle count, bloom, shadow map and render scale. Individual controls can override those choices.

| Preset | Scale | Reflections | Clouds | Particles | Shadows | Bloom |
| --- | --- | --- | --- | ---: | ---: | --- |
| Low | 0.75 | Environment | Off | 2,000 | 512 | Off |
| Medium | 1 | Environment + planar | ¼, 32 view × 4 light steps | 4,000 | 1024 | On |
| High | 1 | Environment + planar + SSR | ½, 48 view × 6 light steps | 8,000 | 2048 | On |

Resolution fractions apply to both dimensions. Planar and SSR passes default to half resolution. Graphics also has independent cloud and reflection resolution overrides, shadow resolution, volume step count, camera motion blur, chromatic aberration and ambient occlusion. Pixel ratio is capped at 1.5 before render scaling. Adaptive resolution steps down after three consecutive sampling windows below 46 FPS and up after six above 57 FPS. The multiplier stays between 0.6 and 1. Only small settings are saved to localStorage under `harbor.graphics.v1`. To restore defaults, remove that key and reload.

Press G and scroll to the bottom for the sampled frame time, draw calls, submitted triangles, texture count, buffer dimensions and vehicle status. Counts include offscreen draws across the frame. Texture count measures live Three.js textures, with no estimate of VRAM. Frame time measures animation callback cadence, including browser overhead. Disable adaptive resolution for comparisons. The View menu visualizes depth, reconstructed normals, SSR confidence and integrated cloud opacity. Selecting the last two runs the associated pass even when disabled for ordinary driving.

### Rendering paths and approximations

- `src/renderer.js` renders into linear targets with a depth texture, then composites atmosphere, soft particles, brightness-selected bloom, temporal antialiasing or SMAA, optional car-focused depth of field, speed-dependent radial blur, vignette and grain. The final pass performs the only ACES and sRGB conversion. Radial blur is a speed cue.
- `src/effects/reflections.js` builds a synthetic floating-point panorama and prefilters it with PMREM. The mirrored camera clips below the road and excludes the road and contact decal layer. The asphalt shader varies roughness, normals and Fresnel weighting. SSR uses a flat-road mask reconstructed from world height, view-space marching and binary refinement against scene depth. Edges and misses retain the underlying probe and planar shading. These are rasterization techniques. No hardware ray tracing or progressive still mode is included.
- `src/effects/depth.js` reconstructs view positions, integrates approximate height-dependent Beer–Lambert absorption per channel and adds in-scattering. Sky pixels have their own path. `src/effects/clouds.js` marches a bounded layer of animated trilinear 3D value noise, with multiscale coverage, erosion, jitter, secondary light samples, Henyey–Greenstein scattering and depth-aware upsampling. The background in the mirror is an approximation of the sky.
- `src/effects/particles.js` animates fixed seeds in shaders with time and vehicle transforms. Spray, dust, rain and brief throttle-lift exhaust flames use depth fades. Particles follow the car and have no persistent world-space history. With no floating-point color attachment support, rendering switches to RGBA8, skips PMREM and caps particles at 2,000. Highlight range and bloom are reduced. A failed effect shader triggers a simpler direct rendering path. Context restoration reloads the scene at spawn.
- `src/Architecture.js` builds chamfered towers with setbacks, roof equipment, street canopies, recessed glass, structural piers, floor bands and balconies. Nearby detail batches are culled by city block. The glass shader simulates tinted, furnished interiors with parallax, roughness variation, blinds and Fresnel response. The motel has walkable geometry. Most windows are visual effects.
- `src/Surfaces.js` generates shared 1024 × 1024 albedo, normal and packed occlusion, roughness and metallic textures. The car uses metallic flake shading, a clear coat and seam-normal smoothing. Pavement has a separate aggregate, crack, track and puddle treatment. Thin markings and distant reflections can still shimmer.
- `src/StreetLights.js` shares six nearby light sources among street, tunnel, motel and garage fixtures. Some bulbs flicker. At night, headlights, fixtures, emergency lights and the flashlight provide direct illumination. The sun is disabled. A dim synthetic HDR probe, approximate lamp bounce, ambient occlusion and contact decals supply indirect light and grounding. The daylight toggle retains a directional shadow pass.
- `src/Trees.js` generates branching trunks, cutout leaf sprays with wind and approximate backlighting, and contact shadows.
- `src/Motel.js` builds the stairs and rooms. A sloped collision surface connects the visible treads. The camera and weapons use individual tread and furnishing bounds. Decorative trim has no individual collision mesh. Curbs change ride height.

## Survival implementation and limits

- `src/systems/GameStateManager.js` owns the driving, door, foot, aim and death states. The driver door is a separated section of the supplied mesh on a custom pivot. Both transitions use blended camera and character poses. Feet and hands can clip during the transition or when standing against walls.
- `assets/actors/` contains four original skinned models. The player, civilian, office worker and streetwear designs use modest polygon counts and vertex colours. `src/player/PlayerAnimations.js` generates shared skeletal clips and blends them through individual AnimationMixers. Poses are hand-authored approximations. The models and animations are stylized and lack facial animation or motion capture.
- `src/weapons/` builds the hand-mounted rifle, pistol, flash, light and instanced particle pool. The camera ray uses the reticle, weapon spread, simplified character hit volumes, collision boxes and the vehicle mesh. Small decorative objects may be penetrable. Recoil and falling are procedural.
- `src/zombies/ZombieManager.js` pools up to 40 active enemies, with shared meshes and staggered animation and AI updates. The closest characters use additional skinned geometry for faces, hands and hair. Crowds use coarser meshes and share instanced contact shadows. Infected skip the planar reflection and dynamic shadow passes. Offscreen enemies continue simulating without advancing their skeletal animation each frame. `src/systems/NavigationGrid.js` uses a local obstacle field and separation. Infected may get stuck at tight corners or approach in clusters. The short-range field does not plan routes across the entire city.
- `src/effects/volumetric.js` uses short depth-limited light marches and ground fog. The velocity pass reprojects scene depth and approximates car movement with a rigid transform inside its oriented bounds. Animated limbs have no independent velocity vectors. The skin shader approximates moisture and scattering. The shaders use the existing inline GLSL module convention. Web Audio synthesizes positional effects and a continuously pitched engine with road noise, brake squeal, throttle pops and impacts.

## Vehicle and replacement assets

The playable car is [huracan.glb](assets/cars/huracan.glb), a self-contained 3.5 MB conversion of the supplied Huracán OBJ and texture maps. It has 137,478 triangles, including a simplified interior, four independent wheel assemblies and matching calipers. The conversion keeps the race bumper and rear wing, drops the overlapping stock bumper and rebuilds normals. Asset processing was done offline. The game reads the GLB directly with Three.js.

The panel tables in `src/Customs.js` match the supplied OBJ groups to index ranges on the shipped GLB chassis and driver door. The garage filters the original index data, reshapes the lower bumper surfaces and adds batched geometry for bodywork and hardware. Recompute the ranges if the car is re-exported. Stance changes rotate and move the body independently of the wheel hubs. The fallback wedge supports colour changes only.

The chase view defaults to yellow clearcoat paint, tinted windows, a DCD plate, working headlights, taillights, centre brake strip and reverse lights. The GLB scene's `huracan` flag enables the matching plate and quad exhaust positions. The front brake calipers steer with the hubs and stay upright as the discs turn.

### Use a different car

1. Export a self-contained binary glTF to `assets/cars/` and update `MODEL.url` and `MODEL.label` at the top of `src/car.js`. Keep the initial download below 50 MB if possible. Target 60k–150k triangles and profile the result.
2. Use metres, Y up and forward along −Z. The adapter centres the bounds and aligns the bottom with the road. Set the unit multiplier `MODEL.scale` and rotation `MODEL.yaw` in radians at the top of `src/car.js` as needed. For a +Z-facing export use `Math.PI`. The fixed collision box and light anchors assume a roughly 4.7 × 2 m car.
3. Assign wheel pivot names to `MODEL.wheels` in front-left, front-right, rear-left, rear-right order. The defaults are `Wheel_FL`, `Wheel_FR`, `Wheel_RL`, `Wheel_RR`. Each pivot should sit on its axle, roll around local X and have a parent with Y up. Keep wheels separate and apply transforms before export. Unmatched nodes remain static.
4. Use distinct paint/body, glass/windshield, headlight and taillight materials or mesh names. The name matching in `convert()` copies standard physical maps for paint and glass, applies clearcoat and replaces recognized lamp surfaces with lit materials. Adapt the patterns for other naming conventions. Export interior meshes with their own materials.
5. Reload and check the asset status at the bottom of Graphics. If the GLB takes longer than 1.8 seconds, the procedural wedge is playable while the download finishes. A failed load leaves the wedge active and shows the error in Graphics.

For models using KTX2/Basis textures, copy `basis_transcoder.js` and `basis_transcoder.wasm` from the matching Three.js 0.174.0 package's `examples/jsm/libs/basis/` directory into `assets/basis/`, retaining their license. The adapter configures KTX2Loader with that path. The optional transcoder binaries are omitted. Use PNG/JPEG embedded textures for a decoder-free GLB. The bundled models use EXT_meshopt_compression with the decoder provided in the Three.js distribution. See [meshoptimizer license](vendor/three-0.174.0/libs/meshoptimizer-license.md). Draco is not configured. Prefer 2K hero maps, 512–1024 px city tiles, mipmaps, anisotropy and shared atlases.

The procedural city maps and sky probe live in `src/world.js` and `src/effects/reflections.js`. To supply licensed textures or environments, place files under `assets/textures/` or `assets/environments/` and replace the corresponding generators. Those directories are reserved for manual integration. Keep albedo maps in sRGB, data maps linear and filter HDR environments through PMREM.

### Attribution

The local Three.js distribution and selected official addons come from the npm package `three@0.174.0`. See [the bundled MIT license](vendor/three-0.174.0/LICENSE). The KTX2 addon includes its packaged ktx-parse and zstddec helpers. The roads, signs, foliage, surface textures and environment are generated in this project. The preview is a screenshot from the running game.

The user supplied the model and maps in `online models/Lambo/`. The source OBJ filename includes “Forza Horizon N290119”. No author details or redistribution license were included. Confirm permissions before publishing the model, derived GLB or game. The source folder is unnecessary at runtime.

## Verification

Playwright checks in Chrome with ANGLE Metal covered Enter, mouse look, aiming, driving into the garage with W and D, paint and bumper changes, reversing, the map, settings, Low preset persistence, resize, curbs, tunnel, wrecks and end barriers. On foot, checks covered weapon switching, single and automatic fire, a pistol elimination, reload, jump, sprint, re-entry, damage, death and restart. Web Audio analyser readings confirmed output at idle, under throttle and after firing.

Garage checks covered every part selector, complete kits, paint and stance changes, rotation, zoom, restoring factory geometry and reloading a saved build. Camera checks covered third person, both iron sights, firing, reload, menu interruption, cursor restoration and returning to the car.

The night update was checked from launch with zombies visible in front of the car. Each motel route was tested from a fresh start using keyboard and mouse input through the stairs, room, return to street and vehicle re-entry. Graphics checks included Temporal, SMAA, High glass, the daylight toggle, normals and a simulated loss of floating-point render targets.

In a controlled crowd test on macOS Chrome with Metal, the player walked into 40 tightly grouped enemies for 120 animation frames on Medium. The final runs averaged 47.6 FPS with adaptive resolution enabled and 48.4 FPS with it disabled. Both ended at 1920 × 1080 with 107 draw calls. The test forced the crowd placement and count. Timing varied across runs, and other devices and mobile browsers were not benchmarked.

For repeatable browser checks, `JSON.parse(window.render_game_to_text())` reports pose, controls, settings and counters. `window.advanceTime(milliseconds)` advances the current input state in short substeps and renders. Use R between runs.
