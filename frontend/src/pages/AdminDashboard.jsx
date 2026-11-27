import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../services/api";

// Helper: initials from name string
function getInitials(name = "") {
    return name
        .split(" ")
        .slice(0, 2)
        .map((n) => n[0])
        .join("")
        .toUpperCase() || "A";
}

const initialMockSessions = [
    {
        attempt_id: 101,
        student_id: 12,
        student_name: "Sarah Jenkins",
        student_email: "sarah.j@university.edu",
        exam_id: 1,
        exam_title: "JavaScript Fundamentals",
        exam_duration: 30,
        status: "in_progress",
        started_at: new Date(Date.now() - 14 * 60 * 1000).toISOString(),
        webcam_active: true,
        fullscreen_locked: true,
        face_status: "verified",
        audio_level: 12,
        violation_count: 0,
        last_violation_time: null,
        last_violation_type: null,
        last_violation_details: "Clean session",
        violations_history: [],
        snapshots: [
            { url: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=320&h=240&fit=crop&crop=faces", reason: "Baseline Verification", time: "14 mins ago" },
            { url: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=320&h=240&fit=crop&crop=faces", reason: "Periodic Check", time: "5 mins ago" }
        ]
    },
    {
        attempt_id: 102,
        student_id: 14,
        student_name: "Alex Rivera",
        student_email: "alex.r@university.edu",
        exam_id: 1,
        exam_title: "JavaScript Fundamentals",
        exam_duration: 30,
        status: "in_progress",
        started_at: new Date(Date.now() - 19 * 60 * 1000).toISOString(),
        webcam_active: true,
        fullscreen_locked: true,
        face_status: "multiple_faces",
        audio_level: 64,
        violation_count: 2,
        last_violation_time: new Date(Date.now() - 3 * 60 * 1000).toISOString(),
        last_violation_type: "tab_switch",
        last_violation_details: "Tab switch or browser minimization detected.",
        violations_history: [
            { id: 1, strike: 1, type: "clipboard_copy", message: "Copying content blocked.", time: "12 mins ago" },
            { id: 2, strike: 2, type: "tab_switch", message: "Tab switch detected.", time: "3 mins ago" }
        ],
        snapshots: [
            { url: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=320&h=240&fit=crop&crop=faces", reason: "Baseline Verification", time: "19 mins ago" },
            { url: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=320&h=240&fit=crop&crop=faces", reason: "Tab Switch Flag", time: "3 mins ago" }
        ]
    },
    {
        attempt_id: 103,
        student_id: 17,
        student_name: "Michael Chen",
        student_email: "m.chen@university.edu",
        exam_id: 2,
        exam_title: "Database Basics",
        exam_duration: 25,
        status: "in_progress",
        started_at: new Date(Date.now() - 8 * 60 * 1000).toISOString(),
        webcam_active: true,
        fullscreen_locked: false,
        face_status: "no_face",
        audio_level: 28,
        violation_count: 1,
        last_violation_time: new Date(Date.now() - 2 * 60 * 1000).toISOString(),
        last_violation_type: "fullscreen_exit",
        last_violation_details: "Exited full-screen examination mode.",
        violations_history: [
            { id: 1, strike: 1, type: "fullscreen_exit", message: "Exited full-screen examination mode.", time: "2 mins ago" }
        ],
        snapshots: [
            { url: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=320&h=240&fit=crop&crop=faces", reason: "Baseline Verification", time: "8 mins ago" }
        ]
    },
    {
        attempt_id: 104,
        student_id: 21,
        student_name: "David Kim",
        student_email: "david.k@university.edu",
        exam_id: 2,
        exam_title: "Database Basics",
        exam_duration: 25,
        status: "disqualified",
        started_at: new Date(Date.now() - 24 * 60 * 1000).toISOString(),
        webcam_active: false,
        fullscreen_locked: false,
        face_status: "no_face",
        audio_level: 0,
        violation_count: 3,
        last_violation_time: new Date(Date.now() - 7 * 60 * 1000).toISOString(),
        last_violation_type: "devtools_attempt",
        last_violation_details: "Developer tools shortcut (F12) blocked.",
        violations_history: [
            { id: 1, strike: 1, type: "tab_switch", message: "Tab switch detected.", time: "18 mins ago" },
            { id: 2, strike: 2, type: "clipboard_paste", message: "Clipboard paste action blocked.", time: "11 mins ago" },
            { id: 3, strike: 3, type: "devtools_attempt", message: "Developer tools shortcut (F12) blocked.", time: "7 mins ago" }
        ],
        snapshots: [
            { url: "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=320&h=240&fit=crop&crop=faces", reason: "Baseline Verification", time: "24 mins ago" },
            { url: "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=320&h=240&fit=crop&crop=faces", reason: "F12 DevTools Strike", time: "7 mins ago" }
        ]
    }
];

function AdminDashboard() {
    const navigate = useNavigate();
    const [activeTab, setActiveTab] = useState("proctoring");
    const [themeMode, setThemeMode] = useState(() => localStorage.getItem("themeMode") || "light");
    // Mobile sidebar state
    const [sidebarOpen, setSidebarOpen] = useState(false);

    // Proctoring states
    const [sessions, setSessions] = useState(initialMockSessions);
    const [searchQuery, setSearchQuery] = useState("");
    const [filterStatus, setFilterStatus] = useState("all"); // 'all', 'clean', 'flagged', 'disqualified'
    const [isLivePolling, setIsLivePolling] = useState(true);
    const [selectedAuditSession, setSelectedAuditSession] = useState(null);
    const [auditLogs, setAuditLogs] = useState([]);
    const [loadingAudit, setLoadingAudit] = useState(false);

    const user = JSON.parse(localStorage.getItem("user") || "{}");
    const initials = getInitials(user.name || "Admin");

    const logout = useCallback(() => {
        localStorage.removeItem("token");
        localStorage.removeItem("user");
        navigate("/login");
    }, [navigate]);

    useEffect(() => {
        localStorage.setItem("themeMode", themeMode);
    }, [themeMode]);

    const closeSidebar = () => setSidebarOpen(false);

    // Fetch proctoring sessions from backend
    const loadProctorSessions = useCallback(async () => {
        try {
            const res = await api.get("/admin/proctor/sessions");
            if (res.data && Array.isArray(res.data) && res.data.length > 0) {
                // Enrich backend rows
                const enriched = res.data.map((row) => ({
                    ...row,
                    webcam_active: row.status === "in_progress",
                    fullscreen_locked: row.violation_count === 0,
                    violations_history: row.last_violation_details
                        ? [
                              {
                                  id: 1,
                                  strike: row.violation_count,
                                  type: row.last_violation_type || "violation",
                                  message: row.last_violation_details,
                                  time: new Date(row.last_violation_time || Date.now()).toLocaleTimeString()
                              }
                          ]
                        : []
                }));
                setSessions(enriched);
            }
        } catch {
            // Keep existing state on network error
        }
    }, []);

    // Live polling interval every 5 seconds
    useEffect(() => {
        if (activeTab !== "proctoring" || !isLivePolling) return;

        let isMounted = true;
        const fetchTick = () => {
            if (isMounted) {
                loadProctorSessions();
            }
        };

        fetchTick();
        const interval = setInterval(fetchTick, 5000);

        return () => {
            isMounted = false;
            clearInterval(interval);
        };
    }, [activeTab, isLivePolling, loadProctorSessions]);

    // View Candidate Audit Log
    const handleOpenAuditModal = async (session) => {
        setSelectedAuditSession(session);
        setLoadingAudit(true);
        try {
            const res = await api.get(`/admin/proctor/logs/${session.attempt_id}`);
            if (res.data && Array.isArray(res.data) && res.data.length > 0) {
                setAuditLogs(res.data);
            } else {
                setAuditLogs(session.violations_history || []);
            }
        } catch {
            setAuditLogs(session.violations_history || []);
        } finally {
            setLoadingAudit(false);
        }
    };

    // Force Disqualify / Terminate
    const handleTerminateCandidate = async (attemptId, candidateName) => {
        if (!window.confirm(`Are you sure you want to forcefully terminate and disqualify ${candidateName}?`)) {
            return;
        }

        try {
            await api.post(`/admin/proctor/terminate/${attemptId}`, {
                reason: "Manually disqualified by Proctor Administrator"
            });
        } catch {
            // Fallback for demo/offline
        }

        setSessions((prev) =>
            prev.map((s) =>
                s.attempt_id === attemptId
                    ? {
                          ...s,
                          status: "disqualified",
                          violation_count: 3,
                          last_violation_type: "manual_termination",
                          last_violation_details: "Forcefully disqualified by admin",
                          fullscreen_locked: false,
                          webcam_active: false
                      }
                    : s
            )
        );

        if (selectedAuditSession && selectedAuditSession.attempt_id === attemptId) {
            setSelectedAuditSession((prev) => ({
                ...prev,
                status: "disqualified",
                violation_count: 3
            }));
        }
    };

    // Reset Strikes (Proctor Grace)
    const handleResetStrikes = (attemptId) => {
        setSessions((prev) =>
            prev.map((s) =>
                s.attempt_id === attemptId
                    ? {
                          ...s,
                          violation_count: 0,
                          status: "in_progress",
                          last_violation_details: "Strikes cleared by proctor",
                          violations_history: []
                      }
                    : s
            )
        );
    };

    // Filter sessions
    const filteredSessions = useMemo(() => {
        return sessions.filter((s) => {
            const matchesSearch =
                s.student_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                s.student_email.toLowerCase().includes(searchQuery.toLowerCase()) ||
                s.exam_title.toLowerCase().includes(searchQuery.toLowerCase());

            if (!matchesSearch) return false;

            if (filterStatus === "clean") return s.violation_count === 0 && s.status === "in_progress";
            if (filterStatus === "flagged") return s.violation_count > 0 && s.status === "in_progress";
            if (filterStatus === "disqualified") return s.status === "disqualified";

            return true;
        });
    }, [sessions, searchQuery, filterStatus]);

    // Statistics
    const statsSummary = useMemo(() => {
        const totalActive = sessions.filter((s) => s.status === "in_progress").length;
        const cleanCount = sessions.filter((s) => s.status === "in_progress" && s.violation_count === 0).length;
        const flaggedCount = sessions.filter((s) => s.status === "in_progress" && s.violation_count > 0).length;
        const disqualifiedCount = sessions.filter((s) => s.status === "disqualified").length;

        return {
            totalActive,
            cleanCount,
            flaggedCount,
            disqualifiedCount
        };
    }, [sessions]);

    const stats = [
        { label: "Active exams", value: "12", note: "+3 this week", icon: "📝", accent: "var(--primary)" },
        { label: "Live candidates", value: `${statsSummary.totalActive}`, note: `${statsSummary.flaggedCount} flagged`, icon: "👥", accent: "var(--secondary)" },
        { label: "Pending review", value: "28", note: "Needs grading", icon: "⏳", accent: "var(--warning)" }
    ];

    const recentActivity = [
        { title: "Midterm Physics review submitted", detail: "42 students finished the assessment", time: "2 hours ago" },
        { title: "New exam draft published", detail: "Operating Systems quiz is live", time: "Today" },
        { title: "Grade approval requested", detail: "3 answer papers are awaiting review", time: "Yesterday" }
    ];

    return (
        <div className={`dashboard-page ${themeMode === "dark" ? "dark-mode" : ""}`}>
            {/* ── AUDIT LOG MODAL ────────────────────────────────── */}
            {selectedAuditSession && (
                <div className="proctor-modal-overlay" role="dialog" aria-modal="true">
                    <div className="audit-detail-box">
                        <div className="audit-modal-header">
                            <div>
                                <span className="exam-tag">Security Audit</span>
                                <h2>{selectedAuditSession.student_name}</h2>
                                <p className="candidate-email">{selectedAuditSession.student_email} • {selectedAuditSession.exam_title}</p>
                            </div>
                            <button
                                type="button"
                                className="btn-ghost"
                                onClick={() => setSelectedAuditSession(null)}
                            >
                                ✕
                            </button>
                        </div>

                        <div className="proctor-stat-row" style={{ marginBottom: "12px" }}>
                            <span>Security Strikes: <strong>{selectedAuditSession.violation_count} / 3</strong></span>
                            <span
                                className={`status-badge ${
                                    selectedAuditSession.status === "disqualified"
                                        ? "danger"
                                        : selectedAuditSession.violation_count > 0
                                        ? "warning"
                                        : "clean"
                                }`}
                            >
                                {selectedAuditSession.status === "disqualified"
                                    ? "Disqualified"
                                    : selectedAuditSession.violation_count > 0
                                    ? "Suspicious"
                                    : "Clean"}
                            </span>
                        </div>

                        <h3>Recorded Incidents Timeline</h3>
                        {loadingAudit ? (
                            <p style={{ margin: "16px 0" }}>Loading audit records…</p>
                        ) : auditLogs.length === 0 ? (
                            <div className="proctor-placeholder-waiting" style={{ padding: "24px 0" }}>
                                <p>No security violations recorded for this session. Candidate is fully compliant.</p>
                            </div>
                        ) : (
                            <div className="audit-log-scroll">
                                {auditLogs.map((log, i) => (
                                    <div key={log.id || i} className="audit-entry">
                                        <div>
                                            <strong>Strike {log.strike || i + 1}: </strong>
                                            <span>{log.message || log.details || "Security policy violation"}</span>
                                        </div>
                                        <span className="time">{log.time || new Date(log.created_at).toLocaleTimeString()}</span>
                                    </div>
                                ))}
                            </div>
                        )}

                        {selectedAuditSession.snapshots && selectedAuditSession.snapshots.length > 0 && (
                            <div style={{ marginTop: "18px" }}>
                                <h3>Captured Photographic Evidence</h3>
                                <div className="snapshot-gallery-grid">
                                    {selectedAuditSession.snapshots.map((snap, idx) => (
                                        <div key={idx} className="snapshot-card">
                                            <img src={snap.url} alt={snap.reason} className="snapshot-img" />
                                            <div className="snapshot-info">
                                                <span>{snap.reason}</span>
                                                <span>{snap.time}</span>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        <div className="exam-actions" style={{ marginTop: "18px" }}>
                            {selectedAuditSession.status !== "disqualified" && (
                                <button
                                    type="button"
                                    className="btn-table-action danger"
                                    style={{ padding: "10px 18px" }}
                                    onClick={() => handleTerminateCandidate(selectedAuditSession.attempt_id, selectedAuditSession.student_name)}
                                >
                                    Force Disqualify Candidate
                                </button>
                            )}
                            <button
                                type="button"
                                className="btn-secondary"
                                onClick={() => setSelectedAuditSession(null)}
                            >
                                Close Audit Log
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ── Sidebar Overlay (mobile) ───────────────────────── */}
            <div
                className={`sidebar-overlay ${sidebarOpen ? "visible" : ""}`}
                onClick={closeSidebar}
                aria-hidden="true"
            />

            {/* ── Mobile Sticky Topbar ───────────────────────────── */}
            <nav className="mobile-topbar">
                <button
                    type="button"
                    className="mobile-menu-btn"
                    onClick={() => setSidebarOpen((prev) => !prev)}
                    aria-label="Toggle navigation"
                >
                    ☰
                </button>
                <div className="brand-pill" style={{ background: "rgba(79,70,229,0.08)", borderColor: "rgba(79,70,229,0.14)", color: "var(--primary-strong)" }}>
                    <span className="brand-mark" />
                    ExamFlow
                </div>
                <span className="profile-chip" style={{ fontSize: "0.8rem" }}>Admin</span>
            </nav>

            <div className="dashboard-shell">
                {/* ── Sidebar ────────────────────────────────────── */}
                <aside className={`dashboard-sidebar ${sidebarOpen ? "sidebar-open" : ""}`}>
                    <div className="brand-side">
                        <div className="brand-pill">
                            <span className="brand-mark" />
                            ExamFlow
                        </div>
                    </div>

                    {/* Admin avatar */}
                    <div className="sidebar-avatar">
                        <div className="avatar-circle">{initials}</div>
                        <div className="avatar-info">
                            <div className="avatar-name">{user.name || "Administrator"}</div>
                            <div className="avatar-role">Admin</div>
                        </div>
                    </div>

                    {/* Navigation with icons */}
                    <nav className="sidebar-nav" aria-label="Admin navigation">
                        <button
                            type="button"
                            className={`nav-item ${activeTab === "overview" ? "active" : ""}`}
                            onClick={() => { setActiveTab("overview"); closeSidebar(); }}
                        >
                            <span className="nav-icon">📊</span>
                            Overview
                        </button>
                        <button
                            type="button"
                            className={`nav-item ${activeTab === "proctoring" ? "active" : ""}`}
                            onClick={() => { setActiveTab("proctoring"); closeSidebar(); }}
                        >
                            <span className="nav-icon">
                                <span className="live-pulse-dot pulse" style={{ width: 7, height: 7, display: "inline-block", marginRight: 4 }} />
                            </span>
                            Live Proctoring
                        </button>
                        <button
                            type="button"
                            className={`nav-item ${activeTab === "exam" ? "active" : ""}`}
                            onClick={() => { setActiveTab("exam"); closeSidebar(); }}
                        >
                            <span className="nav-icon">📝</span>
                            Exams
                        </button>
                        <button
                            type="button"
                            className={`nav-item ${activeTab === "activity" ? "active" : ""}`}
                            onClick={() => { setActiveTab("activity"); closeSidebar(); }}
                        >
                            <span className="nav-icon">📋</span>
                            Activity
                        </button>
                    </nav>

                    {/* Footer */}
                    <div className="sidebar-footer">
                        <button
                            type="button"
                            className="theme-toggle"
                            onClick={() => setThemeMode((prev) => (prev === "light" ? "dark" : "light"))}
                        >
                            {themeMode === "light" ? "🌙 Dark mode" : "☀️ Light mode"}
                        </button>
                        <button
                            type="button"
                            className="btn-secondary"
                            onClick={() => { setActiveTab("proctoring"); closeSidebar(); }}
                        >
                            🖥️ Open Proctor Desk
                        </button>
                        {/* Logout button in sidebar footer */}
                        <button
                            type="button"
                            className="btn-secondary"
                            onClick={logout}
                        >
                            🚪 Logout
                        </button>
                    </div>
                </aside>

                {/* ── Main Content ───────────────────────────────── */}
                <main className="dashboard-main">
                    <header className="topbar">
                        <div>
                            <button
                                type="button"
                                className="mobile-menu-btn"
                                onClick={() => setSidebarOpen((prev) => !prev)}
                                aria-label="Toggle navigation"
                                style={{ marginBottom: "8px" }}
                            >
                                ☰
                            </button>
                            <span className="eyebrow">Administration &amp; Proctoring</span>
                            <h1>{activeTab === "proctoring" ? "Live Proctoring Desk" : "Admin dashboard"}</h1>
                        </div>

                        <div className="topbar-actions">
                            {activeTab === "proctoring" && (
                                <button
                                    type="button"
                                    className="live-poll-indicator"
                                    onClick={() => setIsLivePolling((prev) => !prev)}
                                    title="Toggle automatic refresh"
                                >
                                    <span className={`live-pulse-dot ${isLivePolling ? "pulse" : "offline"}`} />
                                    <span>{isLivePolling ? "Live Sync (5s)" : "Paused"}</span>
                                </button>
                            )}
                            <span className="profile-chip">Admin</span>
                        </div>
                    </header>

                    {/* ── Stat Cards with left-border accents ──────── */}
                    <section className="summary-grid">
                        {stats.map((stat, i) => (
                            <div
                                className="summary-card"
                                key={stat.label}
                                style={{ borderLeftColor: stat.accent, animationDelay: `${i * 0.06}s` }}
                            >
                                <span className="card-icon">{stat.icon}</span>
                                <div className="label">{stat.label}</div>
                                <div className="value">{stat.value}</div>
                                <div className="trend">{stat.note}</div>
                            </div>
                        ))}
                    </section>

                    <section className="content-grid">
                        <div className="panel" style={{ gridColumn: activeTab === "proctoring" ? "1 / -1" : "auto" }}>
                            <div className="panel-header">
                                <h2>Operations</h2>
                            </div>

                            {/* Tab Group with icons */}
                            <div className="tab-group" role="tablist" aria-label="Admin sections">
                                <button
                                    type="button"
                                    className={`tab-button ${activeTab === "proctoring" ? "active" : ""}`}
                                    onClick={() => setActiveTab("proctoring")}
                                >
                                    🔴 Live Proctoring
                                </button>
                                <button
                                    type="button"
                                    className={`tab-button ${activeTab === "overview" ? "active" : ""}`}
                                    onClick={() => setActiveTab("overview")}
                                >
                                    📊 Overview
                                </button>
                                <button
                                    type="button"
                                    className={`tab-button ${activeTab === "exam" ? "active" : ""}`}
                                    onClick={() => setActiveTab("exam")}
                                >
                                    📝 Exams
                                </button>
                                <button
                                    type="button"
                                    className={`tab-button ${activeTab === "activity" ? "active" : ""}`}
                                    onClick={() => setActiveTab("activity")}
                                >
                                    📋 Activity
                                </button>
                            </div>

                            {/* ==============================================
                                LIVE PROCTORING MONITORING TAB
                                ============================================== */}
                            {activeTab === "proctoring" && (
                                <div className="proctor-admin-container">
                                    {/* Stats Strip */}
                                    <div className="proctor-stats-strip">
                                        <div className="proctor-stat-box">
                                            <span className="stat-title">Active Test-Takers</span>
                                            <span className="stat-val">{statsSummary.totalActive}</span>
                                        </div>
                                        <div className="proctor-stat-box clean">
                                            <span className="stat-title">Secure &amp; Compliant</span>
                                            <span className="stat-val">{statsSummary.cleanCount}</span>
                                        </div>
                                        <div className="proctor-stat-box warning">
                                            <span className="stat-title">Suspicious / Flagged</span>
                                            <span className="stat-val">{statsSummary.flaggedCount}</span>
                                        </div>
                                        <div className="proctor-stat-box danger">
                                            <span className="stat-title">Disqualified</span>
                                            <span className="stat-val">{statsSummary.disqualifiedCount}</span>
                                        </div>
                                    </div>

                                    {/* Filter Bar */}
                                    <div className="proctor-filter-bar">
                                        <div className="filter-group">
                                            <input
                                                type="text"
                                                className="search-input"
                                                placeholder="Search candidate name, email, or exam…"
                                                value={searchQuery}
                                                onChange={(e) => setSearchQuery(e.target.value)}
                                            />
                                            <select
                                                className="filter-select"
                                                value={filterStatus}
                                                onChange={(e) => setFilterStatus(e.target.value)}
                                            >
                                                <option value="all">All Statuses ({sessions.length})</option>
                                                <option value="clean">Clean Only ({statsSummary.cleanCount})</option>
                                                <option value="flagged">Flagged / Warnings ({statsSummary.flaggedCount})</option>
                                                <option value="disqualified">Disqualified ({statsSummary.disqualifiedCount})</option>
                                            </select>
                                        </div>

                                        <button
                                            type="button"
                                            className="btn-secondary"
                                            onClick={loadProctorSessions}
                                        >
                                            🔄 Refresh Feed
                                        </button>
                                    </div>

                                    {/* Live Monitoring Table (desktop) */}
                                    <div className="proctor-table-shell">
                                        <table className="proctor-table">
                                            <thead>
                                                <tr>
                                                    <th>Candidate</th>
                                                    <th>Assessment</th>
                                                    <th>Webcam</th>
                                                    <th>Fullscreen</th>
                                                    <th>AI Face &amp; Audio</th>
                                                    <th>Strikes</th>
                                                    <th>Integrity Status</th>
                                                    <th>Latest Incident</th>
                                                    <th>Proctor Controls</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {filteredSessions.length === 0 ? (
                                                    <tr>
                                                        <td colSpan={9} style={{ textAlign: "center", padding: "36px" }}>
                                                            No examinees found matching the selected filters.
                                                        </td>
                                                    </tr>
                                                ) : (
                                                    filteredSessions.map((s) => {
                                                        const initials = s.student_name
                                                            .split(" ")
                                                            .map((n) => n[0])
                                                            .join("")
                                                            .toUpperCase();

                                                        return (
                                                            <tr
                                                                key={s.attempt_id}
                                                                className={`proctor-row ${
                                                                    s.status === "disqualified"
                                                                        ? "disqualified"
                                                                        : s.violation_count > 0
                                                                        ? "flagged"
                                                                        : ""
                                                                }`}
                                                            >
                                                                <td>
                                                                    <div className="candidate-cell">
                                                                        <div className="candidate-avatar">{initials}</div>
                                                                        <div>
                                                                            <div className="candidate-name">{s.student_name}</div>
                                                                            <div className="candidate-email">{s.student_email}</div>
                                                                        </div>
                                                                    </div>
                                                                </td>

                                                                <td>
                                                                    <strong>{s.exam_title}</strong>
                                                                    <div className="candidate-email">{s.exam_duration} mins</div>
                                                                </td>

                                                                <td>
                                                                    <span className={`screen-pill ${s.webcam_active ? "secure" : "alert"}`}>
                                                                        {s.webcam_active ? "🟢 Active" : "⚠️ Offline"}
                                                                    </span>
                                                                </td>

                                                                <td>
                                                                    <span className={`screen-pill ${s.fullscreen_locked ? "secure" : "alert"}`}>
                                                                        {s.fullscreen_locked ? "🔒 Locked" : "⚠️ Windowed"}
                                                                    </span>
                                                                </td>

                                                                <td>
                                                                    <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                                                                        <span
                                                                            className={`face-chip ${
                                                                                s.face_status === "verified"
                                                                                    ? "secure"
                                                                                    : s.face_status === "multiple_faces"
                                                                                    ? "danger"
                                                                                    : "alert"
                                                                            }`}
                                                                            style={{ fontSize: "0.68rem" }}
                                                                        >
                                                                            {s.face_status === "verified"
                                                                                ? "🟢 Face (1)"
                                                                                : s.face_status === "multiple_faces"
                                                                                ? "⛔ Multi-Face"
                                                                                : "⚠️ Missing"}
                                                                        </span>
                                                                        <span
                                                                            style={{
                                                                                fontSize: "0.75rem",
                                                                                color: s.audio_level > 50 ? "#ef4444" : "#10b981",
                                                                                fontWeight: 600
                                                                            }}
                                                                        >
                                                                            {s.audio_level > 50 ? `📢 Voice ${s.audio_level}%` : `🎙️ Audio ${s.audio_level}%`}
                                                                        </span>
                                                                    </div>
                                                                </td>

                                                                <td>
                                                                    <span className={`strike-counter ${s.violation_count > 0 ? "has-strikes" : ""}`}>
                                                                        {s.violation_count} / 3
                                                                    </span>
                                                                </td>

                                                                <td>
                                                                    <span
                                                                        className={`status-badge ${
                                                                            s.status === "disqualified"
                                                                                ? "danger"
                                                                                : s.violation_count > 0
                                                                                ? "warning"
                                                                                : "clean"
                                                                        }`}
                                                                    >
                                                                        {s.status === "disqualified"
                                                                            ? "⛔ Disqualified"
                                                                            : s.violation_count > 0
                                                                            ? "⚠️ Warning"
                                                                            : "🟢 Compliant"}
                                                                    </span>
                                                                </td>

                                                                <td>
                                                                    <span
                                                                        className={`incident-pill ${
                                                                            s.violation_count === 0 ? "none" : ""
                                                                        }`}
                                                                    >
                                                                        {s.last_violation_details || "No violations"}
                                                                    </span>
                                                                </td>

                                                                <td>
                                                                    <div className="action-btn-group">
                                                                        <button
                                                                            type="button"
                                                                            className="btn-table-action audit"
                                                                            onClick={() => handleOpenAuditModal(s)}
                                                                        >
                                                                            Audit
                                                                        </button>

                                                                        {s.status === "in_progress" ? (
                                                                            <button
                                                                                type="button"
                                                                                className="btn-table-action danger"
                                                                                onClick={() => handleTerminateCandidate(s.attempt_id, s.student_name)}
                                                                            >
                                                                                Disqualify
                                                                            </button>
                                                                        ) : (
                                                                            <button
                                                                                type="button"
                                                                                className="btn-table-action audit"
                                                                                onClick={() => handleResetStrikes(s.attempt_id)}
                                                                                title="Reinstate student session"
                                                                            >
                                                                                Reinstate
                                                                            </button>
                                                                        )}
                                                                    </div>
                                                                </td>
                                                            </tr>
                                                        );
                                                    })
                                                )}
                                            </tbody>
                                        </table>
                                    </div>

                                    {/* Mobile card list — displayed via CSS at small breakpoints */}
                                    <div className="proctor-card-list">
                                        {filteredSessions.length === 0 ? (
                                            <div className="empty-state">
                                                <div className="empty-state-icon">🔍</div>
                                                <div className="empty-state-title">No candidates found</div>
                                                <div className="empty-state-desc">Try adjusting your search or filter.</div>
                                            </div>
                                        ) : (
                                            filteredSessions.map((s) => {
                                                const avatarInitials = s.student_name
                                                    .split(" ")
                                                    .map((n) => n[0])
                                                    .join("")
                                                    .toUpperCase();
                                                return (
                                                    <div
                                                        key={s.attempt_id}
                                                        className={`proctor-card-item ${
                                                            s.status === "disqualified" ? "disqualified" : s.violation_count > 0 ? "flagged" : ""
                                                        }`}
                                                    >
                                                        <div className="candidate-cell">
                                                            <div className="candidate-avatar">{avatarInitials}</div>
                                                            <div>
                                                                <div className="candidate-name">{s.student_name}</div>
                                                                <div className="candidate-email">{s.student_email}</div>
                                                            </div>
                                                            <span
                                                                className={`status-badge ${
                                                                    s.status === "disqualified" ? "danger" : s.violation_count > 0 ? "warning" : "clean"
                                                                }`}
                                                                style={{ marginLeft: "auto" }}
                                                            >
                                                                {s.status === "disqualified" ? "⛔ DQ" : s.violation_count > 0 ? "⚠️" : "🟢"}
                                                            </span>
                                                        </div>
                                                        <div style={{ fontSize: "0.88rem" }}>
                                                            <strong>{s.exam_title}</strong> • {s.exam_duration} mins
                                                        </div>
                                                        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                                                            <span className={`screen-pill ${s.webcam_active ? "secure" : "alert"}`}>
                                                                {s.webcam_active ? "🟢 Cam" : "⚠️ Cam"}
                                                            </span>
                                                            <span className={`strike-counter ${s.violation_count > 0 ? "has-strikes" : ""}`}>
                                                                {s.violation_count}/3 strikes
                                                            </span>
                                                        </div>
                                                        <div className="action-btn-group">
                                                            <button type="button" className="btn-table-action audit" onClick={() => handleOpenAuditModal(s)}>
                                                                Audit
                                                            </button>
                                                            {s.status === "in_progress" ? (
                                                                <button type="button" className="btn-table-action danger" onClick={() => handleTerminateCandidate(s.attempt_id, s.student_name)}>
                                                                    Disqualify
                                                                </button>
                                                            ) : (
                                                                <button type="button" className="btn-table-action audit" onClick={() => handleResetStrikes(s.attempt_id)}>
                                                                    Reinstate
                                                                </button>
                                                            )}
                                                        </div>
                                                    </div>
                                                );
                                            })
                                        )}
                                    </div>
                                </div>
                            )}

                            {/* ==============================================
                                EXISTING TABS (Overview, Exams, Activity)
                                ============================================== */}
                            {activeTab === "overview" && (
                                <div className="exam-list">
                                    <div className="exam-card">
                                        <div className="exam-meta">
                                            <span className="exam-tag">Create</span>
                                            <span className="status-pill success">Ready</span>
                                        </div>
                                        <h3>New exam</h3>
                                        <p>Build a fresh assessment with timed questions, grading rules, and instant publishing.</p>
                                        <div className="form-actions">
                                            <button type="button" className="btn-primary">Launch exam</button>
                                        </div>
                                    </div>

                                    <div className="exam-card">
                                        <div className="exam-meta">
                                            <span className="exam-tag">Review</span>
                                            <span className="status-pill pending">12 pending</span>
                                        </div>
                                        <h3>Grade submissions</h3>
                                        <p>Check learners' responses, verify marks, and finalize results with a consistent workflow.</p>
                                        <div className="form-actions">
                                            <button type="button" className="btn-ghost">Open queue</button>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {activeTab === "exam" && (
                                <div className="activity-list">
                                    <div className="activity-card">
                                        <h3>Physics Assessment</h3>
                                        <p>120 students enrolled • 45 minutes • 20 questions</p>
                                        <time>Published this morning</time>
                                    </div>
                                    <div className="activity-card">
                                        <h3>Data Structures Quiz</h3>
                                        <p>96 students enrolled • 30 minutes • 15 questions</p>
                                        <time>Draft review in progress</time>
                                    </div>
                                </div>
                            )}

                            {activeTab === "activity" && (
                                <div className="activity-list">
                                    {recentActivity.map((item) => (
                                        <div className="activity-card" key={item.title}>
                                            <h3>{item.title}</h3>
                                            <p>{item.detail}</p>
                                            <time>{item.time}</time>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        {activeTab !== "proctoring" && (
                            <div className="panel">
                                <div className="panel-header">
                                    <h2>Recent activity</h2>
                                </div>

                                <div className="activity-list">
                                    {recentActivity.map((item) => (
                                        <div className="activity-card" key={item.title}>
                                            <h3>{item.title}</h3>
                                            <p>{item.detail}</p>
                                            <time>{item.time}</time>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </section>
                </main>
            </div>
        </div>
    );
}

export default AdminDashboard;
