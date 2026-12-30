export interface Point2D {
  x: number;
  y: number;
}

export interface BubbleCoord {
  cx: number;
  cy: number;
  r: number;
  label: string;
}

export interface OmrMcqRow {
  number: number;
  questionIndex: number; // 0-based index into exam MCQ list
  bubbles: BubbleCoord[]; // A, B, C, D
}

export interface OmrTfSubItem {
  subId: string; // a, b, c, d
  trueBubble: BubbleCoord;
  falseBubble: BubbleCoord;
}

export interface OmrTfCard {
  number: number;
  questionIndex: number; // 0-based index into exam true_false list
  x: number;
  y: number;
  w: number;
  h: number;
  items: OmrTfSubItem[];
}

export interface OmrShortAnswerCol {
  colIndex: number; // 0..3
  bubbles: BubbleCoord[]; // '-', '.', '0'..'9'
}

export interface OmrShortAnswerCard {
  number: number;
  questionIndex: number; // 0-based index into exam short_answer list
  x: number;
  y: number;
  w: number;
  h: number;
  cols: OmrShortAnswerCol[];
}

export interface OmrDigitColumn {
  digitIndex: number;
  bubbles: BubbleCoord[]; // 0..9
}

export interface OmrSheetLayout {
  width: number;
  height: number;
  markerSize: number;
  markers: [Point2D, Point2D, Point2D, Point2D]; // TL, TR, BR, BL centers
  mcqCount: number;
  tfCount: number;
  shortCount: number;
  examCodeCols: OmrDigitColumn[];
  studentIdCols: OmrDigitColumn[];
  essayPageBubbles: BubbleCoord[]; // 0, 1, 2, 3, 4 (4 means 4+)
  part1Box: { x: number; y: number; w: number; h: number } | null;
  part2Box: { x: number; y: number; w: number; h: number } | null;
  part3Box: { x: number; y: number; w: number; h: number } | null;
  mcqRows: OmrMcqRow[];
  tfCards: OmrTfCard[];
  shortCards: OmrShortAnswerCard[];
  essayCropRect: { x: number; y: number; w: number; h: number };
  essaySheetNumberBubbles: BubbleCoord[]; // 1, 2, 3, 4
}

export interface OmrLayoutCounts {
  mcqCount: number;
  tfCount?: number;
  shortCount?: number;
}

export const SHEET_W = 1000;
export const SHEET_H = 1414;
export const MARKER_SIZE = 68;
export const MARKER_CENTERS: [Point2D, Point2D, Point2D, Point2D] = [
  { x: 54, y: 54 },
  { x: SHEET_W - 54, y: 54 },
  { x: SHEET_W - 54, y: SHEET_H - 54 },
  { x: 54, y: SHEET_H - 54 },
];

