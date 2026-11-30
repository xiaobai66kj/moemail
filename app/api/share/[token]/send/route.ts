import { NextResponse } from "next/server"
import { createDb } from "@/lib/db"
import { emailShares } from "@/lib/schema"
import { eq } from "drizzle-orm"
import { sendEmailViaResend } from "@/lib/send-email"

export const runtime = "edge"

export async function POST(
  request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await params
    const db = createDb()

    const share = await db.query.emailShares.findFirst({
      where: eq(emailShares.token, token),
      with: {
        email: true,
      },
    })

    if (!share || !share.email) {
      return NextResponse.json({ error: "分享链接不存在或已被撤销" }, { status: 404 })
    }

    const now = Date.now()
    if (share.expiresAt && share.expiresAt.getTime() < now) {
      return NextResponse.json({ error: "该分享链接已过期" }, { status: 410 })
    }

    if (share.email.expiresAt.getTime() < now) {
      return NextResponse.json({ error: "该临时邮箱已过期" }, { status: 410 })
    }

    if (!share.allowSend) {
      return NextResponse.json({ error: "该分享链接仅允许阅读来信，未开启发信权限" }, { status: 403 })
    }

    const body = (await request.json()) as {
      to?: string
      subject?: string
      content?: string
      html?: string
    }

    const result = await sendEmailViaResend({
      from: share.email.address,
      to: body.to || "",
      subject: body.subject || "",
      text: body.content || "",
      html: body.html,
    })

    return NextResponse.json({ success: true, id: result.id })
  } catch (error) {
    console.error("Failed to send email via share link:", error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "发信失败" },
      { status: 400 }
    )
  }
}
