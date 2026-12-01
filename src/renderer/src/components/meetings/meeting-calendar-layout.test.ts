import { describe, expect, it } from 'vitest'
import { calendarDays, daySegments, type CalendarEntry } from './meeting-calendar-layout'

const at = (day: number, hour: number, minute = 0): number =>
  new Date(2026, 11, day, hour, minute).getTime()
const entry = (id: string, startsAt: number, endsAt: number): CalendarEntry => ({
  id,
  title: id,
  startsAt,
  endsAt,
  allDay: false,
  place: '',
  meeting: null
})

describe('meeting calendar layout', () => {
  it('cuts a meeting across midnight to each day and puts overlapping meetings side by side', () => {
    const entries = [
      entry('late', at(1, 23), at(2, 1)),
      entry('a', at(2, 10), at(2, 11)),
      entry('b', at(2, 10, 30), at(2, 11, 30)),
      entry('c', at(2, 11), at(2, 12)),
      entry('alone', at(2, 15), at(2, 15, 30))
    ]
    const place = (day: number): string[] =>
      daySegments(entries, at(day, 0)).map(
        (s) => `${s.entry.id} ${s.from}-${s.to} ${s.lane + 1}/${s.lanes}`
      )
    expect(place(1)).toEqual(['late 1380-1440 1/1'])
    expect(place(2)).toEqual([
      'late 0-60 1/1',
      'a 600-660 1/2',
      'b 630-690 2/2',
      'c 660-720 1/2',
      'alone 900-930 1/1'
    ])
  })

  it('draws a one-minute meeting as a block that holds a title line, beside the one right after it', () => {
    const entries = [
      entry('first', at(2, 13, 59), at(2, 14)),
      entry('second', at(2, 14), at(2, 14, 1)),
      entry('last', at(2, 23, 58), at(2, 23, 59))
    ]
    expect(
      daySegments(entries, at(2, 0)).map(
        (s) => `${s.entry.id} ${s.from}-${s.to} ${s.lane + 1}/${s.lanes}`
      )
    ).toEqual(['first 835-850 1/2', 'second 840-855 2/2', 'last 1425-1440 1/1'])
  })

  it('shows a month as whole Monday-to-Sunday weeks', () => {
    const days = calendarDays('month', at(1, 9))
    expect(days.length).toBe(35)
    expect(new Date(days[0]!).getDate()).toBe(30)
    expect(new Date(days.at(-1)!).getDate()).toBe(3)
  })
})
