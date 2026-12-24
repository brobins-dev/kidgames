// The rules of chess, and the computer player's thinking. Written for this site.
// The board is 16 wide so a move off the edge is easy to spot: a square is on the
// board when (square & 0x88) is 0. Square 0 is a8, square 119 is h1.
// Pieces: 1 pawn, 2 knight, 3 bishop, 4 rook, 5 queen, 6 king. Black is negative.
export type Side = 1 | -1;
export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const LETTERS = ' pnbrqk';
const KNIGHT = [-33, -31, -18, -14, 14, 18, 31, 33];
const DIAGONAL = [-17, -15, 15, 17];
const STRAIGHT = [-16, -1, 1, 16];
const ALL = [...DIAGONAL, ...STRAIGHT];
const STEPS = [[], [], KNIGHT, DIAGONAL, STRAIGHT, ALL, ALL];

// A move is one number: from, to, what a pawn becomes, and what kind of move it is.
const EP = 1 << 17;
const CASTLE = 1 << 18;
const DOUBLE = 1 << 19;
export const fromOf = (m: number) => m & 127;
export const toOf = (m: number) => (m >> 7) & 127;
export const promoOf = (m: number) => (m >> 14) & 7;
export const isCastle = (m: number) => !!(m & CASTLE);
/** The square a taken piece stood on, which is not where a pawn taking "in passing" lands. */
export const takenAt = (m: number, side: Side) => (m & EP ? toOf(m) + 16 * side : toOf(m));
export const squareName = (s: number) => 'abcdefgh'[s & 7] + (8 - (s >> 4));

// Which castling rights are lost when a piece leaves or lands on a corner or king square
const RIGHTS = new Uint8Array(128).fill(15);
RIGHTS[0x70] = 15 - 2;
RIGHTS[0x77] = 15 - 1;
RIGHTS[0x74] = 15 - 3;
RIGHTS[0x00] = 15 - 8;
RIGHTS[0x07] = 15 - 4;
RIGHTS[0x04] = 15 - 12;

// Fixed random numbers that give every position its own fingerprint
let seed = 0x1f35a7bd;
const random = () => {
  seed ^= seed << 13;
  seed ^= seed >>> 17;
  seed ^= seed << 5;
  return seed | 0;
};
const table = (n: number) => Int32Array.from({ length: n }, random);
const PIECE_A = table(13 * 128);
const PIECE_B = table(13 * 128);
const CASTLE_A = table(16);
const CASTLE_B = table(16);
const EP_A = table(128);
const EP_B = table(128);
const SIDE_A = random();
const SIDE_B = random();

