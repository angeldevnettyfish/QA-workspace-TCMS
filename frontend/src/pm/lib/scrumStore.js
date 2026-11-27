import {
  loadPeople, loadScrumView, loadSprints, normalizePerson, normalizeSprint,
  savePeople, saveScrumView, saveSprints
} from './scrum.js'

const URL = '/api/resources/scrum'
const PENDING = 'spent-time.scrum.tab-draft.v2'
const LEGACY_PENDING = 'spent-time.scrum.pending-base'
const TIMEOUT = 15000
const withTimeout = (request) => {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT)
  return request(controller.signal).finally(() => clearTimeout(timer))
}
// Keep the exact server snapshot separate from display-only defaults.
const wireBoard = (raw = {}) => ({ people: raw.people ?? [], sprints: raw.sprints ?? [] })
export const normalizeBoard = (raw = {}) => ({
  people: (raw.people ?? []).filter(Boolean).map(normalizePerson),
  sprints: (raw.sprints ?? []).filter(Boolean).map(normalizeSprint)
})
const responseBody = async (response) => {
  const body = await response.json()
  if (!response.ok) {
    const error = new Error(body.detail?.message || body.detail || `Server answered ${response.status}`)
    error.conflict = response.status === 409
    throw error
  }
  return body
}
export async function fetchScrum() {
  const response = await withTimeout((signal) => fetch(URL, { signal, credentials: 'include', cache: 'no-store' }))
  const raw = await responseBody(response)
  return { ...normalizeBoard(raw), base: wireBoard(raw), revision: raw._revision ?? 0 }
}
const readLocal = () => ({ people: loadPeople(), sprints: loadSprints(), view: loadScrumView() })
export function mirrorScrum(people, sprints, view) {
  const peopleSaved = savePeople(people)
  const sprintsSaved = saveSprints(sprints)
  saveScrumView(view)
  return peopleSaved && sprintsSaved
}
// One atomic record per tab: another tab cannot replace either half of a draft.
export function rememberPending(base, revision, board) {
  try {
    sessionStorage.setItem(PENDING, JSON.stringify({ base: wireBoard(base), revision, board: wireBoard(board) }))
    return true
  } catch { return false }
}
export function clearPending() {
  try { sessionStorage.removeItem(PENDING) } catch { /* database remains authoritative */ }
}
export async function initScrum() {
  const local = readLocal()
  let pending
  try { pending = JSON.parse(sessionStorage.getItem(PENDING)) } catch { /* no draft in this tab */ }
  try {
    const remote = await fetchScrum()
    let draftBackup = null
    // Preserve the previous shared draft, but do not repeatedly replay a potentially
    // mismatched draft/base pair written by different tabs of the old version.
    const legacy = localStorage.getItem(LEGACY_PENDING)
    if (legacy) {
      draftBackup = `spent-time.scrum.legacy-draft-backup.${Date.now()}`
      localStorage.setItem(draftBackup, JSON.stringify({ ...local, pending: JSON.parse(legacy) }))
      localStorage.removeItem(LEGACY_PENDING)
    }
    if (pending?.base && pending?.board) {
      return { ...normalizeBoard(pending.board), view: local.view, base: pending.base, revision: pending.revision,
        online: true, migrated: 0, draftBackup }
    }
    if (!remote.revision && !remote.people.length && !remote.sprints.length && (local.people.length || local.sprints.length)) {
      const result = await persistScrum(local.people, local.sprints, local.view, remote.base, remote.revision)
      if (!result.online) throw new Error(result.error)
      return { ...result.board, base: result.base, revision: result.revision, view: local.view, online: true, migrated: local.people.length, draftBackup }
    }
    mirrorScrum(remote.people, remote.sprints, local.view)
    return { ...remote, view: local.view, online: true, migrated: 0, draftBackup }
  } catch (error) {
    return { ...local, ...(pending?.board ? normalizeBoard(pending.board) : {}),
      base: pending?.base || wireBoard(local), revision: pending?.revision ?? 0,
      online: false, migrated: 0, error: error.message || String(error) }
  }
}
export async function persistScrum(people, sprints, view, base, revision) {
  mirrorScrum(people, sprints, view)
  rememberPending(base, revision, { people, sprints })
  try {
    const response = await withTimeout((signal) => fetch(URL, {
      method: 'PUT', signal, credentials: 'include',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ people, sprints, base: wireBoard(base), revision })
    }))
    const raw = await responseBody(response)
    clearPending()
    return { online: true, board: normalizeBoard(raw), base: wireBoard(raw), revision: raw._revision }
  } catch (error) {
    return { online: false, conflict: !!error.conflict, error: error.message || String(error) }
  }
}
