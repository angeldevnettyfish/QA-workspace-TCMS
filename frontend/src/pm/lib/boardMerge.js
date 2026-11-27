/** Preserve edits made while a save or refresh is in flight. */
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b)
export class BoardConflict extends Error {
  constructor(message) { super(message); this.name = 'BoardConflict' }
}
export function mergeValue(base, local, remote, path = 'board') {
  if (equal(local, base)) return remote
  if (equal(remote, base) || equal(local, remote)) return local
  const object = (v) => v && typeof v === 'object' && !Array.isArray(v)
  if (base === undefined && object(local) && object(remote)) base = {}
  if ([base, local, remote].every(object)) {
    const result = {}
    for (const key of new Set([...Object.keys(remote), ...Object.keys(local), ...Object.keys(base)])) {
      const value = mergeValue(base[key], local[key], remote[key], `${path}.${key}`)
      if (value !== undefined) result[key] = value
    }
    return result
  }
  if ([base, local, remote].every(Array.isArray) && [base, local, remote].every((items) => items.every((item) => object(item) && item.id))) {
    return Object.values(mergeValue(...[base, local, remote].map((items) => Object.fromEntries(items.map((item) => [item.id, item]))), path))
  }
  if (path.endsWith('.updatedAt') && typeof local === 'string' && typeof remote === 'string') return local > remote ? local : remote
  throw new BoardConflict(`Concurrent edit: ${path}. Your changes are kept locally. Reload and review before saving.`)
}
const flatten = (board) => {
  const people = {}, tasks = {}, sprints = {}
  for (const person of board.people || []) {
    const { tasks: owned = [], ...fields } = person
    people[person.id] = fields
    for (const task of owned) tasks[task.id] = { ...task, _owner: person.id }
  }
  for (const sprint of board.sprints || []) sprints[sprint.id] = sprint
  return { people, tasks, sprints }
}
export function mergeBoard(base, local, remote) {
  const merged = structuredClone(mergeValue(flatten(base), flatten(local), flatten(remote)))
  const people = Object.fromEntries(Object.entries(merged.people).map(([id, person]) => [id, { ...person, tasks: [] }]))
  for (const { _owner, ...task } of Object.values(merged.tasks)) {
    if (!people[_owner]) throw new BoardConflict('Task owner was removed by another user. Reload and review before saving.')
    people[_owner].tasks.push(task)
  }
  return { people: Object.values(people), sprints: Object.values(merged.sprints) }
}
export const sameBoard = (a, b) => equal(flatten(a), flatten(b))
