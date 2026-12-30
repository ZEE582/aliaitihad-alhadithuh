import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { ToastProvider } from "../context/ToastContext";
import { api } from "../services/api";
import HealthRecordModal from "../components/HealthRecordModal";
import ReportsPage from "../pages/reports/ReportsPage";
import RegistrationRequestsPage from "../pages/registration-requests/RegistrationRequestsPage";
import AdminUsersPage from "../pages/users/AdminUsersPage";
import ParentsList from "../pages/parents/ParentsList";
import Dashboard from "../pages/dashboard/Dashboard";
import AttendancePage from "../pages/attendance/AttendancePage";
import { UserProvider } from "../context/UserContext";
import { formatTodayIso } from "../utils/dates";

let mockUser = { id: 1, userId: 1, personId: 1, roleType: "admin", activeRole: "admin", roles: ["admin"], fullName: "المدير العام" };
let mockChildren = [{ id: 10, personId: 10, name: "أحمد علي", classroom: "زهور", classId: 1, status: "نشط", parent: { name: "علي حسن", userId: 20 } }];
let mockMessages = [{ id: 1, childId: 10, fromRole: "other", isRead: false, text: "مرحبًا", fromName: "علي حسن", date: "2026-12-30 09:00" }];
let mockRecords = [{ childId: 10, date: formatTodayIso(), status: "absent_excused", excuse: "مرض", recordedByUserId: 1 }];
let mockRequests = [{
  id: 5, requestId: 5, status: "pending", childName: "ليلى سامي", submittedAt: "2026-12-30",
  data: { child: { firstName: "ليلى", lastName: "سامي" }, guardian: { firstName: "سامي", lastName: "أحمد" }, additionalChildren: [] },
}];
const mockUpdateStatus = jest.fn(async () => ({ success: true, data: {} }));
const mockRefresh = jest.fn(async () => {});

jest.mock("../services/api", () => ({
  api: { get: jest.fn(), post: jest.fn(), put: jest.fn(), delete: jest.fn(), upload: jest.fn() },
  getAuthToken: jest.fn(() => "mock-token"),
  setForcedPasswordMode: jest.fn(),
}));

const mockClassesList = [{ classId: 1, className: "زهور", level: "KG1", capacity: 10, childCount: 1, status: "Active", teacherId: 2 }];
const mockParentsList = [{ id: 20, GID: 20, name: "علي حسن", phone: "0590000000", emergencyPhone: "0591111111", email: "ali@test.com", nationalId: "400000001", childrenNames: "أحمد علي", status: "نشط", raw: { children: [{ childId: 10, name: "أحمد علي", relationType: "Father" }] } }];
const mockTeachersList = [];
const mockNotesList = [];
const mockNotificationsList = [];
const mockEmptyDays = [];
const mockReturnEmpty = () => [];
const mockGetChildNotes = () => mockNotesList;
const mockGetMessagesForChild = () => mockMessages;
const mockGetTeacherAttendance = () => null;
const mockGetAbsenceCount = () => 1;
const mockGetPendingRequests = () => mockRequests;
const mockSaveAttendance = jest.fn(async () => ({ success: true }));
const mockFetchRange = jest.fn(async () => ({ days: mockEmptyDays }));
const mockNoop = jest.fn();
const mockLink = jest.fn(async () => ({ success: true }));
const mockUnlink = jest.fn(async () => ({ success: true }));

jest.mock("../context/UserContext", () => ({
  useUser: () => ({ user: mockUser, logout: mockNoop, switchRole: mockNoop, updateUser: mockNoop }),
  UserProvider: ({ children }) => children,
}));
jest.mock("../context/ChildrenContext", () => ({
  useChildren: () => ({ childrenList: mockChildren, refreshChildren: mockRefresh }),
}));
jest.mock("../context/ClassesContext", () => ({
  useClasses: () => ({ classesList: mockClassesList, refresh: mockRefresh }),
}));
jest.mock("../context/ParentsContext", () => ({
  useParents: () => ({
    parentsList: mockParentsList,
    addParent: mockNoop, updateParent: mockNoop, linkChild: mockLink, unlinkChild: mockUnlink,
    deleteParent: mockNoop, fetchParents: mockRefresh,
  }),
}));
jest.mock("../context/TeachersContext", () => ({
  useTeachers: () => ({ teachersList: mockTeachersList }),
}));
jest.mock("../context/MessagesContext", () => ({
  useMessages: () => ({ messages: mockMessages, contacts: mockTeachersList, refresh: mockRefresh, getMessagesForChild: mockGetMessagesForChild, sendMessage: mockNoop }),
}));
jest.mock("../context/NotesContext", () => ({
  useNotes: () => ({ notes: mockNotesList, getChildNotes: mockGetChildNotes, fetchNotes: mockRefresh }),
}));
jest.mock("../context/NotificationsContext", () => ({
  useNotifications: () => ({ notifications: mockNotificationsList, unreadCount: 0, markAsRead: mockNoop, markAllAsRead: mockNoop }),
}));
jest.mock("../context/AttendanceContext", () => ({
  useAttendance: () => ({
    records: mockRecords, teacherRecords: mockTeachersList, recordDailyAttendance: mockReturnEmpty,
    saveAttendanceToApi: mockSaveAttendance,
    fetchAttendanceRange: mockFetchRange,
    getAbsenceCount: mockGetAbsenceCount, getTeacherAttendance: mockGetTeacherAttendance,
  }),
}));
jest.mock("../context/RegistrationRequestsContext", () => ({
  useRegistrationRequests: () => ({
    requests: mockRequests, loading: false, updateRequestStatus: mockUpdateStatus,
    pendingRequestsCount: 1, getPendingRequests: mockGetPendingRequests,
  }),
}));

