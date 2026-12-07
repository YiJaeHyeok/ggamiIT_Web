export type UserRole = "admin" | "ops" | "worship" | "viewer";

export const ALL_ROLES: UserRole[] = ["admin", "ops", "worship", "viewer"];

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: "관리자",
  ops: "운영팀",
  worship: "예배관리",
  viewer: "방문자",
};

export const ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  admin: "모든 기능 (계정 권한 · 백업/복원 포함)",
  ops: "운영팀 (계정 권한 · 백업/복원 제외 전체)",
  worship: "대표기도/헌금위원 로테이션 편집 전용",
  viewer: "대표기도/헌금위원 로테이션 조회 전용 (Read Only)",
};

export function isValidRole(value: unknown): value is UserRole {
  return value === "admin" || value === "ops" || value === "worship" || value === "viewer";
}

export function canManageAccounts(role?: string | null): boolean {
  return role === "admin";
}

export function canManageBackup(role?: string | null): boolean {
  return role === "admin";
}

export function canManageSite(role?: string | null): boolean {
  return role === "admin" || role === "ops";
}

export function canAccessWorshipStudio(role?: string | null): boolean {
  return role === "admin" || role === "ops";
}

export function canEditPrayerRoster(role?: string | null): boolean {
  return role === "admin" || role === "ops" || role === "worship";
}

export function canManagePrayerSnapshots(role?: string | null): boolean {
  return role === "admin" || role === "ops";
}

export function defaultLandingPath(role?: string | null): string {
  if (role === "admin" || role === "ops") return "/bulletin";
  return "/prayer";
}
