import { useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../services/api";

function Register() {
    const navigate = useNavigate();

    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    // Role selector — new field wired to API call
    const [role, setRole] = useState("student");

    const [error, setError] = useState("");
    const [message, setMessage] = useState("");
    const [loading, setLoading] = useState(false);

    const handleRegister = async (e) => {
        e.preventDefault();

        setError("");
        setMessage("");
        setLoading(true);

        try {
            await api.post("/auth/register", {
                name,
                email,
                password,
                role
            });

            setMessage("Registration successful! Redirecting to login…");

            setTimeout(() => {
                navigate("/login");
            }, 1000);
        } catch (error) {
            setError(error.response?.data?.message || "Registration failed");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="app-shell">
            <div className="auth-page">
                <section className="auth-visual">
                    <div className="brand-pill">
                        <span className="brand-mark" />
                        ExamFlow
                    </div>

                    <div className="hero-copy">
                        <h1>Create your learner profile.</h1>
                        <p>
                            Join a secure exam platform designed to make testing feel calm,
                            clear, and confidence-building for every student.
                        </p>
                    </div>

                    <div className="feature-list">
                        <div className="feature-item">
                            <div className="icon">🎯</div>
                            <span>Track progress across every assessment</span>
                        </div>
                        <div className="feature-item">
                            <div className="icon">🔒</div>
                            <span>Private, protected access for each account</span>
                        </div>
                        <div className="feature-item">
                            <div className="icon">📚</div>
                            <span>Fast access to upcoming exams and past results</span>
                        </div>
                    </div>
                </section>

                <section className="auth-form-panel">
                    <div className="auth-card">
                        <span className="section-label">Get started</span>
                        <h2>Register</h2>

                        {error && <div className="error-banner">⚠️ {error}</div>}
                        {message && <div className="success-banner">✅ {message}</div>}

                        <form className="form-grid" onSubmit={handleRegister}>
                            {/* Full name */}
                            <div className="input-group">
                                <label htmlFor="name">Full name</label>
                                <div className="input-icon-wrapper">
                                    <span className="input-icon" aria-hidden="true">👤</span>
                                    <input
                                        id="name"
                                        type="text"
                                        value={name}
                                        onChange={(e) => setName(e.target.value)}
                                        placeholder="Enter your full name"
                                        required
                                    />
                                </div>
                            </div>

                            {/* Email */}
                            <div className="input-group">
                                <label htmlFor="register-email">Email address</label>
                                <div className="input-icon-wrapper">
                                    <span className="input-icon" aria-hidden="true">📧</span>
                                    <input
                                        id="register-email"
                                        type="email"
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        placeholder="you@example.com"
                                        required
                                    />
                                </div>
                            </div>

                            {/* Password with show/hide */}
                            <div className="input-group">
                                <label htmlFor="register-password">Password</label>
                                <div className="password-field">
                                    <div className="input-icon-wrapper" style={{ flex: 1 }}>
                                        <span className="input-icon" aria-hidden="true">🔒</span>
                                        <input
                                            id="register-password"
                                            type={showPassword ? "text" : "password"}
                                            value={password}
                                            onChange={(e) => setPassword(e.target.value)}
                                            placeholder="Minimum 6 characters"
                                            minLength="6"
                                            required
                                            style={{ paddingRight: "80px" }}
                                        />
                                    </div>
                                    <button
                                        type="button"
                                        className="password-toggle"
                                        onClick={() => setShowPassword((prev) => !prev)}
                                        aria-label={showPassword ? "Hide password" : "Show password"}
                                    >
                                        {showPassword ? "🙈 Hide" : "👁 Show"}
                                    </button>
                                </div>
                            </div>

                            {/* Role selector — styled chip toggles */}
                            <div className="input-group">
                                <label>Account type</label>
                                <div className="role-selector" role="radiogroup" aria-label="Select account type">
                                    <label className="role-chip-label">
                                        <input
                                            type="radio"
                                            name="role"
                                            value="student"
                                            checked={role === "student"}
                                            onChange={() => setRole("student")}
                                        />
                                        <span className="role-chip-btn">
                                            🎓 Student
                                        </span>
                                    </label>
                                    <label className="role-chip-label">
                                        <input
                                            type="radio"
                                            name="role"
                                            value="admin"
                                            checked={role === "admin"}
                                            onChange={() => setRole("admin")}
                                        />
                                        <span className="role-chip-btn">
                                            🛡️ Admin
                                        </span>
                                    </label>
                                </div>
                            </div>

                            <div className="form-actions">
                                <button type="submit" className="btn-primary" disabled={loading}>
                                    {loading ? "Creating account…" : "Create account"}
                                </button>
                            </div>
                        </form>

                        <div className="auth-footer">
                            <span>Already have an account?</span>
                            <button type="button" onClick={() => navigate("/login")}>Sign in</button>
                        </div>
                    </div>
                </section>
            </div>
        </div>
    );
}

export default Register;
