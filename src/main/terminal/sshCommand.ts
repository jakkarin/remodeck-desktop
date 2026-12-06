import { shPath, shQuote } from '../sandbox/shell'

export type BridgeRepo = { owner: string; name: string }

export type TerminalSshOptions = {
  sshHost: string
  rport: number
  bridgePort: number
  token: string
  path: string
  repo: BridgeRepo
}

/** GitHub URL prefixes (https, scp-style ssh, ssh://); env only, nothing is written to disk. */
export const INSTEAD_OF = ['https://github.com/', 'git@github.com:', 'ssh://git@github.com/']

/**
 * GIT_CONFIG_* env that rewrites the session repo's GitHub URLs to the bridge at `baseUrl`
 * (ends with `/`). Only that repo is rewritten: the bridge refuses every other repo, so other
 * GitHub URLs (plugin marketplaces, dependencies) must go straight to GitHub.
 */
export function bridgeGitEnv(baseUrl: string, repo: BridgeRepo): Record<string, string> {
  const slug = `${repo.owner}/${repo.name}`
  const env: Record<string, string> = { GIT_CONFIG_COUNT: String(INSTEAD_OF.length) }
  INSTEAD_OF.forEach((v, i) => {
    env[`GIT_CONFIG_KEY_${i}`] = `url.${baseUrl}${slug}.insteadOf`
    env[`GIT_CONFIG_VALUE_${i}`] = `${v}${slug}`
  })
  return env
}

/** ssh args for an interactive shell in the sandbox repo, with the git bridge tunnelled in. */
export function buildTerminalSshArgs(o: TerminalSshOptions): string[] {
  const env = bridgeGitEnv(`http://127.0.0.1:${o.rport}/s/${o.token}/`, o.repo)
  const vars = Object.entries(env).map(([k, v]) => `${k}=${shQuote(v)}`)
  const remoteCmd = 'cd ' + shPath(o.path) + ` && export ${vars.join(' ')} && exec "$SHELL" -l`
  return [
    '-t',
    '-o',
    'ExitOnForwardFailure=yes',
    '-R',
    `127.0.0.1:${o.rport}:127.0.0.1:${o.bridgePort}`,
    o.sshHost,
    remoteCmd
  ]
}

/** A random remote port in [20000, 60000). */
export function randomPort(rand: () => number = Math.random): number {
  return 20000 + Math.floor(rand() * 40000)
}
