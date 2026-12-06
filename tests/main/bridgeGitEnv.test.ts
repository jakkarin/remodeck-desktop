import { execFileSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'
import { bridgeGitEnv } from '../../src/main/terminal/sshCommand'

const BASE = 'http://127.0.0.1:1/s/tok/'

/** The URL git would actually fetch, after insteadOf rewrites (no network). */
function resolved(url: string): string {
  return execFileSync('git', ['ls-remote', '--get-url', url], {
    env: { ...process.env, ...bridgeGitEnv(BASE, { owner: 'o', name: 'api' }) },
    encoding: 'utf8'
  }).trim()
}

describe('bridgeGitEnv', () => {
  it.each([
    ['https://github.com/o/api.git', `${BASE}o/api.git`],
    ['https://github.com/o/api', `${BASE}o/api`],
    ['git@github.com:o/api.git', `${BASE}o/api.git`],
    ['ssh://git@github.com/o/api.git', `${BASE}o/api.git`]
  ])('sends the session repo %s to the bridge', (url, want) => {
    expect(resolved(url)).toBe(want)
  })

  it.each([
    'https://github.com/anthropics/claude-plugins-official.git',
    'git@github.com:o/other.git',
    'https://github.com/x/api.git'
  ])('leaves %s pointed at GitHub', (url) => {
    expect(resolved(url)).toBe(url)
  })
})
