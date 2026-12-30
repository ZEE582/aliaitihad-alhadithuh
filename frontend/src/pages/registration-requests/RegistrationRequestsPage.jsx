import { useEffect, useState } from "react";

import {
  CheckCircle2,
  XCircle,
  Clock3,
  User,
  Phone,
  ChevronDown,
  ChevronUp,
  Baby,
  CalendarDays,
  HeartPulse,
  ShieldCheck,
  FileText,
  Users,
  Printer,
} from "lucide-react";

import DashboardLayout from "../../layouts/DashboardLayout";
import TempPasswordModal from "../../components/TempPasswordModal";

import { strings as S } from "../../constants/strings";

import { useRegistrationRequests } from "../../context/RegistrationRequestsContext";
import { useClasses } from "../../context/ClassesContext";
import { useChildren } from "../../context/ChildrenContext";
import { useParents } from "../../context/ParentsContext";

// ======================================================
// Status Badge
// ======================================================

function StatusBadge({ status }) {
  const statusMap = {
    pending: {
      label: S.registrationRequests.statusPending,
      backgroundColor: "#E8B24D25",
      color: "#B8862F",
    },

    approved: {
      label: S.registrationRequests.statusApproved,
      backgroundColor: "#4C857720",
      color: "#4C8577",
    },

    rejected: {
      label: S.registrationRequests.statusRejected,
      backgroundColor: "#C25B4A20",
      color: "#C25B4A",
    },
  };

  const current =
    statusMap[status] || statusMap.pending;

  return (
    <span
      className="text-xs font-medium px-2.5 py-1 rounded-full whitespace-nowrap"
      style={{
        backgroundColor:
          current.backgroundColor,
        color: current.color,
      }}
    >
      {current.label}
    </span>
  );
}

// ======================================================
// Info Item
// ======================================================

function InfoItem({
  icon: Icon,
  label,
  value,
}) {
  return (
    <div className="flex items-start gap-2.5">
      <div
        className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
        style={{
          backgroundColor: "#FCFAF4",
        }}
      >
        <Icon
          size={15}
          style={{
            color: "#4C8577",
          }}
        />
      </div>

      <div className="min-w-0">
        <p
          className="text-[11px] mb-0.5"
          style={{
            color: "#A8B0AB",
          }}
        >
          {label}
        </p>

        <p
          className="text-sm font-medium break-words"
          style={{
            color: "#2F3A36",
          }}
        >
          {value || "—"}
        </p>
      </div>
    </div>
  );
}

// ======================================================
// Request Card
// ======================================================

