import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validateEdit } from '../lib/forms/application'
import { editApplication, fromApplication } from '../lib/portal/intake'
import type { Enrollment } from '../lib/portal/types'

// No database needed: these work on plain records.
const answers = {
  firstName: 'Aoife', lastName: 'Test', email: 'aoife@exmaple.com', dateOfBirth: '2001-05-02', ageByJune: '15',
  guardian1FirstName: 'Mary', guardian1LastName: 'Test', guardian1Email: 'home@example.com', guardian1Phone: '555-0100',
  guardian2FirstName: 'Pat', guardian2LastName: 'Test', guardian2Email: 'home@example.com',
  whyIle: 'Line one\nLine two', diet: 'Vegan', heardAbout: 'A friend',
}
const record = () => ({ id: 'a', ...fromApplication(answers), application: { submittedAt: '2026-11-01T00:00:00Z', answers: { ...answers } } }) as unknown as Enrollment
const edit = (e: Enrollment, changes: Record<string, string>) => {
  const v = validateEdit(e.application!.answers, { ...e.application!.answers, ...changes })
  assert.ok(v.ok)
  editApplication(e, v.answers, 'staff@example.com')
  return v
}

test('email and birthdate corrections reach the application and the student record', () => {
  const e = record()
  const v = edit(e, { email: 'Aoife@example.com', dateOfBirth: '2011-05-02' })
  assert.deepEqual(v.changed.map((f) => f.name), ['dateOfBirth', 'email'])
  assert.equal(e.application!.answers.dateOfBirth, '2011-05-02')
  assert.equal(e.student.email, 'aoife@example.com')
  assert.equal(e.profile!.birthdate, '2011-05-02')
  assert.equal(e.application!.editedBy, 'staff@example.com')
  assert.equal(e.application!.submittedAt, '2026-11-01T00:00:00Z')
})

test('only changed answers are checked, and bad ones are refused', () => {
  // `answers` has no address, school and so on; that doesn't block other fixes.
  const same = validateEdit(answers, { ...answers, whyIle: 'Line one\r\nLine two', diet: ['Vegan'] })
  assert.ok(same.ok && same.changed.length === 0)
  for (const bad of [{ email: 'nope' }, { email: '' }, { ageByJune: '42' }, { dateOfBirth: 'May 2' }]) {
    const v = validateEdit(answers, { ...answers, ...bad })
    assert.ok(!v.ok)
    assert.deepEqual(v.invalid.map((f) => f.name), Object.keys(bad))
  }
})

test('what staff already changed on the student record is kept', () => {
  const e = record()
  e.profile!.school = 'Set by staff'
  e.guardians[0] = { ...e.guardians[0], relation: 'Mother', phone: '555-9999' }
  e.staffNotes = `Call after 5\n${e.staffNotes}`
  edit(e, { guardian1Email: 'mary@example.com', diet: 'Vegetarian' })
  assert.equal(e.profile!.school, 'Set by staff')
  assert.deepEqual(e.guardians[0], { name: 'Mary Test', email: 'mary@example.com', phone: '555-9999', relation: 'Mother' })
  assert.equal(e.guardians[1].email, 'home@example.com')
  assert.equal(e.staffNotes, 'Call after 5\nDiet (from application): Vegetarian\nHeard about ILE: A friend')
})

test('parents who share an email are told apart, and a guardian can be removed or added', () => {
  const e = record()
  edit(e, { guardian2Email: 'pat@example.com' })
  assert.deepEqual(e.guardians.map((g) => g.email), ['home@example.com', 'pat@example.com'])
  const gone = { guardian2FirstName: '', guardian2LastName: '', guardian2Email: '' }
  edit(e, gone)
  assert.deepEqual(e.guardians.map((g) => g.name), ['Mary Test'])
  edit(e, { guardian2FirstName: 'Sean', guardian2Email: 'sean@example.com' })
  assert.deepEqual(e.guardians.map((g) => g.name), ['Mary Test', 'Sean'])
})
