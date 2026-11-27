import { useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../services/api";

function Login() {
    const navigate = useNavigate();

    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);

    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);

    const handleLogin = async (e) => {
        e.preventDefault();

        setError("");
        setLoading(true);

        try {
            const response = await api.post("/auth/login", {
                email,
                password
            });

            const { token, user } = response.data;

            localStorage.setItem("token", token);
            localStorage.setItem("user", JSON.stringify(user));

            if (user.role === "admin") {
                navigate("/admin");
            } else {
                navigate("/student");
            }
        } catch (error) {
            setError(error.response?.data?.message || "Login failed");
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
                        <h1>Smarter assessments, seamless performance.</h1>
                        <p>
                            Manage exams, track learner progress, and deliver a polished
                            online testing experience from a single place.
                        </p>
                    </div>

                    <div className="feature-list">
                        <div className="feature-item">
                            <div className="icon">✓</div>
                            <span>Secure exam access and instant session tracking</span>
                        </div>
                        <div className="feature-item">
                            <div className="icon">⚡</div>
                            <span>Fast results and cleaner administration workflows</span>
                        </div>
                        <div className="feature-item">
                            <div className="icon">📈</div>
                            <span>Performance insights for students and staff</span>
                        </div>
                    </div>
                </section>

                <section className="auth-form-panel">
                    <div className="auth-card">
                        <span className="section-label">Welcome back</span>
                        <h2>Sign in</h2>

                        {error && <div className="error-banner">⚠️ {error}</div>}

                        <form className="form-grid" onSubmit={handleLogin}>
                            {/* Email field with icon */}
                            <div className="input-group">
                                <label htmlFor="email">Email address</label>
                                <div className="input-icon-wrapper">
                                    <span className="input-icon" aria-hidden="true">📧</span>
                                    <input
                                        id="email"
                                        type="email"
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        placeholder="you@example.com"
                                        required
                                    />
                                </div>
                            </div>

                            {/* Password field with icon + show/hide toggle */}
                            <div className="input-group">
                                <label htmlFor="password">Password</label>
                                <div className="password-field">
                                    <div className="input-icon-wrapper" style={{ flex: 1 }}>
                                        <span className="input-icon" aria-hidden="true">🔒</span>
                                        <input
                                            id="password"
                                            type={showPassword ? "text" : "password"}
                                            value={password}
                                            onChange={(e) => setPassword(e.target.value)}
                                            placeholder="Enter your password"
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

                            <div className="form-actions">
                                <button type="submit" className="btn-primary" disabled={loading}>
                                    {loading ? "Logging in…" : "Login to dashboard"}
                                </button>
                            </div>
                        </form>

                        <div className="auth-footer">
                            <span>New here?</span>
                            <button type="button" onClick={() => navigate("/register")}>Create account</button>
                        </div>
                    </div>
                </section>
            </div>
        </div>
    );
}

export default Login;
