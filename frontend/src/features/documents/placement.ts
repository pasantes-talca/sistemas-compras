/*
 * Signature placement geometry. Every value is NORMALIZED (0..1, top-left origin) relative to the
 * page, so it does not depend on how big the preview is drawn or on the DPI it was rendered at.
 * The box is the signature image plus a caption strip below it, matching what the server stamps.
 */

export interface Box {
  x: number
  y: number
  width: number
}

export interface PlacementGeometry {
  /** Signature PNG width / height. */
  aspect: number
  /** Page size in any unit; only their ratio matters. */
  pageWidth: number
  pageHeight: number
  /** Caption strip height as a fraction of the page height. */
  captionHeight: number
}

/** The server rejects widths of 0.05 or less. */
export const MIN_WIDTH = 0.06
/** Smallest serializable width the server still accepts, for signatures too tall for MIN_WIDTH. */
const SERVER_MIN_WIDTH = 0.050001
export const NUDGE_STEP = 0.01
export const NUDGE_STEP_LARGE = 0.05

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), Math.max(lo, hi))

export function boxHeight(width: number, g: PlacementGeometry): number {
  return (width * g.pageWidth) / g.aspect / g.pageHeight + g.captionHeight
}

/** Widest stamp that still fits above the bottom edge when its top is at `y`. */
function maxWidthAt(y: number, g: PlacementGeometry): number {
  return ((1 - y - g.captionHeight) * g.aspect * g.pageHeight) / g.pageWidth
}

/** Limits the width so that image plus caption also fit the page height. */
function fitWidth(width: number, g: PlacementGeometry): number {
  const max = Math.min(1, maxWidthAt(0, g))
  return clamp(width, Math.min(MIN_WIDTH, Math.max(max, SERVER_MIN_WIDTH)), max)
}

export function clampBox(box: Box, g: PlacementGeometry): Box {
  const width = fitWidth(box.width, g)
  const x = clamp(box.x, 0, 1 - width)
  const y = clamp(box.y, 0, 1 - boxHeight(width, g))
  return { x, y, width }
}

/** A stamp centred on the point (px, py), pushed back inside the page if needed. */
export function placeAt(px: number, py: number, wanted: number, g: PlacementGeometry): Box {
  const width = fitWidth(wanted, g)
  return clampBox({ x: px - width / 2, y: py - boxHeight(width, g) / 2, width }, g)
}

export function dragBox(
  start: Box,
  dxPx: number,
  dyPx: number,
  frame: { width: number; height: number },
  g: PlacementGeometry,
): Box {
  return clampBox({ ...start, x: start.x + dxPx / frame.width, y: start.y + dyPx / frame.height }, g)
}

/** Resizes from the corner handle: the top-left stays put, width follows the horizontal drag. */
export function resizeBox(start: Box, dxPx: number, frame: { width: number }, g: PlacementGeometry): Box {
  const wanted = start.width + dxPx / frame.width
  const width = clamp(wanted, MIN_WIDTH, Math.min(1 - start.x, maxWidthAt(start.y, g)))
  return clampBox({ ...start, width }, g)
}

const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
}

export function nudgeBox(box: Box, key: string, large: boolean, g: PlacementGeometry): Box {
  const dir = ARROWS[key]
  if (!dir) return box
  const step = large ? NUDGE_STEP_LARGE : NUDGE_STEP
  return clampBox({ ...box, x: box.x + dir[0] * step, y: box.y + dir[1] * step }, g)
}

/** Rounds DOWN so the serialized box can never poke past the page edge. */
function fmt(v: number): string {
  return String(Math.floor(v * 1e6 + 1e-6) / 1e6)
}

export function toPlacementFields(box: Box, page: number): Record<string, string> {
  return {
    placementMode: 'manual',
    placementX: fmt(box.x),
    placementY: fmt(box.y),
    placementWidth: fmt(box.width),
    placementPage: String(page),
  }
}