const VALUE = [0, 100, 320, 330, 500, 950, 0];
// How good each square is for each piece, from white's side. Kings have an endgame table too.
// prettier-ignore
const SQUARES: number[][] = [[],
  [0,0,0,0,0,0,0,0, 50,50,50,50,50,50,50,50, 12,14,22,32,32,22,14,12, 5,6,12,26,26,12,6,5, 0,2,8,22,22,4,0,0, 4,0,-4,4,4,-8,0,4, 4,8,8,-18,-18,10,10,4, 0,0,0,0,0,0,0,0],
  [-50,-40,-30,-30,-30,-30,-40,-50, -40,-20,0,2,2,0,-20,-40, -30,4,14,18,18,14,4,-30, -28,6,17,22,22,17,6,-28, -28,2,16,20,20,16,2,-28, -30,4,12,14,14,12,4,-30, -40,-20,0,4,4,0,-20,-40, -50,-36,-30,-28,-28,-30,-36,-50],
  [-20,-10,-10,-10,-10,-10,-10,-20, -10,2,0,0,0,0,2,-10, -10,0,6,10,10,6,0,-10, -10,8,6,14,14,6,8,-10, -10,2,14,12,12,14,2,-10, -10,10,10,8,8,10,10,-10, -10,12,2,4,4,2,12,-10, -20,-10,-14,-10,-10,-14,-10,-20],
  [2,2,4,6,6,4,2,2, 10,14,14,14,14,14,14,10, -4,0,2,2,2,2,0,-4, -5,0,0,2,2,0,0,-5, -5,0,0,2,2,0,0,-5, -5,0,0,2,2,0,0,-5, -5,0,0,4,4,0,0,-5, -2,0,5,9,9,5,0,-2],
  [-20,-10,-8,-4,-4,-8,-10,-20, -10,-4,2,2,2,2,-4,-10, -8,2,5,6,6,5,2,-8, -4,1,6,7,7,6,1,-4, -4,1,6,7,7,6,1,-4, -8,3,5,4,4,4,2,-8, -10,0,4,2,2,2,0,-10, -18,-10,-8,0,-4,-10,-12,-20],
  [-50,-50,-50,-50,-50,-50,-50,-50, -50,-50,-50,-50,-50,-50,-50,-50, -45,-45,-45,-50,-50,-45,-45,-45, -40,-40,-45,-50,-50,-45,-40,-40, -30,-35,-40,-45,-45,-40,-35,-30, -12,-20,-25,-30,-30,-25,-20,-12, 12,14,-6,-14,-14,-6,16,14, 18,34,16,-4,0,8,36,20],
  [-50,-36,-26,-20,-20,-26,-36,-50, -28,-14,0,8,8,0,-14,-28, -20,6,20,28,28,20,6,-20, -20,8,28,38,38,28,8,-20, -22,4,24,34,34,24,4,-22, -24,-2,12,20,20,12,-2,-24, -32,-14,2,6,6,2,-14,-32, -50,-34,-24,-24,-24,-24,-34,-50],
];
const MIDDLE = new Int16Array(13 * 128);
const LATE = new Int16Array(13 * 128);
for (let p = 1; p <= 6; p++)
  for (let s = 0; s < 128; s++) {
    if (s & 0x88) continue;
    const at = (s >> 4) * 8 + (s & 7);
    const mirror = (7 - (s >> 4)) * 8 + (s & 7);
    MIDDLE[(p + 6) * 128 + s] = VALUE[p] + SQUARES[p][at];
    MIDDLE[(6 - p) * 128 + s] = -(VALUE[p] + SQUARES[p][mirror]);
    LATE[(p + 6) * 128 + s] = VALUE[p] + SQUARES[p === 6 ? 7 : p][at];
    LATE[(6 - p) * 128 + s] = -(VALUE[p] + SQUARES[p === 6 ? 7 : p][mirror]);
  }
const PHASE = [0, 0, 1, 1, 2, 4, 0];
const PASSED = [0, 90, 60, 36, 20, 10, 6, 0];

interface Before { move: number; taken: number; castle: number; ep: number; half: number; a: number; b: number }

export class Chess {
  board = new Int8Array(128);
  side: Side = 1;
  castle = 0;
  ep = -1;
  half = 0;
  king = { 1: 0, [-1]: 0 } as Record<Side, number>;
  a = 0;
  b = 0;
  middle = 0;
  late = 0;
  phase = 0;
  past: Before[] = [];

  constructor(fen = START) {
    const [rows, side, castle, ep, half] = fen.split(' ');
    let s = 0;
    for (const c of rows) {
      if (c === '/') s = (s & 0x70) + 16;
      else if (c >= '1' && c <= '8') s += Number(c);
      else {
        const kind = LETTERS.indexOf(c.toLowerCase());
        this.put(s++, c === c.toLowerCase() ? -kind : kind);
      }
      if (s & 8 && c !== '/') s = (s & 0x70) + 8;
    }
    if (side === 'b') this.turn();
    for (const [c, bit] of [['K', 1], ['Q', 2], ['k', 4], ['q', 8]] as const) if (castle.includes(c)) this.castle |= bit;
    this.a ^= CASTLE_A[this.castle];
    this.b ^= CASTLE_B[this.castle];
    if (ep && ep !== '-') this.setEp((8 - Number(ep[1])) * 16 + 'abcdefgh'.indexOf(ep[0]));
    this.half = Number(half ?? 0);
  }

