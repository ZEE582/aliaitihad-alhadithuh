import { useState, useEffect, Fragment } from "react";
import LoginPage from "./login";
import ToastContainer from "./components/Toast";
import ErrorBoundary from "./components/ErrorBoundary";
import ChangePasswordModal from "./components/ChangePasswordModal";
import { ToastProvider } from "./context/ToastContext";

import Dashboard from "./pages/dashboard/Dashboard";
import ChildrenList from "./pages/children/ChildrenList";
import ChildDetails from "./pages/children/Childdetails";
import MyChildPage from "./pages/children/MyChildPage";

import ParentsList from "./pages/parents/ParentsList";
import TeachersList from "./pages/teachers/TeachersList";
import AdminUsersPage from "./pages/users/AdminUsersPage";
import ClassesList from "./pages/classes/ClassesList";
import SubjectsList from "./pages/subjects/SubjectsList";
import SessionsList from "./pages/sessions/SessionsList";

import AttendancePage from "./pages/attendance/AttendancePage";

import NotesList from "./pages/notes/NotesList";

import ReportsPage from "./pages/reports/ReportsPage";

import ProfilePage from "./pages/profile/ProfilePage";
import SettingsPage from "./pages/settings/SettingsPage";

import MessagesPage from "./pages/messages/MessagesPage";
import AdminMessagesPage from "./pages/messages/AdminMessagesPage";

import RegistrationRequestsPage from "./pages/registration-requests/RegistrationRequestsPage";

import ComingSoon from "./pages/ComingSoon";

import { ChildrenProvider } from "./context/ChildrenContext";
import { ParentsProvider } from "./context/ParentsContext";
import { TeachersProvider } from "./context/TeachersContext";
import { ClassesProvider } from "./context/ClassesContext";
import { MessagesProvider } from "./context/MessagesContext";
import { NotificationsProvider } from "./context/NotificationsContext";
import { AttendanceProvider } from "./context/AttendanceContext";
import { NotesProvider } from "./context/NotesContext";
import { RegistrationRequestsProvider } from "./context/RegistrationRequestsContext";
import { SubjectsProvider } from "./context/SubjectsContext";
import { SessionsProvider } from "./context/SessionsContext";
import { UserProvider, useUser } from "./context/UserContext";
import { ShieldAlert } from "lucide-react";
import { strings as S } from "./constants/strings";
import { canOpen } from "./rebuild/permissions";
import { AcademicPage, TeacherAttendancePage, AuditPage } from "./rebuild/ManagementPages";

// ==========================================
// محتوى التطبيق بعد تسجيل الدخول
// ==========================================

function AppContent() {
  const { user, logout } = useUser();

  const getDefaultPage = () => (user.roleType === "parent" ? "children" : "dashboard");

  const [activePage, setActivePage] = useState(getDefaultPage());
  const [selectedChild, setSelectedChild] = useState(null);

  useEffect(() => {
    if (!canOpen(user.roleType, activePage)) {
      setSelectedChild(null);
      setActivePage(user.roleType === "parent" ? "children" : "dashboard");
    }
  }, [user.roleType, activePage]);

  const handleNavigate = (pageKey) => {
    if (!canOpen(user.roleType, pageKey)) return;
    setSelectedChild(null);
    setActivePage(pageKey);
  };

  // ==========================================
  // تفاصيل الطفل
  // ==========================================

  if (activePage === "children" && selectedChild) {
    return (
      <ChildDetails
        child={selectedChild}
        onNavigate={handleNavigate}
        onLogout={logout}
        onBack={() => setSelectedChild(null)}
      />
    );
  }

  // ==========================================
  // Dashboard
  // ==========================================

  if (activePage === "dashboard") {
    if (user.roleType === "parent") {
      return (
        <MyChildPage
          onNavigate={handleNavigate}
          onLogout={logout}
          onOpenChild={(child) => setSelectedChild(child)}
        />
      );
    }

    return (
      <Dashboard
        onNavigate={handleNavigate}
        onLogout={logout}
      />
    );
  }

  // ==========================================
  // Children
  // ==========================================

  if (activePage === "children") {
    if (user.roleType === "parent") {
      return (
        <MyChildPage
          onNavigate={handleNavigate}
          onLogout={logout}
          onOpenChild={(child) => setSelectedChild(child)}
        />
      );
    }

    return (
      <ChildrenList
        onNavigate={handleNavigate}
        onLogout={logout}
        onOpenChild={(child) => setSelectedChild(child)}
      />
    );
  }

  // ==========================================
  // Parents
  // ==========================================

  if (activePage === "parents") {
    return (
      <ParentsList
        onNavigate={handleNavigate}
        onLogout={logout}
      />
    );
  }

  // ==========================================
  // Teachers
  // ==========================================

  if (activePage === "teachers") {
    return (
      <TeachersList
        onNavigate={handleNavigate}
        onLogout={logout}
      />
    );
  }

  // ==========================================
  // Users (admin only)
  // ==========================================

  if (activePage === "users") {
    if (user.roleType !== "admin") {
      return (
        <ComingSoon
          pageKey={activePage}
          onNavigate={handleNavigate}
          onLogout={logout}
        />
      );
    }

    return (
      <AdminUsersPage
        onNavigate={handleNavigate}
        onLogout={logout}
      />
    );
  }

  // ==========================================
  // Classes
  // ==========================================

  if (activePage === "classes") {
    return (
      <ClassesList
        onNavigate={handleNavigate}
        onLogout={logout}
      />
    );
  }

  // ==========================================
  // Subjects
  // ==========================================

  if (activePage === "subjects") {
    return (
      <SubjectsList
        onNavigate={handleNavigate}
        onLogout={logout}
      />
    );
  }

  // ==========================================
  // Sessions
  // ==========================================

  if (activePage === "sessions") {
    return (
      <SessionsList
        onNavigate={handleNavigate}
        onLogout={logout}
      />
    );
  }

  // ==========================================
  // Attendance
  // ==========================================

  if (activePage === "attendance") {
    return (
      <AttendancePage
        onNavigate={handleNavigate}
        onLogout={logout}
      />
    );
  }

  // ==========================================
  // Notes
  // ==========================================

  if (activePage === "notes") {
    return (
      <NotesList
        onNavigate={handleNavigate}
        onLogout={logout}
      />
    );
  }

  // ==========================================
  // Messages
  // ==========================================

  if (activePage === "messages") {
    return (
      <MessagesPage
        onNavigate={handleNavigate}
        onLogout={logout}
      />
    );
  }

  // ==========================================
  // Admin Messages (teacher / admin / secretary)
  // ==========================================

  if (activePage === "admin-messages") {
    return (
      <AdminMessagesPage
        onNavigate={handleNavigate}
        onLogout={logout}
      />
    );
  }

  // ==========================================
  // Registration Requests
  // ==========================================

  if (activePage === "registration-requests") {
    return (
      <RegistrationRequestsPage
        onNavigate={handleNavigate}
        onLogout={logout}
      />
    );
  }

  // ==========================================
  // Reports
  // ==========================================

  if (activePage === "reports") {
    return (
      <ReportsPage
        onNavigate={handleNavigate}
        onLogout={logout}
      />
    );
  }

  // ==========================================
  // Profile
  // ==========================================

  if (activePage === "profile") {
    return (
      <ProfilePage
        onNavigate={handleNavigate}
        onLogout={logout}
      />
    );
  }

  // ==========================================
  // Settings
  // ==========================================

  if (activePage === "settings") {
    return (
      <SettingsPage
        onNavigate={handleNavigate}
        onLogout={logout}
      />
    );
  }

  if (activePage === "academic") {
    return <AcademicPage onNavigate={handleNavigate} onLogout={logout} />;
  }
  if (activePage === "teacher-attendance") {
    return <TeacherAttendancePage onNavigate={handleNavigate} onLogout={logout} />;
  }
  if (activePage === "audit") {
    return <AuditPage onNavigate={handleNavigate} onLogout={logout} />;
  }

  // ==========================================
  // Coming Soon
  // ==========================================

  return (
    <ComingSoon
      pageKey={activePage}
      onNavigate={handleNavigate}
      onLogout={logout}
    />
  );
}

