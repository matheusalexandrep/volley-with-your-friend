import './ui/styles.css';

import { SoundEngine } from './audio/SoundEngine';
import { GameLoop } from './core/GameLoop';
import {
  OfflineSession,
  OnlineSession,
  P2PHostSession,
  type GameSession,
  type NetDebugStats,
} from './core/GameSession';
import { TrainingSession } from './core/TrainingSession';
import {
  loadAppearance,
  loadOrCreateClientId,
  loadPlayerName,
  loadSettings,
  saveAppearance,
  savePlayerName,
  saveSettings,
} from './core/Storage';
import { GAME_CONFIG } from './game/config';
import type {
  CharacterAppearance,
  MatchConfig,
  MatchState,
  TrainingActivity,
  UserSettings,
} from './game/types';
import { HumanInput } from './input/HumanInput';
import { NetClient } from './net/NetClient';
import { P2PMesh } from './net/P2PMesh';
import { syncProfileToCloud } from './net/ProfileSync';
import type { RoomStatePayload } from './net/protocol';
import { resolveNetMode, SalaClient, type NetMode } from './net/SalaClient';
import { SceneRenderer } from './render/SceneRenderer';
import { UIManager } from './ui/UIManager';

declare global {
  interface Window {
    __VOLLEY_GAME__?: {
      ready: boolean;
      getScreen: () => string;
      getFps: () => number;
      isDebugVisible: () => boolean;
      isSlowMo: () => boolean;
      getMatchState: () => MatchState | null;
      getNetStats: () => NetDebugStats | null;
      restartRally: () => void;
      toggleDebug: () => void;
      toggleSlowMo: () => void;
    };
  }
}

class VolleyApp {
  private readonly renderer: SceneRenderer;
  private readonly humanInput: HumanInput;
  private readonly sound = new SoundEngine();
  private readonly ui: UIManager;
  private readonly loop: GameLoop;
  private readonly netMode: NetMode;
  private readonly salaClient: SalaClient;
  private readonly netClient: NetClient;
  private readonly p2pMesh: P2PMesh;
  private readonly clientId: string;

  private session: GameSession | null = null;
  private onlineSession: OnlineSession | null = null;
  private p2pHostSession: P2PHostSession | null = null;
  private isP2PActive = false;
  private currentRoomState: RoomStatePayload | null = null;
  private p2pRematchVotes = new Set<string>();
  private trainingSession: TrainingSession | null = null;
  private lastOfflineConfig: MatchConfig | null = null;
  private settings: UserSettings;
  private appearance: CharacterAppearance;
  private debugVisible = false;

