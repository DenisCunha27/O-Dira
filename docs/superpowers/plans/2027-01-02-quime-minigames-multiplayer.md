# Quimê Minigames Physical-Station Multiplayer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a live online multiplayer mode bound to each physical minigame station in Quimê across all 6 minigames (2p + spectators for Chess and Tic-Tac-Toe; 2–4p for Memory, Minesweeper, Snake, and Dino Run) while preserving existing AI/Solo and 2P Local modes.

**Architecture:** `QuimeEngine` forwards the physical `stationId` (`linkedPropId || id`) + `mapId` to `MinigameHostModal`, which computes a deterministic `stationKey` and provides a shared `MinigameStationContext` backed by Firestore (`quime_minigames/{stationKey}` + `inputs/{userId}`) and an automatic WebRTC/BroadcastChannel fast lane (`P2pSessionRoom`). Board/turn games use Host-authoritative Firestore state + contention-free client input docs; fast arcade games (Snake, Dino) stream 20–30 Hz frames over P2P with Firestore lobby/fallback and deterministic seeded obstacles for zero-lag Dino races.

**Tech Stack:** TypeScript 7 (strict, zero `any`), React 19, Firebase Firestore + Security Rules, WebRTC (`RTCPeerConnection` + `/api/turn-credentials` + `BroadcastChannel`), HTML5 Canvas, Vitest.

**Spec:** `docs/superpowers/specs/2027-01-02-quime-minigames-multiplayer-design.md`

## Global Constraints

- Strict TypeScript: zero `any` (explicit or implicit) in any touched file.
- Firestore rules authoring MUST be delegated exclusively to the `firestore-rules-author` subagent and verified with `vitest run firestore.rules.test.ts` + `firebase-security-rules-auditor`.
- UI hygiene (`minimal-icon-ui` + `o-dira`): no native `title="..."` attributes; icon buttons must have `aria-label` and `AccessibleTooltip` / `PixelIconButton`; dynamic numbers use `tabular-nums`; zero new npm dependencies.
- Keep all existing Solo / vs AI / 2P Local modes intact and fully playable offline or unauthenticated.
- Deterministic station key format: `^[a-zA-Z0-9_-]{1,128}$` via `buildMinigameStationKey(mapId, stationId, gameId)`.

## Review Focus

- Stale or disconnected Host in an active station: if `hostUid` leaves `seatUids` or stops updating beyond `STATION_STALE_MS` (25s), the lowest-index active seated player promotes cleanly to Host without bricking the table.
- Concurrent 3rd/5th player joining a full table (`maxSeats` = 2 for Chess/Tic-Tac-Toe, 4 for others): `joinStationSeat` must reject overflow cleanly and keep the newcomer in live Spectator mode without corrupting `seatUids`.
- Special characters in `mapId` (such as `house:uid123`) when computing `stationKey`: `buildMinigameStationKey` must sanitize `:` and non-alphanumerics so Firestore document IDs always pass `isValidId`.
- Dino Run obstacle desync across 2–4 racers: seeded PRNG (`mulberry32`) driven strictly by spawn index / distance rather than frame `dt` randomness so every racer faces identical obstacles at identical X positions.
- Turn enforcement in online Chess, Tic-Tac-Toe, and Memory: clicking board cells out of turn or as a spectator must be ignored locally before dispatching any network action.

---

### Task 1: Firestore Security Rules for `quime_minigames` & `p2pRooms`

**Files:**
- Modify: `firestore.rules` (via `firestore-rules-author` subagent ONLY)
- Modify: `firestore.rules.test.ts`
- Modify: `firebase-blueprint.json`

**Interfaces:**
- Produces Firestore schema:
  - `/quime_minigames/{stationKey}`: `{ hubId: 'global', stationKey, mapId, stationId, gameId, hostUid, hostName, status, maxSeats, seatUids, seatsJson, stateSeq, stateJson, createdAt, updatedAt }`
  - `/quime_minigames/{stationKey}/inputs/{userId}`: `{ uid, actorName, actionSeq, actionKind, payloadJson, updatedAt }`
  - `/p2pRooms/{roomId}/signals/{peerId}`: `{ peerId, name, kind, offer?, answer?, hostId?, hostName?, createdAt?, updatedAt? }`

