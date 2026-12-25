import type { NetDebugStats } from '../core/GameSession';
import {
  CLOTHING_COLOR_PRESETS,
  createRandomAppearance,
  DEFAULT_APPEARANCE,
  EYE_COLOR_PRESETS,
  HAIR_COLOR_PRESETS,
  SKIN_TONE_PRESETS,
} from '../core/Storage';
import { GAME_CONFIG } from '../game/config';
import { getServeGuideById, SERVE_GUIDE_STYLES } from '../game/serveGuide';
import {
  CHARACTER_LAYERS,
  type BestOfSets,
  type BotDifficulty,
  type BottomStyle,
  type CharacterAppearance,
  type CharacterLayer,
  type EyebrowStyle,
  type GraphicsQuality,
  type HairStyle,
  type HeadAccessory,
  type MatchConfig,
  type MatchState,
  type PointsPerSet,
  type ServeGuideStyleId,
  type ShoeStyle,
  type SockStyle,
  type TeamFormat,
  type TeamId,
  type TopStyle,
  type TouchEvent,
  type TouchType,
  type TrainingActivity,
  type TrainingConfig,
  type TrainingStatusInfo,
  type UserSettings,
  type WristbandStyle,
} from '../game/types';
import { getDefaultTrainingConfig } from '../sim/TrainingSim';
import type { ConnectionStatus, NetSimSettings } from '../net/NetClient';
import type { P2PPeerState } from '../net/P2PMesh';
import type {
  ChatBroadcast,
  MatchConfigOnline,
  PublicRoomSummary,
  RoomStatePayload,
} from '../net/protocol';
import type { NetMode } from '../net/SalaClient';

export type AppScreen =
  | 'welcome'
  | 'menu'
  | 'customize'
  | 'setup'
  | 'online_menu'
  | 'lobby'
  | 'controls'
  | 'settings'
  | 'playing'
  | 'paused'
  | 'end';

type CustomizeTab = 'appearance' | 'hair' | 'clothes' | 'colors' | 'accessories';

export interface UIActions {
  onSavePlayerName(name: string): void;
  onStartMatch(config: MatchConfig): void;
  onRematch(): void;
  onUpdateSettings(settings: UserSettings): void;
  onResumeMatch(): void;
  onPauseMatch(): void;
  onQuitToMenu(): void;
  onRestartRally(): void;
  onToggleSlowMo(): void;
  onToggleDebug(): void;
  onToggleGhost(): void;
  onSetNetSim(settings: NetSimSettings): void;
  onUiClick(): void;
  // Online actions
  onEnterOnlineMenu(): void;
  onLeaveOnlineMenu(): void;
  onCreateRoom(config: MatchConfigOnline): void;
  onJoinRoom(code: string): void;
  onQuickMatch(): void;
  onRefreshRooms(): void;
  onLeaveRoom(): void;
  onChooseSlot(team: TeamId, slotIndex: number): void;
  onSetReady(ready: boolean): void;
  onUpdateRoomConfig(config: MatchConfigOnline): void;
  onStartOnlineMatch(): void;
  onSendChat(text: string): void;
  onRequestRematch(): void;
  // Training Mode actions
  onStartTraining(activity?: TrainingActivity): void;
  onTrainingSetActivity(activity: TrainingActivity): void;
  onTrainingUpdateConfig(partial: Partial<TrainingConfig>, restartNow?: boolean): void;
  onTrainingRestartServe(): void;
  onTrainingRestartDrill(): void;
  onTrainingEnterFree(): void;
  onTrainingResetAll(): void;
  onTrainingToggleBall(): void;
  onTrainingLaunchConfiguredToss(): void;
  onTrainingSetMenuOpen(open: boolean): void;
  // Character Customization actions
  onPreviewAppearance(draft: CharacterAppearance): void;
  onSaveAppearance(saved: CharacterAppearance): void;
  onCancelAppearance(): void;
  onSetCustomizerLayers(layers: Record<CharacterLayer, boolean>): void;
}

const TRAINING_ACTIVITY_META: Record<
  TrainingActivity,
  { icon: string; title: string; short: string; desc: string }
> = {
  serve: {
    icon: '🏐',
    title: 'Treinamento de Saque',
    short: 'SAQUE',
    desc: 'Pratique saques convencionais, lançamentos altos/baixos, localização, trajetórias e cortada de saque.',
  },
  spike: {
    icon: '⚡',
    title: 'Treinamento de Cortada',
    short: 'CORTADA',
    desc: 'Levantamento automático configurável para praticar tempo de salto, contato no ar e direção do ataque.',
  },
  set: {
    icon: '🎯',
    title: 'Treinamento de Levantamento',
    short: 'LEVANTAMENTO',
    desc: 'Pratique lançamentos em diferentes alturas, controle o local com o mouse e observe a trajetória.',
  },
  receive: {
    icon: '🛡️',
    title: 'Treinamento de Recepção',
    short: 'RECEPÇÃO',
    desc: 'Receba bolas vindas do outro lado, treine deslocamento, mergulho e controle de direção do passe.',
  },
  free: {
    icon: '🏃',
    title: 'Movimentação Livre',
    short: 'LIVRE',
    desc: 'Explore toda a quadra livremente; pegue (E), posicione e lance a bola para testar qualquer mecânica.',
  },
};

const TOUCH_LABELS: Record<TouchType, string> = {
  bump: 'MANCHETE',
  set: 'LEVANTAMENTO',
  spike: 'CORTADA',
  tip: 'LARGADA',
  block: 'BLOQUEIO',
  serve_underhand: 'SAQUE',
  serve_jump: 'CORTADA DE SAQUE',
};

const DEFAULT_ONLINE_ROOM_CFG: MatchConfigOnline = {
  teamFormat: 3,
  difficulty: 'medium',
  pointsPerSet: 15,
  bestOf: 3,
  switchSides: true,
  isPublic: true,
  fillWithBots: true,
};

export class UIManager {
  private readonly root: HTMLElement;
  private readonly actions: UIActions;
  private screen: AppScreen = 'welcome';
  private playerName = '';
  private clientId = '';
  private settings: UserSettings;
  private setupConfig: MatchConfig;
  private returnFromSettings: AppScreen = 'menu';

  // Online UI state
  private netMode: NetMode = 'webrtc';
  private connectionStatus: ConnectionStatus = 'disconnected';
  private onlineError: string | null = null;
  private roomState: RoomStatePayload | null = null;
  private publicRooms: PublicRoomSummary[] = [];
  private p2pPeerStates = new Map<string, P2PPeerState>();
  private p2pRematchVotes: string[] = [];
  private createRoomDraft: MatchConfigOnline = { ...DEFAULT_ONLINE_ROOM_CFG };
  private chatMessages: ChatBroadcast[] = [];
  private isOnlineMatch = false;
  private isTrainingMode = false;
  private localPlayerId = 'A-0';
  private showGhost = true;
  private netNoticeText: string | null = null;
  private netNoticeTimer = 0;
  private debugUpdateAccum = 1;

  // Training UI state
  private trainingConfig: TrainingConfig = getDefaultTrainingConfig('serve');
  private trainingStatus: TrainingStatusInfo = {
    activity: 'serve',
    attempts: 0,
    holdingBall: true,
    lastShotSummary: null,
  };
  private trainingMenuTab: 'activities' | 'settings' | 'serve_guide' | null = null;
  /** Optional user-chosen serve style tip in Training Mode (null by default — NEVER forced!) */
  private selectedServeGuideStyle: ServeGuideStyleId | null = null;

  // Character Customization UI state
  private savedAppearance: CharacterAppearance;
  private draftAppearance: CharacterAppearance;
  private customizeTab: CustomizeTab = 'appearance';
  private customizerYaw = 0.25;
  private customizerFocus: 'full' | 'head' = 'full';
  private customizerSavedNotice = false;
  private customizerLayers: Record<CharacterLayer, boolean> = {
    body: true,
    face: true,
    hair: true,
    top: true,
    bottom: true,
    shoes: true,
    accessories: true,
  };

  // Live HUD element refs (updated at 60Hz without rebuilding DOM)
  private hudRefs: {
    scoreA: HTMLElement;
    scoreB: HTMLElement;
    setsA: HTMLElement;
    setsB: HTMLElement;
    nameA: HTMLElement;
    nameB: HTMLElement;
    serveDotA: HTMLElement;
    serveDotB: HTMLElement;
    setTag: HTMLElement;
    touchCountText: HTMLElement;
    touchPips: HTMLElement[];
    rowBadge: HTMLElement;
    timingToast: HTMLElement;
    timingGrade: HTMLElement;
    timingSub: HTMLElement;
    timingSpeed: HTMLElement;
    slowMoVignette: HTMLElement;
    spikePanel: HTMLElement;
    spikeFill: HTMLElement;
    spikeGoldZone: HTMLElement;
    spikePct: HTMLElement;
    spikeSpeed: HTMLElement;
    spikeBounds: HTMLElement;
    pointBanner: HTMLElement;
    pointTitle: HTMLElement;
    pointDetail: HTMLElement;
    servePanel: HTMLElement;
    serveTitle: HTMLElement;
    serveClock: HTMLElement;
    serveSweetZone: HTMLElement;
    serveFill: HTMLElement;
    serveHint: HTMLElement;
    setPanel: HTMLElement;
    setFill: HTMLElement;
    setLabel: HTMLElement;
    footerHint: HTMLElement;
    slowMoBadge: HTMLElement;
    netBadge: HTMLElement;
    reconnectBanner: HTMLElement;
    netToast: HTMLElement;
    debugPanel: HTMLElement;
    debugBody: HTMLElement;
    debugNetBody: HTMLElement;
    trainingActivityLabel: HTMLElement | null;
    trainingSummary: HTMLElement | null;
    trainingHoldBtn: HTMLElement | null;
    trainingGuideChip: HTMLElement | null;
    trainingModalHost: HTMLElement | null;
  } | null = null;

  private lastShownTouchTick = -1;
  private lastServeHintPhase: string | null = null;
  private lastNetBadgeHtml = '';
  private lastPublicRoomsKey = '';
  private lastRoomStateKey = '';
  private timingHideTimer = 0;

  constructor(
    root: HTMLElement,
    initialName: string,
    clientId: string,
    initialSettings: UserSettings,
    initialAppearance: CharacterAppearance,
    actions: UIActions
  ) {
    this.root = root;
    this.playerName = initialName;
    this.clientId = clientId;
    this.settings = { ...initialSettings };
    this.savedAppearance = { ...initialAppearance };
    this.draftAppearance = { ...initialAppearance };
    this.actions = actions;
    this.setupConfig = {
      playerName: initialName || 'Jogador',
      teamFormat: GAME_CONFIG.rules.defaultTeamSize,
      difficulty: 'medium',
      pointsPerSet: GAME_CONFIG.rules.defaultPointsPerSet,
      bestOf: GAME_CONFIG.rules.defaultBestOf,
      switchSides: true,
    };
  }

  public getScreen(): AppScreen {
    return this.screen;
  }

  public setMatchContext(isOnline: boolean, localPlayerId: string, isTraining = false): void {
    this.isOnlineMatch = isOnline;
    this.localPlayerId = localPlayerId;
    this.isTrainingMode = isTraining;
    this.trainingMenuTab = null;
  }

  public setTrainingState(config: TrainingConfig, status: TrainingStatusInfo): void {
    const prevActivity = this.trainingConfig.activity;
    this.trainingConfig = { ...config };
    this.trainingStatus = { ...status };
    this.refreshTrainingTopBar();
    if (this.trainingMenuTab) {
      // Never rebuild the modal DOM while the user is actively dragging a range slider
      const activeEl = document.activeElement as HTMLInputElement | null;
      const draggingSlider =
        activeEl?.tagName === 'INPUT' &&
        activeEl.type === 'range' &&
        Boolean(this.hudRefs?.trainingModalHost?.contains(activeEl));
      if (!draggingSlider && (this.trainingMenuTab !== 'settings' || prevActivity !== config.activity)) {
        this.renderTrainingModal();
      }
    }
  }

  public isTrainingMenuOpen(): boolean {
    return this.trainingMenuTab !== null;
  }

  public toggleTrainingMenu(tab: 'activities' | 'settings' | 'serve_guide' | null): void {
    this.trainingMenuTab = tab;
    this.renderTrainingModal();
  }

  public getCustomizerCameraState(): { yaw: number; focus: 'full' | 'head' } {
    return { yaw: this.customizerYaw, focus: this.customizerFocus };
  }

  public closeTrainingMenu(): void {
    this.trainingMenuTab = null;
    this.renderTrainingModal();
  }

  public setNetMode(mode: NetMode): void {
    if (this.netMode === mode) return;
    this.netMode = mode;
    if (this.screen === 'online_menu') {
      this.renderOnlineMenu();
    } else if (this.screen === 'lobby') {
      this.renderLobby();
    }
  }

  public setConnectionStatus(status: ConnectionStatus): void {
    if (this.connectionStatus === status) return;
    this.connectionStatus = status;
    if (this.screen === 'online_menu') {
      this.renderOnlineMenu();
    } else if (this.screen === 'lobby') {
      this.renderLobby();
    }
  }

  public setOnlineError(message: string | null): void {
    if (this.onlineError === message) return;
    this.onlineError = message;
    if (this.screen === 'online_menu') {
      this.renderOnlineMenu();
    } else if (this.screen === 'lobby') {
      this.renderLobby();
    }
  }

  public setPublicRooms(rooms: PublicRoomSummary[]): void {
    const key = JSON.stringify(rooms);
    if (key === this.lastPublicRoomsKey) return;
    this.lastPublicRoomsKey = key;
    this.publicRooms = rooms;
    if (this.screen === 'online_menu') {
      this.renderOnlineMenu();
    }
  }

  public setP2PPeerStates(states: Map<string, P2PPeerState>): void {
    let changed = states.size !== this.p2pPeerStates.size;
    if (!changed) {
      for (const [k, v] of states) {
        if (this.p2pPeerStates.get(k) !== v) {
          changed = true;
          break;
        }
      }
    }
    if (!changed) return;
    this.p2pPeerStates = new Map(states);
    if (this.screen === 'lobby') {
      this.renderLobby();
    }
  }

  public setP2PRematchVotes(votes: string[]): void {
    this.p2pRematchVotes = [...votes];
    if (this.screen === 'end' && this.roomState) {
      const btn = document.getElementById('btn-end-rematch');
      if (btn) {
        const connectedHumans = this.roomState.slots.filter((s) => !s.isBot && s.connected).length;
        const voted = this.p2pRematchVotes.includes(this.clientId);
        btn.textContent = voted
          ? `Aguardando Revanche (${this.p2pRematchVotes.length}/${connectedHumans})`
          : `Pedir Revanche (${this.p2pRematchVotes.length}/${connectedHumans})`;
      }
    }
  }

  public setRoomState(room: RoomStatePayload | null): void {
    const nextKey = room ? JSON.stringify(room) : '';
    const unchanged = nextKey === this.lastRoomStateKey && this.onlineError === null;
    this.lastRoomStateKey = nextKey;
    this.roomState = room;
    this.onlineError = null;
    if (room === null) {
      this.chatMessages = [];
      return;
    }
    if (unchanged && this.screen === 'lobby') {
      return;
    }
    if (this.screen === 'lobby') {
      this.renderLobby();
    } else if (this.screen === 'end' && this.isOnlineMatch) {
      // Update rematch vote counter on End screen without wiping layout
      const btn = document.getElementById('btn-end-rematch');
      if (btn) {
        const connectedHumans = room.slots.filter((s) => !s.isBot && s.connected).length;
        const voted = room.rematchVotes.includes(this.clientId);
        btn.textContent = voted
          ? `Aguardando Revanche (${room.rematchVotes.length}/${connectedHumans})`
          : `Pedir Revanche (${room.rematchVotes.length}/${connectedHumans})`;
      }
    }
  }

  public addChatMessage(msg: ChatBroadcast): void {
    this.chatMessages.push(msg);
    if (this.chatMessages.length > 40) this.chatMessages.shift();
    if (this.screen === 'lobby') {
      const box = document.getElementById('lobby-chat-messages');
      if (box) {
        const line = document.createElement('div');
        line.innerHTML = `<strong style="color:#63e6be;">${this.escapeHtml(msg.senderName)}:</strong> ${this.escapeHtml(msg.text)}`;
        box.appendChild(line);
        box.scrollTop = box.scrollHeight;
      }
    }
  }

  public showNetNotice(text: string): void {
    this.netNoticeText = text;
    this.netNoticeTimer = 3.2;
  }

  public setShowGhost(show: boolean): void {
    this.showGhost = show;
  }

  public setScreen(screen: AppScreen, matchState?: MatchState): void {
    const prevScreen = this.screen;
    this.screen = screen;
    document.getElementById('app')?.setAttribute('data-screen', screen);

    // Toggle pause overlay cleanly in-place without tearing down & flashing the playing HUD!
    if (screen === 'paused' && prevScreen === 'playing' && this.hudRefs) {
      document.getElementById('pause-modal-overlay')?.remove();
      this.appendPauseModal();
      return;
    }
    if (screen === 'playing' && prevScreen === 'paused' && this.hudRefs) {
      document.getElementById('pause-modal-overlay')?.remove();
      return;
    }

    this.hudRefs = null;

    switch (screen) {
      case 'welcome':
        this.renderWelcome();
        break;
      case 'menu':
        this.renderMainMenu();
        break;
      case 'customize':
        this.renderCustomize();
        break;
      case 'setup':
        this.renderMatchSetup();
        break;
      case 'online_menu':
        this.renderOnlineMenu();
        break;
      case 'lobby':
        this.renderLobby();
        break;
      case 'controls':
        this.renderControls();
        break;
      case 'settings':
        this.renderSettings();
        break;
      case 'playing':
        this.renderPlayingHUD(matchState);
        break;
      case 'paused':
        this.renderPlayingHUD(matchState);
        this.appendPauseModal();
        break;
      case 'end':
        if (matchState) this.renderEndScreen(matchState);
        break;
    }
  }

