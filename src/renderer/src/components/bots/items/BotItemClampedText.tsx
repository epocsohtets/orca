// Markdown cut at a height with Show more: the item's description and its long comments.
import { useId, useLayoutEffect, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { BotItemMarkdown } from './BotItemMarkdown'

export function BotItemClampedText({
  text,
  clampClassName,
  fade = false,
  quietToggle = false,
  startOpen = false,
  className,
  render,
  onToggle
}: {
  text: string
  /** The cut's max height. */
  clampClassName: string
  /** Show more as a muted link with a chevron, for a body with more of the comment under it. */
  quietToggle?: boolean
  /** Fade the last lines out once cut. */
  fade?: boolean
  /** Shown whole from the start where it's cut; Show less still folds it. */
  startOpen?: boolean
  className?: string
  /** Draws the text in place of the item's Markdown (a question's heading). */
  render?: (text: string) => React.ReactNode
  /** Before Show more or Show less changes the height. */
  onToggle?: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  const [clamped, setClamped] = useState(false)
  const [cut, setCut] = useState<number | undefined>(undefined)
  const limitRef = useRef<number | null>(null)
  const opening = useRef(startOpen)
  const body = useRef<HTMLDivElement | null>(null)
  const id = useId()
  // Remeasured when the pane narrows or the text's own height changes (an image loads), not only
  // when the text does, so a cut never hides text without Show more. Measured before paint, so text
  // that starts open is never drawn cut first, and only text that is cut gets Show less.
  useLayoutEffect(() => {
    const node = body.current
    if (!node || open) {
      return
    }
    // The cut falls under the last whole line that fits: never half a line, never a faded one.
    // The class's own max height, read while no cut of ours is set on the node.
    if (!node.style.maxHeight) {
      const max = Number.parseFloat(getComputedStyle(node).maxHeight)
      limitRef.current = Number.isFinite(max) ? max : null
    }
    const limit = limitRef.current ?? node.clientHeight
    const measure = (): void => {
      const cutNow = node.scrollHeight > limit + 1
      setClamped(cutNow)
      if (!cutNow) {
        setCut(undefined)
        return
      }
      const top = node.getBoundingClientRect().top
      const range = document.createRange()
      range.selectNodeContents(node)
      let bottom = 0
      for (const rect of range.getClientRects()) {
        const lineBottom = rect.bottom - top
        if (rect.height > 0 && lineBottom <= limit + 0.5 && lineBottom > bottom) {
          bottom = lineBottom
        }
      }
      setCut(bottom > 0 ? Math.ceil(bottom) : undefined)
    }
    measure()
    if (opening.current) {
      opening.current = false
      if (node.scrollHeight > node.clientHeight + 1) {
        setOpen(true)
        return
      }
    }
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    if (node.firstElementChild) {
      observer.observe(node.firstElementChild)
    }
    return () => observer.disconnect()
  }, [text, open])
  return (
    <div className={className}>
      <div
        ref={body}
        id={id}
        style={open || cut === undefined ? undefined : { maxHeight: cut }}
        className={
          open
            ? undefined
            : cn(
                'overflow-hidden',
                clampClassName,
                fade &&
                  clamped &&
                  cut === undefined &&
                  '[mask-image:linear-gradient(to_bottom,#000_calc(100%-44px),transparent)]',
                // List markers hang left of the text: room for them inside the clip and mask.
                quietToggle && '-ml-4 pl-4'
              )
        }
      >
        {render ? render(text) : <BotItemMarkdown text={text} />}
      </div>
      {clamped || open ? (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          className={
            quietToggle
              ? 'mt-1 flex items-center gap-0.5 rounded-sm text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring'
              : 'text-xs font-medium text-foreground hover:underline'
          }
          onClick={() => {
            onToggle?.()
            setOpen(!open)
          }}
        >
          {open
            ? t('bots.items.view.showLess', 'Show less')
            : t('bots.items.view.showMore', 'Show more')}
          {quietToggle ? (
            <ChevronDown
              className={cn(
                'size-3 transition-transform motion-reduce:transition-none',
                open && 'rotate-180'
              )}
            />
          ) : null}
        </button>
      ) : null}
    </div>
  )
}
