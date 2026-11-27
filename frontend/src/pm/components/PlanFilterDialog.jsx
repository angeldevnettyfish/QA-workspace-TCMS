import React from 'react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { FILTER_FIELDS, SCRUM_STATUSES, TEST_RESULTS, blankRule, filterOps, ruleReady, sprintLabel } from '../lib/scrum'

/**
 * "Create Filter": add rules one by one (field, comparison, value) and join each
 * to the ones before it with AND or OR. Only fields a task really has are offered.
 */
export default function PlanFilterDialog({ rules: initial, people, sprints, features, onApply, onClose }) {
  const [rules, setRules] = useState(initial || [])
  const [menu, setMenu] = useState(false)
  const [query, setQuery] = useState('')
  const box = useRef(null)

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  useEffect(() => {
    if (!menu) return undefined
    const away = (e) => !box.current?.contains(e.target) && setMenu(false)
    document.addEventListener('mousedown', away)
    return () => document.removeEventListener('mousedown', away)
  }, [menu])

  const createdBy = useMemo(
    () => [...new Set(people.flatMap((p) => p.tasks.map((t) => t.createdBy)).filter(Boolean))].sort(),
    [people]
  )
  const choices = (field) => {
    switch (field) {
      case 'person': return people.map((p) => [p.id, p.name.trim() || 'unnamed'])
      case 'status': return SCRUM_STATUSES.map((s) => [s, s])
      case 'sprint': return [['', 'Backlog'], ...sprints.map((s, i) => [s.id, sprintLabel(s, i)])]
      case 'feature': return (features || []).map((f) => [f.id, f.feature.trim() || 'untitled'])
      case 'createdBy': return createdBy.map((n) => [n, n])
      case 'testResult': return TEST_RESULTS.map((r) => [r, r])
      default: return []
    }
  }

  const add = (field) => {
    setRules((list) => [...list, blankRule(field, 'and')])
    setMenu(false)
    setQuery('')
  }
  const change = (id, patch) => setRules((list) => list.map((r) => (r.id === id ? { ...r, ...patch } : r)))
  const shown = FILTER_FIELDS.filter((f) => f.label.toLowerCase().includes(query.trim().toLowerCase()))

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal filter-dialog" role="dialog" aria-modal="true" aria-label="Create filter">
        <div className="modal-head">
          <h2>Create Filter</h2>
          <button type="button" className="close" onClick={onClose} title="Close">✕</button>
        </div>
        <div className="modal-body">
          <div className="rule-add" ref={box}>
            <button type="button" className="rule-add-btn" aria-expanded={menu} onClick={() => setMenu((o) => !o)}>
              Add Rule <span aria-hidden="true">▾</span>
            </button>
            {menu && (
              <div className="rule-menu">
                <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search a field" aria-label="Search a field" />
                <ul>
                  {shown.map((f) => (
                    <li key={f.key}><button type="button" onClick={() => add(f.key)}>{f.label}</button></li>
                  ))}
                  {!shown.length && <li className="muted rule-none">No such field</li>}
                </ul>
              </div>
            )}
          </div>

          {!rules.length && <p className="muted">No rules yet — add one to narrow the table.</p>}
          <ul className="rule-list">
            {rules.map((r, i) => {
              const field = FILTER_FIELDS.find((f) => f.key === r.field)
              return (
                <li key={r.id} className="rule-row">
                  {i === 0 ? (
                    <span className="rule-join first">Where</span>
                  ) : (
                    <select className="rule-join" aria-label="Join with the rule above" value={r.join} onChange={(e) => change(r.id, { join: e.target.value })}>
                      <option value="and">AND</option>
                      <option value="or">OR</option>
                    </select>
                  )}
                  <strong className="rule-field">{field.label}</strong>
                  <select aria-label="Comparison" value={r.op} onChange={(e) => change(r.id, { op: e.target.value })}>
                    {filterOps(r.field).map(([k, label]) => (
                      <option key={k} value={k}>{label}</option>
                    ))}
                  </select>
                  {field.type === 'select' ? (
                    <select aria-label="Value" value={r.value} onChange={(e) => change(r.id, { value: e.target.value })}>
                      {r.field !== 'sprint' && <option value="">— choose —</option>}
                      {choices(r.field).map(([v, label]) => (
                        <option key={v} value={v}>{label}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      aria-label="Value"
                      type={field.type === 'date' ? 'date' : field.type === 'number' ? 'number' : 'text'}
                      min={field.type === 'number' ? 0 : undefined}
                      step={field.type === 'number' ? 'any' : undefined}
                      value={r.value}
                      placeholder="value"
                      onChange={(e) => change(r.id, { value: e.target.value })}
                    />
                  )}
                  <button type="button" className="danger" aria-label="Remove this rule" title="Remove this rule" onClick={() => setRules((l) => l.filter((x) => x.id !== r.id))}>✕</button>
                </li>
              )
            })}
          </ul>
          {rules.some((r) => !ruleReady(r)) && <p className="muted">Rules without a value are ignored.</p>}
        </div>
        <div className="modal-foot">
          <button type="button" className="link" disabled={!rules.length} onClick={() => setRules([])}>Clear all</button>
          <div className="spacer" />
          <button type="button" onClick={onClose}>Cancel</button>
          <button type="button" className="primary" onClick={() => onApply(rules)}>Apply</button>
        </div>
      </div>
    </div>
  )
}
