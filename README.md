# Island survivors

A survival game for the browser. Three randomly generated castaways live on an island; you set their work and step in with direct orders.

## Play it locally

The page uses JavaScript modules, so it needs a small local web server:

    npx serve .

Then open the address it prints.

## Files

- `src/sim.js`: the rules (needs, traits, jobs, day and night). All tuning numbers are in `RULES` at the top.
- `src/view.js`: the 3D island, drawn with Three.js. Reads the game state, never changes it.
- `src/main.js`: panels, mouse, touch, keyboard and the game clock.
- `tests/balance.mjs`: plays many games automatically and reports survival: `node tests/balance.mjs 100 food`

## Controls

- Select a survivor, then tap a tree, bush, palm, rock pool, the pond or the ground
- Drag to move, scroll or pinch to zoom
- Space pauses; 1, 2 and 3 set the speed; WASD or arrows move the view

## Status

Version 1: gathering, hauling, needs, traits, day and night, priorities, direct orders.
Next: building a shelter, cooking, saving. Later: moods and relationships, animals, seasons, exploration.
