// Local replacement for react-signature-canvas getTrimmedCanvas(): its trim-canvas
// dependency is CommonJS and breaks under Vite ("import_build.default is not a function").

export interface InkBounds {
  x: number
  y: number
  width: number
  height: number
}

/** Bounding box of every pixel with non-zero alpha, or null if the image is empty. */
export function findInkBounds(data: Uint8ClampedArray, width: number, height: number): InkBounds | null {
  let minX = width
  let minY = height
  let maxX = -1
  let maxY = -1
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] === 0) continue
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (y < minY) minY = y
      if (y > maxY) maxY = y
    }
  }
  if (maxX < 0) return null
  return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 }
}

/** Returns a new canvas cropped to the drawn ink. Falls back to the source canvas when empty. */
export function trimCanvas(source: HTMLCanvasElement): HTMLCanvasElement {
  const ctx = source.getContext('2d')
  if (!ctx) return source
  const { data } = ctx.getImageData(0, 0, source.width, source.height)
  const bounds = findInkBounds(data, source.width, source.height)
  if (!bounds) return source
  const out = document.createElement('canvas')
  out.width = bounds.width
  out.height = bounds.height
  out.getContext('2d')?.putImageData(ctx.getImageData(bounds.x, bounds.y, bounds.width, bounds.height), 0, 0)
  return out
}
