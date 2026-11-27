import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Advanced Proctoring & AI Monitoring Hook:
 * - Webcam & Microphone stream management
 * - Real-time Voice / Audio noise level analyzer (Web Audio API)
 * - Automated Face Detection (1 face vs 0 faces vs multiple faces)
 * - Automated Periodic & Violation Snapshot capture (Canvas API)
 * - Fullscreen enforcement & exit detection
 * - Tab-switch & window blur detection
 * - Clipboard & DevTools prevention
 * - Multi-strike violation system with auto-termination
 */
export function useProctoring({
    maxViolations = 3,
    isActive = false,
    onViolation = null,
    onTerminate = null,
    onSnapshot = null
} = {}) {
    const [mediaStream, setMediaStream] = useState(null);
    const [cameraReady, setCameraReady] = useState(false);
    const [cameraError, setCameraError] = useState("");

    // Audio & Face Monitoring State
    const [audioLevel, setAudioLevel] = useState(0); // 0 - 100
    const [isAudioActive, setIsAudioActive] = useState(false);
    const [faceStatus, setFaceStatus] = useState("verified"); // 'verified', 'no_face', 'multiple_faces'
    const [detectedFaceCount, setDetectedFaceCount] = useState(1);
    const [snapshots, setSnapshots] = useState([]);

    // Security & Violation States
    const [violations, setViolations] = useState([]);
    const [violationCount, setViolationCount] = useState(0);
    const [activeViolation, setActiveViolation] = useState(null);
    const [showWarningModal, setShowWarningModal] = useState(false);
    const [isTerminated, setIsTerminated] = useState(false);
    const [isFullscreen, setIsFullscreen] = useState(false);

    // Refs
    const streamRef = useRef(null);
    const videoElementRef = useRef(null);
    const audioContextRef = useRef(null);
    const audioAnalyserRef = useRef(null);
    const audioAnimFrameRef = useRef(null);
    const highAudioStartTimeRef = useRef(0);

    const lastViolationTimeRef = useRef(0);
    const violationCountRef = useRef(0);
    const isTerminatedRef = useRef(false);
    const consecutiveNoFaceRef = useRef(0);
    const consecutiveMultiFaceRef = useRef(0);

    useEffect(() => {
        violationCountRef.current = violationCount;
    }, [violationCount]);

    useEffect(() => {
        isTerminatedRef.current = isTerminated;
    }, [isTerminated]);

    // ----------------------------------------------------
    // 1. SNAPSHOT CAPTURE ENGINE
    // ----------------------------------------------------
    const takeSnapshot = useCallback(
        (reason = "manual") => {
            const video = videoElementRef.current;
            if (!video || video.videoWidth === 0 || video.readyState < 2) {
                return null;
            }

            try {
                const canvas = document.createElement("canvas");
                canvas.width = 320;
                canvas.height = 240;
                const ctx = canvas.getContext("2d");

                // Draw video frame
                ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
                const dataUrl = canvas.toDataURL("image/jpeg", 0.65);

                const snapshot = {
                    id: Date.now(),
                    dataUrl,
                    reason,
                    timestamp: new Date().toLocaleTimeString()
                };

                setSnapshots((prev) => [snapshot, ...prev.slice(0, 19)]); // Store last 20 snapshots

                if (onSnapshot) {
                    onSnapshot(snapshot);
                }

                return snapshot;
            } catch (err) {
                console.warn("Snapshot capture failed:", err);
                return null;
            }
        },
        [onSnapshot]
    );

    // ----------------------------------------------------
    // 2. RECORD VIOLATION & STRIKE LOGIC
    // ----------------------------------------------------
    const recordViolation = useCallback(
        (type, message) => {
            if (!isActive || isTerminatedRef.current) return;

            const now = Date.now();
            // Debounce violations within 1.5s
            if (now - lastViolationTimeRef.current < 1500) {
                return;
            }
            lastViolationTimeRef.current = now;

            // Automatically capture photo evidence of the candidate committing the violation
            const evidenceSnapshot = takeSnapshot(type);

            const nextCount = violationCountRef.current + 1;
            const violationRecord = {
                id: now,
                type,
                message,
                strike: nextCount,
                timestamp: new Date().toLocaleTimeString(),
                snapshot: evidenceSnapshot ? evidenceSnapshot.dataUrl : null
            };

            setViolations((prev) => [violationRecord, ...prev]);
            setViolationCount(nextCount);
            setActiveViolation(violationRecord);
            setShowWarningModal(true);

            if (onViolation) {
                onViolation(violationRecord);
            }

            // Check if violation limit exceeded
            if (nextCount >= maxViolations) {
                setIsTerminated(true);
                isTerminatedRef.current = true;
                if (onTerminate) {
                    onTerminate(violationRecord);
                }
            }
        },
        [isActive, maxViolations, onViolation, onTerminate, takeSnapshot]
    );

    // ----------------------------------------------------
    // 3. WEBCAM & MICROPHONE INITIALIZATION
    // ----------------------------------------------------
    const startCamera = useCallback(async () => {
        try {
            setCameraError("");
            if (streamRef.current) {
                streamRef.current.getTracks().forEach((track) => track.stop());
            }

            let stream;
            let audioGranted = false;

            // Request video and microphone
            try {
                stream = await navigator.mediaDevices.getUserMedia({
                    video: {
                        width: { ideal: 640 },
                        height: { ideal: 480 },
                        facingMode: "user"
                    },
                    audio: true
                });
                audioGranted = true;
            } catch {
                // If microphone is blocked or not available, fallback to video-only
                stream = await navigator.mediaDevices.getUserMedia({
                    video: {
                        width: { ideal: 640 },
                        height: { ideal: 480 },
                        facingMode: "user"
                    },
                    audio: false
                });
            }

            streamRef.current = stream;
            setMediaStream(stream);
            setCameraReady(true);
            setIsAudioActive(audioGranted);

            // Connect Web Audio API Analyser
            if (audioGranted && (window.AudioContext || window.webkitAudioContext)) {
                try {
                    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
                    const audioCtx = new AudioContextClass();
                    if (audioCtx.state === "suspended") {
                        audioCtx.resume();
                    }
                    const source = audioCtx.createMediaStreamSource(stream);
                    const analyser = audioCtx.createAnalyser();
                    analyser.fftSize = 256;
                    analyser.smoothingTimeConstant = 0.8;
                    source.connect(analyser);

                    audioContextRef.current = audioCtx;
                    audioAnalyserRef.current = analyser;
                } catch (audioErr) {
                    console.warn("Audio analysis setup error:", audioErr);
                }
            }

            return true;
        } catch (err) {
            console.error("Camera access failed:", err);
            const message =
                err.name === "NotAllowedError" || err.name === "PermissionDeniedError"
                    ? "Camera permission was denied. Please allow webcam access to continue."
                    : "No compatible webcam found or camera is in use by another application.";
            setCameraError(message);
            setCameraReady(false);
            return false;
        }
    }, []);

    const stopCamera = useCallback(() => {
        if (streamRef.current) {
            streamRef.current.getTracks().forEach((track) => track.stop());
            streamRef.current = null;
        }
        if (audioContextRef.current && audioContextRef.current.state !== "closed") {
            audioContextRef.current.close().catch(() => {});
            audioContextRef.current = null;
        }
        if (audioAnimFrameRef.current) {
            cancelAnimationFrame(audioAnimFrameRef.current);
        }
        setMediaStream(null);
        setCameraReady(false);
        setIsAudioActive(false);
        setAudioLevel(0);
    }, []);

    // ----------------------------------------------------
    // 4. AUDIO LEVEL & SPEECH DETECTION LOOP
    // ----------------------------------------------------
    useEffect(() => {
        if (!isActive || !audioAnalyserRef.current) return;

        const analyser = audioAnalyserRef.current;
        const bufferLength = analyser.frequencyBinCount;
        const dataArray = new Uint8Array(bufferLength);

        const checkAudio = () => {
            analyser.getByteFrequencyData(dataArray);

            let sum = 0;
            for (let i = 0; i < bufferLength; i++) {
                sum += dataArray[i];
            }
            const average = sum / bufferLength;
            const normalized = Math.min(100, Math.round((average / 128) * 100));
            setAudioLevel(normalized);

            // Detect sustained speech or excessive noise (> 42% volume for > 2.5s)
            const now = Date.now();
            if (normalized > 42) {
                if (!highAudioStartTimeRef.current) {
                    highAudioStartTimeRef.current = now;
                } else if (now - highAudioStartTimeRef.current > 2500) {
                    recordViolation("audio_detected", "Candidate speech or high microphone noise detected.");
                    highAudioStartTimeRef.current = 0;
                }
            } else {
                highAudioStartTimeRef.current = 0;
            }

            audioAnimFrameRef.current = requestAnimationFrame(checkAudio);
        };

        audioAnimFrameRef.current = requestAnimationFrame(checkAudio);

        return () => {
            if (audioAnimFrameRef.current) {
                cancelAnimationFrame(audioAnimFrameRef.current);
            }
        };
    }, [isActive, recordViolation]);

    // ----------------------------------------------------
    // 5. AUTOMATED FACE PRESENCE DETECTION LOOP
    // ----------------------------------------------------
    useEffect(() => {
        if (!isActive || isTerminatedRef.current) return;

        const interval = setInterval(async () => {
            const video = videoElementRef.current;
            if (!video || video.videoWidth === 0 || video.readyState < 2) return;

            let faceCount = 1;

            // Method A: Native Chromium Shape Detection API (if supported)
            if ("FaceDetector" in window) {
                try {
                    const detector = new window.FaceDetector({ fastMode: true, maxDetectedFaces: 4 });
                    const detected = await detector.detect(video);
                    faceCount = detected.length;
                } catch {
                    faceCount = 1;
                }
            } else {
                // Method B: Fast Canvas Skin-Pixel & Spatial Distribution Heuristics
                try {
                    const sampleCanvas = document.createElement("canvas");
                    sampleCanvas.width = 80;
                    sampleCanvas.height = 60;
                    const ctx = sampleCanvas.getContext("2d", { willReadFrequently: true });
                    ctx.drawImage(video, 0, 0, 80, 60);
                    const imgData = ctx.getImageData(0, 0, 80, 60).data;

                    let skinPixels = 0;
                    let leftSkin = 0;
                    let rightSkin = 0;
                    const totalPixels = 80 * 60;

                    for (let i = 0; i < imgData.length; i += 4) {
                        const r = imgData[i];
                        const g = imgData[i + 1];
                        const b = imgData[i + 2];
                        const x = (i / 4) % 80;

                        // Human skin tone bounds in RGB
                        const isSkin =
                            r > 60 &&
                            g > 40 &&
                            b > 20 &&
                            Math.max(r, g, b) - Math.min(r, g, b) > 15 &&
                            Math.abs(r - g) > 15 &&
                            r > g &&
                            r > b;

                        if (isSkin) {
                            skinPixels++;
                            if (x < 32) leftSkin++;
                            if (x > 48) rightSkin++;
                        }
                    }

                    const skinRatio = skinPixels / totalPixels;

                    if (skinRatio < 0.04) {
                        faceCount = 0; // Empty frame
                    } else if (leftSkin > 240 && rightSkin > 240 && skinRatio > 0.35) {
                        faceCount = 2; // Two distinct candidates on left & right
                    } else {
                        faceCount = 1; // Normal single candidate
                    }
                } catch {
                    faceCount = 1;
                }
            }

            setDetectedFaceCount(faceCount);

            if (faceCount === 0) {
                consecutiveNoFaceRef.current += 1;
                consecutiveMultiFaceRef.current = 0;
                setFaceStatus("no_face");

                // If no face detected for 3 checks (4.5 seconds), log violation
                if (consecutiveNoFaceRef.current === 3) {
                    recordViolation("no_face_detected", "Candidate face missing from camera frame.");
                }
            } else if (faceCount > 1) {
                consecutiveMultiFaceRef.current += 1;
                consecutiveNoFaceRef.current = 0;
                setFaceStatus("multiple_faces");

                // If multiple people detected for 2 checks (3.0 seconds), log violation
                if (consecutiveMultiFaceRef.current === 2) {
                    recordViolation("multiple_faces_detected", "Multiple faces detected in the camera frame.");
                }
            } else {
                consecutiveNoFaceRef.current = 0;
                consecutiveMultiFaceRef.current = 0;
                setFaceStatus("verified");
            }
        }, 1500);

        return () => clearInterval(interval);
    }, [isActive, recordViolation]);

    // ----------------------------------------------------
    // 6. PERIODIC AUTOMATIC SNAPSHOTS (EVERY 30s)
    // ----------------------------------------------------
    useEffect(() => {
        if (!isActive || isTerminatedRef.current) return;

        // Baseline capture after 2 seconds
        const initialTimer = setTimeout(() => {
            takeSnapshot("baseline_start");
        }, 2000);

        // Regular snapshot every 30 seconds
        const periodicInterval = setInterval(() => {
            takeSnapshot("periodic_check");
        }, 30000);

        return () => {
            clearTimeout(initialTimer);
            clearInterval(periodicInterval);
        };
    }, [isActive, takeSnapshot]);

    // ----------------------------------------------------
    // 7. FULLSCREEN MANAGEMENT
    // ----------------------------------------------------
    const requestFullscreen = useCallback(async () => {
        try {
            if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
                await document.documentElement.requestFullscreen();
                setIsFullscreen(true);
            }
        } catch (err) {
            console.warn("Fullscreen request error:", err);
        }
    }, []);

    const exitFullscreen = useCallback(async () => {
        try {
            if (document.fullscreenElement && document.exitFullscreen) {
                await document.exitFullscreen();
                setIsFullscreen(false);
            }
        } catch (err) {
            console.warn("Exit fullscreen error:", err);
        }
    }, []);

    const dismissWarning = useCallback(() => {
        setShowWarningModal(false);
        if (!document.fullscreenElement) {
            requestFullscreen();
        }
    }, [requestFullscreen]);

    // ----------------------------------------------------
    // 8. EVENT LISTENERS: BROWSER INTEGRITY
    // ----------------------------------------------------
    useEffect(() => {
        if (!isActive) return;

        const handleVisibilityChange = () => {
            if (document.hidden) {
                recordViolation("tab_switch", "Tab switch or browser minimization detected.");
            }
        };

        const handleWindowBlur = () => {
            if (!document.hidden) {
                recordViolation("window_blur", "Exam window lost focus (application switch detected).");
            }
        };

        const handleFullscreenChange = () => {
            const inFull = Boolean(document.fullscreenElement);
            setIsFullscreen(inFull);
            if (!inFull && isActive && !isTerminatedRef.current) {
                recordViolation("fullscreen_exit", "Exited full-screen examination mode.");
            }
        };

        const handleContextMenu = (e) => {
            e.preventDefault();
            recordViolation("context_menu", "Right-click context menu is disabled.");
        };

        const handleCopy = (e) => {
            e.preventDefault();
            recordViolation("clipboard_copy", "Copying content is disabled during the exam.");
        };

        const handleCut = (e) => {
            e.preventDefault();
            recordViolation("clipboard_cut", "Cutting content is disabled during the exam.");
        };

        const handlePaste = (e) => {
            e.preventDefault();
            recordViolation("clipboard_paste", "Pasting content is disabled during the exam.");
        };

        const handleKeyDown = (e) => {
            if (e.key === "F12") {
                e.preventDefault();
                recordViolation("devtools_attempt", "Developer tools shortcut (F12) blocked.");
                return;
            }

            if (e.ctrlKey && e.shiftKey && ["I", "i", "J", "j", "C", "c"].includes(e.key)) {
                e.preventDefault();
                recordViolation("inspect_element", "Inspect element shortcut blocked.");
                return;
            }

            if (e.ctrlKey && (e.key === "u" || e.key === "U")) {
                e.preventDefault();
                recordViolation("view_source", "View source shortcut (Ctrl+U) blocked.");
                return;
            }

            if (e.ctrlKey && ["c", "C", "v", "V", "x", "X", "a", "A"].includes(e.key)) {
                e.preventDefault();
                recordViolation("clipboard_shortcut", `Shortcut Ctrl+${e.key.toUpperCase()} blocked.`);
                return;
            }

            if (e.altKey && (e.key === "Tab" || e.key === "F4")) {
                e.preventDefault();
                recordViolation("alt_shortcut", "Application switching shortcut blocked.");
            }
        };

        document.addEventListener("visibilitychange", handleVisibilityChange);
        window.addEventListener("blur", handleWindowBlur);
        document.addEventListener("fullscreenchange", handleFullscreenChange);
        document.addEventListener("contextmenu", handleContextMenu);
        document.addEventListener("copy", handleCopy);
        document.addEventListener("cut", handleCut);
        document.addEventListener("paste", handlePaste);
        window.addEventListener("keydown", handleKeyDown);

        return () => {
            document.removeEventListener("visibilitychange", handleVisibilityChange);
            window.removeEventListener("blur", handleWindowBlur);
            document.removeEventListener("fullscreenchange", handleFullscreenChange);
            document.removeEventListener("contextmenu", handleContextMenu);
            document.removeEventListener("copy", handleCopy);
            document.removeEventListener("cut", handleCut);
            document.removeEventListener("paste", handlePaste);
            window.removeEventListener("keydown", handleKeyDown);
        };
    }, [isActive, recordViolation]);

    // Bind video element for face and snapshot capture
    const bindVideoElement = useCallback((element) => {
        videoElementRef.current = element;
    }, []);

    // Cleanup camera stream on unmount
    useEffect(() => {
        return () => {
            if (streamRef.current) {
                streamRef.current.getTracks().forEach((track) => track.stop());
            }
            if (audioContextRef.current && audioContextRef.current.state !== "closed") {
                audioContextRef.current.close().catch(() => {});
            }
            if (audioAnimFrameRef.current) {
                cancelAnimationFrame(audioAnimFrameRef.current);
            }
        };
    }, []);

    return {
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
        recordViolation,
        dismissWarning,
        takeSnapshot,
        bindVideoElement
    };
}
