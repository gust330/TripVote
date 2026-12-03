import assert from 'node:assert/strict'
import { test } from 'node:test'
import { calculateFinances, makeCalendar, ranking, safeLink } from '../src/planning.js'

test('splits cents without rounding drift or charging travelers who joined later', () => {
  const members = ['a', 'b', 'c', 'later'].map(id => ({ id }))
  const expenses = [
    { amount: 100, person: 'a', people: ['c', 'b', 'a'] },
    { amount: 20, person: 'b', people: ['c', 'a'] }
  ]
  assert.deepEqual(calculateFinances(expenses, members), {
    total: 120,
    transfers: [{ from: 'b', to: 'a', amount: 13 }, { from: 'c', to: 'a', amount: 43 }]
  })
})

test('counts legacy votes and modern single- or multiple-choice preferences', () => {
  assert.deepEqual(ranking([{ months: ['5', '5'] }, { months: null }, { months: ['6', '5'] }], 'months', { 5: 'Maio', 6: 'Junho' }), [
    { id: '5', name: 'Maio', count: 2 }, { id: '6', name: 'Junho', count: 1 }
  ])
  assert.deepEqual(ranking([{ budget: 'low' }], 'budget', { low: 'Até 300 €', high: '600–1.000 €' }), [
    { id: 'low', name: 'Até 300 €', count: 1 }
  ])
})

test('rejects non-web booking links and embedded credentials', () => {
  assert.equal(safeLink('javascript:alert(1)'), '')
  assert.equal(safeLink('https://someone@example.org/path'), '')
  assert.equal(safeLink('https://example.org/reserva'), 'https://example.org/reserva')
})

test('writes all-day and local-time calendar events, folding long UTF-8 lines', () => {
  const output = makeCalendar([
    { id: 'a', title: 'Funchal, chegada; ônibus', date: '2027-05-21', time: '14:30', notes: 'Uma linha\nOutra' },
    { id: 'b', title: 'São '.repeat(60), date: '2027-05-22' }
  ], new Date('2026-11-23T12:00:00Z'))
  assert.match(output, /DTSTAMP:20261123T120000Z/)
  assert.match(output, /DTSTART:20270521T143000/)
  assert.match(output, /DTSTART;VALUE=DATE:20270522/)
  assert.ok(output.includes('SUMMARY:Funchal\\, chegada\\; ônibus'))
  assert.ok(output.includes('DESCRIPTION:Uma linha\\nOutra'))
  assert.ok(output.split('\r\n').every(line => Buffer.byteLength(line, 'utf8') <= 75))
  assert.ok(output.replace(/\r\n /g, '').includes('São '.repeat(60)))
})

test('omits ideas without dates from calendar exports', () => {
  const output = makeCalendar([
    { id: 'idea', title: 'Passeio pelo mercado', date: '' },
    { id: 'scheduled', title: 'Visita ao museu', date: '2027-05-21' }
  ])
  assert.match(output, /UID:scheduled@tripvote/)
  assert.doesNotMatch(output, /Passeio pelo mercado|UID:idea@tripvote/)
})