  private put(s: number, piece: number) {
    this.board[s] = piece;
    const at = (piece + 6) * 128 + s;
    this.a ^= PIECE_A[at];
    this.b ^= PIECE_B[at];
    this.middle += MIDDLE[at];
    this.late += LATE[at];
    this.phase += PHASE[Math.abs(piece)];
    if (piece === 6) this.king[1] = s;
    if (piece === -6) this.king[-1] = s;
  }
  private lift(s: number) {
    const piece = this.board[s];
    this.board[s] = 0;
    const at = (piece + 6) * 128 + s;
    this.a ^= PIECE_A[at];
    this.b ^= PIECE_B[at];
    this.middle -= MIDDLE[at];
    this.late -= LATE[at];
    this.phase -= PHASE[Math.abs(piece)];
    return piece;
  }
  private turn() {
    this.side = -this.side as Side;
    this.a ^= SIDE_A;
    this.b ^= SIDE_B;
  }
  private setEp(s: number) {
    if (this.ep >= 0) {
      this.a ^= EP_A[this.ep];
      this.b ^= EP_B[this.ep];
    }
    this.ep = s;
    if (s >= 0) {
      this.a ^= EP_A[s];
      this.b ^= EP_B[s];
    }
  }

  /** Is this square attacked by that side? */
  attacked(s: number, by: Side) {
    const { board } = this;
    for (const d of by === 1 ? [15, 17] : [-15, -17]) if (!((s + d) & 0x88) && board[s + d] === by) return true;
    for (const d of KNIGHT) if (!((s + d) & 0x88) && board[s + d] === 2 * by) return true;
    for (let i = 0; i < 8; i++) {
      const d = ALL[i];
      let t = s + d;
      if (!(t & 0x88) && board[t] === 6 * by) return true;
      while (!(t & 0x88)) {
        const p = board[t] * by;
        if (p) {
          if (p === 5 || p === (i < 4 ? 3 : 4)) return true;
          break;
        }
        t += d;
      }
    }
    return false;
  }
  inCheck(side: Side = this.side) {
    return this.attacked(this.king[side], -side as Side);
  }

  /** Every move, including some that would leave the king in check. */
  private moves(capturesOnly = false) {
    const { board, side } = this;
    const list: number[] = [];
    for (let s = 0; s < 120; s++) {
      if (s & 0x88) {
        s += 7;
        continue;
      }
      const piece = board[s] * side;
      if (piece <= 0) continue;
      if (piece === 1) {
        const ahead = s - 16 * side;
        const last = (ahead >> 4) === (side === 1 ? 0 : 7);
        const add = (to: number, kind = 0) => {
          if (!last) list.push(s | (to << 7) | kind);
          else for (const p of [5, 2, 4, 3]) list.push(s | (to << 7) | (p << 14));
        };
        for (const to of [ahead - 1, ahead + 1]) {
          if (to & 0x88) continue;
          if (board[to] * side < 0) add(to);
          else if (to === this.ep) add(to, EP);
        }
        if (!board[ahead] && (!capturesOnly || last)) {
          add(ahead);
          const two = ahead - 16 * side;
          if ((s >> 4) === (side === 1 ? 6 : 1) && !board[two]) add(two, DOUBLE);
        }
        continue;
      }
      for (const d of STEPS[piece]) {
        let to = s + d;
        while (!(to & 0x88)) {
          const there = board[to] * side;
          if (there > 0) break;
          if (there < 0 || !capturesOnly) list.push(s | (to << 7));
          if (there < 0 || piece === 2 || piece === 6) break;
          to += d;
        }
      }
      if (piece === 6 && !capturesOnly) {
        const rights = side === 1 ? this.castle & 3 : this.castle >> 2;
        if (rights && !this.attacked(s, -side as Side)) {
          if (rights & 1 && !board[s + 1] && !board[s + 2] && !this.attacked(s + 1, -side as Side)) list.push(s | ((s + 2) << 7) | CASTLE);
          if (rights & 2 && !board[s - 1] && !board[s - 2] && !board[s - 3] && !this.attacked(s - 1, -side as Side)) list.push(s | ((s - 2) << 7) | CASTLE);
        }
      }
    }
    return list;
  }