  constructor() {
    const canvasContainer = document.getElementById('canvas-container')!;
    const uiRoot = document.getElementById('ui-root')!;

    this.settings = loadSettings();
    this.appearance = loadAppearance();
    const savedName = loadPlayerName();
    const clientId = loadOrCreateClientId();
    this.clientId = clientId;

    this.renderer = new SceneRenderer(canvasContainer, undefined, this.settings.quality);
    this.renderer.applyQuality(this.settings.quality);
    this.renderer.setLocalAppearance(this.appearance);

    this.humanInput = new HumanInput(this.renderer.renderer.domElement);
    this.humanInput.setSensitivity(this.settings.sensitivity);
    this.humanInput.setAimProjector((ndcX, ndcY, sensitivity) => {
      const quick = this.session?.getQuickPhaseState
        ? this.session.getQuickPhaseState()
        : this.session?.getRenderState();
      const localTeam = this.session?.getLocalTeam() ?? 'A';
      const localSide = quick ? quick.teamSides[localTeam] : 1;
      const isServePrep =
        quick?.phase === 'serve_ready' &&
        (!this.trainingSession || this.trainingSession.getConfig().activity === 'serve');
      return this.renderer.projectPointerToCourtAim(
        ndcX,
        ndcY,
        localSide,
        sensitivity,
        isServePrep
      );
    });
    this.sound.setVolume(this.settings.volume);
    this.sound.attachCrowdEventBus(
      this.renderer.getCrowdEventBus(),
      () => this.session?.getLocalTeam() ?? 'A'
    );
    this.netMode = resolveNetMode();

    this.salaClient = new SalaClient(clientId, savedName || 'Jogador', {
      onStatusChange: (status) => {
        if (this.netMode !== 'ws') return;
        this.ui.setConnectionStatus(status);
      },
      onError: (_code, message) => {
        if (this.netMode !== 'ws') return;
        this.ui.setOnlineError(message);
      },
      onRoomState: (room) => {
        if (this.netMode !== 'ws') return;
        this.currentRoomState = room;
        this.ui.setRoomState(room);
        if (room.phase === 'lobby' && this.ui.getScreen() !== 'lobby') {
          this.cleanupSession();
          this.ui.setScreen('lobby');
        }
      },
      onMatchStart: (yourPlayerId, initialState, serverTick) => {
        if (this.netMode !== 'ws') return;
        this.startOnlineMatch(yourPlayerId, initialState, serverTick, false);
      },
      onSnapshot: (tick, lastProcessedSeq, state, receivedAtMs) => {
        if (this.netMode !== 'ws') return;
        this.onlineSession?.onSnapshot(tick, lastProcessedSeq, state, receivedAtMs);
      },
      onEvents: (tick, events) => {
        if (this.netMode !== 'ws') return;
        this.onlineSession?.onEvents(tick, events);
      },
      onMatchEnd: (finalState) => {
        if (this.netMode !== 'ws') return;
        this.onlineSession?.onMatchEnd(finalState);
        this.humanInput.setEnabled(false);
        this.ui.setScreen('end', finalState);
      },
      onPlayerLeft: (_playerId, name) => {
        if (this.netMode !== 'ws') return;
        this.ui.showNetNotice(`🤖 ${name} saiu — Bot assumiu o lugar`);
      },
      onPlayerReconnected: (_playerId, name) => {
        if (this.netMode !== 'ws') return;
        this.ui.showNetNotice(`⚡ ${name} reconectou à sala`);
      },
      onChat: (msg) => {
        if (this.netMode !== 'ws') return;
        this.ui.addChatMessage(msg);
      },
    });

    this.netClient = new NetClient(clientId, savedName || 'Jogador', {
      onStatusChange: (status) => {
        this.ui.setConnectionStatus(status);
      },
      onError: (_code, message) => {
        this.ui.setOnlineError(message);
      },
      onRoomState: (room) => {
        this.currentRoomState = room;
        this.ui.setRoomState(room);
        this.p2pMesh.syncWithRoom(room);
        // Do not tear down an active P2P match when lobby room_state updates arrive
        if (room.phase === 'lobby' && !this.isP2PActive && this.ui.getScreen() !== 'lobby') {
          this.cleanupSession();
          this.ui.setScreen('lobby');
        }
      },
      onRoomsList: (rooms) => {
        this.ui.setPublicRooms(rooms);
      },
      onRtcSignal: (fromClientId, signal) => {
        void this.p2pMesh.handleSignal(fromClientId, signal);
      },
      onMatchStart: (yourPlayerId, initialState, serverTick) => {
        this.startOnlineMatch(yourPlayerId, initialState, serverTick, false);
      },
      onSnapshot: (tick, lastProcessedSeq, state, receivedAtMs) => {
        if (!this.isP2PActive) {
          this.onlineSession?.onSnapshot(tick, lastProcessedSeq, state, receivedAtMs);
        }
      },
      onEvents: (tick, events) => {
        if (!this.isP2PActive) {
          this.onlineSession?.onEvents(tick, events);
        }
      },
      onMatchEnd: (finalState) => {
        if (!this.isP2PActive) {
          this.onlineSession?.onMatchEnd(finalState);
          this.humanInput.setEnabled(false);
          this.ui.setScreen('end', finalState);
        }
      },
      onPlayerLeft: (_playerId, name) => {
        this.ui.showNetNotice(`🤖 ${name} saiu — Bot assumiu o lugar`);
      },
      onPlayerReconnected: (_playerId, name) => {
        this.ui.showNetNotice(`⚡ ${name} reconectou à partida`);
      },
      onChat: (msg) => {
        this.ui.addChatMessage(msg);
      },
    });

    this.p2pMesh = new P2PMesh(clientId, {
      sendSignal: (toClientId, signal) => {
        this.netClient.sendRtcSignal(toClientId, signal);
      },
      onPeerStatesChanged: (states) => {
        this.ui.setP2PPeerStates(states);
      },
      onGuestInputs: (fromClientId, inputs) => {
        this.p2pHostSession?.onGuestInputs(fromClientId, inputs);
      },
      onGuestDisconnected: (guestClientId) => {
        this.p2pHostSession?.onGuestDisconnected(guestClientId);
        this.ui.showNetNotice('🤖 Jogador desconectou do P2P — Bot assumiu o lugar');
      },
      onGuestRematchVote: (fromClientId) => {
        this.handleP2PRematchVote(fromClientId);
      },
      onHostMatchStart: (yourPlayerId, initialState, serverTick) => {
        this.startOnlineMatch(yourPlayerId, initialState, serverTick, true);
      },
      onHostSnapshot: (tick, lastProcessedSeq, state, receivedAtMs) => {
        if (this.isP2PActive) {
          this.onlineSession?.onSnapshot(tick, lastProcessedSeq, state, receivedAtMs);
        }
      },
      onHostEvents: (tick, events) => {
        if (this.isP2PActive) {
          this.onlineSession?.onEvents(tick, events);
        }
      },
      onHostMatchEnd: (finalState) => {
        if (this.isP2PActive) {
          this.p2pRematchVotes.clear();
          this.ui.setP2PRematchVotes([]);
          this.onlineSession?.onMatchEnd(finalState);
          this.humanInput.setEnabled(false);
          this.ui.setScreen('end', finalState);
        }
      },
      onHostRematchStatus: (votes) => {
        this.ui.setP2PRematchVotes(votes);
      },
      onHostReturnLobby: () => {
        if (this.isP2PActive) {
          this.cleanupSession();
          this.ui.setScreen(this.currentRoomState ? 'lobby' : 'online_menu');
        }
      },
      onHostDisconnected: () => {
        if (this.isP2PActive) {
          this.cleanupSession();
          this.ui.setOnlineError('O host encerrou a conexão P2P.');
          this.ui.setScreen(this.currentRoomState ? 'lobby' : 'online_menu');
        }
      },
    });

    this.ui = new UIManager(uiRoot, savedName, clientId, this.settings, this.appearance, {
      onSavePlayerName: (name) => {
        savePlayerName(name);
        this.netClient.setPlayerName(name);
        this.salaClient.setPlayerName(name);
        void syncProfileToCloud(clientId, name, this.appearance);
      },
      onStartMatch: (config) => this.startOfflineMatch(config),
      onRematch: () => {
        if (this.lastOfflineConfig) this.startOfflineMatch(this.lastOfflineConfig);
      },
      onUpdateSettings: (newSettings) => {
        this.settings = newSettings;
        saveSettings(newSettings);
        this.renderer.applyQuality(newSettings.quality);
        this.humanInput.setSensitivity(newSettings.sensitivity);
        this.sound.setVolume(newSettings.volume);
        this.session?.setSpikeSlowMoEnabled?.(newSettings.spikeSlowMo);
      },
      onResumeMatch: () => this.resumeMatch(),
      onPauseMatch: () => this.pauseMatch(),
      onQuitToMenu: () => this.quitToMenu(),
      onRestartRally: () => this.restartRally(),
      onToggleSlowMo: () => this.toggleSlowMo(),
      onToggleDebug: () => this.toggleDebug(),
      onToggleGhost: () => {
        const next = !this.renderer.debugOverlay.isShowGhost();
        this.renderer.debugOverlay.setShowGhost(next);
        this.ui.setShowGhost(next);
      },
      onSetNetSim: (sim) => {
        this.netClient.setNetSim(sim);
        this.salaClient.setNetSim(sim);
        this.p2pMesh.setNetSim(sim);
      },
      onUiClick: () => {
        this.sound.unlock();
        this.sound.playUiClick();
      },
      // Online callbacks (routed by VITE_NET_MODE=ws|webrtc; WebRTC remains intact as fallback!)
      onEnterOnlineMenu: () => {
        if (this.netMode === 'webrtc') {
          this.netClient.connect();
        }
        this.ui.setScreen('online_menu');
      },
      onLeaveOnlineMenu: () => {
        this.p2pMesh.reset();
        this.currentRoomState = null;
        this.salaClient.disconnect();
        this.netClient.disconnect();
        this.ui.setRoomState(null);
        this.ui.setScreen('menu');
      },
      onCreateRoom: (cfg) => {
        if (this.netMode === 'ws') this.salaClient.createRoom(cfg);
        else this.netClient.createRoom(cfg);
      },
      onJoinRoom: (code) => {
        if (this.netMode === 'ws') this.salaClient.joinRoom(code);
        else this.netClient.joinRoom(code);
      },
      onQuickMatch: () => {
        if (this.netMode === 'ws') this.salaClient.quickMatch();
        else this.netClient.quickMatch();
      },
      onRefreshRooms: () => {
        if (this.netMode === 'webrtc') this.netClient.listRooms();
      },
      onLeaveRoom: () => {
        if (this.netMode === 'ws') {
          this.currentRoomState = null;
          this.salaClient.leaveRoom();
          this.cleanupSession();
          this.ui.setRoomState(null);
          this.ui.setScreen('online_menu');
          return;
        }
        if (this.p2pHostSession) {
          this.p2pMesh.broadcastToGuests({ t: 'p2p_return_lobby' }, 'reliable');
        }
        this.p2pMesh.reset();
        this.currentRoomState = null;
        this.netClient.leaveRoom();
        this.cleanupSession();
        this.ui.setRoomState(null);
        this.ui.setScreen('online_menu');
      },
      onChooseSlot: (team, slotIndex) => {
        if (this.netMode === 'ws') this.salaClient.chooseSlot(team, slotIndex);
        else this.netClient.chooseSlot(team, slotIndex);
      },
      onSetReady: (ready) => {
        if (this.netMode === 'ws') this.salaClient.setReady(ready);
        else this.netClient.setReady(ready);
      },
      onUpdateRoomConfig: (cfg) => {
        if (this.netMode === 'ws') this.salaClient.updateRoomConfig(cfg);
        else this.netClient.updateRoomConfig(cfg);
      },
      onStartOnlineMatch: () => {
        if (this.netMode === 'ws') {
          this.salaClient.startMatch();
          return;
        }
        if (this.currentRoomState && this.p2pMesh.canStartP2PMatch(this.currentRoomState)) {
          this.startP2PHostMatch(this.currentRoomState);
        } else {
          // Automatic fallback to Cloudflare authoritative server if strict NAT blocked WebRTC
          this.netClient.startMatch();
        }
      },
      onSendChat: (text) => {
        if (this.netMode === 'ws') this.salaClient.sendChat(text);
        else this.netClient.sendChat(text);
      },
      onRequestRematch: () => {
        if (this.netMode === 'ws') {
          this.salaClient.requestRematch();
          return;
        }
        if (this.isP2PActive) {
          if (this.currentRoomState && this.currentRoomState.hostId === this.clientId) {
            this.handleP2PRematchVote(this.clientId);
          } else {
            this.p2pMesh.sendToHost({ t: 'p2p_rematch_vote' }, 'reliable');
          }
        } else {
          this.netClient.requestRematch();
        }
      },
      // Training Mode callbacks (instant in-place resets without reloading 3D scene!)
      onStartTraining: (activity) => this.startTrainingMode(activity),
      onTrainingSetActivity: (activity) => {
        if (!this.trainingSession) return;
        const evs = this.trainingSession.setActivity(activity);
        this.sound.handleEvents(evs, 'A');
        this.syncTrainingUI();
      },
      onTrainingUpdateConfig: (partial, restartNow) => {
        if (!this.trainingSession) return;
        const evs = this.trainingSession.updateConfig(partial, restartNow);
        this.sound.handleEvents(evs, 'A');
        this.syncTrainingUI();
      },
      onTrainingRestartServe: () => this.restartTrainingServe(),
      onTrainingRestartDrill: () => this.restartTrainingDrill(),
      onTrainingEnterFree: () => {
        if (!this.trainingSession) return;
        const evs = this.trainingSession.enterFreeMove();
        this.sound.handleEvents(evs, 'A');
        this.syncTrainingUI();
      },
      onTrainingResetAll: () => {
        if (!this.trainingSession) return;
        const evs = this.trainingSession.resetTraining();
        this.sound.handleEvents(evs, 'A');
        this.syncTrainingUI();
      },
      onTrainingToggleBall: () => {
        if (!this.trainingSession) return;
        this.trainingSession.toggleHoldBall();
        this.syncTrainingUI();
      },
      onTrainingLaunchConfiguredToss: () => {
        if (!this.trainingSession) return;
        this.trainingSession.launchConfiguredToss();
        this.syncTrainingUI();
      },
      onTrainingSetMenuOpen: (open) => {
        if (!this.trainingSession) return;
        this.loop.setPaused(open);
        this.humanInput.setEnabled(!open);
      },
      // Character Customization callbacks (instant live 3D preview + localStorage save)
      onPreviewAppearance: (draft) => {
        this.renderer.setLocalAppearance(draft);
      },
      onSaveAppearance: (saved) => {
        this.appearance = { ...saved };
        saveAppearance(this.appearance);
        this.renderer.setLocalAppearance(this.appearance);
        void syncProfileToCloud(clientId, loadPlayerName() || 'Jogador', this.appearance);
      },
      onCancelAppearance: () => {
        this.renderer.resetPreviewLayers();
        this.renderer.setLocalAppearance(this.appearance);
      },
      onSetCustomizerLayers: (layers) => {
        this.renderer.setPreviewLayerVisibility(layers);
      },
    });

    this.ui.setScreen('welcome');

    this.ui.setNetMode(this.netMode);
    this.loop = new GameLoop(
      (simDt, realDt) => this.onFixedTick(simDt, realDt),
      (_alpha, frameDt, timeScale) => this.onRenderFrame(frameDt, timeScale)
    );
    this.loop.start();

    window.addEventListener('keydown', this.onGlobalKeyDown);

    document.getElementById('app')?.setAttribute('data-ready', 'true');
    window.__VOLLEY_GAME__ = {
      ready: true,
      getScreen: () => this.ui.getScreen(),
      getFps: () => this.loop.fps,
      isDebugVisible: () => this.debugVisible,
      isSlowMo: () => this.loop.isSlowMo(),
      getMatchState: () => this.session?.getRenderState() ?? null,
      getNetStats: () => this.session?.getNetDebugStats() ?? null,
      restartRally: () => this.restartRally(),
      toggleDebug: () => this.toggleDebug(),
      toggleSlowMo: () => this.toggleSlowMo(),
    };
  }