export const MCQ_LETTERS = ['A', 'B', 'C', 'D'] as const;
export const SHORT_SYMBOLS = ['-', '.', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;

export function buildOmrLayout(input: number | OmrLayoutCounts): OmrSheetLayout {
  const mcqCount = Math.max(
    0,
    Math.min(40, Math.round(typeof input === 'number' ? input : input.mcqCount))
  );
  const tfCount = Math.max(
    0,
    Math.min(8, Math.round(typeof input === 'number' ? 0 : (input.tfCount ?? 0)))
  );
  const shortCount = Math.max(
    0,
    Math.min(6, Math.round(typeof input === 'number' ? 0 : (input.shortCount ?? 0)))
  );

  // Top meta area: y = 142 .. 422
  const examCodeCols: OmrDigitColumn[] = [];
  const codeStartX = 132;
  const codeColGap = 36;
  const codeStartY = 224;
  const codeRowGap = 19;
  for (let d = 0; d < 3; d++) {
    const bubbles: BubbleCoord[] = [];
    for (let v = 0; v < 10; v++) {
      bubbles.push({
        cx: codeStartX + d * codeColGap,
        cy: codeStartY + v * codeRowGap,
        r: 7.5,
        label: String(v),
      });
    }
    examCodeCols.push({ digitIndex: d, bubbles });
  }

  const studentIdCols: OmrDigitColumn[] = [];
  const sbdStartX = 296;
  const sbdColGap = 34;
  for (let d = 0; d < 4; d++) {
    const bubbles: BubbleCoord[] = [];
    for (let v = 0; v < 10; v++) {
      bubbles.push({
        cx: sbdStartX + d * sbdColGap,
        cy: codeStartY + v * codeRowGap,
        r: 7.5,
        label: String(v),
      });
    }
    studentIdCols.push({ digitIndex: d, bubbles });
  }

  // Essay page count bubbles (0, 1, 2, 3, 4+)
  const essayPageBubbles: BubbleCoord[] = ['0', '1', '2', '3', '4'].map((label, idx) => ({
    cx: 526 + idx * 78,
    cy: 368,
    r: 13.5,
    label,
  }));

  // Dynamic Vertical Budget for Parts I, II, III: y = 434 .. 1286 (total 852px)
  const contentLeft = 92;
  const contentW = 816;
  const gap = 14;
  const activeParts = (mcqCount > 0 ? 1 : 0) + (tfCount > 0 ? 1 : 0) + (shortCount > 0 ? 1 : 0);
  const availH = 852 - Math.max(0, activeParts - 1) * gap;

  let part1H = 0;
  let part2H = 0;
  let part3H = 0;

  if (mcqCount > 0 && tfCount === 0 && shortCount === 0) {
    part1H = availH;
  } else if (mcqCount === 0 && tfCount > 0 && shortCount === 0) {
    part2H = availH;
  } else if (mcqCount === 0 && tfCount === 0 && shortCount > 0) {
    part3H = availH;
  } else {
    // Balanced proportions resembling official Vietnam THPT 2025 OMR sheet
    const wantP2 = tfCount > 0 ? (tfCount > 4 ? 276 : 162) : 0;
    const wantP3 = shortCount > 0 ? 298 : 0;
    if (mcqCount > 0) {
      part2H = wantP2;
      part3H = wantP3;
      part1H = Math.max(210, availH - part2H - part3H);
      // Re-balance if sum exceeds availH
      const overflow = part1H + part2H + part3H - availH;
      if (overflow > 0) {
        if (part3H > 0) {
          const trim3 = Math.min(overflow, 40);
          part3H -= trim3;
        }
        const rem = part1H + part2H + part3H - availH;
        if (rem > 0 && part2H > 0) {
          part2H -= Math.min(rem, 32);
        }
      }
    } else {
      // Only TF and Short
      part2H = Math.min(wantP2 + 40, availH * 0.45);
      part3H = availH - part2H;
    }
  }

  let cursorY = 434;

  // PART I: MCQ (A, B, C, D)
  let part1Box: OmrSheetLayout['part1Box'] = null;
  const mcqRows: OmrMcqRow[] = [];
  if (mcqCount > 0) {
    part1Box = { x: contentLeft, y: cursorY, w: contentW, h: part1H };
    const headerH = 38;
    const gridTop = cursorY + headerH + 8;
    const gridH = part1H - headerH - 18;
    const numCols =
      mcqCount <= 8 ? 2 : mcqCount <= 16 ? (part1H < 300 ? 4 : 2) : mcqCount <= 28 ? 4 : 4;
    const actualCols = Math.min(4, Math.max(1, numCols));
    const rowsPerCol = Math.ceil(mcqCount / actualCols);
    const colW = contentW / actualCols;
    const rowH = Math.min(40, Math.max(24, gridH / Math.max(rowsPerCol, 1)));
    const bubbleR = actualCols >= 4 ? (rowH < 27 ? 8.8 : 9.8) : 11.8;
    const bubbleGap = actualCols >= 4 ? 32 : actualCols === 2 ? 52 : 66;
    const firstOffset = actualCols >= 4 ? 54 : actualCols === 2 ? 96 : 160;

    for (let i = 0; i < mcqCount; i++) {
      const col = Math.floor(i / rowsPerCol);
      const row = i % rowsPerCol;
      const baseX = contentLeft + col * colW + (actualCols === 1 ? 190 : 12);
      const cy = gridTop + rowH * 0.5 + row * rowH;
      mcqRows.push({
        number: i + 1,
        questionIndex: i,
        bubbles: MCQ_LETTERS.map((letter, idx) => ({
          cx: baseX + firstOffset + idx * bubbleGap,
          cy,
          r: bubbleR,
          label: letter,
        })),
      });
    }
    cursorY += part1H + gap;
  }

  // PART II: TRUE / FALSE (a, b, c, d -> Đ / S bubbles)
  let part2Box: OmrSheetLayout['part2Box'] = null;
  const tfCards: OmrTfCard[] = [];
  if (tfCount > 0) {
    part2Box = { x: contentLeft, y: cursorY, w: contentW, h: part2H };
    const headerH = 38;
    const areaTop = cursorY + headerH + 8;
    const areaH = part2H - headerH - 16;
    const tfCols = Math.min(4, Math.max(1, tfCount));
    const tfRows = Math.ceil(tfCount / tfCols);
    const cardGapX = 12;
    const cardGapY = 10;
    const cardW = (contentW - 24 - cardGapX * (tfCols - 1)) / tfCols;
    const cardH = Math.min(126, (areaH - cardGapY * (tfRows - 1)) / tfRows);
    const subRowGap = Math.max(17, (cardH - 36) / 4);
    const bubbleR = Math.min(8.2, Math.max(6.8, subRowGap * 0.36));

    for (let i = 0; i < tfCount; i++) {
      const col = i % tfCols;
      const row = Math.floor(i / tfCols);
      const cx = contentLeft + 12 + col * (cardW + cardGapX);
      const cy = areaTop + row * (cardH + cardGapY);
      const trueX = cx + cardW * 0.56;
      const falseX = cx + cardW * 0.81;

      const items: OmrTfSubItem[] = ['a', 'b', 'c', 'd'].map((subId, si) => {
        const y = cy + 38 + si * subRowGap;
        return {
          subId,
          trueBubble: { cx: trueX, cy: y, r: bubbleR, label: 'Đ' },
          falseBubble: { cx: falseX, cy: y, r: bubbleR, label: 'S' },
        };
      });

      tfCards.push({
        number: i + 1,
        questionIndex: i,
        x: cx,
        y: cy,
        w: cardW,
        h: cardH,
        items,
      });
    }
    cursorY += part2H + gap;
  }

  // PART III: SHORT ANSWER (4 columns of '-', '.', '0'..'9' like official THPT 2025!)
  let part3Box: OmrSheetLayout['part3Box'] = null;
  const shortCards: OmrShortAnswerCard[] = [];
  if (shortCount > 0) {
    part3Box = { x: contentLeft, y: cursorY, w: contentW, h: part3H };
    const headerH = 38;
    const areaTop = cursorY + headerH + 6;
    const areaH = part3H - headerH - 14;
    const cardGap = 10;
    const colsCount = Math.min(6, Math.max(1, shortCount));
    const cardW = Math.min(130, (contentW - 24 - cardGap * (colsCount - 1)) / colsCount);
    const totalCardsW = colsCount * cardW + (colsCount - 1) * cardGap;
    const startCardsX = contentLeft + (contentW - totalCardsW) / 2;
    const cardH = Math.min(260, areaH);
    const writeBoxH = 26;
    const symAreaTop = areaTop + 26 + writeBoxH + 10;
    const symRowGap = Math.max(14.2, Math.min(18, (cardH - 64) / SHORT_SYMBOLS.length));
    const bubbleR = Math.min(6.4, Math.max(5.2, symRowGap * 0.38));

    for (let i = 0; i < shortCount; i++) {
      const cx = startCardsX + i * (cardW + cardGap);
      const cy = areaTop;
      const colStep = (cardW - 26) / 4;
      const cols: OmrShortAnswerCol[] = [];
      for (let d = 0; d < 4; d++) {
        const bx = cx + 22 + colStep * (d + 0.5);
        const bubbles: BubbleCoord[] = SHORT_SYMBOLS.map((sym, si) => ({
          cx: bx,
          cy: symAreaTop + si * symRowGap,
          r: bubbleR,
          label: sym,
        }));
        cols.push({ colIndex: d, bubbles });
      }
      shortCards.push({
        number: i + 1,
        questionIndex: i,
        x: cx,
        y: cy,
        w: cardW,
        h: cardH,
        cols,
      });
    }
  }

  // Essay Sheet (Page 2+) crop rect & sheet-number bubbles (1, 2, 3, 4)
  const essaySheetNumberBubbles: BubbleCoord[] = ['1', '2', '3', '4'].map((label, idx) => ({
    cx: 690 + idx * 54,
    cy: 152,
    r: 12,
    label,
  }));

  return {
    width: SHEET_W,
    height: SHEET_H,
    markerSize: MARKER_SIZE,
    markers: MARKER_CENTERS,
    mcqCount,
    tfCount,
    shortCount,
    examCodeCols,
    studentIdCols,
    essayPageBubbles,
    part1Box,
    part2Box,
    part3Box,
    mcqRows,
    tfCards,
    shortCards,
    essayCropRect: { x: 86, y: 204, w: 828, h: 1094 },
    essaySheetNumberBubbles,
  };
}

export interface DetectedCornersResult {
  corners: [Point2D, Point2D, Point2D, Point2D];
  confidence: number;
  foundCount: number;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Không thể đọc ảnh đã chọn.'));
    img.src = src;
  });
}

