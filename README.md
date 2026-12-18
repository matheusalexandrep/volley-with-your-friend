# Volley With Your Friends

Jogo de vôlei de praia arcade 3D original, jogável no navegador, construído com **TypeScript + Vite + Three.js**, com suporte a **modo offline contra bots** e **multiplayer online via WebSocket com servidor autoritativo**. Foco em partidas rápidas, times pequenos (`1v1`, `2v2`, `3v3` e `4v4`), timing de toque e ciclo clássico **recepção → levantamento → cortada / largada / bloqueio**.

---

## Como rodar

Pré-requisitos: **Node.js 20+** e **npm**.

```bash
npm install
```

### Rodar cliente + servidor juntos (recomendado para online)
```bash
npm run dev:all
```
- **Cliente Vite**: `http://localhost:5173` (com proxy automático de `/ws` e `/health` para `http://localhost:8080`)
- **Servidor WebSocket/HTTP**: `http://localhost:8080` (health check em `http://localhost:8080/health`)

### Comandos disponíveis

| Comando | Descrição |
|---|---|
| `npm run dev` | Inicia apenas o cliente Vite (ideal para modo offline) |
| `npm run dev:server` | Inicia o servidor WebSocket em modo watch (`tsx watch server/index.ts`) |
| `npm run dev:all` | Inicia cliente e servidor juntos via `concurrently` |
| `npm run build` | Verifica tipos (`tsc --noEmit`) e compila o cliente estático em `dist/` |
| `npm run build:server` | Verifica tipos do servidor (`server/tsconfig.json`) e gera o bundle Node em `dist-server/index.js` |
| `npm run start:server` | Executa o servidor compilado em produção (`node dist-server/index.js`) |
| `npm run preview` | Pré-visualiza o build de produção do cliente |
| `npm test` | Executa toda a suíte Vitest (física, regras, IA, protocolo, determinismo, salas, reconciliação e integração WS) |

---

## Controles

| Ação | Tecla / Mouse |
|---|---|
| Mover | `W` `A` `S` `D` (ou setas) |
| Pular / Bloquear perto da rede / Toss do Saque Viagem | `Espaço` |
| Toque principal (Manchete / 2º Levantamento / Cortada no ar / Saque) | `Clique Esquerdo` ou `J` |
| Toque alternativo (Levantamento no chão / Largada no ar) | `Clique Direito` ou `K` |
| Mergulho (Dive) para alcançar bolas distantes | `Shift` + direção |
| Mirar saque, ataque e largada | `Mouse` |
| Pausar partida (online: menu local, sem pausar o servidor) | `Esc` |
| Painel de debug + hitboxes + trajetória 3D + telemetria de rede | `F1` |
| Reiniciar rally atual (apenas offline) | `R` |
| Alternar câmera lenta `0.35x` (apenas offline) | `T` |

### Mecânicas de Saque e Timing
- **Saque Simples (Seguro)**: posicione-se na linha de fundo com `A`/`D`, mire com o mouse, segure `Clique Esquerdo` ou `J` e solte na faixa dourada (`PERFECT!`).
- **Saque Viagem (Jump Serve)**: pressione `Espaço` para lançar a bola ao alto (toss), corra/pule novamente e pressione `Clique Esquerdo` ou `J` no ar.
- **Sistema de Timing**: avaliado em `PERFECT!`, `GOOD` e `BAD` conforme a precisão do contato. No modo online, o servidor decide os toques de forma autoritativa e envia os eventos confiáveis para áudio, partículas e feedback visual.

---

## Arquitetura do Projeto

A simulação (`src/sim/`, `src/ai/`, `src/game/`) é **100% TypeScript puro e determinística** (sem `Math.random`, `Date.now` ou dependências de DOM/Three.js). O servidor importa e executa exatamente os mesmos módulos do cliente, sem duplicação de código.

