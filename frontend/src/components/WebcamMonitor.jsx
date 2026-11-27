import { useEffect, useRef } from "react";

function WebcamMonitor({
    mediaStream,
    cameraReady,
    cameraError,
    violationCount = 0,
    maxViolations = 3,
    isFullscreen = false,
    audioLevel = 0,
    isAudioActive = false,
    faceStatus = "verified", // 'verified', 'no_face', 'multiple_faces'
    detectedFaceCount = 1,
    snapshotsCount = 0,
    onRetryCamera = null,
    onVideoRef = null
}) {
    const videoRef = useRef(null);

    useEffect(() => {
        if (videoRef.current && mediaStream) {
            videoRef.current.srcObject = mediaStream;
            if (onVideoRef) {
                onVideoRef(videoRef.current);
            }
        }
    }, [mediaStream, onVideoRef]);

    const remainingStrikes = Math.max(0, maxViolations - violationCount);
    const integrityClass =
        violationCount === 0
            ? "integrity-clean"
            : violationCount >= maxViolations
            ? "integrity-danger"
            : "integrity-warning";

    return (
        <div className={`proctor-feed-card ${integrityClass}`}>
            <div className="proctor-feed-header">
                <div className="proctor-badge">
                    <span className={`live-pulse-dot ${cameraReady ? "pulse" : "offline"}`} />
                    <span>{cameraReady ? "Live Proctoring" : "Proctor Inactive"}</span>
                </div>
                <span className={`screen-pill ${isFullscreen ? "secure" : "alert"}`}>
                    {isFullscreen ? "Fullscreen locked" : "Windowed"}
                </span>
            </div>

            <div className="proctor-video-frame">
                {cameraReady && mediaStream ? (
                    <>
                        <video
                            ref={videoRef}
                            autoPlay
                            playsInline
                            muted
                            className="proctor-video-player"
                        />

                        {/* Visual Face Framing Reticle */}
                        <div className="face-target-reticle" />

                        {/* Real-time AI Face Presence Chip */}
                        <div className="face-indicator-pill">
                            {faceStatus === "verified" && (
                                <span className="face-chip secure">
                                    🟢 Face Verified ({detectedFaceCount})
                                </span>
                            )}
                            {faceStatus === "no_face" && (
                                <span className="face-chip alert">
                                    ⚠️ No Face Detected
                                </span>
                            )}
                            {faceStatus === "multiple_faces" && (
                                <span className="face-chip danger">
                                    ⛔ Multiple Faces ({detectedFaceCount})
                                </span>
                            )}
                        </div>
                    </>
                ) : (
                    <div className="proctor-placeholder">
                        {cameraError ? (
                            <div className="proctor-placeholder-error">
                                <span className="warning-symbol">⚠️</span>
                                <p>{cameraError}</p>
                                {onRetryCamera && (
                                    <button
                                        type="button"
                                        className="btn-retry"
                                        onClick={onRetryCamera}
                                    >
                                        Enable Webcam
                                    </button>
                                )}
                            </div>
                        ) : (
                            <div className="proctor-placeholder-waiting">
                                <div className="cam-spinner" />
                                <p>Connecting webcam stream...</p>
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* AI Audio & Mic Noise Monitor */}
            <div className="proctor-audio-monitor">
                <div className="audio-monitor-header">
                    <span className="audio-label">
                        {isAudioActive ? "🎙️ Audio Level" : "🔇 Mic Off"}
                    </span>
                    <span className="audio-val">{isAudioActive ? `${audioLevel}%` : "Inactive"}</span>
                </div>
                <div className="audio-meter-bar">
                    <div
                        className={`audio-meter-fill ${
                            audioLevel > 50 ? "high" : audioLevel > 25 ? "medium" : "normal"
                        }`}
                        style={{ width: `${Math.min(100, isAudioActive ? audioLevel * 1.5 : 0)}%` }}
                    />
                </div>
            </div>

            <div className="proctor-feed-footer">
                <div className="proctor-stat-row">
                    <span className="stat-label">Security Strikes</span>
                    <span className={`strike-counter ${violationCount > 0 ? "has-strikes" : ""}`}>
                        {violationCount} / {maxViolations}
                    </span>
                </div>
                <div className="proctor-stat-row">
                    <span className="stat-label">Snapshots Logged</span>
                    <span className="stat-value">📸 {snapshotsCount} captured</span>
                </div>
                <div className="proctor-stat-row">
                    <span className="stat-label">Allowed Strikes Left</span>
                    <span className="stat-value">{remainingStrikes} strike(s)</span>
                </div>
                <div className="strike-meter-bar">
                    <div
                        className="strike-meter-fill"
                        style={{
                            width: `${Math.min(100, (violationCount / maxViolations) * 100)}%`
                        }}
                    />
                </div>
            </div>
        </div>
    );
}

export default WebcamMonitor;