export async function detectSheetCorners(imageSrc: string): Promise<DetectedCornersResult> {
  const img = await loadImageElement(imageSrc);
  const maxDim = 640;
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const w = Math.max(64, Math.round(img.width * scale));
  const h = Math.max(64, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return fallbackCorners(img.width, img.height);
  ctx.drawImage(img, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);

  const gray = new Uint8Array(w * h);
  let sum = 0;
  for (let i = 0; i < w * h; i++) {
    const g = Math.round(data[i * 4] * 0.299 + data[i * 4 + 1] * 0.587 + data[i * 4 + 2] * 0.114);
    gray[i] = g;
    sum += g;
  }
  const mean = sum / (w * h);
  const darkThreshold = Math.max(45, Math.min(130, Math.round(mean * 0.55)));

  const bin = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) bin[i] = gray[i] < darkThreshold ? 1 : 0;

  const visited = new Uint8Array(w * h);
  const minArea = Math.max(30, Math.round(w * h * 0.0005));
  const maxArea = Math.round(w * h * 0.06);

  interface Comp {
    cx: number;
    cy: number;
    area: number;
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    fillRatio: number;
  }

  const comps: Comp[] = [];
  const stack: number[] = [];

  for (let y = 2; y < h - 2; y++) {
    for (let x = 2; x < w - 2; x++) {
      const idx = y * w + x;
      if (!bin[idx] || visited[idx]) continue;
      const inCornerBand = (x < w * 0.34 || x > w * 0.66) && (y < h * 0.34 || y > h * 0.66);
      if (!inCornerBand) continue;

      stack.length = 0;
      stack.push(idx);
      visited[idx] = 1;
      let area = 0;
      let sumX = 0;
      let sumY = 0;
      let minX = x;
      let maxX = x;
      let minY = y;
      let maxY = y;

      while (stack.length > 0) {
        const cur = stack.pop()!;
        const cx = cur % w;
        const cy = (cur - cx) / w;
        area++;
        sumX += cx;
        sumY += cy;
        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;
        if (area > maxArea) break;

        if (cx > 0 && bin[cur - 1] && !visited[cur - 1]) {
          visited[cur - 1] = 1;
          stack.push(cur - 1);
        }
        if (cx < w - 1 && bin[cur + 1] && !visited[cur + 1]) {
          visited[cur + 1] = 1;
          stack.push(cur + 1);
        }
        if (cy > 0 && bin[cur - w] && !visited[cur - w]) {
          visited[cur - w] = 1;
          stack.push(cur - w);
        }
        if (cy < h - 1 && bin[cur + w] && !visited[cur + w]) {
          visited[cur + w] = 1;
          stack.push(cur + w);
        }
      }

      if (area < minArea || area > maxArea) continue;
      const bw = maxX - minX + 1;
      const bh = maxY - minY + 1;
      if (bw < 6 || bh < 6) continue;
      const aspect = bw / bh;
      if (aspect < 0.55 || aspect > 1.85) continue;
      const fillRatio = area / (bw * bh);
      if (fillRatio < 0.42 || fillRatio > 0.99) continue;

      comps.push({ cx: sumX / area, cy: sumY / area, area, minX, maxX, minY, maxY, fillRatio });
    }
  }

  const quadrantTargets: [Point2D, Point2D, Point2D, Point2D] = [
    { x: w * 0.07, y: h * 0.06 },
    { x: w * 0.93, y: h * 0.06 },
    { x: w * 0.93, y: h * 0.94 },
    { x: w * 0.07, y: h * 0.94 },
  ];

  const picked: Array<Point2D | null> = [null, null, null, null];
  let foundCount = 0;

  for (let q = 0; q < 4; q++) {
    const isLeft = q === 0 || q === 3;
    const isTop = q === 0 || q === 1;
    const target = quadrantTargets[q];
    let best: Comp | null = null;
    let bestScore = -Infinity;

    for (const c of comps) {
      const matchX = isLeft ? c.cx < w * 0.42 : c.cx > w * 0.58;
      const matchY = isTop ? c.cy < h * 0.42 : c.cy > h * 0.58;
      if (!matchX || !matchY) continue;
      const distNorm = Math.hypot(c.cx - target.x, c.cy - target.y) / Math.hypot(w, h);
      const aspectPenalty = Math.abs(1 - (c.maxX - c.minX + 1) / (c.maxY - c.minY + 1));
      const areaBonus = Math.min(1, c.area / (w * h * 0.004));
      const score = areaBonus * 0.45 + c.fillRatio * 0.4 - distNorm * 2.2 - aspectPenalty * 0.3;
      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }

    if (best) {
      picked[q] = { x: best.cx / scale, y: best.cy / scale };
      foundCount++;
    }
  }

  const fb = fallbackCorners(img.width, img.height).corners;
  return {
    corners: [picked[0] ?? fb[0], picked[1] ?? fb[1], picked[2] ?? fb[2], picked[3] ?? fb[3]],
    foundCount,
    confidence: foundCount / 4,
  };
}

function fallbackCorners(w: number, h: number): DetectedCornersResult {
  const mx = w * 0.07;
  const my = h * 0.06;
  return {
    corners: [
      { x: mx, y: my },
      { x: w - mx, y: my },
      { x: w - mx, y: h - my },
      { x: mx, y: h - my },
    ],
    confidence: 0,
    foundCount: 0,
  };
}

function solveHomography(
  src: [Point2D, Point2D, Point2D, Point2D],
  dst: [Point2D, Point2D, Point2D, Point2D]
): number[] {
  const A: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const x = dst[i].x;
    const y = dst[i].y;
    const u = src[i].x;
    const v = src[i].y;
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }
  const n = 8;
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(A[r][col]) > Math.abs(A[pivot][col])) pivot = r;
    }
    [A[col], A[pivot]] = [A[pivot], A[col]];
    [b[col], b[pivot]] = [b[pivot], b[col]];
    const div = A[col][col] || 1e-10;
    for (let j = col; j < n; j++) A[col][j] /= div;
    b[col] /= div;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = A[r][col];
      for (let j = col; j < n; j++) A[r][j] -= factor * A[col][j];
      b[r] -= factor * b[col];
    }
  }
  return [...b, 1];
}

export async function warpSheetToCanonical(
  imageSrc: string,
  corners: [Point2D, Point2D, Point2D, Point2D],
  dstW = SHEET_W,
  dstH = SHEET_H
): Promise<HTMLCanvasElement> {
  const img = await loadImageElement(imageSrc);
  const maxSrc = 1800;
  const sScale = Math.min(1, maxSrc / Math.max(img.width, img.height));
  const sw = Math.max(1, Math.round(img.width * sScale));
  const sh = Math.max(1, Math.round(img.height * sScale));

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = sw;
  srcCanvas.height = sh;
  const sCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
  if (!sCtx) throw new Error('Trình duyệt không hỗ trợ Canvas 2D.');
  sCtx.drawImage(img, 0, 0, sw, sh);
  const sData = sCtx.getImageData(0, 0, sw, sh).data;

  const scaledCorners = corners.map((p) => ({
    x: p.x * sScale,
    y: p.y * sScale,
  })) as [Point2D, Point2D, Point2D, Point2D];

  const dstMarkers = MARKER_CENTERS.map((p) => ({
    x: (p.x / SHEET_W) * dstW,
    y: (p.y / SHEET_H) * dstH,
  })) as [Point2D, Point2D, Point2D, Point2D];

  const H = solveHomography(scaledCorners, dstMarkers);

  const dstCanvas = document.createElement('canvas');
  dstCanvas.width = dstW;
  dstCanvas.height = dstH;
  const dCtx = dstCanvas.getContext('2d', { willReadFrequently: true });
  if (!dCtx) throw new Error('Trình duyệt không hỗ trợ Canvas 2D.');
  const dstImg = dCtx.createImageData(dstW, dstH);
  const dData = dstImg.data;

  for (let y = 0; y < dstH; y++) {
    for (let x = 0; x < dstW; x++) {
      const denom = H[6] * x + H[7] * y + H[8];
      const u = (H[0] * x + H[1] * y + H[2]) / denom;
      const v = (H[3] * x + H[4] * y + H[5]) / denom;
      const di = (y * dstW + x) * 4;
      if (u < 0 || v < 0 || u >= sw - 1 || v >= sh - 1) {
        dData[di] = 255;
        dData[di + 1] = 255;
        dData[di + 2] = 255;
        dData[di + 3] = 255;
        continue;
      }
      const x0 = Math.floor(u);
      const y0 = Math.floor(v);
      const dx = u - x0;
      const dy = v - y0;
      const i00 = (y0 * sw + x0) * 4;
      const i10 = i00 + 4;
      const i01 = i00 + sw * 4;
      const i11 = i01 + 4;
      for (let c = 0; c < 3; c++) {
        const top = sData[i00 + c] * (1 - dx) + sData[i10 + c] * dx;
        const bot = sData[i01 + c] * (1 - dx) + sData[i11 + c] * dx;
        dData[di + c] = Math.round(top * (1 - dy) + bot * dy);
      }
      dData[di + 3] = 255;
    }
  }
  dCtx.putImageData(dstImg, 0, 0);
  return dstCanvas;
}

