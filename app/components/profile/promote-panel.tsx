"use client"

import { Button } from "@/components/ui/button"
import {
  Crown,
  Gem,
  Sword,
  User2,
  Loader2,
  Search,
  RefreshCw,
  Mail,
  ChevronLeft,
  ChevronRight,
  Users,
  X,
  Trash2,
  KeyRound,
  Copy,
  Globe,
} from "lucide-react"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { useCallback, useEffect, useState } from "react"
import { useToast } from "@/components/ui/use-toast"
import { ROLES, Role } from "@/lib/permissions"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { useCopy } from "@/hooks/use-copy"

const roleIcons = {
  [ROLES.EMPEROR]: Crown,
  [ROLES.DUKE]: Gem,
  [ROLES.KNIGHT]: Sword,
  [ROLES.CIVILIAN]: User2,
} as const

const roleNames: Record<Role, string> = {
  [ROLES.EMPEROR]: "皇帝",
  [ROLES.DUKE]: "公爵",
  [ROLES.KNIGHT]: "骑士",
  [ROLES.CIVILIAN]: "平民",
}

type RoleWithoutEmperor = Exclude<Role, typeof ROLES.EMPEROR>
type RoleFilter = "all" | Role

interface UserItem {
  id: string
  name: string | null
  username: string | null
  email: string | null
  image: string | null
  role: Role
  emailCount: number
  allowedDomains?: string[]
  extraDomains?: string[]
}

interface SiteDomains {
  allDomains: string[]
  defaultDomain: string
}

interface UsersResponse {
  users: UserItem[]
  total: number
  page: number
  pageSize: number
  totalPages: number
  roleCounts?: Record<string, number>
  siteDomains?: SiteDomains
  error?: string
}

interface SubAccountEmail {
  id: string
  address: string
  createdAt: number
  expiresAt: number
  messageCount: number
}

const PAGE_SIZE = 10