- [ ] **Step 1: Add failing assertions to `firestore.rules.test.ts`**
  Assert presence and strict validation of `match /quime_minigames/{stationKey}`, `isValidQuimeMinigameDoc`, `isValidQuimeMinigameInputDoc`, `match /p2pRooms/{roomId}/signals/{peerId}`, `data.stateJson.size() <= 45000`, `maxSeats in [2, 4]`, and verified-user write checks.
- [ ] **Step 2: Run test to verify RED**
  Run: `npx vitest run firestore.rules.test.ts` -> Expected: FAIL.
- [ ] **Step 3: Delegate `firestore.rules` update to `firestore-rules-author` subagent & update `firebase-blueprint.json`**
- [ ] **Step 4: Run test to verify GREEN**
  Run: `npx vitest run firestore.rules.test.ts` -> Expected: PASS.

---

### Task 2: Station Key, Seeded PRNG, P2P Fast Packet & Hybrid Station Service

**Files:**
- Modify: `src/services/p2pSessionService.ts`
- Create: `src/modules/quime/minigames/minigameMultiplayerService.ts`
- Create: `src/modules/quime/minigames/useMinigameStationSession.ts`
- Create: `src/modules/quime/minigames/MinigameStationBar.tsx`
- Create: `src/modules/quime/minigames/minigameMultiplayer.test.ts`

**Interfaces:**
- Produces:
  - `buildMinigameStationKey(mapId: string, stationId: string, gameId: MinigameId): string`
  - `getMaxSeatsForMinigame(gameId: MinigameId): 2 | 4`
  - `createSeededRng(seed: number): () => number`
  - `resolveActiveHostUid(seatUids: readonly string[], currentHostUid: string, updatedAtMs: number, nowMs?: number): string`
  - `PLAYER_SEAT_PALETTE`: 4 distinct pixel arcade seat colors (`#34d399`, `#fb7185`, `#38bdf8`, `#fbbf24`)
  - `useMinigameStationSession<TState, TAction, TFast>(opts)` returning `{ onlineEnabled, setOnlineEnabled, isOnlineAvailable, session, myUid, mySeatIndex, isHost, isSpectator, seats, publishState, sendAction, sendFast, subscribeActions, subscribeFast, takeSeat, leaveSeat }`
  - `MinigameStationBar`: compact pixel bar rendered at the top of `MinigameHostModal` (or inside games) showing **Local / Mesa Online** toggle, seated player badges (`1/2` or `2/4`), spectator tag + "Sentar" icon button when a seat is free.

- [ ] **Step 1: Write failing unit tests in `src/modules/quime/minigames/minigameMultiplayer.test.ts`**
  Test `buildMinigameStationKey` sanitization (`house:uid_1` -> valid `<=128` ID), `getMaxSeatsForMinigame` (`chess`/`tictactoe` -> 2, others -> 4), `assignNextSeat` overflow rejection (spectator mode), `resolveActiveHostUid` failover when host leaves or times out (>25s), and `createSeededRng` determinism across two independent instances.
- [ ] **Step 2: Run test to verify RED**
  Run: `npx vitest run src/modules/quime/minigames/minigameMultiplayer.test.ts` -> Expected: FAIL.
- [ ] **Step 3: Extend `P2pPacket` in `src/services/p2pSessionService.ts` with `minigame_fast` + dynamic `/api/turn-credentials` ICE fetch fallback, and implement `minigameMultiplayerService.ts`, `useMinigameStationSession.ts`, and `MinigameStationBar.tsx`**
- [ ] **Step 4: Run test to verify GREEN**
  Run: `npx vitest run src/modules/quime/minigames/minigameMultiplayer.test.ts` -> Expected: PASS.

---

### Task 3: Physical Station Plumbing (`QuimeEngine` -> `QuimeCanvas` -> `QuimeModuleView` -> `MinigameHostModal`)

**Files:**
- Modify: `src/modules/quime/types.ts`
- Modify: `src/modules/quime/engine.ts`
- Modify: `src/modules/quime/QuimeCanvas.tsx`
- Modify: `src/modules/quime/index.tsx`
- Modify: `src/modules/quime/minigames/MinigameHostModal.tsx`

