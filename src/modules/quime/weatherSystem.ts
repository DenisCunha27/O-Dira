import type { TimeOfDay, WeatherKind } from './types';

export const WEATHER_ORDER: ReadonlyArray<WeatherKind> = [
  'clear',
  'cloudy',
  'rain',
  'storm',
  'petals',
  'fog',
  'snow',
];

export const WEATHER_META: Record<WeatherKind, { label: string }> = {
  clear: { label: 'Ensolarado' },
  cloudy: { label: 'Nublado' },
  rain: { label: 'Chuva' },
  storm: { label: 'Tempestade' },
  petals: { label: 'Pétalas ao Vento' },
  fog: { label: 'Neblina' },
  snow: { label: 'Neve Leve' },
};

export function rollNextWeather(current: WeatherKind): WeatherKind {
  const weighted: ReadonlyArray<WeatherKind> = [
    'clear',
    'clear',
    'petals',
    'petals',
    'cloudy',
    'rain',
    'rain',
    'fog',
    'snow',
    'storm',
  ];
  const pool = weighted.filter((w) => w !== current);
  return pool[Math.floor(Math.random() * pool.length)] ?? 'clear';
}

interface WeatherParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
  variant: number;
}

interface RainSplash {
  x: number;
  y: number;
  timer: number;
  maxTime: number;
}

/**
 * Motor leve de partículas e iluminação pixel-cozy no Canvas para os 7 climas externos.
 * REGRA ESTRITA: nunca renderiza partículas nem atmosfera climática externa em mapas internos (`isIndoor === true`).
 */
export class PixelWeatherSystem {
  private weather: WeatherKind = 'clear';
  private particles: WeatherParticle[] = [];
  private splashes: RainSplash[] = [];
  private flashTimer = 6.5;
  private flashAlpha = 0;
  private worldW = 1728;
  private worldH = 1152;

  configureWorld(widthPx: number, heightPx: number): void {
    this.worldW = Math.max(384, widthPx);
    this.worldH = Math.max(384, heightPx);
    this.rebuildParticles();
  }

  setWeather(next: WeatherKind): void {
    if (this.weather === next && this.particles.length > 0) return;
    this.weather = next;
    this.flashAlpha = 0;
    this.flashTimer = 5 + Math.random() * 6;
    this.rebuildParticles();
  }

  getWeather(): WeatherKind {
    return this.weather;
  }

  private rebuildParticles(): void {
    this.particles = [];
    this.splashes = [];
    const count =
      this.weather === 'storm'
        ? 110
        : this.weather === 'rain'
          ? 78
          : this.weather === 'snow'
            ? 64
            : this.weather === 'petals'
              ? 46
              : this.weather === 'clear'
                ? 24
                : this.weather === 'fog'
                  ? 14
                  : 10;

    for (let i = 0; i < count; i++) {
      this.particles.push(this.spawnParticle(i, true));
    }
  }

  private spawnParticle(seed: number, randomY: boolean): WeatherParticle {
    const x = Math.random() * this.worldW;
    const y = randomY ? Math.random() * this.worldH : -12 - Math.random() * 48;

    if (this.weather === 'rain' || this.weather === 'storm') {
      const heavy = this.weather === 'storm';
      return {
        x,
        y,
        vx: heavy ? -145 : -92,
        vy: heavy ? 490 + (seed % 5) * 28 : 370 + (seed % 4) * 24,
        size: heavy ? 11 : 8,
        phase: seed * 0.7,
        variant: seed % 3,
      };
    }

    if (this.weather === 'snow') {
      return {
        x,
        y,
        vx: -14 + (seed % 5) * 5,
        vy: 34 + (seed % 4) * 9,
        size: seed % 3 === 0 ? 3 : 2,
        phase: seed * 0.9,
        variant: seed % 2,
      };
    }

    if (this.weather === 'petals') {
      return {
        x,
        y,
        vx: 38 + (seed % 4) * 10,
        vy: 28 + (seed % 3) * 10,
        size: 3,
        phase: seed * 1.1,
        variant: seed % 3, // 0=pink petal, 1=soft sakura, 2=warm leaf
      };
    }

    if (this.weather === 'fog' || this.weather === 'cloudy') {
      return {
        x,
        y: Math.random() * this.worldH,
        vx: this.weather === 'fog' ? 14 + (seed % 3) * 5 : 18 + (seed % 3) * 4,
        vy: 0,
        size: 160 + (seed % 4) * 56,
        phase: seed * 1.3,
        variant: seed % 2,
      };
    }

    // clear (motes / sun dust)
    return {
      x,
      y: Math.random() * this.worldH,
      vx: -6 + (seed % 5) * 3,
      vy: -5 + (seed % 3) * 4,
      size: 2,
      phase: seed * 0.85,
      variant: seed % 2,
    };
  }

