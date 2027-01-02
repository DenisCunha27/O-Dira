# Quimê — Modo Multiplayer Online por Estação Física (6 Minigames)

**Data:** 2027-01-02
**Escopo:** Adicionar um modo **Mesa Online** (além de *1P vs IA / Solo* e *2P Local*) a todos os 6 minigames do mundo multiplayer do Quimê (`chess`, `tictactoe`, `memory`, `minesweeper`, `snake`, `dino`), com entrada direta pela estação física do mapa.

---

## 1. Intenção e Motivação
O mundo de Quimê agora é multiplayer em tempo real (Vila, Hotel, Casas da Área Residencial e Pizzaria FNaF). Quando duas ou mais pessoas caminham até o mesmo tabuleiro ou fliperama físico no mesmo mapa e interagem com ele, elas devem conseguir sentar na mesma mesa e jogar juntas imediatamente, sem perder os modos Solo/vs IA e 2P Local existentes.

## 2. Metas, Não-Metas e Anti-Metas
- **Metas:**
  - Entrada direta por estação física (`stationKey` determinístico derivado de `mapId`, `stationId` e `minigameId`).
  - Suporte a **2 jogadores + espectadores** em **Xadrez** e **Jogo da Velha** (em todas as variantes: 3×3, 4×4, Ultimate 9×9, Engole-Peça e Infinito).
  - Suporte a **2 a 4 jogadores** na mesma partida em **Memória** (Duelo de Pares por turnos + Raid Co-op RPG), **Campo Minado** (Co-op Tático + Masmorra Co-op), **Cobrinha** (Arena 2–4p com cores distintas, colisão em Orbs +15 e placar ao vivo) e **Dino Run** (Corrida Simultânea 2–4p com obstáculos determinísticos por semente e dinos fantasmas/ao vivo na pista).
  - Arquitetura híbrida: documento da estação no Firestore (`quime_minigames/{stationKey}` + subcoleção sem contenção `inputs/{userId}`) + canal WebRTC P2P automático (`P2pSessionRoom` / `BroadcastChannel`) para telemetria de baixa latência (20–30 Hz em Cobra e Dino).
  - Migração e promoção automática de Host caso o Host atual saia da mesa ou fique inativo (>25s sem heartbeat), mantendo a partida viva.
- **Não-Metas:**
  - Matchmaking global entre mapas diferentes (a mesa pertence fisicamente ao objeto daquele mapa, inclusive dentro da casa `house:<uid>` visitada por amigos).
- **Anti-Metas:**
  - Quebrar ou remover qualquer modo Solo, vs IA ou 2P Local existente, ou impedir jogo offline.
  - Poluir cabeçalhos com textos longos ou violar `minimal-icon-ui` / `clean-architecture-guard` (zero `any`, zero `title="..."` nativo).

## 3. Abordagens Consideradas e Escolha
1. **Híbrida Firestore por Estação + Canal WebRTC P2P Automático (Escolhida):** Firestore garante descoberta imediata de quem está sentado na estação física, controle seguro de assentos (1..4 + espectadores) e persistência de estado de tabuleiro, enquanto `P2pSessionRoom` (RTCDataChannel + BroadcastChannel) entrega ticks rápidos de ação para Cobra e Dino sem custo de escrita por frame.
2. **100% Firestore Host-Autoritativo:** Descartada para ticks rápidos de Cobra/Dino devido à latência (~180 ms) e volume de escritas.
3. **100% WebRTC Efêmero sem documento de estação:** Descartada por dificultar entrada tardia/espectadores e recuperação de estado de tabuleiro sob NAT estrito.

## 4. Arquitetura e Fluxo de Dados

### 4.1 Identificação da Estação Física
- `QuimeEngine`: ao interagir com um `MapInteractable` com `minigameId`, emite `onOpenMinigame(minigameId, label, stationId)` onde `stationId = obj.linkedPropId || obj.id`.
- `buildMinigameStationKey(mapId, stationId, gameId)`: normaliza caracteres para `^[a-zA-Z0-9_-]{1,128}$` (ex.: `st_vila-quime-pracinha__table-chess__chess`), compatível com `isValidId` nas Firestore Rules.

### 4.2 Coleções e Regras Firestore (`firestore.rules`)
- `/quime_minigames/{stationKey}`:
  - `hubId`: `'global'`
  - `stationKey`: `string` (`== stationKey`)
  - `mapId`: `string` (`1..160`)
  - `stationId`: `string` (`1..120`)
  - `gameId`: `'chess' | 'tictactoe' | 'memory' | 'minesweeper' | 'snake' | 'dino'`
  - `hostUid`: `string`
  - `hostName`: `string` (`1..80`)
  - `status`: `'waiting' | 'playing' | 'finished'`
  - `maxSeats`: `int` (`2` para `chess`/`tictactoe`, `4` para os demais)
  - `seatUids`: `list` (`1..4` UIDs únicos)
  - `seatsJson`: `string` (`<= 4000`, lista de `{ uid, name, color, seatIndex, joinedAtMs }`)
  - `stateSeq`: `int` (`>= 0`)
  - `stateJson`: `string` (`<= 45000`, estado autoritativo serializado da partida)
  - `createdAt`, `updatedAt`: `timestamp` (`request.time`)
  - **Permissões:** Leitura para usuários autenticados (`hubId == 'global'`). Criação por usuário verificado (`hostUid == auth.uid`). Atualização pelo `hostUid` atual, **ou** entrada/saída do próprio `auth.uid` em `seatUids`/`seatsJson` respeitando `maxSeats`, **ou** reivindicação de `hostUid` por um membro sentado quando o documento estiver expirado/órfão ou quando o antigo host saiu de `seatUids`. Exclusão pelo último jogador ao sair ou pelo `hostUid`.
