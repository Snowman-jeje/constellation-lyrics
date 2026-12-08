import type { ColorPalette } from '../types/music';
import { ConstellationManager } from './constellation';
import { GOLD_ACCENT, calibrateAccentRgb, deriveSecondaryPalette } from './lyricTiming';

export interface ConstellationRenderOptions {
  fontScale?: number;
  lightMode?: boolean;
  reducedMotion?: boolean;
  showAmbientGlow?: boolean;
  beat?: number;
}

interface SparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  useSecondary: boolean;
  isDiamond: boolean;
}

interface ShockwaveRing {
  x: number;
  y: number;
  life: number;
  maxLife: number;
  maxRadius: number;
}

interface WordFlash {
  x: number;
  y: number;
  life: number;
  maxLife: number;
  maxRadius: number;
}

interface ShootingStar {
  x: number;
  y: number;
  vx: number;
  vy: number;
  length: number;
  life: number;
  maxLife: number;
}

interface EdgePulse {
  from: number;
  to: number;
  progress: number;
}

export class ConstellationRenderer {
  private ambientCanvas: HTMLCanvasElement;
  private mainCanvas: HTMLCanvasElement;
  private ambientCtx: CanvasRenderingContext2D;
  private ctx: CanvasRenderingContext2D;
  private manager: ConstellationManager;

  width = 0;
  height = 0;

  private reticleX = -100;
  private reticleY = -100;
  private reticleFromX = -100;
  private reticleFromY = -100;
  private reticleProgress = 1.0;
  private reticlePopProgress = 1.0;
  private reticleLineIndex = -1;
  private reticleWordIndex = -1;
  private reticleAlpha = 0.0;

  private primaryColor: ColorPalette = { ...GOLD_ACCENT };
  private targetPrimaryColor: ColorPalette = { ...GOLD_ACCENT };
  private secondaryColor: ColorPalette = deriveSecondaryPalette(GOLD_ACCENT);
  private targetSecondaryColor: ColorPalette = deriveSecondaryPalette(GOLD_ACCENT);

  private fontScale = 1.0;
  private lightMode = false;
  private reducedMotion = false;
  private showAmbientGlow = true;
  private beat = 0;

  private sparks: SparkParticle[] = [];
  private shockwaves: ShockwaveRing[] = [];
  private wordFlashes: WordFlash[] = [];
  private shootingStars: ShootingStar[] = [];
  private edgePulses: EdgePulse[] = [];
  private revealedEdgeKeys = new Set<string>();
  private lastEdgeLineIndex = -1;
  private shootingStarCooldown = 1.8;
  private impactZoom = 0;

  constructor(
    ambientCanvas: HTMLCanvasElement,
    mainCanvas: HTMLCanvasElement,
    manager: ConstellationManager,
  ) {
    this.ambientCanvas = ambientCanvas;
    this.mainCanvas = mainCanvas;
    const aCtx = ambientCanvas.getContext('2d');
    const mCtx = mainCanvas.getContext('2d');
    if (!aCtx || !mCtx) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ambientCtx = aCtx;
    this.ctx = mCtx;
    this.manager = manager;
    this.resize();
  }

  resize(explicitWidth?: number, explicitHeight?: number): void {
    const parent = this.mainCanvas.parentElement;
    const nextW = explicitWidth ?? (parent?.clientWidth || window.innerWidth);
    const nextH = explicitHeight ?? (parent?.clientHeight || window.innerHeight);

    this.width = Math.max(1, nextW);
    this.height = Math.max(1, nextH);

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.ambientCanvas.width = Math.round(this.width * dpr);
    this.ambientCanvas.height = Math.round(this.height * dpr);
    this.mainCanvas.width = Math.round(this.width * dpr);
    this.mainCanvas.height = Math.round(this.height * dpr);

    this.ambientCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.manager.rescaleLayout(this.width, this.height);
  }

  setPalette(rgb: ColorPalette): void {
    if (rgb && typeof rgb.r === 'number') {
      const calibrated = calibrateAccentRgb(rgb, this.lightMode);
      this.targetPrimaryColor = calibrated;
      this.targetSecondaryColor = deriveSecondaryPalette(calibrated);
    }
  }