// ==========================================
// بوابة الدخول
// ==========================================

function AppGate() {
  const { user } = useUser();
  const [forcedModalOpen, setForcedModalOpen] = useState(false);

  const mustChangePassword = !!user?.mustChangePassword;

  useEffect(() => {
    setForcedModalOpen(mustChangePassword);
  }, [mustChangePassword]);

  // ==========================================
  // إذا لم يسجل الدخول
  // ==========================================

  if (!user) {
    return (
      <RegistrationRequestsProvider>
        <LoginPage />
      </RegistrationRequestsProvider>
    );
  }

  // ==========================================
  // وضع الإجبار: لا تُشغَّل سياقات البيانات إطلاقاً
  // ==========================================

  if (mustChangePassword) {
    return (
      <>
        {forcedModalOpen && (
          <ChangePasswordModal onClose={() => setForcedModalOpen(false)} />
        )}
        <div
          dir="rtl"
          className="fixed bottom-4 right-4 left-4 z-40 mx-auto max-w-xl rounded-2xl shadow-lg p-4 flex items-center gap-3"
          style={{ backgroundColor: "#FFF7E6", border: "1px solid #F0D9A6" }}
        >
          <ShieldAlert size={20} style={{ color: "#B7791F" }} />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold" style={{ color: "#7A5B12" }}>
              {S.changePassword.forcedBannerTitle}
            </p>
            <p className="text-xs mt-0.5 leading-relaxed" style={{ color: "#94733A" }}>
              {S.changePassword.forcedBannerMessage}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setForcedModalOpen(true)}
            className="shrink-0 rounded-xl px-3 py-2 text-xs font-bold text-white"
            style={{ backgroundColor: "#4C8577" }}
          >
            {S.changePassword.forcedBannerAction}
          </button>
        </div>
      </>
    );
  }

  // ==========================================
  // بعد تسجيل الدخول وإتمام تغيير كلمة المرور
  // ==========================================

  // إعادة تركيب سياقات البيانات عند تبديل الدور أو الحساب لمنع بقايا بيانات دور سابق
  return (
    <Fragment key={`${user.id}:${user.activeRole}`}>
      <RegistrationRequestsProvider>
        <ChildrenProvider>
          <ParentsProvider>
            <TeachersProvider>
              <ClassesProvider>
                <MessagesProvider>
                  <AttendanceProvider>
                    <NotesProvider>
                      <SubjectsProvider>
                        <SessionsProvider>
                          <NotificationsProvider>
                            <AppContent />
                          </NotificationsProvider>
                        </SessionsProvider>
                      </SubjectsProvider>
                    </NotesProvider>
                  </AttendanceProvider>
                </MessagesProvider>
              </ClassesProvider>
            </TeachersProvider>
          </ParentsProvider>
        </ChildrenProvider>
      </RegistrationRequestsProvider>
    </Fragment>
  );
}

// ==========================================
// App
// ==========================================

function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <UserProvider>
          <AppGate />
        </UserProvider>
        <ToastContainer />
      </ToastProvider>
    </ErrorBoundary>
  );
}

export default App;