  private cleanupSession(): void {
    this.session?.dispose();
    this.session = null;
    this.onlineSession = null;
    this.p2pHostSession = null;
    this.isP2PActive = false;
    this.p2pRematchVotes.clear();
    this.ui.setP2PRematchVotes([]);
    this.trainingSession = null;
    this.loop.setPaused(false);
    this.loop.setSlowMo(false);
    this.loop.resetDynamicTimeScale();
    this.sound.setSlowMoAudio(false);
    this.sound.updateSpikeChargeRiser(false, 0, false);
    this.humanInput.setEnabled(false);
    this.renderer.resetEntities();
  }

  private startTrainingMode(activity: TrainingActivity = 'serve'): void {
    this.sound.unlock();
    this.cleanupSession();
    const training = new TrainingSession(loadPlayerName() || 'Jogador', activity);
    training.setSpikeSlowMoEnabled(this.settings.spikeSlowMo);
    this.session = training;
    this.trainingSession = training;
    this.ui.setMatchContext(false, training.localPlayerId, true);
    this.ui.setTrainingState(training.getConfig(), training.getStatus());
    this.humanInput.setEnabled(true);
    const state = training.getRenderState();
    this.renderer.snapCameraToPlayer(state, training.localPlayerId);
    this.ui.setScreen('playing', state);
    this.sound.handleEvents([{ type: 'whistle' }], 'A');
  }

