import { assert } from 'chai'
import { rejects } from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { SetEnvVars } from '../src/index.js'

describe('SetEnvVars', (): void => {
  const keys = ['ENV_CMD_SET_A', 'ENV_CMD_SET_B', 'ENV_CMD_SET_C']
  const saved = new Map<string, string | undefined>()
  let cwd: string
  let dir: string

  beforeEach((): void => {
    cwd = process.cwd()
    dir = mkdtempSync(join(tmpdir(), 'env-cmd-'))
    process.chdir(dir)
    for (const key of keys) {
      saved.set(key, process.env[key])
      Reflect.deleteProperty(process.env, key)
    }
  })

  afterEach((): void => {
    for (const [key, value] of saved) {
      if (value === undefined) Reflect.deleteProperty(process.env, key)
      else process.env[key] = value
    }
    process.chdir(cwd)
    rmSync(dir, { recursive: true, force: true })
  })

  it('loads .env into the existing environment, overwriting only the supplied keys', async (): Promise<void> => {
    const env = process.env
    env.ENV_CMD_SET_A = 'old'
    env.ENV_CMD_SET_C = 'untouched'
    writeFileSync('.env', 'ENV_CMD_SET_A=new\nENV_CMD_SET_B=\n')

    await SetEnvVars()

    assert.strictEqual(process.env, env)
    assert.equal(env.ENV_CMD_SET_A, 'new')
    assert.equal(env.ENV_CMD_SET_B, '')
    assert.equal(env.ENV_CMD_SET_C, 'untouched')
  })

  it('accepts a frozen global setup config and falls back to .env', async (): Promise<void> => {
    writeFileSync('.env', 'ENV_CMD_SET_A=default')
    const config = Object.freeze({ envFile: { filePath: 'missing', fallback: true } })
    await SetEnvVars(config)
    assert.equal(process.env.ENV_CMD_SET_A, 'default')
  })

  it('preserves existing values including empty strings with noOverride', async (): Promise<void> => {
    process.env.ENV_CMD_SET_A = ''
    process.env.ENV_CMD_SET_B = 'external'
    writeFileSync('test.env', 'ENV_CMD_SET_A=a\nENV_CMD_SET_B=b\nENV_CMD_SET_C=c')
    await SetEnvVars({ envFile: { filePath: 'test.env' }, noOverride: true })
    assert.equal(process.env.ENV_CMD_SET_A, '')
    assert.equal(process.env.ENV_CMD_SET_B, 'external')
    assert.equal(process.env.ENV_CMD_SET_C, 'c')
  })

  it('merges rc environments in order and converts values to strings', async (): Promise<void> => {
    writeFileSync('.env-cmdrc', JSON.stringify({
      base: { ENV_CMD_SET_A: 42, ENV_CMD_SET_B: true },
      test: { ENV_CMD_SET_B: false }
    }))
    await SetEnvVars({ rc: { environments: ['base', 'test'] } })
    assert.strictEqual(process.env.ENV_CMD_SET_A, '42')
    assert.strictEqual(process.env.ENV_CMD_SET_B, 'false')
  })

  it('propagates load errors and leaves existing variables in place', async (): Promise<void> => {
    process.env.ENV_CMD_SET_A = 'keep'
    await rejects(SetEnvVars({ envFile: { filePath: 'missing' } }), /Failed to find .env file/)
    assert.equal(process.env.ENV_CMD_SET_A, 'keep')
  })

  it('skips undefined entries from a JavaScript rc file', async (): Promise<void> => {
    writeFileSync('test.mjs', 'export default { test: { ENV_CMD_SET_A: undefined, ENV_CMD_SET_B: "set" } }')
    await SetEnvVars({ rc: { filePath: 'test.mjs', environments: ['test'] } })
    assert.isUndefined(process.env.ENV_CMD_SET_A)
    assert.equal(process.env.ENV_CMD_SET_B, 'set')
  })

  for (const [key, value] of [['', 'x'], ['ENV_CMD_SET_B=', 'x'], ['ENV_CMD_SET_B\0', 'x'], ['ENV_CMD_SET_B', 'x\0y']]) {
    it(`rejects unrepresentable entry ${JSON.stringify([key, value])} before writing`, async (): Promise<void> => {
      writeFileSync('.env-cmdrc', JSON.stringify({ test: { ENV_CMD_SET_A: 'new', [key]: value } }))
      await rejects(SetEnvVars({ rc: { environments: ['test'] } }), /Invalid environment/)
      assert.isUndefined(process.env.ENV_CMD_SET_A)
      assert.isUndefined(process.env.ENV_CMD_SET_B)
    })
  }
})
