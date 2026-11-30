import { NextResponse } from "next/server"
import { createDb } from "@/lib/db"
import { emails, emailShares } from "@/lib/schema"
import { and, eq } from "drizzle-orm"
import { getUserId } from "@/lib/apiKey"
import { checkPermission } from "@/lib/auth"
import { PERMISSIONS } from "@/lib/permissions"

export const runtime = "edge"

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string; shareId: string }> }
) {
  try {
    const canShare = await checkPermission(PERMISSIONS.SHARE_EMAIL)
    if (!canShare) {
      return NextResponse.json(
        { error: "仅皇帝和公爵可使用分享功能" },
        { status: 403 }
      )
    }

    const userId = await getUserId()
    const { id, shareId } = await params
    const db = createDb()

    const email = await db.query.emails.findFirst({
      where: and(eq(emails.id, id), eq(emails.userId, userId!)),
    })

    if (!email) {
      return NextResponse.json({ error: "邮箱不存在或无权限" }, { status: 403 })
    }

    await db
      .delete(emailShares)
      .where(and(eq(emailShares.id, shareId), eq(emailShares.emailId, id)))

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Failed to delete email share:", error)
    return NextResponse.json({ error: "撤销分享链接失败" }, { status: 500 })
  }
}