  private syncTrainingUI(): void {
    if (!this.trainingSession) return;
    this.ui.setTrainingState(this.trainingSession.getConfig(), this.trainingSession.getStatus());
  }

  private restartTrainingServe(): void {
    if (!this.trainingSession) return;
    const evs = this.trainingSession.restartServe();
    this.loop.resetDynamicTimeScale();
    this.sound.setSlowMoAudio(false);
    this.sound.updateSpikeChargeRiser(false, 0, false);
    this.sound.handleEvents(evs, 'A');
    this.syncTrainingUI();
  }

  private restartTrainingDrill(): void {
    if (!this.trainingSession) return;
    const evs = this.trainingSession.restartDrill();
    this.loop.resetDynamicTimeScale();
    this.sound.setSlowMoAudio(false);
    this.sound.updateSpikeChargeRiser(false, 0, false);
    this.sound.handleEvents(evs, 'A');
    this.syncTrainingUI();
  }

  private startOfflineMatch(config: MatchConfig): void {
    this.sound.unlock();
    this.cleanupSession();
    this.lastOfflineConfig = { ...config };
    const offline = new OfflineSession(config);
    offline.setSpikeSlowMoEnabled(this.settings.spikeSlowMo);
    this.session = offline;
    this.ui.setMatchContext(false, offline.localPlayerId, false);
    this.humanInput.setEnabled(true);
    const state = offline.getRenderState();
    this.renderer.snapCameraToPlayer(state, offline.localPlayerId);
    this.ui.setScreen('playing', state);
    this.sound.handleEvents([{ type: 'whistle' }], offline.getLocalTeam());
  }

