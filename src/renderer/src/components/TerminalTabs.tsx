import { useCallback, useEffect, useRef, useState } from 'react'
import { Terminal, type ITheme } from '@xterm/xterm'
import { watchColorScheme, xtermTheme } from '../theme'
import { FitAddon } from '@xterm/addon-fit'
import '@xterm/xterm/css/xterm.css'
import { ChevronDown, ChevronUp, Loader2, Plus, SquareTerminal, X } from 'lucide-react'
import { api, errorMessage } from '../api'
import { useAppState } from '../state'
import { createBusyIndicator } from '../busyIndicator'
import { attachClipboard, attachImageDrop } from '../terminalClipboard'
import { attachThaiJoiner } from '../thaiJoiner'
import { attachOsc52, copyPreview, createOsc52InputGate } from '../terminalOsc52'
import { showToast } from '../toast'
import { onTerminalOpened, openTerminal } from '../terminalEvents'
import { cn } from 'cn'
import { Button } from './ui/button'

type Tab = { tabId: string; label: string; hostId: string; exited: boolean }

const CLOSED = '[closed]'

type PaneHandle = { write(d: string): void }

function TerminalPane({
  tabId,
  active,
  register,
  onError
}: {
  tabId: string
  active: boolean
  register: (tabId: string, h: PaneHandle | null) => void
  onError: (msg: string) => void
}): React.JSX.Element {
  const host = useRef<HTMLDivElement>(null)
  const fitRef = useRef<FitAddon | null>(null)
  const [uploading, setUploading] = useState(false)
  const { prefs } = useAppState()
  const fontSizeRef = useRef(prefs.terminalFontSize)
  const termRef = useRef<Terminal | null>(null)

  useEffect(() => {
    const readTheme = (): ITheme =>
      xtermTheme((name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim())
    const term = new Terminal({
      fontSize: fontSizeRef.current,
      fontFamily:
        getComputedStyle(document.documentElement).getPropertyValue('--font-terminal').trim() ||
        undefined,
      cursorBlink: true,
      // registerCharacterJoiner (Thai rendering, see thaiJoiner.ts) is a proposed API
      allowProposedApi: true,
      theme: readTheme()
    })
    const unwatch = watchColorScheme(() => {
      term.options.theme = readTheme()
    })
    const fit = new FitAddon()
    fitRef.current = fit
    termRef.current = term
    term.loadAddon(fit)
    term.open(host.current!)
    const detachThai = attachThaiJoiner(term)
    const osc52Gate = createOsc52InputGate(host.current!)
    let lastBlockedToast = -Infinity
    const detachOsc52 = attachOsc52(term, (text) => api.terminal.copyText(text), {
      allow: osc52Gate.allow,
      // Shows what was copied, so a program swapping the clipboard is noticed before a paste.
      onCopied: (text) => showToast('Copied from terminal', { message: copyPreview(text) }),
      onBlocked: () => {
        // A program may retry in a loop; one notice per tab every 30 s is enough.
        if (Date.now() - lastBlockedToast < 30_000) return
        lastBlockedToast = Date.now()
        showToast('Blocked a clipboard write from the terminal', {
          tone: 'error',
          message: 'Programs can copy only right after you type or click in the terminal.'
        })
      }
    })
    const busy = createBusyIndicator(setUploading)
    const onBusy = (): (() => void) => busy.begin()
    const detachClipboard = attachClipboard(term, host.current!, undefined, {
      pasteImage: () => api.terminal.pasteImage(tabId),
      onError,
      onBusy
    })
    const detachDrop = attachImageDrop(
      host.current!,
      term,
      (bytes, ext) => api.terminal.uploadImage(tabId, bytes, ext),
      onError,
      onBusy
    )
    const onData = term.onData((d) => api.terminal.write(tabId, d))
    const onResize = term.onResize(({ cols, rows }) => api.terminal.resize(tabId, cols, rows))
    const doFit = (): void => {
      try {
        fit.fit()
      } catch {
        /* container not measurable yet (hidden) */
      }
    }
    doFit()
    register(tabId, { write: (d) => term.write(d) })
    const ro = new ResizeObserver(doFit)
    ro.observe(host.current!)
    return () => {
      ro.disconnect()
      unwatch()
      detachClipboard()
      detachDrop()
      detachThai()
      detachOsc52()
      osc52Gate.dispose()
      busy.dispose()
      register(tabId, null)
      onData.dispose()
      onResize.dispose()
      term.dispose()
      fitRef.current = null
      termRef.current = null
    }
  }, [tabId, register, onError])

  useEffect(() => {
    fontSizeRef.current = prefs.terminalFontSize
    const term = termRef.current
    if (!term || term.options.fontSize === prefs.terminalFontSize) return
    term.options.fontSize = prefs.terminalFontSize
    try {
      fitRef.current?.fit()
    } catch {
      /* container not measurable yet (hidden) */
    }
  }, [prefs.terminalFontSize])

  useEffect(() => {
    if (active) {
      try {
        fitRef.current?.fit()
      } catch {
        /* ignore */
      }
    }
  }, [active])

  return (
    <div className="absolute inset-2" style={{ display: active ? 'block' : 'none' }}>
      <div className="absolute inset-0" ref={host} />
      {uploading && (
        <div
          className="absolute inset-0 z-5 flex items-center justify-center bg-(--backdrop)"
          role="status"
          aria-live="polite"
        >
          <div className="flex items-center gap-2 rounded-lg border border-border bg-background px-4 py-3 text-sm text-foreground shadow-(--shadow-popover)">
            <Loader2 size={16} className="animate-spin" aria-hidden="true" />
            <span>Uploading image…</span>
          </div>
        </div>
      )}
    </div>
  )
}

export function TerminalTabs({
  collapsed,
  onToggle
}: {
  collapsed: boolean
  onToggle(): void
}): React.JSX.Element {
  const { activeWorkspaceId, activeHostId, workspaces, statuses } = useAppState()
  const activeWs = workspaces.find((w) => w.id === activeWorkspaceId)
  const hostUp = !!activeWs && statuses[activeWs.hostId]?.state === 'connected'
  const [openError, setOpenError] = useState<string | null>(null)
  const errorTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const showError = useCallback((msg: string) => {
    setOpenError(msg)
    if (errorTimer.current) clearTimeout(errorTimer.current)
    errorTimer.current = setTimeout(() => setOpenError(null), 5000)
  }, [])
  useEffect(
    () => () => {
      if (errorTimer.current) clearTimeout(errorTimer.current)
    },
    []
  )
  const collapsedRef = useRef(collapsed)
  const onToggleRef = useRef(onToggle)
  useEffect(() => {
    collapsedRef.current = collapsed
    onToggleRef.current = onToggle
  })
  const [tabs, setTabs] = useState<Tab[]>([])
  // Remembered active tab per host, so switching hosts back restores it.
  const [activeByHost, setActiveByHost] = useState<Record<string, string | null>>({})
  const activeId = activeHostId !== null ? (activeByHost[activeHostId] ?? null) : null
  const panes = useRef(new Map<string, PaneHandle>())
  // Output that arrives before a tab's xterm is mounted (e.g. the ssh banner) is kept here and flushed on mount.
  const pending = useRef(new Map<string, string[]>())
  // Tabs the user closed while still running; main answers each with one exit to ignore.
  const closed = useRef(new Set<string>())

  const deliver = useCallback((tabId: string, d: string) => {
    const pane = panes.current.get(tabId)
    if (pane) pane.write(d)
    else pending.current.set(tabId, [...(pending.current.get(tabId) ?? []), d])
  }, [])

  const register = useCallback((tabId: string, h: PaneHandle | null) => {
    if (!h) {
      panes.current.delete(tabId)
      return
    }
    panes.current.set(tabId, h)
    for (const d of pending.current.get(tabId) ?? []) h.write(d)
    pending.current.delete(tabId)
  }, [])

  useEffect(() => {
    const offData = api.on('terminal-data', deliver)
    const offExit = api.on('terminal-exit', (tabId) => {
      if (closed.current.delete(tabId)) return
      deliver(tabId, `\r\n${CLOSED}\r\n`)
      setTabs((prev) => prev.map((t) => (t.tabId === tabId ? { ...t, exited: true } : t)))
    })
    const offOpen = onTerminalOpened(({ tabId, label, hostId }) => {
      setTabs((prev) =>
        prev.some((t) => t.tabId === tabId)
          ? prev
          : [...prev, { tabId, label, hostId, exited: false }]
      )
      setActiveByHost((prev) => ({ ...prev, [hostId]: tabId }))
      if (collapsedRef.current) onToggleRef.current()
    })
    return () => {
      offData()
      offExit()
      offOpen()
    }
  }, [deliver])

  function close(tabId: string): void {
    const closing = tabs.find((t) => t.tabId === tabId)
    if (closing && !closing.exited) closed.current.add(tabId)
    api.terminal.close(tabId)
    pending.current.delete(tabId)
    const next = tabs.filter((t) => t.tabId !== tabId)
    setTabs(next)
    if (closing && activeByHost[closing.hostId] === tabId) {
      const last = next.filter((t) => t.hostId === closing.hostId).pop()
      setActiveByHost((prev) => ({ ...prev, [closing.hostId]: last?.tabId ?? null }))
    }
  }

  async function openNew(): Promise<void> {
    if (!activeWorkspaceId) return
    setOpenError(null)
    try {
      await openTerminal(activeWorkspaceId)
    } catch (e) {
      setOpenError(errorMessage(e))
    }
  }

  const plusTitle = !activeWs
    ? 'No workspace selected'
    : hostUp
      ? undefined
      : 'Host is not connected'
  return (
    <div
      className="flex h-full flex-col overflow-hidden rounded-xl border border-border bg-(--bg-inset)"
      id="terminal-panel"
    >
      <div className="flex h-10 shrink-0 items-center gap-1 border-b border-border pr-1.5 pl-3">
        <SquareTerminal size={14} className="text-muted-foreground" aria-hidden="true" />
        <span className="mr-2 ml-1 font-semibold text-foreground">Terminal</span>
        {tabs
          .filter((t) => t.hostId === activeHostId)
          .map((t) => {
            const isActive = t.tabId === activeId
            return (
              <div
                key={t.tabId}
                className={cn(
                  'flex h-7 items-center gap-0.5 rounded-md pr-1 text-xs',
                  isActive ? 'bg-selected text-selected-foreground' : 'text-muted-foreground'
                )}
              >
                <Button
                  variant="ghost"
                  className={cn('h-7 px-2.5 hover:bg-transparent', isActive && 'font-semibold')}
                  onClick={() => setActiveByHost((prev) => ({ ...prev, [t.hostId]: t.tabId }))}
                >
                  {t.label}
                  {t.exited ? ` ${CLOSED}` : ''}
                </Button>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label={`Close ${t.label}`}
                  onClick={() => close(t.tabId)}
                >
                  <X aria-hidden="true" />
                </Button>
              </div>
            )
          })}
        <Button
          variant="ghost"
          size="icon"
          className="text-muted-foreground"
          aria-label="New terminal"
          disabled={!hostUp}
          title={plusTitle}
          onClick={() => void openNew()}
        >
          <Plus size={14} />
        </Button>
        {openError && <span className="text-xs text-destructive">{openError}</span>}
        <span className="flex-1" />
        <Button
          variant="ghost"
          size="icon"
          className="text-muted-foreground"
          aria-label={collapsed ? 'Expand terminal' : 'Collapse terminal'}
          onClick={onToggle}
        >
          {collapsed ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </Button>
      </div>
      <div className="relative min-h-0 flex-1" style={{ display: collapsed ? 'none' : undefined }}>
        {tabs.map((t) => (
          <TerminalPane
            key={t.tabId}
            tabId={t.tabId}
            active={t.hostId === activeHostId && t.tabId === activeId}
            register={register}
            onError={showError}
          />
        ))}
      </div>
    </div>
  )
}
