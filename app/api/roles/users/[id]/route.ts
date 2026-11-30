import { createDb } from "@/lib/db"
import { apiKeys, users } from "@/lib/schema"
import { eq } from "drizzle-orm"
import { ROLES } from "@/lib/permissions"
import { getUserId } from "@/lib/apiKey"
import { hashPassword } from "@/lib/utils"
import { getRequestContext } from "@cloudflare/next-on-pages"
import { getSiteDomains } from "@/lib/domains"

export const runtime = "edge"

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const currentUserId = await getUserId()

    if (!id) {
      return Response.json({ error: "缺少用户 ID" }, { status: 400 })
    }

    if (id === currentUserId) {
      return Response.json({ error: "不能删除当前登录账号" }, { status: 400 })
    }

    const db = createDb()

    const targetUser = await db.query.users.findFirst({
      where: eq(users.id, id),
      with: {
        userRoles: {
          with: { role: true },
        },
      },
    })

    if (!targetUser) {
      return Response.json({ error: "用户不存在" }, { status: 404 })
    }

    const isEmperor = targetUser.userRoles.some((ur) => ur.role.name === ROLES.EMPEROR)
    if (isEmperor) {
      return Response.json({ error: "不能删除皇帝账号" }, { status: 400 })
    }

    // api_keys.user_id does not have ON DELETE CASCADE
    await db.delete(apiKeys).where(eq(apiKeys.userId, id))
    await db.delete(users).where(eq(users.id, id))

    return Response.json({ success: true })
  } catch (error) {
    console.error("Failed to delete user:", error)
    return Response.json({ error: "删除用户失败" }, { status: 500 })
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const body = (await request.json()) as {
      password?: string
      allowedDomains?: string[]
    }

    if (body.password === undefined && body.allowedDomains === undefined) {
      return Response.json({ error: "缺少更新内容" }, { status: 400 })
    }

    const db = createDb()

    const targetUser = await db.query.users.findFirst({
      where: eq(users.id, id),
      with: {
        userRoles: {
          with: { role: true },
        },
      },
    })

    if (!targetUser) {
      return Response.json({ error: "用户不存在" }, { status: 404 })
    }

    const isEmperor = targetUser.userRoles.some((ur) => ur.role.name === ROLES.EMPEROR)
    if (isEmperor) {
      return Response.json({ error: "不能在此修改皇帝账号配置" }, { status: 400 })
    }

    const updateData: Partial<typeof users.$inferInsert> = {}

    if (body.password !== undefined) {
      if (!body.password || body.password.length < 8) {
        return Response.json({ error: "新密码长度不能少于 8 位" }, { status: 400 })
      }
      if (!targetUser.username) {
        return Response.json({ error: "该用户为第三方登录账号，不支持重置密码" }, { status: 400 })
      }
      updateData.password = await hashPassword(body.password)
    }

    if (body.allowedDomains !== undefined) {
      const env = getRequestContext().env
      const { allDomains, defaultDomain } = await getSiteDomains(env)
      const extraDomains = Array.from(
        new Set(
          body.allowedDomains
            .map((d) => d.trim().toLowerCase())
            .filter((d) => d && d !== defaultDomain && allDomains.includes(d))
        )
      )
      updateData.allowedDomains = extraDomains.length > 0 ? extraDomains.join(",") : null
    }

    await db.update(users).set(updateData).where(eq(users.id, id))

    return Response.json({ success: true })
  } catch (error) {
    console.error("Failed to update user:", error)
    return Response.json({ error: "更新子账户失败" }, { status: 500 })
  }
}