- `/quime_minigames/{stationKey}/inputs/{userId}`:
  - `uid`: `string` (`== userId == auth.uid`)
  - `actorName`: `string` (`1..80`)
  - `actionSeq`: `int` (`0..1000000000`)
  - `actionKind`: `string` (`<= 40`)
  - `payloadJson`: `string` (`<= 4000`)
  - `updatedAt`: `timestamp` (`request.time`)
  - **Permissões:** Escrita apenas pelo próprio `userId` verificado; exclusão pelo próprio `userId` ou `hostUid` da estação.
- `/p2pRooms/{roomId}/signals/{peerId}`:
  - Regras explícitas para sinalização WebRTC (`offer`, `answer`, `peerId`, `name`, `kind`, `hostId`, `hostName`, `createdAt`, `updatedAt`) para que `P2pSessionRoom` funcione em produção entre navegadores/redes distintas com `api/turn-credentials` + STUN.

### 4.3 Canal Híbrido (`useMinigameStationSession`)
- Barra compacta de Mesa Online no `MinigameHostModal` (ou injetada via contexto/props nos 6 minigames):
  - Mostra jogadores sentados na estação (`1/2` ou `1/4`), suas cores/iniciais, indicador de **Espectador** se lotado (com botão de ícone para ocupar assento livre) e alternância limpa entre **Local (IA / 2P)** e **Mesa Online da Estação**.
  - Quando autenticado e outro jogador já está na estação (ou ao clicar em **Mesa Online**), conecta-se automaticamente à mesa física.
- `P2pSessionRoom` estendido com pacote `{ type: 'minigame_fast'; stationKey: string; senderUid: string; seq: number; payload: Record<string, unknown> }` e busca opcional de servidores ICE em `/api/turn-credentials` com fallback STUN imediato.

### 4.4 Mecânicas Multiplayer por Jogo
1. **Xadrez (`ChessMinigame` — 2 assentos + espectadores):**
   - Assento 0 = Brancas (`w`), Assento 1 = Pretas (`b`), demais = Espectadores ao vivo.
   - Tabuleiro gira automaticamente para Pretas (opcional ou perspectiva clara com indicador de cor), bloqueia clique no turno do oponente, sincroniza lances, relógio, promoção, Névoa de Guerra (filtrada pela cor do próprio assento; espectadores veem tabuleiro completo) e Cartas Caóticas.
2. **Jogo da Velha (`TicTacToeMinigame` — 2 assentos + espectadores):**
   - Assento 0 = `X`, Assento 1 = `O`, demais = Espectadores.
   - Host escolhe variante (`3×3`, `4×4`, `Ultimate 9×9`, `Engole-Peça`, `Infinito`) e ambos jogam sincronizados com placar da mesa e revanche imediata.
3. **Memória (`MemoryMinigame` — 2 a 4 assentos):**
   - **Duelo de Pares (Livre / Relógio):** Baralho embaralhado determinístico pelo Host; jogadores alternam turnos na ordem dos assentos. Acertou um par -> soma pontos para seu assento e continua jogando! Errou -> vira de volta após 640 ms e passa a vez ao próximo assento. Placar colorido dos 2–4 jogadores e pódio ao final.
   - **Raid Co-op RPG (2–4p):** Equipe compartilha HP/Escudo escalado e ataca junta os chefes (Dragão, Lich, Kraken) alternando turnos.
4. **Campo Minado (`MinesweeperMinigame` — 2 a 4 assentos):**
   - **Co-op Tático Simultâneo:** Primeiro clique gera as minas no Host e sincroniza o mapa para os até 4 jogadores. Qualquer jogador sentado pode revelar células, fazer *chording* ou marcar bandeiras (com cor/contador de células abertas por jogador). No modo **Dungeon Co-op**, os 3 corações, escudo e cargas de Radar 3×3 são compartilhados pela equipe.
5. **Cobrinha (`SnakeMinigame` — 2 a 4 assentos):**
   - **Arena Online 2–4p:** Grade 20×16 sem paredes externas; cada jogador controla sua cobra com paleta exclusiva (Verde, Rosa, Ciano, Âmbar). Direções trafegam via P2P rápido + input Firestore; Host simula frutas, fruta dourada, power-ups e colisões a cada passo e transmite snapshot compacto. Cobra que colide explode em Orbs `+15` e renasce em 3s; rodada de 90s (ou modo contínuo com botão de nova bateria) destaca o líder ao vivo.
6. **Dino Run (`DinoMinigame` — 2 a 4 assentos):**
   - **Corrida Simultânea 2–4p:** Semente (`seed`) determinística gera exatamente os mesmos obstáculos, biomas e ataques do Mecha-Rex para todos os corredores da bateria. Cada jogador controla seu próprio Dino localmente a 60 FPS (zero input lag!) e transmite `{ y, ducking, alive, score, skinId }` a ~20 Hz via P2P (com fallback Firestore). Os dinos dos outros 1–3 jogadores são desenhados na mesma pista com etiqueta de nome/cor translúcida; vence quem alcançar a maior pontuação na bateria quando todos tropeçarem (com largada sincronizada).
