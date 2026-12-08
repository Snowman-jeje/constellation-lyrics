import type { LyricLine } from '../types/music';
import { resolveLineWords } from './lyricTiming';

export interface WordNode {
  index: number;
  word: string;
  start: number;
  end: number;
  x: number;
  y: number;
  baseX: number;
  baseY: number;
  phase: number;
  revealed: boolean;
  revealProgress: number;
  active: boolean;
  activeScale: number;
  emphasisScale: number;
  isEmphasized: boolean;
  glowIntensity: number;
}

export interface WordRevealEvent {
  x: number;
  y: number;
  emphasized: boolean;
}

export interface OutgoingWordNode extends WordNode {
  vx: number;
  vy: number;
}

export interface ConstellationEdge {
  from: number;
  to: number;
  progress: number;
  isFacet?: boolean;
}

export interface AmbientStar {
  x: number;
  y: number;
  size: number;
  alpha: number;
  twinkleSpeed: number;
  phase: number;
}

export class ConstellationManager {
  currentLineIndex = -1;
  words: WordNode[] = [];
  edges: ConstellationEdge[] = [];
  activeWordIndex = -1;
  currentCadence = 2.0;

  outgoingWords: OutgoingWordNode[] = [];
  outgoingEdges: ConstellationEdge[] = [];
  outgoingAlpha = 0.0;

  ambientStars: AmbientStar[] = [];
  private revealedEvents: WordRevealEvent[] = [];
  private layoutWidth = 0;
  private layoutHeight = 0;
  private lastPatternType = -1;

  constructor() {
    this.initAmbientStars(95);
  }

