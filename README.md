# Systems from scratch

Interactive process mimics that build a system up from basic parts, one layer per step, until the whole system runs and its failure scenarios do.

Live site: https://clarkngo.github.io/systems-from-scratch/

Real plants are drawn as plants. Computing systems are drawn as plants too: requests flow through pipes, queues are tanks, workers are pumps, a rate limiter is a bucket of tokens. Why water? Requests are invisible, and a page of metrics hides how they relate. Drawn as a plant, a queue is a tank level, throughput is flow, a bottleneck is a choked vessel and overload is spill into a drain. Intuitions people already have about plumbing carry straight over: a pump has a top rate, a full tank overflows, a valve can shut a line. Those map onto capacity, Little's law, rate limiting and circuit breakers.

The same handful of parts (source, pump, tank, valve, controller, instrument, drain, feedback loop) turns up in every system, and the [parts glossary](parts.html) links each part to every system that uses it.

## Systems

| System | Domain | Steps | Scenarios |
|---|---|---|---|
| [Request journey](systems/request-journey.html) | Computing | 10 | Traffic spike, slow database, retry storm, circuit breaker saves the day, scraper flood (attack), cache stampede |
| Oily water separator | Plant | planned | |

## How a system page works

Each step has:

- **one idea**: a short paragraph introducing the part this step adds;
- **one thing to try**: a change to make on the operator station;
- **one check question**: answer it correctly to unlock the next step.

Devices in the drawing are tagged with the step that reveals them. The last step runs the full system with its scenarios. Progress is saved in your browser's `localStorage` (key `sfs-progress-v1`). Nothing is sent anywhere.

## Layout

```
index.html               catalog, filterable by domain
parts.html               shared parts glossary
engine/engine.css        shared styles (flat engine-room cutaway)
engine/engine.js         shared engine
engine/catalog.js        list of systems and parts
systems/<id>.html        one file per system
```

No build step and no framework. Open `index.html`, or serve the folder:

```bash
python3 -m http.server 8000
```

## The engine

`engine/engine.js` exposes `window.SFS`:

- `SFS.kit`: the SVG drawing kit: `defs`, `room`, `tag`, `disp` (LCD readout), `pump`, `gate`, `valve3`, `inst`, `tank` and `level`, `cabinet`, `sump`, and `dev` (wraps markup as a clickable device revealed at a step).
- `SFS.mount(cfg)`: builds the page shell, then runs the sim clock and speed controls, the alarm and event log, the device inspector, the status line, synthesized sound, the step rail and check questions, and saved progress.
- `SFS.Progress`: the `localStorage` progress record.
- `SFS.sim`: a console hook. `SFS.sim.run(60)` advances the model 60 sim seconds without animating, `SFS.sim.goto(n)` jumps to step n, and `SFS.sim.scenario('spike')` starts a scenario.

## Adding a system

1. Copy `systems/request-journey.html` to `systems/<id>.html`.
2. Write the model:
   - `reset()` returns a fresh state object `S` with a time field `t`;
   - `step(S, dt, E)` advances it by `dt` sim seconds. `E.step` is the current step: switch off parts that are not revealed yet, and use `E.addLog(msg, 'ok'|'warn'|'bad')` for events.
3. Draw it:
   - `scene(kit)` returns SVG markup. Wrap each device in `kit.dev(id, step, label, markup)`, and put `<g data-layer="pipes"></g>` where pipes should sit (under the devices).
   - `pipes` is a list of `{id, d, step, thin, color(S), flow(S)}`. The colour shows what is in the pipe; `flow` sets how fast the white dashes move.
   - Elements with an `id` become `E.R[id]`. Update them in `render(S, E, rdt)`.
4. Describe it:
   - `devices`: `{ID: {tag, name, parts:[partIds], rows(S, E), d}}` for the inspector;
   - `status(S, E)` returns `[message, ''|'good'|'warn'|'trip']`;
   - `tiles(S, E)` returns `[[label, value, ''|'ok'|'warn'|'bad']]`;
   - `extra(S)` (optional) is HTML for the third panel.
5. Teach it:
   - `steps`: `[{title, idea, try, check:{q, options, answer, why, hints}, setup(S), controls, key, tryDone(S, E)}]`:
     - `controls`: ids of the inputs to show in the step card, under "Try".
     - `key`: the readout labels to highlight; the rest fold under "More readouts".
     - `tryDone`: returns true once the learner has done the "Try". The check question stays closed until then, with a skip link.
   - `trends`: `[{label, get(S), max, limit, fmt, state, step}]` for the trend strip. Use `E.note(msg, cls)` to log an event and mark it on the trends.
   - `legend`: `[{c, t, dash, thin, step}]` explains pipe colours. A pipe's `state(S)` can return `'fail'` to draw it as a broken line.
   - `scenarios`: `[{k, title, sub, lesson, start(S, E)}]`. Schedule events with `S.events.push({at, fn})`.
6. Controls: `controls` is HTML; give a row `data-step="n"` to reveal it at step n. Wire it up in `bind(E)`, and mirror the state back in `sync(E)`.
7. Register the system in `engine/catalog.js`: add it to `SFS_SYSTEMS`, and add it under every part it uses in `SFS_PARTS`.

Keep content accurate, and say in the About box what the model simplifies. Use open-source tools and assets only.

## Licence

Code: MIT. Fonts: Fraunces, JetBrains Mono and Space Grotesk (SIL Open Font License), loaded from Google Fonts.