  setOptions(options: ConstellationRenderOptions): void {
    if (typeof options.fontScale === 'number') {
      this.fontScale = Math.max(0.7, Math.min(1.6, options.fontScale));
    }
    if (typeof options.lightMode === 'boolean') {
      const changed = this.lightMode !== options.lightMode;
      this.lightMode = options.lightMode;
      if (changed) {
        this.targetPrimaryColor = calibrateAccentRgb(this.targetPrimaryColor, this.lightMode);
        this.targetSecondaryColor = deriveSecondaryPalette(this.targetPrimaryColor);
      }
    }
    if (typeof options.reducedMotion === 'boolean') {
      this.reducedMotion = options.reducedMotion;
    }
    if (typeof options.showAmbientGlow === 'boolean') {
      this.showAmbientGlow = options.showAmbientGlow;
    }
    if (typeof options.beat === 'number') {
      this.beat = Math.max(0, Math.min(1, options.beat));
    }
  }

  render(dt: number): void {
    const time = performance.now() * 0.001;

    const lerpRate = Math.min(1, dt * 3.5);
    this.primaryColor.r += (this.targetPrimaryColor.r - this.primaryColor.r) * lerpRate;
    this.primaryColor.g += (this.targetPrimaryColor.g - this.primaryColor.g) * lerpRate;
    this.primaryColor.b += (this.targetPrimaryColor.b - this.primaryColor.b) * lerpRate;

    this.secondaryColor.r += (this.targetSecondaryColor.r - this.secondaryColor.r) * lerpRate;
    this.secondaryColor.g += (this.targetSecondaryColor.g - this.secondaryColor.g) * lerpRate;
    this.secondaryColor.b += (this.targetSecondaryColor.b - this.secondaryColor.b) * lerpRate;

    this.consumeEffects(dt);
    this.renderAmbientBacklight(time);
    this.renderMainCanvas(dt, time);
  }

  private consumeEffects(dt: number): void {
    const revealEvents = this.manager.consumeRevealedEvents();
    if (this.reducedMotion) {
      this.sparks.length = 0;
      this.shockwaves.length = 0;
      this.wordFlashes.length = 0;
      this.shootingStars.length = 0;
      this.edgePulses.length = 0;
      this.impactZoom = 0;
      return;
    }

    for (const ev of revealEvents) {
      const sparkCount = ev.emphasized ? 14 : 4;
      for (let i = 0; i < sparkCount; i++) {
        if (this.sparks.length >= 120) break;
        const angle = (Math.PI * 2 * i) / sparkCount + (Math.random() - 0.5) * 0.45;
        const speed = ev.emphasized ? 55 + Math.random() * 115 : 24 + Math.random() * 44;
        this.sparks.push({
          x: ev.x,
          y: ev.y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: ev.emphasized ? 1.8 + Math.random() * 2.2 : 1.1 + Math.random() * 1.1,
          life: 0,
          maxLife: ev.emphasized ? 0.55 + Math.random() * 0.35 : 0.34 + Math.random() * 0.18,
          useSecondary: i % 3 === 1,
          isDiamond: ev.emphasized && i % 2 === 0,
        });
      }

      if (ev.emphasized) {
        if (this.shockwaves.length < 10) {
          this.shockwaves.push({
            x: ev.x,
            y: ev.y,
            life: 0,
            maxLife: 0.58,
            maxRadius: 108,
          });
        }
        if (this.wordFlashes.length < 10) {
          this.wordFlashes.push({
            x: ev.x,
            y: ev.y,
            life: 0,
            maxLife: 0.48,
            maxRadius: 140,
          });
        }
        this.impactZoom = Math.min(0.02, this.impactZoom + 0.015);
      }
    }

    // Track newly revealed primary edges for comet energy pulses
    if (this.manager.currentLineIndex !== this.lastEdgeLineIndex) {
      this.lastEdgeLineIndex = this.manager.currentLineIndex;
      this.revealedEdgeKeys.clear();
      this.edgePulses.length = 0;
    }
    for (const edge of this.manager.edges) {
      if (edge.isFacet || edge.progress < 0.99) continue;
      const key = `${edge.from}-${edge.to}`;
      if (!this.revealedEdgeKeys.has(key)) {
        this.revealedEdgeKeys.add(key);
        if (this.edgePulses.length < 16) {
          this.edgePulses.push({ from: edge.from, to: edge.to, progress: 0 });
        }
      }
    }

    // Update impact micro-zoom decay
    if (this.impactZoom > 0) {
      this.impactZoom = Math.max(0, this.impactZoom - dt * 0.055);
    }

    // Update sparks
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life += dt;
      if (s.life >= s.maxLife) {
        this.sparks.splice(i, 1);
        continue;
      }
      const drag = Math.exp(-3.2 * dt);
      s.vx *= drag;
      s.vy *= drag;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
    }

