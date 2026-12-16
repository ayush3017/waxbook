import './style.css';
import { initAds } from './services/ads';
import { triggerStampPress } from './services/haptics';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;

void initAds();

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = window.innerWidth * dpr;
  canvas.height = window.innerHeight * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawPlaceholder();
}

function drawPlaceholder() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  ctx.fillStyle = '#f6f1e7';
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = '#00b4d8';
  ctx.beginPath();
  ctx.arc(w / 2 - 28, h / 2 - 20, 42, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ff3b8d';
  ctx.beginPath();
  ctx.arc(w / 2 + 28, h / 2 - 20, 42, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffd60a';
  ctx.beginPath();
  ctx.arc(w / 2, h / 2 - 58, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = '#1c1917';
  ctx.font = '800 28px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('CHROMA PRESS', w / 2, h / 2 + 64);

  ctx.fillStyle = '#78716c';
  ctx.font = '500 14px system-ui, sans-serif';
  ctx.fillText('Repo ready — tap to test stamp thump', w / 2, h / 2 + 92);
}

canvas.addEventListener('pointerdown', () => {
  void triggerStampPress();
});

window.addEventListener('resize', resize);
resize();
