import { PERMISSIONS, Role, ROLES } from "@/lib/permissions"
import { getRequestContext } from "@cloudflare/next-on-pages"
import { EMAIL_CONFIG } from "@/config"
import { checkPermission, getUserRole } from "@/lib/auth"
import { getUserId } from "@/lib/apiKey"
import { createDb } from "@/lib/db"
import { getUserAllowedDomains, parseDomains } from "@/lib/domains"
import { nanoid } from "nanoid"

export const runtime = "edge"

export async function GET() {
  const env = getRequestContext().env
  const db = createDb()

  const userId = await getUserId()
  let userRole: string | null = null
  if (userId) {
    try {
      userRole = await getUserRole(userId)
    } catch {
      userRole = null
    }
  }

  const [
    defaultRole,
    adminContact,
    maxEmails,
    emailSendProvider,
    resendApiKey,
    brevoApiKey,
    allowRegister,
    inboundSecret,
    domainInfo,
  ] = await Promise.all([
    env.SITE_CONFIG.get("DEFAULT_ROLE"),
    env.SITE_CONFIG.get("ADMIN_CONTACT"),
    env.SITE_CONFIG.get("MAX_EMAILS"),
    env.SITE_CONFIG.get("EMAIL_SEND_PROVIDER"),
    env.SITE_CONFIG.get("RESEND_API_KEY"),
    env.SITE_CONFIG.get("BREVO_API_KEY"),
    env.SITE_CONFIG.get("ALLOW_REGISTER"),
    env.SITE_CONFIG.get("INBOUND_SECRET"),
    getUserAllowedDomains(db, env, userId, userRole),
  ])

  const canManageConfig = userRole === ROLES.EMPEROR

  return Response.json({
    defaultRole: defaultRole || ROLES.CIVILIAN,
    emailDomains: domainInfo.allowedDomains.join(","),
    defaultDomain: domainInfo.defaultDomain,
    ...(canManageConfig
      ? {
          allEmailDomains: domainInfo.allDomains,
          inboundSecret: inboundSecret || "",
        }
      : {}),
    adminContact: adminContact || "",
    maxEmails: maxEmails || EMAIL_CONFIG.MAX_ACTIVE_EMAILS.toString(),
    emailSendProvider: emailSendProvider === "brevo" ? "brevo" : "resend",
    resendConfigured: Boolean(resendApiKey || process.env.RESEND_API_KEY),
    brevoConfigured: Boolean(brevoApiKey || process.env.BREVO_API_KEY),
    allowRegister: allowRegister !== "false",
  }, {
    headers: {
      "Cache-Control": "no-store",
    },
  })
}

export async function POST(request: Request) {
  const canAccess = await checkPermission(PERMISSIONS.MANAGE_CONFIG)

  if (!canAccess) {
    return Response.json({
      error: "权限不足"
    }, { status: 403 })
  }

  const {
    defaultRole,
    emailDomains,
    adminContact,
    maxEmails,
    emailSendProvider,
    resendApiKey,
    clearResendApiKey,
    brevoApiKey,
    clearBrevoApiKey,
    allowRegister,
    generateInboundSecret,
    clearInboundSecret,
  } = await request.json() as {
    defaultRole?: Exclude<Role, typeof ROLES.EMPEROR>,
    emailDomains?: string,
    adminContact?: string,
    maxEmails?: string,
    emailSendProvider?: "resend" | "brevo",
    resendApiKey?: string,
    clearResendApiKey?: boolean,
    brevoApiKey?: string,
    clearBrevoApiKey?: boolean,
    allowRegister?: boolean,
    generateInboundSecret?: boolean,
    clearInboundSecret?: boolean,
  }

  const env = getRequestContext().env

  if (generateInboundSecret) {
    const newSecret = nanoid(32)
    await env.SITE_CONFIG.put("INBOUND_SECRET", newSecret)
    return Response.json({ success: true, inboundSecret: newSecret })
  }

  if (clearInboundSecret) {
    await env.SITE_CONFIG.delete("INBOUND_SECRET")
    return Response.json({ success: true, inboundSecret: "" })
  }

  if (!defaultRole || ![ROLES.DUKE, ROLES.KNIGHT, ROLES.CIVILIAN].includes(defaultRole)) {
    return Response.json({ error: "无效的角色" }, { status: 400 })
  }

  const parsedDomains = parseDomains(emailDomains)
  if (parsedDomains.length === 0) {
    return Response.json({ error: "至少需要保留一个有效的邮箱域名" }, { status: 400 })
  }

  const ops: Promise<unknown>[] = [
    env.SITE_CONFIG.put("DEFAULT_ROLE", defaultRole),
    env.SITE_CONFIG.put("EMAIL_DOMAINS", parsedDomains.join(",")),
    env.SITE_CONFIG.put("ADMIN_CONTACT", adminContact || ""),
    env.SITE_CONFIG.put("MAX_EMAILS", maxEmails || EMAIL_CONFIG.MAX_ACTIVE_EMAILS.toString()),
  ]

  if (typeof allowRegister === "boolean") {
    ops.push(env.SITE_CONFIG.put("ALLOW_REGISTER", allowRegister ? "true" : "false"))
  }

  if (emailSendProvider === "resend" || emailSendProvider === "brevo") {
    ops.push(env.SITE_CONFIG.put("EMAIL_SEND_PROVIDER", emailSendProvider))
  }

  if (clearResendApiKey) {
    ops.push(env.SITE_CONFIG.delete("RESEND_API_KEY"))
  } else if (resendApiKey && resendApiKey.trim()) {
    ops.push(env.SITE_CONFIG.put("RESEND_API_KEY", resendApiKey.trim()))
  }

  if (clearBrevoApiKey) {
    ops.push(env.SITE_CONFIG.delete("BREVO_API_KEY"))
  } else if (brevoApiKey && brevoApiKey.trim()) {
    ops.push(env.SITE_CONFIG.put("BREVO_API_KEY", brevoApiKey.trim()))
  }

  await Promise.all(ops)

  return Response.json({ success: true, allEmailDomains: parsedDomains })
}