  /** Play a move. Returns false, and changes nothing, if it leaves the king in check. */
  play(move: number) {
    const from = fromOf(move);
    const to = toOf(move);
    const { side } = this;
    const before: Before = { move, taken: 0, castle: this.castle, ep: this.ep, half: this.half, a: this.a, b: this.b };
    const piece = this.lift(from);
    if (move & EP) before.taken = this.lift(to + 16 * side);
    else if (this.board[to]) before.taken = this.lift(to);
    const promo = promoOf(move);
    this.put(to, promo ? promo * side : piece);
    if (move & CASTLE) {
      const right = to > from;
      this.lift(right ? to + 1 : to - 2);
      this.put(right ? to - 1 : to + 1, 4 * side);
    }
    const castle = this.castle & RIGHTS[from] & RIGHTS[to];
    if (castle !== this.castle) {
      this.a ^= CASTLE_A[this.castle] ^ CASTLE_A[castle];
      this.b ^= CASTLE_B[this.castle] ^ CASTLE_B[castle];
      this.castle = castle;
    }
    // Only note the skipped square if a pawn could really take there.
    let ep = -1;
    if (move & DOUBLE) for (const d of [-1, 1]) if (!((to + d) & 0x88) && this.board[to + d] === -side) ep = to + 16 * side;
    this.setEp(ep);
    this.half = before.taken || Math.abs(piece) === 1 ? 0 : this.half + 1;
    this.past.push(before);
    this.turn();
    if (this.inCheck(side)) {
      this.undo();
      return false;
    }
    return true;
  }

  undo() {
    const before = this.past.pop()!;
    const { move, taken } = before;
    const from = fromOf(move);
    const to = toOf(move);
    this.side = -this.side as Side;
    const { side } = this;
    const piece = this.lift(to);
    this.put(from, promoOf(move) ? side : piece);
    if (move & EP) this.put(to + 16 * side, taken);
    else if (taken) this.put(to, taken);
    if (move & CASTLE) {
      const right = to > from;
      this.lift(right ? to - 1 : to + 1);
      this.put(right ? to + 1 : to - 2, 4 * side);
    }
    this.castle = before.castle;
    this.ep = before.ep;
    this.half = before.half;
    this.a = before.a;
    this.b = before.b;
  }

  /** Pass the move to the other side, while thinking. */
  pass() {
    this.past.push({ move: 0, taken: 0, castle: this.castle, ep: this.ep, half: this.half, a: this.a, b: this.b });
    this.setEp(-1);
    this.turn();
  }
  unpass() {
    const before = this.past.pop()!;
    this.side = -this.side as Side;
    this.ep = before.ep;
    this.a = before.a;
    this.b = before.b;
  }

  /** Every move that follows the rules. */
  legal() {
    return this.moves().filter((m) => this.play(m) && (this.undo(), true));
  }
  candidates(capturesOnly: boolean) {
    return this.moves(capturesOnly);
  }

  /** How many times this position has come up before. */
  repeats() {
    let n = 0;
    for (let i = this.past.length - 2; i >= 0 && i >= this.past.length - this.half; i -= 2) if (this.past[i].a === this.a && this.past[i].b === this.b) n++;
    return n;
  }
  /** Too few pieces left for anyone to win. */
  bare() {
    let small = 0;
    const bishops = new Set<number>();
    for (let s = 0; s < 120; s++) {
      if (s & 0x88) continue;
      const p = Math.abs(this.board[s]);
      if (p === 1 || p === 4 || p === 5) return false;
      if (p === 2 || p === 3) small++;
      if (p === 3) bishops.add(((s >> 4) + s) & 1);
      if (p === 2) bishops.add(2);
    }
    return small < 2 || (bishops.size === 1 && !bishops.has(2));
  }
  result(): '' | 'checkmate' | 'stalemate' | 'repeat' | 'fifty' | 'bare' {
    if (!this.legal().length) return this.inCheck() ? 'checkmate' : 'stalemate';
    if (this.bare()) return 'bare';
    if (this.repeats() >= 2) return 'repeat';
    return this.half >= 100 ? 'fifty' : '';
  }