  private startP2PHostMatch(room: RoomStatePayload): void {
    this.sound.unlock();
    this.cleanupSession();
    this.isP2PActive = true;
    const hostSession = new P2PHostSession(this.p2pMesh, room, this.clientId, (finalState) => {
      this.p2pRematchVotes.clear();
      this.ui.setP2PRematchVotes([]);
      this.humanInput.setEnabled(false);
      this.ui.setScreen('end', finalState);
    });
    hostSession.setSpikeSlowMoEnabled(this.settings.spikeSlowMo);
    this.session = hostSession;
    this.p2pHostSession = hostSession;
    this.ui.setMatchContext(true, hostSession.localPlayerId, false);
    this.humanInput.setEnabled(true);
    const initialState = hostSession.getRenderState();
    this.renderer.snapCameraToPlayer(initialState, hostSession.localPlayerId);
    this.ui.setScreen('playing', initialState);
    this.ui.showNetNotice('⚡ Partida P2P Direta iniciada (Host 0 ms)');
    this.sound.handleEvents([{ type: 'whistle' }], hostSession.getLocalTeam());
  }

  private handleP2PRematchVote(voterClientId: string): void {
    const room = this.currentRoomState;
    if (!room || room.hostId !== this.clientId) return;
    this.p2pRematchVotes.add(voterClientId);
    const votes = Array.from(this.p2pRematchVotes);
    this.ui.setP2PRematchVotes(votes);
    this.p2pMesh.broadcastToGuests({ t: 'p2p_rematch_status', votes }, 'reliable');

    const connectedHumans = room.slots
      .filter(
        (s) =>
          !s.isBot &&
          s.clientId &&
          s.connected &&
          (s.clientId === this.clientId || this.p2pMesh.isPeerConnected(s.clientId))
      )
      .map((s) => s.clientId!);

    if (connectedHumans.length > 0 && connectedHumans.every((id) => this.p2pRematchVotes.has(id))) {
      this.startP2PHostMatch(room);
    }
  }