    // Update shockwaves
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life += dt;
      if (sw.life >= sw.maxLife) {
        this.shockwaves.splice(i, 1);
      }
    }

    // Update word spotlight flashes
    for (let i = this.wordFlashes.length - 1; i >= 0; i--) {
      const wf = this.wordFlashes[i];
      wf.life += dt;
      if (wf.life >= wf.maxLife) {
        this.wordFlashes.splice(i, 1);
      }
    }

    // Update edge energy pulses
    for (let i = this.edgePulses.length - 1; i >= 0; i--) {
      const ep = this.edgePulses[i];
      ep.progress += dt / 0.36;
      if (ep.progress >= 1.0) {
        this.edgePulses.splice(i, 1);
      }
    }

    // Spawn & update shooting stars
    this.shootingStarCooldown -= dt;
    const shouldSpawnStar =
      this.shootingStars.length < 2 &&
      this.shootingStarCooldown <= 0 &&
      (this.beat >= 0.78 || Math.random() < dt * 0.42);
    if (shouldSpawnStar && this.width > 0 && this.height > 0) {
      const fromLeft = Math.random() < 0.65;
      const startX = fromLeft ? Math.random() * this.width * 0.55 : this.width * (0.45 + Math.random() * 0.45);
      const startY = Math.random() * this.height * 0.38;
      const angle = (fromLeft ? 0.32 : Math.PI - 0.32) + (Math.random() - 0.5) * 0.18;
      const speed = 520 + Math.random() * 320;
      this.shootingStars.push({
        x: startX,
        y: startY,
        vx: Math.cos(angle) * speed,
        vy: Math.abs(Math.sin(angle)) * speed * 0.65,
        length: 75 + Math.random() * 65,
        life: 0,
        maxLife: 0.65 + Math.random() * 0.35,
      });
      this.shootingStarCooldown = 2.6 + Math.random() * 2.4;
    }

    for (let i = this.shootingStars.length - 1; i >= 0; i--) {
      const st = this.shootingStars[i];
      st.life += dt;
      if (st.life >= st.maxLife) {
        this.shootingStars.splice(i, 1);
        continue;
      }
      st.x += st.vx * dt;
      st.y += st.vy * dt;
    }
  }

  private renderAmbientBacklight(time: number): void {
    const ctx = this.ambientCtx;
    const w = this.width;
    const h = this.height;

    ctx.clearRect(0, 0, w, h);
    if (!this.showAmbientGlow) return;

    const pr = Math.round(this.primaryColor.r);
    const pg = Math.round(this.primaryColor.g);
    const pb = Math.round(this.primaryColor.b);

    const sr = Math.round(this.secondaryColor.r);
    const sg = Math.round(this.secondaryColor.g);
    const sb = Math.round(this.secondaryColor.b);

    const breathe = this.reducedMotion ? 1.0 : 1.0 + Math.sin(time * 1.1) * 0.06 + this.beat * 0.12;
    const radius = Math.max(w, h) * 0.52 * breathe;

    const centerGlow = ctx.createRadialGradient(w * 0.5, h * 0.48, 0, w * 0.5, h * 0.48, radius);
    if (this.lightMode) {
      centerGlow.addColorStop(0, `rgba(${pr}, ${pg}, ${pb}, 0.14)`);
      centerGlow.addColorStop(0.45, `rgba(${pr}, ${pg}, ${pb}, 0.06)`);
      centerGlow.addColorStop(1, 'rgba(255, 255, 255, 0)');
    } else {
      centerGlow.addColorStop(0, `rgba(${pr}, ${pg}, ${pb}, 0.42)`);
      centerGlow.addColorStop(0.32, `rgba(${pr}, ${pg}, ${pb}, 0.22)`);
      centerGlow.addColorStop(0.68, `rgba(${pr}, ${pg}, ${pb}, 0.07)`);
      centerGlow.addColorStop(1, 'rgba(7, 7, 9, 0)');
    }

    ctx.fillStyle = centerGlow;
    ctx.fillRect(0, 0, w, h);

    // Secondary orbital nebula layer for dual-tone atmospheric depth
    const orbitX = this.reducedMotion ? w * 0.62 : w * (0.5 + Math.cos(time * 0.28) * 0.18);
    const orbitY = this.reducedMotion ? h * 0.42 : h * (0.46 + Math.sin(time * 0.22) * 0.14);
    const secRadius = Math.max(w, h) * (0.38 + this.beat * 0.08);
    const secGlow = ctx.createRadialGradient(orbitX, orbitY, 0, orbitX, orbitY, secRadius);
    if (this.lightMode) {
      secGlow.addColorStop(0, `rgba(${sr}, ${sg}, ${sb}, 0.09)`);
      secGlow.addColorStop(0.55, `rgba(${sr}, ${sg}, ${sb}, 0.03)`);
      secGlow.addColorStop(1, 'rgba(255, 255, 255, 0)');
    } else {
      secGlow.addColorStop(0, `rgba(${sr}, ${sg}, ${sb}, ${0.22 + this.beat * 0.08})`);
      secGlow.addColorStop(0.5, `rgba(${sr}, ${sg}, ${sb}, 0.08)`);
      secGlow.addColorStop(1, 'rgba(7, 7, 9, 0)');
    }
    ctx.fillStyle = secGlow;
    ctx.fillRect(0, 0, w, h);
  }

  private renderMainCanvas(dt: number, time: number): void {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;

    ctx.clearRect(0, 0, w, h);

    this.renderBackgroundStars(ctx, dt, time);
    this.renderShootingStars(ctx);

    ctx.save();
    if (!this.reducedMotion && this.impactZoom > 0.0005) {
      const z = 1.0 + this.impactZoom;
      ctx.translate(w * 0.5, h * 0.5);
      ctx.scale(z, z);
      ctx.translate(-w * 0.5, -h * 0.5);
    }

    this.renderOutgoingConstellation(ctx);
    this.renderWordFlashes(ctx);
    this.renderEdges(ctx);
    this.renderShockwaves(ctx);
    this.renderReticle(ctx, dt, time);
    this.renderWords(ctx);
    this.renderSparks(ctx);
    ctx.restore();
  }

  private renderBackgroundStars(ctx: CanvasRenderingContext2D, dt: number, time: number): void {
    const starColor = this.lightMode ? '17, 17, 20' : '244, 242, 237';
    const baseOpacity = this.lightMode ? 0.22 : 0.5;
    const beatBoost = 1.0 + this.beat * 0.85;

    for (const star of this.manager.ambientStars) {
      if (!this.reducedMotion) {
        // Subtle parallax drift proportional to star size
        const depthSpeed = star.size * 0.0022 * beatBoost;
        star.x = (star.x + depthSpeed * dt) % 1;
        star.y = (star.y - depthSpeed * 0.35 * dt + 1) % 1;
      }

      const twinkle = this.reducedMotion
        ? 0
        : Math.sin(time * star.twinkleSpeed * 100 + star.phase) * 0.24;
      const alpha = star.alpha + twinkle;
      if (alpha <= 0) continue;

      const sx = star.x * this.width;
      const sy = star.y * this.height;

      ctx.fillStyle = `rgba(${starColor}, ${Math.max(0, Math.min(1, alpha * baseOpacity))})`;
      if (star.size > 2.4) {
        this.drawDiamondFlare(ctx, sx, sy, star.size * 2.2, star.size * 0.45);
        this.drawDiamondFlare(ctx, sx, sy, star.size * 0.45, star.size * 2.2);
      } else {
        ctx.beginPath();
        ctx.arc(sx, sy, star.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  private renderShootingStars(ctx: CanvasRenderingContext2D): void {
    if (this.shootingStars.length === 0) return;
    const pr = Math.round(this.primaryColor.r);
    const pg = Math.round(this.primaryColor.g);
    const pb = Math.round(this.primaryColor.b);

    ctx.save();
    for (const st of this.shootingStars) {
      const t = st.life / st.maxLife;
      const alpha = Math.sin(t * Math.PI) * (this.lightMode ? 0.45 : 0.72);
      if (alpha <= 0.01) continue;

      const speed = Math.hypot(st.vx, st.vy) || 1;
      const nx = st.vx / speed;
      const ny = st.vy / speed;
      const tailX = st.x - nx * st.length;
      const tailY = st.y - ny * st.length;

      const grad = ctx.createLinearGradient(tailX, tailY, st.x, st.y);
      grad.addColorStop(0, `rgba(${pr}, ${pg}, ${pb}, 0)`);
      grad.addColorStop(0.65, `rgba(${pr}, ${pg}, ${pb}, ${alpha * 0.55})`);
      grad.addColorStop(1, this.lightMode ? `rgba(17, 17, 20, ${alpha})` : `rgba(244, 242, 237, ${alpha})`);

      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(st.x, st.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  private renderOutgoingConstellation(ctx: CanvasRenderingContext2D): void {
    const alpha = this.manager.outgoingAlpha;
    const oWords = this.manager.outgoingWords;
    if (alpha <= 0.01 || oWords.length === 0) return;

    const ink = this.lightMode ? '17, 17, 20' : '244, 242, 237';
    ctx.save();
    ctx.globalAlpha = alpha * 0.42;

    for (const edge of this.manager.outgoingEdges) {
      const w1 = oWords[edge.from];
      const w2 = oWords[edge.to];
      if (!w1 || !w2) continue;
      ctx.strokeStyle = `rgba(${ink}, 0.28)`;
      ctx.lineWidth = edge.isFacet ? 0.9 : 1.25;
      ctx.beginPath();
      ctx.moveTo(w1.x, w1.y);
      ctx.lineTo(w2.x, w2.y);
      ctx.stroke();
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (const ow of oWords) {
      ctx.fillStyle = `rgba(${ink}, 0.55)`;
      ctx.beginPath();
      ctx.arc(ow.x, ow.y, 4.2, 0, Math.PI * 2);
      ctx.fill();

      const fontSize = Math.min(96, Math.round(28 * ow.emphasisScale * this.fontScale));
      ctx.font = `400 ${fontSize}px 'Instrument Serif', Georgia, serif`;
      ctx.fillText(ow.word, ow.x, ow.y + 18);
    }

    ctx.restore();
  }

  private renderWordFlashes(ctx: CanvasRenderingContext2D): void {
    if (this.wordFlashes.length === 0) return;
    const pr = Math.round(this.primaryColor.r);
    const pg = Math.round(this.primaryColor.g);
    const pb = Math.round(this.primaryColor.b);

    ctx.save();
    for (const wf of this.wordFlashes) {
      const t = wf.life / wf.maxLife;
      const easeOut = 1.0 - Math.pow(1.0 - t, 3);
      const radius = 24 + wf.maxRadius * easeOut;
      const alpha = (1.0 - t) * (this.lightMode ? 0.22 : 0.36);

      const grad = ctx.createRadialGradient(wf.x, wf.y, 0, wf.x, wf.y, radius);
      grad.addColorStop(0, `rgba(${pr}, ${pg}, ${pb}, ${alpha})`);
      grad.addColorStop(0.5, `rgba(${pr}, ${pg}, ${pb}, ${alpha * 0.35})`);
      grad.addColorStop(1, `rgba(${pr}, ${pg}, ${pb}, 0)`);

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(wf.x, wf.y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private renderShockwaves(ctx: CanvasRenderingContext2D): void {
    if (this.shockwaves.length === 0) return;
    const pr = Math.round(this.primaryColor.r);
    const pg = Math.round(this.primaryColor.g);
    const pb = Math.round(this.primaryColor.b);

    ctx.save();
    for (const sw of this.shockwaves) {
      const t = sw.life / sw.maxLife;
      const easeOut = 1.0 - Math.pow(1.0 - t, 3);
      const radius = 14 + sw.maxRadius * easeOut;
      const alpha = (1.0 - t) * (this.lightMode ? 0.48 : 0.68);

      ctx.strokeStyle = this.lightMode
        ? `rgba(${pr}, ${pg}, ${pb}, ${alpha})`
        : `rgba(244, 242, 237, ${alpha * 0.85})`;
      ctx.lineWidth = Math.max(0.7, 2.2 * (1.0 - t));
      ctx.shadowColor = `rgba(${pr}, ${pg}, ${pb}, ${alpha})`;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private renderSparks(ctx: CanvasRenderingContext2D): void {
    if (this.sparks.length === 0) return;
    const pr = Math.round(this.primaryColor.r);
    const pg = Math.round(this.primaryColor.g);
    const pb = Math.round(this.primaryColor.b);
    const sr = Math.round(this.secondaryColor.r);
    const sg = Math.round(this.secondaryColor.g);
    const sb = Math.round(this.secondaryColor.b);

    ctx.save();
    for (const s of this.sparks) {
      const t = s.life / s.maxLife;
      const alpha = (1.0 - t) * (this.lightMode ? 0.65 : 0.88);
      if (alpha <= 0.02) continue;

      const r = s.useSecondary ? sr : pr;
      const g = s.useSecondary ? sg : pg;
      const b = s.useSecondary ? sb : pb;

      ctx.fillStyle = this.lightMode
        ? `rgba(${r}, ${g}, ${b}, ${alpha})`
        : s.isDiamond
          ? `rgba(244, 242, 237, ${alpha})`
          : `rgba(${r}, ${g}, ${b}, ${alpha})`;

      const sz = s.size * (1.0 - t * 0.45);
      if (s.isDiamond) {
        this.drawDiamondFlare(ctx, s.x, s.y, sz * 1.9, sz * 0.55);
        this.drawDiamondFlare(ctx, s.x, s.y, sz * 0.55, sz * 1.9);
      } else {
        ctx.beginPath();
        ctx.arc(s.x, s.y, sz, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private renderEdges(ctx: CanvasRenderingContext2D): void {
    const words = this.manager.words;
    const edges = this.manager.edges;
    const pr = Math.round(this.primaryColor.r);
    const pg = Math.round(this.primaryColor.g);
    const pb = Math.round(this.primaryColor.b);

    ctx.save();
    for (const edge of edges) {
      if (edge.progress <= 0.01) continue;

      const w1 = words[edge.from];
      const w2 = words[edge.to];
      if (!w1 || !w2 || !w1.revealed || !w2.revealed) continue;

      const currentX = w1.x + (w2.x - w1.x) * edge.progress;
      const currentY = w1.y + (w2.y - w1.y) * edge.progress;
      const isLineActive = w1.active || w2.active;

      ctx.beginPath();
      ctx.moveTo(w1.x, w1.y);
      ctx.lineTo(currentX, currentY);

      if (edge.isFacet) {
        ctx.strokeStyle = this.lightMode
          ? `rgba(17, 17, 20, ${0.15 * edge.progress})`
          : `rgba(244, 242, 237, ${0.20 * edge.progress})`;
        ctx.lineWidth = 1.05;
        ctx.shadowBlur = 0;
      } else if (isLineActive) {
        ctx.strokeStyle = this.lightMode
          ? `rgba(${pr}, ${pg}, ${pb}, ${0.82 * edge.progress})`
          : `rgba(244, 242, 237, ${0.78 * edge.progress})`;
        ctx.lineWidth = 2.2 + this.beat * 0.9;
        ctx.shadowColor = `rgba(${pr}, ${pg}, ${pb}, ${this.lightMode ? 0.30 : 0.85})`;
        ctx.shadowBlur = 14 + this.beat * 8;
      } else {
        ctx.strokeStyle = this.lightMode
          ? `rgba(17, 17, 20, ${0.28 * edge.progress})`
          : `rgba(244, 242, 237, ${0.34 * edge.progress})`;
        ctx.lineWidth = 1.35;
        ctx.shadowBlur = 0;
      }
      ctx.stroke();
    }

    // Comet energy pulses along newly revealed primary edges
    for (const ep of this.edgePulses) {
      const w1 = words[ep.from];
      const w2 = words[ep.to];
      if (!w1 || !w2 || !w1.revealed || !w2.revealed) continue;

      const ease = 1.0 - Math.pow(1.0 - ep.progress, 2);
      const headX = w1.x + (w2.x - w1.x) * ease;
      const headY = w1.y + (w2.y - w1.y) * ease;
      const tailProgress = Math.max(0, ease - 0.32);
      const tailX = w1.x + (w2.x - w1.x) * tailProgress;
      const tailY = w1.y + (w2.y - w1.y) * tailProgress;

      const fade = 1.0 - Math.pow(ep.progress, 2);
      const grad = ctx.createLinearGradient(tailX, tailY, headX, headY);
      grad.addColorStop(0, `rgba(${pr}, ${pg}, ${pb}, 0)`);
      grad.addColorStop(1, this.lightMode ? `rgba(${pr}, ${pg}, ${pb}, ${0.85 * fade})` : `rgba(244, 242, 237, ${0.95 * fade})`);

      ctx.strokeStyle = grad;
      ctx.lineWidth = 3.0;
      ctx.shadowColor = `rgba(${pr}, ${pg}, ${pb}, ${0.9 * fade})`;
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(headX, headY);
      ctx.stroke();

      ctx.fillStyle = this.lightMode ? `rgba(${pr}, ${pg}, ${pb}, ${fade})` : `rgba(244, 242, 237, ${fade})`;
      ctx.beginPath();
      ctx.arc(headX, headY, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private renderWords(ctx: CanvasRenderingContext2D): void {
    const words = this.manager.words;
    const count = words.length;
    const pr = Math.round(this.primaryColor.r);
    const pg = Math.round(this.primaryColor.g);
    const pb = Math.round(this.primaryColor.b);

    let baseActiveFont = 54;
    let baseInactiveFont = 34;
    if (count >= 16) {
      baseActiveFont = 36;
      baseInactiveFont = 23;
    } else if (count >= 14) {
      baseActiveFont = 40;
      baseInactiveFont = 26;
    } else if (count >= 10) {
      baseActiveFont = 46;
      baseInactiveFont = 30;
    }

    const activeInk = this.lightMode ? '#111114' : '#F4F2ED';
    const inactiveInk = this.lightMode
      ? 'rgba(17, 17, 20, 0.72)'
      : 'rgba(244, 242, 237, 0.78)';
    const nodeInactiveInk = this.lightMode
      ? 'rgba(17, 17, 20, 0.65)'
      : 'rgba(244, 242, 237, 0.80)';

    for (let i = 0; i < count; i++) {
      const w = words[i];
      if (!w.revealed || w.revealProgress <= 0.01) continue;

      const progress = w.revealProgress;
      const scale = w.activeScale * (0.86 + 0.14 * progress);
      const glow = w.glowIntensity;

      ctx.save();
      ctx.translate(w.x, w.y);
      ctx.globalAlpha = progress;

      const starRadius = (w.active ? 9.5 : 6.2) * scale;
      const flareLen = (w.active ? 22 : 13.5) * scale;
      const flareWidth = (w.active ? 3.8 : 2.4) * scale;

      ctx.fillStyle = w.active ? activeInk : nodeInactiveInk;
      if (w.active && !this.lightMode) {
        ctx.shadowColor = `rgba(${pr}, ${pg}, ${pb}, 0.85)`;
        ctx.shadowBlur = 16;
      }
      this.drawDiamondFlare(ctx, 0, 0, flareLen, flareWidth);
      this.drawDiamondFlare(ctx, 0, 0, flareWidth, flareLen);
      ctx.beginPath();
      ctx.arc(0, 0, starRadius * 0.65, 0, Math.PI * 2);
      ctx.fill();

      const fontSize = Math.min(
        124,
        Math.round(
          (w.active ? baseActiveFont : baseInactiveFont) *
            scale *
            w.emphasisScale *
            this.fontScale,
        ),
      );
      ctx.font = `400 ${fontSize}px 'Instrument Serif', Georgia, serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';

      if (w.active) {
        if (!this.lightMode) {
          ctx.shadowColor = `rgba(${pr}, ${pg}, ${pb}, 0.82)`;
          ctx.shadowBlur = 24 * glow * Math.min(1.6, w.emphasisScale);
        }
        ctx.fillStyle = activeInk;
        ctx.fillText(w.word, 0, 28);
      } else {
        ctx.shadowBlur = 0;
        ctx.fillStyle = inactiveInk;
        ctx.fillText(w.word, 0, 19);
      }

      ctx.restore();
    }
  }

  private renderReticle(ctx: CanvasRenderingContext2D, dt: number, time: number): void {
    const activeTarget = this.manager.getActiveWordPosition();
    const pr = Math.round(this.primaryColor.r);
    const pg = Math.round(this.primaryColor.g);
    const pb = Math.round(this.primaryColor.b);

    if (activeTarget) {
      const isNewLine = activeTarget.lineIndex !== this.reticleLineIndex;
      const isNewWord = activeTarget.wordIndex !== this.reticleWordIndex;

      if (this.reticleX < 0 || this.reducedMotion || isNewLine) {
        this.reticleX = activeTarget.x;
        this.reticleY = activeTarget.y;
        this.reticleFromX = activeTarget.x;
        this.reticleFromY = activeTarget.y;
        this.reticleProgress = 1.0;
        this.reticlePopProgress = this.reducedMotion ? 1.0 : 0.0;
      } else if (isNewWord) {
        this.reticleFromX = this.reticleX;
        this.reticleFromY = this.reticleY;
        this.reticleProgress = 0.0;
        this.reticlePopProgress = 1.0;
      }

      this.reticleLineIndex = activeTarget.lineIndex;
      this.reticleWordIndex = activeTarget.wordIndex;

      if (this.reticleProgress < 1.0) {
        // Fast quartic ease-out (140ms) for snappy yet fluid star-to-star motion
        this.reticleProgress = Math.min(1.0, this.reticleProgress + dt / 0.14);
        const ease = 1.0 - Math.pow(1.0 - this.reticleProgress, 4);
        this.reticleX = this.reticleFromX + (activeTarget.x - this.reticleFromX) * ease;
        this.reticleY = this.reticleFromY + (activeTarget.y - this.reticleFromY) * ease;
        if (this.reticleProgress >= 1.0 && !this.reducedMotion) {
          // Trigger landing pop-up pulse on arrival
          this.reticlePopProgress = 0.0;
        }
      } else {
        this.reticleX = activeTarget.x;
        this.reticleY = activeTarget.y;
      }

      if (this.reticlePopProgress < 1.0 && !this.reducedMotion) {
        this.reticlePopProgress = Math.min(1.0, this.reticlePopProgress + dt / 0.18);
      }

      this.reticleAlpha = 1.0;
    } else {
      this.reticleAlpha = 0.0;
      this.reticleWordIndex = -1;
      this.reticlePopProgress = 1.0;
    }

    if (this.reticleAlpha < 0.02) return;

    const popEase =
      this.reticlePopProgress < 1.0 ? Math.sin(this.reticlePopProgress * Math.PI) : 0.0;
    const popScale = 1.0 + popEase * 0.42;

    ctx.save();
    ctx.translate(this.reticleX, this.reticleY);
    ctx.scale(popScale, popScale);
    ctx.globalAlpha = this.reticleAlpha;

    const ringRadius =
      30 + (this.reducedMotion ? 0 : Math.sin(time * 3) * 2.2) + this.beat * 4.5 + popEase * 8;
    ctx.strokeStyle = this.lightMode
      ? `rgba(${pr}, ${pg}, ${pb}, 0.48)`
      : 'rgba(244, 242, 237, 0.48)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(0, 0, ringRadius, 0, Math.PI * 2);
    ctx.stroke();

    const pulse = this.reducedMotion ? 1.0 : 1.0 + Math.sin(time * 4) * 0.08 + this.beat * 0.14;
    const spikeLen = 54 * pulse;
    const spikeWidth = 4.6;

    ctx.fillStyle = this.lightMode ? '#111114' : '#F4F2ED';
    ctx.shadowColor = `rgba(${pr}, ${pg}, ${pb}, ${this.lightMode ? 0.28 : 0.88})`;
    ctx.shadowBlur = this.lightMode ? 12 : 24;

    this.drawDiamondFlare(ctx, 0, 0, spikeLen, spikeWidth);
    this.drawDiamondFlare(ctx, 0, 0, spikeWidth, spikeLen);

    ctx.save();
    ctx.rotate(Math.PI / 4);
    this.drawDiamondFlare(ctx, 0, 0, spikeLen * 0.46, spikeWidth * 0.72);
    this.drawDiamondFlare(ctx, 0, 0, spikeWidth * 0.72, spikeLen * 0.46);
    ctx.restore();

    const coreGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, 18);
    if (this.lightMode) {
      coreGrad.addColorStop(0, '#111114');
      coreGrad.addColorStop(0.45, `rgba(${pr}, ${pg}, ${pb}, 0.55)`);
      coreGrad.addColorStop(1, 'rgba(17, 17, 20, 0)');
    } else {
      coreGrad.addColorStop(0, '#F4F2ED');
      coreGrad.addColorStop(0.42, `rgba(${pr}, ${pg}, ${pb}, 0.8)`);
      coreGrad.addColorStop(1, 'rgba(214, 185, 140, 0)');
    }
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawDiamondFlare(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    w: number,
    h: number,
  ): void {
    ctx.beginPath();
    ctx.moveTo(cx, cy - h);
    ctx.lineTo(cx + w, cy);
    ctx.lineTo(cx, cy + h);
    ctx.lineTo(cx - w, cy);
    ctx.closePath();
    ctx.fill();
  }
}
