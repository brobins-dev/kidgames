// Reads a packed picture (made by scripts/make-paint-pictures.py) and turns it into shapes that stay sharp at any zoom.

export interface Border { a: number; b: number; line: Int16Array } // the pieces either side (-1 is outside), and the points along it
export interface Piece { paint: number; x: number; y: number; r: number; box: [number, number, number, number]; path: Path2D; borders: number[] }
export interface Picture { w: number; h: number; paints: string[]; dark: boolean[]; pieces: Piece[]; borders: Border[] }

type Pen = Pick<Path2D, 'moveTo' | 'lineTo' | 'quadraticCurveTo'>;

/** Draws along a border, rounding gentle bends and keeping sharp corners sharp. */
export function trace(pen: Pen, line: Int16Array, back: boolean, lift: boolean) {
  const n = line.length;
  const step = back ? -2 : 2;
  let i = back ? n - 2 : 0;
  let x = line[i];
  let y = line[i + 1];
  if (lift) pen.moveTo(x, y);
  for (let k = 2; k < n - 2; k += 2) {
    i += step;
    const cx = line[i];
    const cy = line[i + 1];
    const nx = line[i + step];
    const ny = line[i + step + 1];
    const inX = cx - x;
    const inY = cy - y;
    const outX = nx - cx;
    const outY = ny - cy;
    const inLen = Math.hypot(inX, inY) || 1;
    const outLen = Math.hypot(outX, outY) || 1;
    const turn = (inX * outX + inY * outY) / (inLen * outLen);
    const most = turn > 0.75 ? 60 : turn > 0.2 ? 6 : 2;
    const p = Math.min(0.5, most / inLen);
    const q = Math.min(0.5, most / outLen);
    pen.lineTo(cx - inX * p, cy - inY * p);
    pen.quadraticCurveTo(cx, cy, cx + outX * q, cy + outY * q);
    x = cx;
    y = cy;
  }
  pen.lineTo(line[back ? 0 : n - 2], line[back ? 1 : n - 1]);
}

export function unpack(data: Uint8Array): Picture {
  let at = 0;
  const num = () => {
    let v = 0;
    let shift = 0;
    let byte;
    do {
      byte = data[at++];
      v |= (byte & 127) << shift;
      shift += 7;
    } while (byte > 127);
    return v;
  };
  const signed = () => {
    const v = num();
    return v & 1 ? -(v + 1) / 2 : v / 2;
  };
  const small = () => (data[at++] << 24) >> 24;

  const w = num();
  const h = num();
  const paintCount = num();
  const pieceCount = num();
  const borderCount = num();
  const paints: string[] = [];
  const dark: boolean[] = [];
  for (let i = 0; i < paintCount; i++) {
    const rgb = [data[at++], data[at++], data[at++]];
    paints.push('#' + rgb.map((v) => v.toString(16).padStart(2, '0')).join(''));
    const light = rgb.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
    dark.push(0.2126 * light[0] + 0.7152 * light[1] + 0.0722 * light[2] < 0.18);
  }
  const pieces: Piece[] = [];
  for (let i = 0; i < pieceCount; i++) pieces.push({ paint: data[at++], x: 0, y: 0, r: 0, box: [w, h, 0, 0], path: new Path2D(), borders: [] });
  let x = 0;
  let y = 0;
  for (const piece of pieces) {
    piece.x = x += signed();
    piece.y = y += signed();
    piece.r = data[at++] / 4;
  }
  const borders: Border[] = [];
  x = y = 0;
  let a = 0;
  for (let i = 0; i < borderCount; i++) {
    const head = num();
    if (head & 1) {
      x += signed();
      y += signed();
    }
    a += signed();
    const b = a + signed();
    const line = new Int16Array((head >> 1) * 2 + 2);
    line[0] = x;
    line[1] = y;
    for (let k = 2; k < line.length; k += 2) {
      let byte;
      do {
        byte = data[at++];
        if (byte < 225) {
          x += Math.floor(byte / 15) - 7;
          y += (byte % 15) - 7;
        } else {
          x += small();
          y += small();
        }
      } while (byte === 254);
      line[k] = x;
      line[k + 1] = y;
    }
    borders.push({ a: a - 1, b: b - 1, line });
    for (const side of [a - 1, b - 1]) if (side >= 0) pieces[side].borders.push(i);
  }
  for (const piece of pieces) outline(piece, borders);
  return { w, h, paints, dark, pieces, borders };
}

/** Joins a piece's borders end to end into closed loops. */
function outline(piece: Piece, borders: Border[]) {
  const ends = new Map<number, number[]>();
  const key = (line: Int16Array, last: boolean) => (last ? line[line.length - 2] * 4096 + line[line.length - 1] : line[0] * 4096 + line[1]);
  const box = piece.box;
  for (const i of piece.borders) {
    const { line } = borders[i];
    for (const k of [key(line, false), key(line, true)]) ends.set(k, [...(ends.get(k) ?? []), i]);
    for (let k = 0; k < line.length; k += 2) {
      box[0] = Math.min(box[0], line[k]);
      box[1] = Math.min(box[1], line[k + 1]);
      box[2] = Math.max(box[2], line[k]);
      box[3] = Math.max(box[3], line[k + 1]);
    }
  }
  const left = new Set(piece.borders);
  for (const first of piece.borders) {
    if (!left.has(first)) continue;
    let i: number | undefined = first;
    let from = key(borders[first].line, false);
    let lift = true;
    while (i !== undefined) {
      left.delete(i);
      const { line } = borders[i];
      const back = key(line, false) !== from;
      trace(piece.path, line, back, lift);
      lift = false;
      from = key(line, !back);
      i = ends.get(from)!.find((k) => left.has(k));
    }
    piece.path.closePath();
  }
}

// Which pieces are painted, saved as a short string: one bit each.
export function toText(painted: Uint8Array) {
  let bytes = '';
  for (let i = 0; i < painted.length; i += 8) {
    let byte = 0;
    for (let k = 0; k < 8; k++) if (painted[i + k]) byte |= 1 << k;
    bytes += String.fromCharCode(byte);
  }
  return btoa(bytes);
}
export function fromText(text: string, count: number) {
  const painted = new Uint8Array(count);
  try {
    const bytes = atob(text);
    for (let i = 0; i < count; i++) painted[i] = (bytes.charCodeAt(i >> 3) >> (i & 7)) & 1;
  } catch {
    // Not something we saved. Start with a blank picture.
  }
  return painted;
}