  initAmbientStars(count: number): void {
    this.ambientStars = [];
    for (let i = 0; i < count; i++) {
      this.ambientStars.push({
        x: Math.random(),
        y: Math.random(),
        size: Math.random() * 2.3 + 1.0,
        alpha: Math.random() * 0.65 + 0.2,
        twinkleSpeed: Math.random() * 0.025 + 0.008,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  rescaleLayout(width: number, height: number): void {
    if (
      this.layoutWidth > 0 &&
      this.layoutHeight > 0 &&
      width > 0 &&
      height > 0 &&
      (width !== this.layoutWidth || height !== this.layoutHeight)
    ) {
      const sx = width / this.layoutWidth;
      const sy = height / this.layoutHeight;
      for (const w of this.words) {
        w.baseX *= sx;
        w.baseY *= sy;
        w.x *= sx;
        w.y *= sy;
      }
      for (const w of this.outgoingWords) {
        w.baseX *= sx;
        w.baseY *= sy;
        w.x *= sx;
        w.y *= sy;
      }
    }
    this.layoutWidth = width;
    this.layoutHeight = height;
  }

  setLine(
    lineData: LyricLine | null,
    width: number,
    height: number,
    nextLineStart?: number,
  ): void {
    this.layoutWidth = width;
    this.layoutHeight = height;

    if (!lineData) {
      this.triggerOutgoing();
      this.words = [];
      this.edges = [];
      this.currentLineIndex = -1;
      this.activeWordIndex = -1;
      return;
    }

    const resolvedWords = resolveLineWords(lineData, nextLineStart);
    if (resolvedWords.length === 0) {
      this.triggerOutgoing();
      this.words = [];
      this.edges = [];
      this.currentLineIndex = -1;
      this.activeWordIndex = -1;
      return;
    }

    if (this.currentLineIndex === lineData.line_index) return;

    this.triggerOutgoing();
    this.currentLineIndex = lineData.line_index;

    const rawWords = resolvedWords.filter((w) => (w.word || '').trim().length > 0);
    const count = rawWords.length;

    const lineStart = lineData.start_time || 0;
    const lineEnd = lineData.end_time || nextLineStart || lineStart + 4.0;
    const lineDuration = Math.max(0.6, lineEnd - lineStart);
    const cadence = count / lineDuration;
    this.currentCadence = cadence;

    const minX = width * 0.085;
    const maxX = width * 0.93;
    const minY = height * 0.11;
    const maxY = height * 0.80;
    const centerY = height * 0.455;

    const spanX = Math.max(120, maxX - minX);
    const spanY = Math.max(100, maxY - minY);

    let hash = lineData.line_index * 2654435761;
    for (let i = 0; i < lineData.text.length; i++) {
      hash = (hash << 5) - hash + lineData.text.charCodeAt(i);
      hash |= 0;
    }

    const prng = (seed: number) => {
      let t = (seed += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };

    let patternType = Math.abs(hash) % 5;
    if (patternType === this.lastPatternType) {
      patternType = (patternType + 1 + (Math.abs(hash >> 2) % 4)) % 5;
    }
    this.lastPatternType = patternType;
    const centerX = minX + spanX * 0.5;

    // Celestial templates for Pattern 4 (True 2D Astronomical Constellations)
    const getConstellationAnchor = (p: number, rot: number) => {
      // 4 IAU-inspired 2D celestial silhouettes
      const subType = Math.abs(hash >> 3) % 4;
      let rx = 0;
      let ry = 0;
      if (subType === 0) {
        // Cygnus / Northern Cross (Center, North, South, East, West)
        const crossAnchors = [
          { x: 0, y: -0.42 }, // North
          { x: 0, y: 0 },     // Center
          { x: -0.38, y: -0.05 }, // West wing
          { x: 0.38, y: -0.05 },  // East wing
          { x: 0, y: 0.40 },  // South
        ];
        const seg = Math.min(crossAnchors.length - 2, Math.floor(p * (crossAnchors.length - 1)));
        const t = (p * (crossAnchors.length - 1)) - seg;
        rx = crossAnchors[seg].x + t * (crossAnchors[seg + 1].x - crossAnchors[seg].x);
        ry = crossAnchors[seg].y + t * (crossAnchors[seg + 1].y - crossAnchors[seg].y);
      } else if (subType === 1) {
        // Orion Hourglass Belt
        const orionAnchors = [
          { x: -0.32, y: -0.38 }, // Betelgeuse
          { x: 0.32, y: -0.34 },  // Bellatrix
          { x: -0.10, y: -0.02 }, // Belt 1
          { x: 0.10, y: 0.02 },   // Belt 2
          { x: -0.28, y: 0.38 },  // Saiph
          { x: 0.30, y: 0.36 },   // Rigel
        ];
        const seg = Math.min(orionAnchors.length - 2, Math.floor(p * (orionAnchors.length - 1)));
        const t = (p * (orionAnchors.length - 1)) - seg;
        rx = orionAnchors[seg].x + t * (orionAnchors[seg + 1].x - orionAnchors[seg].x);
        ry = orionAnchors[seg].y + t * (orionAnchors[seg + 1].y - orionAnchors[seg].y);
      } else if (subType === 2) {
        // Corona Borealis (Celestial Crown Arc)
        const arcTheta = Math.PI * 0.15 + p * Math.PI * 0.70;
        rx = Math.cos(arcTheta) * 0.42;
        ry = Math.sin(arcTheta) * 0.38 - 0.12;
      } else {
        // Cassiopeia / Asymmetric Stellar Zigzag
        const cassAnchors = [
          { x: -0.38, y: -0.30 },
          { x: -0.16, y: 0.32 },
          { x: 0.04, y: -0.20 },
          { x: 0.22, y: 0.28 },
          { x: 0.40, y: -0.26 },
        ];
        const seg = Math.min(cassAnchors.length - 2, Math.floor(p * (cassAnchors.length - 1)));
        const t = (p * (cassAnchors.length - 1)) - seg;
        rx = cassAnchors[seg].x + t * (cassAnchors[seg + 1].x - cassAnchors[seg].x);
        ry = cassAnchors[seg].y + t * (cassAnchors[seg + 1].y - cassAnchors[seg].y);
      }
      return {
        x: rx * Math.cos(rot) - ry * Math.sin(rot),
        y: rx * Math.sin(rot) + ry * Math.cos(rot),
      };
    };

    const newWords: WordNode[] = [];
    for (let i = 0; i < count; i++) {
      const w = rawWords[i];
      const r1 = prng(hash + i * 19);
      const r2 = prng(hash + i * 37);
      const progress = count > 1 ? i / (count - 1) : 0.5;

      let posX = centerX;
      let posY = centerY;

      if (count === 1) {
        posX = centerX;
        posY = centerY;
      } else if (patternType === 0) {
        // Pattern 0: Spiral Nebula (Full-Canvas 360-degree Elliptical Galactic Whirl)
        const dir = hash % 2 === 0 ? 1 : -1;
        const totalRevolutions = 1.45 + 0.55 * prng(hash + 11);
        const theta0 = prng(hash + 3) * Math.PI * 2;
        const theta = theta0 + dir * progress * Math.PI * 2 * totalRevolutions;
        const radialScale = 0.16 + 0.84 * Math.pow(progress, 0.78);

        posX = centerX + Math.cos(theta) * (spanX * 0.46) * radialScale;
        posY = centerY + Math.sin(theta) * (spanY * 0.47) * radialScale;
      } else if (patternType === 1) {
        // Pattern 1: Astrolabe Dual Orbits (Full-Canvas tilted concentric rings)
        const tiltAngle = prng(hash + 5) * Math.PI;
        const trackTier = i % 2 === 0 ? 0.72 : 1.06;
        const a = spanX * 0.44 * trackTier;
        const b = spanY * 0.44 * trackTier;
        const orbitDir = (hash >> 1) % 2 === 0 ? 1 : -1;
        const orbitAngle = prng(hash + 7) * Math.PI * 2 + orbitDir * progress * Math.PI * 2;
        const rawX = Math.cos(orbitAngle) * a;
        const rawY = Math.sin(orbitAngle) * b;

        posX = centerX + rawX * Math.cos(tiltAngle) - rawY * Math.sin(tiltAngle);
        posY = centerY + rawX * Math.sin(tiltAngle) + rawY * Math.cos(tiltAngle);
      } else if (patternType === 2) {
        // Pattern 2: Diagonal/Vertical Shatter (Full-Canvas Isotropic 2D Vector with sharp zig-zag)
        const angle = ((hash % 16) / 16) * Math.PI * 2;
        const dirMainX = Math.cos(angle);
        const dirMainY = Math.sin(angle);
        const perpX = -dirMainY;
        const perpY = dirMainX;

        const reachX = spanX * 0.45;
        const reachY = spanY * 0.46;
        const distNorm = (progress - 0.5) * 2.0; // -1 to +1
        const zigAmp = (i % 2 === 0 ? -1 : 1) * (0.28 + 0.28 * r2);

        posX = centerX + dirMainX * distNorm * reachX + perpX * zigAmp * reachX * 0.65;
        posY = centerY + dirMainY * distNorm * reachY + perpY * zigAmp * reachY * 0.85;
      } else if (patternType === 3) {
        // Pattern 3: Polyhedral Facet Cluster (Full-Canvas Golden-Angle Star Crystal Lattice)
        const goldenAngle = Math.PI * (3 - Math.sqrt(5)); // ~137.5 degrees
        const radialScale = Math.sqrt((i + 1) / count);
        const theta = i * goldenAngle + prng(hash + 9) * Math.PI * 2;

        posX = centerX + Math.cos(theta) * (spanX * 0.47) * radialScale + (r1 - 0.5) * 24;
        posY = centerY + Math.sin(theta) * (spanY * 0.47) * radialScale + (r2 - 0.5) * 24;
      } else {
        // Pattern 4: True 2D Astronomical Constellations (Cygnus, Orion, Corona, Cassiopeia)
        const rot = prng(hash + 13) * Math.PI * 2;
        const anchor = getConstellationAnchor(progress, rot);
        posX = centerX + anchor.x * spanX * 1.08 + (r1 - 0.5) * 28;
        posY = centerY + anchor.y * spanY * 1.08 + (r2 - 0.5) * 28;
      }

      const targetX = Math.max(minX, Math.min(maxX, posX));
      const targetY = Math.max(minY, Math.min(maxY, posY));

      newWords.push({
        index: i,
        word: w.word,
        start: w.start,
        end: w.end,
        x: targetX,
        y: targetY,
        baseX: targetX,
        baseY: targetY,
        phase: r1 * Math.PI * 2,
        revealed: false,
        revealProgress: 0.0,
        active: false,
        activeScale: 1.0,
        emphasisScale: 1.0,
        isEmphasized: false,
        glowIntensity: 0.0,
      });
    }

    // 6-pass collision & elliptical margin relaxation solver
    for (let iter = 0; iter < 6; iter++) {
      for (let i = 0; i < count; i++) {
        for (let j = i + 1; j < count; j++) {
          const dx = newWords[j].x - newWords[i].x;
          const dy = newWords[j].y - newWords[i].y;

          const lenI = newWords[i].word.length;
          const lenJ = newWords[j].word.length;
          const reqX = Math.max(92, (lenI + lenJ) * 7.5 + 24);
          const reqY = 56;

          const normSq = (dx * dx) / (reqX * reqX) + (dy * dy) / (reqY * reqY);
          if (normSq < 1.0 && normSq > 0.00001) {
            const normDist = Math.sqrt(normSq);
            const overlap = (1.0 - normDist) * 0.5;
            const pushX = (((dx === 0 ? prng(hash + i) - 0.5 : dx) / normDist) * overlap);
            const pushY = (((dy === 0 ? prng(hash + j) - 0.5 : dy) / normDist) * overlap);

            newWords[i].x = Math.max(minX, Math.min(maxX, newWords[i].x - pushX));
            newWords[i].y = Math.max(minY, Math.min(maxY, newWords[i].y - pushY));
            newWords[j].x = Math.max(minX, Math.min(maxX, newWords[j].x + pushX));
            newWords[j].y = Math.max(minY, Math.min(maxY, newWords[j].y + pushY));

            newWords[i].baseX = newWords[i].x;
            newWords[i].baseY = newWords[i].y;
            newWords[j].baseX = newWords[j].x;
            newWords[j].baseY = newWords[j].y;
          }
        }
      }
    }

    const newEdges: ConstellationEdge[] = [];

    // 1. Primary lyric path (i -> i + 1)
    for (let i = 0; i < count - 1; i++) {
      newEdges.push({ from: i, to: i + 1, progress: 0.0, isFacet: false });
    }

    // 2. Secondary celestial facets (triangulation / nearest non-adjacent links)
    for (let i = 0; i < count; i++) {
      const candidates: { idx: number; dist: number }[] = [];
      for (let j = 0; j < count; j++) {
        if (i === j || j === i + 1 || j === i - 1) continue;
        const dx = newWords[i].x - newWords[j].x;
        const dy = newWords[i].y - newWords[j].y;
        const dist = Math.hypot(dx, dy);
        if (dist < Math.hypot(spanX, spanY) * 0.42) {
          candidates.push({ idx: j, dist });
        }
      }
      candidates.sort((a, b) => a.dist - b.dist);
      const maxFacets = Math.min(2, candidates.length);
      for (let k = 0; k < maxFacets; k++) {
        const targetIdx = candidates[k].idx;
        const exists = newEdges.some(
          (e) => (e.from === i && e.to === targetIdx) || (e.from === targetIdx && e.to === i),
        );
        if (!exists) {
          newEdges.push({ from: i, to: targetIdx, progress: 0.0, isFacet: true });
        }
      }
    }

    this.words = newWords;
    this.edges = newEdges;
  }

  consumeRevealedEvents(): WordRevealEvent[] {
    if (this.revealedEvents.length === 0) return [];
    const events = this.revealedEvents;
    this.revealedEvents = [];
    return events;
  }

  private triggerOutgoing(): void {
    const revealed = this.words.filter((w) => w.revealed && w.revealProgress > 0.1);
    if (revealed.length === 0) {
      this.outgoingWords = [];
      this.outgoingEdges = [];
      this.outgoingAlpha = 0.0;
      return;
    }

    const indexMap = new Map<number, number>();
    this.outgoingWords = revealed.map((w, idx) => {
      indexMap.set(w.index, idx);
      const angle = w.phase;
      return {
        ...w,
        vx: Math.cos(angle) * 10,
        vy: -12 - Math.abs(Math.sin(angle)) * 8,
      };
    });

    this.outgoingEdges = [];
    for (const edge of this.edges) {
      if (edge.progress <= 0.05) continue;
      const fromIdx = indexMap.get(edge.from);
      const toIdx = indexMap.get(edge.to);
      if (fromIdx !== undefined && toIdx !== undefined) {
        this.outgoingEdges.push({
          from: fromIdx,
          to: toIdx,
          progress: edge.progress,
          isFacet: edge.isFacet,
        });
      }
    }
    this.outgoingAlpha = 1.0;
  }

  update(currentPosition: number, dt: number, reducedMotion = false, beat = 0): void {
    const time = performance.now() * 0.001;

    if (this.outgoingAlpha > 0) {
      if (reducedMotion) {
        this.outgoingAlpha = 0.0;
        this.outgoingWords = [];
        this.outgoingEdges = [];
      } else {
        this.outgoingAlpha = Math.max(0, this.outgoingAlpha - dt / 0.55);
        for (const ow of this.outgoingWords) {
          ow.x += ow.vx * dt;
          ow.y += ow.vy * dt;
        }
        if (this.outgoingAlpha <= 0.01) {
          this.outgoingAlpha = 0.0;
          this.outgoingWords = [];
          this.outgoingEdges = [];
        }
      }
    }

    let activeIdx = -1;
    const cadence = this.currentCadence || 2.0;
    const agilityMultiplier = Math.max(1.0, Math.min(2.8, cadence / 2.2));

    for (let i = 0; i < this.words.length; i++) {
      const w = this.words[i];

      if (currentPosition >= w.start) {
        if (!w.revealed) {
          w.revealed = true;
          w.revealProgress = 1.0;

          if (!reducedMotion) {
            const wordDuration = Math.max(0, w.end - w.start);
            const isLast = i === this.words.length - 1;
            const isLongNote = isLast
              ? wordDuration >= 1.35 && wordDuration <= 4.5
              : wordDuration >= 1.2;

            const trimmed = w.word.trim();
            const hasExclaim = trimmed.includes('!');
            const lettersOnly = trimmed.replace(/[^a-zA-Z]/g, '');
            const isAllCaps = lettersOnly.length >= 2 && lettersOnly === lettersOnly.toUpperCase();
            const hasElongated = /(.)\1{2,}/i.test(lettersOnly);
            const isStrongBeat = beat >= 0.72;

            const emphasized =
              isLongNote || hasExclaim || isAllCaps || hasElongated || isStrongBeat;
            w.isEmphasized = emphasized;
            w.emphasisScale = emphasized ? 1.78 : 1.0;
            this.revealedEvents.push({ x: w.x, y: w.y, emphasized });
          } else {
            w.isEmphasized = false;
            w.emphasisScale = 1.0;
          }
        }
      } else if (currentPosition < w.start - 0.75) {
        // Only un-reveal if seeking backwards by more than 0.75s
        w.revealed = false;
        w.revealProgress = 0.0;
        w.isEmphasized = false;
        w.emphasisScale = 1.0;
      }

      if (currentPosition >= w.start && currentPosition <= w.end) {
        activeIdx = i;
      }

      if (reducedMotion) {
        w.x = w.baseX;
        w.y = w.baseY;
      } else {
        const amp = agilityMultiplier > 1.4 ? 2.4 : 3.8;
        w.x = w.baseX + Math.sin(time * 0.8 + w.phase) * amp;
        w.y = w.baseY + Math.cos(time * 0.7 + w.phase) * amp;
      }
    }

    if (activeIdx === -1 && this.words.length > 0) {
      for (let i = this.words.length - 1; i >= 0; i--) {
        if (this.words[i].revealed) {
          activeIdx = i;
          break;
        }
      }
    }

    this.activeWordIndex = activeIdx;

    for (let i = 0; i < this.words.length; i++) {
      const w = this.words[i];
      const isActive = i === activeIdx && w.revealed;
      w.active = isActive;
      w.activeScale = isActive ? 1.32 : 1.0;
      w.glowIntensity = isActive ? 1.0 : 0.0;
    }

    for (const edge of this.edges) {
      const wFrom = this.words[edge.from];
      const wTo = this.words[edge.to];
      edge.progress = wFrom && wTo && wFrom.revealed && wTo.revealed ? 1.0 : 0.0;
    }
  }

  getActiveWordPosition(): {
    x: number;
    y: number;
    word: string;
    wordIndex: number;
    lineIndex: number;
  } | null {
    if (this.activeWordIndex >= 0 && this.activeWordIndex < this.words.length) {
      const w = this.words[this.activeWordIndex];
      if (w.revealed) {
        return {
          x: w.x,
          y: w.y,
          word: w.word,
          wordIndex: this.activeWordIndex,
          lineIndex: this.currentLineIndex,
        };
      }
    }
    return null;
  }
}
