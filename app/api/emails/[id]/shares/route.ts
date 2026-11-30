import { NextResponse } from "next/server"
import { createDb } from "@/lib/db"
import { emails, emailShares } from "@/lib/schema"
import { and, desc, eq } from "drizzle-orm"
import { getUserId } from "@/lib/apiKey"
import { checkPermission } from "@/lib/auth"
import { PERMISSIONS } from "@/lib/permissions"
import { nanoid } from "nanoid"

export const runtime = "edge"

const ALLOWED_EXPIRIES: Record<string, number | null> = {
  "1h": 60 * 60 * 1000,
  "24h": 24 * 60 * 60 * 1000,
  "7d": 7 * 24 * 60 * 60 * 1000,
  "30d": 30 * 24 * 60 * 60 * 1000,
  "never": null,
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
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
    const { id } = await params
    const db = createDb()

    const email = await db.query.emails.findFirst({
      where: and(eq(emails.id, id), eq(emails.userId, userId!)),
    })

    if (!email) {
      return NextResponse.json({ error: "邮箱不存在或无权限" }, { status: 403 })
    }

    const shares = await db.query.emailShares.findMany({
      where: eq(emailShares.emailId, id),
      orderBy: [desc(emailShares.createdAt)],
    })

    return NextResponse.json({
      shares: shares.map((s) => ({
        id: s.id,
        token: s.token,
        allowSend: s.allowSend,
        expiresAt: s.expiresAt ? s.expiresAt.getTime() : null,
        createdAt: s.createdAt.getTime(),
      })),
    })
  } catch (error) {
    console.error("Failed to list email shares:", error)
    return NextResponse.json({ error: "获取分享链接失败" }, { status: 500 })
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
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
    const { id } = await params
    const db = createDb()

    const email = await db.query.emails.findFirst({
      where: and(eq(emails.id, id), eq(emails.userId, userId!)),
    })

    if (!email) {
      return NextResponse.json({ error: "邮箱不存在或无权限" }, { status: 403 })
    }

    if (email.expiresAt.getTime() < Date.now()) {
      return NextResponse.json({ error: "该临时邮箱已过期，无法创建分享链接" }, { status: 400 })
    }

    const body = (await request.json()) as {
      expiresIn?: string
      allowSend?: boolean
    }

    const expiresKey = body.expiresIn && body.expiresIn in ALLOWED_EXPIRIES ? body.expiresIn : "24h"
    const durationMs = ALLOWED_EXPIRIES[expiresKey]
    const expiresAt = durationMs ? new Date(Date.now() + durationMs) : null

    const token = nanoid(24)

    const [created] = await db
      .insert(emailShares)
      .values({
        emailId: id,
        token,
        allowSend: Boolean(body.allowSend),
        expiresAt,
        createdBy: userId!,
      })
      .returning()

    return NextResponse.json({
      share: {
        id: created.id,
        token: created.token,
        allowSend: created.allowSend,
        expiresAt: created.expiresAt ? created.expiresAt.getTime() : null,
        createdAt: created.createdAt.getTime(),
      },
    })
  } catch (error) {
    console.error("Failed to create email share:", error)
    return NextResponse.json({ error: "创建分享链接失败" }, { status: 500 })
  }
}
