import { runProcess, type ProcResult } from '../proc/run'
import { SSH_BASE_ARGS, resolveSshPath } from '../proc/sshPath'

export class GitError extends Error {
  constructor(
    public args: string[],
    public code: number,
    public stderr: string
  ) {
    super(`git ${args.join(' ')}\n${stderr}`)
    this.name = 'GitError'
  }
}

// Run auto gc/maintenance in the foreground: a detached one outlives our command and the mirror
// lock, and on Windows its open pack files make deleting or rebuilding the mirror fail.
const FOREGROUND_MAINTENANCE: [string, string][] = [
  ['gc.autoDetach', 'false'],
  ['maintenance.autoDetach', 'false']
]

/** Appends config entries via GIT_CONFIG_COUNT/KEY_n/VALUE_n, after any the parent env set. */
export function configEnv(
  base: Record<string, string | undefined>,
  entries: [string, string][]
): Record<string, string> {
  const start = Number.parseInt(base.GIT_CONFIG_COUNT ?? '', 10) || 0
  const env: Record<string, string> = { GIT_CONFIG_COUNT: String(start + entries.length) }
  entries.forEach(([key, value], i) => {
    env[`GIT_CONFIG_KEY_${start + i}`] = key
    env[`GIT_CONFIG_VALUE_${start + i}`] = value
  })
  return env
}

export class HostGit {
  private readonly gitPath: string
  readonly env: Record<string, string>

  constructor(opts: { gitPath?: string; sshPath?: string } = {}) {
    this.gitPath = opts.gitPath ?? 'git'
    const sshPath = opts.sshPath ?? resolveSshPath()
    this.env = {
      GIT_TERMINAL_PROMPT: '0',
      GIT_SSH_COMMAND: `"${sshPath}" ${SSH_BASE_ARGS.join(' ')} -o BatchMode=yes -o ConnectTimeout=10`,
      ...configEnv(process.env, FOREGROUND_MAINTENANCE)
    }
  }

  async run(
    cwd: string | null,
    args: string[],
    opts: { input?: string; allowFail?: boolean; onStderr?: (chunk: string) => void } = {}
  ): Promise<ProcResult> {
    const res = await runProcess(this.gitPath, args, {
      cwd: cwd ?? undefined,
      input: opts.input,
      onStderr: opts.onStderr,
      env: { ...(process.env as Record<string, string>), ...this.env }
    })
    if (res.code !== 0 && !opts.allowFail) throw new GitError(args, res.code, res.stderr)
    return res
  }
}
