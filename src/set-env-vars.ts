import { getEnvVars } from './get-env-vars.js'
import type { SetEnvVarOptions } from './types.js'

/** Load environment variables into the current process, e.g. in a test setup hook. */
export async function SetEnvVars(
  { envFile, rc, verbose, noOverride = false }: SetEnvVarOptions = {},
): Promise<void> {
  // An rc environment can contain non-string values at runtime.
  const vars: Record<string, string | number | boolean | undefined> = await getEnvVars({ envFile, rc, verbose })
  const entries: [string, string][] = []

  // process.env can silently truncate strings at a NUL. Check the entire
  // input before changing any variables, including values from rc files.
  for (const [key, value] of Object.entries(vars)) {
    if (value === undefined || (noOverride && Object.hasOwn(process.env, key))) continue

    const text = String(value)
    if (!key || key.includes('=') || key.includes('\0') || text.includes('\0')) {
      throw new Error('Invalid environment variable name or value')
    }
    entries.push([key, text])
  }

  for (const [key, value] of entries) {
    process.env[key] = value
  }
}
