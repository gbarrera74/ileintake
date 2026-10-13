import 'server-only'
import { defaultSchedule, DEFAULT_CHECKLIST, newId } from './store'
import type { Enrollment } from './types'

// Made-up families for the test site (PORTAL_TEST_MODE only). Their emails use
// the reserved .test domain, so nothing can ever be sent to a real person.

const FAMILIES: [string, string, string, number, number[], number][] = [
  // first, last, parent, price, payments (dollars), checklist items done
  ['Aoife', 'Sample', 'Mary Sample', 6550, [600], 3],
  ['Liam', 'Test', 'John Test', 6050, [6050], 8],
  ['Grace', 'Demo', 'Ann Demo', 6550, [], 1],
  ['Owen', 'Example', 'Pat Example', 6550, [600, 1000], 5],
  ['Niamh', 'Placeholder', 'Sue Placeholder', 6550, [300], 2],
  ['Cian', 'Sampleton', 'Tom Sampleton', 6550, [600], 3],
]

export function sampleEnrollments(tripId: string): Enrollment[] {
  return FAMILIES.map(([first, last, parent, price, pays, done], i) => ({
    id: newId(),
    tripId,
    student: { firstName: first, lastName: last, email: `${first.toLowerCase()}@student.test` },
    guardians: [{ name: parent, email: `${last.toLowerCase()}.parent@family.test` }],
    price: price * 100,
    schedule: defaultSchedule(price * 100),
    payments: pays.map((d, j) => ({ id: newId(), date: `2026-${String(9 + j).padStart(2, '0')}-${String(5 + i).padStart(2, '0')}`, amount: d * 100, method: j % 2 ? 'transfer' as const : 'check' as const, note: j % 2 ? undefined : `Check #${1040 + i * 2 + j}` })),
    checklist: DEFAULT_CHECKLIST.map((c, k) => ({ ...c, done: k < done, doneAt: k < done ? '2026-10-01' : undefined })),
    uploads: [],
    createdAt: new Date().toISOString(),
  }))
}
