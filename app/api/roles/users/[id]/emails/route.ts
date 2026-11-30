import { createDb } from "@/lib/db"
import { emails, messages, users } from "@/lib/schema"
import { desc, eq, inArray, sql } from "drizzle-orm"

export const runtime = "edge"

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const db = createDb()

    const user = await db.query.users.findFirst({
      where: eq(users.id, id),
      columns: {
        id: true,
        username: true,
        name: true,
        email: true,
      },
    })

    if (!user) {
      return Response.json({ error: "用户不存在" }, { status: 404 })
    }

    const userEmails = await db.query.emails.findMany({
      where: eq(emails.userId, id),
      orderBy: [desc(emails.createdAt)],
    })

    const messageCountMap = new Map<string, number>()
    if (userEmails.length > 0) {
      const emailIds = userEmails.map((e) => e.id)
      const counts = await db
        .select({
          emailId: messages.emailId,
          count: sql<number>`count(*)`,
        })
        .from(messages)
        .where(inArray(messages.emailId, emailIds))
        .groupBy(messages.emailId)

      for (const row of counts) {
        messageCountMap.set(row.emailId, Number(row.count))
      }
    }

    return Response.json({
      user,
      emails: userEmails.map((e) => ({
        id: e.id,
        address: e.address,
        createdAt: e.createdAt.getTime(),
        expiresAt: e.expiresAt.getTime(),
        messageCount: messageCountMap.get(e.id) ?? 0,
      })),
    })
  } catch (error) {
    console.error("Failed to fetch user emails:", error)
    return Response.json({ error: "获取子账户邮箱列表失败" }, { status: 500 })
  }
}