  /**
   * Keeps the outer `.screen-overlay` and `.card` mounted in-place across updates/transitions
   * so Chrome never tears down the GPU backdrop compositor layer or flashes like a page reload.
   */
  private renderIntoOverlay(
    overlayClass: string,
    cardClass: string,
    innerHtml: string,
    cardStyle = ''
  ): void {
    let overlay = this.root.firstElementChild as HTMLElement | null;
    const isReusableOverlay =
      overlay !== null &&
      this.root.childElementCount === 1 &&
      overlay.classList.contains('screen-overlay') &&
      overlay.id !== 'pause-modal-overlay';

    if (!isReusableOverlay) {
      this.root.innerHTML = '';
      overlay = document.createElement('div');
      this.root.appendChild(overlay);
    }
    if (overlay!.className !== overlayClass) {
      overlay!.className = overlayClass;
    }

    let card = overlay!.firstElementChild as HTMLElement | null;
    const isReusableCard =
      card !== null && overlay!.childElementCount === 1 && card.classList.contains('card');
    const prevScrollTop = isReusableCard ? card!.scrollTop : 0;

    if (!isReusableCard) {
      overlay!.innerHTML = '';
      card = document.createElement('div');
      overlay!.appendChild(card);
    }
    if (card!.className !== cardClass) {
      card!.className = cardClass;
    }
    card!.style.cssText = cardStyle;
    card!.innerHTML = innerHtml;
    if (isReusableCard && prevScrollTop > 0) {
      card!.scrollTop = prevScrollTop;
    }
  }