  update(dt: number, elapsedSec: number, isIndoor: boolean): void {
    if (isIndoor) return;

    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (this.weather === 'snow') {
        p.x += (p.vx + Math.sin(elapsedSec * 1.8 + p.phase) * 16) * dt;
        p.y += p.vy * dt;
      } else if (this.weather === 'petals') {
        p.x += (p.vx + Math.cos(elapsedSec * 2.1 + p.phase) * 20) * dt;
        p.y += (p.vy + Math.sin(elapsedSec * 2.5 + p.phase) * 9) * dt;
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }

      if (p.y > this.worldH + 16) {
        if (
          (this.weather === 'rain' || this.weather === 'storm') &&
          this.splashes.length < 36 &&
          Math.random() < 0.45
        ) {
          this.splashes.push({
            x: ((p.x % this.worldW) + this.worldW) % this.worldW,
            y: Math.random() * this.worldH,
            timer: 0,
            maxTime: 0.22,
          });
        }
        p.y = -12;
        p.x = Math.random() * this.worldW;
      } else if (p.y < -24) {
        p.y = this.worldH + 12;
      }

      if (p.x > this.worldW + p.size) {
        p.x = -p.size;
      } else if (p.x < -p.size) {
        p.x = this.worldW + p.size * 0.5;
      }
    }

    if (this.weather === 'rain' || this.weather === 'storm') {
      if (this.splashes.length < 30 && Math.random() < (this.weather === 'storm' ? 0.65 : 0.4)) {
        this.splashes.push({
          x: Math.random() * this.worldW,
          y: Math.random() * this.worldH,
          timer: 0,
          maxTime: 0.22,
        });
      }
      for (let i = this.splashes.length - 1; i >= 0; i--) {
        this.splashes[i].timer += dt;
        if (this.splashes[i].timer >= this.splashes[i].maxTime) {
          this.splashes.splice(i, 1);
        }
      }
    }

