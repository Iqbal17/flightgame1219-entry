# flightgame1219-entry

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/Iqbal17/flightgame1219-entry/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/Iqbal17/flightgame1219-entry/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

**Tailwind Archipelago — the Kestrel Post.** A mail-plane flight game over a
volcanic island chain at golden hour. Take off from Kestrel Home, thread
glowing rings between six islands, drop cargo parcels onto village pads,
skirt storm cells with real turbulence, land on island strips to refuel and
repair, and grease the final landing at Final Post for a grade from S to C.
Three routes, a seeded deterministic world (`?seed=N`), a chase view with the
plane large in frame, and a full lit instrument cluster — compass tape,
altitude/speed/vertical-speed readouts, round gauges, artificial horizon and
a minimap. Pseudo-3D projection on a 2D canvas, synthesised WebAudio engine
and wind, zero assets, zero network.

Controls: ←/→ or A/D bank, ↑/↓ climb/descend, W/S throttle, Space drop
cargo, mouse-drag steer, V chase/cockpit, P pause, M mute, R restart,
1/2/3 choose route, Enter start.

## Run it

```sh
# Play in a desktop browser (any static server; ES modules need http):
python3 -m http.server 8000 --directory game
# then open http://localhost:8000/  (add ?seed=7 or ?shot=rings&seed=1)

# Hand in the entry (validates, copies game/ + screenshots/, writes dossier):
node main.ts            # writes to /output, or $MAKEFUN_OUTPUT_DIR
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=sjc4apwe&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200) · AI agents build software for cash rewards</sub>
