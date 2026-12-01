/**
 * The name of a meeting's own folder and sidebar row: its title; with its day when another meeting holds the
 * title, as people name a recurring meeting (「주간 업무 점검 12월 1일」); numbered when that is held too.
 */
export function meetingFolderName(
  title: string,
  startsAt: number,
  taken: ReadonlySet<string>
): string {
  if (!taken.has(title)) {
    return title
  }
  const day = new Date(startsAt)
  const dated = `${title} ${day.getMonth() + 1}월 ${day.getDate()}일`
  for (let n = 1; ; n++) {
    const name = n === 1 ? dated : `${dated} (${n})`
    if (!taken.has(name)) {
      return name
    }
  }
}