**Interfaces:**
- Consumes: `buildMinigameStationKey`, `MinigameStationContext` from Task 2.
- Produces:
  - `InteractionPrompt.stationId?: string`
  - `onOpenMinigame: (minigameId: MinigameId, label: string, stationId: string) => void`
  - `MinigameHostModalProps`: `{ activeGameId: MinigameId; mapId: string; stationId: string; stationLabel?: string; authUser: User | null; playerDisplayName: string; onClose: () => void }`

- [ ] **Step 1: Add station plumbing test in `src/modules/quime/minigames/minigameMultiplayer.test.ts`**
  Test `resolveInteractableStationId(interactable)` returning `linkedPropId` when present and falling back to `interactable.id`.
- [ ] **Step 2: Run test to verify RED**
  Run: `npx vitest run src/modules/quime/minigames/minigameMultiplayer.test.ts` -> Expected: FAIL.
- [ ] **Step 3: Wire `stationId` through `engine.ts`, `QuimeCanvas.tsx`, `index.tsx`, and `MinigameHostModal.tsx` with `MinigameStationProvider` + `MinigameStationBar`**
- [ ] **Step 4: Run test & typecheck to verify GREEN**
  Run: `npx vitest run src/modules/quime/minigames/minigameMultiplayer.test.ts` -> Expected: PASS.

---

### Task 4: Online 2-Player + Spectators for Chess (`ChessMinigame`) and Tic-Tac-Toe (`TicTacToeMinigame`)

**Files:**
- Modify: `src/modules/quime/minigames/ChessMinigame.tsx`
- Modify: `src/modules/quime/minigames/TicTacToeMinigame.tsx`
- Modify: `src/modules/quime/minigames/minigameMultiplayer.test.ts`

**Interfaces:**
- Consumes: `useMinigameStationContext` from Task 2/3.
- Produces:
  - `ChessMinigame`: `OpponentMode = 'ai' | 'local' | 'online'`. Auto-switches to `'online'` when the user toggles **Mesa Online** in `MinigameStationBar` (or clicks `Online` inside the mode selector). Seat 0 = White (`w`), Seat 1 = Black (`b`), Spectators = read-only live view (board flips perspective for Black seat; Fog of War filters strictly by my seat color, full view for spectators; Undo disabled in online competitive play; Host processes validated move/card actions from Seat 1 and broadcasts authoritative snapshot).
  - `TicTacToeMinigame`: `OpponentMode = 'ai' | 'local' | 'online'`. Seat 0 = `X`, Seat 1 = `O`, Spectators = live view. Synchronizes all 4 variants (`classic3`, `grid4`, `ultimate`, `gobblet`) + `boltMode`, scores, turn, and rematch.

- [ ] **Step 1: Add pure state reducer / turn-guard tests for Online Chess & Online Tic-Tac-Toe in `minigameMultiplayer.test.ts`**
- [ ] **Step 2: Run test to verify RED**
  Run: `npx vitest run src/modules/quime/minigames/minigameMultiplayer.test.ts` -> Expected: FAIL.
- [ ] **Step 3: Implement `'online'` mode in `ChessMinigame.tsx` and `TicTacToeMinigame.tsx`**
- [ ] **Step 4: Run test to verify GREEN**
  Run: `npx vitest run src/modules/quime/minigames/minigameMultiplayer.test.ts` -> Expected: PASS.

---

### Task 5: Online 2–4 Player Modes for Memory (`MemoryMinigame`) and Minesweeper (`MinesweeperMinigame`)

**Files:**
- Modify: `src/modules/quime/minigames/MemoryMinigame.tsx`
- Modify: `src/modules/quime/minigames/MinesweeperMinigame.tsx`
- Modify: `src/modules/quime/minigames/minigameMultiplayer.test.ts`

