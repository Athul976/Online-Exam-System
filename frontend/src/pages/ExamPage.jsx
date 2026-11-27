import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import WebcamMonitor from "../components/WebcamMonitor";
import ViolationModal from "../components/ViolationModal";
import { useProctoring } from "../hooks/useProctoring";
import api from "../services/api";

const examLibrary = {
    1: {
        id: 1,
        title: "JavaScript Fundamentals",
        duration: 30,
        description: "Quick assessment covering syntax, functions, and logic flow.",
        questions: [
            {
                id: 1,
                question: "Which keyword is used to declare a block-scoped variable?",
                options: ["var", "let", "function", "const"],
                answer: "let"
            },
            {
                id: 2,
                question: "What does JSON.stringify() do?",
                options: [
                    "Converts a JavaScript object into a JSON string",
                    "Parses JSON into an object",
                    "Creates a new HTML element",
                    "Runs code asynchronously"
                ],
                answer: "Converts a JavaScript object into a JSON string"
            },
            {
                id: 3,
                question: "Which array method creates a new array with filtered items?",
                options: ["map()", "filter()", "forEach()", "sort()"],
                answer: "filter()"
            },
            {
                id: 4,
                question: "Which statement stops a loop immediately?",
                options: ["return", "break", "continue", "switch"],
                answer: "break"
            }
        ]
    },
    2: {
        id: 2,
        title: "Database Basics",
        duration: 25,
        description: "Covers tables, joins, and query structure.",
        questions: [
            {
                id: 1,
                question: "Which SQL clause filters rows?",
                options: ["ORDER BY", "WHERE", "GROUP BY", "HAVING"],
                answer: "WHERE"
            },
            {
                id: 2,
                question: "What is a primary key used for?",
                options: [
                    "To add styling to a table",
                    "To uniquely identify each record",
                    "To sort alphabetically",
                    "To create a backup"
                ],
                answer: "To uniquely identify each record"
            },
            {
                id: 3,
                question: "Which join returns matching rows from both tables?",
                options: ["LEFT JOIN", "INNER JOIN", "FULL JOIN", "CROSS JOIN"],
                answer: "INNER JOIN"
            },
            {
                id: 4,
                question: "Which command creates a database table?",
                options: ["CREATE TABLE", "INSERT INTO", "UPDATE", "DELETE"],
                answer: "CREATE TABLE"
            }
        ]
    }
};

