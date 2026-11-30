import { createDb } from "@/lib/db"
import { emails, users } from "@/lib/schema"
import { eq, inArray, like, or, sql } from "drizzle-orm"
import { ROLES } from "@/lib/permissions"
import { getRequestContext } from "@cloudflare/next-on-pages"
import { getSiteDomains, parseDomains } from "@/lib/domains"

export const runtime = "edge"

const ROLE_ORDER: Record<string, number> = {
  [ROLES.EMPEROR]: 0,
  [ROLES.DUKE]: 1,
  [ROLES.KNIGHT]: 2,
  [ROLES.CIVILIAN]: 3,
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const q = (searchParams.get("q") || "").trim()
    const roleFilter = (searchParams.get("role") || "all").trim()
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1)
    const pageSize = Math.min(50, Math.max(1, parseInt(searchParams.get("pageSize") || "10", 10) || 10))

    const db = createDb()
    const env = getRequestContext().env
    const { allDomains, defaultDomain } = await getSiteDomains(env)

    const whereClause = q
      ? or(
          like(users.username, `%${q}%`),
          like(users.email, `%${q}%`),
          like(users.name, `%${q}%`)
        )
      : undefined

    const matchedUsers = await db.query.users.findMany({
      where: whereClause,
      columns: {
        id: true,
        name: true,
        username: true,
        email: true,
        image: true,
        allowedDomains: true,
      },
      with: {
        userRoles: {
          with: {
            role: true,
          },
        },
      },
    })

    const roleCounts: Record<string, number> = {
      all: matchedUsers.length,
      [ROLES.EMPEROR]: 0,
      [ROLES.DUKE]: 0,
      [ROLES.KNIGHT]: 0,
      [ROLES.CIVILIAN]: 0,
    }

    const normalized = matchedUsers.map((user) => {
      const roleRecord = user.userRoles[0]
      const roleName = roleRecord?.role.name || ROLES.CIVILIAN
      if (roleName in roleCounts) {
        roleCounts[roleName] += 1
      }
      const extraDomains = parseDomains(user.allowedDomains).filter(
        (d) => d !== defaultDomain && allDomains.includes(d)
      )
      return {
        id: user.id,
        name: user.name,
        username: user.username,
        email: user.email,
        image: user.image,
        role: roleName,
        allowedDomains: roleName === ROLES.EMPEROR ? allDomains : [defaultDomain, ...extraDomains],
        extraDomains,
        createdAt: roleRecord?.createdAt ? roleRecord.createdAt.getTime() : 0,
      }
    })

    const filtered = roleFilter !== "all"
      ? normalized.filter((u) => u.role === roleFilter)
      : normalized

    filtered.sort((a, b) => {
      const orderA = ROLE_ORDER[a.role] ?? 99
      const orderB = ROLE_ORDER[b.role] ?? 99
      if (orderA !== orderB) return orderA - orderB
      if (b.createdAt !== a.createdAt) return b.createdAt - a.createdAt
      const labelA = a.username || a.email || a.name || ""
      const labelB = b.username || b.email || b.name || ""
      return labelA.localeCompare(labelB)
    })

    const total = filtered.length
    const totalPages = Math.max(1, Math.ceil(total / pageSize))
    const safePage = Math.min(page, totalPages)
    const pagedUsers = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

    const emailCountMap = new Map<string, number>()
    if (pagedUsers.length > 0) {
      const userIds = pagedUsers.map((u) => u.id)
      const counts = await db
        .select({
          userId: emails.userId,
          count: sql<number>`count(*)`,
        })
        .from(emails)
        .where(inArray(emails.userId, userIds))
        .groupBy(emails.userId)

      for (const row of counts) {
        if (row.userId) {
          emailCountMap.set(row.userId, Number(row.count))
        }
      }
    }

    return Response.json({
      users: pagedUsers.map((u) => ({
        id: u.id,
        name: u.name,
        username: u.username,
        email: u.email,
        image: u.image,
        role: u.role,
        allowedDomains: u.allowedDomains,
        extraDomains: u.extraDomains,
        emailCount: emailCountMap.get(u.id) ?? 0,
      })),
      total,
      page: safePage,
      pageSize,
      totalPages,
      roleCounts,
      siteDomains: {
        allDomains,
        defaultDomain,
      },
    })
  } catch (error) {
    console.error("Failed to list users:", error)
    return Response.json(
      { error: "获取用户列表失败" },
      { status: 500 }
    )
  }
}

export async function POST(request: Request) {
  try {
    const json = await request.json()
    const { searchText } = json as { searchText: string }

    if (!searchText) {
      return Response.json({ error: "请提供用户名或邮箱地址" }, { status: 400 })
    }

    const db = createDb()

    const user = await db.query.users.findFirst({
      where: searchText.includes('@') ? eq(users.email, searchText) : eq(users.username, searchText),
      with: {
        userRoles: {
          with: {
            role: true
          }
        }
      }
    });

    if (!user) {
      return Response.json({ error: "未找到用户" }, { status: 404 })
    }

    return Response.json({
      user: {
        id: user.id,
        name: user.name,
        username: user.username,
        email: user.email,
        role: user.userRoles[0]?.role.name
      }
    })
  } catch (error) {
    console.error("Failed to find user:", error)
    return Response.json(
      { error: "查询用户失败" },
      { status: 500 }
    )
  }
}
