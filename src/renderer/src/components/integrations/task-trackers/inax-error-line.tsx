import { AlertCircle } from 'lucide-react'
import { cn } from '@/lib/class-names'
import { inaxErrorText } from '@/lib/inax/inax-store'
import type { InaxError } from '../../../../../shared/inax/inax-types'

/** An inAX failure as the Linear card shows its own: an icon and one line in the destructive tone. */
export function InaxErrorLine({
  error,
  id,
  className
}: {
  error: InaxError
  id?: string
  className?: string
}): React.JSX.Element {
  return (
    <span
      id={id}
      role="alert"
      data-inax-error={error.kind}
      className={cn('flex min-w-0 items-center gap-1 text-xs text-destructive', className)}
    >
      <AlertCircle className="size-3.5 shrink-0" />
      <span className="truncate">{inaxErrorText(error)}</span>
    </span>
  )
}