```text
server/
  index.ts                 # Servidor HTTP (/health) + WebSocketServer, heartbeat, rate limit e roteamento
  RoomManager.ts           # Criação/busca de salas, códigos de 5 letras, partida rápida e reconexão
  Room.ts                  # Lobby, slots, loop autoritativo 60 Hz, bots de preenchimento e snapshots 25 Hz
  ClientSession.ts         # Sessão WS, ping/RTT, rate limiting e fila de inputs deduplicada por seq
  tsconfig.json            # Checagem estrita de tipos do servidor + módulos compartilhados

src/
  main.ts                  # Bootstrap da aplicação: conecta GameSession (Offline/Online) ↔ Render ↔ UI ↔ Áudio
  config.ts                # Re-export de src/game/config.ts
  game/
    config.ts              # Tuning centralizado (física, timing, IA, quadra, câmera e seção net)
    types.ts               # Tipos compartilhados (PlayerInput, MatchState, PlayerControllerType, Events)
  core/
    GameLoop.ts            # Loop fixo de 60 Hz com acumulador, slow-mo e medição de FPS
    GameSession.ts         # Interface comum: OfflineSession (local) e OnlineSession (rede)
    Storage.ts             # Persistência local (nome do jogador, clientId de reconexão e configurações)
  sim/
    math.ts                # Utilitários vetoriais e solver balístico
    BallPhysics.ts         # Gravidade, arrasto, colisão com chão/rede/postes e previsão de queda
    PlayerSim.ts           # Locomoção, pulo, mergulho com recuperação e bloqueio
    TouchSystem.ts         # Toques contextuais, timing determinístico, bloqueio e saques
    MatchSim.ts            # Máquina de estados do rally, regras oficiais, sets, rodízio e estatísticas
  ai/
    BotController.ts       # IA de time (1v1–4v4, Fácil/Médio/Difícil) usando a mesma interface PlayerInput
  input/
    HumanInput.ts          # Teclado e mouse convertidos em PlayerInput com latch de borda
  net/
    protocol.ts            # Contratos C→S e S→C, PROTOCOL_VERSION, validação Zod e sanitização/clamp
    codec.ts               # Serialização JSON com limite de 4 KB (camada pronta para migrar a binário)
    NetClient.ts           # Conexão WS, reconexão exponencial, RTT e simulador de latência/perda
    SnapshotBuffer.ts      # Buffer com atraso de 100 ms, interpolação suave e extrapolação limitada da bola
    Prediction.ts          # Predição local do próprio jogador (stepPlayer) + reconciliação por seq
  render/
    BeachMap.ts            # Mapa modular "Praia do Sol" (areia, rede, palmeiras, arquibancada, mar)
    PlayerMesh.ts          # Personagens low-poly com poses e nome flutuante dinâmico
    BallMesh.ts            # Bola com textura procedural, rastro e marcador de queda por lado
    DebugOverlay3D.ts      # Trajetória 3D, alcances, bloqueio, alvos da IA e fantasma autoritativo online
    SceneRenderer.ts       # Cena Three.js, câmera 3ª pessoa seguindo localPlayerId e partículas
  audio/
    SoundEngine.ts         # Efeitos via Web Audio API (toques, timing, apito, torcida, clique otimista)
  ui/
    UIManager.ts           # Telas offline + Online Hub, Lobby com chat/slots/pronto, HUD ping e F1 Debug
    styles.css             # Identidade visual de praia esportiva arcade
```

---

## Arquitetura de Rede & Protocolo

- **Servidor Autoritativo (60 Hz)**: cada sala executa `MatchSim.step` em loop próprio de 60 ticks/s (acumulador via `performance.now()`).
- **Redundância e Preservação de Bordas**: clientes enviam `input` a 60 Hz contendo os **últimos 3 comandos** (`{ seq, tick, input }`). A `ClientInputQueue` no servidor processa cada `seq` estritamente uma vez, preservando ações de borda (`jump`, `dive`, `primaryAction`, `secondaryAction`) contra perdas/reordenação sem nunca duplicá-las.
- **Snapshots (25 Hz) + Eventos Confiáveis**: o servidor transmite snapshots compactos com `lastProcessedSeq` individual por cliente, enquanto `SimEvent[]` (toques, pontos, apito, mergulho) trafegam em mensagens `events` separadas para disparar áudio, partículas e banners exatamente uma vez.
- **Predição + Reconciliação + Interpolação**:
  - **Jogador local**: predito localmente com `stepPlayer`, reconciliado ao chegar cada snapshot reaplicando inputs pendentes (`seq > lastProcessedSeq`), com suavização em pequenos desvios e *snap* em divergências grandes (`> 2.2 m`).
  - **Outros jogadores e bola**: interpolados com atraso padrão de `100 ms` via `SnapshotBuffer`, extrapolação da bola limitada a no máximo `1` intervalo de snapshot e marcador de queda recalculado localmente com `predictBallLanding`.
- **Resiliência & Segurança**: heartbeat a cada `5 s` (timeout `15 s`), reconexão exponencial com o mesmo `clientId` restaurando o slot original por até `60 s` (um bot assume durante a ausência), rate limit de `120` pacotes de input/s, payload máximo de `4 KB`, validação Zod + clamp de todos os campos e rejeição explícita de `PROTOCOL_VERSION` divergente.

### Mensagens do Protocolo (`v: 1`)
- **Cliente → Servidor**: `hello`, `create_room`, `join_room`, `leave_room`, `quick_match`, `choose_slot`, `set_ready`, `update_room_config`, `start_match`, `input`, `ping`, `chat`, `request_rematch`, `pause_vote`.
- **Servidor → Cliente**: `welcome`, `error`, `room_state`, `match_start`, `snapshot`, `events`, `pong`, `player_left`, `player_reconnected`, `match_end`, `chat`.

