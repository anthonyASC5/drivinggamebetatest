# Dead City Drive (DCD)

![Dead City Drive main menu](docs/night-intro.jpg)

You wake in room 704 of the Mariner Hotel to banging on the door. Open it with **X**, press **X** repeatedly to reach the gun and left-click to shoot. The lifts are dead, so take the stairs down. The gun holds six rounds and there are none spare; hotel ammunition boxes hold one or two, one bathroom in four has a medkit, and a bat is lying on your bed. Alex is on the first stairs down, between the seventh and sixth floors, with a few rounds and the keys to his Audi, which is parked outside the lobby. Bats, crowbars, knives and karambits are hidden on the way. Something is waiting for you in the car. Pressing **R** after death returns you to the start of the part you had reached.

Kills pay 100 coins and lethal headshots pay 150. One kill in ten drops a medkit and 15 in a hundred drop ammunition. The dealer sells seventeen weapons across his counter: look them over in 3D, compare the bars and buy.

There are seven infected: slow, medium, fast, police, green, scary and woman. Police wear vests, so aim for the head.

A standard-mapped PS4 controller supports driving, aiming, shooting, interaction and weapon selection. Press a controller button after connecting. The Controls screen lists bindings. Browser and OS support determine whether dual-rumble is available. [MDN Gamepad vibration support](https://developer.mozilla.org/en-US/docs/Web/API/Gamepad/vibrationActuator)

![Actual browser capture of the default chase view with the Huracán](docs/night-drive.jpg)

## Secrets (spoilers)

The map counts how many of the eleven you have found.

| Secret | Where |
| --- | --- |
| The Billionaire's Bunker | Floor hatch in the alley at x 166, z 44, under the PRIVATE GARAGE sign. Talk to Sterling Vane for the keys and take the four wheels from the store room |
| RUULA Records | Padded door under a red bulb, alley at x −46, z 30. Play the beat, then survive three waves |
| Apartment 665 | Door in the alley at x −166, z 34 |
| Floor 13 | Unmarked button beside the lifts on the hotel's fifth floor |
| Developer room | Hidden switch on the lab's server racks |
| The Sewer | Covered manhole on the avenue near x 4, z 38, marked **U** on the map. Press X to drag the cover off, then again to climb in. Vessk waits at the end |
| Hollow Park station | Through the bars behind Vessk, once he is dead |
| Gravity-9 | Dropped by Vessk. Lifts infected, then throws them where you aim |
| Golden toilet | Room 204 of the hotel, 50,000 coins |
| The Passenger | 6% chance each time you get into a car |
| Emergency airdrop | After a minute and a half or more on foot in the street |

To use your own track in the studio, put the file in `assets/music/` and set its name in `assets/music/playlist.json`, for example `{ "console": "mybeat.mp3" }`. Until then a built-in 142 BPM loop plays.

The interiors are in `src/places/` and are built the first time you enter. `Places.js` holds the doors and `Kit.js` the shared building parts. The passenger and airdrop scenes are in `src/story/`.

## Side missions

White diamonds on the map, the minimap and in the street mark missions you can start. A briefing appears with the objective; hold **X** to accept or tap it to decline. The reward stays hidden until you finish.

| Mission | Start | Goal | Reward |
| --- | --- | --- | --- |
| Dead on Arrival | Nurse in the ambulance, x 231, z −14 | Get supplies to Mia in the western alley within 2:30 | 5,000 coins |
| Cleanup on Aisle 6 | Supermarket on the eastern avenue, z 60 | Collect six supplies in 100 seconds, then get out | 3,500 coins, two medkits, ammunition |

A failed mission can be started again. Each one is a record in `src/story/Missions.js` with an ID, title, description, location, difficulty, objectives, completion and failure conditions, rewards and prerequisites. The same file has the engine, street markers and GPS route.

## Night and day

Night lasts ten minutes and day six, with a 50-second fade between them. The clock starts when you first reach the car. In daylight the infected stay on sidewalks and in alleys, notice less and move less. **G → Time of day** can hold night or day. The timing is in `src/systems/Daylight.js`.

## Test mode

**Test Mode** on the title screen starts in the hotel lobby with 30,000 coins, a Desert Eagle and the Audi keys. The hotel intro, the gun-grab scene in the car and the passenger event are all off. Dying returns you to the lobby in the same mode.

## Title screen

The title is a live scene in `src/title/`, drawn in a worker so it stays smooth while the city loads. `Stage.js` renders it, `Street.js` and `Freeway.js` are the two sets, `Cast.js` holds the zombies and cars, and `Title.js` handles layout, hover and sound. It renders at the display's resolution, up to 3840 pixels wide, and lowers that only if the frame rate drops. Browsers without background drawing show the still pictures in `assets/title/` instead. Rain and thunder start after the first click or key press, because browsers block sound before that.

The lettering uses Chakra Petch, Rajdhani and Protest Revolution, under the SIL Open Font License (`assets/fonts/OFL.txt`).

## Unlimited Drive

Pick **Unlimited Drive** on the title screen for an endless highway with traffic and no zombies. Choose a car, traffic, time of day, weather and starting district in the workshop, then drive.

- **High Score** ends the run on a hard crash and opens the results, with an instant restart and the workshop. **Free Drive** carries on after any crash.
- Passes pay by the gap between the two cars, times the combo: Pass 50, Clean Pass 100, Near Miss 250 (under 1.25 m), Perfect Cut 500 (under 0.5 m), Double Cut 750, High Speed 1,000. Near misses pay up to double the closer you are.
- The combo rises to 2x at 5 passes, 3x at 10, 5x at 20 and 10x at 50. A collision ends it, and it fades if you stop passing.
- The cars are the Audi S3, Audi R8 and Huracán, all available from the start. Dead City keeps the full range, and its Huracán still has to be found.
- You start with 30,000 workshop credits, and every 20 points earns one more.
- Leaving the workshop starts on the street; drive up the ramp to join. Restarting a run begins on the highway.
- Sharp steering at speed can break grip. Expect understeer on the gas, a spin if you lift, brake or pull the handbrake mid-corner, and a rollover if the car slides sideways fast enough. **Stability control** is under **Drive > Assists** and is off by default.
- Highway speeds are separate from Dead City's: the S3 reaches 127 mph, the R8 172 and the Huracán 198, which takes the Huracán far longer than before.
- **Style > Interior** sets the ambient light and seat color, here and in the City Garage.
- **C** changes view, **R** restarts (or puts you back on the road in Free Drive), **B** is the radio.

Bumpers, doors, roof, trunk, hood, mirrors and spoiler can be deleted, and taillights cleared, under **Style > Deletes** here and in the City Garage. The fire truck and ambulance keep their doors, roof and trunk.

The code is in `src/highway/`. `UnlimitedDrive.js` runs the mode, `Track.js` and `Chunks.js` build the road from a seed, and `HighwayTrafficManager.js` drives the traffic. `Handling.js` holds the tire and rollover model, `TrafficModels.js` and `Lorries.js` build the traffic, and `src/Cockpit.js` builds the three interiors.

## Adding the Fab packs

Download the **glb** version of each pack, then run this with your own file names:

```sh
node tools/import-fab.mjs ~/Downloads/burned-out-cars.zip ~/Downloads/weapons.zip
```

It accepts zip files, glb files and folders. Models replace the built-in stand-ins for eight weapons, the ten newest cars and the burnt cars. The result is listed in `assets/imports/manifest.json`, where you can swap assignments or add `"turn": 1`, `2` or `3` to rotate a model in quarter turns.

## Run locally

From the directory containing this README, run

```sh
python3 -m http.server 8000
```

Open [localhost:8000](http://localhost:8000/) in a browser with WebGL 2, hardware acceleration and import map support. Use HTTP because ES modules and local asset requests require an origin. Stop the server with Ctrl+C. The game needs no package installation, build step or internet connection. Three.js 0.174.0 and its matching addons are pinned to local files in the import map.

## Motel

Use **M** to locate the motel. Exit with **X**, approach the orange **MOTEL** sign and walk up the central stairs. The flashlight narrows inside the motel. The stairs, hallway and rooms have flickering lights. The upstairs hall connects rooms **201**, **202** and **203**. Each has a different occupant, furnishings and lighting. You can return to the street by the same stairs.

![Motel exterior](docs/night-motel.jpg)

## Opening scene

`src/opening/Opening.js` holds the timeline, camera track and lighting, `Cabin.js` builds the cockpit and `Infected.js` poses the attacker. The infected, hands and lap are original sculpts in `assets/opening/` (9.5 MB), generated by `node tools/sculpt.mjs [head body hands lap]`. The tool uses the same npm packages as the model converter below.

## Vehicles, wrecks and the hotel

Harbor Auto Sales (**C** on the map, x 208, z −180) sells 18 cars. Tap **X** beside one for its figures and hold **X** to buy. No two have the same top speed. Prices, sizes, power and `topMph` are in `src/systems/vehicles.json`; `CarLot.js` lays out the lot and `Coachwork.js` builds the ten newest bodies.

Taxis, police cars, fire trucks and ambulances are abandoned around the map. Position, angle, missing bumpers and fires are random on every page load (`src/systems/Traffic.js`).

The Mariner Hotel (**H** on the map) is on the eastern avenue. It has ten storeys joined by two stairwells, some of them blocked by wreckage (`src/systems/Hotel.js`, rooms in `src/systems/Suite.js`).

The furniture, rocks, brownstone fronts, shutters, cooling units and car clutter in `assets/props/` are scanned models from [Poly Haven](https://polyhaven.com) (CC0), fetched and packed with `node tools/props.mjs <download folder>`. `src/systems/Rooms.js` deals the furniture so that no two rooms on a storey match.

Source files in `online models/` are converted to compressed GLBs with `node tools/convert-models.mjs <name>`. The converter needs `npm install @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer`; the game itself does not. Check each model's licence before publishing the game.

## Hollow Park and the Harbor Exchange

Hollow Park fills the block at x = −60, z = 180: herringbone brick, procedural oaks, a fountain and 56 infected that stay dead once killed. Walk near the fountain to wake Malgrath, the Thrice-Eyed (5,200 health, headshots count double). **Space** skips his introduction, which plays once per new game. He slams, sweeps, charges and stomps; jump the stomp’s ring. He speeds up at half health, and resets if you leave the park. Killing him pays 2,500 coins and two medkits.

The Harbor Exchange stands on the corner to the north. Its front doors open on a trading hall: the vault key is on the chairman’s desk, and the vault holds 7,500 coins, body armor and an M4. Take the hall’s stairs or the ladder on the south face to the roof and speak to the marksman for the sniper rifle. Loiterers stand on nearby pavements and barely move, even when provoked.

## City Garage and map

The garage is on the east side of the central avenue, at z = −180. Drive across the curb and into the bay; the car parks itself and the shutter closes. Drag to orbit and scroll to zoom.

- **Style** has Body, Paint, Rims, Calipers, Kits and Stance. In Body, dots on the car select a zone and its options appear as cards along the bottom.
- **Performance** has Engine, Turbo, Brakes and Tyres in three paid stages. These change how the car drives and last until you die or start a new game.

Styling saves in this browser under `harbor.customs.v1`. Left and right arrows move along the cards. **Escape** steps back, then drives out facing the street.

Press **M** on foot or in the car for a paused, north-up map of the city. The white arrow marks your position. The map includes the motel, garage, tunnel, nearby infected and the parked car. Press **M** again or **Escape** to resume.

## Survive on foot

Press **X** to exit your vehicle. Infected are already in the street when the game starts. Several stand in the headlight beam. Watch for slow Walkers, fast Runners and long-haired female Screamers. Some infected sit in pools of blood beside building pillars and rise when approached. Crawlers move slowly along the pavement. Red dots mark infected. On foot, the minimap limits contacts to 60 metres. Return to the driver’s door and press **X** within 2.5 metres. Your health, ammunition, kills and the horde persist while you drive.

| Input | On foot |
| --- | --- |
| WASD / Shift | Move relative to the camera / sprint |
| Mouse movement | Turn freely. Esc pauses. Click to recapture the mouse after resuming. |
| Hold right mouse | Zoom into first-person iron sights. Release to lower the weapon. |
| Space | Jump |
| 1–6 / scroll wheel | Select a collected weapon / cycle weapons |
| Left mouse | Hold for automatic rifle fire or click once per pistol shot |
| R | Reload from reserve, or restart after death |
| H | Inspect weapon |
| I | Inventory: drag to rearrange, equip or drop |
| X | Enter the parked car when prompted |
| G | Pause and adjust settings |

Exiting puts you in first person. Both weapons have [aligned iron sights](docs/iron-sights.jpg). Aim using the weapon sights. Opening the map or graphics panel releases aim.

You start with 100 health and collect the pistol in the opening scene. The Desert Eagle has its own 7-round magazine and 35 spare rounds, a louder report and stronger recoil. The car protects you from melee attacks. Gunshots draw nearby infected while you are on foot. Reduce the maximum horde size, change rifle damage and fire rate, or disable storms under Graphics. Sound starts after keyboard or pointer interaction. The sky flashes during storms and some lights flicker.

## Drive

| Key | Action |
| --- | --- |
| X | Exit, with a tumble and recovery at speed |
| W / ↑ | Accelerate |
| S / ↓ | Brake, then reverse if held |
| A, D / ←, → | Steer |
| Space | Handbrake |
| R | Return to the starting lane |
| Right Shift or C | Cycle far chase, close chase, elevated and cockpit views |
| Esc | Pause: resume, settings, controls, reset character or new game. |
| G | Open or close settings. Driving pauses while the panel is open. |
| F | Toggle fullscreen |

Open **M** and choose a destination to track its direction and distance. Icons and names move apart when they would overlap, and a mission shares the icon of the building it starts at (`src/ui/MapSpots.js`). The north-up minimap zooms out with speed and shows alley entrances. The speedometer reads mph. The gear and tachometer estimate engine state from speed for visual feedback. The arcade model uses drag, speed-sensitive steering, four rotating wheels, box collisions and simulation substeps of at most 1/120 s. A segment test shortens the camera arm near solid structures. Drive over curbs to reach the sidewalks. Vehicle impacts move the parked chassis and rebound the player. Streetlamps topple on impact. Hold the handbrake through a turn above 16 mph to start a drift. Straighten out to bank the coins. Crashes cancel the chain. There is no traffic simulation, vehicle damage model or touch steering.

## Graphics and profiling

The last pass is contrast-adaptive sharpening, set by **Sharpening** in Graphics. **Texture filtering** goes up to 16× anisotropic where the GPU supports it. `src/effects/Micro.js` gives each material class its own close-up relief, roughness variation and reflectance. `src/effects/Road.js` blends aggregate, cracks, potholes, tyre marks, worn paint and puddles by height. Most surface textures are KTX2 files in `assets/textures/`, made with `tools/bake-textures.mjs` and `tools/compress-textures.mjs`; the photographic scans among them come from [Poly Haven](https://polyhaven.com) under CC0.

Shaders and textures for the opening, the street and the park are prepared behind the loading screen (`warm` in `GameStateManager.js`).

Medium is the default. In **G → Anti-aliasing**, Temporal uses eight subpixel offsets, reprojects history with camera and vehicle motion, and limits blending near changing silhouettes. Select SMAA for a sharper spatial filter if moving objects leave trails. Browsers without floating-point render targets use SMAA automatically. High enables full physical transmission on the car windows. Medium and Low use thin tinted glass with view-dependent transmission. Presets set the reflection paths, cloud budget, particle count, bloom, shadow map and render scale. Individual controls can override those choices.

| Preset | Scale | Reflections | Clouds | Particles | Shadows | Bloom |
| --- | --- | --- | --- | ---: | ---: | --- |
| Low | 0.75 | Environment | Off | 2,000 | 512 | Off |
| Medium | 1 | Environment + planar | ¼, 32 view × 4 light steps | 4,000 | 1024 | On |
| High | 1 | Environment + planar + SSR | ½, 48 view × 6 light steps | 8,000 | 2048 | On |

Resolution fractions apply to both dimensions. Planar and SSR passes default to half resolution. Graphics also has independent cloud and reflection resolution overrides, shadow resolution, volume step count, camera motion blur, chromatic aberration and ambient occlusion. Pixel ratio is capped at 1.5 before render scaling. Adaptive resolution steps down after three consecutive sampling windows below 46 FPS and up after six above 57 FPS. The multiplier stays between 0.6 and 1. Only small settings are saved to localStorage under `harbor.graphics.v1`. To restore defaults, remove that key and reload.

Press G and scroll to the bottom for the sampled frame time, draw calls, submitted triangles, texture count, buffer dimensions and vehicle status. Counts include offscreen draws across the frame. Texture count measures live Three.js textures, with no estimate of VRAM. Frame time measures animation callback cadence, including browser overhead. Disable adaptive resolution for comparisons. The View menu visualizes depth, reconstructed normals, SSR confidence and integrated cloud opacity. Selecting the last two runs the associated pass even when disabled for ordinary driving.

### Rendering paths and approximations

- `src/graphics.js` owns the renderer, fixture definitions and player lighting. It renders into linear targets with a depth texture, then composites atmosphere, soft particles, brightness-selected bloom, temporal antialiasing or SMAA, optional car-focused depth of field, speed-dependent radial blur, vignette and grain. The final pass performs the only ACES and sRGB conversion. Radial blur is a speed cue.
- `src/effects/reflections.js` builds a synthetic floating-point panorama and prefilters it with PMREM. The mirrored camera clips below the road and excludes the road and contact decal layer. The asphalt shader varies roughness, normals and Fresnel weighting. SSR uses a flat-road mask reconstructed from world height, view-space marching and binary refinement against scene depth. Edges and misses retain the underlying probe and planar shading. These are rasterization techniques. No hardware ray tracing or progressive still mode is included.
- `src/effects/depth.js` reconstructs view positions, integrates approximate height-dependent Beer–Lambert absorption per channel and adds in-scattering. Sky pixels have their own path. `src/effects/clouds.js` marches a bounded layer of animated trilinear 3D value noise, with multiscale coverage, erosion, jitter, secondary light samples, Henyey–Greenstein scattering and depth-aware upsampling. The background in the mirror is an approximation of the sky.
- `src/effects/particles.js` animates fixed seeds in shaders with time and vehicle transforms. Spray, rain and brief throttle-lift exhaust flames use depth fades. Particles follow the car and have no persistent world-space history. With no floating-point color attachment support, rendering switches to RGBA8, skips PMREM and caps particles at 2,000. Highlight range and bloom are reduced. A failed effect shader triggers a simpler direct rendering path. Context restoration reloads the scene at spawn.
- `src/Architecture.js` builds chamfered towers with setbacks, roof equipment, street canopies, recessed glass, structural piers, floor bands and balconies. Nearby detail batches are culled by city block. The glass shader simulates tinted, furnished interiors with parallax, roughness variation, blinds and Fresnel response. The motel has walkable geometry. Most windows are visual effects.
- `src/Surfaces.js` generates shared 1024 × 1024 albedo, normal and packed occlusion, roughness and metallic textures. The car uses metallic flake shading, a clear coat and seam-normal smoothing. Pavement has a separate aggregate, crack, track and puddle treatment. Thin markings and distant reflections can still shimmer.
- The street-light pool in `src/graphics.js` shares six nearby light sources among street, tunnel, motel and garage fixtures. Some bulbs flicker. At night, headlights, fixtures, emergency lights and the flashlight provide direct illumination. The sun is disabled. A dim synthetic HDR probe, approximate lamp bounce, ambient occlusion and contact decals supply indirect light and grounding. The daylight toggle retains a directional shadow pass.
- `src/Trees.js` generates branching trunks, cutout leaf sprays with wind and approximate backlighting, and contact shadows.
- `src/Motel.js` builds the stairs and rooms. A sloped collision surface connects the visible treads. The camera and weapons use individual tread and furnishing bounds. Decorative trim has no individual collision mesh. Curbs change ride height.

## Survival implementation and limits

- `src/systems/GameStateManager.js` owns the driving, door, foot, aim and death states. The driver door is a separated section of the supplied mesh on a custom pivot. Both transitions use blended camera and character poses. Feet and hands can clip during the transition or when standing against walls.
- `assets/actors/` contains four original skinned models. The player, civilian, office worker and streetwear designs use modest polygon counts and vertex colours. `src/player/PlayerAnimations.js` generates shared skeletal clips and blends them through individual AnimationMixers. Poses are hand-authored approximations. The models and animations are stylized and lack facial animation or motion capture.
- `src/weapons/` builds the hand-mounted rifle, pistol, flash, light and instanced particle pool. The camera ray uses the centre of the view, weapon spread, simplified character hit volumes, collision boxes and the vehicle mesh. Small decorative objects may be penetrable. Recoil and falling are procedural.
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