export function PromotePanel() {
  const [users, setUsers] = useState<UserItem[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [roleCounts, setRoleCounts] = useState<Record<string, number>>({})
  const [siteDomains, setSiteDomains] = useState<SiteDomains>({
    allDomains: [],
    defaultDomain: "",
  })
  const [searchInput, setSearchInput] = useState("")
  const [debouncedQuery, setDebouncedQuery] = useState("")
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("all")
  const [isLoading, setIsLoading] = useState(true)
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null)

  // 查看子账户邮箱弹窗
  const [viewingUser, setViewingUser] = useState<UserItem | null>(null)
  const [userEmails, setUserEmails] = useState<SubAccountEmail[]>([])
  const [loadingEmails, setLoadingEmails] = useState(false)
  const [deletingEmailId, setDeletingEmailId] = useState<string | null>(null)

  // 配置子账户域名弹窗
  const [domainUser, setDomainUser] = useState<UserItem | null>(null)
  const [selectedExtraDomains, setSelectedExtraDomains] = useState<string[]>([])
  const [savingDomains, setSavingDomains] = useState(false)

  // 重置密码弹窗
  const [resetPwdUser, setResetPwdUser] = useState<UserItem | null>(null)
  const [newPassword, setNewPassword] = useState("")
  const [resettingPwd, setResettingPwd] = useState(false)

  // 删除子账户确认
  const [deletingUser, setDeletingUser] = useState<UserItem | null>(null)
  const [isDeletingUser, setIsDeletingUser] = useState(false)

  const { toast } = useToast()
  const { copyToClipboard } = useCopy()

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchInput.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(timer)
  }, [searchInput])

  const fetchUsers = useCallback(async (targetPage: number, query: string, role: RoleFilter) => {
    setIsLoading(true)
    try {
      const params = new URLSearchParams({
        page: String(targetPage),
        pageSize: String(PAGE_SIZE),
      })
      if (query) params.set("q", query)
      if (role !== "all") params.set("role", role)

      const res = await fetch(`/api/roles/users?${params.toString()}`)
      const data = (await res.json()) as UsersResponse

      if (!res.ok) {
        throw new Error(data.error || "获取用户列表失败")
      }

      setUsers(data.users || [])
      setTotal(data.total || 0)
      setPage(data.page || 1)
      setTotalPages(data.totalPages || 1)
      if (data.roleCounts) {
        setRoleCounts(data.roleCounts)
      }
      if (data.siteDomains) {
        setSiteDomains(data.siteDomains)
      }
    } catch (error) {
      toast({
        title: "获取用户失败",
        description: error instanceof Error ? error.message : "请稍后重试",
        variant: "destructive",
      })
    } finally {
      setIsLoading(false)
    }
  }, [toast])

  useEffect(() => {
    fetchUsers(page, debouncedQuery, roleFilter)
  }, [fetchUsers, page, debouncedQuery, roleFilter])

  useEffect(() => {
    const onDomainsUpdated = () => {
      fetchUsers(page, debouncedQuery, roleFilter)
    }
    window.addEventListener("moemail-domains-updated", onDomainsUpdated)
    return () => window.removeEventListener("moemail-domains-updated", onDomainsUpdated)
  }, [fetchUsers, page, debouncedQuery, roleFilter])

  const handleRoleChange = async (user: UserItem, newRole: RoleWithoutEmperor) => {
    if (user.role === newRole || user.role === ROLES.EMPEROR) return

    setUpdatingUserId(user.id)
    try {
      const res = await fetch("/api/roles/promote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: user.id,
          roleName: newRole,
        }),
      })

      if (!res.ok) {
        const error = (await res.json()) as { error?: string }
        throw new Error(error.error || "设置失败")
      }

      toast({
        title: "设置成功",
        description: `已将用户 ${user.username || user.email || user.name} 设为${roleNames[newRole]}`,
      })

      await fetchUsers(page, debouncedQuery, roleFilter)
    } catch (error) {
      toast({
        title: "设置失败",
        description: error instanceof Error ? error.message : "请稍后重试",
        variant: "destructive",
      })
    } finally {
      setUpdatingUserId(null)
    }
  }

  const openUserEmails = async (user: UserItem) => {
    setViewingUser(user)
    setUserEmails([])
    setLoadingEmails(true)
    try {
      const res = await fetch(`/api/roles/users/${user.id}/emails`)
      const data = (await res.json()) as { emails?: SubAccountEmail[]; error?: string }
      if (!res.ok) throw new Error(data.error || "获取邮箱列表失败")
      setUserEmails(data.emails || [])
    } catch (error) {
      toast({
        title: "获取失败",
        description: error instanceof Error ? error.message : "请稍后重试",
        variant: "destructive",
      })
    } finally {
      setLoadingEmails(false)
    }
  }

  const handleDeleteSubEmail = async (emailItem: SubAccountEmail) => {
    if (!viewingUser) return
    setDeletingEmailId(emailItem.id)
    try {
      const res = await fetch(`/api/roles/users/${viewingUser.id}/emails/${emailItem.id}`, {
        method: "DELETE",
      })
      if (!res.ok) {
        const data = (await res.json()) as { error?: string }
        throw new Error(data.error || "删除邮箱失败")
      }
      setUserEmails((prev) => prev.filter((e) => e.id !== emailItem.id))
      setUsers((prev) =>
        prev.map((u) =>
          u.id === viewingUser.id ? { ...u, emailCount: Math.max(0, u.emailCount - 1) } : u
        )
      )
      toast({
        title: "已删除邮箱",
        description: emailItem.address,
      })
    } catch (error) {
      toast({
        title: "删除失败",
        description: error instanceof Error ? error.message : "请稍后重试",
        variant: "destructive",
      })
    } finally {
      setDeletingEmailId(null)
    }
  }

  const openDomainDialog = (user: UserItem) => {
    setDomainUser(user)
    setSelectedExtraDomains(user.extraDomains || [])
  }

  const toggleExtraDomain = (domain: string, checked: boolean) => {
    setSelectedExtraDomains((prev) =>
      checked ? Array.from(new Set([...prev, domain])) : prev.filter((d) => d !== domain)
    )
  }

  const handleSaveDomains = async () => {
    if (!domainUser) return
    setSavingDomains(true)
    try {
      const res = await fetch(`/api/roles/users/${domainUser.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ allowedDomains: selectedExtraDomains }),
      })
      const data = (await res.json()) as { error?: string }
      if (!res.ok) throw new Error(data.error || "保存域名权限失败")

      toast({
        title: "域名权限已更新",
        description: `已更新 ${domainUser.username || domainUser.email || domainUser.name} 的可用域名`,
      })
      setDomainUser(null)
      await fetchUsers(page, debouncedQuery, roleFilter)
    } catch (error) {
      toast({
        title: "保存失败",
        description: error instanceof Error ? error.message : "请稍后重试",
        variant: "destructive",
      })
    } finally {
      setSavingDomains(false)
    }
  }

  const handleResetPassword = async () => {
    if (!resetPwdUser) return
    if (newPassword.length < 8) {
      toast({
        title: "密码过短",
        description: "新密码长度不能少于 8 位",
        variant: "destructive",
      })
      return
    }
    setResettingPwd(true)
    try {
      const res = await fetch(`/api/roles/users/${resetPwdUser.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: newPassword }),
      })
      const data = (await res.json()) as { error?: string }
      if (!res.ok) throw new Error(data.error || "重置密码失败")

      toast({
        title: "密码已重置",
        description: `子账户 ${resetPwdUser.username} 的密码已更新`,
      })
      setResetPwdUser(null)
      setNewPassword("")
    } catch (error) {
      toast({
        title: "重置失败",
        description: error instanceof Error ? error.message : "请稍后重试",
        variant: "destructive",
      })
    } finally {
      setResettingPwd(false)
    }
  }

  const handleDeleteUser = async () => {
    if (!deletingUser) return
    setIsDeletingUser(true)
    try {
      const res = await fetch(`/api/roles/users/${deletingUser.id}`, {
        method: "DELETE",
      })
      const data = (await res.json()) as { error?: string }
      if (!res.ok) throw new Error(data.error || "删除用户失败")

      toast({
        title: "已删除子账户",
        description: `用户 ${deletingUser.username || deletingUser.email || deletingUser.name} 及其所有邮箱已清除`,
      })
      setDeletingUser(null)
      await fetchUsers(page, debouncedQuery, roleFilter)
    } catch (error) {
      toast({
        title: "删除失败",
        description: error instanceof Error ? error.message : "请稍后重试",
        variant: "destructive",
      })
    } finally {
      setIsDeletingUser(false)
    }
  }

  const handleRoleFilterChange = (value: string) => {
    setRoleFilter(value as RoleFilter)
    setPage(1)
  }

  const totalAllUsers = roleCounts.all ?? total
  const extraSiteDomains = siteDomains.allDomains.filter(
    (d) => d !== siteDomains.defaultDomain
  )

  return (
    <>
      <div className="bg-background rounded-lg border-2 border-primary/20 p-6">
        <div className="flex items-center justify-between gap-2 mb-5">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-primary" />
            <h2 className="text-lg font-semibold">子账户与角色管理</h2>
            <span className="text-xs text-primary bg-primary/10 px-2 py-0.5 rounded-full">
              共 {totalAllUsers} 人
            </span>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => fetchUsers(page, debouncedQuery, roleFilter)}
            disabled={isLoading}
            className="h-8 px-2 text-muted-foreground hover:text-foreground"
            title="刷新用户列表"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} />
          </Button>
        </div>

        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="搜索用户名、昵称或邮箱..."
                className="pl-9 pr-8"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => setSearchInput("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  aria-label="清空搜索"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <Select value={roleFilter} onValueChange={handleRoleFilterChange}>
              <SelectTrigger className="w-full sm:w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">
                  全部角色{roleCounts.all !== undefined ? ` (${roleCounts.all})` : ""}
                </SelectItem>
                <SelectItem value={ROLES.EMPEROR}>
                  <div className="flex items-center gap-2">
                    <Crown className="w-4 h-4" />
                    皇帝{roleCounts[ROLES.EMPEROR] !== undefined ? ` (${roleCounts[ROLES.EMPEROR]})` : ""}
                  </div>
                </SelectItem>
                <SelectItem value={ROLES.DUKE}>
                  <div className="flex items-center gap-2">
                    <Gem className="w-4 h-4" />
                    公爵{roleCounts[ROLES.DUKE] !== undefined ? ` (${roleCounts[ROLES.DUKE]})` : ""}
                  </div>
                </SelectItem>
                <SelectItem value={ROLES.KNIGHT}>
                  <div className="flex items-center gap-2">
                    <Sword className="w-4 h-4" />
                    骑士{roleCounts[ROLES.KNIGHT] !== undefined ? ` (${roleCounts[ROLES.KNIGHT]})` : ""}
                  </div>
                </SelectItem>
                <SelectItem value={ROLES.CIVILIAN}>
                  <div className="flex items-center gap-2">
                    <User2 className="w-4 h-4" />
                    平民{roleCounts[ROLES.CIVILIAN] !== undefined ? ` (${roleCounts[ROLES.CIVILIAN]})` : ""}
                  </div>
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="rounded-md border border-primary/15 divide-y divide-primary/10">
            {isLoading ? (
              <div className="flex items-center justify-center py-10 text-sm text-muted-foreground gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-primary" />
                加载用户列表中...
              </div>
            ) : users.length === 0 ? (
              <div className="py-10 text-center text-sm text-muted-foreground">
                {debouncedQuery || roleFilter !== "all" ? "没有找到匹配的用户" : "暂无用户"}
              </div>
            ) : (
              users.map((user) => {
                const isEmperor = user.role === ROLES.EMPEROR
                const isUpdating = updatingUserId === user.id
                const RoleIcon = roleIcons[user.role] || User2
                const primaryLabel = user.username || user.name || user.email || "未命名用户"
                const secondaryLabel =
                  user.email && user.email !== primaryLabel
                    ? user.email
                    : user.name && user.name !== primaryLabel
                    ? user.name
                    : null
                const extraCount = user.extraDomains?.length ?? 0

                return (
                  <div
                    key={user.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 hover:bg-primary/5 transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-medium text-sm truncate">{primaryLabel}</span>
                        <button
                          type="button"
                          onClick={() => openUserEmails(user)}
                          className="inline-flex items-center gap-1 text-xs text-primary bg-primary/10 hover:bg-primary/20 px-2 py-0.5 rounded transition-colors"
                          title="查看该账户的邮箱列表"
                        >
                          <Mail className="w-3 h-3" />
                          {user.emailCount} 个邮箱
                        </button>
                        {isEmperor ? (
                          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground bg-muted px-2 py-0.5 rounded">
                            <Globe className="w-3 h-3" />
                            全部域名
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openDomainDialog(user)}
                            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-primary bg-muted hover:bg-primary/10 px-2 py-0.5 rounded transition-colors"
                            title="配置该子账户可用域名"
                          >
                            <Globe className="w-3 h-3" />
                            {extraCount > 0 ? `默认 +${extraCount} 域名` : "默认域名"}
                          </button>
                        )}
                      </div>
                      {secondaryLabel && (
                        <p className="text-xs text-muted-foreground truncate mt-0.5">
                          {secondaryLabel}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      {isEmperor ? (
                        <div className="inline-flex items-center gap-1.5 text-xs font-medium bg-primary/10 text-primary px-3 py-1.5 rounded-md w-full sm:w-28 justify-center">
                          <RoleIcon className="w-3.5 h-3.5" />
                          {roleNames[ROLES.EMPEROR]}
                        </div>
                      ) : (
                        <>
                          <Select
                            value={user.role}
                            onValueChange={(value) =>
                              handleRoleChange(user, value as RoleWithoutEmperor)
                            }
                            disabled={isUpdating}
                          >
                            <SelectTrigger className="flex-1 sm:w-28 h-8 text-xs">
                              {isUpdating ? (
                                <div className="flex items-center gap-1.5">
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  <span>保存中</span>
                                </div>
                              ) : (
                                <SelectValue />
                              )}
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value={ROLES.DUKE}>
                                <div className="flex items-center gap-2">
                                  <Gem className="w-3.5 h-3.5" />
                                  公爵
                                </div>
                              </SelectItem>
                              <SelectItem value={ROLES.KNIGHT}>
                                <div className="flex items-center gap-2">
                                  <Sword className="w-3.5 h-3.5" />
                                  骑士
                                </div>
                              </SelectItem>
                              <SelectItem value={ROLES.CIVILIAN}>
                                <div className="flex items-center gap-2">
                                  <User2 className="w-3.5 h-3.5" />
                                  平民
                                </div>
                              </SelectItem>
                            </SelectContent>
                          </Select>

                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-muted-foreground hover:text-primary"
                            title="配置可用域名"
                            onClick={() => openDomainDialog(user)}
                          >
                            <Globe className="w-4 h-4" />
                          </Button>

                          {user.username && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-muted-foreground hover:text-primary"
                              title="重置密码"
                              onClick={() => {
                                setResetPwdUser(user)
                                setNewPassword("")
                              }}
                            >
                              <KeyRound className="w-4 h-4" />
                            </Button>
                          )}

                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-muted-foreground hover:text-destructive"
                            title="删除子账户"
                            onClick={() => setDeletingUser(user)}
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                )
              })
            )}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-1 text-xs text-muted-foreground">
              <span>
                第 {page} / {totalPages} 页（当前筛选 {total} 人）
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 px-2"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page <= 1 || isLoading}
                >
                  <ChevronLeft className="w-4 h-4" />
                  上一页
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 px-2"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page >= totalPages || isLoading}
                >
                  下一页
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 子账户可用域名配置弹窗 */}
      <Dialog open={!!domainUser} onOpenChange={(open) => !open && setDomainUser(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-primary" />
              配置可用域名
            </DialogTitle>
            <DialogDescription>
              为子账户{" "}
              <span className="font-medium text-foreground">
                {domainUser?.username || domainUser?.email || domainUser?.name}
              </span>{" "}
              授权可创建的邮箱域名
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2">
            {/* 默认域名 */}
            <div className="flex items-center justify-between p-3 rounded-md border border-primary/20 bg-primary/5">
              <div>
                <div className="font-mono text-sm font-medium">{siteDomains.defaultDomain}</div>
                <div className="text-xs text-muted-foreground">默认域名（所有用户自动拥有）</div>
              </div>
              <Switch checked disabled />
            </div>

            {/* 其他域名 */}
            {extraSiteDomains.length === 0 ? (
              <div className="text-xs text-muted-foreground text-center py-4 border border-dashed rounded-md">
                目前仅配置了默认域名。如需给子账户分配其他域名，请先在上方「网站设置 → 邮箱域名管理」中添加新域名并保存。
              </div>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {extraSiteDomains.map((domain) => {
                  const checked = selectedExtraDomains.includes(domain)
                  return (
                    <div
                      key={domain}
                      className="flex items-center justify-between p-3 rounded-md border border-primary/15 hover:bg-primary/5"
                    >
                      <span className="font-mono text-sm truncate pr-2">{domain}</span>
                      <Switch
                        checked={checked}
                        onCheckedChange={(val) => toggleExtraDomain(domain, val)}
                      />
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDomainUser(null)}>
              取消
            </Button>
            <Button onClick={handleSaveDomains} disabled={savingDomains}>
              {savingDomains && <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />}
              保存配置
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 子账户邮箱列表弹窗 */}
      <Dialog open={!!viewingUser} onOpenChange={(open) => !open && setViewingUser(null)}>
        <DialogContent className="max-w-lg max-h-[80vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Mail className="w-5 h-5 text-primary" />
              {viewingUser?.username || viewingUser?.email || viewingUser?.name} 的邮箱列表
            </DialogTitle>
            <DialogDescription>
              共 {userEmails.length} 个临时邮箱，可直接复制地址或删除指定邮箱
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto min-h-[160px] max-h-[50vh] rounded-md border border-primary/15 divide-y divide-primary/10">
            {loadingEmails ? (
              <div className="flex items-center justify-center py-10 text-sm text-muted-foreground gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-primary" />
                加载邮箱列表中...
              </div>
            ) : userEmails.length === 0 ? (
              <div className="py-10 text-center text-sm text-muted-foreground">
                该账户暂未创建任何临时邮箱
              </div>
            ) : (
              userEmails.map((item) => {
                const isPermanent = new Date(item.expiresAt).getFullYear() === 9999
                const isExpired = !isPermanent && item.expiresAt < Date.now()

                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 p-3 text-sm hover:bg-primary/5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="font-medium truncate">{item.address}</span>
                        <button
                          type="button"
                          onClick={() => copyToClipboard(item.address)}
                          className="text-muted-foreground hover:text-primary shrink-0"
                          title="复制邮箱地址"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5 flex-wrap">
                        <span>{item.messageCount} 封邮件</span>
                        <span>·</span>
                        <span className={isExpired ? "text-destructive" : ""}>
                          {isPermanent
                            ? "永久有效"
                            : isExpired
                            ? "已过期"
                            : `过期: ${new Date(item.expiresAt).toLocaleString()}`}
                        </span>
                      </div>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-muted-foreground hover:text-destructive shrink-0"
                      disabled={deletingEmailId === item.id}
                      onClick={() => handleDeleteSubEmail(item)}
                      title="删除此邮箱"
                    >
                      {deletingEmailId === item.id ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Trash2 className="w-4 h-4" />
                      )}
                    </Button>
                  </div>
                )
              })
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* 重置密码弹窗 */}
      <Dialog open={!!resetPwdUser} onOpenChange={(open) => !open && setResetPwdUser(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>重置子账户密码</DialogTitle>
            <DialogDescription>
              为子账户 <span className="font-medium text-foreground">{resetPwdUser?.username}</span> 设置新密码（至少 8 位）
            </DialogDescription>
          </DialogHeader>
          <div className="py-2">
            <Input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="请输入新密码（至少 8 位）"
              onKeyDown={(e) => e.key === "Enter" && handleResetPassword()}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setResetPwdUser(null)}>
              取消
            </Button>
            <Button onClick={handleResetPassword} disabled={resettingPwd || newPassword.length < 8}>
              {resettingPwd && <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />}
              确认重置
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 删除子账户确认弹窗 */}
      <AlertDialog open={!!deletingUser} onOpenChange={(open) => !open && setDeletingUser(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除子账户</AlertDialogTitle>
            <AlertDialogDescription>
              确定要删除子账户{" "}
              <span className="font-medium text-foreground">
                {deletingUser?.username || deletingUser?.email || deletingUser?.name}
              </span>{" "}
              吗？该账户下的所有临时邮箱、邮件、Webhook 和 API Keys 都会被一并永久删除，且无法恢复。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeletingUser}>取消</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive hover:bg-destructive/90"
              disabled={isDeletingUser}
              onClick={(e) => {
                e.preventDefault()
                handleDeleteUser()
              }}
            >
              {isDeletingUser ? "删除中..." : "确认删除"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
