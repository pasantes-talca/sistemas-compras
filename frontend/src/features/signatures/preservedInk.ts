// Keeps the unsaved drawing across canvas resizes, as vectors rather than pixels.
//
// Strokes are stored in "reference" coordinates: the CSS pixels of the pad as it
// was when the first stroke was preserved. The on-screen view is always derived
// from that fixed reference, never from the previous view, so resizing many times
// loses nothing.
import type SignaturePad from 'signature_pad'

export type Stroke = SignaturePad.Point[]

interface Size {
  width: number
  height: number
}

/** Maps reference coordinates to the pad: view = reference * scale + (dx, dy). */
export interface View {
  scale: number
  dx: number
  dy: number
}

export interface Ink {
  strokes: Stroke[]
  reference: Size
  /** Area holding the reference pad and every stroke, so that none gets cut off. */
  bounds: { left: number; top: number; right: number; bottom: number }
}

export const IDENTITY: View = { scale: 1, dx: 0, dy: 0 }

// Distance from the bottom of the pad to its baseline (.pad__line).
const BASELINE = 36
// signature_pad's default maxWidth, which it uses as a dot radius.
const PEN_RADIUS = 2.5

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max)

export function createInk({ width, height }: Size): Ink {
  return { strokes: [], reference: { width, height }, bounds: { left: 0, top: 0, right: width, bottom: height } }
}

/**
 * signature_pad 2.3.2 records a two point stroke as [a, b, a] and paints nothing
 * when replaying it, although it painted a dot at `a` while drawing.
 */
function replayable(stroke: Stroke): Stroke {
  const [first, , last] = stroke
  const twoPoints = stroke.length === 3 && first.x === last.x && first.y === last.y && first.time === last.time
  return twoPoints ? [first] : stroke
}

/** Adds a stroke drawn on a pad of size `pad` while `view` was in effect. */
export function addStroke(ink: Ink, stroke: Stroke, view: View, pad: Size) {
  const toReference = (x: number, y: number) => ({
    x: (x - view.dx) / view.scale,
    y: (y - view.dy) / view.scale,
  })
  ink.strokes.push(
    replayable(stroke).map((point) => {
      // The point plus its pen width, limited to what was visible: a finger can
      // be dragged off the pad.
      const from = toReference(clamp(point.x - PEN_RADIUS, 0, pad.width), clamp(point.y - PEN_RADIUS, 0, pad.height))
      const to = toReference(clamp(point.x + PEN_RADIUS, 0, pad.width), clamp(point.y + PEN_RADIUS, 0, pad.height))
      const { bounds } = ink
      bounds.left = Math.min(bounds.left, from.x)
      bounds.top = Math.min(bounds.top, from.y)
      bounds.right = Math.max(bounds.right, to.x)
      bounds.bottom = Math.max(bounds.bottom, to.y)
      return { ...point, ...toReference(point.x, point.y) } as SignaturePad.Point
    }),
  )
}

/** Uniform fit of the ink into the pad: centred, keeping the writing on the baseline. */
export function fitInk({ reference, bounds }: Ink, pad: Size): View {
  const width = bounds.right - bounds.left
  const height = bounds.bottom - bounds.top
  const scale = Math.min(pad.width / width, pad.height / height)
  const onBaseline = pad.height - BASELINE - scale * (reference.height - BASELINE)
  return {
    scale,
    dx: (pad.width - scale * width) / 2 - scale * bounds.left,
    dy: clamp(onBaseline, -scale * bounds.top, pad.height - scale * bounds.bottom),
  }
}