  private renderWelcome(): void {
    this.renderIntoOverlay(
      'screen-overlay',
      'card',
      `
          <div class="brand-badge">☀️ Vôlei de Praia Arcade 3D</div>
          <h1 class="title-xl">Volley With Your Friends</h1>
          <p class="subtitle">
            Partidas rápidas com foco em recepção, levantamento, cortada e timing — offline contra bots ou online com amigos.
          </p>
          <form id="welcome-form">
            <div class="field-group">
              <label class="field-label" for="player-name-input">Seu nome na quadra</label>
              <input
                id="player-name-input"
                class="text-input"
                type="text"
                maxlength="16"
                placeholder="Ex.: Matheus"
                value="${this.escapeHtml(this.playerName)}"
                required
              />
            </div>
            <button type="submit" class="btn btn-primary" id="btn-enter-menu">
              Entrar na Praia →
            </button>
          </form>
      `
    );

    const input = document.getElementById('player-name-input') as HTMLInputElement;
    const form = document.getElementById('welcome-form') as HTMLFormElement;
    input.focus();
    input.select();

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const val = input.value.trim();
      if (!val) {
        input.focus();
        return;
      }
      this.actions.onUiClick();
      this.playerName = val;
      this.setupConfig.playerName = val;
      this.actions.onSavePlayerName(val);
      this.setScreen('menu');
    });
  }

  private renderMainMenu(): void {
    this.renderIntoOverlay(
      'screen-overlay menu-split-overlay',
      'card menu-right-card',
      `
          <div class="brand-badge">🏐 Praia do Sol • Arcade 3D</div>
          <h1 class="title-xl">Volley With Your Friends</h1>
          <div class="player-chip">
            <div>
              <div style="font-size:11px;color:#b8c7d9;text-transform:uppercase;font-weight:700;">Jogador</div>
              <div class="player-chip-name">${this.escapeHtml(this.playerName)}</div>
            </div>
            <button class="btn btn-ghost" id="btn-change-name">Trocar nome</button>
          </div>
          <div class="btn-stack">
            <button class="btn btn-primary" id="btn-play-online">🌐 Jogar Online</button>
            <button class="btn btn-teal" id="btn-play-bots">🤖 Jogar contra Bots</button>
            <button class="btn btn-training" id="btn-play-training">🎯 Modo Treinamento</button>
            <button class="btn btn-customize" id="btn-customize-char">🎨 Personalizar Personagem</button>
            <button class="btn btn-secondary" id="btn-controls">Controles</button>
            <button class="btn btn-secondary" id="btn-settings">Configurações</button>
          </div>
      `
    );

    document.getElementById('btn-play-online')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.onlineError = null;
      this.actions.onEnterOnlineMenu();
    });
    document.getElementById('btn-play-bots')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.setScreen('setup');
    });
    document.getElementById('btn-play-training')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.actions.onStartTraining('serve');
    });
    document.getElementById('btn-customize-char')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.draftAppearance = { ...this.savedAppearance };
      this.customizeTab = 'appearance';
      this.customizerYaw = 0.25;
      this.customizerFocus = 'head';
      this.customizerSavedNotice = false;
      for (const layer of CHARACTER_LAYERS) this.customizerLayers[layer] = true;
      this.actions.onSetCustomizerLayers({ ...this.customizerLayers });
      this.actions.onPreviewAppearance(this.draftAppearance);
      this.setScreen('customize');
    });
    document.getElementById('btn-controls')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.setScreen('controls');
    });
    document.getElementById('btn-settings')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.returnFromSettings = 'menu';
      this.setScreen('settings');
    });
    document.getElementById('btn-change-name')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.setScreen('welcome');
    });
  }

  private renderOnlineMenu(): void {
    const prevCodeEl = document.getElementById('room-code-input') as HTMLInputElement | null;
    const preservedCode = prevCodeEl?.value ?? '';
    const codeWasFocused = prevCodeEl !== null && document.activeElement === prevCodeEl;
    const codeSelStart = prevCodeEl?.selectionStart ?? preservedCode.length;
    const codeSelEnd = prevCodeEl?.selectionEnd ?? preservedCode.length;

    const isWsRoomMode = this.netMode === 'ws';
    const statusLabel: Record<ConnectionStatus, string> = {
      connected: isWsRoomMode ? 'Sala DO Conectada' : 'Conectado ao servidor',
      connecting: 'Conectando…',
      reconnecting: 'Reconectando…',
      disconnected: isWsRoomMode ? 'Pronto • Sala DO (WS)' : 'Desconectado',
    };
    const isConnected = this.connectionStatus === 'connected';
    const canAct = isWsRoomMode || isConnected;
    const disabledAttr = !canAct ? 'disabled style="opacity:0.55;cursor:not-allowed;"' : '';
    const cfg = this.createRoomDraft;
    const diffLabel: Record<BotDifficulty, string> = {
      easy: 'Fácil',
      medium: 'Médio',
      hard: 'Difícil',
    };

    const roomsHtml = isWsRoomMode
      ? `<div class="online-rooms-empty">
           <strong>⚡ Servidor de Sala Dedicada (Durable Objects • América do Sul)</strong><br/>
           Cada sala sobe sob demanda ao criar/entrar e hiberna automaticamente quando vazia.<br/>
           Crie uma sala ao lado e envie o código para o seu amigo, ou digite o código abaixo!
         </div>`
      : !isConnected
        ? `<div class="online-rooms-empty">Aguardando conexão com o servidor online…</div>`
        : this.publicRooms.length === 0
          ? `<div class="online-rooms-empty">Nenhuma sala pública aberta agora. Crie uma nova sala ao lado ou clique em Partida Rápida!</div>`
          : this.publicRooms
              .map((r) => {
                const inLobby = r.phase === 'lobby';
                const isFull = r.humanCount >= r.maxPlayers;
                const canJoin = inLobby && !isFull;
                return `
                  <div class="online-room-row">
                    <div class="online-room-info">
                      <div class="online-room-title">
                        <span class="online-room-code">${this.escapeHtml(r.code)}</span>
                        <strong>Sala de ${this.escapeHtml(r.hostName)}</strong>
                      </div>
                      <div class="online-room-meta">
                        <span>${r.teamFormat}v${r.teamFormat}</span>
                        <span>• ${r.pointsPerSet} pts / Md${r.bestOf}</span>
                        <span>• ${r.humanCount}/${r.maxPlayers} jogadores</span>
                        <span>• ${r.fillWithBots ? `🤖 Bots (${diffLabel[r.difficulty]})` : 'Sem Bots'}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      class="btn ${canJoin ? 'btn-teal' : 'btn-secondary'} online-room-join-btn"
                      data-join-public="${this.escapeHtml(r.code)}"
                      ${!canJoin ? 'disabled style="opacity:0.5;cursor:not-allowed;"' : ''}
                    >
                      ${!inLobby ? 'Em jogo' : isFull ? 'Lotada' : 'Entrar'}
                    </button>
                  </div>
                `;
              })
              .join('');

    this.renderIntoOverlay(
      'screen-overlay',
      'card card-lobby online-hub-card',
      `
          <div class="lobby-header">
            <div>
              <div class="brand-badge">${isWsRoomMode ? '⚡ Multiplayer Online • Sala DO (WS)' : '🌐 Multiplayer Online • WebRTC P2P'}</div>
              <h2 class="title-lg" style="margin-bottom:0;">Jogar Online</h2>
            </div>
            <span class="status-pill">
              <span class="status-dot ${isWsRoomMode && this.connectionStatus === 'disconnected' ? 'connected' : this.connectionStatus}"></span>
              ${statusLabel[this.connectionStatus]}
            </span>
          </div>

          ${this.onlineError ? `<div class="error-banner">${this.escapeHtml(this.onlineError)}</div>` : ''}

          <div class="online-hub-grid">
            <div class="online-panel-box">
              <div class="online-panel-head">
                <div class="online-panel-title">${isWsRoomMode ? '⚡ Salas Dedicadas (Durable Objects)' : `📋 Salas Abertas (${this.publicRooms.length})`}</div>
                ${
                  isWsRoomMode
                    ? ''
                    : `<button type="button" class="btn btn-ghost" style="padding:4px 10px;font-size:12px;" id="btn-refresh-rooms" ${disabledAttr}>🔄 Atualizar</button>`
                }
              </div>
              <div class="online-rooms-list">${roomsHtml}</div>

              <div class="field-group" style="margin-top:12px;margin-bottom:0;">
                <label class="field-label" for="room-code-input">Entrar com código (sala privada ou pública)</label>
                <form id="join-code-form" class="code-input-row">
                  <input
                    id="room-code-input"
                    class="text-input code-input"
                    type="text"
                    maxlength="5"
                    placeholder="K7Q2M"
                    autocomplete="off"
                  />
                  <button type="submit" class="btn btn-secondary" style="width:auto;min-width:105px;" ${disabledAttr}>
                    Entrar
                  </button>
                </form>
              </div>
            </div>

            <div class="online-panel-box">
              <div class="online-panel-head">
                <div class="online-panel-title">➕ Criar Nova Sala</div>
              </div>

              <div class="field-group" style="margin-bottom:10px;">
                <div class="field-label">Formato</div>
                <div class="pill-group">
                  ${([1, 2, 3, 4] as TeamFormat[])
                    .map(
                      (f) =>
                        `<button type="button" class="pill-btn ${cfg.teamFormat === f ? 'active' : ''}" style="min-width:44px;padding:6px 4px;font-size:12px;" data-ccfg-format="${f}">${f}v${f}</button>`
                    )
                    .join('')}
                </div>
              </div>

              <div class="field-group" style="margin-bottom:10px;">
                <div class="field-label">Pontos / Sets</div>
                <div class="pill-group">
                  <button type="button" class="pill-btn ${cfg.pointsPerSet === 15 ? 'active' : ''}" style="min-width:44px;padding:6px 4px;font-size:12px;" data-ccfg-pts="15">15</button>
                  <button type="button" class="pill-btn ${cfg.pointsPerSet === 25 ? 'active' : ''}" style="min-width:44px;padding:6px 4px;font-size:12px;" data-ccfg-pts="25">25</button>
                  <button type="button" class="pill-btn ${cfg.bestOf === 1 ? 'active' : ''}" style="min-width:44px;padding:6px 4px;font-size:12px;" data-ccfg-sets="1">Md1</button>
                  <button type="button" class="pill-btn ${cfg.bestOf === 3 ? 'active' : ''}" style="min-width:44px;padding:6px 4px;font-size:12px;" data-ccfg-sets="3">Md3</button>
                </div>
              </div>

              <div class="field-group" style="margin-bottom:10px;">
                <div class="field-label">Dificuldade dos Bots</div>
                <div class="pill-group">
                  <button type="button" class="pill-btn ${cfg.difficulty === 'easy' ? 'active' : ''}" style="min-width:52px;padding:6px 4px;font-size:12px;" data-ccfg-diff="easy">Fácil</button>
                  <button type="button" class="pill-btn ${cfg.difficulty === 'medium' ? 'active' : ''}" style="min-width:52px;padding:6px 4px;font-size:12px;" data-ccfg-diff="medium">Médio</button>
                  <button type="button" class="pill-btn ${cfg.difficulty === 'hard' ? 'active' : ''}" style="min-width:52px;padding:6px 4px;font-size:12px;" data-ccfg-diff="hard">Difícil</button>
                </div>
              </div>

              <div class="field-group" style="margin-bottom:14px;">
                <div class="field-label">Opções do Lobby</div>
                <div class="pill-group">
                  <button type="button" class="pill-btn ${cfg.fillWithBots ? 'active' : ''}" style="padding:6px 8px;font-size:12px;" id="btn-ccfg-bots">
                    ${cfg.fillWithBots ? '🤖 +Bots' : 'Sem Bots'}
                  </button>
                  <button type="button" class="pill-btn ${cfg.isPublic ? 'active' : ''}" style="padding:6px 8px;font-size:12px;" id="btn-ccfg-public">
                    ${cfg.isPublic ? '🌐 Pública' : '🔒 Privada'}
                  </button>
                </div>
              </div>

              <div class="btn-stack">
                <button class="btn btn-teal" id="btn-create-room" ${disabledAttr}>
                  ➕ Criar Sala (${cfg.teamFormat}v${cfg.teamFormat} • ${cfg.isPublic ? 'Pública' : 'Privada'})
                </button>
                <button class="btn btn-primary" id="btn-quick-match" ${disabledAttr}>
                  ⚡ Partida Rápida
                </button>
              </div>
            </div>
          </div>

          <div class="btn-row" style="margin-top:14px;">
            <button type="button" class="btn btn-ghost" id="btn-online-back">← Voltar ao Menu</button>
          </div>
      `
    );

    document.getElementById('btn-refresh-rooms')?.addEventListener('click', () => {
      if (!isConnected) return;
      this.actions.onUiClick();
      this.actions.onRefreshRooms();
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-join-public]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!isConnected || btn.disabled) return;
        const code = btn.dataset.joinPublic!;
        this.actions.onUiClick();
        this.onlineError = null;
        this.actions.onJoinRoom(code);
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-ccfg-format]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.actions.onUiClick();
        this.createRoomDraft.teamFormat = Number(btn.dataset.ccfgFormat) as TeamFormat;
        this.renderOnlineMenu();
      });
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-ccfg-pts]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.actions.onUiClick();
        this.createRoomDraft.pointsPerSet = Number(btn.dataset.ccfgPts) as PointsPerSet;
        this.renderOnlineMenu();
      });
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-ccfg-sets]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.actions.onUiClick();
        this.createRoomDraft.bestOf = Number(btn.dataset.ccfgSets) as BestOfSets;
        this.renderOnlineMenu();
      });
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-ccfg-diff]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.actions.onUiClick();
        this.createRoomDraft.difficulty = btn.dataset.ccfgDiff as BotDifficulty;
        this.renderOnlineMenu();
      });
    });
    document.getElementById('btn-ccfg-bots')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.createRoomDraft.fillWithBots = !this.createRoomDraft.fillWithBots;
      this.renderOnlineMenu();
    });
    document.getElementById('btn-ccfg-public')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.createRoomDraft.isPublic = !this.createRoomDraft.isPublic;
      this.renderOnlineMenu();
    });

    document.getElementById('btn-quick-match')?.addEventListener('click', () => {
      if (!canAct) return;
      this.actions.onUiClick();
      this.onlineError = null;
      this.actions.onQuickMatch();
    });

    document.getElementById('btn-create-room')?.addEventListener('click', () => {
      if (!canAct) return;
      this.actions.onUiClick();
      this.onlineError = null;
      this.actions.onCreateRoom({ ...this.createRoomDraft });
    });

    document.getElementById('join-code-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!canAct) return;
      const input = document.getElementById('room-code-input') as HTMLInputElement;
      const code = input.value.trim().toUpperCase();
      if (code.length < 3) {
        this.setOnlineError('Digite o código da sala (ex.: K7Q2M).');
        return;
      }
      this.actions.onUiClick();
      this.onlineError = null;
      this.actions.onJoinRoom(code);
    });

    document.getElementById('btn-online-back')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.actions.onLeaveOnlineMenu();
    });

    if (preservedCode || codeWasFocused) {
      const nextCodeEl = document.getElementById('room-code-input') as HTMLInputElement | null;
      if (nextCodeEl) {
        nextCodeEl.value = preservedCode;
        if (codeWasFocused) {
          nextCodeEl.focus();
          nextCodeEl.setSelectionRange(codeSelStart, codeSelEnd);
        }
      }
    }
  }

  private renderLobby(): void {
    const room = this.roomState;
    if (!room) {
      this.renderOnlineMenu();
      return;
    }

    // Preserve chat input draft, focus, cursor & scroll position across live room_state refreshes
    const prevChatInput = document.getElementById('lobby-chat-input') as HTMLInputElement | null;
    const preservedChatText = prevChatInput?.value ?? '';
    const chatWasFocused = prevChatInput !== null && document.activeElement === prevChatInput;
    const chatSelStart = prevChatInput?.selectionStart ?? preservedChatText.length;
    const chatSelEnd = prevChatInput?.selectionEnd ?? preservedChatText.length;
    const prevChatBox = document.getElementById('lobby-chat-messages');
    const prevChatScrollTop = prevChatBox?.scrollTop ?? -1;

    const isHost = room.hostId === this.clientId;
    const mySlot = room.slots.find((s) => s.clientId === this.clientId);
    const myReady = mySlot?.ready ?? false;
    const connectedHumans = room.slots.filter((s) => !s.isBot && s.clientId && s.connected);
    const otherHumans = connectedHumans.filter((s) => s.clientId !== room.hostId);
    const notReadyOthers = otherHumans.filter((s) => !s.ready);
    const allReady = connectedHumans.length > 0 && notReadyOthers.length === 0;
    const missingSlots = Math.max(0, room.config.teamFormat * 2 - connectedHumans.length);
    const slotsOk = room.config.fillWithBots || missingSlots === 0;
    const canStart = isHost && allReady && slotsOk;

    const remoteHumans = connectedHumans.filter((s) => s.clientId !== this.clientId);
    const allP2PReady =
      isHost &&
      remoteHumans.every((s) => s.clientId && this.p2pPeerStates.get(s.clientId) === 'connected');

    const renderTeamSlots = (team: TeamId) => {
      const teamSlots = room.slots.filter((s) => s.team === team);
      return teamSlots
        .map((s) => {
          const isMe = s.clientId === this.clientId;
          const isSlotHost = s.clientId === room.hostId;
          const isOpen = !s.clientId;
          const cls = isMe ? 'slot-card slot-me' : isOpen ? 'slot-card slot-open' : 'slot-card';
          let p2pBadge = '';
          if (s.clientId) {
            if (this.netMode === 'ws') {
              p2pBadge = `<span style="color:#63e6be;font-size:11px;font-weight:700;">⚡ DO</span>`;
            } else if (isSlotHost) {
              p2pBadge = `<span style="color:#63e6be;font-size:11px;font-weight:700;">⚡ Host</span>`;
            } else {
              const peerIdToCheck = isHost ? s.clientId : room.hostId;
              const pState = this.p2pPeerStates.get(peerIdToCheck);
              if (pState === 'connected') {
                p2pBadge = `<span style="color:#63e6be;font-size:11px;font-weight:700;">⚡ P2P</span>`;
              } else if (pState === 'connecting') {
                p2pBadge = `<span style="color:#ffd43b;font-size:11px;">⏳ P2P…</span>`;
              } else {
                p2pBadge = `<span style="color:#b8c7d9;font-size:11px;">🌐 SRV</span>`;
              }
            }
          }
          return `
            <div class="${cls}" ${isOpen ? `data-choose-team="${team}" data-choose-slot="${s.slotIndex}" title="Clique para ocupar esta posição"` : ''}>
              <div>
                <strong>${this.escapeHtml(s.name)}</strong>
                ${isMe ? ' <span style="color:#63e6be;font-size:11px;">(Você)</span>' : ''}
                ${isSlotHost ? ' <span title="Host">👑</span>' : ''}
              </div>
              <div class="slot-badges">
                ${
                  s.clientId
                    ? `${p2pBadge}
                       <span class="${isSlotHost || s.ready ? 'badge-ready' : 'badge-wait'}">${isSlotHost ? 'Host' : s.ready ? 'Pronto' : 'Aguardando'}</span>`
                    : `<span class="badge-bot">${room.config.fillWithBots ? 'Bot • Entrar' : 'Livre • Entrar'}</span>`
                }
              </div>
            </div>
          `;
        })
        .join('');
    };

    const cfg = room.config;
    const hostDisabled = isHost ? '' : 'disabled style="opacity:0.65;cursor:not-allowed;"';
    const chatHtml = this.chatMessages
      .map(
        (m) =>
          `<div><strong style="color:#63e6be;">${this.escapeHtml(m.senderName)}:</strong> ${this.escapeHtml(m.text)}</div>`
      )
      .join('');

    this.renderIntoOverlay(
      'screen-overlay',
      'card card-lobby',
      `
          <div class="lobby-header">
            <div>
              <div class="brand-badge">🏐 Lobby Online ${cfg.isPublic ? '• Pública' : '• Privada'}</div>
              <div class="room-code-box">
                <span style="font-size:11px;font-weight:800;color:#b8c7d9;">CÓDIGO</span>
                <span class="room-code-val" id="lobby-room-code">${this.escapeHtml(room.code)}</span>
                <button type="button" class="btn btn-ghost" style="padding:4px 10px;font-size:12px;" id="btn-copy-code">Copiar</button>
              </div>
            </div>
            <span class="status-pill">
              <span class="status-dot ${this.connectionStatus}"></span>
              ${this.connectionStatus === 'connected' ? 'Online' : 'Reconectando…'}
            </span>
          </div>

          ${this.onlineError ? `<div class="error-banner">${this.escapeHtml(this.onlineError)}</div>` : ''}

          <div class="lobby-teams">
            <div class="team-panel">
              <div class="team-panel-title team-a-color">Time A (Praia)</div>
              <div class="slot-list">${renderTeamSlots('A')}</div>
            </div>
            <div class="team-panel">
              <div class="team-panel-title team-b-color">Time B (Sol)</div>
              <div class="slot-list">${renderTeamSlots('B')}</div>
            </div>
          </div>

          <div class="lobby-config-grid">
            <div>
              <div class="field-label" style="margin-bottom:4px;">Formato</div>
              <div class="pill-group">
                ${([1, 2, 3, 4] as TeamFormat[])
                  .map(
                    (f) =>
                      `<button type="button" class="pill-btn ${cfg.teamFormat === f ? 'active' : ''}" style="min-width:44px;padding:6px 4px;font-size:12px;" data-lcfg-format="${f}" ${hostDisabled}>${f}v${f}</button>`
                  )
                  .join('')}
              </div>
            </div>
            <div>
              <div class="field-label" style="margin-bottom:4px;">Pontos / Sets</div>
              <div class="pill-group">
                <button type="button" class="pill-btn ${cfg.pointsPerSet === 15 ? 'active' : ''}" style="min-width:44px;padding:6px 4px;font-size:12px;" data-lcfg-pts="15" ${hostDisabled}>15</button>
                <button type="button" class="pill-btn ${cfg.pointsPerSet === 25 ? 'active' : ''}" style="min-width:44px;padding:6px 4px;font-size:12px;" data-lcfg-pts="25" ${hostDisabled}>25</button>
                <button type="button" class="pill-btn ${cfg.bestOf === 1 ? 'active' : ''}" style="min-width:44px;padding:6px 4px;font-size:12px;" data-lcfg-sets="1" ${hostDisabled}>Md1</button>
                <button type="button" class="pill-btn ${cfg.bestOf === 3 ? 'active' : ''}" style="min-width:44px;padding:6px 4px;font-size:12px;" data-lcfg-sets="3" ${hostDisabled}>Md3</button>
              </div>
            </div>
            <div>
              <div class="field-label" style="margin-bottom:4px;">Bots</div>
              <div class="pill-group">
                <button type="button" class="pill-btn ${cfg.difficulty === 'easy' ? 'active' : ''}" style="min-width:48px;padding:6px 4px;font-size:12px;" data-lcfg-diff="easy" ${hostDisabled}>Fácil</button>
                <button type="button" class="pill-btn ${cfg.difficulty === 'medium' ? 'active' : ''}" style="min-width:48px;padding:6px 4px;font-size:12px;" data-lcfg-diff="medium" ${hostDisabled}>Médio</button>
                <button type="button" class="pill-btn ${cfg.difficulty === 'hard' ? 'active' : ''}" style="min-width:48px;padding:6px 4px;font-size:12px;" data-lcfg-diff="hard" ${hostDisabled}>Difícil</button>
              </div>
            </div>
            <div>
              <div class="field-label" style="margin-bottom:4px;">Opções da Sala</div>
              <div class="pill-group">
                <button type="button" class="pill-btn ${cfg.fillWithBots ? 'active' : ''}" style="min-width:64px;padding:6px 6px;font-size:11px;" id="btn-toggle-bots" ${hostDisabled}>
                  ${cfg.fillWithBots ? '🤖 +Bots' : 'Sem Bots'}
                </button>
                <button type="button" class="pill-btn ${cfg.isPublic ? 'active' : ''}" style="min-width:64px;padding:6px 6px;font-size:11px;" id="btn-toggle-public" ${hostDisabled}>
                  ${cfg.isPublic ? 'Pública' : 'Privada'}
                </button>
              </div>
            </div>
          </div>

          <div class="lobby-chat">
            <div class="lobby-chat-messages" id="lobby-chat-messages">
              ${chatHtml || '<div style="color:#869ab0;">Chat do lobby — clique em um slot vazio para trocar de time!</div>'}
            </div>
            <form id="lobby-chat-form" class="lobby-chat-form">
              <input id="lobby-chat-input" class="lobby-chat-input" type="text" maxlength="120" placeholder="Enviar mensagem..." />
              <button type="submit" class="btn btn-secondary" style="width:auto;padding:7px 14px;font-size:13px;">Enviar</button>
            </form>
          </div>

          ${
            isHost && !slotsOk
              ? `<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 12px;margin-top:8px;border-radius:10px;background:rgba(255,212,59,0.14);border:1px solid rgba(255,212,59,0.4);color:#ffe066;font-size:12px;font-weight:700;">
                   <span>⚠️ Faltam ${missingSlots} vaga(s) para ${cfg.teamFormat}v${cfg.teamFormat} (ative Bots para preencher o outro time).</span>
                   <button type="button" class="btn btn-teal" style="width:auto;padding:5px 12px;font-size:12px;white-space:nowrap;" id="btn-lobby-enable-bots">🤖 Ativar +Bots</button>
                 </div>`
              : isHost && notReadyOthers.length > 0
                ? `<div style="padding:7px 12px;margin-top:8px;border-radius:10px;background:rgba(116,192,252,0.12);border:1px solid rgba(116,192,252,0.3);color:#a5d8ff;font-size:12px;font-weight:600;text-align:center;">
                     ⏳ Aguardando ${notReadyOthers.map((s) => this.escapeHtml(s.name)).join(', ')} clicar em "Marcar Pronto".
                   </div>`
                : !isHost && !myReady
                  ? `<div style="padding:7px 12px;margin-top:8px;border-radius:10px;background:rgba(99,230,190,0.12);border:1px solid rgba(99,230,190,0.3);color:#96f2d7;font-size:12px;font-weight:600;text-align:center;">
                       👉 Clique em "Marcar Pronto" para o host poder iniciar a partida.
                     </div>`
                  : ''
          }

          <div class="btn-row" style="margin-top:8px;">
            <button type="button" class="btn btn-ghost" id="btn-lobby-leave">Sair</button>
            ${
              isHost
                ? `<button type="button" class="btn btn-primary" style="flex:1;${!canStart ? 'opacity:0.5;cursor:not-allowed;' : ''}" id="btn-lobby-start" ${!canStart ? 'disabled' : ''}>
                     ${this.netMode === 'ws' ? 'Iniciar Partida ⚡ DO' : allP2PReady ? 'Iniciar Partida ⚡ P2P' : 'Iniciar Partida 🏐'}
                   </button>`
                : `<button type="button" class="btn ${myReady ? 'btn-secondary' : 'btn-teal'}" style="flex:1;" id="btn-lobby-ready">
                     ${myReady ? '✓ Pronto (Cancelar)' : 'Marcar Pronto'}
                   </button>`
            }
          </div>
      `
    );

    document.getElementById('btn-copy-code')?.addEventListener('click', () => {
      navigator.clipboard?.writeText(room.code).catch(() => {});
      const btn = document.getElementById('btn-copy-code');
      if (btn) btn.textContent = 'Copiado!';
    });

    this.root.querySelectorAll<HTMLElement>('[data-choose-team]').forEach((el) => {
      el.addEventListener('click', () => {
        const team = el.dataset.chooseTeam as TeamId;
        const slotIndex = Number(el.dataset.chooseSlot);
        this.actions.onUiClick();
        this.actions.onChooseSlot(team, slotIndex);
      });
    });

    if (isHost) {
      this.root.querySelectorAll<HTMLButtonElement>('[data-lcfg-format]').forEach((el) => {
        el.addEventListener('click', () => {
          this.actions.onUiClick();
          const nextFormat = Number(el.dataset.lcfgFormat) as TeamFormat;
          const nextFillWithBots =
            nextFormat > cfg.teamFormat && connectedHumans.length < nextFormat * 2
              ? true
              : cfg.fillWithBots;
          this.actions.onUpdateRoomConfig({
            ...cfg,
            teamFormat: nextFormat,
            fillWithBots: nextFillWithBots,
          });
        });
      });
      document.getElementById('btn-lobby-enable-bots')?.addEventListener('click', () => {
        this.actions.onUiClick();
        this.actions.onUpdateRoomConfig({ ...cfg, fillWithBots: true });
      });
      this.root.querySelectorAll<HTMLButtonElement>('[data-lcfg-pts]').forEach((el) => {
        el.addEventListener('click', () => {
          this.actions.onUiClick();
          this.actions.onUpdateRoomConfig({
            ...cfg,
            pointsPerSet: Number(el.dataset.lcfgPts) as PointsPerSet,
          });
        });
      });
      this.root.querySelectorAll<HTMLButtonElement>('[data-lcfg-sets]').forEach((el) => {
        el.addEventListener('click', () => {
          this.actions.onUiClick();
          this.actions.onUpdateRoomConfig({
            ...cfg,
            bestOf: Number(el.dataset.lcfgSets) as BestOfSets,
          });
        });
      });
      this.root.querySelectorAll<HTMLButtonElement>('[data-lcfg-diff]').forEach((el) => {
        el.addEventListener('click', () => {
          this.actions.onUiClick();
          this.actions.onUpdateRoomConfig({
            ...cfg,
            difficulty: el.dataset.lcfgDiff as BotDifficulty,
          });
        });
      });
      document.getElementById('btn-toggle-bots')?.addEventListener('click', () => {
        this.actions.onUiClick();
        this.actions.onUpdateRoomConfig({ ...cfg, fillWithBots: !cfg.fillWithBots });
      });
      document.getElementById('btn-toggle-public')?.addEventListener('click', () => {
        this.actions.onUiClick();
        this.actions.onUpdateRoomConfig({ ...cfg, isPublic: !cfg.isPublic });
      });
      document.getElementById('btn-lobby-start')?.addEventListener('click', () => {
        if (!canStart) return;
        this.actions.onUiClick();
        this.actions.onStartOnlineMatch();
      });
    }

    document.getElementById('btn-lobby-ready')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.actions.onSetReady(!myReady);
    });

    document.getElementById('btn-lobby-leave')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.actions.onLeaveRoom();
    });

    document.getElementById('lobby-chat-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const inp = document.getElementById('lobby-chat-input') as HTMLInputElement;
      const text = inp.value.trim();
      if (!text) return;
      this.actions.onSendChat(text);
      inp.value = '';
    });

    if (preservedChatText || chatWasFocused) {
      const nextChatInput = document.getElementById('lobby-chat-input') as HTMLInputElement | null;
      if (nextChatInput) {
        nextChatInput.value = preservedChatText;
        if (chatWasFocused) {
          nextChatInput.focus();
          nextChatInput.setSelectionRange(chatSelStart, chatSelEnd);
        }
      }
    }
    const nextChatBox = document.getElementById('lobby-chat-messages');
    if (nextChatBox) {
      nextChatBox.scrollTop = prevChatScrollTop >= 0 ? prevChatScrollTop : nextChatBox.scrollHeight;
    }
  }

  private renderMatchSetup(): void {
    const cfg = this.setupConfig;
    const fmtBtn = (f: TeamFormat) =>
      `<button type="button" class="pill-btn ${cfg.teamFormat === f ? 'active' : ''}" data-format="${f}">${f}v${f}</button>`;
    const diffBtn = (d: BotDifficulty, label: string) =>
      `<button type="button" class="pill-btn ${cfg.difficulty === d ? 'active' : ''}" data-diff="${d}">${label}</button>`;
    const ptsBtn = (p: PointsPerSet) =>
      `<button type="button" class="pill-btn ${cfg.pointsPerSet === p ? 'active' : ''}" data-pts="${p}">${p} pts</button>`;
    const setsBtn = (b: BestOfSets, label: string) =>
      `<button type="button" class="pill-btn ${cfg.bestOf === b ? 'active' : ''}" data-best="${b}">${label}</button>`;

    this.renderIntoOverlay(
      'screen-overlay',
      'card card-wide',
      `
          <div class="brand-badge">⚙️ Configurar Partida Offline</div>
          <h2 class="title-lg">Partida contra Bots</h2>
          <p class="subtitle">Seus companheiros de time também são bots e seguem as mesmas regras físicas.</p>

          <div class="field-group">
            <div class="field-label">Formato da Quadra</div>
            <div class="pill-group">
              ${fmtBtn(1)}${fmtBtn(2)}${fmtBtn(3)}${fmtBtn(4)}
            </div>
          </div>

          <div class="field-group">
            <div class="field-label">Dificuldade dos Bots</div>
            <div class="pill-group">
              ${diffBtn('easy', 'Fácil')}
              ${diffBtn('medium', 'Médio')}
              ${diffBtn('hard', 'Difícil')}
            </div>
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;">
            <div class="field-group">
              <div class="field-label">Pontos por Set</div>
              <div class="pill-group">
                ${ptsBtn(15)}${ptsBtn(25)}
              </div>
            </div>
            <div class="field-group">
              <div class="field-label">Sets</div>
              <div class="pill-group">
                ${setsBtn(1, 'Melhor de 1')}
                ${setsBtn(3, 'Melhor de 3')}
              </div>
            </div>
          </div>

          <div class="field-group">
            <div class="field-label">Troca de lado entre sets</div>
            <div class="pill-group">
              <button type="button" class="pill-btn ${cfg.switchSides ? 'active' : ''}" data-switch="true">Ativada</button>
              <button type="button" class="pill-btn ${!cfg.switchSides ? 'active' : ''}" data-switch="false">Desativada</button>
            </div>
          </div>

          <div class="btn-row">
            <button type="button" class="btn btn-secondary" style="flex:0.45;" id="btn-setup-back">Voltar</button>
            <button type="button" class="btn btn-primary" style="flex:1;" id="btn-start-match">Iniciar Partida 🏐</button>
          </div>
      `
    );

    this.root.querySelectorAll<HTMLButtonElement>('[data-format]').forEach((el) => {
      el.addEventListener('click', () => {
        this.actions.onUiClick();
        this.setupConfig.teamFormat = Number(el.dataset.format) as TeamFormat;
        this.renderMatchSetup();
      });
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-diff]').forEach((el) => {
      el.addEventListener('click', () => {
        this.actions.onUiClick();
        this.setupConfig.difficulty = el.dataset.diff as BotDifficulty;
        this.renderMatchSetup();
      });
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-pts]').forEach((el) => {
      el.addEventListener('click', () => {
        this.actions.onUiClick();
        this.setupConfig.pointsPerSet = Number(el.dataset.pts) as PointsPerSet;
        this.renderMatchSetup();
      });
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-best]').forEach((el) => {
      el.addEventListener('click', () => {
        this.actions.onUiClick();
        this.setupConfig.bestOf = Number(el.dataset.best) as BestOfSets;
        this.renderMatchSetup();
      });
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-switch]').forEach((el) => {
      el.addEventListener('click', () => {
        this.actions.onUiClick();
        this.setupConfig.switchSides = el.dataset.switch === 'true';
        this.renderMatchSetup();
      });
    });

    document.getElementById('btn-setup-back')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.setScreen('menu');
    });
    document.getElementById('btn-start-match')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.setupConfig.playerName = this.playerName || 'Jogador';
      this.actions.onStartMatch({ ...this.setupConfig });
    });
  }

  private renderControls(): void {
    this.root.innerHTML = `
      <div class="screen-overlay">
        <div class="card card-wide">
          <div class="brand-badge">🎮 Guia Rápido</div>
          <h2 class="title-lg">Controles & Mecânicas</h2>

          <div class="controls-section-title">Movimento & Toques</div>
          <div class="controls-list">
            <div class="control-row">
              <div class="control-info">
                <div class="control-action">Mover na quadra</div>
                <div class="control-desc">Correr e se posicionar sob a bola</div>
              </div>
              <div class="control-keys">
                <span class="kbd">W</span><span class="kbd">A</span><span class="kbd">S</span><span class="kbd">D</span>
              </div>
            </div>

            <div class="control-row">
              <div class="control-info">
                <div class="control-action">Pular / Bloquear</div>
                <div class="control-desc">Apenas salta (não lança a bola no saque) • Perto da rede: bloqueio</div>
              </div>
              <div class="control-keys">
                <span class="kbd">Espaço</span>
              </div>
            </div>

            <div class="control-row">
              <div class="control-info">
                <div class="control-action">Toque Principal (Manchete / Cortada)</div>
                <div class="control-desc">Manchete (1º), Levantamento (2º) ou Cortada no ar</div>
              </div>
              <div class="control-keys">
                <span class="kbd">🖱️ Clique Esq</span>
                <span class="key-sep">ou</span>
                <span class="kbd">J</span>
              </div>
            </div>

            <div class="control-row">
              <div class="control-info">
                <div class="control-action">Levantamento (Força + Mira) / Largada</div>
                <div class="control-desc">No chão: segure para carregar a barra de força e mire na sua quadra com o mouse • No ar: largada</div>
              </div>
              <div class="control-keys">
                <span class="kbd">🖱️ Clique Dir</span>
                <span class="key-sep">ou</span>
                <span class="kbd">K</span>
              </div>
            </div>

            <div class="control-row">
              <div class="control-info">
                <div class="control-action">Mergulho (Dive)</div>
                <div class="control-desc">Salva bolas distantes com recuperação no chão</div>
              </div>
              <div class="control-keys">
                <span class="kbd">Shift</span>
                <span class="key-sep">+</span>
                <span class="kbd">WASD</span>
              </div>
            </div>

            <div class="control-row">
              <div class="control-info">
                <div class="control-action">Mirar</div>
                <div class="control-desc">Define a direção do saque, cortada e largada</div>
              </div>
              <div class="control-keys">
                <span class="kbd">Mouse</span>
              </div>
            </div>
          </div>

          <div class="controls-section-title">Saque & Atalhos</div>
          <div class="controls-list">
            <div class="control-row">
              <div class="control-info">
                <div class="control-action">Saque: Lançamento Vertical & Cortada</div>
                <div class="control-desc">Segure Clique Dir / K para escolher altura (cor da bola) e local com o mouse; pule e use Clique Esq / J no ar para Cortada de Saque • No chão: segure Clique Esq / J para Saque Simples</div>
              </div>
              <div class="control-keys">
                <span class="kbd">Clique Dir / K</span>
                <span class="key-sep">→</span>
                <span class="kbd">Espaço</span>
                <span class="key-sep">+</span>
                <span class="kbd">Clique Esq / J</span>
              </div>
            </div>

            <div class="control-row">
              <div class="control-info">
                <div class="control-action">Pausa e Ferramentas de Teste</div>
                <div class="control-desc">Pausar • Debug 3D/Rede • Reiniciar Rally (offline) • Câmera Lenta (offline)</div>
              </div>
              <div class="control-keys">
                <span class="kbd">Esc</span>
                <span class="kbd">F1</span>
                <span class="kbd">R</span>
                <span class="kbd">T</span>
              </div>
            </div>
          </div>

          <div class="tip-box">
            <ul class="tip-list">
              <li>🎯 <strong>Timing & 3 Toques:</strong> recepção → levantamento → cortada no ar (bloqueio não conta; toque simultâneo do mesmo time conta 2 toques; 1º toque defensivo rápido permite toque múltiplo sem reter a bola).</li>
              <li>📏 <strong>Saque Oficial:</strong> 8s após o apito, apenas 1 lançamento, sem pisar na linha de fundo no salto/golpe e sem barreira. Tocar na borda superior da rede no saque e passar segue o jogo!</li>
              <li>🛡️ <strong>Rede & Bloqueio:</strong> proibido bloquear ou atacar saque adversário na zona de frente acima da rede; apenas jogadores da <strong>Linha de Frente</strong> podem bloquear acima da rede, e sem invadir antes do ataque. Antenas, postes e arquibancada = FORA.</li>
            </ul>
          </div>

          <div class="btn-row">
            <button class="btn btn-primary" id="btn-controls-back">Voltar ao Menu</button>
          </div>
        </div>
      </div>
    `;
    document.getElementById('btn-controls-back')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.setScreen('menu');
    });
  }

  private renderSettings(): void {
    const s = this.settings;
    const qBtn = (q: GraphicsQuality, label: string) =>
      `<button type="button" class="pill-btn ${s.quality === q ? 'active' : ''}" data-quality="${q}">${label}</button>`;

    this.renderIntoOverlay(
      'screen-overlay',
      'card',
      `
          <div class="brand-badge">🔧 Ajustes</div>
          <h2 class="title-lg">Configurações</h2>
          <p class="subtitle">Suas preferências são salvas automaticamente neste navegador.</p>

          <div class="field-group">
            <div class="field-label">
              <span>Volume dos Efeitos</span>
              <span id="val-volume">${Math.round(s.volume * 100)}%</span>
            </div>
            <input type="range" id="input-volume" class="range-input" min="0" max="1" step="0.05" value="${s.volume}" />
          </div>

          <div class="field-group">
            <div class="field-label">
              <span>Sensibilidade da Mira (Mouse)</span>
              <span id="val-sens">${s.sensitivity.toFixed(2)}x</span>
            </div>
            <input type="range" id="input-sens" class="range-input" min="0.3" max="2.0" step="0.05" value="${s.sensitivity}" />
          </div>

          <div class="field-group">
            <div class="field-label">Qualidade Gráfica</div>
            <div class="pill-group">
              ${qBtn('low', 'Baixa')}
              ${qBtn('medium', 'Média')}
              ${qBtn('high', 'Alta')}
            </div>
          </div>

          <div class="field-group">
            <div class="field-label">Câmera Lenta na Cortada</div>
            <div class="pill-group">
              <button type="button" class="pill-btn active" data-spikeslowmo="true">Ligada (${GAME_CONFIG.touch.spike.spikeSlowMoDuration}s)</button>
            </div>
          </div>

          <div class="btn-row">
            <button class="btn btn-primary" id="btn-settings-done">Salvar e Voltar</button>
          </div>
      `
    );

    const volEl = document.getElementById('input-volume') as HTMLInputElement;
    const sensEl = document.getElementById('input-sens') as HTMLInputElement;

    volEl.addEventListener('input', () => {
      this.settings.volume = Number(volEl.value);
      const lbl = document.getElementById('val-volume');
      if (lbl) lbl.textContent = `${Math.round(this.settings.volume * 100)}%`;
      this.actions.onUpdateSettings({ ...this.settings });
    });

    sensEl.addEventListener('input', () => {
      this.settings.sensitivity = Number(sensEl.value);
      const lbl = document.getElementById('val-sens');
      if (lbl) lbl.textContent = `${this.settings.sensitivity.toFixed(2)}x`;
      this.actions.onUpdateSettings({ ...this.settings });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-quality]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.actions.onUiClick();
        this.settings.quality = btn.dataset.quality as GraphicsQuality;
        this.actions.onUpdateSettings({ ...this.settings });
        this.renderSettings();
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-spikeslowmo]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.actions.onUiClick();
        this.settings.spikeSlowMo = true;
        this.actions.onUpdateSettings({ ...this.settings });
      });
    });

    document.getElementById('btn-settings-done')?.addEventListener('click', () => {
      this.actions.onUiClick();
      if (this.returnFromSettings === 'paused') {
        this.actions.onPauseMatch();
      } else {
        this.setScreen('menu');
      }
    });
  }

  private renderPlayingHUD(state?: MatchState): void {
    const isTr = this.isTrainingMode;
    const actMeta = TRAINING_ACTIVITY_META[this.trainingConfig.activity];

    this.root.innerHTML = `
      <div class="hud-layer">
        <div class="slowmo-vignette" id="hud-slowmo-vignette"></div>

        ${
          isTr
            ? `<div class="training-top-bar" id="hud-training-bar">
                 <div class="training-status-pill">
                   <span class="training-mode-tag" id="hud-tr-activity">${actMeta.icon} TREINO • ${actMeta.short}</span>
                   <span class="training-summary-text" id="hud-tr-summary">Modo livre — sem pontuação, experimente à vontade</span>
                 </div>
                 <div class="training-quick-actions">
                   <button class="hud-pill-btn tr-btn-accent" id="tr-btn-menu" title="Menu de Atividades (Tab)">📋 Atividades</button>
                   <button class="hud-pill-btn tr-btn-serve" id="tr-btn-restart-serve" title="Reiniciar Saque preservando configurações (R)">🔁 Reiniciar Saque</button>
                   <button class="hud-pill-btn" id="tr-btn-restart-drill" title="Reiniciar Jogada atual (R)">↺ Reiniciar Jogada</button>
                   <button class="hud-pill-btn" id="tr-btn-free" title="Movimentação Livre">🏃 Livre</button>
                   <button class="hud-pill-btn" id="tr-btn-hold-ball" title="Pegar ou soltar bola na mão (E)">🏐 Pegar Bola (E)</button>
                   <button class="hud-pill-btn" id="tr-btn-config" title="Configurações da Atividade">⚙️ Config</button>
                   <button class="hud-pill-btn" id="tr-btn-guide" title="Guia opcional de estilos de saque">📖 Guia de Saques</button>
                   <button class="hud-pill-btn" id="hud-btn-pause" title="Pausar (Esc)">⏸️ Pausa</button>
                   <button class="hud-pill-btn tr-btn-exit" id="tr-btn-exit" title="Voltar ao Menu Principal">🚪 Sair</button>
                 </div>
               </div>
               <div class="training-guide-chip" id="hud-tr-guide-chip" style="display:none;"></div>
               <div id="hud-training-modal-host"></div>`
            : ''
        }

        <div class="scoreboard" style="display:${isTr ? 'none' : 'flex'};">
          <div class="team-block">
            <span class="serve-dot" id="hud-serve-a"></span>
            <span class="team-label team-a-color" id="hud-name-a">${this.escapeHtml(state?.teamNames.A ?? 'Time A')}</span>
            <span class="sets-badge" id="hud-sets-a">0</span>
            <span class="score-num team-a-color" id="hud-score-a">0</span>
          </div>
          <div class="score-divider">
            <span class="set-tag" id="hud-set-tag">SET 1</span>
            <span style="font-size:11px;color:#b8c7d9;font-weight:700;">${state?.config.teamFormat ?? 3}v${state?.config.teamFormat ?? 3}</span>
          </div>
          <div class="team-block">
            <span class="score-num team-b-color" id="hud-score-b">0</span>
            <span class="sets-badge" id="hud-sets-b">0</span>
            <span class="team-label team-b-color" id="hud-name-b">${this.escapeHtml(state?.teamNames.B ?? 'Time B')}</span>
            <span class="serve-dot off" id="hud-serve-b"></span>
          </div>
        </div>

        <div class="touch-counter" style="display:${isTr ? 'none' : 'flex'};">
          <span id="hud-touch-text">TOQUES 0/3</span>
          <div class="touch-pips">
            <span class="pip" id="hud-pip-0"></span>
            <span class="pip" id="hud-pip-1"></span>
            <span class="pip" id="hud-pip-2"></span>
          </div>
          <span class="row-role-badge" id="hud-row-badge" style="display:none;">🛡️ FRENTE</span>
        </div>

        <div class="hud-top-right" style="display:${isTr ? 'none' : 'flex'};">
          <span class="net-hud-badge" id="hud-net-badge" style="display:${this.isOnlineMatch ? 'inline-flex' : 'none'};">
            <span class="status-dot connected"></span> 0 ms
          </span>
          <span class="slowmo-badge" id="hud-slowmo" style="display:none;">⏱️ CÂMERA LENTA (T)</span>
          <button class="hud-pill-btn" id="hud-btn-debug">F1 Debug</button>
          <button class="hud-pill-btn" id="hud-btn-pause-match">Esc Pausa</button>
        </div>

        <div class="reconnect-banner" id="hud-reconnect-banner" style="display:none;">
          ⚠️ Reconectando ao servidor…
        </div>

        <div class="net-toast" id="hud-net-toast" style="display:none;"></div>

        <div class="timing-toast" id="hud-timing-toast">
          <div class="timing-grade" id="hud-timing-grade">PERFECT!</div>
          <div class="timing-sub" id="hud-timing-sub">CORTADA</div>
          <div class="timing-speed" id="hud-timing-speed" style="display:none;"></div>
        </div>

        <div class="spike-power-panel" id="hud-spike-panel" style="display:none;">
          <div class="spike-bar-vertical">
            <div class="spike-bar-fill" id="hud-spike-fill"></div>
            <div class="spike-gold-zone" id="hud-spike-gold"></div>
          </div>
          <div class="spike-bar-info">
            <div class="spike-bar-title">⚡ Força da Cortada</div>
            <div class="spike-bar-pct" id="hud-spike-pct">0%</div>
            <div class="spike-bar-speed" id="hud-spike-speed">60 km/h</div>
            <span class="spike-bar-bounds spike-bounds-in" id="hud-spike-bounds">DENTRO</span>
            <div class="spike-bar-hint">Mire com o Mouse e <strong>solte Clique Esq</strong></div>
          </div>
        </div>

        <div class="point-banner" id="hud-point-banner" style="display:none;">
          <div class="point-banner-title" id="hud-point-title">PONTO!</div>
          <div class="point-banner-detail" id="hud-point-detail"></div>
        </div>

        <div class="serve-panel" id="hud-serve-panel" style="display:none;">
          <div class="serve-header-row">
            <div class="serve-title" id="hud-serve-title">⚡ Barra de Força do Saque</div>
            <span class="serve-clock-badge" id="hud-serve-clock">⏱️ 8.0s</span>
          </div>
          <div class="serve-bar-track">
            <div class="serve-sweet-zone" id="hud-serve-sweet"></div>
            <div class="serve-bar-fill" id="hud-serve-fill"></div>
          </div>
          <div class="serve-hint" id="hud-serve-hint"></div>
        </div>

        <div class="set-power-panel" id="hud-set-panel" style="display:none;">
          <div class="set-power-header">
            <span>🎯 Força do Levantamento</span>
            <span id="hud-set-label">0% • RÁPIDA</span>
          </div>
          <div class="set-bar-track">
            <div class="set-bar-fill" id="hud-set-fill"></div>
          </div>
          <div class="set-zone-labels">
            <span>Rápida / Baixa</span>
            <span>Clássica</span>
            <span>Alta / Balão</span>
          </div>
          <div class="serve-hint-row">
            <span class="hud-key-item"><span class="hud-key-badge">🖱️ Mouse</span> Local na sua quadra</span>
            <span class="hud-key-item"><span class="hud-key-badge">Soltar / Segurar Clique Dir</span> Levantar na força atual</span>
          </div>
        </div>

        <div class="debug-panel" id="hud-debug-panel" style="display:none;">
          <div class="debug-header">
            <span>DEBUG [F1] ${this.isOnlineMatch ? '• ONLINE' : '• OFFLINE'}</span>
            <span id="dbg-fps-badge">60 FPS</span>
          </div>
          <div id="hud-debug-body"></div>
          <div id="hud-debug-net-body"></div>
          ${
            this.isOnlineMatch
              ? `<div class="debug-section">
                   <div style="color:#ffd43b;font-weight:700;">Simular Latência / Perda:</div>
                   <div class="debug-sim-row">
                     <button class="debug-btn" data-netsim="0,0">0ms / 0%</button>
                     <button class="debug-btn" data-netsim="60,1">60ms / 1%</button>
                     <button class="debug-btn" data-netsim="120,5">120ms / 5%</button>
                     <button class="debug-btn" data-netsim="220,10">220ms / 10%</button>
                   </div>
                   <div class="debug-actions">
                     <button class="debug-btn ${this.showGhost ? 'active' : ''}" id="dbg-btn-ghost">Fantasma Autoritativo</button>
                   </div>
                 </div>`
              : `<div class="debug-actions">
                   <button class="debug-btn" id="dbg-btn-reset">R: Reiniciar Rally</button>
                   <button class="debug-btn" id="dbg-btn-slowmo">T: Slow-Mo</button>
                 </div>`
          }
        </div>

        <div class="hud-footer-hint" id="hud-footer-hint">
          ${
            isTr
              ? `<span class="hud-key-item"><span class="hud-key-badge">WASD</span> Mover</span>
                 <span class="hud-key-item"><span class="hud-key-badge">Espaço</span> Pular</span>
                 <span class="hud-key-item"><span class="hud-key-badge">🖱️ Clique Esq</span> Manchete / Cortada</span>
                 <span class="hud-key-item"><span class="hud-key-badge">🖱️ Clique Dir</span> Levantar</span>
                 <span class="hud-key-item"><span class="hud-key-badge">E</span> Pegar / Soltar Bola</span>
                 <span class="hud-key-item"><span class="hud-key-badge">R</span> Reiniciar</span>
                 <span class="hud-key-item"><span class="hud-key-badge">Tab</span> Menu Treino</span>`
              : `<span class="hud-key-item"><span class="hud-key-badge">WASD</span> Mover</span>
                 <span class="hud-key-item"><span class="hud-key-badge">Espaço</span> Pular / Bloquear</span>
                 <span class="hud-key-item"><span class="hud-key-badge">🖱️ Clique Esq</span> Manchete / Cortada</span>
                 <span class="hud-key-item"><span class="hud-key-badge">🖱️ Segurar Clique Dir</span> Levantar (Força + Mira)</span>
                 <span class="hud-key-item"><span class="hud-key-badge">Shift</span> Mergulho</span>`
          }
        </div>
      </div>
    `;

    this.lastServeHintPhase = null;
    this.lastNetBadgeHtml = '';
    this.hudRefs = {
      scoreA: document.getElementById('hud-score-a')!,
      scoreB: document.getElementById('hud-score-b')!,
      setsA: document.getElementById('hud-sets-a')!,
      setsB: document.getElementById('hud-sets-b')!,
      nameA: document.getElementById('hud-name-a')!,
      nameB: document.getElementById('hud-name-b')!,
      serveDotA: document.getElementById('hud-serve-a')!,
      serveDotB: document.getElementById('hud-serve-b')!,
      setTag: document.getElementById('hud-set-tag')!,
      touchCountText: document.getElementById('hud-touch-text')!,
      touchPips: [
        document.getElementById('hud-pip-0')!,
        document.getElementById('hud-pip-1')!,
        document.getElementById('hud-pip-2')!,
      ],
      rowBadge: document.getElementById('hud-row-badge')!,
      timingToast: document.getElementById('hud-timing-toast')!,
      timingGrade: document.getElementById('hud-timing-grade')!,
      timingSub: document.getElementById('hud-timing-sub')!,
      timingSpeed: document.getElementById('hud-timing-speed')!,
      slowMoVignette: document.getElementById('hud-slowmo-vignette')!,
      spikePanel: document.getElementById('hud-spike-panel')!,
      spikeFill: document.getElementById('hud-spike-fill')!,
      spikeGoldZone: document.getElementById('hud-spike-gold')!,
      spikePct: document.getElementById('hud-spike-pct')!,
      spikeSpeed: document.getElementById('hud-spike-speed')!,
      spikeBounds: document.getElementById('hud-spike-bounds')!,
      pointBanner: document.getElementById('hud-point-banner')!,
      pointTitle: document.getElementById('hud-point-title')!,
      pointDetail: document.getElementById('hud-point-detail')!,
      servePanel: document.getElementById('hud-serve-panel')!,
      serveTitle: document.getElementById('hud-serve-title')!,
      serveClock: document.getElementById('hud-serve-clock')!,
      serveSweetZone: document.getElementById('hud-serve-sweet')!,
      serveFill: document.getElementById('hud-serve-fill')!,
      serveHint: document.getElementById('hud-serve-hint')!,
      setPanel: document.getElementById('hud-set-panel')!,
      setFill: document.getElementById('hud-set-fill')!,
      setLabel: document.getElementById('hud-set-label')!,
      footerHint: document.getElementById('hud-footer-hint')!,
      slowMoBadge: document.getElementById('hud-slowmo')!,
      netBadge: document.getElementById('hud-net-badge')!,
      reconnectBanner: document.getElementById('hud-reconnect-banner')!,
      netToast: document.getElementById('hud-net-toast')!,
      debugPanel: document.getElementById('hud-debug-panel')!,
      debugBody: document.getElementById('hud-debug-body')!,
      debugNetBody: document.getElementById('hud-debug-net-body')!,
      trainingActivityLabel: document.getElementById('hud-tr-activity'),
      trainingSummary: document.getElementById('hud-tr-summary'),
      trainingHoldBtn: document.getElementById('tr-btn-hold-ball'),
      trainingGuideChip: document.getElementById('hud-tr-guide-chip'),
      trainingModalHost: document.getElementById('hud-training-modal-host'),
    };

    document.getElementById('hud-btn-pause')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.actions.onPauseMatch();
    });
    document.getElementById('hud-btn-pause-match')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.actions.onPauseMatch();
    });
    document.getElementById('hud-btn-debug')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.actions.onToggleDebug();
    });

    // Training Mode quick action bar bindings
    if (isTr) {
      document.getElementById('tr-btn-menu')?.addEventListener('click', () => {
        this.actions.onUiClick();
        const next = this.trainingMenuTab === 'activities' ? null : 'activities';
        this.trainingMenuTab = next;
        this.actions.onTrainingSetMenuOpen(next !== null);
        this.renderTrainingModal();
      });
      document.getElementById('tr-btn-config')?.addEventListener('click', () => {
        this.actions.onUiClick();
        const next = this.trainingMenuTab === 'settings' ? null : 'settings';
        this.trainingMenuTab = next;
        this.actions.onTrainingSetMenuOpen(next !== null);
        this.renderTrainingModal();
      });
      document.getElementById('tr-btn-guide')?.addEventListener('click', () => {
        this.actions.onUiClick();
        const next = this.trainingMenuTab === 'serve_guide' ? null : 'serve_guide';
        this.trainingMenuTab = next;
        this.actions.onTrainingSetMenuOpen(next !== null);
        this.renderTrainingModal();
      });
      document.getElementById('tr-btn-restart-serve')?.addEventListener('click', () => {
        this.actions.onUiClick();
        this.trainingMenuTab = null;
        this.actions.onTrainingSetMenuOpen(false);
        this.renderTrainingModal();
        this.actions.onTrainingRestartServe();
      });
      document.getElementById('tr-btn-restart-drill')?.addEventListener('click', () => {
        this.actions.onUiClick();
        this.trainingMenuTab = null;
        this.actions.onTrainingSetMenuOpen(false);
        this.renderTrainingModal();
        this.actions.onTrainingRestartDrill();
      });
      document.getElementById('tr-btn-free')?.addEventListener('click', () => {
        this.actions.onUiClick();
        this.trainingMenuTab = null;
        this.actions.onTrainingSetMenuOpen(false);
        this.renderTrainingModal();
        this.actions.onTrainingEnterFree();
      });
      document.getElementById('tr-btn-hold-ball')?.addEventListener('click', () => {
        this.actions.onUiClick();
        this.actions.onTrainingToggleBall();
      });
      document.getElementById('tr-btn-exit')?.addEventListener('click', () => {
        this.actions.onUiClick();
        this.trainingMenuTab = null;
        this.actions.onQuitToMenu();
      });
      this.refreshTrainingTopBar();
    }
    document.getElementById('dbg-btn-reset')?.addEventListener('click', () => {
      this.actions.onRestartRally();
    });
    document.getElementById('dbg-btn-slowmo')?.addEventListener('click', () => {
      this.actions.onToggleSlowMo();
    });
    document.getElementById('dbg-btn-ghost')?.addEventListener('click', (e) => {
      this.actions.onToggleGhost();
      (e.currentTarget as HTMLElement).classList.toggle('active', this.showGhost);
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-netsim]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [lat, loss] = (btn.dataset.netsim ?? '0,0').split(',').map(Number);
        this.actions.onSetNetSim({ latencyMs: lat, lossPercent: loss });
        this.root.querySelectorAll('[data-netsim]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });
  }

  private appendPauseModal(): void {
    const modal = document.createElement('div');
    modal.id = 'pause-modal-overlay';
    modal.className = 'screen-overlay';
    modal.innerHTML = `
      <div class="card">
        <div class="brand-badge">⏸️ ${this.isTrainingMode ? 'Treinamento Pausado' : this.isOnlineMatch ? 'Menu Online' : 'Jogo Pausado'}</div>
        <h2 class="title-lg">Pausa</h2>
        <p class="subtitle">
          ${
            this.isTrainingMode
              ? 'Modo Treinamento pausado. Retome, abra o menu de atividades ou ajuste as configurações.'
              : this.isOnlineMatch
                ? 'Partida online: o servidor continua em tempo real enquanto este menu está aberto.'
                : 'Respire fundo na areia ou ajuste os controles antes de voltar ao rally.'
          }
        </p>
        <div class="btn-stack">
          <button class="btn btn-primary" id="btn-pause-resume">${this.isTrainingMode ? 'Continuar Treino' : 'Continuar Partida'}</button>
          ${
            this.isTrainingMode
              ? `<button class="btn btn-teal" id="btn-pause-training-menu">📋 Menu de Treinamento</button>
                 <button class="btn btn-secondary" id="btn-pause-rally">🔁 Reiniciar Jogada (R)</button>`
              : !this.isOnlineMatch
                ? `<button class="btn btn-teal" id="btn-pause-rally">Reiniciar Rally (R)</button>`
                : ''
          }
          <button class="btn btn-secondary" id="btn-pause-settings">Configurações do Jogo</button>
          ${
            !this.isOnlineMatch && !this.isTrainingMode
              ? `<button class="btn btn-secondary" id="btn-pause-rematch">Reiniciar Partida</button>`
              : ''
          }
          <button class="btn btn-ghost" id="btn-pause-menu">${this.isOnlineMatch ? 'Sair da Sala' : this.isTrainingMode ? 'Voltar ao Menu Principal' : 'Voltar ao Menu'}</button>
        </div>
      </div>
    `;
    this.root.appendChild(modal);

    document.getElementById('btn-pause-resume')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.actions.onResumeMatch();
    });
    document.getElementById('btn-pause-training-menu')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.actions.onResumeMatch();
      this.trainingMenuTab = 'activities';
      this.actions.onTrainingSetMenuOpen(true);
      this.renderTrainingModal();
    });
    document.getElementById('btn-pause-rally')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.actions.onRestartRally();
      this.actions.onResumeMatch();
    });
    document.getElementById('btn-pause-settings')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.returnFromSettings = 'paused';
      this.setScreen('settings');
    });
    document.getElementById('btn-pause-rematch')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.actions.onRematch();
    });
    document.getElementById('btn-pause-menu')?.addEventListener('click', () => {
      this.actions.onUiClick();
      if (this.isOnlineMatch) {
        this.actions.onLeaveRoom();
      } else {
        this.actions.onQuitToMenu();
      }
    });
  }

  private renderEndScreen(state: MatchState): void {
    const localPlayer = state.players.find((p) => p.id === this.localPlayerId) ?? state.players[0];
    const localWon = state.winner === localPlayer.team;
    const setChips = state.setHistory
      .map((s, idx) => `<span class="set-chip">Set ${idx + 1}: ${s.a} – ${s.b}</span>`)
      .join('');

    const connectedHumans = this.roomState
      ? this.roomState.slots.filter((s) => !s.isBot && s.connected).length
      : 1;
    const activeRematchVotes =
      this.p2pRematchVotes.length > 0 ? this.p2pRematchVotes : (this.roomState?.rematchVotes ?? []);
    const votes = activeRematchVotes.length;
    const alreadyVoted = activeRematchVotes.includes(this.clientId);

    const rematchLabel = this.isOnlineMatch
      ? alreadyVoted
        ? `Aguardando Revanche (${votes}/${connectedHumans})`
        : `Pedir Revanche (${votes}/${connectedHumans})`
      : 'Jogar de Novo (Revanche)';

    this.root.innerHTML = `
      <div class="screen-overlay">
        <div class="card card-wide" style="text-align:center;">
          <div class="brand-badge">${localWon ? '🏆 Vitória na Areia!' : '🏐 Fim de Partida'}</div>
          <h1 class="title-xl">${localWon ? 'VOCÊ VENCEU!' : 'DERROTA!'}</h1>
          <div style="font-family:var(--font-display);font-size:32px;font-weight:700;margin:4px 0;">
            <span class="team-a-color">${this.escapeHtml(state.teamNames.A)} ${state.setsWon.A}</span>
            <span style="color:#b8c7d9;margin:0 10px;">×</span>
            <span class="team-b-color">${state.setsWon.B} ${this.escapeHtml(state.teamNames.B)}</span>
          </div>
          <div class="set-chips">${setChips}</div>

          <table class="stats-table">
            <thead>
              <tr>
                <th>Estatística</th>
                <th class="team-a-color">${this.escapeHtml(state.teamNames.A)}</th>
                <th class="team-b-color">${this.escapeHtml(state.teamNames.B)}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Aces</td>
                <td><strong>${state.stats.A.aces}</strong></td>
                <td><strong>${state.stats.B.aces}</strong></td>
              </tr>
              <tr>
                <td>Ataques / Cortadas</td>
                <td><strong>${state.stats.A.attacks}</strong></td>
                <td><strong>${state.stats.B.attacks}</strong></td>
              </tr>
              <tr>
                <td>Bloqueios</td>
                <td><strong>${state.stats.A.blocks}</strong></td>
                <td><strong>${state.stats.B.blocks}</strong></td>
              </tr>
              <tr>
                <td>Erros</td>
                <td><strong>${state.stats.A.errors}</strong></td>
                <td><strong>${state.stats.B.errors}</strong></td>
              </tr>
            </tbody>
          </table>

          <div class="btn-row">
            <button class="btn btn-secondary" style="flex:0.75;" id="btn-end-menu">
              ${this.isOnlineMatch ? 'Sair da Sala' : 'Voltar ao Menu'}
            </button>
            <button class="btn btn-primary" style="flex:1;" id="btn-end-rematch">${rematchLabel}</button>
          </div>
        </div>
      </div>
    `;

    document.getElementById('btn-end-rematch')?.addEventListener('click', () => {
      this.actions.onUiClick();
      if (this.isOnlineMatch) {
        this.actions.onRequestRematch();
      } else {
        this.actions.onRematch();
      }
    });
    document.getElementById('btn-end-menu')?.addEventListener('click', () => {
      this.actions.onUiClick();
      if (this.isOnlineMatch) {
        this.actions.onLeaveRoom();
      } else {
        this.actions.onQuitToMenu();
      }
    });
  }

  public showTransientTiming(
    label: string,
    sub: string,
    gradeClass: 'perfect' | 'good' | 'bad' | 'miss' | 'gold',
    speedKmh?: number
  ): void {
    const r = this.hudRefs;
    if (!r) return;
    r.timingGrade.textContent = label;
    r.timingGrade.className = `timing-grade timing-${gradeClass}`;
    r.timingSub.textContent = sub;
    if (speedKmh && speedKmh > 0) {
      r.timingSpeed.style.display = 'block';
      r.timingSpeed.textContent = `${speedKmh} km/h`;
    } else {
      r.timingSpeed.style.display = 'none';
    }
    r.timingToast.classList.remove('show');
    void r.timingToast.offsetWidth;
    r.timingToast.classList.add('show');
    this.timingHideTimer = 1.05;
  }

  public updateHUD(
    state: MatchState,
    fps: number,
    debugVisible: boolean,
    slowMo: boolean,
    dt: number,
    netStats: NetDebugStats | null,
    timeScale = 1.0,
    trainingStatus: TrainingStatusInfo | null = null
  ): void {
    const r = this.hudRefs;
    if (!r) return;

    if (this.isTrainingMode && trainingStatus) {
      this.trainingStatus = trainingStatus;
      this.refreshTrainingTopBar();
    }

    r.scoreA.textContent = String(state.score.A);
    r.scoreB.textContent = String(state.score.B);
    r.setsA.textContent = `S ${state.setsWon.A}`;
    r.setsB.textContent = `S ${state.setsWon.B}`;
    r.setTag.textContent = `SET ${state.currentSet}/${state.config.bestOf}`;

    r.serveDotA.classList.toggle('off', state.servingTeam !== 'A');
    r.serveDotB.classList.toggle('off', state.servingTeam !== 'B');

    // Touch counter
    const maxT = GAME_CONFIG.rules.maxTouchesPerTeam;
    const count = Math.min(maxT, state.teamTouchCount);
    r.touchCountText.textContent = `TOQUES ${count}/${maxT}`;
    for (let i = 0; i < 3; i++) {
      r.touchPips[i].className = 'pip';
      if (i < count) {
        r.touchPips[i].classList.add(state.currentSideTeam === 'B' ? 'filled-b' : 'filled-a');
      }
    }

    // Slow-mo badge
    r.slowMoBadge.style.display = !this.isOnlineMatch && slowMo ? 'inline-block' : 'none';

    // Online ping & connection status (shows ⚡ HOST / ⚡ P2P for direct WebRTC vs 🌐 SRV fallback)
    if (netStats) {
      r.netBadge.style.display = 'inline-flex';
      const dotCls = netStats.status;
      const modeTag =
        netStats.transportKind === 'p2p_host'
          ? '⚡ HOST • '
          : netStats.transportKind === 'p2p_guest'
            ? '⚡ P2P • '
            : '🌐 ';
      const nextNetHtml = `<span class="status-dot ${dotCls}"></span> ${modeTag}${netStats.rttMs} ms`;
      if (nextNetHtml !== this.lastNetBadgeHtml) {
        this.lastNetBadgeHtml = nextNetHtml;
        r.netBadge.innerHTML = nextNetHtml;
      }
      r.reconnectBanner.style.display =
        netStats.status === 'reconnecting' || netStats.status === 'disconnected' ? 'block' : 'none';
    } else {
      r.netBadge.style.display = 'none';
      r.reconnectBanner.style.display = 'none';
    }

    // Transient network notice (player left / reconnected)
    if (this.netNoticeTimer > 0 && this.netNoticeText) {
      this.netNoticeTimer -= dt;
      r.netToast.style.display = 'block';
      r.netToast.textContent = this.netNoticeText;
    } else {
      r.netToast.style.display = 'none';
    }

    // 2-Stage Spike Power Bar (attacker only) + Slow-Mo Vignette (during charge bar only)
    const sc = state.spikeCharge;
    const localSpiking = Boolean(sc && sc.playerId === this.localPlayerId);
    r.slowMoVignette.classList.toggle('active', Boolean(sc && sc.useSlowMo));
    r.spikePanel.style.display = localSpiking ? 'flex' : 'none';

    if (localSpiking && sc) {
      const spikeCfg = GAME_CONFIG.touch.spike;
      const pct = Math.round(sc.power * 100);
      r.spikeFill.style.height = `${pct}%`;
      r.spikePct.textContent = `${pct}%`;
      r.spikeSpeed.textContent = `${sc.predictedSpeedKmh} km/h`;

      r.spikeGoldZone.style.display = sc.hasGoldZone ? 'block' : 'none';
      r.spikeGoldZone.style.bottom = `${Math.round(spikeCfg.spikeGoldZoneStart * 100)}%`;
      r.spikeGoldZone.style.height = `${Math.round((spikeCfg.spikeGoldZoneEnd - spikeCfg.spikeGoldZoneStart) * 100)}%`;

      const inGold =
        sc.hasGoldZone &&
        sc.power >= spikeCfg.spikeGoldZoneStart &&
        sc.power <= spikeCfg.spikeGoldZoneEnd;

      if (inGold) {
        r.spikeBounds.textContent = '★ ZONA DOURADA!';
        r.spikeBounds.className = 'spike-bar-bounds spike-bounds-gold';
      } else {
        r.spikeBounds.textContent = '';
        r.spikeBounds.className = 'spike-bar-bounds';
      }
    }

    // Serve bar OR Set Power Bar (hides rally footer while charging so bars never overlap)
    const localPlayer = state.players.find((p) => p.id === this.localPlayerId) ?? state.players[0];
    if (state.config.teamFormat >= 3) {
      r.rowBadge.style.display = 'inline-flex';
      r.rowBadge.textContent = localPlayer.isFrontRow ? '🛡️ FRENTE' : '🏃 FUNDO';
      r.rowBadge.className = localPlayer.isFrontRow
        ? 'row-role-badge row-front'
        : 'row-role-badge row-back';
    } else {
      r.rowBadge.style.display = 'none';
    }
    const localServing =
      (state.phase === 'serve_ready' || state.phase === 'serve_toss') &&
      state.activeServerId === this.localPlayerId;
    const localSetCharging = state.phase === 'rally' && localPlayer.setCharging && !localSpiking;

    r.servePanel.style.display = localServing ? 'block' : 'none';
    r.setPanel.style.display = !localServing && localSetCharging ? 'block' : 'none';
    r.footerHint.style.display = localServing || localSetCharging || localSpiking ? 'none' : 'flex';

    if (localSetCharging) {
      const pct = Math.round(localPlayer.setCharge * 100);
      r.setFill.style.width = `${pct}%`;
      const tier =
        localPlayer.setCharge < 0.35
          ? 'RÁPIDA'
          : localPlayer.setCharge < 0.75
            ? 'CLÁSSICA'
            : 'ALTA';
      r.setLabel.textContent = `${pct}% • ${tier}`;
    }

    if (localServing) {
      if (this.isTrainingMode) {
        r.serveClock.style.display = 'none';
      } else {
        r.serveClock.style.display = 'inline-flex';
        const clockSec = Math.max(0, state.serveClockRemaining);
        r.serveClock.textContent = `⏱️ ${clockSec.toFixed(1)}s`;
        r.serveClock.className =
          clockSec <= 2.0
            ? 'serve-clock-badge serve-clock-danger'
            : clockSec <= 3.5
              ? 'serve-clock-badge serve-clock-warn'
              : 'serve-clock-badge';
      }

      const srvCfg = GAME_CONFIG.serve;
      const tossSpan = Math.max(0.01, srvCfg.tossMaxHeightLevel - srvCfg.tossMinHeightLevel);
      const tossNorm = Math.max(
        0,
        Math.min(1, (state.serveTossHeight - srvCfg.tossMinHeightLevel) / tossSpan)
      );

      let serveHintKey: string = state.phase;
      if (state.phase === 'serve_ready' && state.serveTossCharging) {
        serveHintKey = 'serve_ready_toss';
        const pct = Math.round(tossNorm * 100);
        const tierLabel =
          tossNorm >= 0.95
            ? 'MÁXIMA!'
            : tossNorm >= 0.72
              ? 'ALTA'
              : tossNorm >= 0.38
                ? 'MÉDIA'
                : 'BAIXA';
        r.serveTitle.textContent = `🏐 Altura do Lançamento • ${pct}% • ${tierLabel}`;
        r.serveTitle.style.color = tossNorm >= 0.95 ? '#ff4d4f' : '#ffe066';
        r.serveSweetZone.style.display = 'none';
        r.serveFill.classList.add('serve-bar-fill--toss');
        r.serveFill.classList.toggle('serve-bar-fill--max', tossNorm >= 0.95);
        r.serveFill.style.width = `${pct}%`;
      } else if (state.phase === 'serve_toss') {
        serveHintKey = 'serve_toss';
        const pct = Math.round(tossNorm * 100);
        r.serveTitle.textContent = `⚡ Bola no Ar (${pct}%) • Pule e Corte para Alta Potência!`;
        r.serveTitle.style.color = tossNorm >= 0.95 ? '#ff6b6b' : '#63e6be';
        r.serveSweetZone.style.display = 'none';
        r.serveFill.classList.add('serve-bar-fill--toss');
        r.serveFill.classList.toggle('serve-bar-fill--max', tossNorm >= 0.95);
        r.serveFill.style.width = `${pct}%`;
      } else {
        serveHintKey = 'serve_ready_idle';
        r.serveTitle.textContent = state.serveCharging
          ? `⚡ Força do Saque Simples • ${Math.round(state.serveCharge * 100)}%`
          : '⚡ Preparação do Saque';
        r.serveTitle.style.color = '';
        r.serveSweetZone.style.display = 'block';
        r.serveFill.classList.remove('serve-bar-fill--toss', 'serve-bar-fill--max');
        r.serveFill.style.width = `${Math.round(state.serveCharge * 100)}%`;
      }

      if (this.lastServeHintPhase !== serveHintKey) {
        this.lastServeHintPhase = serveHintKey;
        if (serveHintKey === 'serve_toss') {
          r.serveHint.innerHTML = `<div class="serve-hint-row">
               <span class="hud-key-item"><span class="hud-key-badge">WASD</span> Posicionar</span>
               <span class="hud-key-item"><span class="hud-key-badge">Espaço</span> Pular</span>
               <span class="hud-key-item"><span class="hud-key-badge">🖱️ Clique Esq / J</span> Cortada de Saque (no ar)</span>
             </div>`;
        } else if (serveHintKey === 'serve_ready_toss') {
          r.serveHint.innerHTML = `<div class="serve-hint-row">
               <span class="hud-key-item"><span class="hud-key-badge">🖱️ Mouse</span> Local do Lançamento</span>
               <span class="hud-key-item"><span class="hud-key-badge">Soltar Clique Dir / K</span> Lançar Bola</span>
             </div>`;
        } else {
          r.serveHint.innerHTML = `<div class="serve-hint-row">
               <span class="hud-key-item"><span class="hud-key-badge">WASD</span> Posicionar</span>
               <span class="hud-key-item"><span class="hud-key-badge">Espaço</span> Pular</span>
               <span class="hud-key-item"><span class="hud-key-badge">🖱️ Mouse</span> Local / Mira</span>
             </div>
             <div class="serve-hint-row">
               <span class="hud-key-item"><span class="hud-key-badge">🖱️ Segurar Clique Dir / K</span> Lançar (Altura + Local)</span>
               <span class="hud-key-item"><span class="hud-key-badge">🖱️ Segurar Clique Esq / J</span> Saque Simples</span>
               ${
                 this.isTrainingMode
                   ? `<span class="hud-key-item"><span class="hud-key-badge">F</span> Lançar c/ Config</span>
                      <span class="hud-key-item"><span class="hud-key-badge">R</span> Reiniciar</span>`
                   : ''
               }
             </div>`;
        }
      }
    } else {
      this.lastServeHintPhase = null;
    }

    // Timing feedback toast (authoritative)
    if (state.lastTouchEvent && state.lastTouchEvent.tick !== this.lastShownTouchTick) {
      this.lastShownTouchTick = state.lastTouchEvent.tick;
      if (
        state.lastTouchEvent.playerId === this.localPlayerId ||
        state.lastTouchEvent.touchType === 'block' ||
        state.lastTouchEvent.touchType === 'spike' ||
        state.lastTouchEvent.touchType === 'serve_jump'
      ) {
        this.showTimingToast(state.lastTouchEvent);
      }
    }
    if (this.timingHideTimer > 0) {
      this.timingHideTimer -= dt;
      if (this.timingHideTimer <= 0) {
        r.timingToast.classList.remove('show');
      }
    }

    // Point banner
    if ((state.phase === 'point_scored' || state.phase === 'set_over') && state.lastPointBanner) {
      r.pointBanner.style.display = 'block';
      r.pointTitle.textContent = state.lastPointBanner.label;
      r.pointDetail.textContent = state.lastPointBanner.detail;
    } else {
      r.pointBanner.style.display = 'none';
    }

    // F1 Debug Panel (throttled to ~6.5 Hz so DOM innerHTML rebuilds never steal frame time)
    r.debugPanel.style.display = debugVisible ? 'block' : 'none';
    if (debugVisible) {
      this.debugUpdateAccum += dt;
      if (this.debugUpdateAccum < 0.15) {
        return;
      }
      this.debugUpdateAccum = 0;

      const fpsEl = document.getElementById('dbg-fps-badge');
      if (fpsEl) {
        const qTag = this.settings.quality === 'low' ? 'BAIXO' : this.settings.quality === 'medium' ? 'MÉDIO' : 'ALTO';
        fpsEl.textContent = this.isOnlineMatch
          ? `${fps} FPS • ${qTag}`
          : `${fps} FPS • ${qTag} ${slowMo ? '(0.35x)' : '(1.0x)'}`;
      }

      const b = state.ball;
      const p = b.prediction;
      const lt = state.lastTouchEvent;
      const sd = state.lastSpikeDebug;
      const spikeCfg = GAME_CONFIG.touch.spike;
      const botLines = state.players
        .map(
          (pl) =>
            `<div>${pl.team} ${this.escapeHtml(pl.name.padEnd(7, ' '))} [${pl.id === this.localPlayerId ? 'LOCAL' : pl.controller === 'bot' ? pl.aiState.toUpperCase() : 'REMOTE'}] ${pl.isFrontRow ? 'FRT' : 'FND'} y=${pl.position.y.toFixed(1)} ${pl.isBlocking ? 'BLK' : ''}</div>`
        )
        .join('');

      r.debugBody.innerHTML = `
        <div>Phase: <strong>${state.phase}</strong> | Tick: ${state.tick} | timeScale: <strong>${timeScale.toFixed(2)}x</strong> | Serve8s: ${state.serveClockRemaining.toFixed(1)}s</div>
        <div>Ball: (${b.position.x.toFixed(1)}, ${b.position.y.toFixed(1)}, ${b.position.z.toFixed(1)}) v=${Math.hypot(b.velocity.x, b.velocity.y, b.velocity.z).toFixed(1)} m/s</div>
        <div>Pred: (${p.landingPos.x.toFixed(1)}, ${p.landingPos.z.toFixed(1)}) t=${p.timeToLand.toFixed(2)}s ${p.inBounds ? 'IN' : 'OUT'}</div>
        <div class="debug-section">
          <div style="color:#ffd43b;font-weight:700;">Cortada (PERF ±${spikeCfg.spikePerfectWindow}s | GOOD ±${spikeCfg.spikeGoodWindow}s):</div>
          <div>${
            sd
              ? `Click: ${sd.timingOffsetSec >= 0 ? '+' : ''}${sd.timingOffsetSec.toFixed(3)}s → <strong>${sd.grade.toUpperCase()}</strong>${sd.goldBonus ? ' ★GOLD' : ''}`
              : 'Nenhuma cortada ainda'
          }</div>
          <div>${
            sd
              ? `Barra: <strong>${Math.round(sd.power * 100)}%</strong> | Vel: <strong>${sd.speedKmh} km/h</strong> (${sd.speedMs.toFixed(1)} m/s)`
              : ''
          }</div>
          <div>${
            sd
              ? `Queda prev.: (${sd.predictedLanding.x.toFixed(1)}, ${sd.predictedLanding.z.toFixed(1)}) ${sd.predictedInBounds ? 'IN' : 'OUT'}`
              : ''
          }</div>
          <div>Last Touch: ${lt ? `${lt.playerName} ${lt.touchType} -> ${lt.grade.toUpperCase()}` : 'none'}</div>
        </div>
        <div class="debug-section">
          <div style="color:#ffd43b;font-weight:700;">Jogadores (${state.config.difficulty}):</div>
          ${botLines}
        </div>
      `;

      if (netStats) {
        const tickDelta = netStats.localTick - netStats.serverTick;
        const modeTag =
          netStats.transportKind === 'p2p_host'
            ? '⚡ P2P HOST'
            : netStats.transportKind === 'p2p_guest'
              ? '⚡ P2P DIRETO'
              : '🌐 SERVIDOR';
        const interpText =
          typeof netStats.interpDelayMs === 'number' ? ` | Interp: ${netStats.interpDelayMs} ms` : '';
        r.debugNetBody.innerHTML = `
          <div class="debug-section">
            <div style="color:#ffd43b;font-weight:700;">Rede • ${modeTag} (${netStats.status.toUpperCase()}):</div>
            <div>RTT: <strong>${netStats.rttMs} ms</strong>${interpText} | Snaps/s: <strong>${netStats.snapshotsPerSec}</strong></div>
            <div>Server Tick: ${netStats.serverTick} | Local: ${netStats.localTick} (Δ ${tickDelta >= 0 ? '+' : ''}${tickDelta})</div>
            <div>Avg Packet: ${netStats.avgPacketBytes} B | Pending Seq: ${netStats.pendingInputs}</div>
            <div>Pred Error: <strong>${netStats.predictionErrorMeters.toFixed(3)} m</strong> | Sim: ${netStats.simLatencyMs}ms / ${netStats.simLossPercent}%</div>
          </div>
        `;
      } else {
        r.debugNetBody.innerHTML = '';
      }
    } else {
      this.debugUpdateAccum = 1;
    }
  }

  private showTimingToast(ev: TouchEvent): void {
    const isSpikeType = ev.touchType === 'spike' || ev.touchType === 'serve_jump';
    const isGoldSpike = Boolean(isSpikeType && ev.goldBonus);
    const label = isGoldSpike
      ? ev.touchType === 'serve_jump'
        ? 'PERFECT SERVE SPIKE!'
        : 'PERFECT SPIKE!'
      : ev.grade === 'perfect'
        ? 'PERFECT!'
        : ev.grade === 'good'
          ? 'GOOD'
          : ev.grade === 'miss'
            ? 'MISS'
            : 'BAD';
    const gradeCls = isGoldSpike ? 'gold' : ev.grade;
    this.showTransientTiming(
      label,
      `${ev.playerName} • ${TOUCH_LABELS[ev.touchType]}`,
      gradeCls,
      isSpikeType ? ev.speedKmh : undefined
    );
  }

  private refreshTrainingTopBar(): void {
    const r = this.hudRefs;
    if (!r || !this.isTrainingMode) return;
    const meta = TRAINING_ACTIVITY_META[this.trainingStatus.activity];
    if (r.trainingActivityLabel) {
      r.trainingActivityLabel.textContent = `${meta.icon} TREINO • ${meta.short}`;
    }
    if (r.trainingSummary) {
      r.trainingSummary.textContent =
        this.trainingStatus.lastShotSummary ??
        `${meta.title} • Repetições: ${this.trainingStatus.attempts} • R reinicia`;
    }
    if (r.trainingHoldBtn) {
      r.trainingHoldBtn.textContent = this.trainingStatus.holdingBall
        ? '🏐 Soltar Bola (E)'
        : '🏐 Pegar Bola (E)';
    }
    if (r.trainingGuideChip) {
      if (this.trainingStatus.activity === 'serve' && this.selectedServeGuideStyle) {
        const entry = getServeGuideById(this.selectedServeGuideStyle);
        r.trainingGuideChip.style.display = 'flex';
        r.trainingGuideChip.innerHTML = `
          <span class="guide-chip-dot" style="background:${entry.accentHex};"></span>
          <span><strong>${this.escapeHtml(entry.name)}:</strong> ${this.escapeHtml(entry.tip)}</span>
          <button type="button" class="guide-chip-close" id="btn-close-guide-chip" title="Ocultar dica">✕</button>
        `;
        document.getElementById('btn-close-guide-chip')?.addEventListener('click', () => {
          this.selectedServeGuideStyle = null;
          this.refreshTrainingTopBar();
        });
      } else {
        r.trainingGuideChip.style.display = 'none';
      }
    }
  }

  private renderTrainingModal(): void {
    const host = this.hudRefs?.trainingModalHost;
    if (!host) return;
    if (!this.trainingMenuTab) {
      host.innerHTML = '';
      return;
    }

    const tab = this.trainingMenuTab;
    const cfg = this.trainingConfig;
    const activities: TrainingActivity[] = ['serve', 'spike', 'set', 'receive', 'free'];
    const heightPct = Math.round(cfg.tossHeight * 100);
    const powerPct = Math.round(cfg.servePower * 100);

    const activitiesHtml = `
      <div class="training-activity-grid">
        ${activities
          .map((act) => {
            const m = TRAINING_ACTIVITY_META[act];
            const active = cfg.activity === act;
            return `
              <button type="button" class="training-act-card ${active ? 'active' : ''}" data-tr-act="${act}">
                <div class="training-act-head">
                  <span class="training-act-icon">${m.icon}</span>
                  <span class="training-act-title">${m.title}</span>
                  ${active ? '<span class="badge-ready">Atual</span>' : ''}
                </div>
                <div class="training-act-desc">${m.desc}</div>
              </button>
            `;
          })
          .join('')}
      </div>

      <div class="controls-section-title" style="margin-top:14px;">Controle da Sessão</div>
      <div class="training-session-actions">
        <button type="button" class="btn btn-teal" id="tr-m-restart-serve">🔁 Reiniciar Saque</button>
        <button type="button" class="btn btn-secondary" id="tr-m-restart-drill">↺ Reiniciar Jogada</button>
        <button type="button" class="btn btn-secondary" id="tr-m-free">🏃 Movimentação Livre</button>
        <button type="button" class="btn btn-secondary" id="tr-m-reset-all">🔄 Reiniciar Treinamento</button>
      </div>
    `;

    const settingsHtml = `
      <div class="training-settings-scroll">
        <div class="field-group">
          <div class="field-label">Tipo de Atividade</div>
          <div class="pill-group">
            ${activities
              .map((act) => {
                const m = TRAINING_ACTIVITY_META[act];
                return `<button type="button" class="pill-btn ${cfg.activity === act ? 'active' : ''}" data-tr-cfg-act="${act}" style="min-width:86px;padding:7px 8px;font-size:12px;">${m.icon} ${m.short}</button>`;
              })
              .join('')}
          </div>
        </div>

        <div class="training-cfg-grid">
          <div class="training-cfg-box">
            <div class="training-cfg-box-title">🧍 Posição Inicial do Jogador</div>
            <div class="field-label"><span>Lateral (X)</span><span id="trv-px">${cfg.playerStartX.toFixed(1)}m</span></div>
            <input type="range" id="tri-px" class="range-input" min="-4.5" max="4.5" step="0.2" value="${cfg.playerStartX}" />
            <div class="field-label" style="margin-top:8px;"><span>Profundidade (Z)</span><span id="trv-pz">${cfg.playerStartZ.toFixed(1)}m</span></div>
            <input type="range" id="tri-pz" class="range-input" min="1.2" max="13.0" step="0.2" value="${cfg.playerStartZ}" />
          </div>

          <div class="training-cfg-box">
            <div class="training-cfg-box-title">🏐 Posição Inicial da Bola</div>
            <div class="field-label"><span>Lateral (X)</span><span id="trv-bx">${cfg.ballStartX.toFixed(1)}m</span></div>
            <input type="range" id="tri-bx" class="range-input" min="-4.5" max="4.5" step="0.2" value="${cfg.ballStartX}" />
            <div class="field-label" style="margin-top:6px;"><span>Altura (Y)</span><span id="trv-by">${cfg.ballStartY.toFixed(1)}m</span></div>
            <input type="range" id="tri-by" class="range-input" min="0.3" max="5.0" step="0.1" value="${cfg.ballStartY}" />
            <div class="field-label" style="margin-top:6px;"><span>Profundidade (Z)</span><span id="trv-bz">${cfg.ballStartZ.toFixed(1)}m</span></div>
            <input type="range" id="tri-bz" class="range-input" min="-8.5" max="12.5" step="0.2" value="${cfg.ballStartZ}" />
          </div>

          <div class="training-cfg-box">
            <div class="training-cfg-box-title">📈 Lançamento (Altura & Direção)</div>
            <div class="field-label"><span>Altura do Lançamento</span><span id="trv-th">${heightPct}% ${heightPct >= 95 ? '(MÁXIMA!)' : ''}</span></div>
            <input type="range" id="tri-th" class="range-input" min="0.08" max="1.0" step="0.02" value="${cfg.tossHeight}" />
            <div class="field-label" style="margin-top:8px;"><span>Direção do Lançamento</span><span id="trv-td">${cfg.tossDirectionX >= 0 ? '+' : ''}${cfg.tossDirectionX.toFixed(2)}</span></div>
            <input type="range" id="tri-td" class="range-input" min="-1.0" max="1.0" step="0.05" value="${cfg.tossDirectionX}" />
          </div>

          <div class="training-cfg-box">
            <div class="training-cfg-box-title">🎯 Local do Lançamento & Potência</div>
            <div class="field-label"><span>Local X</span><span id="trv-tx">${cfg.tossTargetX.toFixed(1)}m</span></div>
            <input type="range" id="tri-tx" class="range-input" min="-4.5" max="4.5" step="0.2" value="${cfg.tossTargetX}" />
            <div class="field-label" style="margin-top:6px;"><span>Local Z</span><span id="trv-tz">${cfg.tossTargetZ.toFixed(1)}m</span></div>
            <input type="range" id="tri-tz" class="range-input" min="1.0" max="13.0" step="0.2" value="${cfg.tossTargetZ}" />
            <div class="field-label" style="margin-top:6px;"><span>Potência do Saque</span><span id="trv-sp">${powerPct}%</span></div>
            <input type="range" id="tri-sp" class="range-input" min="0.35" max="1.0" step="0.02" value="${cfg.servePower}" />
          </div>
        </div>

        <div class="btn-row" style="margin-top:12px;">
          <button type="button" class="btn btn-ghost" id="tr-cfg-defaults">Restaurar Padrões</button>
          <button type="button" class="btn btn-teal" style="flex:1;" id="tr-cfg-apply-restart">↺ Aplicar e Reiniciar Jogada</button>
        </div>
      </div>
    `;

    const serveGuideHtml = `
      <div class="training-settings-scroll">
        <div class="serve-guide-intro">
          Material opcional de consulta sobre os estilos de saque. Você pode selecionar um estilo para exibir uma dica discreta no treino de saque, ou ignorar e praticar livremente.
        </div>
        <div class="serve-guide-grid">
          ${SERVE_GUIDE_STYLES.map((style) => {
            const isSel = this.selectedServeGuideStyle === style.id;
            return `
              <div class="serve-guide-card ${isSel ? 'active' : ''}" style="border-color:${isSel ? style.accentHex : 'rgba(255,255,255,0.13)'};">
                <div class="serve-guide-illus">${style.illustrationSvg}</div>
                <div class="serve-guide-body">
                  <div class="serve-guide-head">
                    <strong style="color:${style.accentHex};font-size:15px;">${this.escapeHtml(style.name)}</strong>
                    <span class="serve-guide-sub">${this.escapeHtml(style.subtitle)}</span>
                  </div>
                  <p class="serve-guide-desc">${this.escapeHtml(style.description)}</p>
                  <div class="serve-guide-tip">💡 <em>Dica opcional:</em> ${this.escapeHtml(style.tip)}</div>
                  <div class="serve-guide-card-actions">
                    <button type="button" class="pill-btn ${isSel ? 'active' : ''}" data-guide-select="${style.id}" style="padding:5px 10px;font-size:11px;flex:none;">
                      ${isSel ? '✓ Dica ativa no Treino de Saque (Desativar)' : '📌 Mostrar dica discreta no Saque'}
                    </button>
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;

    let trOverlay = host.firstElementChild as HTMLElement | null;
    if (!trOverlay || !trOverlay.classList.contains('training-overlay')) {
      host.innerHTML = '';
      trOverlay = document.createElement('div');
      trOverlay.className = 'screen-overlay training-overlay';
      host.appendChild(trOverlay);
    }
    let trCard = trOverlay.firstElementChild as HTMLElement | null;
    const prevTrScroll = trCard?.scrollTop ?? 0;
    if (!trCard || !trCard.classList.contains('card')) {
      trOverlay.innerHTML = '';
      trCard = document.createElement('div');
      trCard.className = 'card card-lobby';
      trOverlay.appendChild(trCard);
    }
    trCard.innerHTML = `
          <div class="lobby-header">
            <div>
              <div class="brand-badge">🎯 Área Exclusiva • Sem Pontuação</div>
              <h2 class="title-lg" style="margin-bottom:0;">Menu de Treinamento</h2>
            </div>
            <span class="status-pill"><span class="status-dot connecting"></span> Pausado</span>
          </div>

          <div class="pill-group" style="margin-bottom:14px;">
            <button type="button" class="pill-btn ${tab === 'activities' ? 'active' : ''}" id="tr-tab-act">📋 Atividades & Sessão</button>
            <button type="button" class="pill-btn ${tab === 'settings' ? 'active' : ''}" id="tr-tab-cfg">⚙️ Configurações</button>
            <button type="button" class="pill-btn ${tab === 'serve_guide' ? 'active' : ''}" id="tr-tab-guide">📖 Guia de Saques</button>
          </div>

          ${tab === 'activities' ? activitiesHtml : tab === 'settings' ? settingsHtml : serveGuideHtml}

          <div class="btn-row" style="margin-top:14px;">
            <button type="button" class="btn btn-ghost" id="tr-m-quit">🚪 Voltar ao Menu Principal</button>
            <button type="button" class="btn btn-primary" style="flex:1;" id="tr-m-resume">▶ Continuar Treino</button>
          </div>
    `;
    if (prevTrScroll > 0) trCard.scrollTop = prevTrScroll;

    const closeAndResume = () => {
      this.trainingMenuTab = null;
      this.renderTrainingModal();
      this.actions.onTrainingSetMenuOpen(false);
    };

    document.getElementById('tr-tab-act')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.trainingMenuTab = 'activities';
      this.renderTrainingModal();
    });
    document.getElementById('tr-tab-cfg')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.trainingMenuTab = 'settings';
      this.renderTrainingModal();
    });
    document.getElementById('tr-tab-guide')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.trainingMenuTab = 'serve_guide';
      this.renderTrainingModal();
    });
    document.getElementById('tr-m-resume')?.addEventListener('click', () => {
      this.actions.onUiClick();
      closeAndResume();
    });
    document.getElementById('tr-m-quit')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.trainingMenuTab = null;
      this.actions.onQuitToMenu();
    });

    if (tab === 'serve_guide') {
      host.querySelectorAll<HTMLButtonElement>('[data-guide-select]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.actions.onUiClick();
          const styleId = btn.dataset.guideSelect as ServeGuideStyleId;
          this.selectedServeGuideStyle =
            this.selectedServeGuideStyle === styleId ? null : styleId;
          this.refreshTrainingTopBar();
          this.renderTrainingModal();
        });
      });
    } else if (tab === 'activities') {
      host.querySelectorAll<HTMLButtonElement>('[data-tr-act]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.actions.onUiClick();
          const act = btn.dataset.trAct as TrainingActivity;
          this.actions.onTrainingSetActivity(act);
          closeAndResume();
        });
      });
      document.getElementById('tr-m-restart-serve')?.addEventListener('click', () => {
        this.actions.onUiClick();
        this.actions.onTrainingRestartServe();
        closeAndResume();
      });
      document.getElementById('tr-m-restart-drill')?.addEventListener('click', () => {
        this.actions.onUiClick();
        this.actions.onTrainingRestartDrill();
        closeAndResume();
      });
      document.getElementById('tr-m-free')?.addEventListener('click', () => {
        this.actions.onUiClick();
        this.actions.onTrainingEnterFree();
        closeAndResume();
      });
      document.getElementById('tr-m-reset-all')?.addEventListener('click', () => {
        this.actions.onUiClick();
        this.actions.onTrainingResetAll();
        closeAndResume();
      });
    } else {
      host.querySelectorAll<HTMLButtonElement>('[data-tr-cfg-act]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.actions.onUiClick();
          const act = btn.dataset.trCfgAct as TrainingActivity;
          this.actions.onTrainingSetActivity(act);
        });
      });

      const bindRange = (
        inputId: string,
        labelId: string,
        key: keyof TrainingConfig,
        fmt: (v: number) => string
      ) => {
        const el = document.getElementById(inputId) as HTMLInputElement | null;
        if (!el) return;
        el.addEventListener('input', () => {
          const val = Number(el.value);
          const lbl = document.getElementById(labelId);
          if (lbl) lbl.textContent = fmt(val);
          this.trainingConfig = { ...this.trainingConfig, [key]: val };
          this.actions.onTrainingUpdateConfig({ [key]: val }, false);
        });
      };

      bindRange('tri-px', 'trv-px', 'playerStartX', (v) => `${v.toFixed(1)}m`);
      bindRange('tri-pz', 'trv-pz', 'playerStartZ', (v) => `${v.toFixed(1)}m`);
      bindRange('tri-bx', 'trv-bx', 'ballStartX', (v) => `${v.toFixed(1)}m`);
      bindRange('tri-by', 'trv-by', 'ballStartY', (v) => `${v.toFixed(1)}m`);
      bindRange('tri-bz', 'trv-bz', 'ballStartZ', (v) => `${v.toFixed(1)}m`);
      bindRange('tri-th', 'trv-th', 'tossHeight', (v) => {
        const p = Math.round(v * 100);
        return `${p}% ${p >= 95 ? '(MÁXIMA!)' : ''}`;
      });
      bindRange('tri-td', 'trv-td', 'tossDirectionX', (v) => `${v >= 0 ? '+' : ''}${v.toFixed(2)}`);
      bindRange('tri-tx', 'trv-tx', 'tossTargetX', (v) => `${v.toFixed(1)}m`);
      bindRange('tri-tz', 'trv-tz', 'tossTargetZ', (v) => `${v.toFixed(1)}m`);
      bindRange('tri-sp', 'trv-sp', 'servePower', (v) => `${Math.round(v * 100)}%`);

      document.getElementById('tr-cfg-defaults')?.addEventListener('click', () => {
        this.actions.onUiClick();
        const def = getDefaultTrainingConfig(this.trainingConfig.activity);
        this.actions.onTrainingUpdateConfig(def, true);
      });
      document.getElementById('tr-cfg-apply-restart')?.addEventListener('click', () => {
        this.actions.onUiClick();
        this.actions.onTrainingUpdateConfig({ ...this.trainingConfig }, true);
        closeAndResume();
      });
    }
  }

  private renderCustomize(): void {
    const app = this.draftAppearance;
    const tab = this.customizeTab;

    const hairStyles: Array<{ id: HairStyle; label: string }> = [
      { id: 'short', label: 'Curto' },
      { id: 'medium', label: 'Médio' },
      { id: 'long', label: 'Comprido' },
      { id: 'spiky', label: 'Espetado' },
      { id: 'buzz', label: 'Raspado' },
      { id: 'wavy', label: 'Ondulado' },
      { id: 'curly', label: 'Cacheado' },
    ];
    const browStyles: Array<{ id: EyebrowStyle; label: string }> = [
      { id: 'natural', label: 'Natural' },
      { id: 'thick', label: 'Grossa' },
      { id: 'arched', label: 'Arqueada' },
      { id: 'determined', label: 'Determinada' },
    ];
    const topStyles: Array<{ id: TopStyle; label: string }> = [
      { id: 'volleyball_jersey', label: 'Camiseta de Vôlei' },
      { id: 'tank_top', label: 'Regata' },
      { id: 'short_sleeve', label: 'Manga Curta' },
      { id: 'sport_shirt', label: 'Camisa Esportiva' },
    ];
    const bottomStyles: Array<{ id: BottomStyle; label: string }> = [
      { id: 'volleyball_shorts', label: 'Shorts de Vôlei' },
      { id: 'sport_shorts', label: 'Shorts Esportivo' },
      { id: 'striped_shorts', label: 'Shorts c/ Faixa' },
    ];
    const shoeStyles: Array<{ id: ShoeStyle; label: string }> = [
      { id: 'sneaker', label: 'Tênis' },
      { id: 'flip_flop', label: 'Chinelo' },
      { id: 'barefoot', label: 'Descalço' },
    ];
    const headAccs: Array<{ id: HeadAccessory; label: string }> = [
      { id: 'none', label: 'Nenhum' },
      { id: 'headband', label: 'Faixa' },
      { id: 'cap', label: 'Boné' },
      { id: 'visor', label: 'Viseira' },
    ];
    const wristStyles: Array<{ id: WristbandStyle; label: string }> = [
      { id: 'none', label: 'Nenhuma' },
      { id: 'both', label: 'Ambas' },
      { id: 'right', label: 'Direita' },
    ];
    const sockStyles: Array<{ id: SockStyle; label: string }> = [
      { id: 'none', label: 'Sem Meia' },
      { id: 'short', label: 'Curtas' },
      { id: 'long', label: 'Compridas' },
    ];

    const renderSwatches = (
      field: keyof CharacterAppearance,
      presets: Array<{ label: string; hex: string }>,
      currentHex: string,
      allowCustom = true
    ) => `
      <div class="swatch-row">
        ${presets
          .map(
            (p) =>
              `<button type="button" class="color-swatch ${currentHex.toLowerCase() === p.hex.toLowerCase() ? 'active' : ''}" data-cfield="${field}" data-chex="${p.hex}" title="${p.label}" style="background:${p.hex};"></button>`
          )
          .join('')}
        ${
          allowCustom
            ? `<label class="custom-color-btn" title="Cor personalizada">
                 <span>+</span>
                 <input type="color" data-ccustom="${field}" value="${currentHex}" />
               </label>`
            : ''
        }
      </div>
    `;

    let tabBody = '';
    if (tab === 'appearance') {
      tabBody = `
        <div class="field-group">
          <div class="field-label">Tom de Pele (Corpo Inteiro)</div>
          ${renderSwatches('skinColor', SKIN_TONE_PRESETS, app.skinColor, true)}
        </div>
        <div class="field-group">
          <div class="field-label">Cor dos Olhos</div>
          ${renderSwatches('eyeColor', EYE_COLOR_PRESETS, app.eyeColor, true)}
        </div>
        <div class="field-group">
          <div class="field-label">Estilo das Sobrancelhas</div>
          <div class="pill-group">
            ${browStyles
              .map(
                (b) =>
                  `<button type="button" class="pill-btn ${app.eyebrowStyle === b.id ? 'active' : ''}" data-copt="eyebrowStyle" data-cval="${b.id}">${b.label}</button>`
              )
              .join('')}
          </div>
        </div>
      `;
    } else if (tab === 'hair') {
      tabBody = `
        <div class="field-group">
          <div class="field-label">Estilo do Cabelo (7 modelos)</div>
          <div class="pill-group">
            ${hairStyles
              .map(
                (h) =>
                  `<button type="button" class="pill-btn ${app.hairStyle === h.id ? 'active' : ''}" data-copt="hairStyle" data-cval="${h.id}">${h.label}</button>`
              )
              .join('')}
          </div>
        </div>
        <div class="field-group">
          <div class="field-label">Cor do Cabelo (ou Personalizada)</div>
          ${renderSwatches('hairColor', HAIR_COLOR_PRESETS, app.hairColor, true)}
        </div>
      `;
    } else if (tab === 'clothes') {
      tabBody = `
        <div class="field-group">
          <div class="field-label">Parte Superior</div>
          <div class="pill-group">
            ${topStyles
              .map(
                (t) =>
                  `<button type="button" class="pill-btn ${app.topStyle === t.id ? 'active' : ''}" data-copt="topStyle" data-cval="${t.id}">${t.label}</button>`
              )
              .join('')}
          </div>
        </div>
        <div class="field-group">
          <div class="field-label">Parte Inferior</div>
          <div class="pill-group">
            ${bottomStyles
              .map(
                (b) =>
                  `<button type="button" class="pill-btn ${app.bottomStyle === b.id ? 'active' : ''}" data-copt="bottomStyle" data-cval="${b.id}">${b.label}</button>`
              )
              .join('')}
          </div>
        </div>
        <div class="field-group">
          <div class="field-label">Calçados</div>
          <div class="pill-group">
            ${shoeStyles
              .map(
                (s) =>
                  `<button type="button" class="pill-btn ${app.shoeStyle === s.id ? 'active' : ''}" data-copt="shoeStyle" data-cval="${s.id}">${s.label}</button>`
              )
              .join('')}
          </div>
        </div>
        <div class="field-group">
          <div class="field-label"><span>Número da Camisa</span><strong id="cust-num-val">#${app.jerseyNumber}</strong></div>
          <div class="number-picker-row">
            <button type="button" class="btn btn-secondary" id="cust-num-dec" style="width:46px;padding:8px;">−</button>
            <input type="range" id="cust-num-range" class="range-input" min="1" max="99" step="1" value="${app.jerseyNumber}" />
            <button type="button" class="btn btn-secondary" id="cust-num-inc" style="width:46px;padding:8px;">+</button>
          </div>
        </div>
      `;
    } else if (tab === 'colors') {
      tabBody = `
        <div class="field-group">
          <div class="field-label">Cor da Camisa</div>
          ${renderSwatches('topColor', CLOTHING_COLOR_PRESETS, app.topColor, true)}
        </div>
        <div class="field-group">
          <div class="field-label">Cor do Detalhe / Faixa</div>
          ${renderSwatches('topAccentColor', CLOTHING_COLOR_PRESETS, app.topAccentColor, true)}
        </div>
        <div class="field-group">
          <div class="field-label">Cor dos Shorts</div>
          ${renderSwatches('bottomColor', CLOTHING_COLOR_PRESETS, app.bottomColor, true)}
        </div>
        <div class="field-group">
          <div class="field-label">Cor do Calçado (Tênis / Chinelo)</div>
          ${renderSwatches('shoeColor', CLOTHING_COLOR_PRESETS, app.shoeColor, true)}
        </div>
        <div class="field-group">
          <div class="field-label">Cor dos Acessórios (Cabeça / Munhequeiras)</div>
          ${renderSwatches('accessoryColor', CLOTHING_COLOR_PRESETS, app.accessoryColor, true)}
        </div>
      `;
    } else {
      tabBody = `
        <div class="field-group">
          <div class="field-label">Acessório de Cabeça</div>
          <div class="pill-group">
            ${headAccs
              .map(
                (a) =>
                  `<button type="button" class="pill-btn ${app.headAccessory === a.id ? 'active' : ''}" data-copt="headAccessory" data-cval="${a.id}">${a.label}</button>`
              )
              .join('')}
          </div>
        </div>
        <div class="field-group">
          <div class="field-label">Munhequeiras</div>
          <div class="pill-group">
            ${wristStyles
              .map(
                (w) =>
                  `<button type="button" class="pill-btn ${app.wristbands === w.id ? 'active' : ''}" data-copt="wristbands" data-cval="${w.id}">${w.label}</button>`
              )
              .join('')}
          </div>
        </div>
        <div class="field-group">
          <div class="field-label">Meias</div>
          <div class="pill-group">
            ${sockStyles
              .map(
                (s) =>
                  `<button type="button" class="pill-btn ${app.socks === s.id ? 'active' : ''}" data-copt="socks" data-cval="${s.id}">${s.label}</button>`
              )
              .join('')}
          </div>
        </div>
        <div class="field-group">
          <div class="field-label">Cor dos Acessórios</div>
          ${renderSwatches('accessoryColor', CLOTHING_COLOR_PRESETS, app.accessoryColor, true)}
        </div>
      `;
    }

    const tabs: Array<{ id: CustomizeTab; icon: string; label: string }> = [
      { id: 'appearance', icon: '👤', label: 'Aparência' },
      { id: 'hair', icon: '💇', label: 'Cabelo' },
      { id: 'clothes', icon: '👕', label: 'Roupas' },
      { id: 'colors', icon: '🎨', label: 'Cores' },
      { id: 'accessories', icon: '🧢', label: 'Acessórios' },
    ];

    const layerDefs: Array<{ id: CharacterLayer; icon: string; label: string }> = [
      { id: 'body', icon: '🧍', label: 'Corpo' },
      { id: 'face', icon: '👀', label: 'Rosto' },
      { id: 'hair', icon: '💇', label: 'Cabelo' },
      { id: 'top', icon: '👕', label: 'Camisa' },
      { id: 'bottom', icon: '🩳', label: 'Shorts' },
      { id: 'shoes', icon: '👟', label: 'Calçados' },
      { id: 'accessories', icon: '🧢', label: 'Acessórios' },
    ];
    const hasHiddenLayer = CHARACTER_LAYERS.some((l) => !this.customizerLayers[l]);

    this.root.innerHTML = `
      <div class="customizer-layout">
        <div class="customizer-stage" id="cust-drag-stage" title="Arraste para girar o personagem 360°">
          <div class="customizer-stage-top">
            <div class="customizer-stage-hint">🖱️ Arraste para girar 360°</div>
            <div class="customizer-layers-bar" title="Ative ou oculte cada camada da estrutura do personagem">
              <span class="customizer-layers-label">Camadas</span>
              ${layerDefs
                .map(
                  (l) =>
                    `<button type="button" class="layer-pill ${this.customizerLayers[l.id] ? 'active' : 'hidden-layer'}" data-clayer="${l.id}">${l.icon} ${l.label}</button>`
                )
                .join('')}
              ${
                hasHiddenLayer
                  ? '<button type="button" class="layer-pill layer-reset-btn" id="cust-layers-all">👁️ Todas</button>'
                  : ''
              }
            </div>
          </div>
          <div class="customizer-stage-controls">
            <button type="button" class="hud-pill-btn" id="cust-rot-left">⟲ Girar</button>
            <button type="button" class="hud-pill-btn" id="cust-rot-front">Frente</button>
            <button type="button" class="hud-pill-btn" id="cust-rot-back">Costas</button>
            <button type="button" class="hud-pill-btn" id="cust-rot-right">Girar ⟳</button>
            <button type="button" class="hud-pill-btn tr-btn-accent" id="cust-zoom-toggle">
              ${this.customizerFocus === 'head' ? '🔍 Corpo Inteiro' : '🔍 Zoom Rosto'}
            </button>
          </div>
        </div>

        <div class="card customizer-panel">
          <div class="lobby-header" style="margin-bottom:10px;">
            <div>
              <div class="brand-badge">🎨 Estúdio de Personagem</div>
              <h2 class="title-lg" style="margin-bottom:0;">Personalizar Personagem</h2>
            </div>
            ${this.customizerSavedNotice ? '<span class="badge-ready">✓ Salvo!</span>' : ''}
          </div>

          <div class="customizer-tabs">
            ${tabs
              .map(
                (t) =>
                  `<button type="button" class="pill-btn ${tab === t.id ? 'active' : ''}" data-ctab="${t.id}" style="min-width:0;padding:7px 8px;font-size:12px;">${t.icon} ${t.label}</button>`
              )
              .join('')}
          </div>

          <div class="customizer-body">${tabBody}</div>

          <div class="customizer-footer">
            <div class="btn-row" style="margin-top:0;">
              <button type="button" class="btn btn-secondary" id="cust-random">🎲 Aleatório</button>
              <button type="button" class="btn btn-secondary" id="cust-default">↺ Padrão</button>
            </div>
            <div class="btn-row" style="margin-top:8px;">
              <button type="button" class="btn btn-ghost" id="cust-back">← Voltar ao Menu</button>
              <button type="button" class="btn btn-primary" style="flex:1;" id="cust-save">💾 Salvar Alterações</button>
            </div>
          </div>
        </div>
      </div>
    `;

    const applyDraft = (patch: Partial<CharacterAppearance>, reRender = true) => {
      this.draftAppearance = { ...this.draftAppearance, ...patch };
      this.customizerSavedNotice = false;
      this.actions.onPreviewAppearance(this.draftAppearance);
      if (reRender) this.renderCustomize();
    };

    // Drag 360 rotation on the left stage viewport
    const stageEl = document.getElementById('cust-drag-stage');
    if (stageEl) {
      let dragging = false;
      let lastX = 0;
      stageEl.addEventListener('pointerdown', (e) => {
        if ((e.target as HTMLElement).closest('button')) return;
        dragging = true;
        lastX = e.clientX;
        stageEl.setPointerCapture(e.pointerId);
      });
      stageEl.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        const dx = e.clientX - lastX;
        lastX = e.clientX;
        this.customizerYaw += dx * 0.012;
      });
      const endDrag = () => {
        dragging = false;
      };
      stageEl.addEventListener('pointerup', endDrag);
      stageEl.addEventListener('pointercancel', endDrag);
    }

    document.getElementById('cust-rot-left')?.addEventListener('click', () => {
      this.customizerYaw -= Math.PI / 4;
    });
    document.getElementById('cust-rot-right')?.addEventListener('click', () => {
      this.customizerYaw += Math.PI / 4;
    });
    document.getElementById('cust-rot-front')?.addEventListener('click', () => {
      this.customizerYaw = 0.2;
    });
    document.getElementById('cust-rot-back')?.addEventListener('click', () => {
      this.customizerYaw = Math.PI + 0.15;
    });
    document.getElementById('cust-zoom-toggle')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.customizerFocus = this.customizerFocus === 'head' ? 'full' : 'head';
      this.renderCustomize();
    });

    // Character structure layer toggles
    this.root.querySelectorAll<HTMLButtonElement>('[data-clayer]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.actions.onUiClick();
        const layer = btn.dataset.clayer as CharacterLayer;
        this.customizerLayers[layer] = !this.customizerLayers[layer];
        this.actions.onSetCustomizerLayers({ ...this.customizerLayers });
        this.renderCustomize();
      });
    });
    document.getElementById('cust-layers-all')?.addEventListener('click', () => {
      this.actions.onUiClick();
      for (const layer of CHARACTER_LAYERS) this.customizerLayers[layer] = true;
      this.actions.onSetCustomizerLayers({ ...this.customizerLayers });
      this.renderCustomize();
    });

    // Category tabs (auto-adjust camera zoom intuitively!)
    this.root.querySelectorAll<HTMLButtonElement>('[data-ctab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.actions.onUiClick();
        const nextTab = btn.dataset.ctab as CustomizeTab;
        this.customizeTab = nextTab;
        this.customizerFocus = nextTab === 'appearance' || nextTab === 'hair' ? 'head' : 'full';
        this.renderCustomize();
      });
    });

    // Option pills (hair, eyebrows, tops, bottoms, shoes, accessories)
    this.root.querySelectorAll<HTMLButtonElement>('[data-copt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.actions.onUiClick();
        const key = btn.dataset.copt as keyof CharacterAppearance;
        const val = btn.dataset.cval!;
        applyDraft({ [key]: val } as Partial<CharacterAppearance>, true);
      });
    });

    // Color swatches
    this.root.querySelectorAll<HTMLButtonElement>('[data-cfield]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.actions.onUiClick();
        const key = btn.dataset.cfield as keyof CharacterAppearance;
        const hex = btn.dataset.chex!;
        applyDraft({ [key]: hex } as Partial<CharacterAppearance>, true);
      });
    });

    // Custom HTML5 color pickers (live real-time updates without rebuilding DOM while dragging!)
    this.root.querySelectorAll<HTMLInputElement>('[data-ccustom]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const key = inp.dataset.ccustom as keyof CharacterAppearance;
        applyDraft({ [key]: inp.value } as Partial<CharacterAppearance>, false);
      });
      inp.addEventListener('change', () => {
        this.renderCustomize();
      });
    });

    // Jersey number controls
    const numRange = document.getElementById('cust-num-range') as HTMLInputElement | null;
    const setJerseyNum = (n: number, reRender: boolean) => {
      const clamped = Math.max(1, Math.min(99, Math.round(n)));
      const lbl = document.getElementById('cust-num-val');
      if (lbl) lbl.textContent = `#${clamped}`;
      applyDraft({ jerseyNumber: clamped }, reRender);
    };
    numRange?.addEventListener('input', () => setJerseyNum(Number(numRange.value), false));
    document.getElementById('cust-num-dec')?.addEventListener('click', () => {
      this.actions.onUiClick();
      setJerseyNum(this.draftAppearance.jerseyNumber - 1, true);
    });
    document.getElementById('cust-num-inc')?.addEventListener('click', () => {
      this.actions.onUiClick();
      setJerseyNum(this.draftAppearance.jerseyNumber + 1, true);
    });

    // Randomize, Default, Save, Back
    document.getElementById('cust-random')?.addEventListener('click', () => {
      this.actions.onUiClick();
      applyDraft(createRandomAppearance(), true);
    });
    document.getElementById('cust-default')?.addEventListener('click', () => {
      this.actions.onUiClick();
      applyDraft({ ...DEFAULT_APPEARANCE }, true);
    });
    document.getElementById('cust-save')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.savedAppearance = { ...this.draftAppearance };
      this.customizerSavedNotice = true;
      this.actions.onSaveAppearance(this.savedAppearance);
      this.renderCustomize();
    });
    document.getElementById('cust-back')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.draftAppearance = { ...this.savedAppearance };
      for (const layer of CHARACTER_LAYERS) this.customizerLayers[layer] = true;
      this.actions.onCancelAppearance();
      this.setScreen('menu');
    });
  }

  private escapeHtml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
}