    if (this.weather === 'storm') {
      if (this.flashAlpha > 0) {
        this.flashAlpha = Math.max(0, this.flashAlpha - dt * 0.65);
      }
      this.flashTimer -= dt;
      if (this.flashTimer <= 0) {
        const reducedMotion =
          typeof window !== 'undefined' &&
          window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        this.flashAlpha = reducedMotion ? 0 : 0.17;
        this.flashTimer = 7.5 + Math.random() * 6.5;
      }
    }
  }

  render(
    ctx: CanvasRenderingContext2D,
    elapsedSec: number,
    timeOfDay: TimeOfDay,
    isIndoor: boolean
  ): void {
    // REGRA ESTRITA: clima externo NUNCA renderiza dentro de casas ou hotel
    if (isIndoor) return;

    // 1. Atmosfera climática sutil sobre o mundo externo
    if (this.weather === 'clear' && timeOfDay !== 'noite') {
      ctx.fillStyle =
        timeOfDay === 'manha'
          ? 'rgba(255, 240, 178, 0.07)'
          : 'rgba(255, 196, 118, 0.08)';
      ctx.fillRect(0, 0, this.worldW, this.worldH);
    } else if (this.weather === 'cloudy') {
      ctx.fillStyle = 'rgba(71, 85, 105, 0.18)';
      ctx.fillRect(0, 0, this.worldW, this.worldH);
    } else if (this.weather === 'rain') {
      ctx.fillStyle = 'rgba(30, 58, 95, 0.22)';
      ctx.fillRect(0, 0, this.worldW, this.worldH);
    } else if (this.weather === 'storm') {
      ctx.fillStyle = 'rgba(17, 24, 52, 0.34)';
      ctx.fillRect(0, 0, this.worldW, this.worldH);
    } else if (this.weather === 'fog') {
      ctx.fillStyle = 'rgba(203, 213, 225, 0.18)';
      ctx.fillRect(0, 0, this.worldW, this.worldH);
    } else if (this.weather === 'snow') {
      ctx.fillStyle = 'rgba(186, 230, 253, 0.10)';
      ctx.fillRect(0, 0, this.worldW, this.worldH);
    }

    // 2. Sombras/faixas ou partículas em pixel-art nítido
    if (this.weather === 'cloudy') {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.11)';
      for (const p of this.particles) {
        const px = Math.round(p.x);
        const py = Math.round(p.y);
        const w = p.size;
        const h = Math.round(p.size * 0.42);
        ctx.fillRect(px + 12, py, w - 24, h);
        ctx.fillRect(px, py + 8, w, h - 16);
      }
      return;
    }

    if (this.weather === 'fog') {
      for (const p of this.particles) {
        const px = Math.round(p.x);
        const py = Math.round(p.y);
        const w = p.size + 80;
        ctx.fillStyle = p.variant === 0 ? 'rgba(226, 232, 240, 0.14)' : 'rgba(203, 213, 225, 0.11)';
        ctx.fillRect(px, py, w, 18);
        ctx.fillRect(px + 16, py - 6, w - 32, 6);
        ctx.fillRect(px + 20, py + 18, w - 40, 6);
      }
      return;
    }

    if (this.weather === 'rain' || this.weather === 'storm') {
      // Respingos no chão (pixel ripples)
      ctx.fillStyle = 'rgba(186, 230, 253, 0.55)';
      for (const s of this.splashes) {
        const sx = Math.round(s.x);
        const sy = Math.round(s.y);
        const wide = s.timer > s.maxTime * 0.5;
        if (wide) {
          ctx.fillRect(sx - 3, sy, 2, 1);
          ctx.fillRect(sx + 2, sy, 2, 1);
          ctx.fillRect(sx - 1, sy + 1, 3, 1);
        } else {
          ctx.fillRect(sx - 1, sy, 3, 2);
        }
      }

      // Traços inclinados em degraus de pixel
      ctx.fillStyle =
        this.weather === 'storm'
          ? 'rgba(186, 230, 253, 0.68)'
          : 'rgba(147, 197, 253, 0.58)';
      for (const p of this.particles) {
        const px = Math.round(p.x);
        const py = Math.round(p.y);
        ctx.fillRect(px, py, 2, 3);
        ctx.fillRect(px - 1, py + 3, 2, 3);
        if (p.size > 9) {
          ctx.fillRect(px - 2, py + 6, 2, 3);
        }
      }

      if (this.weather === 'storm' && this.flashAlpha > 0.005) {
        ctx.fillStyle = `rgba(224, 242, 254, ${this.flashAlpha.toFixed(3)})`;
        ctx.fillRect(0, 0, this.worldW, this.worldH);
      }
      return;
    }

    if (this.weather === 'snow') {
      for (const p of this.particles) {
        const px = Math.round(p.x);
        const py = Math.round(p.y);
        ctx.fillStyle = p.variant === 0 ? 'rgba(255, 255, 255, 0.88)' : 'rgba(224, 242, 254, 0.72)';
        ctx.fillRect(px, py, p.size, p.size);
      }
      return;
    }

    if (this.weather === 'petals') {
      for (const p of this.particles) {
        const px = Math.round(p.x);
        const py = Math.round(p.y);
        const flip = Math.sin(elapsedSec * 3 + p.phase) > 0;
        if (p.variant === 2) {
          // Folha outonal pixelada
          ctx.fillStyle = '#f59e0b';
          ctx.fillRect(px, py, flip ? 3 : 2, flip ? 2 : 3);
          ctx.fillStyle = '#fde68a';
          ctx.fillRect(px, py, 1, 1);
        } else {
          // Pétala de cerejeira pixelada
          ctx.fillStyle = p.variant === 0 ? '#f472b6' : '#fb7185';
          ctx.fillRect(px, py, flip ? 3 : 2, flip ? 2 : 3);
          ctx.fillStyle = '#fce7f3';
          ctx.fillRect(px + 1, py, 1, 1);
        }
      }
      return;
    }

    // clear (poeira dourada sutil durante o dia)
    if (timeOfDay !== 'noite') {
      for (const p of this.particles) {
        const alpha = 0.18 + (Math.sin(elapsedSec * 2.2 + p.phase) * 0.5 + 0.5) * 0.35;
        ctx.fillStyle = `rgba(254, 243, 199, ${alpha.toFixed(2)})`;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), 2, 2);
      }
    }
  }
}
