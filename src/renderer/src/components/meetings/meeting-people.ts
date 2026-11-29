import { create } from 'zustand'
import { useInaxStore } from '@/lib/inax/inax-store'
import type { MeetingPerson } from './meeting-types'

export const MAKO = 'mako'
export const JIHO = 'jiho'
export const MINA = 'mina'
export const DAEUN = 'daeun'
export const HYUNWOO = 'hyunwoo'
export const JIWOO = 'jiwoo'

// One sample team for Home, Tasks, Chat and Meetings. 마코 is the person the app belongs to.
export const MEETING_PEOPLE: MeetingPerson[] = [
  { id: MAKO, name: '마코', role: '마케팅 팀장' },
  { id: JIHO, name: '박지호', role: '콘텐츠 마케터' },
  { id: MINA, name: '이민아', role: '운영 매니저' },
  { id: DAEUN, name: '정다은', role: '고객지원 리드' },
  { id: HYUNWOO, name: '최현우', role: '디자이너' },
  { id: JIWOO, name: '김지우', role: '마케팅 본부장' }
]

/** Signed in to real inAX, the people of my organization there; null while the sample team is the people. */
export const useInaxMeetingPeople = create<{ people: MeetingPerson[] | null }>(() => ({
  people: null
}))

/** Who a meeting can invite and name: my inAX organization when signed in, the sample team otherwise. */
export const meetingPeople = (): MeetingPerson[] =>
  useInaxMeetingPeople.getState().people ?? MEETING_PEOPLE

export function useMeetingPeople(): MeetingPerson[] {
  return useInaxMeetingPeople((state) => state.people) ?? MEETING_PEOPLE
}

/** Whether the app is seen through my own eyes: 마코 in the sample, my inAX account when signed in. */
export const isViewingAsMe = (viewerId: string): boolean =>
  viewerId === MAKO || viewerId === useInaxStore.getState().account?.membershipId

export const personName = (id: string): string =>
  (useInaxMeetingPeople.getState().people ?? []).find((person) => person.id === id)?.name ??
  MEETING_PEOPLE.find((person) => person.id === id)?.name ??
  id