const wrap = (node) => render(<ToastProvider><UserProvider>{node}</UserProvider></ToastProvider>);

beforeEach(() => {
  jest.clearAllMocks();
  mockUser = { id: 1, userId: 1, personId: 1, roleType: "admin", activeRole: "admin", roles: ["admin"], fullName: "المدير العام" };
  api.get.mockResolvedValue([]);
});

test("HealthRecordModal supports editing for office and read-only for parents/teachers", async () => {
  api.get.mockResolvedValueOnce({
    declaration: "Provided", careNotes: "مراقبة الربو", allergies: [{ allergyName: "فول سوداني" }],
    diseases: [], vaccinations: [{ vaccineName: "MMR" }],
  });
  const { unmount } = wrap(<HealthRecordModal child={{ id: 10, name: "أحمد علي" }} editable={true} onClose={jest.fn()} />);
  expect(await screen.findByText("مراقبة الربو")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /تعديل الملف الصحي/ })).toBeInTheDocument();
  unmount();

  api.get.mockResolvedValueOnce({ declaration: "None", allergies: [], diseases: [] });
  wrap(<HealthRecordModal child={{ id: 10, name: "أحمد علي" }} editable={false} onClose={jest.fn()} />);
  expect(await screen.findByText("لا توجد حالات صحية")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /تعديل الملف الصحي/ })).not.toBeInTheDocument();
});

test("ReportsPage does not display stale late column", async () => {
  api.get.mockResolvedValueOnce({
    generatedAt: "2026-12-30T10:00:00Z",
    children: [{ childId: 10, name: "أحمد علي", className: "زهور", present: 4, excused: 1, unexcused: 0 }],
  });
  wrap(<ReportsPage onNavigate={jest.fn()} onLogout={jest.fn()} />);
  fireEvent.click(screen.getByRole("button", { name: /عرض التقرير/ }));
  expect(await screen.findByText("أحمد علي")).toBeInTheDocument();
  expect(screen.queryByText("متأخر")).not.toBeInTheDocument();
});

test("RegistrationRequestsPage requires explicit identity verification before approval", async () => {
  wrap(<RegistrationRequestsPage onNavigate={jest.fn()} onLogout={jest.fn()} />);
  fireEvent.click(screen.getByText("ليلى سامي"));
  fireEvent.click(await screen.findByRole("button", { name: "قبول وإضافة للروضة" }));
  const confirm = screen.getByRole("button", { name: "تأكيد الموافقة" });
  expect(confirm).toBeDisabled();
  fireEvent.click(screen.getByRole("checkbox"));
  expect(confirm).not.toBeDisabled();
  fireEvent.click(confirm);
  await waitFor(() => expect(mockUpdateStatus).toHaveBeenCalledWith(5, "approved", expect.objectContaining({ identityVerified: true })));
});

test("RegistrationRequestsPage rejection omits identityVerified by default", async () => {
  wrap(<RegistrationRequestsPage onNavigate={jest.fn()} onLogout={jest.fn()} />);
  fireEvent.click(screen.getByText("ليلى سامي"));
  fireEvent.click(await screen.findByRole("button", { name: "رفض الطلب" }));
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "نقص أوراق" } });
  const rejectButtons = screen.getAllByRole("button", { name: "رفض الطلب" });
  fireEvent.click(rejectButtons[rejectButtons.length - 1]);
  await waitFor(() => expect(mockUpdateStatus).toHaveBeenCalledWith(5, "rejected", { rejectionReason: "نقص أوراق" }));
});

test("AdminUsersPage shows multi-role checkboxes and role editor button", async () => {
  api.get.mockResolvedValueOnce([
    { id: 2, userId: 2, fullName: "سارة معلمة", username: "sara@test.com", email: "sara@test.com", roleType: "teacher", roles: ["teacher", "parent"], status: "Active" },
  ]);
  wrap(<AdminUsersPage onNavigate={jest.fn()} onLogout={jest.fn()} />);
  expect(await screen.findByText("سارة معلمة")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /الأدوار/ })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /إضافة مستخدم/ }));
  expect(screen.getByText(/يمكن اختيار أكثر من دور/)).toBeInTheDocument();
});

test("ParentsList exposes edit button and link/unlink UI", async () => {
  wrap(<ParentsList onNavigate={jest.fn()} onLogout={jest.fn()} />);
  expect(screen.getByTitle("تعديل بيانات ولي الأمر")).toBeInTheDocument();
  fireEvent.click(screen.getByTitle("عرض التفاصيل"));
  expect(await screen.findByText("ربط طفل بولي الأمر")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /فك/ })).toBeInTheDocument();
});

test("TeacherDashboard shows scoped student count and unread messages", async () => {
  mockUser = { id: 2, userId: 2, personId: 2, roleType: "teacher", activeRole: "teacher", roles: ["teacher"], fullName: "سارة" };
  wrap(<Dashboard onNavigate={jest.fn()} onLogout={jest.fn()} />);
  const ones = await screen.findAllByText("1", { selector: "p.text-xl" });
  expect(ones.length).toBe(3); // students, active students, unread messages
});

test("AttendancePage loads saved records without recordedByRole and renders excused checkbox", async () => {
  mockUser = { id: 2, userId: 2, personId: 2, roleType: "teacher", activeRole: "teacher", roles: ["teacher"], fullName: "سارة" };
  wrap(<AttendancePage onNavigate={jest.fn()} onLogout={jest.fn()} />);
  expect(await screen.findByText(/غياب بعذر/)).toBeInTheDocument();
});
