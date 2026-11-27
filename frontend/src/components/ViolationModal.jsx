function ViolationModal({
    isOpen,
    violation,
    violationCount,
    maxViolations,
    isTerminated,
    onAcknowledge,
    onTerminateConfirmed
}) {
    if (!isOpen) return null;

    const remaining = Math.max(0, maxViolations - violationCount);
    const isFinalStrike = isTerminated || violationCount >= maxViolations;

    return (
        <div className="proctor-modal-overlay" role="dialog" aria-modal="true">
            <div className={`proctor-modal-box ${isFinalStrike ? "terminated" : "warning"}`}>
                <div className="proctor-modal-icon">
                    {isFinalStrike ? "⛔" : "⚠️"}
                </div>

                <div className="proctor-modal-content">
                    <span className="proctor-modal-tag">
                        {isFinalStrike
                            ? "EXAMINATION TERMINATED"
                            : `SECURITY WARNING • STRIKE ${violationCount} OF ${maxViolations}`}
                    </span>

                    <h2 className="proctor-modal-title">
                        {isFinalStrike
                            ? "Maximum Violations Exceeded"
                            : "Proctoring Integrity Violation"}
                    </h2>

                    <p className="proctor-modal-message">
                        {violation?.message || "A proctoring integrity policy violation has occurred."}
                    </p>

                    {!isFinalStrike ? (
                        <div className="proctor-warning-notice">
                            <p>
                                <strong>Warning:</strong> You have <strong>{remaining}</strong> strike(s) left.
                                Navigating away from this tab, exiting fullscreen, or attempting copy/paste
                                will result in immediate disqualification and auto-submission of your exam.
                            </p>
                        </div>
                    ) : (
                        <div className="proctor-terminated-notice">
                            <p>
                                You have reached the limit of allowed security violations ({maxViolations} strikes).
                                Your exam attempt has been locked and automatically submitted for review.
                            </p>
                        </div>
                    )}

                    <div className="proctor-modal-actions">
                        {!isFinalStrike ? (
                            <button
                                type="button"
                                className="btn-primary btn-modal-primary"
                                onClick={onAcknowledge}
                            >
                                Re-enter Fullscreen & Resume Exam
                            </button>
                        ) : (
                            <button
                                type="button"
                                className="btn-primary btn-modal-danger"
                                onClick={onTerminateConfirmed}
                            >
                                View Final Submission Summary
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}

export default ViolationModal;
