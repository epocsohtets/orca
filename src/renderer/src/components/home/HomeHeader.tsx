import React from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { HOME_META_CLASS } from './HomeCard'

/** Greeting and date; the actions sit at the right. One greeting all day. */
export function HomeGreeting({
  name,
  date,
  children
}: {
  name: string
  date: string
  children: React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <HomePageHeading title={t('home.header.day', 'Hello, {{name}}', { name })} line={date}>
      {children}
    </HomePageHeading>
  )
}

/** The top of a board page: its name, the date, actions at the right. */
export function HomePageHeading({
  title,
  line,
  before,
  children
}: {
  title: string
  /** The line under the title (the date); none on a form. */
  line?: string
  /** A way back, above the title. */
  before?: React.ReactNode
  children?: React.ReactNode
}): React.JSX.Element {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="flex min-w-0 flex-col items-start gap-1">
        {before}
        <h1
          tabIndex={-1}
          data-page-heading=""
          className="text-xl leading-7 font-semibold tracking-tight text-foreground outline-none"
        >
          {title}
        </h1>
        {line ? <p className={HOME_META_CLASS}>{line}</p> : null}
      </div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </header>
  )
}

export type HomeStep = {
  id: string
  title: string
  detail: string
  action: string
  run: () => void
}

/** Nothing is connected yet: the first steps, in order. */
export function HomeFirstSteps({ steps }: { steps: HomeStep[] }): React.JSX.Element {
  const t = useTranslate()
  return (
    <Card size="sm" data-home-card="first-run">
      <section aria-label={t('home.firstRun.title', 'Start here')} className="flex flex-col">
        <h2 className="px-4 pb-2 text-sm font-semibold text-foreground">
          {t('home.firstRun.title', 'Start here')}
        </h2>
        <ol className="divide-y divide-border border-t border-border">
          {steps.map((step, index) => (
            <li key={step.id} className="flex items-center gap-3 px-4 py-3">
              <span
                aria-hidden
                className="flex size-6 shrink-0 items-center justify-center rounded-full border border-border text-xs tabular-nums text-foreground"
              >
                {index + 1}
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="text-[13px] text-foreground">{step.title}</span>
                <span className={HOME_META_CLASS}>{step.detail}</span>
              </span>
              <Button
                type="button"
                variant={index === 0 ? 'default' : 'outline'}
                size="xs"
                className="shrink-0"
                onClick={step.run}
              >
                {step.action}
              </Button>
            </li>
          ))}
        </ol>
      </section>
    </Card>
  )
}
