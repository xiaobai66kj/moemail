"use client"

import { Button } from "@/components/ui/button"
import { Copy, Globe, Link2, Plus, RefreshCw, Settings, Star, X } from "lucide-react"
import { useToast } from "@/components/ui/use-toast"
import { useCopy } from "@/hooks/use-copy"
import { useState, useEffect } from "react"
import { Role, ROLES } from "@/lib/permissions"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { EMAIL_CONFIG } from "@/config"
import { useConfig } from "@/hooks/use-config"

const DOMAIN_REGEX = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/

export function ConfigPanel() {
  const [defaultRole, setDefaultRole] = useState<string>("")
  const [domains, setDomains] = useState<string[]>([])
  const [newDomain, setNewDomain] = useState<string>("")
  const [adminContact, setAdminContact] = useState<string>("")
  const [maxEmails, setMaxEmails] = useState<string>(EMAIL_CONFIG.MAX_ACTIVE_EMAILS.toString())
  const [emailSendProvider, setEmailSendProvider] = useState<"resend" | "brevo">("resend")
  const [resendApiKey, setResendApiKey] = useState<string>("")
  const [resendConfigured, setResendConfigured] = useState<boolean>(false)
  const [brevoApiKey, setBrevoApiKey] = useState<string>("")
  const [brevoConfigured, setBrevoConfigured] = useState<boolean>(false)
  const [allowRegister, setAllowRegister] = useState<boolean>(true)
  const [inboundSecret, setInboundSecret] = useState<string>("")
  const [bridgeLoading, setBridgeLoading] = useState(false)
  const [loading, setLoading] = useState(false)
  const { toast } = useToast()
  const { copyToClipboard } = useCopy()
  const { fetch: refreshGlobalConfig } = useConfig()

  useEffect(() => {
    fetchConfig()
  }, [])

  const fetchConfig = async () => {
    const res = await fetch("/api/config")
    if (res.ok) {
      const data = await res.json() as {
        defaultRole: Exclude<Role, typeof ROLES.EMPEROR>,
        emailDomains: string,
        allEmailDomains?: string[],
        adminContact: string,
        maxEmails: string,
        emailSendProvider?: "resend" | "brevo",
        resendConfigured?: boolean,
        brevoConfigured?: boolean,
        allowRegister?: boolean,
        inboundSecret?: string,
      }
      setDefaultRole(data.defaultRole)
      const list =
        data.allEmailDomains && data.allEmailDomains.length > 0
          ? data.allEmailDomains
          : (data.emailDomains || "moemail.app")
              .split(",")
              .map((d) => d.trim().toLowerCase())
              .filter(Boolean)
      setDomains(list)
      setAdminContact(data.adminContact)
      setMaxEmails(data.maxEmails || EMAIL_CONFIG.MAX_ACTIVE_EMAILS.toString())
      setEmailSendProvider(data.emailSendProvider === "brevo" ? "brevo" : "resend")
      setResendConfigured(Boolean(data.resendConfigured))
      setBrevoConfigured(Boolean(data.brevoConfigured))
      setAllowRegister(data.allowRegister !== false)
      setInboundSecret(data.inboundSecret || "")
    }
  }

  const handleAddDomain = () => {
    const cleaned = newDomain.trim().toLowerCase().replace(/^@/, "")
    if (!cleaned) return

    if (!DOMAIN_REGEX.test(cleaned)) {
      toast({
        title: "域名格式不正确",
        description: "请输入有效的域名，例如 example.com",
        variant: "destructive",
      })
      return
    }

    if (domains.includes(cleaned)) {
      toast({
        title: "域名已存在",
        description: `${cleaned} 已在列表中`,
      })
      return
    }

    setDomains((prev) => [...prev, cleaned])
    setNewDomain("")
    toast({
      title: "已添加到列表",
      description: `已添加 ${cleaned}，请点击下方「保存」按钮使其生效`,
    })
  }

  const handleSetDefaultDomain = (target: string) => {
    setDomains((prev) => [target, ...prev.filter((d) => d !== target)])
  }

  const handleRemoveDomain = (target: string) => {
    if (domains.length <= 1) {
      toast({
        title: "无法删除",
        description: "至少需要保留一个默认邮箱域名",
        variant: "destructive",
      })
      return
    }
    setDomains((prev) => prev.filter((d) => d !== target))
  }

  const handleBridgeSecretAction = async (action: "generate" | "clear") => {
    setBridgeLoading(true)
    try {
      const res = await fetch("/api/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          action === "generate"
            ? { generateInboundSecret: true }
            : { clearInboundSecret: true }
        ),
      })
      const data = (await res.json()) as { inboundSecret?: string; error?: string }
      if (!res.ok) throw new Error(data.error || "操作失败")

      setInboundSecret(data.inboundSecret || "")
      toast({
        title: action === "generate" ? "桥接密钥已生成" : "已关闭跨账号收信桥接",
        description:
          action === "generate"
            ? "现在可以一键复制转发 Worker 代码到另一个 CF 账号"
            : "原有转发 Worker 将无法继续推送邮件",
      })
    } catch (error) {
      toast({
        title: "操作失败",
        description: error instanceof Error ? error.message : "请稍后重试",
        variant: "destructive",
      })
    } finally {
      setBridgeLoading(false)
    }
  }

  const getForwarderWorkerCode = () => {
    const endpoint =
      typeof window !== "undefined"
        ? `${window.location.origin}/api/inbound`
        : "https://你的站点域名/api/inbound"
    return `export default {
  async email(message, env, ctx) {
    const raw = await new Response(message.raw).arrayBuffer();
    const res = await fetch("${endpoint}", {
      method: "POST",
      headers: {
        "Authorization": "Bearer ${inboundSecret}",
        "X-Email-From": message.from,
        "X-Email-To": message.to,
        "Content-Type": "message/rfc822",
      },
      body: raw,
    });
    if (!res.ok) {
      console.error("Forward failed:", res.status, await res.text());
    }
  },
};`
  }

  const handleSave = async (clearTarget?: "resend" | "brevo") => {
    if (domains.length === 0) {
      toast({
        title: "保存失败",
        description: "请至少配置一个邮箱域名",
        variant: "destructive",
      })
      return
    }

    setLoading(true)
    try {
      const res = await fetch("/api/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          defaultRole,
          emailDomains: domains.join(","),
          adminContact,
          maxEmails: maxEmails || EMAIL_CONFIG.MAX_ACTIVE_EMAILS.toString(),
          emailSendProvider,
          resendApiKey: clearTarget === "resend" ? undefined : resendApiKey.trim() || undefined,
          clearResendApiKey: clearTarget === "resend",
          brevoApiKey: clearTarget === "brevo" ? undefined : brevoApiKey.trim() || undefined,
          clearBrevoApiKey: clearTarget === "brevo",
          allowRegister,
        }),
      })

      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string }
        throw new Error(err.error || "保存失败")
      }

      if (clearTarget === "resend") {
        setResendApiKey("")
        setResendConfigured(false)
      } else if (resendApiKey.trim()) {
        setResendApiKey("")
        setResendConfigured(true)
      }

      if (clearTarget === "brevo") {
        setBrevoApiKey("")
        setBrevoConfigured(false)
      } else if (brevoApiKey.trim()) {
        setBrevoApiKey("")
        setBrevoConfigured(true)
      }

      await refreshGlobalConfig()
      window.dispatchEvent(new Event("moemail-domains-updated"))

      toast({
        title: "保存成功",
        description:
          clearTarget === "resend"
            ? "已清除 Resend API Key"
            : clearTarget === "brevo"
            ? "已清除 Brevo API Key"
            : "网站设置已更新",
      })
    } catch (error) {
      toast({
        title: "保存失败",
        description: error instanceof Error ? error.message : "请稍后重试",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="bg-background rounded-lg border-2 border-primary/20 p-6">
      <div className="flex items-center gap-2 mb-6">
        <Settings className="w-5 h-5 text-primary" />
        <h2 className="text-lg font-semibold">网站设置</h2>
      </div>

      <div className="space-y-4">
        <div className="flex items-center justify-between gap-4 pb-3 border-b border-primary/10">
          <div>
            <div className="text-sm font-medium">开放新用户注册</div>
            <p className="text-xs text-muted-foreground">
              关闭后陌生用户无法看到注册入口，也无法通过注册接口或 GitHub 首次登录创建新账号
            </p>
          </div>
          <Switch checked={allowRegister} onCheckedChange={setAllowRegister} />
        </div>

        <div className="flex items-center gap-4">
          <span className="text-sm shrink-0">新用户默认角色:</span>
          <Select value={defaultRole} onValueChange={setDefaultRole}>
            <SelectTrigger className="w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ROLES.DUKE}>公爵</SelectItem>
              <SelectItem value={ROLES.KNIGHT}>骑士</SelectItem>
              <SelectItem value={ROLES.CIVILIAN}>平民</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* 多域名管理 */}
        <div className="space-y-2.5 pt-2 border-t border-primary/10">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Globe className="w-4 h-4 text-primary" />
              <span className="text-sm font-medium">邮箱域名管理</span>
            </div>
            <span className="text-xs text-muted-foreground">
              所有用户自动拥有默认域名，其他域名需在下方子账户管理中单独授权
            </span>
          </div>

          <div className="space-y-1.5">
            {domains.map((domain, index) => {
              const isDefault = index === 0
              return (
                <div
                  key={domain}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-md border border-primary/15 bg-primary/5 text-sm"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono text-xs sm:text-sm truncate">{domain}</span>
                    {isDefault && (
                      <span className="inline-flex items-center gap-1 text-xs bg-primary text-primary-foreground px-1.5 py-0.5 rounded shrink-0">
                        <Star className="w-3 h-3" />
                        默认
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {!isDefault && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs text-primary hover:text-primary"
                        onClick={() => handleSetDefaultDomain(domain)}
                      >
                        设为默认
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-muted-foreground hover:text-destructive"
                      disabled={domains.length <= 1}
                      onClick={() => handleRemoveDomain(domain)}
                      title="删除域名"
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              )
            })}
          </div>

          <div className="flex gap-2">
            <Input
              value={newDomain}
              onChange={(e) => setNewDomain(e.target.value)}
              placeholder="输入新域名，如: mail.example.com"
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault()
                  handleAddDomain()
                }
              }}
            />
            <Button
              type="button"
              variant="outline"
              onClick={handleAddDomain}
              disabled={!newDomain.trim()}
              className="gap-1 shrink-0"
            >
              <Plus className="w-4 h-4" />
              添加域名
            </Button>
          </div>
        </div>

        <div className="flex items-center gap-4 pt-2 border-t border-primary/10">
          <span className="text-sm shrink-0">管理员联系方式:</span>
          <div className="flex-1">
            <Input
              value={adminContact}
              onChange={(e) => setAdminContact(e.target.value)}
              placeholder="如: 微信号、邮箱等"
            />
          </div>
        </div>

        <div className="flex items-center gap-4">
          <span className="text-sm shrink-0">最大邮箱数量:</span>
          <div className="flex-1">
            <Input
              type="number"
              min="1"
              max="100"
              value={maxEmails}
              onChange={(e) => setMaxEmails(e.target.value)}
              placeholder={`默认为 ${EMAIL_CONFIG.MAX_ACTIVE_EMAILS}`}
            />
          </div>
        </div>

        <div className="space-y-3 pt-2 border-t border-primary/10">
          <div className="flex items-center justify-between gap-4">
            <span className="text-sm font-medium shrink-0">发信通道:</span>
            <Select
              value={emailSendProvider}
              onValueChange={(v) => setEmailSendProvider(v as "resend" | "brevo")}
            >
              <SelectTrigger className="w-64">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="resend">Resend（免费 1 域名 / 3000封/月）</SelectItem>
                <SelectItem value="brevo">Brevo（免费多域名 / 300封/天）</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {emailSendProvider === "resend" ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-sm">Resend API Key:</span>
                  <span
                    className={`text-xs px-2 py-0.5 rounded-full ${
                      resendConfigured
                        ? "bg-green-500/10 text-green-600 dark:text-green-400"
                        : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {resendConfigured ? "已配置" : "未配置"}
                  </span>
                </div>
                {resendConfigured && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 text-xs text-destructive hover:text-destructive"
                    disabled={loading}
                    onClick={() => handleSave("resend")}
                  >
                    清除 Key
                  </Button>
                )}
              </div>
              <Input
                type="password"
                value={resendApiKey}
                onChange={(e) => setResendApiKey(e.target.value)}
                placeholder={
                  resendConfigured
                    ? "已配置（留空保持不变，输入新 Key 可覆盖）"
                    : "输入 re_xxxx...（需先在 Resend 验证发信域名）"
                }
              />
            </div>
          ) : (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-sm">Brevo API Key:</span>
                  <span
                    className={`text-xs px-2 py-0.5 rounded-full ${
                      brevoConfigured
                        ? "bg-green-500/10 text-green-600 dark:text-green-400"
                        : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {brevoConfigured ? "已配置" : "未配置"}
                  </span>
                </div>
                {brevoConfigured && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 text-xs text-destructive hover:text-destructive"
                    disabled={loading}
                    onClick={() => handleSave("brevo")}
                  >
                    清除 Key
                  </Button>
                )}
              </div>
              <Input
                type="password"
                value={brevoApiKey}
                onChange={(e) => setBrevoApiKey(e.target.value)}
                placeholder={
                  brevoConfigured
                    ? "已配置（留空保持不变，输入新 Key 可覆盖）"
                    : "输入 xkeysib-xxxx...（在 Brevo Senders & IP 验证多个域名）"
                }
              />
            </div>
          )}
        </div>

        <div className="space-y-2 pt-2 border-t border-primary/10">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Link2 className="w-4 h-4 text-primary" />
              <span className="text-sm font-medium">跨 CF 账号收信桥接</span>
              <span
                className={`text-xs px-2 py-0.5 rounded-full ${
                  inboundSecret
                    ? "bg-green-500/10 text-green-600 dark:text-green-400"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {inboundSecret ? "已启用" : "未启用"}
              </span>
            </div>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 text-xs gap-1"
                disabled={bridgeLoading}
                onClick={() => handleBridgeSecretAction("generate")}
              >
                <RefreshCw className={`w-3 h-3 ${bridgeLoading ? "animate-spin" : ""}`} />
                {inboundSecret ? "重置密钥" : "生成密钥"}
              </Button>
              {inboundSecret && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs text-destructive hover:text-destructive"
                  disabled={bridgeLoading}
                  onClick={() => handleBridgeSecretAction("clear")}
                >
                  关闭
                </Button>
              )}
            </div>
          </div>

          <p className="text-xs text-muted-foreground">
            当新增的邮箱域名位于另一个 Cloudflare 账号时，生成密钥后复制下方 Worker 代码到对方账号部署，并将对方域名的 Email Routing Catch-all 指向该 Worker 即可收信。
          </p>

          {inboundSecret && (
            <div className="flex items-center gap-2 pt-1">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="gap-1.5 text-xs"
                onClick={() => {
                  copyToClipboard(getForwarderWorkerCode())
                  toast({
                    title: "已复制转发 Worker 代码",
                    description: "去另一个 CF 账号新建 Worker 粘贴部署，再绑定 Email Routing Catch-all 即可",
                  })
                }}
              >
                <Copy className="w-3.5 h-3.5" />
                一键复制转发 Worker 代码
              </Button>
            </div>
          )}
        </div>

        <Button
          onClick={() => handleSave()}
          disabled={loading}
          className="w-full"
        >
          保存
        </Button>
      </div>
    </div>
  )
}