function ExamPage() {
    const navigate = useNavigate();
    const { examId } = useParams();

    // Dynamic backend exam state (with fallback to examLibrary)
    const [dynamicExam, setDynamicExam] = useState(null);
    const [attemptId, setAttemptId] = useState(() => localStorage.getItem(`attempt_${examId}`) || null);
    const [serverResult, setServerResult] = useState(null);

    const exam = dynamicExam || examLibrary[examId] || examLibrary[1];

    const [isExamActive, setIsExamActive] = useState(false);
    const [timeLeft, setTimeLeft] = useState(exam.duration * 60);
    const [currentIndex, setCurrentIndex] = useState(0);
    const [answers, setAnswers] = useState({});
    const [submitted, setSubmitted] = useState(false);
    const [submissionType, setSubmissionType] = useState("manual"); // 'manual', 'timeout', 'disqualified'

    const previewVideoRef = useRef(null);

    // ----------------------------------------------------
    // FETCH DYNAMIC EXAM & QUESTIONS FROM BACKEND
    // ----------------------------------------------------
    useEffect(() => {
        let isMounted = true;

        const loadExamDetails = async () => {
            try {
                const res = await api.get(`/exam/${examId}`);
                if (isMounted && res.data && res.data.exam && res.data.questions?.length > 0) {
                    const mappedQuestions = res.data.questions.map((q) => ({
                        id: q.id,
                        question: q.question_text,
                        options: [q.option_a, q.option_b, q.option_c, q.option_d].filter(Boolean),
                        answer: q.correct_answer || ""
                    }));

                    const loaded = {
                        id: res.data.exam.id,
                        title: res.data.exam.title,
                        duration: Number(res.data.exam.duration) || 30,
                        description: res.data.exam.description || "Official proctored examination.",
                        questions: mappedQuestions
                    };

                    setDynamicExam(loaded);
                    setTimeLeft(loaded.duration * 60);
                }
            } catch {
                // Keep default fallback
            }
        };

        loadExamDetails();

        return () => {
            isMounted = false;
        };
    }, [examId]);

    // ----------------------------------------------------
    // FINAL SUBMISSION (OFFICIAL GRADE & STATUS LOCK)
    // ----------------------------------------------------
    const handleFinalSubmission = useCallback(async (type = "manual") => {
        setSubmissionType(type);
        setSubmitted(true);
        if (document.fullscreenElement && document.exitFullscreen) {
            document.exitFullscreen().catch(() => {});
        }

        const activeAttemptId = attemptId || localStorage.getItem(`attempt_${exam.id}`);
        if (activeAttemptId) {
            try {
                const submitRes = await api.post(`/exam/attempt/${activeAttemptId}/submit`);
                if (submitRes.data) {
                    setServerResult(submitRes.data);
                }
            } catch {
                // Keep local evaluation
            }
        }
    }, [attemptId, exam.id]);

    // Initialize proctoring hook
    const {
        mediaStream,
        cameraReady,
        cameraError,
        audioLevel,
        isAudioActive,
        faceStatus,
        detectedFaceCount,
        snapshots,
        violations,
        violationCount,
        maxViolations,
        activeViolation,
        showWarningModal,
        isTerminated,
        isFullscreen,
        startCamera,
        stopCamera,
        requestFullscreen,
        exitFullscreen,
        dismissWarning,
        bindVideoElement
    } = useProctoring({
        maxViolations: 3,
        isActive: isExamActive && !submitted,
        onViolation: (record) => {
            const activeAttemptId = attemptId || localStorage.getItem(`attempt_${exam.id}`);
            if (activeAttemptId) {
                api.post(`/exam/attempt/${activeAttemptId}/violation`, {
                    type: record.type,
                    message: record.message,
                    strike: record.strike
                }).catch(() => {});
            }
        },
        onTerminate: () => {
            handleFinalSubmission("disqualified");
        }
    });

    // Auto-start webcam preview for pre-exam verification
    useEffect(() => {
        if (!isExamActive && !submitted) {
            startCamera();
        }
    }, [isExamActive, submitted, startCamera]);

    // Attach stream to preview video
    useEffect(() => {
        if (previewVideoRef.current && mediaStream) {
            previewVideoRef.current.srcObject = mediaStream;
        }
    }, [mediaStream, isExamActive]);

    // Timer countdown (only runs when exam is active)
    useEffect(() => {
        if (!isExamActive || submitted) return;

        const interval = setInterval(() => {
            setTimeLeft((prev) => {
                if (prev <= 1) {
                    clearInterval(interval);
                    handleFinalSubmission("timeout");
                    return 0;
                }
                return prev - 1;
            });
        }, 1000);

        return () => clearInterval(interval);
    }, [isExamActive, submitted, handleFinalSubmission]);

    // Cleanup camera when exam completes
    useEffect(() => {
        if (submitted) {
            stopCamera();
            exitFullscreen();
        }
    }, [submitted, stopCamera, exitFullscreen]);

    const progress = useMemo(() => {
        const answered = Object.keys(answers).length;
        return ((answered / exam.questions.length) * 100).toFixed(0);
    }, [answers, exam.questions.length]);

    const currentQuestion = exam.questions[currentIndex] || exam.questions[0];
    const selectedAnswer = currentQuestion ? answers[currentQuestion.id] : undefined;

    const formatTime = (seconds) => {
        const mins = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return `${mins}:${secs.toString().padStart(2, "0")}`;
    };

    // ----------------------------------------------------
    // REAL-TIME ANSWER SELECTION & DISPATCH
    // ----------------------------------------------------
    const handleAnswerSelect = (option) => {
        if (submitted || isTerminated || !currentQuestion) return;

        setAnswers((prev) => ({
            ...prev,
            [currentQuestion.id]: option
        }));

        // Persist answer to backend
        const activeAttemptId = attemptId || localStorage.getItem(`attempt_${exam.id}`);
        if (activeAttemptId) {
            api.post(`/exam/attempt/${activeAttemptId}/answer`, {
                question_id: currentQuestion.id,
                answer: option
            }).catch(() => {});
        }
    };

    // ----------------------------------------------------
    // START EXAM (CREATE OR RESUME BACKEND ATTEMPT)
    // ----------------------------------------------------
    const handleBeginExam = async () => {
        if (!cameraReady) {
            await startCamera();
        }
        await requestFullscreen();

        // Call backend /api/exam/:id/start
        try {
            const startRes = await api.post(`/exam/${exam.id}/start`);
            if (startRes.data?.attempt?.id) {
                const newAttemptId = startRes.data.attempt.id;
                setAttemptId(newAttemptId);
                localStorage.setItem(`attempt_${exam.id}`, newAttemptId);

                // Resume timer if previously in progress
                if (startRes.data.attempt.started_at) {
                    const elapsed = Math.floor(
                        (Date.now() - new Date(startRes.data.attempt.started_at).getTime()) / 1000
                    );
                    const totalSec = exam.duration * 60;
                    const remaining = Math.max(0, totalSec - elapsed);
                    if (remaining > 0 && remaining < totalSec) {
                        setTimeLeft(remaining);
                    }
                }
            }
        } catch {
            // Continues with local/mock mode if backend attempt is unavailable
        }

        setIsExamActive(true);
    };

    const handleTerminateConfirmed = () => {
        handleFinalSubmission("disqualified");
        dismissWarning();
    };

    // Score evaluation: prefers official serverResult if available
    const score = useMemo(() => {
        if (serverResult && serverResult.score !== undefined) {
            return Number(serverResult.score);
        }
        return exam.questions.reduce((total, question) => {
            if (answers[question.id] === question.answer) return total + 1;
            return total;
        }, 0);
    }, [serverResult, exam.questions, answers]);

    // ========================================================
    // 1. PRE-EXAM PROCTORING VERIFICATION SCREEN
    // ========================================================
    if (!isExamActive && !submitted) {
        return (
            <div className="dashboard-page exam-page-shell">
                <header className="topbar exam-header">
                    <div>
                        <span className="eyebrow">Security Check</span>
                        <h1>Proctored Exam Verification</h1>
                    </div>
                    <div className="topbar-actions">
                        <button
                            type="button"
                            className="btn-secondary"
                            onClick={() => {
                                stopCamera();
                                navigate("/student");
                            }}
                        >
                            Back to Dashboard
                        </button>
                    </div>
                </header>

                <div className="pre-exam-container">
                    <div className="pre-exam-card">
                        <span className="exam-tag">Security Protocol</span>
                        <h2>{exam.title}</h2>
                        <p className="hero-copy-sub">
                            This assessment is monitored by an automated proctoring system.
                            Please review the security requirements and verify your webcam feed below.
                        </p>

                        <div className="proctor-setup-grid">
                            <div className="proctor-rules-list">
                                <div className="rule-item">
                                    <span className="rule-icon">📷</span>
                                    <div>
                                        <strong>Webcam Stream Active</strong>
                                        <p>Your camera must remain enabled with your face clearly visible throughout the exam.</p>
                                    </div>
                                </div>

                                <div className="rule-item">
                                    <span className="rule-icon">👤</span>
                                    <div>
                                        <strong>Automated Face Presence Detection</strong>
                                        <p>Continuous AI monitoring verifies only a single candidate is present in the frame.</p>
                                    </div>
                                </div>

                                <div className="rule-item">
                                    <span className="rule-icon">🎙️</span>
                                    <div>
                                        <strong>Microphone & Audio Noise Monitor</strong>
                                        <p>Speaking, prompting, or loud background sounds are automatically flagged.</p>
                                    </div>
                                </div>

                                <div className="rule-item">
                                    <span className="rule-icon">🖥️</span>
                                    <div>
                                        <strong>Fullscreen Enforcement</strong>
                                        <p>The exam runs strictly in fullscreen mode. Exiting fullscreen logs a security violation.</p>
                                    </div>
                                </div>

                                <div className="rule-item">
                                    <span className="rule-icon">🚫</span>
                                    <div>
                                        <strong>No Tab Switching or Minimizing</strong>
                                        <p>Switching windows, tabs, or desktop applications will immediately trigger a strike.</p>
                                    </div>
                                </div>

                                <div className="rule-item">
                                    <span className="rule-icon">🔒</span>
                                    <div>
                                        <strong>Clipboard & Shortcuts Locked</strong>
                                        <p>Copy, cut, paste, right-click, and inspection shortcuts (F12, Ctrl+Shift+I) are disabled.</p>
                                    </div>
                                </div>

                                <div className="rule-item">
                                    <span className="rule-icon">⚠️</span>
                                    <div>
                                        <strong>3 Strikes Termination Policy</strong>
                                        <p>Reaching 3 security strikes will automatically disqualify and submit your assessment.</p>
                                    </div>
                                </div>
                            </div>

                            <div className="camera-preview-box">
                                {cameraReady && mediaStream ? (
                                    <>
                                        <span className="camera-status-pill">Webcam Ready</span>
                                        <video
                                            ref={previewVideoRef}
                                            autoPlay
                                            playsInline
                                            muted
                                        />
                                    </>
                                ) : (
                                    <div className="camera-preview-placeholder">
                                        <div className="cam-spinner" />
                                        <p>{cameraError || "Initializing camera stream..."}</p>
                                        {cameraError && (
                                            <button
                                                type="button"
                                                className="btn-retry"
                                                onClick={startCamera}
                                            >
                                                Allow Camera Access
                                            </button>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className="exam-actions centered-actions">
                            <button
                                type="button"
                                className="btn-primary"
                                style={{ padding: "16px 36px", fontSize: "1.05rem" }}
                                onClick={handleBeginExam}
                            >
                                Enter Fullscreen & Begin Proctored Exam
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    // ========================================================
    // 2. ACTIVE PROCTORED EXAMINATION VIEW
    // ========================================================
    return (
        <div className="dashboard-page exam-page-shell unselectable">
            {/* Modal Warning on Proctoring Violation */}
            <ViolationModal
                isOpen={showWarningModal}
                violation={activeViolation}
                violationCount={violationCount}
                maxViolations={maxViolations}
                isTerminated={isTerminated}
                onAcknowledge={dismissWarning}
                onTerminateConfirmed={handleTerminateConfirmed}
            />

            <header className="topbar exam-header">
                <div>
                    <span className="eyebrow">Assessment • Monitored Session</span>
                    <h1>{exam.title}</h1>
                </div>

                <div className="topbar-actions">
                    <span
                        className={`screen-pill ${
                            violationCount === 0
                                ? "secure"
                                : violationCount >= maxViolations
                                ? "alert"
                                : "alert"
                        }`}
                    >
                        {violationCount === 0
                            ? "🟢 Proctoring Active • Secure"
                            : `⚠️ ${violationCount}/${maxViolations} Strikes`}
                    </span>
                    <span className="profile-chip">{formatTime(timeLeft)}</span>
                    <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => {
                            if (window.confirm("Leaving will submit your current exam progress. Continue?")) {
                                handleFinalSubmission("manual");
                            }
                        }}
                    >
                        Exit
                    </button>
                </div>
            </header>

            {!submitted ? (
                <div className="exam-layout">
                    <aside className="side-panel">
                        {/* Live Webcam & Security Strike Monitor */}
                        <WebcamMonitor
                            mediaStream={mediaStream}
                            cameraReady={cameraReady}
                            cameraError={cameraError}
                            violationCount={violationCount}
                            maxViolations={maxViolations}
                            isFullscreen={isFullscreen}
                            audioLevel={audioLevel}
                            isAudioActive={isAudioActive}
                            faceStatus={faceStatus}
                            detectedFaceCount={detectedFaceCount}
                            snapshotsCount={snapshots.length}
                            onRetryCamera={startCamera}
                            onVideoRef={bindVideoElement}
                        />

                        <div className="panel">
                            <div className="panel-header">
                                <h2>Question navigator</h2>
                            </div>

                            <div className="question-grid">
                                {exam.questions.map((question, index) => (
                                    <button
                                        type="button"
                                        key={question.id}
                                        className={`question-pill ${index === currentIndex ? "active" : ""} ${answers[question.id] ? "answered" : ""}`}
                                        onClick={() => setCurrentIndex(index)}
                                    >
                                        {index + 1}
                                    </button>
                                ))}
                            </div>

                            <div className="progress-wrap">
                                <div className="progress-label">
                                    <span>Progress</span>
                                    <strong>{progress}%</strong>
                                </div>
                                <div className="progress-bar">
                                    <span style={{ width: `${progress}%` }} />
                                </div>
                            </div>
                        </div>
                    </aside>

                    <main className="main-panel">
                        <div className="panel question-panel">
                            <div className="panel-header question-header">
                                <span className="exam-tag">
                                    Question {currentIndex + 1} of {exam.questions.length}
                                </span>
                                <span className="status-pill pending">{exam.duration} mins</span>
                            </div>

                            <h2 className="question-text">{currentQuestion?.question}</h2>

                            <div className="options-list">
                                {currentQuestion?.options?.map((option) => (
                                    <button
                                        type="button"
                                        key={option}
                                        className={`option-button ${selectedAnswer === option ? "selected" : ""}`}
                                        onClick={() => handleAnswerSelect(option)}
                                    >
                                        <span className="option-mark">
                                            {String.fromCharCode(65 + currentQuestion.options.indexOf(option))}
                                        </span>
                                        <span>{option}</span>
                                    </button>
                                ))}
                            </div>

                            <div className="exam-actions">
                                <button
                                    type="button"
                                    className="btn-ghost"
                                    disabled={currentIndex === 0}
                                    onClick={() => setCurrentIndex((prev) => prev - 1)}
                                >
                                    Previous
                                </button>

                                {currentIndex < exam.questions.length - 1 ? (
                                    <button
                                        type="button"
                                        className="btn-primary"
                                        onClick={() => setCurrentIndex((prev) => prev + 1)}
                                    >
                                        Next question
                                    </button>
                                ) : (
                                    <button
                                        type="button"
                                        className="btn-primary"
                                        onClick={() => handleFinalSubmission("manual")}
                                    >
                                        Submit exam
                                    </button>
                                )}
                            </div>
                        </div>
                    </main>
                </div>
            ) : (
                /* ========================================================
                   3. POST-EXAM RESULTS & PROCTORING INTEGRITY AUDIT
                   ======================================================== */
                <div className="panel submit-card">
                    <span className="section-label">
                        {submissionType === "disqualified" ? "Exam Terminated" : "Exam Complete"}
                    </span>
                    <h2>
                        {submissionType === "disqualified"
                            ? "Terminated Due to Security Violations"
                            : "Results summary"}
                    </h2>

                    {submissionType === "disqualified" && (
                        <div className="proctor-terminated-notice">
                            <p>
                                <strong>Disqualified:</strong> This exam was forcefully terminated because the
                                maximum number of proctoring violations ({maxViolations} strikes) was exceeded.
                            </p>
                        </div>
                    )}

                    <div className="result-grid">
                        <div className="summary-card">
                            <div className="label">Score</div>
                            <div className="value">{score}/{exam.questions.length}</div>
                            <div className="trend">{Math.round((score / exam.questions.length) * 100)}% accuracy</div>
                        </div>
                        <div className="summary-card">
                            <div className="label">Time left</div>
                            <div className="value">{formatTime(timeLeft)}</div>
                            <div className="trend">
                                {submissionType === "disqualified"
                                    ? "Terminated by Proctor"
                                    : submissionType === "timeout"
                                    ? "Auto-submitted on time expiry"
                                    : "Submitted by candidate"}
                            </div>
                        </div>
                        <div className="summary-card">
                            <div className="label">Proctoring Integrity</div>
                            <div className={`value ${violationCount > 0 ? "trend-down" : ""}`}>
                                {violationCount === 0 ? "Clean (100%)" : `${violationCount} Violation(s)`}
                            </div>
                            <div className="trend">
                                {violationCount === 0
                                    ? "No suspicious events detected"
                                    : violationCount >= maxViolations
                                    ? "Policy limit exceeded - Disqualified"
                                    : "Flagged for manual proctor review"}
                            </div>
                        </div>
                        <div className="summary-card">
                            <div className="label">Session Status</div>
                            <div className="value">
                                {submissionType === "disqualified" ? "Disqualified" : "Completed"}
                            </div>
                            <div className="trend">Webcam stream & audit logs recorded</div>
                        </div>
                    </div>

                    {violations.length > 0 && (
                        <div style={{ marginTop: "24px", textAlign: "left" }}>
                            <h3>Security Incident Audit Log</h3>
                            <div className="audit-timeline">
                                {violations.map((v) => (
                                    <div key={v.id} className="audit-entry">
                                        <span>Strike {v.strike}: {v.message}</span>
                                        <span className="time">{v.timestamp}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {snapshots.length > 0 && (
                        <div style={{ marginTop: "24px", textAlign: "left" }}>
                            <h3>Proctoring Photographic Evidence ({snapshots.length} captured)</h3>
                            <div className="snapshot-gallery-grid">
                                {snapshots.map((s) => (
                                    <div key={s.id} className="snapshot-card">
                                        <img src={s.dataUrl} alt={s.reason} className="snapshot-img" />
                                        <div className="snapshot-info">
                                            <span>{s.reason.replace("_", " ")}</span>
                                            <span>{s.timestamp}</span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    <div className="exam-actions centered-actions">
                        <button
                            type="button"
                            className="btn-primary"
                            onClick={() => {
                                localStorage.removeItem(`attempt_${exam.id}`);
                                navigate("/student");
                            }}
                        >
                            Return to dashboard
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}

export default ExamPage;