function measureBubbleFill(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  b: BubbleCoord
): number {
  const innerR = b.r * 0.72;
  const ringR1 = b.r * 1.18;
  const ringR2 = b.r * 1.55;
  const bound = Math.ceil(ringR2);
  let innerSum = 0;
  let innerCount = 0;
  let bgSum = 0;
  let bgCount = 0;

  const xStart = Math.max(0, Math.floor(b.cx - bound));
  const xEnd = Math.min(w - 1, Math.ceil(b.cx + bound));
  const yStart = Math.max(0, Math.floor(b.cy - bound));
  const yEnd = Math.min(h - 1, Math.ceil(b.cy + bound));

  for (let y = yStart; y <= yEnd; y++) {
    for (let x = xStart; x <= xEnd; x++) {
      const dist = Math.hypot(x - b.cx, y - b.cy);
      const i = (y * w + x) * 4;
      const lum = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
      if (dist <= innerR) {
        innerSum += lum;
        innerCount++;
      } else if (dist >= ringR1 && dist <= ringR2) {
        bgSum += lum;
        bgCount++;
      }
    }
  }
  if (innerCount === 0 || bgCount === 0) return 0;
  const innerMean = innerSum / innerCount;
  const bgMean = Math.max(90, bgSum / bgCount);
  return Math.max(0, Math.min(1, (bgMean - innerMean) / bgMean));
}

export interface OmrRowReading {
  number: number;
  questionIndex: number;
  pickedLetter: string | null;
  status: 'ok' | 'blank' | 'multi';
  fillScores: number[];
  isCorrect?: boolean;
  correctLetter?: string;
}

export interface OmrTfSubReading {
  subId: string;
  picked: boolean | null; // true=Đ, false=S, null=blank/multi
  expected?: boolean;
  isCorrect?: boolean;
  multi?: boolean;
}

export interface OmrTfReading {
  number: number;
  questionIndex: number;
  items: OmrTfSubReading[];
  correctSubCount: number;
}

export interface OmrShortReading {
  number: number;
  questionIndex: number;
  value: string;
  expectedList?: string[];
  isCorrect?: boolean;
}

export interface OmrScanResult {
  examCode: string;
  studentId: string;
  essayPagesShaded: number | null;
  rows: OmrRowReading[];
  tfReadings: OmrTfReading[];
  shortReadings: OmrShortReading[];
  correctCount: number;
  wrongCount: number;
  blankCount: number;
  multiCount: number;
  tfCorrectSubCount: number;
  tfTotalSubCount: number;
  shortCorrectCount: number;
  annotatedImageUrl: string;
}

function normalizeShortNumber(s: string): string {
  return s.trim().replace(/,/g, '.').replace(/\s+/g, '').toLowerCase();
}

