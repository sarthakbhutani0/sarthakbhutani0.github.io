/** Paints one moment of the 404 game. */
import { MODULE, seatAt, SEATS, type CatchGame } from "./game";

const LIT = "#2fd074";

interface Look {
  x: number;
  y: number;
  color: string;
  name: string;
  turn?: number;
  /** Below 1 is squashed, above 1 is stretched. */
  tall?: number;
  light?: string;
}

function drawModule(ctx: CanvasRenderingContext2D, size: number, font: string, { x, y, color, name, turn = 0, tall = 1, light = LIT }: Look) {
  const [w, h] = [size * MODULE.width, size * MODULE.height * 0.92];
  ctx.save();
  // The lower edge stays where it is when it's squashed.
  ctx.translate(x, y + ((1 - tall) * h) / 2);
  ctx.rotate(turn);
  ctx.scale(1 / Math.sqrt(tall), tall);
  ctx.fillStyle = "#f4f6fb";
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, size * 0.11);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(-w / 2 + size * 0.09, -h / 2 + size * 0.09, size * 0.15, h - size * 0.18, size * 0.06);
  ctx.fill();
  ctx.fillStyle = "#10151f";
  ctx.font = `600 ${size * 0.33}px ${font}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(name, -w / 2 + size * 0.34, size * 0.02, w - size * 0.66);
  ctx.fillStyle = light;
  ctx.beginPath();
  ctx.arc(w / 2 - size * 0.17, 0, size * 0.05, 0, 7);
  ctx.fill();
  ctx.restore();
}

/** Striped like everything that shouldn't be touched, and it blinks. */
function drawBomb(ctx: CanvasRenderingContext2D, size: number, x: number, y: number, turn: number, time: number, mono: string) {
  const [w, h] = [size * MODULE.width, size * MODULE.height * 0.92];
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, size * 0.11);
  ctx.fillStyle = "#f5b921";
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = "#10151f";
  ctx.lineWidth = size * 0.17;
  for (let i = -6; i < 8; i++) {
    ctx.beginPath();
    ctx.moveTo(i * size * 0.36, h);
    ctx.lineTo(i * size * 0.36 + h * 2, -h);
    ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = Math.floor(time * 10) % 2 ? "#e5262f" : "#8f1218";
  ctx.beginPath();
  ctx.roundRect(-w / 2 + size * 0.13, -h / 2 + size * 0.13, w - size * 0.26, h - size * 0.26, size * 0.06);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = `700 ${size * 0.31}px ${mono}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(":(){ :|:& };:", 0, size * 0.02, w - size * 0.4);
  ctx.restore();
}

function drawServer(ctx: CanvasRenderingContext2D, middle: number, top: number, width: number, height: number, lit: number) {
  ctx.fillStyle = "#3a4860";
  ctx.beginPath();
  ctx.roundRect(middle - width / 2, top, width, height, height * 0.12);
  ctx.fill();
  ctx.fillStyle = "#b9c4d8";
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.roundRect(middle + side * (width / 2 - height * 0.17) - height * 0.05, top + height * 0.2, height * 0.1, height * 0.6, height * 0.05);
    ctx.fill();
  }
  ctx.fillStyle = "#0b111d";
  ctx.beginPath();
  ctx.roundRect(middle - width / 2 + height * 0.36, top + height * 0.24, width - height * 0.72, height * 0.52, height * 0.08);
  ctx.fill();
  // One light for every bay that's taken.
  for (let i = 0; i < SEATS; i++) {
    ctx.fillStyle = i < lit ? LIT : "#46546d";
    ctx.beginPath();
    ctx.arc(middle - width * 0.33 + (i * width * 0.66) / (SEATS - 1), top + height / 2, height * 0.085, 0, 7);
    ctx.fill();
  }
}

const bounce = (age: number) => (age > 0.4 ? 1 : 1 - 0.3 * Math.exp(-age * 11) * Math.cos(age * 32));

export function draw(ctx: CanvasRenderingContext2D, game: CatchGame, fonts: { mono: string; text: string }) {
  const { width, height, size, deck, x } = game;
  ctx.clearRect(0, 0, width, height);
  ctx.save();
  if (game.shake > 0) ctx.translate(Math.sin(game.time * 90) * game.shake * 14, 0);

  // Full servers pile up behind the game, a new column when the old one gets tall.
  const [w, h] = [size * 2.6, size * 0.62];
  for (let i = 0; i < Math.min(game.boxes, 24); i++) {
    const column = Math.floor(i / 6);
    const side = column % 2 === 0 ? width - w * 0.62 - Math.floor(column / 2) * w * 1.08 : w * 0.62 + Math.floor(column / 2) * w * 1.08;
    drawServer(ctx, side, height - (i % 6 + 1) * h * 1.06, w, h, SEATS);
  }

  for (const splat of game.splats) {
    ctx.globalAlpha = Math.max(0, 1 - splat.age / 1.1);
    if (splat.bomb) {
      ctx.fillStyle = "#e5262f";
      ctx.beginPath();
      ctx.arc(splat.x, height - size * 0.2, size * (0.3 + splat.age * 1.6), 0, 7);
      ctx.fill();
    } else {
      drawModule(ctx, size, fonts.text, { x: splat.x, y: height - size * 0.3, color: splat.color, name: splat.name, turn: 0.14, light: "#ff5a55" });
    }
    ctx.globalAlpha = 1;
  }

  game.held.forEach(({ color, name, age }, seat) => {
    const place = seatAt(seat, size);
    drawModule(ctx, size, fonts.text, { x: x + place.x, y: deck - place.up, color, name, tall: bounce(age) });
  });
  drawServer(ctx, x, deck, game.boxWidth, size * 1.15, game.held.length);

  for (const faller of game.fallers) {
    if (faller.kind === "bomb") drawBomb(ctx, size, faller.x, faller.y, faller.turn, game.time, fonts.mono);
    // No server, no power.
    else drawModule(ctx, size, fonts.text, { ...faller, light: "#f5a524" });
  }
  ctx.restore();
}
