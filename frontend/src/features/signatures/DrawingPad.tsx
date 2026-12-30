import { useImperativeHandle, useLayoutEffect, useRef, useState } from 'react'
import type { Ref } from 'react'
import SignatureCanvas from 'react-signature-canvas'
import { addStroke, createInk, fitInk, IDENTITY } from './preservedInk'
import type { Ink } from './preservedInk'

const PEN_COLOR = '#14213d'

export interface DrawingPadHandle {
  isEmpty: () => boolean
  clear: () => void
  getCanvas: () => HTMLCanvasElement
}

export function DrawingPad({ ref, describedBy }: { ref: Ref<DrawingPadHandle>; describedBy: string }) {
  const signaturePad = useRef<SignatureCanvas | null>(null)
  const [hasInk, setHasInk] = useState(false)
  // Last visible size of the canvas; null until it has been shown.
  const layout = useRef<{ width: number; height: number; ratio: number } | null>(null)
  const ink = useRef<Ink | null>(null)
  const view = useRef(IDENTITY)
  // How many of signature_pad's strokes are already preserved in `ink`.
  const preserved = useRef(0)

  useImperativeHandle(ref, () => ({
    isEmpty: () => signaturePad.current?.isEmpty() ?? true,
    clear: () => {
      signaturePad.current?.clear()
      ink.current = null
      view.current = IDENTITY
      preserved.current = 0
      setHasInk(false)
    },
    getCanvas: () => signaturePad.current!.getCanvas(),
  }))

  // Assigning a canvas size wipes it, so this replaces the library's own resize
  // handling (clearOnResize) and repaints the strokes afterwards.
  // A layout effect, so the canvas is sized (and therefore wiped) before anyone can draw on it.
  useLayoutEffect(() => {
    function sync() {
      const pad = signaturePad.current
      if (!pad) return
      const canvas = pad.getCanvas()
      const size = {
        width: canvas.offsetWidth,
        height: canvas.offsetHeight,
        ratio: Math.max(window.devicePixelRatio || 1, 1),
      }
      // Hidden (photo mode): keep the bitmap as it is until the pad is shown again.
      if (!size.width || !size.height) return
      const before = layout.current
      if (before && before.width === size.width && before.height === size.height && before.ratio === size.ratio) return

      if (before) {
        const added = pad.toData().slice(preserved.current)
        if (added.length) {
          ink.current ??= createInk(before)
          for (const stroke of added) addStroke(ink.current, stroke, view.current, before)
        }
      }
      layout.current = size

      canvas.width = size.width * size.ratio
      canvas.height = size.height * size.ratio
      const context = canvas.getContext('2d')!
      pad.clear()
      view.current = ink.current ? fitInk(ink.current, size) : IDENTITY
      if (ink.current) {
        const { scale, dx, dy } = view.current
        context.setTransform(size.ratio * scale, 0, 0, size.ratio * scale, size.ratio * dx, size.ratio * dy)
        // A copy: signature_pad appends new strokes to the array it is given.
        pad.fromData(ink.current.strokes.slice())
      }
      // New strokes are drawn in the pad's own CSS pixels again.
      context.setTransform(size.ratio, 0, 0, size.ratio, 0, 0)
      preserved.current = ink.current?.strokes.length ?? 0
      setHasInk(!pad.isEmpty())
    }

    sync()
    window.addEventListener('resize', sync)
    // Also catches size changes without a window resize, such as the pad being shown.
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(sync)
    observer?.observe(signaturePad.current!.getCanvas())
    return () => {
      window.removeEventListener('resize', sync)
      observer?.disconnect()
    }
  }, [])

  return (
    <div className="pad">
      <SignatureCanvas
        ref={signaturePad}
        penColor={PEN_COLOR}
        clearOnResize={false}
        onBegin={() => setHasInk(true)}
        canvasProps={{
          className: 'pad__canvas',
          role: 'img',
          'aria-label': 'Área para dibujar la firma. Dibuje con el mouse, el dedo o un lápiz óptico.',
          'aria-describedby': describedBy,
        }}
      />
      {/* DOM overlays: they are never part of the exported image. */}
      <span className={hasInk ? 'pad__line' : 'pad__line pad__line--empty'} aria-hidden="true" />
      {!hasInk && <span className="pad__cue">Firme aquí</span>}
    </div>
  )
}