  private startOnlineMatch(
    yourPlayerId: string,
    initialState: MatchState,
    serverTick: number,
    useP2P = false
  ): void {
    this.sound.unlock();
    this.cleanupSession();
    this.isP2PActive = useP2P;
    const transport = useP2P
      ? this.p2pMesh
      : this.netMode === 'ws'
        ? this.salaClient
        : this.netClient;
    const online = new OnlineSession(transport, yourPlayerId, initialState, serverTick);
    this.session = online;
    this.onlineSession = online;
    this.ui.setMatchContext(true, yourPlayerId, false);
    this.humanInput.setEnabled(true);
    this.renderer.snapCameraToPlayer(initialState, yourPlayerId);
    this.ui.setScreen('playing', initialState);
    if (useP2P) {
      this.ui.showNetNotice('⚡ Conectado direto ao Host via WebRTC P2P');
    } else if (this.netMode === 'ws') {
      this.ui.showNetNotice('⚡ Conectado à Sala Dedicada (Cloudflare DO)');
    }
    this.sound.handleEvents([{ type: 'whistle' }], online.getLocalTeam());
  }

  private pauseMatch(): void {
    if (!this.session) return;
    // Online matches stay live on the authoritative server; offline & training pause cleanly
    if (this.session.mode !== 'online') {
      this.loop.setPaused(true);
    }
    this.humanInput.setEnabled(false);
    this.ui.setScreen('paused', this.session.getRenderState());
  }

