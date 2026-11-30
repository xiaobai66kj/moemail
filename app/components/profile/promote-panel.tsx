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
} from "lucide-react"
import { Input } from "@/components/ui/input"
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
}

interface UsersResponse {
  users: UserItem[]
  total: number
  page: number
  pageSize: number
  totalPages: number
  roleCounts?: Record<string, number>
  error?: string
}

const PAGE_SIZE = 10

export function PromotePanel() {
  const [users, setUsers] = useState<UserItem[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [roleCounts, setRoleCounts] = useState<Record<string, number>>({})
  const [searchInput, setSearchInput] = useState("")
  const [debouncedQuery, setDebouncedQuery] = useState("")
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("all")
  const [isLoading, setIsLoading] = useState(true)
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null)
  const { toast } = useToast()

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

  const handleRoleFilterChange = (value: string) => {
    setRoleFilter(value as RoleFilter)
    setPage(1)
  }

  const totalAllUsers = roleCounts.all ?? total

  return (
    <div className="bg-background rounded-lg border-2 border-primary/20 p-6">
      <div className="flex items-center justify-between gap-2 mb-5">
        <div className="flex items-center gap-2">
          <Users className="w-5 h-5 text-primary" />
          <h2 className="text-lg font-semibold">角色管理</h2>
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

              return (
                <div
                  key={user.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 hover:bg-primary/5 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-medium text-sm truncate">{primaryLabel}</span>
                      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground bg-muted px-1.5 py-0.5 rounded">
                        <Mail className="w-3 h-3" />
                        {user.emailCount}
                      </span>
                    </div>
                    {secondaryLabel && (
                      <p className="text-xs text-muted-foreground truncate mt-0.5">
                        {secondaryLabel}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 flex-shrink-0">
                    {isEmperor ? (
                      <div className="inline-flex items-center gap-1.5 text-xs font-medium bg-primary/10 text-primary px-3 py-1.5 rounded-md w-full sm:w-28 justify-center">
                        <RoleIcon className="w-3.5 h-3.5" />
                        {roleNames[ROLES.EMPEROR]}
                      </div>
                    ) : (
                      <Select
                        value={user.role}
                        onValueChange={(value) =>
                          handleRoleChange(user, value as RoleWithoutEmperor)
                        }
                        disabled={isUpdating}
                      >
                        <SelectTrigger className="w-full sm:w-28 h-8 text-xs">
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
  )
}
