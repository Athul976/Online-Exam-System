import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../services/api";

// Helper: derive letter grade from percentage
function getGrade(pct) {
    if (pct >= 90) return "A";
    if (pct >= 75) return "B";
    if (pct >= 60) return "C";
    if (pct >= 45) return "D";
    return "F";
}

// Helper: initials from name string
function getInitials(name = "") {
    return name
        .split(" ")
        .slice(0, 2)
        .map((n) => n[0])
        .join("")
        .toUpperCase() || "U";
}

function StudentDashboard() {
    const navigate = useNavigate();
    const [dashboard, setDashboard] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [activeTab, setActiveTab] = useState("exams");
    const [themeMode, setThemeMode] = useState(() => localStorage.getItem("themeMode") || "light");
    // Mobile sidebar open/close state
    const [sidebarOpen, setSidebarOpen] = useState(false);

    const user = JSON.parse(localStorage.getItem("user") || "{}");
    const initials = getInitials(user.name);

    const loadDashboard = useCallback(async () => {
        try {
            const response = await api.get("/student/dashboard");
            setDashboard(response.data);
        } catch (error) {
            console.error(error);

            if (error.response?.status === 401) {
                localStorage.removeItem("token");
                localStorage.removeItem("user");
                navigate("/login");
                return;
            }

            setError(error.response?.data?.message || "Failed to load dashboard");
        } finally {
            setLoading(false);
        }
    }, [navigate]);

    useEffect(() => {
        localStorage.setItem("themeMode", themeMode);
    }, [themeMode]);

    useEffect(() => {
        let isMounted = true;
        const fetchDashboard = async () => {
            if (isMounted) {
                await loadDashboard();
            }
        };
        fetchDashboard();
        return () => {
            isMounted = false;
        };
    }, [loadDashboard]);

    const logout = useCallback(() => {
        localStorage.removeItem("token");
        localStorage.removeItem("user");
        navigate("/login");
    }, [navigate]);

    // Close sidebar on overlay click
    const closeSidebar = () => setSidebarOpen(false);

    // ── Loading skeleton ─────────────────────────────────────
    if (loading) {
        return (
            <div className="dashboard-page">
                {/* Mobile sticky topbar */}
                <nav className="mobile-topbar">
                    <div className="brand-pill">
                        <span className="brand-mark" />
                        ExamFlow
                    </div>
                </nav>

                <div className="dashboard-shell">
                    <main className="dashboard-main">
                        {/* Skeleton summary cards */}
                        <div className="skeleton-grid">
                            <div className="skeleton-card" />
                            <div className="skeleton-card" />
                            <div className="skeleton-card" />
                        </div>

                        <div className="panel" style={{ padding: "28px" }}>
                            <div className="skeleton-text" style={{ width: "40%", marginBottom: "14px" }} />
                            <div className="skeleton-text" style={{ width: "60%", marginBottom: "10px" }} />
                            <div className="skeleton-text" style={{ width: "80%", marginBottom: "10px" }} />
                            <div className="skeleton-text" style={{ width: "50%" }} />
                        </div>
                    </main>
                </div>
            </div>
        );
    }

    // ── Error state ──────────────────────────────────────────
    if (error) {
        return (
            <div className="dashboard-page">
                <div className="panel" style={{ padding: "48px 32px", textAlign: "center" }}>
                    <div style={{ fontSize: "3rem", marginBottom: "16px" }}>😕</div>
                    <h2 style={{ marginBottom: "10px" }}>Something went wrong</h2>
                    <p style={{ marginBottom: "24px" }}>{error}</p>
                    <button type="button" className="btn-primary" onClick={loadDashboard}>
                        Try again
                    </button>
                </div>
            </div>
        );
    }

    const availableExams = dashboard?.available_exams ?? [];
    const attempts = dashboard?.attempts ?? [];
    const completedAttempts = attempts.filter((attempt) => attempt.status === "completed").length;
    const averageScore = attempts.length
        ? Math.round(attempts.reduce((total, attempt) => total + Number(attempt.percentage || 0), 0) / attempts.length)
        : 0;

    return (
        <div className={`dashboard-page ${themeMode === "dark" ? "dark-mode" : ""}`}>
            {/* ── Sidebar overlay (mobile) ───────────────────────── */}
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
                <span className="profile-chip" style={{ fontSize: "0.8rem" }}>{user.role || "Student"}</span>
            </nav>

            <div className="dashboard-shell">
                {/* ── Sidebar ────────────────────────────────────── */}
                <aside className={`dashboard-sidebar ${sidebarOpen ? "sidebar-open" : ""}`}>
                    {/* Brand */}
                    <div className="brand-side">
                        <div className="brand-pill">
                            <span className="brand-mark" />
                            ExamFlow
                        </div>
                    </div>

                    {/* Avatar / user info */}
                    <div className="sidebar-avatar">
                        <div className="avatar-circle">{initials}</div>
                        <div className="avatar-info">
                            <div className="avatar-name">{user.name || "Learner"}</div>
                            <div className="avatar-role">{user.role || "student"}</div>
                        </div>
                    </div>

                    {/* Navigation with icons */}
                    <nav className="sidebar-nav" aria-label="Student navigation">
                        <button
                            type="button"
                            className="nav-item active"
                            onClick={closeSidebar}
                        >
                            <span className="nav-icon">📊</span>
                            Dashboard
                        </button>
                        <button
                            type="button"
                            className="nav-item"
                            onClick={() => { setActiveTab("exams"); closeSidebar(); }}
                        >
                            <span className="nav-icon">📋</span>
                            Exams
                        </button>
                        <button
                            type="button"
                            className="nav-item"
                            onClick={() => { setActiveTab("attempts"); closeSidebar(); }}
                        >
                            <span className="nav-icon">🏆</span>
                            Results
                        </button>
                    </nav>

                    {/* Footer actions */}
                    <div className="sidebar-footer">
                        <button
                            type="button"
                            className="theme-toggle"
                            onClick={() => setThemeMode((prev) => prev === "light" ? "dark" : "light")}
                        >
                            {themeMode === "light" ? "🌙 Dark mode" : "☀️ Light mode"}
                        </button>
                        <button type="button" className="btn-secondary" onClick={logout}>
                            🚪 Logout
                        </button>
                    </div>
                </aside>

                {/* ── Main Content ───────────────────────────────── */}
                <main className="dashboard-main">
                    {/* Topbar (desktop) */}
                    <header className="topbar">
                        <div>
                            {/* Mobile hamburger within topbar (shown only on mobile) */}
                            <button
                                type="button"
                                className="mobile-menu-btn"
                                onClick={() => setSidebarOpen((prev) => !prev)}
                                aria-label="Toggle navigation"
                                style={{ marginBottom: "8px" }}
                            >
                                ☰
                            </button>
                            <span className="eyebrow">Student portal</span>
                            <h1>Welcome back, {user.name || "Learner"} 👋</h1>
                        </div>

                        <div className="topbar-actions">
                            <span className="profile-chip">{user.role || "Student"}</span>
                        </div>
                    </header>

                    {/* ── Stat Cards with left-border accents + icons ── */}
                    <section className="summary-grid">
                        <div className="summary-card">
                            <span className="card-icon">📋</span>
                            <div className="label">Available exams</div>
                            <div className="value">{availableExams.length}</div>
                            <div className="trend">✨ Ready to start</div>
                        </div>

                        <div className="summary-card">
                            <span className="card-icon">✅</span>
                            <div className="label">Completed</div>
                            <div className="value">{completedAttempts}</div>
                            <div className="trend">🔥 Great progress</div>
                        </div>

                        <div className="summary-card">
                            <span className="card-icon">🎯</span>
                            <div className="label">Average score</div>
                            <div className="value">{averageScore}%</div>
                            <div className="trend">📈 Keep improving</div>
                        </div>
                    </section>

                    {/* ── Content Grid ──────────────────────────────── */}
                    <section className="content-grid">
                        <div className="panel">
                            <div className="panel-header">
                                <h2>Learning workspace</h2>
                            </div>

                            <div className="tab-group" role="tablist" aria-label="Student sections">
                                <button
                                    type="button"
                                    className={`tab-button ${activeTab === "exams" ? "active" : ""}`}
                                    onClick={() => setActiveTab("exams")}
                                >
                                    📋 Exams
                                </button>
                                <button
                                    type="button"
                                    className={`tab-button ${activeTab === "attempts" ? "active" : ""}`}
                                    onClick={() => setActiveTab("attempts")}
                                >
                                    🏆 Attempts
                                </button>
                            </div>

                            {/* ── Exams Tab ──────────────────────────── */}
                            {activeTab === "exams" ? (
                                availableExams.length === 0 ? (
                                    <div className="empty-state">
                                        <div className="empty-state-icon">📭</div>
                                        <div className="empty-state-title">No exams available</div>
                                        <div className="empty-state-desc">
                                            There are no active exams right now. Check back later!
                                        </div>
                                    </div>
                                ) : (
                                    <div className="exam-list">
                                        {availableExams.map((exam) => (
                                            <div className="exam-card card-enter" key={exam.id}>
                                                <div className="exam-meta">
                                                    <span className="exam-tag">Live</span>
                                                    <span className="status-pill pending">Open</span>
                                                </div>

                                                <h3>{exam.title}</h3>
                                                <p>{exam.description}</p>

                                                <div className="exam-stats">
                                                    <span className="stat-chip">⏱ {exam.duration} min</span>
                                                    <span className="stat-chip">❓ {exam.total_questions} Qs</span>
                                                    <span className="stat-chip">⭐ {exam.total_marks} marks</span>
                                                </div>

                                                <div className="form-actions">
                                                    <button
                                                        type="button"
                                                        className="btn-primary"
                                                        onClick={() => navigate(`/exam/${exam.id}`)}
                                                    >
                                                        Start exam →
                                                    </button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )
                            ) : (
                                /* ── Attempts Tab ──────────────────────── */
                                attempts.length === 0 ? (
                                    <div className="empty-state">
                                        <div className="empty-state-icon">🗒️</div>
                                        <div className="empty-state-title">No attempts yet</div>
                                        <div className="empty-state-desc">
                                            Complete your first exam to see results here.
                                        </div>
                                    </div>
                                ) : (
                                    <div className="attempt-list">
                                        {attempts.map((attempt) => {
                                            const pct = Number(attempt.percentage || 0);
                                            const grade = getGrade(pct);
                                            return (
                                                <div className="attempt-card card-enter" key={attempt.attempt_id}>
                                                    <div className="attempt-card-inner">
                                                        <div className="attempt-card-body">
                                                            <h3>{attempt.exam_title}</h3>
                                                            <p>Status: {attempt.status}</p>
                                                            <div className="attempt-stats">
                                                                <span className="stat-chip">
                                                                    Score: {attempt.score} / {attempt.total_marks}
                                                                </span>
                                                                <span className="stat-chip">{pct}%</span>
                                                            </div>
                                                        </div>
                                                        {/* Grade badge */}
                                                        <div className={`grade-badge ${grade}`}>{grade}</div>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )
                            )}
                        </div>

                        {/* ── Quick Glance Panel ────────────────────── */}
                        <div className="panel">
                            <div className="panel-header">
                                <h2>Quick glance</h2>
                            </div>

                            <div className="activity-list">
                                <div className="activity-card">
                                    <h3>Focus score</h3>
                                    <p>Your current performance trend is strong and improving.</p>
                                    <strong>{averageScore}%</strong>
                                </div>

                                <div className="activity-card">
                                    <h3>Next milestone</h3>
                                    <p>Complete at least one more exam to unlock a new streak.</p>
                                    <time>2 pending tasks</time>
                                </div>

                                <div className="activity-card">
                                    <h3>Study reminder</h3>
                                    <p>Review key formulas before your next timed assessment.</p>
                                    <time>Today • 6:00 PM</time>
                                </div>
                            </div>
                        </div>
                    </section>
                </main>
            </div>
        </div>
    );
}

export default StudentDashboard;
