export const REBUILD = process.env.REACT_APP_KMS_REBUILD !== "false";
const shared = ["children", "attendance", "notes", "messages", "sessions", "reports", "profile", "settings"];
export const PAGES = {
  admin: [...shared, "dashboard", "parents", "teachers", "users", "classes", "subjects", "registration-requests", "admin-messages", "academic", "teacher-attendance", "audit"],
  secretary: [...shared, "dashboard", "parents", "classes", "subjects", "registration-requests", "admin-messages", "academic", "audit"],
  teacher: [...shared, "dashboard", "classes", "subjects", "admin-messages", "teacher-attendance"],
  parent: [...shared, "admin-messages"],
};
export const canOpen = (role, page) => !!PAGES[role]?.includes(page);