**Interfaces:**
- Consumes: `useMinigameStationContext` from Task 2/3.
- Produces:
  - `MemoryMinigame` Online (2–4p):
    - Turn-based 2–4p deck synchronized by Host (`matchedBySeat?: number`).
    - In `livre` / `relogio`: matching a pair awards points + pair count to `activeTurnSeat` and keeps their turn; mismatch advances `activeTurnSeat = (activeTurnSeat + 1) % seatCount` after 640 ms reveal. Live 2–4p colored scoreboard + winner/podium banner.
    - In `rpg` (Raid Co-op 2–4p): shared team HP (`100 + (seatCount - 1) * 35`) and boss HP scaled (`Math.round(baseHp * (1 + (seatCount - 1) * 0.45))`), players alternate turns attacking/healing/shielding together.
  - `MinesweeperMinigame` Online Co-op (2–4p):
    - Simultaneous 2–4p tactical co-op board! Host populates mines safely on the first reveal action from any seated player, then applies `reveal`, `flag`, `chord`, and `radar` actions from all 2–4 players, tracking per-player cleared cells/flags (`ownerSeat`) and shared Dungeon hearts/shield/radar charges.

- [ ] **Step 1: Add unit tests for 2–4p Memory turn rotation & RPG scaling and 2–4p Co-op Minesweeper action reduction in `minigameMultiplayer.test.ts`**
- [ ] **Step 2: Run test to verify RED**
  Run: `npx vitest run src/modules/quime/minigames/minigameMultiplayer.test.ts` -> Expected: FAIL.
- [ ] **Step 3: Implement Online 2–4p in `MemoryMinigame.tsx` and `MinesweeperMinigame.tsx`**
- [ ] **Step 4: Run test to verify GREEN**
  Run: `npx vitest run src/modules/quime/minigames/minigameMultiplayer.test.ts` -> Expected: PASS.

---

### Task 6: Online 2–4 Player Real-Time Arcade for Snake (`SnakeMinigame`) and Dino Run (`DinoMinigame`)

**Files:**
- Modify: `src/modules/quime/minigames/SnakeMinigame.tsx`
- Modify: `src/modules/quime/minigames/DinoMinigame.tsx`
- Modify: `src/modules/quime/minigames/minigameMultiplayer.test.ts`

**Interfaces:**
- Consumes: `useMinigameStationContext`, `createSeededRng`, `PLAYER_SEAT_PALETTE` from Task 2/3.
- Produces:
  - `SnakeMinigame` Online Arena (2–4p):
    - 2–4 live player snakes on the 20×16 wrap-around arena, each spawned at its corner with `PLAYER_SEAT_PALETTE[seatIndex]` and player name tag.
    - Non-host players send direction changes immediately over `sendFast` (P2P DataChannel / BroadcastChannel) + Firestore input fallback; Host steps all snakes, apples, golden fruit, powerups, and bonus orbs, broadcasting compact arena snapshots at each grid tick (~10 Hz) over `sendFast` + periodic Firestore state sync. Colliding snakes burst into `+15` Bonus Orbs and respawn after 3s; live 2–4p scoreboard crowns the leader.
  - `DinoMinigame` Online Race (2–4p):
    - Host starts a race heat with a shared `raceSeed` and `raceId`. Every seated player runs local 60 FPS physics against identical deterministic obstacles/pickups/Mecha-Rex beams generated from `createSeededRng(raceSeed)` by distance index (zero input lag!).
    - Each racer broadcasts `{ y, ducking, grounded, alive, score, skinId }` at ~20 Hz via `sendFast` (+ 1s Firestore summary). Remote racers render on the same track with translucent colored Dino sprites and floating nameplates (`DINO_X + seatIndex * 14` offset so all 4 dinos are clearly visible side-by-side without obscuring obstacles, while hitbox fairness remains normalized to each racer's local `DINO_X`). Heat podium crowns 1st–4th when the heat finishes!

- [ ] **Step 1: Add unit tests for deterministic Dino obstacle sequence from `raceSeed` and 2–4p Snake corner spawns / collision orb scoring in `minigameMultiplayer.test.ts`**
- [ ] **Step 2: Run test to verify RED**
  Run: `npx vitest run src/modules/quime/minigames/minigameMultiplayer.test.ts` -> Expected: FAIL.
- [ ] **Step 3: Implement Online 2–4p Arena in `SnakeMinigame.tsx` and Online 2–4p Race in `DinoMinigame.tsx`**
- [ ] **Step 4: Run full test suite, linter/typecheck, no-ai-media check, and production build**
  Run: `npm test`, `npm run lint`, `npm run check:no-ai-media`, `npm run build` -> Expected: 0 errors, all tests PASS.
- [ ] **Step 5: Stage, commit, and push to GitHub (`origin/main`)**