  private resumeMatch(): void {
    if (!this.session) return;
    this.loop.setPaused(false);
    this.humanInput.setEnabled(true);
    this.ui.setScreen('playing', this.session.getRenderState());
  }

  private quitToMenu(): void {
    this.cleanupSession();
    this.ui.setScreen('menu');
  }

  private restartRally(): void {
    if (!this.session || this.session.mode === 'online') return;
    if (this.trainingSession) {
      if (this.trainingSession.getConfig().activity === 'serve') {
        this.restartTrainingServe();
      } else {
        this.restartTrainingDrill();
      }
      return;
    }
    const events = this.session.restartRally();
    this.sound.handleEvents(events, this.session.getLocalTeam());
  }

  private toggleSlowMo(): void {
    if (!this.session || this.session.mode === 'online') return;
    this.loop.toggleSlowMo();
  }

  private toggleDebug(): void {
    this.debugVisible = !this.debugVisible;
    this.renderer.debugOverlay.setVisible(this.debugVisible);
  }

  private onGlobalKeyDown = (e: KeyboardEvent): void => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    if (e.code === 'F1') {
      e.preventDefault();
      this.toggleDebug();
      return;
    }

    const screen = this.ui.getScreen();
    if (e.code === 'Escape') {
      if (screen === 'playing') {
        if (this.trainingSession && this.ui.isTrainingMenuOpen()) {
          this.ui.closeTrainingMenu();
          this.loop.setPaused(false);
          this.humanInput.setEnabled(true);
        } else {
          this.pauseMatch();
        }
      } else if (screen === 'paused') {
        this.resumeMatch();
      }
      return;
    }

    if (screen === 'playing' && this.trainingSession) {
      if (e.code === 'Tab' || e.code === 'KeyM') {
        e.preventDefault();
        const nextOpen = !this.ui.isTrainingMenuOpen();
        this.ui.toggleTrainingMenu(nextOpen ? 'activities' : null);
        this.loop.setPaused(nextOpen);
        this.humanInput.setEnabled(!nextOpen);
        return;
      }
      if (!this.ui.isTrainingMenuOpen()) {
        if (e.code === 'KeyR') {
          this.restartRally();
        } else if (e.code === 'KeyE') {
          this.trainingSession.toggleHoldBall();
          this.syncTrainingUI();
        } else if (e.code === 'KeyF') {
          this.trainingSession.launchConfiguredToss();
          this.syncTrainingUI();
        } else if (e.code === 'KeyT') {
          this.toggleSlowMo();
        }
      }
      return;
    }

