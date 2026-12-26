'use client'

import { useState } from 'react'
import { AlertTriangle, Copy, RotateCcw, Share2, X } from 'lucide-react'
import SyncQr from './SyncQr'
import styles from './Workspace.module.css'

type SyncPanelProps = {
  linked: boolean
  busy: boolean
  paused: boolean
  conflict: boolean
  link: string
  copyText: (text: string) => Promise<boolean>
  onEnable: () => void
  onUnlink: () => boolean
  onRotate: () => void
}

export default function SyncPanel({ linked, busy, paused, conflict, link, copyText, onEnable, onUnlink, onRotate }: SyncPanelProps) {
  const [showLink, setShowLink] = useState(false)
  const [copyMessage, setCopyMessage] = useState('')

  async function handleCopy(): Promise<void> {
    const copied = await copyText(link)
    setCopyMessage(copied ? 'Private Sync Link copied to clipboard.' : 'Could not copy automatically. Select the link above and copy it.')
  }

  function handleUnlink(): void {
    if (!onUnlink()) return
    setShowLink(false)
    setCopyMessage('')
  }

  function handleEnable(): void {
    setCopyMessage('')
    setShowLink(true)
    onEnable()
  }

  function handleRotate(): void {
    if (!window.confirm('Rotate the sync link? The old link will stop working for new updates. Anyone with the old link keeps any copy they already saved.')) return
    setCopyMessage('')
    onRotate()
  }

  return (
    <section className={`${styles.card} ${styles.syncCard}`} aria-labelledby="sync-heading" aria-busy={busy}>
      <div>
        <p className={styles.panelLabel}>Full edit access</p>
        <h2 id="sync-heading" className={styles.cardTitle}>Private Sync Link</h2>
      </div>
      <p className={styles.cardCopy}>
        Sync your full plan and progress across devices. Your plan is end-to-end encrypted
        before upload, and no account is needed. The Private Sync Link is the key.
      </p>

      {!linked ? (
        <div className={styles.btnRow}>
          <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={handleEnable} disabled={busy || paused}>
            <Share2 size={16} aria-hidden="true" />
            Sync across devices
          </button>
        </div>
      ) : (
        <>
          <p className={styles.statusText}>
            {link
              ? 'This device is linked. Changes sync when saved.'
              : 'This device is linked, but sync is not active right now. Your plan stays in this browser.'}
          </p>
          {link && !showLink && (
            <div className={styles.btnRow}>
              <button type="button" className={styles.btn} onClick={() => setShowLink(true)}>
                Show Private Sync Link
              </button>
            </div>
          )}
          {link && showLink && (
            <div className={styles.syncLinkBox}>
              <SyncQr link={link} />
              <div className={styles.field}>
                <label className={styles.label} htmlFor="sync-url">Private Sync Link</label>
                <input id="sync-url" className={`${styles.control} ${styles.linkInput}`} readOnly value={link}
                  onFocus={(event) => event.currentTarget.select()} />
              </div>
              <div className={styles.btnRow}>
                <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={() => void handleCopy()} disabled={busy}>
                  <Copy size={16} aria-hidden="true" />
                  Copy Private Sync Link
                </button>
                <button type="button" className={styles.btn} onClick={() => setShowLink(false)}>Hide link</button>
              </div>
              {copyMessage && <p className={styles.statusText} role="status">{copyMessage}</p>}
            </div>
          )}
          <div className={styles.btnRow}>
            {link && (
              <button type="button" className={styles.btn} onClick={handleRotate} disabled={busy || conflict || paused}>
                <RotateCcw size={16} aria-hidden="true" />
                Rotate sync link
              </button>
            )}
            <button type="button" className={`${styles.btn} ${styles.btnDanger}`} onClick={handleUnlink} disabled={busy}>
              <X size={16} aria-hidden="true" />
              Unlink this device
            </button>
          </div>
        </>
      )}

      <p className={styles.finePrint}>
        <AlertTriangle size={16} aria-hidden="true" />
        <span>
          Anyone with the Private Sync Link has full edit access to your plan, including ORD dates,
          GPA, notes and progress. The link itself carries the key; there is no password recovery.
          Keep it private and out of screenshots, logs, chat and support requests.
        </span>
      </p>
    </section>
  )
}