export function readOmrSheetBubbles(
  warpedCanvas: HTMLCanvasElement,
  layout: OmrSheetLayout,
  correctLetters?: Array<string | undefined>,
  correctTfKeys?: Array<Record<string, boolean> | undefined>,
  correctShortKeys?: Array<string[] | undefined>
): OmrScanResult {
  const ctx = warpedCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Không thể đọc dữ liệu ảnh phiếu tô.');
  const { width: w, height: h } = warpedCanvas;
  const { data } = ctx.getImageData(0, 0, w, h);

  const annotateCanvas = document.createElement('canvas');
  annotateCanvas.width = w;
  annotateCanvas.height = h;
  const aCtx = annotateCanvas.getContext('2d');
  if (aCtx) aCtx.drawImage(warpedCanvas, 0, 0);

  const drawRing = (b: BubbleCoord, color: string, lineWidth = 2.8) => {
    if (!aCtx) return;
    aCtx.beginPath();
    aCtx.arc(b.cx, b.cy, b.r + 1.8, 0, Math.PI * 2);
    aCtx.strokeStyle = color;
    aCtx.lineWidth = lineWidth;
    aCtx.stroke();
  };

  const DIGIT_THRESH = 0.24;
  const READ_THRESH = 0.24;

  // Exam Code (3 digits)
  let examCode = '';
  for (const col of layout.examCodeCols) {
    const scores = col.bubbles.map((b) => measureBubbleFill(data, w, h, b));
    let bestIdx = 0;
    for (let i = 1; i < scores.length; i++) if (scores[i] > scores[bestIdx]) bestIdx = i;
    const sorted = [...scores].sort((a, b) => b - a);
    if (scores[bestIdx] >= DIGIT_THRESH && scores[bestIdx] - sorted[1] > 0.06) {
      examCode += col.bubbles[bestIdx].label;
      drawRing(col.bubbles[bestIdx], '#2563EB', 2.5);
    } else examCode += '?';
  }

  // Student ID (4 digits)
  let studentId = '';
  for (const col of layout.studentIdCols) {
    const scores = col.bubbles.map((b) => measureBubbleFill(data, w, h, b));
    let bestIdx = 0;
    for (let i = 1; i < scores.length; i++) if (scores[i] > scores[bestIdx]) bestIdx = i;
    const sorted = [...scores].sort((a, b) => b - a);
    if (scores[bestIdx] >= DIGIT_THRESH && scores[bestIdx] - sorted[1] > 0.06) {
      studentId += col.bubbles[bestIdx].label;
      drawRing(col.bubbles[bestIdx], '#2563EB', 2.5);
    } else studentId += '?';
  }

  // Essay page count (0..4)
  const essayScores = layout.essayPageBubbles.map((b) => measureBubbleFill(data, w, h, b));
  let bestEssayIdx = 0;
  for (let i = 1; i < essayScores.length; i++) if (essayScores[i] > essayScores[bestEssayIdx]) bestEssayIdx = i;
  const sortedEssay = [...essayScores].sort((a, b) => b - a);
  let essayPagesShaded: number | null = null;
  if (essayScores[bestEssayIdx] >= READ_THRESH && essayScores[bestEssayIdx] - sortedEssay[1] > 0.06) {
    essayPagesShaded = bestEssayIdx;
    drawRing(layout.essayPageBubbles[bestEssayIdx], '#7C3AED', 4);
  }

  // PART I: MCQ Rows
  let correctCount = 0;
  let wrongCount = 0;
  let blankCount = 0;
  let multiCount = 0;

  const rows: OmrRowReading[] = layout.mcqRows.map((row) => {
    const fillScores = row.bubbles.map((b) => measureBubbleFill(data, w, h, b));
    const maxScore = Math.max(...fillScores);
    const minScore = Math.min(...fillScores);
    const adaptiveThresh = Math.max(READ_THRESH, minScore + 0.14);
    const shadedIndices: number[] = [];
    fillScores.forEach((s, idx) => {
      if (s >= adaptiveThresh) shadedIndices.push(idx);
    });

    const correctLetter = correctLetters?.[row.questionIndex]?.toUpperCase();
    const correctIdx = correctLetter ? MCQ_LETTERS.indexOf(correctLetter as (typeof MCQ_LETTERS)[number]) : -1;

    if (shadedIndices.length === 0) {
      blankCount++;
      if (correctIdx >= 0) drawRing(row.bubbles[correctIdx], '#F59E0B', 2.2);
      return { number: row.number, questionIndex: row.questionIndex, pickedLetter: null, status: 'blank', fillScores, isCorrect: false, correctLetter };
    }

    let pickedIdx = shadedIndices[0];
    if (shadedIndices.length > 1) {
      const sorted = [...fillScores].sort((a, b) => b - a);
      if (sorted[0] - sorted[1] < 0.12) {
        multiCount++;
        shadedIndices.forEach((idx) => drawRing(row.bubbles[idx], '#D97706', 2.6));
        if (correctIdx >= 0) drawRing(row.bubbles[correctIdx], '#16A34A', 2);
        return { number: row.number, questionIndex: row.questionIndex, pickedLetter: null, status: 'multi', fillScores, isCorrect: false, correctLetter };
      }
      pickedIdx = fillScores.indexOf(maxScore);
    }

    const picked = MCQ_LETTERS[pickedIdx];
    const isCorrect = correctLetter ? picked === correctLetter : undefined;
    if (isCorrect === true) {
      correctCount++;
      drawRing(row.bubbles[pickedIdx], '#16A34A', 3.2);
    } else if (isCorrect === false) {
      wrongCount++;
      drawRing(row.bubbles[pickedIdx], '#DC2626', 3.2);
      if (correctIdx >= 0) drawRing(row.bubbles[correctIdx], '#16A34A', 2.2);
    } else {
      drawRing(row.bubbles[pickedIdx], '#2563EB', 3.2);
    }
    return { number: row.number, questionIndex: row.questionIndex, pickedLetter: picked, status: 'ok', fillScores, isCorrect, correctLetter };
  });

  // PART II: True / False Cards
  let tfCorrectSubCount = 0;
  let tfTotalSubCount = 0;
  const tfReadings: OmrTfReading[] = layout.tfCards.map((card) => {
    const keyMap = correctTfKeys?.[card.questionIndex];
    let cardCorrect = 0;
    const items: OmrTfSubReading[] = card.items.map((sub) => {
      tfTotalSubCount++;
      const tScore = measureBubbleFill(data, w, h, sub.trueBubble);
      const fScore = measureBubbleFill(data, w, h, sub.falseBubble);
      const expected = keyMap?.[sub.subId];
      const bothDark = tScore >= READ_THRESH && fScore >= READ_THRESH && Math.abs(tScore - fScore) < 0.11;
      const noneDark = tScore < READ_THRESH && fScore < READ_THRESH;

      if (noneDark || bothDark) {
        if (typeof expected === 'boolean') {
          drawRing(expected ? sub.trueBubble : sub.falseBubble, '#F59E0B', 2);
        }
        return { subId: sub.subId, picked: null, expected, isCorrect: false, multi: bothDark };
      }
      const picked = tScore >= fScore;
      const isCorrect = typeof expected === 'boolean' ? picked === expected : undefined;
      if (isCorrect) {
        cardCorrect++;
        tfCorrectSubCount++;
        drawRing(picked ? sub.trueBubble : sub.falseBubble, '#16A34A', 2.8);
      } else if (isCorrect === false) {
        drawRing(picked ? sub.trueBubble : sub.falseBubble, '#DC2626', 2.8);
        if (typeof expected === 'boolean') {
          drawRing(expected ? sub.trueBubble : sub.falseBubble, '#16A34A', 1.8);
        }
      } else {
        drawRing(picked ? sub.trueBubble : sub.falseBubble, '#2563EB', 2.8);
      }
      return { subId: sub.subId, picked, expected, isCorrect };
    });
    return { number: card.number, questionIndex: card.questionIndex, items, correctSubCount: cardCorrect };
  });

  // PART III: Short Answer Cards (4-col official THPT 2025 bubble matrix)
  let shortCorrectCount = 0;
  const shortReadings: OmrShortReading[] = layout.shortCards.map((card) => {
    let val = '';
    for (const col of card.cols) {
      const scores = col.bubbles.map((b) => measureBubbleFill(data, w, h, b));
      let bestIdx = 0;
      for (let i = 1; i < scores.length; i++) if (scores[i] > scores[bestIdx]) bestIdx = i;
      const sorted = [...scores].sort((a, b) => b - a);
      if (scores[bestIdx] >= 0.22 && scores[bestIdx] - sorted[1] > 0.05) {
        val += col.bubbles[bestIdx].label;
        drawRing(col.bubbles[bestIdx], '#2563EB', 2.2);
      }
    }
    const expectedList = correctShortKeys?.[card.questionIndex];
    let isCorrect: boolean | undefined;
    if (expectedList && expectedList.length > 0 && val) {
      const nv = normalizeShortNumber(val);
      const nNum = Number(nv);
      isCorrect = expectedList.some((exp) => {
        const ne = normalizeShortNumber(exp);
        if (ne === nv) return true;
        const eNum = Number(ne);
        return Number.isFinite(nNum) && Number.isFinite(eNum) && Math.abs(nNum - eNum) < 1e-3;
      });
      if (isCorrect) shortCorrectCount++;
    } else if (expectedList && expectedList.length > 0) {
      isCorrect = false;
    }
    return { number: card.number, questionIndex: card.questionIndex, value: val, expectedList, isCorrect };
  });

  return {
    examCode,
    studentId,
    essayPagesShaded,
    rows,
    tfReadings,
    shortReadings,
    correctCount,
    wrongCount,
    blankCount,
    multiCount,
    tfCorrectSubCount,
    tfTotalSubCount,
    shortCorrectCount,
    annotatedImageUrl: annotateCanvas.toDataURL('image/jpeg', 0.88),
  };
}

export function extractEssayCropFromWarped(
  warpedCanvas: HTMLCanvasElement,
  layout: OmrSheetLayout
): { croppedDataUrl: string; sheetNumber: number | null } {
  const ctx = warpedCanvas.getContext('2d', { willReadFrequently: true });
  let sheetNumber: number | null = null;
  if (ctx) {
    const { width: w, height: h } = warpedCanvas;
    const { data } = ctx.getImageData(0, 0, w, h);
    const scores = layout.essaySheetNumberBubbles.map((b) => measureBubbleFill(data, w, h, b));
    let bestIdx = 0;
    for (let i = 1; i < scores.length; i++) if (scores[i] > scores[bestIdx]) bestIdx = i;
    const sorted = [...scores].sort((a, b) => b - a);
    if (scores[bestIdx] >= 0.25 && scores[bestIdx] - sorted[1] > 0.06) sheetNumber = bestIdx + 1;
  }

  const r = layout.essayCropRect;
  const out = document.createElement('canvas');
  out.width = r.w;
  out.height = r.h;
  const oCtx = out.getContext('2d');
  if (oCtx) {
    oCtx.fillStyle = '#FFFFFF';
    oCtx.fillRect(0, 0, r.w, r.h);
    oCtx.drawImage(warpedCanvas, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
  }
  return { croppedDataUrl: out.toDataURL('image/jpeg', 0.86), sheetNumber };
}

export async function cropNormalizedRegion(
  imageSrc: string,
  box2d: [number, number, number, number],
  paddingPct = 18
): Promise<string> {
  const img = await loadImageElement(imageSrc);
  const [ymin, xmin, ymax, xmax] = box2d;
  const y1 = Math.max(0, Math.min(1000, ymin) - paddingPct);
  const x1 = Math.max(0, Math.min(1000, xmin) - paddingPct);
  const y2 = Math.max(0, Math.min(1000, ymax) + paddingPct);
  const x2 = Math.max(0, Math.min(1000, xmax) + paddingPct);
  const sx = Math.round((x1 / 1000) * img.width);
  const sy = Math.round((y1 / 1000) * img.height);
  const sw = Math.max(20, Math.round(((x2 - x1) / 1000) * img.width));
  const sh = Math.max(20, Math.round(((y2 - y1) / 1000) * img.height));
  const outScale = Math.min(1, 1200 / Math.max(sw, sh));
  const out = document.createElement('canvas');
  out.width = Math.max(1, Math.round(sw * outScale));
  out.height = Math.max(1, Math.round(sh * outScale));
  const ctx = out.getContext('2d');
  if (!ctx) return imageSrc;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, out.width, out.height);
  return out.toDataURL('image/jpeg', 0.85);
}

