/** Each item's number, given once and kept across restarts (inAX has none): a row leaving the list never moves
 *  another item's number. */
const NUMBERS_KEY = 'orca.poc.home-item-numbers.v1'
const numbers = new Map<string, number>(
  (() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(NUMBERS_KEY) ?? '[]')
      return Array.isArray(saved)
        ? saved.filter(
            (entry): entry is [string, number] =>
              Array.isArray(entry) && typeof entry[0] === 'string' && typeof entry[1] === 'number'
          )
        : []
    } catch {
      return []
    }
  })()
)
const saveNumbers = (): void => {
  try {
    localStorage.setItem(NUMBERS_KEY, JSON.stringify([...numbers]))
  } catch {
    // A full or blocked store only costs the numbers their memory.
  }
}
export const homeItemNumber = (uid: string): number => {
  const known = numbers.get(uid)
  if (known !== undefined) {
    return known
  }
  numbers.set(uid, numbers.size + 1)
  saveNumbers()
  return numbers.size
}

/** Starting the sample over numbers its items from 1 again. */
export function resetHomeItemNumbers(): void {
  numbers.clear()
  saveNumbers()
}
