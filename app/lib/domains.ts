import { eq } from "drizzle-orm"
import { Db } from "./db"
import { users } from "./schema"
import { ROLES } from "./permissions"

export function parseDomains(raw?: string | null): string[] {
  if (!raw) return []
  const seen = new Set<string>()
  const result: string[] = []
  for (const part of raw.split(",")) {
    const cleaned = part.trim().toLowerCase()
    if (cleaned && !seen.has(cleaned)) {
      seen.add(cleaned)
      result.push(cleaned)
    }
  }
  return result
}

export async function getSiteDomains(env: CloudflareEnv): Promise<{
  allDomains: string[]
  defaultDomain: string
}> {
  const raw = await env.SITE_CONFIG.get("EMAIL_DOMAINS")
  const parsed = parseDomains(raw)
  const allDomains = parsed.length > 0 ? parsed : ["moemail.app"]
  return {
    allDomains,
    defaultDomain: allDomains[0],
  }
}

export async function getUserAllowedDomains(
  db: Db,
  env: CloudflareEnv,
  userId?: string | null,
  userRole?: string | null
): Promise<{
  allDomains: string[]
  defaultDomain: string
  allowedDomains: string[]
}> {
  const { allDomains, defaultDomain } = await getSiteDomains(env)

  if (!userId) {
    return {
      allDomains,
      defaultDomain,
      allowedDomains: [defaultDomain],
    }
  }

  if (userRole === ROLES.EMPEROR) {
    return {
      allDomains,
      defaultDomain,
      allowedDomains: allDomains,
    }
  }

  const user = await db.query.users.findFirst({
    where: eq(users.id, userId),
    columns: {
      allowedDomains: true,
    },
  })

  const extra = parseDomains(user?.allowedDomains).filter(
    (d) => d !== defaultDomain && allDomains.includes(d)
  )

  return {
    allDomains,
    defaultDomain,
    allowedDomains: [defaultDomain, ...extra],
  }
}