export async function compressImageFile(file: File, maxDim = 1600, quality = 0.88): Promise<string> {
  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Không thể đọc file ảnh.'));
    reader.readAsDataURL(file);
  });
  const img = await loadImageElement(rawUrl);
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(img.width * scale));
  canvas.height = Math.max(1, Math.round(img.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) return rawUrl;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', quality);
}

/**
 * Generates crisp printable A4 HTML containing:
 * - Page 1: Official-style 4-corner OMR sheet with Part I (MCQ), Part II (Đúng/Sai), Part III (Trả lời ngắn)
 * - Page 2+: 4-corner Essay sheet(s) with unmistakable dotted lines (...........) spaced ~0.8cm (8mm) apart
 */
export function buildPrintableSheetsHtml(params: {
  examTitle: string;
  examCode: string;
  mcqCount: number;
  tfCount?: number;
  shortCount?: number;
  essaySheetCount: number;
}): string {
  const layout = buildOmrLayout({
    mcqCount: params.mcqCount,
    tfCount: params.tfCount ?? 0,
    shortCount: params.shortCount ?? 0,
  });

  const safeTitle = params.examTitle
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  const safeCode = (params.examCode || '101').replace(/[^0-9]/g, '').padStart(3, '0').slice(-3);

  const vnFont = "'Be Vietnam Pro', Arial, 'Segoe UI', 'DejaVu Sans', sans-serif";
  const monoFont = "'JetBrains Mono', Consolas, 'DejaVu Sans Mono', monospace";

  const allMarkers = MARKER_CENTERS.map((c) => {
    const hs = MARKER_SIZE / 2;
    return `
      <g>
        <rect x="${c.x - hs}" y="${c.y - hs}" width="${MARKER_SIZE}" height="${MARKER_SIZE}" fill="#000000" />
        <rect x="${c.x - hs + 12}" y="${c.y - hs + 12}" width="${MARKER_SIZE - 24}" height="${MARKER_SIZE - 24}" fill="#FFFFFF" />
        <rect x="${c.x - 10}" y="${c.y - 10}" width="20" height="20" fill="#000000" />
      </g>
    `;
  }).join('');

  const codeColsSvg = layout.examCodeCols
    .map((col) => {
      const x = col.bubbles[0].cx;
      return `
        <rect x="${x - 13}" y="186" width="26" height="24" rx="4" fill="#F8FAFC" stroke="#1E293B" stroke-width="1.6" />
        <text x="${x}" y="203" font-size="13.5" font-family="${monoFont}" font-weight="700" text-anchor="middle" fill="#475569">${safeCode[col.digitIndex]}</text>
        ${col.bubbles
          .map(
            (b) => `
          <circle cx="${b.cx}" cy="${b.cy}" r="${b.r}" fill="#FFFFFF" stroke="#111827" stroke-width="1.25" />
          <text x="${b.cx}" y="${b.cy + 3}" font-size="8.5" font-family="${monoFont}" font-weight="600" text-anchor="middle" fill="#475569">${b.label}</text>
        `
          )
          .join('')}
      `;
    })
    .join('');

  const sbdColsSvg = layout.studentIdCols
    .map((col) => {
      const x = col.bubbles[0].cx;
      return `
        <rect x="${x - 13}" y="186" width="26" height="24" rx="4" fill="#F8FAFC" stroke="#1E293B" stroke-width="1.6" />
        ${col.bubbles
          .map(
            (b) => `
          <circle cx="${b.cx}" cy="${b.cy}" r="${b.r}" fill="#FFFFFF" stroke="#111827" stroke-width="1.25" />
          <text x="${b.cx}" y="${b.cy + 3}" font-size="8.5" font-family="${monoFont}" font-weight="600" text-anchor="middle" fill="#475569">${b.label}</text>
        `
          )
          .join('')}
      `;
    })
    .join('');

  const essayCountSvg = layout.essayPageBubbles
    .map(
      (b) => `
      <g>
        <circle cx="${b.cx}" cy="${b.cy}" r="${b.r}" fill="#FFFFFF" stroke="#111827" stroke-width="1.8" />
        <text x="${b.cx}" y="${b.cy + 4.5}" font-size="12.5" font-family="${vnFont}" font-weight="700" text-anchor="middle" fill="#111827">${b.label === '4' ? '4+' : b.label}</text>
        <text x="${b.cx}" y="${b.cy + 27}" font-size="9.5" font-family="${vnFont}" font-weight="600" text-anchor="middle" fill="#475569">${b.label === '0' ? 'Không TL' : `${b.label === '4' ? '≥4' : b.label} tờ`}</text>
      </g>
    `
    )
    .join('');

  // PART I SVG
  const part1Svg = layout.part1Box
    ? `
      <rect x="${layout.part1Box.x}" y="${layout.part1Box.y}" width="${layout.part1Box.w}" height="${layout.part1Box.h}" rx="12" fill="none" stroke="#1E293B" stroke-width="1.8" />
      <text x="500" y="${layout.part1Box.y + 24}" font-size="12.5" font-family="${vnFont}" font-weight="800" text-anchor="middle" fill="#0F172A">PHẦN I — TRẮC NGHIỆM NHIỀU LỰA CHỌN (${layout.mcqCount} CÂU)</text>
      <line x1="${layout.part1Box.x + 14}" y1="${layout.part1Box.y + 34}" x2="${layout.part1Box.x + layout.part1Box.w - 14}" y2="${layout.part1Box.y + 34}" stroke="#CBD5E1" stroke-width="1.1" />
      ${layout.mcqRows
        .map((row) => {
          const fb = row.bubbles[0];
          const numX = fb.cx - (fb.r < 11 ? 26 : 38);
          return `
            <g>
              <text x="${numX}" y="${fb.cy + 4}" font-size="${fb.r < 10 ? 10.5 : 12}" font-family="${monoFont}" font-weight="800" text-anchor="end" fill="#0F172A">${row.number}.</text>
              ${row.bubbles
                .map(
                  (b) => `
                <circle cx="${b.cx}" cy="${b.cy}" r="${b.r}" fill="#FFFFFF" stroke="#111827" stroke-width="1.35" />
                <text x="${b.cx}" y="${b.cy + 3.4}" font-size="${fb.r < 10 ? 8.5 : 10}" font-family="${vnFont}" font-weight="700" text-anchor="middle" fill="#475569">${b.label}</text>
              `
                )
                .join('')}
            </g>
          `;
        })
        .join('')}
    `
    : '';

  // PART II SVG (Đúng / Sai)
  const part2Svg = layout.part2Box
    ? `
      <rect x="${layout.part2Box.x}" y="${layout.part2Box.y}" width="${layout.part2Box.w}" height="${layout.part2Box.h}" rx="12" fill="none" stroke="#1E293B" stroke-width="1.8" />
      <text x="500" y="${layout.part2Box.y + 24}" font-size="12.5" font-family="${vnFont}" font-weight="800" text-anchor="middle" fill="#0F172A">PHẦN II — TRẮC NGHIỆM ĐÚNG / SAI (${layout.tfCount} CÂU · MỖI CÂU 4 Ý a, b, c, d)</text>
      <line x1="${layout.part2Box.x + 14}" y1="${layout.part2Box.y + 34}" x2="${layout.part2Box.x + layout.part2Box.w - 14}" y2="${layout.part2Box.y + 34}" stroke="#CBD5E1" stroke-width="1.1" />
      ${layout.tfCards
        .map((card) => {
          const tX = card.items[0].trueBubble.cx;
          const fX = card.items[0].falseBubble.cx;
          return `
            <g>
              <rect x="${card.x}" y="${card.y}" width="${card.w}" height="${card.h}" rx="8" fill="#FAFBFD" stroke="#64748B" stroke-width="1.2" />
              <text x="${card.x + 10}" y="${card.y + 18}" font-size="11" font-family="${vnFont}" font-weight="800" fill="#0F172A">Câu ${card.number}</text>
              <text x="${tX}" y="${card.y + 18}" font-size="9.5" font-family="${vnFont}" font-weight="700" text-anchor="middle" fill="#166534">Đ</text>
              <text x="${fX}" y="${card.y + 18}" font-size="9.5" font-family="${vnFont}" font-weight="700" text-anchor="middle" fill="#991B1B">S</text>
              <line x1="${card.x + 6}" y1="${card.y + 24}" x2="${card.x + card.w - 6}" y2="${card.y + 24}" stroke="#CBD5E1" stroke-width="0.9" />
              ${card.items
                .map(
                  (sub) => `
                <text x="${card.x + 14}" y="${sub.trueBubble.cy + 3.5}" font-size="10.5" font-family="${monoFont}" font-weight="700" fill="#334155">${sub.subId})</text>
                <circle cx="${sub.trueBubble.cx}" cy="${sub.trueBubble.cy}" r="${sub.trueBubble.r}" fill="#FFFFFF" stroke="#111827" stroke-width="1.25" />
                <circle cx="${sub.falseBubble.cx}" cy="${sub.falseBubble.cy}" r="${sub.falseBubble.r}" fill="#FFFFFF" stroke="#111827" stroke-width="1.25" />
              `
                )
                .join('')}
            </g>
          `;
        })
        .join('')}
    `
    : '';

  // PART III SVG (Trả lời ngắn)
  const part3Svg = layout.part3Box
    ? `
      <rect x="${layout.part3Box.x}" y="${layout.part3Box.y}" width="${layout.part3Box.w}" height="${layout.part3Box.h}" rx="12" fill="none" stroke="#1E293B" stroke-width="1.8" />
      <text x="500" y="${layout.part3Box.y + 24}" font-size="12.5" font-family="${vnFont}" font-weight="800" text-anchor="middle" fill="#0F172A">PHẦN III — TRẢ LỜI NGẮN (${layout.shortCount} CÂU · TÔ DẤU &amp; CHỮ SỐ TỪ TRÁI SANG PHẢI)</text>
      <line x1="${layout.part3Box.x + 14}" y1="${layout.part3Box.y + 34}" x2="${layout.part3Box.x + layout.part3Box.w - 14}" y2="${layout.part3Box.y + 34}" stroke="#CBD5E1" stroke-width="1.1" />
      ${layout.shortCards
        .map((card) => {
          const leftLabelX = card.x + 12;
          const colW = (card.w - 26) / 4;
          const boxes = Array.from({ length: 4 })
            .map(
              (_, di) =>
                `<rect x="${card.x + 22 + di * colW + 2}" y="${card.y + 24}" width="${colW - 4}" height="24" rx="3" fill="#FFFFFF" stroke="#1E293B" stroke-width="1.2" />`
            )
            .join('');
          const symLabels = SHORT_SYMBOLS.map(
            (sym, si) =>
              `<text x="${leftLabelX}" y="${card.cols[0].bubbles[si].cy + 3}" font-size="8.5" font-family="${monoFont}" font-weight="700" text-anchor="middle" fill="#334155">${sym}</text>`
          ).join('');
          const bubblesSvg = card.cols
            .map((col) =>
              col.bubbles
                .map(
                  (b) =>
                    `<circle cx="${b.cx}" cy="${b.cy}" r="${b.r}" fill="#FFFFFF" stroke="#111827" stroke-width="1.05" />`
                )
                .join('')
            )
            .join('');
          return `
            <g>
              <rect x="${card.x}" y="${card.y}" width="${card.w}" height="${card.h}" rx="8" fill="#FAFBFD" stroke="#64748B" stroke-width="1.2" />
              <text x="${card.x + card.w / 2}" y="${card.y + 16}" font-size="11" font-family="${vnFont}" font-weight="800" text-anchor="middle" fill="#0F172A">Câu ${card.number}</text>
              ${boxes}
              ${symLabels}
              ${bubblesSvg}
            </g>
          `;
        })
        .join('')}
    `
    : '';

  const omrPageHtml = `
    <div class="sheet-page">
      <svg viewBox="0 0 ${SHEET_W} ${SHEET_H}" xmlns="http://www.w3.org/2000/svg" class="sheet-svg">
        <rect x="0" y="0" width="${SHEET_W}" height="${SHEET_H}" fill="#FFFFFF" />
        ${allMarkers}

        <text x="500" y="72" font-size="22" font-family="${vnFont}" font-weight="800" text-anchor="middle" fill="#1E293B">PHIẾU TRẢ LỜI BLUEBERRY EXAM ARENA</text>
        <text x="500" y="100" font-size="13" font-family="${vnFont}" font-weight="600" text-anchor="middle" fill="#475569">${safeTitle}</text>
        <line x1="92" y1="118" x2="908" y2="118" stroke="#CBD5E1" stroke-width="1.4" />

        <!-- Exam Code Box -->
        <rect x="92" y="138" width="146" height="282" rx="10" fill="none" stroke="#1E293B" stroke-width="1.6" />
        <text x="165" y="160" font-size="12" font-family="${vnFont}" font-weight="800" text-anchor="middle" fill="#0F172A">MÃ ĐỀ</text>
        <text x="165" y="175" font-size="9.5" font-family="${vnFont}" font-weight="600" text-anchor="middle" fill="#64748B">Ghi &amp; tô đậm</text>
        ${codeColsSvg}

        <!-- Student ID Box -->
        <rect x="252" y="138" width="172" height="282" rx="10" fill="none" stroke="#1E293B" stroke-width="1.6" />
        <text x="338" y="160" font-size="12" font-family="${vnFont}" font-weight="800" text-anchor="middle" fill="#0F172A">SỐ BÁO DANH</text>
        <text x="338" y="175" font-size="9.5" font-family="${vnFont}" font-weight="600" text-anchor="middle" fill="#64748B">4 chữ số cuối</text>
        ${sbdColsSvg}

        <!-- Student Info Box -->
        <rect x="438" y="138" width="470" height="162" rx="10" fill="none" stroke="#1E293B" stroke-width="1.6" />
        <text x="458" y="170" font-size="12.5" font-family="${vnFont}" font-weight="700" fill="#0F172A">Họ và tên: ....................................................................</text>
        <text x="458" y="208" font-size="12.5" font-family="${vnFont}" font-weight="700" fill="#0F172A">Lớp: .........................    Ngày thi: ....../....../............</text>
        <text x="458" y="246" font-size="12.5" font-family="${vnFont}" font-weight="700" fill="#0F172A">Chữ ký HS: ..........................    Tổng điểm: ................</text>
        <text x="458" y="280" font-size="10.5" font-family="${vnFont}" font-weight="600" fill="#475569">Tô kín ô tròn bằng bút chì 2B / mực đen. Chụp rõ cả 4 ô vuông góc.</text>

        <!-- Essay Page Count Box -->
        <rect x="438" y="314" width="470" height="106" rx="10" fill="#F8FAFC" stroke="#4F46E5" stroke-width="1.9" />
        <text x="673" y="338" font-size="12" font-family="${vnFont}" font-weight="800" text-anchor="middle" fill="#312E81">SỐ TỜ TỰ LUẬN ĐÃ LÀM (TÔ RÕ ĐỂ AI QUÉT ĐỦ MẶT)</text>
        ${essayCountSvg}

        ${part1Svg}
        ${part2Svg}
        ${part3Svg}

        <text x="500" y="1318" font-size="10.5" font-family="${vnFont}" font-weight="600" text-anchor="middle" fill="#64748B">Không gấp, làm bẩn hoặc viết đè lên 4 dấu vuông đen ở 4 góc tờ giấy.</text>
        <text x="500" y="1338" font-size="10.5" font-family="${vnFont}" font-weight="700" text-anchor="middle" fill="#334155">Blueberry OMR v2 · Trang 1 (Phần I, II, III)</text>
      </svg>
    </div>
  `;

  // Essay sheets (Part IV): MUST render unmistakable ........................ dotted lines spaced ~8mm (0.8cm = 38px on A4 1414px)
  const essayPagesHtml = Array.from({ length: Math.max(0, Math.min(4, params.essaySheetCount)) })
    .map((_, idx) => {
      const sheetNo = idx + 1;
      const dottedLinesSvg: string[] = [];
      for (let ly = 272; ly <= 1272; ly += 38) {
        // Explicit SVG dashed/dotted line with width 2.2 gap 5.4 — ALWAYS visible in Chrome, Safari, Firefox, and Print-to-PDF!
        dottedLinesSvg.push(
          `<line x1="108" y1="${ly}" x2="892" y2="${ly}" stroke="#475569" stroke-width="1.35" stroke-dasharray="2 5.4" />`
        );
      }

      const numBubbles = layout.essaySheetNumberBubbles
        .map(
          (b, bi) => `
        <g>
          <circle cx="${b.cx}" cy="${b.cy}" r="${b.r}" fill="${bi + 1 === sheetNo ? '#1E293B' : '#FFFFFF'}" stroke="#111827" stroke-width="1.6" />
          <text x="${b.cx}" y="${b.cy + 4}" font-size="11" font-family="${vnFont}" font-weight="700" text-anchor="middle" fill="${bi + 1 === sheetNo ? '#FFFFFF' : '#475569'}">${b.label}</text>
        </g>
      `
        )
        .join('');

      return `
        <div class="sheet-page">
          <svg viewBox="0 0 ${SHEET_W} ${SHEET_H}" xmlns="http://www.w3.org/2000/svg" class="sheet-svg">
            <rect x="0" y="0" width="${SHEET_W}" height="${SHEET_H}" fill="#FFFFFF" />
            ${allMarkers}

            <text x="108" y="88" font-size="20" font-family="${vnFont}" font-weight="800" fill="#0F172A">PHẦN IV — BÀI LÀM TỰ LUẬN (BLUEBERRY)</text>
            <text x="108" y="118" font-size="13" font-family="${vnFont}" font-weight="600" fill="#475569">Đề: ${safeTitle} · Mã đề: ${safeCode}</text>
            <text x="108" y="156" font-size="13" font-family="${vnFont}" font-weight="700" fill="#0F172A">Họ tên: ....................................................   SBD: ..................</text>
            <text x="646" y="156" font-size="12.5" font-family="${vnFont}" font-weight="800" text-anchor="end" fill="#312E81">Tờ số:</text>
            ${numBubbles}

            <rect x="${layout.essayCropRect.x}" y="${layout.essayCropRect.y}" width="${layout.essayCropRect.w}" height="${layout.essayCropRect.h}" rx="8" fill="#FFFFFF" stroke="#1E293B" stroke-width="2" />
            <text x="108" y="229" font-size="11.5" font-family="${vnFont}" font-weight="700" fill="#475569">Ghi rõ số câu (VD: “Câu 1: ...”, “Câu 2: ...”) để AI tự động cắt &amp; chấm đúng từng câu.</text>
            <line x1="100" y1="240" x2="900" y2="240" stroke="#CBD5E1" stroke-width="1" />
            ${dottedLinesSvg.join('')}

            <text x="500" y="1334" font-size="11" font-family="${vnFont}" font-weight="700" text-anchor="middle" fill="#334155">Tờ tự luận số ${sheetNo}/${params.essaySheetCount} · Dòng chấm cách nhau ~0,8 cm · Chụp đủ 4 ô vuông góc</text>
          </svg>
        </div>
      `;
    })
    .join('');

  return `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="UTF-8" />
<title>Phiếu tô &amp; Tự luận — ${safeTitle}</title>
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@500;600;700;800&family=JetBrains+Mono:wght@600;700;800&display=swap" rel="stylesheet" />
<style>
  @page { size: A4 portrait; margin: 0; }
  * { box-sizing: border-box; }
  body { margin: 0; background: #E2E8F0; font-family: 'Be Vietnam Pro', Arial, 'Segoe UI', 'DejaVu Sans', sans-serif; }
  .toolbar {
    position: sticky; top: 0; z-index: 10;
    background: #1E293B; color: #fff; padding: 12px 20px;
    display: flex; align-items: center; justify-content: space-between; gap: 12px;
  }
  .toolbar button {
    background: #4A6FA5; color: #fff; border: none; border-radius: 8px;
    padding: 9px 18px; font-weight: 700; cursor: pointer; font-size: 14px;
  }
  .sheet-page {
    width: 210mm; height: 297mm; margin: 16px auto; background: #fff;
    box-shadow: 0 12px 30px rgba(15,23,42,0.18); page-break-after: always; overflow: hidden;
  }
  .sheet-svg { width: 100%; height: 100%; display: block; }
  @media print {
    body { background: #fff; }
    .toolbar { display: none !important; }
    .sheet-page { margin: 0; box-shadow: none; width: 210mm; height: 297mm; }
  }
</style>
</head>
<body>
  <div class="toolbar">
    <span><strong>${safeTitle}</strong> · Mã đề ${safeCode} · P.I: ${layout.mcqCount} câu${layout.tfCount > 0 ? ` · P.II: ${layout.tfCount} Đ/S` : ''}${layout.shortCount > 0 ? ` · P.III: ${layout.shortCount} TLN` : ''}${params.essaySheetCount > 0 ? ` · P.IV: ${params.essaySheetCount} tờ TL` : ''}</span>
    <button onclick="window.print()">In phiếu A4 / Lưu PDF</button>
  </div>
  ${omrPageHtml}
  ${essayPagesHtml}
</body>
</html>`;
}