function RequestCard({
  request,
  onApprove,
  onReject,
}) {
  const [expanded, setExpanded] =
    useState(false);

  return (
    <div
      className="rounded-2xl overflow-hidden transition-all duration-200"
      style={{
        backgroundColor: "#FFFFFF",
        border: "1px solid #EDE7D9",
      }}
    >
      {/* ==================================================
          Header
      ================================================== */}

      <button
        type="button"
        onClick={() =>
          setExpanded((previous) => !previous)
        }
        className="w-full flex items-center justify-between gap-4 px-5 py-4 text-right hover:bg-[#FCFAF4] transition-colors"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
            style={{
              backgroundColor: "#EAF2EF",
            }}
          >
            <Baby
              size={19}
              style={{
                color: "#4C8577",
              }}
            />
          </div>

          <div className="text-right min-w-0">
            <p
              className="text-sm font-bold truncate"
              style={{
                color: "#2F3A36",
              }}
            >
              {request.childName ||
                S.registrationRequests.childFallbackName}
            </p>

            <div className="flex items-center gap-1.5 mt-1">
              <CalendarDays
                size={12}
                style={{
                  color: "#A8B0AB",
                }}
              />

              <p
                className="text-xs"
                style={{
                  color: "#A8B0AB",
                }}
              >
                {S.registrationRequests.submittedOn(
                  request.submittedAt
                )}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <StatusBadge
            status={request.status}
          />

          {expanded ? (
            <ChevronUp
              size={17}
              style={{
                color: "#A8B0AB",
              }}
            />
          ) : (
            <ChevronDown
              size={17}
              style={{
                color: "#A8B0AB",
              }}
            />
          )}
        </div>
      </button>

      {/* ==================================================
          Details
      ================================================== */}

      {expanded && (
        <div
          className="px-5 pb-5"
          style={{
            borderTop:
              "1px solid #F3EFE3",
          }}
        >
          {/* Intro */}

          <div className="flex items-center gap-2 pt-4 mb-4">
            <FileText
              size={16}
              style={{
                color: "#4C8577",
              }}
            />

            <p
              className="text-sm font-bold"
              style={{
                color: "#2F3A36",
              }}
            >
              {S.registrationRequests.detailsTitle}
            </p>
          </div>

          {/* ==================================================
              Child Information
          ================================================== */}

          <div className="mb-5">
            <p
              className="text-xs font-bold mb-3"
              style={{
                color: "#4C8577",
              }}
            >
              {S.registrationRequests.childInfoSection}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <InfoItem
                icon={Baby}
                label={S.registrationRequests.childNameLabel}
                value={
                  request.childName
                }
              />

              <InfoItem
                icon={User}
                label={S.registrationRequests.genderLabel}
                value={
                  request.gender
                }
              />

              <InfoItem
                icon={CalendarDays}
                label={S.registrationRequests.birthDateLabel}
                value={
                  request.birthDate
                }
              />
            </div>

            {Array.isArray(request.twins) && request.twins.length > 0 && (
              <div
                className="mt-4"
              >
                <p
                  className="text-xs font-bold mb-2"
                  style={{
                    color: "#4C8577",
                  }}
                >
                  {S.registrationRequests.twinsSectionLabel}
                </p>

                {request.twins.map((twin, index) => {
                  const twinName =
                    typeof twin === "string" ? twin : twin?.name || "";

                  return (
                    <div
                      key={index}
                      className="flex items-center justify-between gap-2 py-1.5 text-xs"
                      style={{
                        color: "#2F3A36",
                      }}
                    >
                      <span>{twinName}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* ==================================================
              Parents Information
          ================================================== */}

          <div className="mb-5">
            <p
              className="text-xs font-bold mb-3"
              style={{
                color: "#4C8577",
              }}
            >
              {S.registrationRequests.parentInfoSection}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <InfoItem
                icon={User}
                label={S.registrationRequests.fatherNameLabel}
                value={
                  request.fatherName
                }
              />

              <InfoItem
                icon={Phone}
                label={S.registrationRequests.fatherPhoneLabel}
                value={
                  request.fatherPhone
                }
              />

              <InfoItem
                icon={User}
                label={S.registrationRequests.motherNameLabel}
                value={
                  request.motherName
                }
              />

              <InfoItem
                icon={Phone}
                label={S.registrationRequests.motherPhoneLabel}
                value={
                  request.motherPhone
                }
              />

              <InfoItem
                icon={Users}
                label={S.registrationRequests.parentsStatusLabel}
                value={
                  request.parentsStatus
                }
              />

              <InfoItem
                icon={Phone}
                label={S.registrationRequests.emergencyContactLabel}
                value={
                  request.emergencyContact
                }
              />
            </div>
          </div>

          {/* ==================================================
              Health Conditions
          ================================================== */}

          {Array.isArray(
            request.healthConditions
          ) &&
            request.healthConditions
              .length > 0 && (
              <div
                className="rounded-xl p-4 mb-4"
                style={{
                  backgroundColor:
                    "#FBEAE7",
                  border:
                    "1px solid #F1D5CF",
                }}
              >
                <div className="flex items-center gap-2 mb-2">
                  <HeartPulse
                    size={16}
                    style={{
                      color: "#C25B4A",
                    }}
                  />

                  <p
                    className="text-xs font-bold"
                    style={{
                      color: "#C25B4A",
                    }}
                  >
                    {S.registrationRequests.healthConditionsTitle}
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {request.healthConditions.map(
                    (condition, index) => (
                      <span
                        key={`${condition}-${index}`}
                        className="text-xs px-2.5 py-1 rounded-full"
                        style={{
                          backgroundColor:
                            "#FFFFFF90",
                          color:
                            "#C25B4A",
                        }}
                      >
                        {condition}
                      </span>
                    )
                  )}
                </div>
              </div>
            )}

          {/* ==================================================
              Special Needs
          ================================================== */}

          {Array.isArray(
            request.specialNeeds
          ) &&
            request.specialNeeds
              .length > 0 && (
              <div
                className="rounded-xl p-4 mb-4"
                style={{
                  backgroundColor:
                    "#EEF3F8",
                  border:
                    "1px solid #D8E2EC",
                }}
              >
                <div className="flex items-center gap-2 mb-2">
                  <ShieldCheck
                    size={16}
                    style={{
                      color: "#6E8FB0",
                    }}
                  />

                  <p
                    className="text-xs font-bold"
                    style={{
                      color: "#6E8FB0",
                    }}
                  >
                    {S.registrationRequests.specialNeedsTitle}
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {request.specialNeeds.map(
                    (need, index) => (
                      <span
                        key={`${need}-${index}`}
                        className="text-xs px-2.5 py-1 rounded-full"
                        style={{
                          backgroundColor:
                            "#FFFFFF90",
                          color:
                            "#6E8FB0",
                        }}
                      >
                        {need}
                      </span>
                    )
                  )}
                </div>
              </div>
            )}

          {/* ==================================================
              Extra Notes
          ================================================== */}

          {request.notes && (
            <div
              className="rounded-xl p-4 mb-4"
              style={{
                backgroundColor:
                  "#FCFAF4",
                border:
                  "1px solid #F3EFE3",
              }}
            >
              <p
                className="text-xs font-bold mb-1.5"
                style={{
                  color: "#4C8577",
                }}
              >
                {S.registrationRequests.extraNotesTitle}
              </p>

              <p
                className="text-sm leading-6"
                style={{
                  color: "#4A5551",
                }}
              >
                {request.notes}
              </p>
            </div>
          )}

          {/* ==================================================
              Actions
          ================================================== */}

          {request.status ===
            "pending" && (
            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <button
                type="button"
                onClick={() =>
                  onReject(request.id)
                }
                className="flex-1 flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold transition-colors hover:bg-[#FBEAE7]"
                style={{
                  border:
                    "1px solid #E2DCCC",
                  color: "#C25B4A",
                }}
              >
                <XCircle size={16} />

                {S.registrationRequests.rejectButton}
              </button>

              <button
                type="button"
                onClick={() =>
                  onApprove(request)
                }
                className="flex-1 flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold text-white transition-all hover:opacity-90"
                style={{
                  backgroundColor:
                    "#4C8577",
                }}
              >
                <CheckCircle2
                  size={16}
                />

                {S.registrationRequests.approveButton}
              </button>
            </div>
          )}

          {request.status ===
            "approved" && (
            <div
              className="flex items-center gap-2 rounded-xl px-4 py-3"
              style={{
                backgroundColor:
                  "#EAF2EF",
                color: "#4C8577",
              }}
            >
              <CheckCircle2
                size={17}
              />

              <p className="text-xs font-semibold">
                {S.registrationRequests.approvedMessage}
              </p>
            </div>
          )}

          {request.status ===
            "rejected" && (
            <div
              className="flex items-center gap-2 rounded-xl px-4 py-3"
              style={{
                backgroundColor:
                  "#FBEAE7",
                color: "#C25B4A",
              }}
            >
              <XCircle size={17} />

              <p className="text-xs font-semibold">
                {S.registrationRequests.rejectedMessage}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ======================================================
// Registration Requests Page
// ======================================================

export default function RegistrationRequestsPage({
  onNavigate,
  onLogout,
}) {
  const {
    requests,
    updateRequestStatus,
    fetchRequestsFromApi = null,
  } = useRegistrationRequests();
  const { classesList, refresh: refreshClasses } = useClasses();
  const { refreshChildren } = useChildren();
  const { fetchParents } = useParents();

  const [filter, setFilter] =
    useState("pending");

  const [rejectTarget, setRejectTarget] =
    useState(null);

  const [approvedTemp, setApprovedTemp] =
    useState(null);
  const [approveTarget, setApproveTarget] = useState(null);
  const [approveClasses, setApproveClasses] = useState([]);
  const [rejectReason, setRejectReason] = useState("");
  const [identityVerified, setIdentityVerified] = useState(false);
  const [reviewError, setReviewError] = useState("");

  useEffect(() => {
    if (typeof fetchRequestsFromApi === "function") fetchRequestsFromApi();
  }, [fetchRequestsFromApi]);

  // ======================================================
  // Counts
  // ======================================================

  const pendingCount =
    requests.filter(
      (request) =>
        request.status === "pending"
    ).length;

  const approvedCount =
    requests.filter(
      (request) =>
        request.status === "approved"
    ).length;

  const rejectedCount =
    requests.filter(
      (request) =>
        request.status === "rejected"
    ).length;

  // ======================================================
  // Filter
  // ======================================================

  const filteredRequests =
    filter === "all"
      ? requests
      : requests.filter(
          (request) =>
            request.status === filter
        );

  // ======================================================
  // Approve
  // ======================================================

  const handleApprove = (request) => {
    setReviewError("");
    setIdentityVerified(false);
    setApproveClasses(Array(1 + (request.data?.additionalChildren?.length || 0)).fill(""));
    setApproveTarget(request);
  };
  const confirmApprove = async () => {
    if (!identityVerified) {
      setReviewError("يجب تأكيد التحقق من هوية ولي الأمر قبل الموافقة.");
      return;
    }
    if (!approveTarget || approveClasses.slice(1).some((id) => !id)) {
      setReviewError("يجب تحديد صف لكل طفل إضافي قبل الموافقة.");
      return;
    }
    const res = await updateRequestStatus(
      approveTarget.id,
      "approved",
      { identityVerified: true, classId: approveClasses[0] ? Number(approveClasses[0]) : undefined,
        additionalClassIds: approveClasses.slice(1).map(Number) }
    );
    if (res?.error) { setReviewError(res.error); return; }
    await Promise.all([refreshChildren(), refreshClasses(), fetchParents()]);
    setApproveTarget(null);
    setIdentityVerified(false);
    if (res?.data?.credentials?.tempPassword) {
      setApprovedTemp({
        username: res.data.credentials.username,
        tempPassword: res.data.credentials.tempPassword,
      });
    }
  };

  // ======================================================
  // Reject
  // ======================================================

  const handleReject = (id) => {
    setReviewError("");
    setIdentityVerified(false);
    setRejectTarget(id);
  };

  const confirmReject = async () => {
    if (!rejectReason.trim()) { setReviewError("يرجى ذكر سبب الرفض."); return; }
    const result = await updateRequestStatus(rejectTarget, "rejected", {
      rejectionReason: rejectReason.trim(),
      ...(identityVerified ? { identityVerified: true } : {}),
    });
    if (result?.error) { setReviewError(result.error); return; }
    setRejectTarget(null);
    setRejectReason("");
    setIdentityVerified(false);
    setReviewError("");
  };

  // ======================================================
  // Filter buttons
  // ======================================================

  const filters = [
    {
      key: "pending",
      label: S.registrationRequests.statusPending,
      count: pendingCount,
    },
    {
      key: "approved",
      label: S.registrationRequests.filterApproved,
      count: approvedCount,
    },
    {
      key: "rejected",
      label: S.registrationRequests.filterRejected,
      count: rejectedCount,
    },
    {
      key: "all",
      label: S.registrationRequests.filterAll,
      count: requests.length,
    },
  ];

  return (
    <DashboardLayout
      activePage="registration-requests"
      onNavigate={onNavigate}
      onLogout={onLogout}
      pageTitle={S.registrationRequests.pageTitle}
    >
      {/* ==================================================
          Welcome Header
      ================================================== */}

      <div
        className="rounded-3xl p-6 mb-6 relative overflow-hidden"
        style={{
          background:
            "linear-gradient(135deg, #EAF2EF 0%, #F7F4EA 100%)",
          border:
            "1px solid #DDE9E4",
        }}
      >
        <div
          className="absolute -top-10 -left-10 w-32 h-32 rounded-full opacity-40"
          style={{
            backgroundColor:
              "#D8E8E2",
          }}
        />

        <div
          className="absolute -bottom-12 right-10 w-28 h-28 rounded-full opacity-30"
          style={{
            backgroundColor:
              "#F1DFC0",
          }}
        />

        <div className="relative flex items-center justify-between gap-5">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="text-lg">
                {S.registrationRequests.welcomeEmoji}
              </span>

              <span
                className="text-xs font-semibold"
                style={{
                  color: "#4C8577",
                }}
              >
                {S.registrationRequests.newRegistrationsLabel}
              </span>
            </div>

            <h2
              className="text-xl md:text-2xl font-bold"
              style={{
                color: "#2F3A36",
              }}
            >
              {S.registrationRequests.welcomeTitle}
            </h2>

            <p
              className="text-sm mt-2 leading-6"
              style={{
                color: "#68736F",
              }}
            >
              {S.registrationRequests.welcomeDescription}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div
              className="hidden sm:flex w-16 h-16 rounded-3xl items-center justify-center"
              style={{
                backgroundColor:
                  "#FFFFFF90",
                border:
                  "1px solid #FFFFFF",
              }}
            >
              <FileText
                size={27}
                style={{
                  color: "#4C8577",
                }}
              />
            </div>

            <button
              onClick={() => window.print()}
              className="no-print flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold shrink-0"
              style={{
                backgroundColor:
                  "#FFFFFF",
                border:
                  "1px solid #4C8577",
                color: "#4C8577",
              }}
            >
              <Printer size={16} />
              {S.reports.printButton}
            </button>
          </div>
        </div>
      </div>

      {/* ==================================================
          Statistics
      ================================================== */}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <div
          className="rounded-2xl p-4 flex items-center gap-3"
          style={{
            backgroundColor:
              "#FFFFFF",
            border:
              "1px solid #EDE7D9",
          }}
        >
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center"
            style={{
              backgroundColor:
                "#FCF3DE",
            }}
          >
            <Clock3
              size={18}
              style={{
                color: "#B8862F",
              }}
            />
          </div>

          <div>
            <p
              className="text-lg font-bold"
              style={{
                color: "#2F3A36",
              }}
            >
              {pendingCount}
            </p>

            <p
              className="text-xs"
              style={{
                color: "#7A8580",
              }}
            >
              {S.registrationRequests.pendingStatLabel(
                pendingCount
              )}
            </p>
          </div>
        </div>

        <div
          className="rounded-2xl p-4 flex items-center gap-3"
          style={{
            backgroundColor:
              "#FFFFFF",
            border:
              "1px solid #EDE7D9",
          }}
        >
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center"
            style={{
              backgroundColor:
                "#EAF2EF",
            }}
          >
            <CheckCircle2
              size={18}
              style={{
                color: "#4C8577",
              }}
            />
          </div>

          <div>
            <p
              className="text-lg font-bold"
              style={{
                color: "#2F3A36",
              }}
            >
              {approvedCount}
            </p>

            <p
              className="text-xs"
              style={{
                color: "#7A8580",
              }}
            >
              {S.registrationRequests.approvedStatLabel(
                approvedCount
              )}
            </p>
          </div>
        </div>

        <div
          className="rounded-2xl p-4 flex items-center gap-3"
          style={{
            backgroundColor:
              "#FFFFFF",
            border:
              "1px solid #EDE7D9",
          }}
        >
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center"
            style={{
              backgroundColor:
                "#FBEAE7",
            }}
          >
            <XCircle
              size={18}
              style={{
                color: "#C25B4A",
              }}
            />
          </div>

          <div>
            <p
              className="text-lg font-bold"
              style={{
                color: "#2F3A36",
              }}
            >
              {rejectedCount}
            </p>

            <p
              className="text-xs"
              style={{
                color: "#7A8580",
              }}
            >
              {S.registrationRequests.rejectedStatLabel}
            </p>
          </div>
        </div>
      </div>

      {/* ==================================================
          Filters
      ================================================== */}

      <div className="flex flex-wrap gap-2 mb-5">
        {filters.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() =>
              setFilter(item.key)
            }
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all"
            style={{
              backgroundColor:
                filter === item.key
                  ? "#4C8577"
                  : "#FFFFFF",

              color:
                filter === item.key
                  ? "#FBF7EF"
                  : "#4A5551",

              border:
                "1px solid #EDE7D9",
            }}
          >
            <span>
              {item.label}
            </span>

            <span
              className="text-[11px] min-w-5 h-5 px-1 rounded-full flex items-center justify-center"
              style={{
                backgroundColor:
                  filter === item.key
                    ? "#FFFFFF25"
                    : "#FCFAF4",

                color:
                  filter === item.key
                    ? "#FBF7EF"
                    : "#7A8580",
              }}
            >
              {item.count}
            </span>
          </button>
        ))}
      </div>

      {/* ==================================================
          Requests
      ================================================== */}

      <div className="space-y-3">
        {filteredRequests.length ===
        0 ? (
          <div
            className="flex flex-col items-center justify-center py-16 rounded-2xl"
            style={{
              backgroundColor:
                "#FFFFFF",
              border:
                "1px solid #EDE7D9",
            }}
          >
            <div
              className="w-14 h-14 rounded-2xl flex items-center justify-center"
              style={{
                backgroundColor:
                  "#FCFAF4",
              }}
            >
              <FileText
                size={24}
                style={{
                  color: "#A8B0AB",
                }}
              />
            </div>

            <p
              className="text-sm font-semibold mt-4"
              style={{
                color: "#4A5551",
              }}
            >
              {S.registrationRequests.emptyStateTitle}
            </p>

            <p
              className="text-xs mt-1"
              style={{
                color: "#A8B0AB",
              }}
            >
              {S.registrationRequests.emptyStateDescription}
            </p>
          </div>
        ) : (
          filteredRequests.map(
            (request) => (
              <RequestCard
                key={request.id}
                request={request}
                onApprove={
                  handleApprove
                }
                onReject={
                  handleReject
                }
              />
            )
          )
        )}
      </div>

      {approveTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" dir="rtl">
          <div className="bg-white rounded-2xl p-6 w-full max-w-md space-y-4">
            <h3 className="font-bold">التحقق من الهوية وتوزيع الأطفال</h3>
            <p className="text-sm">تأكد من هوية ولي الأمر قبل الموافقة. صف الطفل الأول اختياري ويمكن توزيعه لاحقًا، أما الأطفال الإضافيون فيلزم تحديد صف لكل منهم.</p>
            {approveClasses.map((value, index) => (
              <label key={index} className="block text-sm">
                {index === 0 ? "معرّف صف الطفل الأول (اختياري)" : `معرّف صف الطفل الإضافي ${index} *`}
                <select className="block w-full border rounded-xl p-2 mt-1"
                  required={index > 0} value={value} onChange={(event) => setApproveClasses((old) =>
                    old.map((item, i) => i === index ? event.target.value : item))}>
                  <option value="">{index === 0 ? "توزيع لاحقًا" : "اختر صفًا"}</option>
                  {classesList.filter((c) => c.status === "Active" && c.childCount < c.capacity)
                    .map((c) => <option key={c.classId} value={c.classId}>{c.className} — {c.level} ({c.childCount}/{c.capacity})</option>)}
                </select>
              </label>
            ))}
            <label className="flex items-start gap-2.5 text-sm rounded-xl p-3" style={{ backgroundColor: "#FCFAF4", border: "1px solid #EDE7D9" }}>
              <input type="checkbox" checked={identityVerified} onChange={(e) => setIdentityVerified(e.target.checked)} className="mt-1" />
              <span>أؤكد أن الإدارة تحققت من هوية ولي الأمر فعليًا قبل إنشاء أو ربط الحساب.</span>
            </label>
            {reviewError && <p role="alert" className="text-red-700 text-sm">{reviewError}</p>}
            <div className="flex gap-3">
              <button className="rounded-xl bg-[#4C8577] text-white px-4 py-2 disabled:opacity-50" disabled={!identityVerified} onClick={confirmApprove}>تأكيد الموافقة</button>
              <button onClick={() => { setApproveTarget(null); setIdentityVerified(false); }}>إلغاء</button>
            </div>
          </div>
        </div>
      )}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" dir="rtl">
          <div className="bg-white rounded-2xl p-6 w-full max-w-md space-y-4">
            <h3 className="font-bold">{S.registrationRequests.confirmRejectTitle}</h3>
            <label className="block text-sm">سبب الرفض *
              <textarea className="block w-full border rounded-xl p-2 mt-1" value={rejectReason}
                onChange={(event) => setRejectReason(event.target.value)} />
            </label>
            <label className="flex items-start gap-2.5 text-xs rounded-xl p-3" style={{ backgroundColor: "#FCFAF4", border: "1px solid #EDE7D9" }}>
              <input type="checkbox" checked={identityVerified} onChange={(e) => setIdentityVerified(e.target.checked)} className="mt-0.5" />
              <span>تم التحقق من هوية مقدم الطلب (فعّل هذا الخيار فقط لإرسال إشعار لحساب ولي أمر قائم).</span>
            </label>
            {reviewError && <p role="alert" className="text-red-700 text-sm">{reviewError}</p>}
            <div className="flex gap-3">
              <button className="rounded-xl bg-[#C25B4A] text-white px-4 py-2" onClick={confirmReject}>{S.registrationRequests.confirmRejectLabel}</button>
              <button onClick={() => { setRejectTarget(null); setIdentityVerified(false); }}>إلغاء</button>
            </div>
          </div>
        </div>
      )}

      <TempPasswordModal
        isOpen={!!approvedTemp}
        username={approvedTemp?.username}
        tempPassword={approvedTemp?.tempPassword}
        onClose={() => setApprovedTemp(null)}
      />
    </DashboardLayout>
  );
}
