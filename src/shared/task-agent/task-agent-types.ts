/** How the settlement step picks the amounts out of line. */
export type SettlementOutlierRule =
  | { kind: 'average'; times: number }
  | { kind: 'over'; won: number }

/** What the settlement step read and wrote: the numbers the agent reports, computed from the file. */
export type SettlementSummary = {
  sourceName: string
  resultName: string
  resultPath: string
  rowCount: number
  total: number
  categories: { name: string; count: number; sum: number }[]
  outliers: {
    line: number
    date: string
    category: string
    memo: string
    amount: number
    reason: string
  }[]
  ruleText: string
  /** The sheet is a summary with a count column: a row is many expenses, so no single amount can be out of line. */
  counted?: boolean
  /** The folder's summary sheet beside the line list read: what it says the same expenses come to. */
  check?: { sourceName: string; count: number; total: number }
}
