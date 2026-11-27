import React from 'react'
import { useScrum } from '../lib/scrumState'

export default function BoardSaveStatus() {
  const { store, discardAndReload, dismissDraftNotice } = useScrum()
  if (store.loading) return <p role="status">Loading shared board…</p>
  if (store.localBackup === false && (!store.online || store.pending)) return <p className="warn" role="alert">Unsaved changes: browser backup storage is unavailable. Keep this page open until the database save succeeds. {store.error}</p>
  if (store.conflict) return <div className="warn" role="alert">
    <p>Save conflict: {store.error}</p>
    <p>Your draft is kept in this browser. Loading the latest board keeps a local backup of this draft.</p>
    <button type="button" onClick={() => {
      if (window.confirm('Load the latest shared board? Your unsaved draft will be backed up in this browser, but will no longer appear on screen.')) void discardAndReload()
    }}>Load latest board</button>
  </div>
  if (!store.online) return <p className="warn" role="alert">Not saved to database: {store.error || 'Connection unavailable'}. Your draft is kept in this browser; saving will retry automatically.</p>
  if (store.draftBackup) return <p className="warn" role="status">
    An older unsaved draft was backed up. The latest shared board is loaded.
    {' '}<button type="button" onClick={() => {
      const draft = localStorage.getItem(store.draftBackup)
      if (!draft) return
      const url = URL.createObjectURL(new Blob([draft], { type: 'application/json' }))
      const link = document.createElement('a')
      link.href = url
      link.download = 'scrum-draft-backup.json'
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    }}>Download draft backup</button>
    {' '}<button type="button" onClick={dismissDraftNotice}>Dismiss</button>
  </p>
  return null
}