    if (screen === 'playing' && this.session?.mode === 'offline') {
      if (e.code === 'KeyR') {
        this.restartRally();
      } else if (e.code === 'KeyT') {
        this.toggleSlowMo();
      }
    }
  };

  private onFixedTick(simDt: number, realDt: number): void {
    if (!this.session) return;
    const screen = this.ui.getScreen();
    if (screen !== 'playing' && !(screen === 'paused' && this.session.mode === 'online')) {
      return;
    }

    const input = this.humanInput.sample();

    // Subtle optimistic click audio online when swinging (authoritative timing toast comes from server)
    if (
      this.session.mode === 'online' &&
      screen === 'playing' &&
      (input.primaryAction || input.secondaryAction)
    ) {
      this.sound.playOptimisticSwing();
    }

    const events = this.session.step(simDt, input, realDt);
    if (events.length > 0) {
      this.sound.handleEvents(events, this.session.getLocalTeam());
      this.renderer.handleEvents(events);

      // Immediate Stage-1 timing feedback (attacker sees PERFECT/GOOD/MISS; defender gets block alert!)
      for (const ev of events) {
        if (ev.type === 'spike_timing' && ev.grade) {
          if (ev.playerId === this.session.localPlayerId) {
            this.ui.showTransientTiming(
              ev.grade === 'perfect' ? 'PERFECT!' : 'GOOD',
              'SEGURE E SOLTE PARA CORTAR',
              ev.grade === 'perfect' ? 'perfect' : 'good'
            );
          } else {
            this.ui.showTransientTiming(
              'CORTADA!',
              `${ev.playerName ?? 'Adversário'} • MONTE O BLOQUEIO!`,
              'gold'
            );
          }
        } else if (ev.type === 'spike_miss' && ev.playerId === this.session.localPlayerId) {
          this.ui.showTransientTiming('MISS', 'FORA DO ALCANCE', 'miss');
        }
      }
    }

    // Global 0.5x applies only while charging the spike bar; after release, ONLY the ball is slowed
    // inside MatchSim while the rest of the game (players, camera, audio) runs at full 1.0x speed!
    // Use lightweight phase peek so online mode never runs full snapshot interpolation + predictBallLanding per fixed tick!
    const quick = this.session.getQuickPhaseState
      ? this.session.getQuickPhaseState()
      : this.session.getRenderState();
    const sc = quick.spikeCharge;
    const chargeSlowMo = Boolean(sc && sc.useSlowMo);
    this.loop.setDynamicTimeScale(
      chargeSlowMo ? GAME_CONFIG.touch.spike.spikeSlowMoTimeScale : 1.0
    );
    this.sound.setSlowMoAudio(chargeSlowMo);

    const localChargingSpike = Boolean(sc && sc.playerId === this.session.localPlayerId);
    const inGold = Boolean(
      sc &&
        sc.hasGoldZone &&
        sc.power >= GAME_CONFIG.touch.spike.spikeGoldZoneStart &&
        sc.power <= GAME_CONFIG.touch.spike.spikeGoldZoneEnd
    );
    this.sound.updateSpikeChargeRiser(localChargingSpike, sc?.power ?? 0, inGold);

    if (this.session.mode === 'offline' && quick.phase === 'match_over') {
      this.loop.resetDynamicTimeScale();
      this.sound.setSlowMoAudio(false);
      this.sound.updateSpikeChargeRiser(false, 0, false);
      this.humanInput.setEnabled(false);
      this.ui.setScreen('end', this.session.getRenderState());
    }
  }

  private onRenderFrame(frameDt: number, timeScale: number): void {
    const screen = this.ui.getScreen();
    if (this.session && (screen === 'playing' || screen === 'paused')) {
      const nowMs = performance.now();
      this.session.flushInputs?.();
      this.session.flushSnapshots?.(nowMs);
      const state = this.session.getRenderState(nowMs);
      const netStats = this.session.getNetDebugStats();
      const simPaused = this.session.mode !== 'online' && this.loop.isPaused();
      this.renderer.renderMatch(
        state,
        simPaused ? 0 : frameDt,
        this.session.localPlayerId,
        netStats?.authGhostPos ?? null,
        timeScale,
        this.humanInput.getLiveAim()
      );
      if (screen === 'playing') {
        this.ui.updateHUD(
          state,
          this.loop.fps,
          this.debugVisible,
          this.loop.isSlowMo(),
          frameDt,
          netStats,
          timeScale,
          this.trainingSession?.getStatus() ?? null
        );
      }
    } else if (screen === 'customize') {
      const { yaw, focus } = this.ui.getCustomizerCameraState();
      this.renderer.renderCustomizerPreview(frameDt, yaw, focus);
    } else {
      this.renderer.renderMenuBackdrop(frameDt, screen === 'menu');
    }
  }
}

new VolleyApp();