  /** The usual short way to write a move, such as Nf3 or exd5. Call before playing it. */
  write(move: number) {
    const from = fromOf(move);
    const to = toOf(move);
    const piece = Math.abs(this.board[from]);
    let text = '';
    if (move & CASTLE) text = to > from ? 'O-O' : 'O-O-O';
    else {
      const takes = this.board[to] || move & EP ? 'x' : '';
      if (piece === 1) text = takes ? 'abcdefgh'[from & 7] : '';
      else {
        text = LETTERS[piece].toUpperCase();
        const twins = this.legal().filter((m) => toOf(m) === to && fromOf(m) !== from && this.board[fromOf(m)] === this.board[from]).map(fromOf);
        if (twins.length) {
          if (twins.every((t) => (t & 7) !== (from & 7))) text += squareName(from)[0];
          else if (twins.every((t) => t >> 4 !== from >> 4)) text += squareName(from)[1];
          else text += squareName(from);
        }
      }
      text += takes + squareName(to) + (promoOf(move) ? '=' + LETTERS[promoOf(move)].toUpperCase() : '');
    }
    this.play(move);
    if (this.inCheck()) text += this.legal().length ? '+' : '#';
    this.undo();
    return text;
  }

  /** How good things look for the side to move, in hundredths of a pawn. */
  score() {
    const { board } = this;
    const phase = Math.min(24, this.phase);
    let middle = this.middle;
    let late = this.late;
    // Pawns on each file: rows of the pawns furthest forward and furthest back
    const front = [[9, 9, 9, 9, 9, 9, 9, 9], [9, 9, 9, 9, 9, 9, 9, 9]];
    const count = [[0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0]];
    const back = [[-1, -1, -1, -1, -1, -1, -1, -1], [-1, -1, -1, -1, -1, -1, -1, -1]];
    const bishops = [0, 0];
    for (let s = 0; s < 120; s++) {
      if (s & 0x88) {
        s += 7;
        continue;
      }
      const p = board[s];
      if (!p) continue;
      const w = p > 0 ? 0 : 1;
      if (p === 1 || p === -1) {
        const f = s & 7;
        const r = w ? 7 - (s >> 4) : s >> 4; // rows left to go
        count[w][f]++;
        front[w][f] = Math.min(front[w][f], r);
        back[w][f] = Math.max(back[w][f], r);
      } else if (p === 3 || p === -3) bishops[w]++;
    }
    for (let w = 0; w < 2; w++) {
      const sign = w ? -1 : 1;
      if (bishops[w] > 1) {
        middle += 25 * sign;
        late += 45 * sign;
      }
      for (let f = 0; f < 8; f++) {
        if (!count[w][f]) continue;
        if (count[w][f] > 1) {
          middle -= 10 * sign;
          late -= 20 * sign;
        }
        if (!(f > 0 && count[w][f - 1]) && !(f < 7 && count[w][f + 1])) {
          middle -= 12 * sign;
          late -= 14 * sign;
        }
        const r = front[w][f];
        let free = true;
        for (let g = Math.max(0, f - 1); g <= Math.min(7, f + 1); g++) if (count[1 - w][g] && 7 - back[1 - w][g] < r) free = false;
        if (free) {
          middle += (PASSED[r] >> 1) * sign;
          late += PASSED[r] * 1.4 * sign;
        }
      }
      // Rooks like open files, and a castled king likes its pawns nearby.
      const k = this.king[(sign as Side)];
      const f = k & 7;
      const home = w ? 0 : 7;
      if (k >> 4 === home && (f < 3 || f > 4))
        for (let g = Math.max(0, f - 1); g <= Math.min(7, f + 1); g++) {
          const one = board[(home - sign) * 16 + g] === sign;
          const two = board[(home - 2 * sign) * 16 + g] === sign;
          middle += (one ? 12 : two ? 6 : -12) * sign;
        }
    }
    for (let s = 0; s < 120; s++) {
      if (s & 0x88) {
        s += 7;
        continue;
      }
      const p = board[s];
      const kind = Math.abs(p);
      if (kind < 2 || kind > 5) continue;
      const sign = p > 0 ? 1 : -1;
      if (kind === 4) {
        const w = p > 0 ? 0 : 1;
        if (!count[w][s & 7]) middle += (count[1 - w][s & 7] ? 10 : 22) * sign;
      }
      if (kind === 3 || kind === 4) {
        // Room to move
        let room = 0;
        for (const d of STEPS[kind]) for (let t = s + d; !(t & 0x88); t += d) {
          if (board[t]) break;
          room++;
        }
        middle += (room - 5) * 3 * sign;
        late += (room - 5) * 3 * sign;
      }
    }
    return Math.round((middle * phase + late * (24 - phase)) / 24) * this.side + 8;
  }
}
