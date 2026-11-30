import { LoginForm } from "@/components/auth/login-form"
import { auth } from "@/lib/auth"
import { redirect } from "next/navigation"
import { getRequestContext } from "@cloudflare/next-on-pages"

export const runtime = "edge"

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>
}) {
  const session = await auth()

  if (session?.user) {
    redirect("/")
  }

  let allowRegister = true
  try {
    const val = await getRequestContext().env.SITE_CONFIG.get("ALLOW_REGISTER")
    allowRegister = val !== "false"
  } catch {
    allowRegister = true
  }

  const params = await searchParams

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-gray-50 to-gray-100 dark:from-gray-900 dark:to-gray-800">
      <LoginForm allowRegister={allowRegister} authError={params.error} />
    </div>
  )
}
