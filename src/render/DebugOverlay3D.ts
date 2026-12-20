import * as THREE from 'three';
import { GAME_CONFIG } from '../game/config';
import type { MatchState, Vec3 } from '../game/types';
import { getDiveContactCenter } from '../sim/TouchSystem';

/**
 * 3D visualizers toggled via F1:
 * - Predicted ball trajectory arc
 * - Player touch-reach cylinders / rings
 * - Active block volumes near the net
 * - Bot AI target markers
 * - Optional authoritative server ghost for local player (online mode)
 */
export class DebugOverlay3D {
  public readonly group = new THREE.Group();
  private readonly trajLine: THREE.Line;
  private readonly trajPositions = new Float32Array(200 * 3);
  private readonly reachRings = new Map<string, THREE.LineLoop>();
  private readonly blockBoxes = new Map<string, THREE.LineSegments>();
  private readonly aiMarkers = new Map<string, THREE.Mesh>();
  private readonly authGhost: THREE.LineSegments;
  private showGhost = true;

  constructor() {
    this.group.visible = false;

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.trajPositions, 3));
    this.trajLine = new THREE.Line(
      geo,
      new THREE.LineBasicMaterial({ color: 0x00ffff })
    );
    this.trajLine.frustumCulled = false;
    this.group.add(this.trajLine);

    const ghostGeo = new THREE.EdgesGeometry(
      new THREE.CylinderGeometry(GAME_CONFIG.player.radius, GAME_CONFIG.player.radius, GAME_CONFIG.player.height, 12)
    );
    this.authGhost = new THREE.LineSegments(
      ghostGeo,
      new THREE.LineBasicMaterial({ color: 0xff00ff })
    );
    this.authGhost.visible = false;
    this.group.add(this.authGhost);
  }

  public setShowGhost(show: boolean): void {
    this.showGhost = show;
  }

  public isShowGhost(): boolean {
    return this.showGhost;
  }

  public setVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  public isVisible(): boolean {
    return this.group.visible;
  }

  public sync(state: MatchState, authGhostPos?: Vec3 | null): void {
    if (!this.group.visible) return;

    // Authoritative server ghost for local player (online reconciliation debug)
    if (this.showGhost && authGhostPos) {
      this.authGhost.visible = true;
      this.authGhost.position.set(
        authGhostPos.x,
        authGhostPos.y + GAME_CONFIG.player.height * 0.5,
        authGhostPos.z
      );
    } else {
      this.authGhost.visible = false;
    }

    // 1. Update trajectory curve
    const pts = state.ball.prediction.points;
    const count = Math.min(pts.length, 200);
    for (let i = 0; i < count; i++) {
      this.trajPositions[i * 3] = pts[i].x;
      this.trajPositions[i * 3 + 1] = pts[i].y;
      this.trajPositions[i * 3 + 2] = pts[i].z;
    }
    this.trajLine.geometry.setDrawRange(0, count);
    this.trajLine.geometry.attributes.position.needsUpdate = true;

    // 2. Sync per-player hitboxes & AI target dots
    const activeIds = new Set<string>();
    for (const p of state.players) {
      activeIds.add(p.id);

      let ring = this.reachRings.get(p.id);
      if (!ring) {
        ring = this.createCircleLoop(1, p.team === 'A' ? 0x38d9a9 : 0xff8787);
        this.reachRings.set(p.id, ring);
        this.group.add(ring);
      }
      const reach =
        p.diveTimer > 0
          ? GAME_CONFIG.touch.diveReach
          : p.isGrounded
            ? GAME_CONFIG.touch.groundReach
            : GAME_CONFIG.touch.airReach;
      const ringCenter = p.diveTimer > 0 ? getDiveContactCenter(p) : p.position;
      ring.position.set(ringCenter.x, p.position.y + 0.06, ringCenter.z);
      ring.scale.set(reach, 1, reach);

      let box = this.blockBoxes.get(p.id);
      if (!box) {
        const bGeo = new THREE.EdgesGeometry(
          new THREE.BoxGeometry(
            GAME_CONFIG.touch.blockHalfWidth * 2,
            1.4,
            GAME_CONFIG.touch.blockDepth * 2
          )
        );
        box = new THREE.LineSegments(
          bGeo,
          new THREE.LineBasicMaterial({ color: 0xffd43b })
        );
        this.blockBoxes.set(p.id, box);
        this.group.add(box);
      }
      box.visible = p.isBlocking;
      box.position.set(p.position.x, p.position.y + 2.1, p.position.z);

      let marker = this.aiMarkers.get(p.id);
      if (!marker) {
        marker = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.18, 0),
          new THREE.MeshBasicMaterial({ color: p.team === 'A' ? 0x74c0fc : 0xffa94d })
        );
        this.aiMarkers.set(p.id, marker);
        this.group.add(marker);
      }
      marker.visible = p.controller === 'bot';
      marker.position.set(p.aiTargetX, 0.25, p.aiTargetZ);
    }

    // Cleanup removed player visuals on format change
    for (const [id, obj] of this.reachRings) {
      if (!activeIds.has(id)) {
        this.group.remove(obj);
        this.reachRings.delete(id);
      }
    }
    for (const [id, obj] of this.blockBoxes) {
      if (!activeIds.has(id)) {
        this.group.remove(obj);
        this.blockBoxes.delete(id);
      }
    }
    for (const [id, obj] of this.aiMarkers) {
      if (!activeIds.has(id)) {
        this.group.remove(obj);
        this.aiMarkers.delete(id);
      }
    }
  }

  private createCircleLoop(radius: number, color: number): THREE.LineLoop {
    const pts: THREE.Vector3[] = [];
    const segs = 24;
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    return new THREE.LineLoop(geo, new THREE.LineBasicMaterial({ color }));
  }
}
