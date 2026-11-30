import { createDb } from "@/lib/db"
import { emails, messages } from "@/lib/schema"
import { and, eq } from "drizzle-orm"

export const runtime = "edge"

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string; emailId: string }> }
) {
  try {
    const { id, emailId } = await params
    const db = createDb()

    const targetEmail = await db.query.emails.findFirst({
      where: and(eq(emails.id, emailId), eq(emails.userId, id)),
    })

    if (!targetEmail) {
      return Response.json({ error: "邮箱不存在" }, { status: 404 })
    }

    await db.delete(messages).where(eq(messages.emailId, emailId))
    await db.delete(emails).where(eq(emails.id, emailId))

    return Response.json({ success: true })
  } catch (error) {
    console.error("Failed to delete sub-account email:", error)
    return Response.json({ error: "删除邮箱失败" }, { status: 500 })
  }
}