### Depuração de Rede (`F1`)
Em partidas online, o painel `F1` exibe RTT/ping, tick do servidor vs. tick local, snapshots/s, tamanho médio dos pacotes, inputs pendentes, erro de predição em metros, alternador do **Fantasma Autoritativo** (cilindro magenta na posição exata do servidor) e presets de **simulação de latência e perda** (`0ms/0%`, `60ms/1%`, `120ms/5%`, `220ms/10%`).

---

## Variáveis de Ambiente

Copie `.env.example` para `.env` localmente (o `.env` está no `.gitignore` e nunca é versionado):

| Variável | Onde | Padrão | Descrição |
|---|---|---|---|
| `DATABASE_URL` | Servidor (`server/db/client.ts`) | *(opcional)* | Connection string do **Neon DB (PostgreSQL)** com `?sslmode=require`. No GitHub Actions vem de `secrets.DATABASE_URL`. |
| `PORT` | Servidor (`server/index.ts`) | `8080` | Porta HTTP/WebSocket escutada pelo servidor Node |
| `VITE_WS_URL` | Cliente (`src/net/NetClient.ts`) | `/ws` (mesmo host) | URL completa do servidor WebSocket em produção (ex.: `wss://api.seu-jogo.com/ws`) |
| `VITE_API_URL` | Cliente (`src/net/ProfileSync.ts`) | derivado de `VITE_WS_URL` ou mesma origem | URL HTTP opcional da API REST (`/api/*`) |

---

## Banco de Dados (Neon DB / PostgreSQL)

O servidor usa `pg` (`Pool` otimizado para Neon serverless com SSL automático) em [`server/db/`](server/db/) e persiste:
- **`players`**: perfil por `client_id`, nome sanitizado, aparência personalizada (`appearance` em `JSONB`) e estatísticas acumuladas (`matches_played`, `wins`, `losses`, `aces`, `attacks`, `blocks`).
- **`matches`**: histórico das partidas online concluídas (código da sala, formato, sets, placares e participantes).

### Endpoints REST & Saúde
- `GET /health` — status do servidor + verificação de conexão e latência do Neon DB (`database`).
- `GET /api/profile/:clientId` e `PUT /api/profile/:clientId` — leitura e sincronização de nome/aparência do jogador.
- `GET /api/leaderboard` — ranking de jogadores por vitórias/estatísticas.
- `GET /api/matches/recent` — histórico recente de partidas online.

### Comandos & GitHub Actions
```bash
npm run db:migrate   # Cria/atualiza tabelas e índices no Neon DB (idempotente)
npm run db:check     # Testa conexão e latência com o Neon DB
```
O workflow [`.github/workflows/ci-db.yml`](.github/workflows/ci-db.yml) roda testes, builds e aplica automaticamente `npm run db:migrate` e `npm run db:check` usando o secret `DATABASE_URL` configurado no GitHub.

> **Nota**: Sem `DATABASE_URL` definida localmente, o servidor continua funcionando normalmente em modo memória/offline sem quebrar nenhuma partida ou teste.

---

## Deploy em Produção

### 1. Servidor WebSocket (Render, Fly.io ou Railway)
1. Aponte o serviço para este repositório (runtime Node 20+).
2. **Build Command**: `npm ci && npm run build:server`
3. **Start Command**: `npm run start:server`
4. **Health Check Path**: `/health`
5. **Variáveis de ambiente**: configure `DATABASE_URL` com a string do **Neon DB**; a plataforma injeta `PORT` automaticamente (`0.0.0.0:$PORT`).

### 2. Cliente Estático (Cloudflare Pages via GitHub Actions)
O workflow [`.github/workflows/ci-db.yml`](.github/workflows/ci-db.yml) publica automaticamente o build `dist/` no **Cloudflare Pages** a cada push na `main` usando os secrets configurados no GitHub:
- **Repository Secrets**: `DATABASE_URL`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`
- **Repository Variables (opcionais)**:
  - `CLOUDFLARE_PAGES_PROJECT` (padrão: `volley-with-your-friend`, configurado também em [`wrangler.toml`](wrangler.toml))
  - `VITE_WS_URL` (ex.: `wss://volley-server.onrender.com/ws`) e `VITE_API_URL` (ex.: `https://volley-server.onrender.com`)

---

## Ajuste Fino (`src/game/config.ts`)
Todas as constantes de física, timing, IA e rede (`GAME_CONFIG.net`) ficam centralizadas em [`src/game/config.ts`](src/game/config.ts).
