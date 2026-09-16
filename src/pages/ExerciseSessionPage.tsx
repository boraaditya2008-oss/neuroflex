import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTranslation } from 'react-i18next';
import {
  FilesetResolver,
  PoseLandmarker,
  DrawingUtils,
} from '@mediapipe/tasks-vision';
import type { PoseLandmarkerResult } from '@mediapipe/tasks-vision';
import {
  CameraOff,
  ArrowLeft,
  Activity,
  RefreshCw,
  Play,
  Pause,
  Award,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Zap,
  ChevronRight,
  ShieldCheck,
  Volume2,
  VolumeX
} from 'lucide-react';
import type { ExerciseType } from '../types';
import { recordCompletedSession, fetchPatientDashboardStats, type PatientDashboardStats } from '../lib/sessionService';
import { getInjuryConfig } from '../lib/injuryConfig';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { speechCoach } from '../lib/speechCoach';
import type { MovementAnalysisResult } from '../api/analyzeMovement';
import { x402Fetch, getX402WalletAddress } from '../lib/x402Client';
import { WalletConnectPrompt } from '../components/modals/WalletConnectPrompt';
import { PaymentMethodSelector, type PaymentMethod } from '../components/modals/PaymentMethodSelector';
import { SESSION_FEE_DISPLAY } from '../lib/wagmiConfig';

// ==============================================================================
// 1. Math Helper: Standard atan2 3-Point Angle (0 - 180 degrees)
// ==============================================================================
function calculateAngle(
  a: { x: number; y: number },
  b: { x: number; y: number },
  c: { x: number; y: number }
): number {
  const radians = Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(a.y - b.y, a.x - b.x);
  let angle = Math.abs((radians * 180.0) / Math.PI);
  if (angle > 180.0) {
    angle = 360.0 - angle;
  }
  return Math.round(angle);
}

// State Machine Phases
export type RepPhase = 'REST' | 'ECCENTRIC' | 'PEAK_CONTRACTION' | 'CONCENTRIC';

export interface RepLog {
  repNumber: number;
  peakAngle: number;
  minAngle: number;
  romRange: number;
  targetMet: boolean;
  timestamp: string;
}

export const ExerciseSessionPage: React.FC = () => {
  const navigate = useNavigate();
  const { profile, user } = useAuth();
  const [searchParams] = useSearchParams();
  const { t, i18n } = useTranslation();
  const initialExercise = (searchParams.get('exercise') as ExerciseType) || 'knee_extension';

  // Video & Canvas refs
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animFrameId = useRef<number | null>(null);
  const poseLandmarkerRef = useRef<PoseLandmarker | null>(null);

  // Core Config & State
  const [exerciseType, setExerciseType] = useState<ExerciseType>(
    initialExercise === 'shoulder_raise' ? 'shoulder_raise' : 'knee_extension'
  );
  const [cameraActive, setCameraActive] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [modelLoading, setModelLoading] = useState<boolean>(true);
  const [modelLoaded, setModelLoaded] = useState<boolean>(false);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [isSavingSession, setIsSavingSession] = useState<boolean>(false);

  // Algorand state kept minimal (gate removed — subscription system handles payment)
  const [movementAnalysis, setMovementAnalysis] = useState<MovementAnalysisResult | null>(null);

  // x402 Payment State
  const [isWalletPromptOpen, setIsWalletPromptOpen] = useState(false);
  const [isMethodSelectorOpen, setIsMethodSelectorOpen] = useState(false);
  const [showPaymentToast, setShowPaymentToast] = useState(false);
  const [prescriptionId, setPrescriptionId] = useState<string | null>(null);
  const [isUsingDefaultTargets, setIsUsingDefaultTargets] = useState<boolean>(false);
  const [clinicalLabel, setClinicalLabel] = useState<string>('Exercise Session');
  const [focalJoint, setFocalJoint] = useState<string>('Joint');

  // Voice Guidance State
  const [isVoiceGuidanceMuted, setIsVoiceGuidanceMuted] = useState<boolean>(() => {
    return localStorage.getItem('speechCoachMuted') === 'true';
  });
  const hasSpokenInitialRef = useRef(false);

  // Sync speechCoach language
  useEffect(() => {
    speechCoach.setLanguage(i18n.language);
  }, [i18n.language]);

  // Handle Mute/Unmute
  const toggleMute = () => {
    speechCoach.setMuted(!isVoiceGuidanceMuted);
    setIsVoiceGuidanceMuted(!isVoiceGuidanceMuted);
  };

  useEffect(() => {
    speechCoach.setMuted(isVoiceGuidanceMuted);
    localStorage.setItem('speechCoachMuted', String(isVoiceGuidanceMuted));
  }, [isVoiceGuidanceMuted]);

  // Fetch patient profile and prescription to configure exercise session
  useEffect(() => {
    let isMounted = true;
    const targetUid = user?.id || profile?.id;
    if (targetUid) {
      fetchPatientDashboardStats(targetUid).then((stats) => {
        if (!isMounted) return;
        const config = getInjuryConfig(stats.primaryInjury);
        setExerciseType(config.exerciseType);
        setClinicalLabel(config.clinicalLabel);
        setFocalJoint(config.focalJoint);
        
        // If there's an active prescription, we use its ID.
        // The stats.prescription will contain the active prescription or defaults.
        // We can check if it's default by checking if it's 'rx-default'
        if (stats.prescription && stats.prescription.id !== 'rx-default') {
          setPrescriptionId(stats.prescription.id);
          setIsUsingDefaultTargets(false);
          setThresholds({
            rest: config.exerciseType === 'knee_extension' || config.exerciseType === 'leg_raise' ? 95 : 35,
            peak: stats.prescription.target_angle - 5,
            target: stats.prescription.target_angle,
            tolerance: 10,
            name: config.clinicalLabel,
            focalJoint: config.focalJoint
          });
        } else {
          setIsUsingDefaultTargets(true);
          setThresholds({
            rest: config.exerciseType === 'knee_extension' || config.exerciseType === 'leg_raise' ? 95 : 35,
            peak: config.defaultTargetAngle - 5,
            target: config.defaultTargetAngle,
            tolerance: 10,
            name: config.clinicalLabel,
            focalJoint: config.focalJoint
          });
        }
      });
    }
  }, [user, profile]);


  // Tracking telemetry
  const [trackingConfidence, setTrackingConfidence] = useState<number>(0);
  const [detectedLandmarksCount, setDetectedLandmarksCount] = useState<number>(0);
  const [currentAngle, setCurrentAngle] = useState<number>(0);
  const [fps, setFps] = useState<number>(0);
  const [trackingStatus, setTrackingStatus] = useState<'searching' | 'tracking' | 'poor_visibility'>('searching');

  // Exercise Threshold Configs (initialized with defaults, then updated dynamically)
  const [thresholds, setThresholds] = useState({
    rest: 95, peak: 155, target: 160, tolerance: 10, name: 'Knee Extension', focalJoint: 'Knee'
  });

  // Rep State Machine Refs
  const repPhaseRef = useRef<RepPhase>('REST');
  const [repPhaseState, setRepPhaseState] = useState<RepPhase>('REST');
  const [repCount, setRepCount] = useState<number>(0);
  const repLogsRef = useRef<RepLog[]>([]);
  const [repLogs, setRepLogs] = useState<RepLog[]>([]);

  // Per-rep telemetry accumulators
  const currentRepPeakAngle = useRef<number>(0);
  const currentRepMinAngle = useRef<number>(999);
  const [formFeedback, setFormFeedback] = useState<{ message: string; type: 'good' | 'warning' | 'info' }>({
    message: 'Get in position to start',
    type: 'info'
  });

  // Session Summary Modal State
  const [isSummaryOpen, setIsSummaryOpen] = useState<boolean>(false);
  const [sessionStartTime] = useState<number>(Date.now());

  // FPS calculation
  const lastFrameTime = useRef<number>(performance.now());
  const frameCount = useRef<number>(0);
  const lastVideoTime = useRef<number>(-1);

  // 1. Initialize MediaPipe Pose Landmarker
  useEffect(() => {
    let isMounted = true;

    async function initMediaPipe() {
      try {
        setModelLoading(true);
        const vision = await FilesetResolver.forVisionTasks(
          'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm'
        );

        if (!isMounted) return;

        const landmarker = await PoseLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          numPoses: 1,
          minPoseDetectionConfidence: 0.5,
          minPosePresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        });

        if (!isMounted) return;

        poseLandmarkerRef.current = landmarker;
        setModelLoaded(true);
        setModelLoading(false);
      } catch (err: any) {
        console.error('Failed to initialize MediaPipe Pose Landmarker:', err);
        if (isMounted) {
          setModelLoading(false);
          setCameraError('Failed to load on-device AI pose tracking model. Please verify your internet connection.');
        }
      }
    }

    initMediaPipe();

    return () => {
      isMounted = false;
      if (poseLandmarkerRef.current) {
        poseLandmarkerRef.current.close();
      }
    };
  }, []);

  // 2. Start Camera Feed using getUserMedia()
  const startCamera = useCallback(async () => {
    setCameraError(null);
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Camera access is not supported by your browser.');
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          facingMode: 'user',
        },
        audio: false,
      });

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.onloadedmetadata = () => {
          videoRef.current?.play();
          setCameraActive(true);
        };
      }
    } catch (err: any) {
      console.error('Camera access error:', err);
      setCameraActive(false);
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        setCameraError('Camera permission denied. Please click the camera icon in your browser address bar and choose "Allow".');
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        setCameraError('No webcam or camera device was found.');
      } else {
        setCameraError(err.message || 'Unable to access webcam.');
      }
    }
  }, []);

  // Stop camera feed
  const stopCamera = useCallback(() => {
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach((track) => track.stop());
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  // Auto-start camera when model is ready
  useEffect(() => {
    if (modelLoaded) {
      startCamera();
    }
    return () => {
      stopCamera();
    };
  }, [modelLoaded, startCamera, stopCamera]);

  // Reset rep counter & state on exercise switch
  const handleExerciseChange = (newEx: ExerciseType) => {
    setExerciseType(newEx);
    repPhaseRef.current = 'REST';
    setRepPhaseState('REST');
    currentRepPeakAngle.current = 0;
    currentRepMinAngle.current = 999;
    setFormFeedback({ message: 'Exercise changed. Get in position.', type: 'info' });

    const target = newEx === 'knee_extension' ? 160 : 150;
    speechCoach.speak(`Starting set, target ${target} degrees`, 'normal');
  };

  // Initial trigger for default exercise
  useEffect(() => {
    if (modelLoaded && cameraActive && !hasSpokenInitialRef.current) {
      hasSpokenInitialRef.current = true;
      const target = exerciseType === 'knee_extension' ? 160 : 150;
      speechCoach.speak(`Starting set, target ${target} degrees`, 'normal');
    }
  }, [modelLoaded, cameraActive, exerciseType]);

  // 3. Real-time Detection & State Machine Loop
  const renderLoop = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    const landmarker = poseLandmarkerRef.current;

    if (!video || !canvas || !landmarker || !cameraActive || isPaused) {
      animFrameId.current = requestAnimationFrame(renderLoop);
      return;
    }

    if (video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
      // Sync canvas dimensions
      if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
      }

      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.save();
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        // Run Pose Landmarker on video frame
        const now = performance.now();
        if (now - lastVideoTime.current >= 16) { // ~60fps
          lastVideoTime.current = now;
          const results: PoseLandmarkerResult = landmarker.detectForVideo(video, now);

          // Calculate FPS
          frameCount.current += 1;
          if (now - lastFrameTime.current >= 1000) {
            setFps(Math.round((frameCount.current * 1000) / (now - lastFrameTime.current)));
            frameCount.current = 0;
            lastFrameTime.current = now;
          }

          if (results.landmarks && results.landmarks.length > 0) {
            const landmarks = results.landmarks[0];
            setDetectedLandmarksCount(landmarks.length);

            // Visibility / confidence calculation
            const visibleLandmarks = landmarks.filter(lm => (lm.visibility ?? 1) > 0.65);
            const avgConfidence = Math.round(
              (visibleLandmarks.reduce((acc, lm) => acc + (lm.visibility ?? 1), 0) / (landmarks.length || 1)) * 100
            );
            setTrackingConfidence(avgConfidence);

            if (avgConfidence > 60) {
              setTrackingStatus('tracking');
            } else {
              setTrackingStatus('poor_visibility');
            }

            // Draw Base Skeleton Overlay
            const drawingUtils = new DrawingUtils(ctx);
            drawingUtils.drawConnectors(
              landmarks,
              PoseLandmarker.POSE_CONNECTIONS,
              { color: '#2dd4bf', lineWidth: 4 }
            );
            drawingUtils.drawLandmarks(
              landmarks,
              { color: '#ffffff', fillColor: '#0d9488', radius: 5, lineWidth: 2 }
            );

            // ==================================================================
            // Calculate Live Joint Angles & Posture Asymmetry
            // ==================================================================
            let measuredAngle = 0;
            let focalJointName = '';
            let vertexPoint: { x: number; y: number } | null = null;
            let postureCompensationWarning: string | null = null;

            // Check Hip Asymmetry (Vertical tilt)
            const leftHip = landmarks[23];
            const rightHip = landmarks[24];
            if (leftHip && rightHip && leftHip.visibility && rightHip.visibility && leftHip.visibility > 0.5 && rightHip.visibility > 0.5) {
              const hipVerticalDiff = Math.abs(leftHip.y - rightHip.y);
              if (hipVerticalDiff > 0.08) {
                const msg = t('speech.hips_level', 'Keep your hips level');
                const spoke = speechCoach.speak(msg, 'normal');
                setFormFeedback({ message: spoke ? msg : `💬 ${msg}`, type: 'warning' });
              }
            }

            // Check Shoulder Asymmetry
            const leftShoulder = landmarks[11];
            const rightShoulder = landmarks[12];
            if (leftShoulder && rightShoulder && leftShoulder.visibility && rightShoulder.visibility && leftShoulder.visibility > 0.5 && rightShoulder.visibility > 0.5) {
              const shoulderVerticalDiff = Math.abs(leftShoulder.y - rightShoulder.y);
              if (shoulderVerticalDiff > 0.10 && exerciseType === 'shoulder_raise') {
                postureCompensationWarning = 'Avoid hiking your shoulder. Keep your spine upright.';
                speechCoach.speak('Keep your spine upright', 'high');
              }
            }

            if (exerciseType === 'knee_extension') {
              // Right Knee (24-26-28) or Left Knee (23-25-27)
              const rKneeVis = landmarks[26]?.visibility ?? 0;
              const lKneeVis = landmarks[25]?.visibility ?? 0;
              const isRight = rKneeVis >= lKneeVis;

              const hip = isRight ? landmarks[24] : landmarks[23];
              const knee = isRight ? landmarks[26] : landmarks[25];
              const ankle = isRight ? landmarks[28] : landmarks[27];

              if (hip && knee && ankle) {
                measuredAngle = calculateAngle(
                  { x: hip.x * canvas.width, y: hip.y * canvas.height },
                  { x: knee.x * canvas.width, y: knee.y * canvas.height },
                  { x: ankle.x * canvas.width, y: ankle.y * canvas.height }
                );
                vertexPoint = { x: knee.x * canvas.width, y: knee.y * canvas.height };
                focalJointName = isRight ? 'Right Knee' : 'Left Knee';

                // Highlight active leg chain
                ctx.beginPath();
                ctx.strokeStyle = '#f59e0b';
                ctx.lineWidth = 6;
                ctx.moveTo(hip.x * canvas.width, hip.y * canvas.height);
                ctx.lineTo(knee.x * canvas.width, knee.y * canvas.height);
                ctx.lineTo(ankle.x * canvas.width, ankle.y * canvas.height);
                ctx.stroke();

                // Highlight knee vertex node
                ctx.beginPath();
                ctx.arc(vertexPoint.x, vertexPoint.y, 10, 0, 2 * Math.PI);
                ctx.fillStyle = '#f59e0b';
                ctx.fill();
                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = 3;
                ctx.stroke();
              }
            } else if (exerciseType === 'shoulder_raise') {
              // Right Shoulder (24-12-14) or Left Shoulder (23-11-13)
              const rShoulderVis = landmarks[12]?.visibility ?? 0;
              const lShoulderVis = landmarks[11]?.visibility ?? 0;
              const isRight = rShoulderVis >= lShoulderVis;

              const hip = isRight ? landmarks[24] : landmarks[23];
              const shoulder = isRight ? landmarks[12] : landmarks[11];
              const elbow = isRight ? landmarks[14] : landmarks[13];

              if (hip && shoulder && elbow) {
                measuredAngle = calculateAngle(
                  { x: hip.x * canvas.width, y: hip.y * canvas.height },
                  { x: shoulder.x * canvas.width, y: shoulder.y * canvas.height },
                  { x: elbow.x * canvas.width, y: elbow.y * canvas.height }
                );
                vertexPoint = { x: shoulder.x * canvas.width, y: shoulder.y * canvas.height };
                focalJointName = isRight ? 'Right Shoulder' : 'Left Shoulder';

                // Highlight active arm chain
                ctx.beginPath();
                ctx.strokeStyle = '#0284c7';
                ctx.lineWidth = 6;
                ctx.moveTo(hip.x * canvas.width, hip.y * canvas.height);
                ctx.lineTo(shoulder.x * canvas.width, shoulder.y * canvas.height);
                ctx.lineTo(elbow.x * canvas.width, elbow.y * canvas.height);
                ctx.stroke();

                // Highlight shoulder vertex node
                ctx.beginPath();
                ctx.arc(vertexPoint.x, vertexPoint.y, 10, 0, 2 * Math.PI);
                ctx.fillStyle = '#0284c7';
                ctx.fill();
                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = 3;
                ctx.stroke();
                       }
   }

            if (measuredAngle > 0) {
              setCurrentAngle(measuredAngle);

              // ================================================================
              // 4. Rep-Counting State Machine
              // States: REST -> ECCENTRIC -> PEAK_CONTRACTION -> CONCENTRIC -> REST
              // ================================================================
              const currentPhase = repPhaseRef.current;

              // Track min / peak angle inside active rep
              if (measuredAngle > currentRepPeakAngle.current) {
                currentRepPeakAngle.current = measuredAngle;
              }
              if (measuredAngle < currentRepMinAngle.current) {
                currentRepMinAngle.current = measuredAngle;
              }

              // State Transitions
              if (currentPhase === 'REST') {
                // In REST: angle is near rest threshold
                if (measuredAngle > thresholds.rest + thresholds.tolerance) {
                  // User has begun extending/raising limb
                  repPhaseRef.current = 'ECCENTRIC';
                  setRepPhaseState('ECCENTRIC');
                  currentRepMinAngle.current = measuredAngle;
                  currentRepPeakAngle.current = measuredAngle;
                  setFormFeedback({ message: 'Extending... keep smooth tempo', type: 'info' });
                }
              } else if (currentPhase === 'ECCENTRIC') {
                // User is moving towards peak
                if (measuredAngle >= thresholds.peak - thresholds.tolerance) {
                  repPhaseRef.current = 'PEAK_CONTRACTION';
                  setRepPhaseState('PEAK_CONTRACTION');

                  // Real-time Peak Form Check
                  if (measuredAngle < thresholds.target - thresholds.tolerance) {
                    const msg = t('speech.extend_further', 'Try to extend further');
                    const spoke = speechCoach.speak(msg, 'high');
                    setFormFeedback({ message: spoke ? msg : `💬 ${msg}`, type: 'warning' });
                  } else {
                    setFormFeedback({ message: 'Target angle reached! Hold briefly.', type: 'good' });
                  }
                } else if (measuredAngle < thresholds.rest + 5) {
                  // Returned without reaching peak -> reset to rest
                  repPhaseRef.current = 'REST';
                  setRepPhaseState('REST');
                }
              } else if (currentPhase === 'PEAK_CONTRACTION') {
                // In PEAK: user begins lowering limb back down
                if (measuredAngle < currentRepPeakAngle.current - 12) {
                  repPhaseRef.current = 'CONCENTRIC';
                  setRepPhaseState('CONCENTRIC');
                  const msg = t('speech.rep_complete', 'Repetition complete');
                  const spoke = speechCoach.speak(msg, 'normal');
                  setFormFeedback({ message: spoke ? msg : `💬 ${msg}`, type: 'success' });
                }
              } else if (currentPhase === 'CONCENTRIC') {
                // In CONCENTRIC: user returns to resting angle threshold
                if (measuredAngle <= thresholds.rest + thresholds.tolerance) {
                  // Rep Completed!
                  const finalPeak = currentRepPeakAngle.current;
                  const finalMin = currentRepMinAngle.current === 999 ? thresholds.rest : currentRepMinAngle.current;
                  const romRange = Math.max(0, finalPeak - finalMin);
                  const isTargetMet = finalPeak >= thresholds.target - thresholds.tolerance;

                  const newRepNumber = repLogsRef.current.length + 1;
                  const newLog: RepLog = {
                    repNumber: newRepNumber,
                    peakAngle: finalPeak,
                    minAngle: finalMin,
                    romRange: romRange,
                    targetMet: isTargetMet,
                    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
                  };

                  repLogsRef.current.push(newLog);
                  setRepLogs([...repLogsRef.current]);
                  setRepCount(newRepNumber);

                  // Reset for next rep
                  repPhaseRef.current = 'REST';
                  setRepPhaseState('REST');
                  currentRepPeakAngle.current = 0;
                  currentRepMinAngle.current = 999;

                  speechCoach.speak(`Rep ${newRepNumber} complete`, 'normal');

                  if (isTargetMet) {
                    setFormFeedback({ message: `Rep ${newRepNumber} completed! Full target met! 🎉`, type: 'good' });
                    const praises = ['Great form', 'Nice work', 'Perfect'];
                    speechCoach.speak(praises[Math.floor(Math.random() * praises.length)], 'normal');
                  } else {
                    setFormFeedback({ message: `Rep ${newRepNumber} logged. Try for a bit more range on next rep!`, type: 'warning' });
                  }
                }
              }

              // Posture warning overrides if detected
              if (postureCompensationWarning) {
                setFormFeedback({ message: postureCompensationWarning, type: 'warning' });
              }

              // Draw on-canvas angle badge near the vertex
              if (vertexPoint) {
                ctx.fillStyle = 'rgba(15, 23, 42, 0.90)';
                const badgeText = `${focalJointName}: ${measuredAngle}°`;
                ctx.font = 'bold 18px "Plus Jakarta Sans", sans-serif';
                const textWidth = ctx.measureText(badgeText).width;

                const boxX = Math.max(10, Math.min(canvas.width - textWidth - 30, vertexPoint.x + 15));
                const boxY = Math.max(30, vertexPoint.y - 10);

                ctx.beginPath();
                ctx.roundRect(boxX - 8, boxY - 22, textWidth + 16, 32, 8);
                ctx.fill();
                ctx.strokeStyle = '#38bdf8';
                ctx.lineWidth = 1.5;
                ctx.stroke();

                ctx.fillStyle = '#ffffff';
                ctx.fillText(badgeText, boxX, boxY);
              }
            }
          } else {
            setTrackingStatus('searching');
            setTrackingConfidence(0);
          }
        }
        ctx.restore();
      }
    }

    animFrameId.current = requestAnimationFrame(renderLoop);
  }, [cameraActive, isPaused, exerciseType, thresholds]);

  // Start animation loop when camera is active
  useEffect(() => {
    if (cameraActive && !isPaused) {
      animFrameId.current = requestAnimationFrame(renderLoop);
    }
    return () => {
      if (animFrameId.current) {
        cancelAnimationFrame(animFrameId.current);
      }
    };
  }, [cameraActive, isPaused, renderLoop]);

  // ============================================================================
  // Finish Session & Movement Analysis Payment Gate Flow
  // ============================================================================
  const prepareSessionPayload = (sessionId?: string, txnId?: string) => {
    const startedAt = new Date(sessionStartTime).toISOString();
    const endedAt = new Date().toISOString();
    const patientId = user?.id || profile?.id || (isSupabaseConfigured ? '' : 'p-001');

    const repData = repLogsRef.current.map((r) => ({
      repNumber: r.repNumber,
      peakAngle: r.peakAngle,
      minAngle: r.minAngle,
      romRange: r.romRange,
      targetMet: r.targetMet,
      compensationFlags: r.targetMet ? ['Target Met', 'Smooth trajectory'] : ['Partial Range'],
      timestamp: r.timestamp,
    }));

    return {
      patientId,
      exerciseType,
      targetAngle: thresholds.target,
      startedAt,
      endedAt,
      reps: repData,
      sessionId,
      txnId,
    };
  };

  const handleFinishSession = () => {
    console.log('⚡ [ExerciseSession] "Finish Session" button clicked.');

    const targetMetCount = repLogsRef.current.filter(r => r.targetMet).length;
    speechCoach.speak(`Session complete. You finished ${repCount} reps, ${targetMetCount} met your target angle. Nice work.`, 'high');

    stopCamera();
    setIsPaused(true);
    setIsMethodSelectorOpen(true);
  };

  const processPaymentAndAnalysis = async (method: PaymentMethod) => {
    setIsMethodSelectorOpen(false);

    if (method === 'web3') {
      if (!getX402WalletAddress()) {
        setIsWalletPromptOpen(true);
        return;
      }
      await executeAnalysisCall('web3');
    } else if (method === 'upi') {
      const options = {
        key: 'rzp_test_123', // Dummy test key for prototype
        amount: 16000, // ₹160 in paise
        currency: 'INR',
        name: 'NeuroFlex AI',
        description: 'Session Analysis Fee',
        handler: async function (response: any) {
          console.log('✅ [Razorpay] Payment Success:', response.razorpay_payment_id);
          await executeAnalysisCall('upi', response.razorpay_payment_id);
        },
        prefill: {
          name: profile?.full_name || user?.email?.split('@')[0] || 'Patient',
          email: user?.email || 'patient@example.com',
          contact: '9999999999'
        },
        theme: {
          color: '#0f172a'
        },
        modal: {
          ondismiss: function () {
            setIsSavingSession(false);
          }
        }
      };

      if ((window as any).Razorpay) {
        setIsSavingSession(true); // show loader in background
        const rzp = new (window as any).Razorpay(options);
        rzp.open();
      } else {
        alert('Payment gateway failed to load. Please refresh.');
      }
    }
  };

  const executeAnalysisCall = async (method: 'web3' | 'upi', paymentId?: string) => {
    setIsSavingSession(true);

    const payload = prepareSessionPayload(
      undefined,
      method === 'upi' ? `rzp_${paymentId || Date.now()}` : undefined
    );

    console.log(`⚡ [ExerciseSession] Executing analysis (${method}):`, payload);

    try {
      // x402Fetch transparently intercepts 402 if web3, or passes through if upi
      const res = await x402Fetch('/api/rehab/analyze-movement', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (res.ok && data.success && data.analysis) {
        setMovementAnalysis(data.analysis);

        if (method === 'web3') {
          setShowPaymentToast(true);
          setTimeout(() => setShowPaymentToast(false), 3000);
        }

        await recordCompletedSession({
          patientId: payload.patientId,
          prescriptionId: prescriptionId || null,
          exerciseType: payload.exerciseType,
          startedAt: payload.startedAt,
          endedAt: payload.endedAt,
          reps: payload.reps,
        });

        setIsSavingSession(false);
        setIsSummaryOpen(true);
      } else {
        console.warn('⚠️ [ExerciseSession] Unexpected response:', data);
        alert('Server returned an unexpected response. Check console logs.');
        setIsSavingSession(false);
      }
    } catch (err: any) {
      console.error('❌ [ExerciseSession] Network error:', err);
      if (err.message?.includes('payment')) {
        alert('Payment failed or was rejected. Please try again.');
      } else {
        alert('Failed to connect to /api/rehab/analyze-movement. Check console logs.');
      }
      setIsSavingSession(false);
    }
  };

  // Pay Later — save reps to DB without AI analysis, then go to dashboard
  const handlePayLater = async () => {
    setIsMethodSelectorOpen(false);
    setIsSavingSession(true);
    console.log('⚡ [ExerciseSession] Pay Later selected — saving session without analysis.');

    const payload = prepareSessionPayload();

    try {
      await recordCompletedSession({
        patientId: payload.patientId,
        prescriptionId: prescriptionId || null,
        exerciseType: payload.exerciseType,
        startedAt: payload.startedAt,
        endedAt: payload.endedAt,
        reps: payload.reps,
      });
      console.log('✅ [ExerciseSession] Session saved (pay later). Navigating to dashboard.');
    } catch (err) {
      console.warn('⚠️ [ExerciseSession] Could not save session (pay later):', err);
    } finally {
      setIsSavingSession(false);
      navigate('/patient/dashboard?session_recorded=true');
    }
  };



  // Phase badge styling helper
  const getPhaseBadge = (phase: RepPhase) => {
    switch (phase) {
      case 'REST':
        return { label: 'Resting Position', color: 'bg-slate-100 text-slate-800 border-slate-300' };
      case 'ECCENTRIC':
        return { label: 'Extending / Moving', color: 'bg-sky-100 text-sky-900 border-sky-300 animate-pulse' };
      case 'PEAK_CONTRACTION':
        return { label: 'Peak Contraction', color: 'bg-amber-100 text-amber-950 border-amber-400 font-black' };
      case 'CONCENTRIC':
        return { label: 'Returning / Lowering', color: 'bg-teal-100 text-teal-900 border-teal-300' };
    }
  };

  // Summary Metrics calculations
  const totalReps = repLogs.length;
  const targetMetCount = repLogs.filter(r => r.targetMet).length;
  const avgPeak = totalReps > 0
    ? Math.round(repLogs.reduce((acc, r) => acc + r.peakAngle, 0) / totalReps)
    : 0;
  const sessionDurationSeconds = Math.max(1, Math.round((Date.now() - sessionStartTime) / 1000));
  const sessionMinutes = Math.floor(sessionDurationSeconds / 60);
  const sessionSeconds = sessionDurationSeconds % 60;

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">

      {/* Top Header & Exercise Dropdown */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-3xl border-2 border-slate-200 shadow-sm">

        <div className="flex items-center gap-3">
          <Link
            to="/patient/dashboard"
            className="touch-target px-4 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-bold flex items-center gap-2 transition-colors focus:ring-2 focus:ring-teal-600"
            aria-label="Return to Dashboard"
          >
            <ArrowLeft className="w-5 h-5" />
            <span className="hidden sm:inline">Back to Dashboard</span>
          </Link>

          <div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-teal-500 animate-pulse" />
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                AI Vision Pose Tracking & Rep Counting
              </h1>
            </div>
            <p className="text-xs text-slate-500 font-medium">Automatic 5-Phase Rep Counter • On-Device WASM</p>
          </div>
        </div>

        {/* Dropdown & Finish Session Button */}
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <span className="text-sm font-black text-teal-900 bg-teal-50 px-4 py-2.5 rounded-2xl border-2 border-teal-500">
              {clinicalLabel}
            </span>
          </div>

          <button
            onClick={handleFinishSession}
            disabled={isSavingSession}
            type="button"
            className="touch-target px-5 py-2.5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-sm shadow-md transition-all flex items-center gap-2 focus:ring-4 focus:ring-slate-300"
          >
            {isSavingSession ? (
              <span className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-teal-400 animate-spin" /> Saving Telemetry...
              </span>
            ) : (
              <span className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-teal-400" /> Finish Session
              </span>
            )}
          </button>
        </div>

      </div>

      {/* Main Vision Stage & Real-time Rep Telemetry */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">

        {/* Video & Skeleton Viewport (8 cols) */}
        <div className="lg:col-span-8 bg-slate-950 rounded-3xl overflow-hidden border-4 border-slate-900 shadow-2xl relative aspect-video flex items-center justify-center">

          {/* Loading / Permissions Overlay */}
          {modelLoading && (
            <div className="absolute inset-0 z-30 bg-slate-900/90 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center text-white space-y-3">
              <Activity className="w-12 h-12 text-teal-400 animate-spin" />
              <h2 className="text-2xl font-bold">Initializing On-Device MediaPipe AI...</h2>
              <p className="text-slate-400 text-sm max-w-md">
                Loading lightweight pose landmarker model. All processing executes securely in your browser.
              </p>
            </div>
          )}

          {cameraError && (
            <div className="absolute inset-0 z-30 bg-slate-900/95 flex flex-col items-center justify-center p-6 text-center text-white space-y-4">
              <div className="w-16 h-16 rounded-2xl bg-red-500/20 text-red-400 flex items-center justify-center border border-red-500/30">
                <CameraOff className="w-8 h-8" />
              </div>
              <h2 className="text-xl font-bold text-red-200">Camera Access Issue</h2>
              <p className="text-slate-300 text-sm max-w-md">{cameraError}</p>
              <button
                onClick={startCamera}
                type="button"
                className="touch-target px-6 py-3 rounded-2xl bg-teal-600 hover:bg-teal-500 text-white font-bold transition-colors flex items-center gap-2"
              >
                <RefreshCw className="w-4 h-4" /> Retry Camera Access
              </button>
            </div>
          )}

          {/* HTML5 Video Element (Mirrored) */}
          <video
            ref={videoRef}
            playsInline
            muted
            className="w-full h-full object-cover -scale-x-100"
            aria-label="Live patient video stream"
          />

          {/* Skeleton Overlay Canvas (Mirrored on top of video) */}
          <canvas
            ref={canvasRef}
            className="absolute inset-0 w-full h-full pointer-events-none -scale-x-100"
          />

          {/* Top HUD: Tracking status & FPS */}
          <div className="absolute top-4 left-4 z-20 flex items-center gap-2 bg-slate-900/85 backdrop-blur-md px-3.5 py-1.5 rounded-full border border-slate-700 text-white text-xs font-bold shadow-lg">
            <span className={`w-2.5 h-2.5 rounded-full ${trackingStatus === 'tracking' ? 'bg-emerald-400 animate-pulse' :
              trackingStatus === 'poor_visibility' ? 'bg-amber-400' : 'bg-red-400'
              }`} />
            <span>
              {trackingStatus === 'tracking' ? 'Pose Tracking Active' :
                trackingStatus === 'poor_visibility' ? 'Partial Visibility' : 'Locating Person...'}
            </span>
            <span className="text-slate-400">|</span>
            <span className="text-teal-300">{fps} FPS</span>
          </div>

          {/* Phase Badge on Viewport */}
          <div className="absolute top-4 right-4 z-20">
            <div className={`px-4 py-1.5 rounded-full text-xs font-black uppercase tracking-wider border shadow-xl backdrop-blur-md ${getPhaseBadge(repPhaseState).color}`}>
              {getPhaseBadge(repPhaseState).label}
            </div>
          </div>

          {/* Large High-Contrast Angle & Rep Counter Callout */}
          <div className="absolute bottom-4 left-4 z-20 flex items-center gap-3">
            {/* Live Angle Number Display */}
            <div className="bg-slate-900/90 backdrop-blur-md px-5 py-3 rounded-2xl border-2 border-teal-400 text-white shadow-2xl flex flex-col">
              <span className="text-xs font-black text-teal-300 uppercase tracking-wide">
                Live {focalJoint} Angle
              </span>
              <span className="text-4xl sm:text-5xl font-black text-white leading-none mt-1">
                {currentAngle > 0 ? `${currentAngle}°` : '—'}
              </span>
              <span className="text-[11px] font-bold text-slate-400 mt-1">
                Target: {thresholds.target}° (±{thresholds.tolerance}°)
              </span>
              {isUsingDefaultTargets && (
                <span className="text-[10px] text-amber-300 mt-1">
                  Using default targets (no custom prescription)
                </span>
              )}
            </div>

            {/* Live Rep Counter Display */}
            <div className="bg-slate-900/90 backdrop-blur-md px-5 py-3 rounded-2xl border-2 border-amber-400 text-white shadow-2xl flex flex-col">
              <span className="text-xs font-black text-amber-300 uppercase tracking-wide">
                Completed Reps
              </span>
              <span className="text-4xl sm:text-5xl font-black text-amber-400 leading-none mt-1">
                {repCount}
              </span>
              <span className="text-[11px] font-bold text-slate-400 mt-1">
                {repLogs.filter(r => r.targetMet).length} Met Target
              </span>
            </div>
          </div>

          {/* Pause / Resume Controls on Viewport */}
          <div className="absolute bottom-4 right-4 z-20 flex items-center gap-2">
            <button
              onClick={() => setIsVoiceGuidanceMuted(!isVoiceGuidanceMuted)}
              type="button"
              className="touch-target px-4 py-2.5 rounded-xl bg-slate-900/85 hover:bg-slate-800 backdrop-blur-md border border-slate-700 text-white text-xs font-bold flex items-center gap-1.5 transition-all shadow-lg"
              aria-label={isVoiceGuidanceMuted ? 'Unmute voice guidance' : 'Mute voice guidance'}
            >
              {isVoiceGuidanceMuted ? <VolumeX className="w-4 h-4 text-slate-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
              <span className="hidden sm:inline">{isVoiceGuidanceMuted ? 'Muted' : 'Voice On'}</span>
            </button>
            <button
              onClick={() => setIsPaused(!isPaused)}
              type="button"
              className="touch-target px-4 py-2.5 rounded-xl bg-slate-900/85 hover:bg-slate-800 backdrop-blur-md border border-slate-700 text-white text-xs font-bold flex items-center gap-1.5 transition-all shadow-lg"
              aria-label={isPaused ? 'Resume tracking' : 'Pause tracking'}
            >
              {isPaused ? <Play className="w-4 h-4 text-emerald-400" /> : <Pause className="w-4 h-4 text-amber-400" />}
              <span>{isPaused ? 'Resume' : 'Pause'}</span>
            </button>
          </div>

        </div>

        {/* Real-time Feedback, State Machine & Rep Logs Sidebar (4 cols) */}
        <div className="lg:col-span-4 space-y-5">

          {/* Real-Time Form-Correction Feedback Cue Card */}
          <div className={`p-5 rounded-3xl border-2 shadow-md space-y-2 transition-all ${formFeedback.type === 'good' ? 'bg-emerald-50 border-emerald-300 text-emerald-950' :
            formFeedback.type === 'warning' ? 'bg-amber-50 border-amber-300 text-amber-950' :
              'bg-sky-50 border-sky-300 text-sky-950'
            }`}>
            <div className="flex items-center gap-2 font-black text-sm uppercase tracking-wide">
              {formFeedback.type === 'good' && <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />}
              {formFeedback.type === 'warning' && <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />}
              {formFeedback.type === 'info' && <Zap className="w-5 h-5 text-sky-600 shrink-0" />}
              <span>Live Form Guidance</span>
            </div>
            <p className="text-base font-extrabold leading-snug">
              {formFeedback.message}
            </p>
          </div>

          {/* Rep-Counting State Machine Status Card */}
          <div className="bg-white p-6 rounded-3xl border-2 border-slate-200 shadow-md space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-black text-slate-900 flex items-center gap-2">
                <Activity className="w-5 h-5 text-teal-600" />
                Rep Cycle Phase
              </h2>
              <span className="text-xs font-bold text-slate-500">
                Phase {repPhaseState === 'REST' ? '1/4' : repPhaseState === 'ECCENTRIC' ? '2/4' : repPhaseState === 'PEAK_CONTRACTION' ? '3/4' : '4/4'}
              </span>
            </div>

            {/* 4-Step State Machine Indicator */}
            <div className="grid grid-cols-4 gap-1.5 text-center text-[11px] font-extrabold">
              <div className={`p-2 rounded-xl border-2 transition-all ${repPhaseState === 'REST' ? 'bg-slate-900 text-white border-slate-900 shadow-sm' : 'bg-slate-50 text-slate-400 border-slate-200'
                }`}>
                1. Rest
              </div>
              <div className={`p-2 rounded-xl border-2 transition-all ${repPhaseState === 'ECCENTRIC' ? 'bg-sky-600 text-white border-sky-600 shadow-sm animate-pulse' : 'bg-slate-50 text-slate-400 border-slate-200'
                }`}>
                2. Extend
              </div>
              <div className={`p-2 rounded-xl border-2 transition-all ${repPhaseState === 'PEAK_CONTRACTION' ? 'bg-amber-500 text-slate-950 border-amber-500 shadow-sm' : 'bg-slate-50 text-slate-400 border-slate-200'
                }`}>
                3. Peak
              </div>
              <div className={`p-2 rounded-xl border-2 transition-all ${repPhaseState === 'CONCENTRIC' ? 'bg-teal-600 text-white border-teal-600 shadow-sm' : 'bg-slate-50 text-slate-400 border-slate-200'
                }`}>
                4. Lower
              </div>
            </div>

            {/* Angle Progress Bar towards target */}
            <div className="space-y-1.5 pt-1">
              <div className="flex justify-between text-xs font-bold text-slate-600">
                <span>Angle: <strong>{currentAngle}°</strong></span>
                <span>Target: <strong>{thresholds.target}°</strong></span>
              </div>
              <div className="w-full bg-slate-100 h-3 rounded-full overflow-hidden border border-slate-200">
                <div
                  className="h-full bg-teal-600 transition-all duration-150"
                  style={{ width: `${Math.min(100, Math.max(0, (currentAngle / thresholds.target) * 100))}%` }}
                />
              </div>
            </div>
          </div>

          {/* Reps Log List */}
          <div className="bg-white p-6 rounded-3xl border-2 border-slate-200 shadow-md space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                <Award className="w-4 h-4 text-amber-500" />
                Session Reps Log ({repLogs.length})
              </h2>
              {repLogs.length > 0 && (
                <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md">
                  Avg: {avgPeak}°
                </span>
              )}
            </div>

            {repLogs.length === 0 ? (
              <div className="py-6 text-center text-slate-400 text-xs font-semibold">
                No completed reps yet. Extend your limb to peak contraction and return to rest to record your first repetition!
              </div>
            ) : (
              <div className="max-h-48 overflow-y-auto space-y-2 pr-1">
                {repLogs.slice().reverse().map((rep) => (
                  <div
                    key={rep.repNumber}
                    className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-full bg-slate-200 text-slate-800 font-bold flex items-center justify-center text-[11px]">
                        {rep.repNumber}
                      </span>
                      <div>
                        <strong className="text-slate-900">Peak: {rep.peakAngle}°</strong>
                        <span className="text-slate-500 text-[11px] block">ROM: {rep.romRange}°</span>
                      </div>
                    </div>

                    <div className="text-right">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${rep.targetMet ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                        }`}>
                        {rep.targetMet ? 'Target Met ✓' : 'Below Target'}
                      </span>
                      <span className="text-slate-400 text-[10px] block mt-0.5">{rep.timestamp}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Tracking Diagnostics Card */}
          <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 text-xs font-semibold text-slate-600 flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>Confidence: <strong>{trackingConfidence}%</strong></span>
            </div>
            <span>Joints: <strong>{detectedLandmarksCount}/33</strong></span>
          </div>

        </div>

      </div>

      {/* ==================================================================== */}
      {/* 6. Session Summary & AI Analysis Modal */}
      {/* ==================================================================== */}
      {isSummaryOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/75 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 sm:p-8 shadow-2xl border-2 border-slate-200 space-y-6 max-h-[90vh] overflow-y-auto animate-in zoom-in-95 duration-200">

            {/* Header with On-Chain Verified Badge */}
            <div className="text-center space-y-2">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-300 text-xs font-black uppercase tracking-wider">
                <ShieldCheck className="w-3.5 h-3.5 text-indigo-600" />
                <span>Subscription Active</span>
              </div>


              <div className="w-16 h-16 rounded-3xl bg-teal-100 text-teal-800 flex items-center justify-center mx-auto border-2 border-teal-300">
                <CheckCircle2 className="w-10 h-10" />
              </div>
              <h2 className="text-3xl font-black text-slate-900">Workout Recorded!</h2>
              <p className="text-slate-500 text-sm font-medium">
                {thresholds.name} • Saved to Database • {sessionMinutes}m {sessionSeconds}s Duration
              </p>
            </div>

            {/* AI Recovery Score & Movement Telemetry Card */}
            {movementAnalysis && (
              <div className="bg-gradient-to-br from-teal-900 via-slate-900 to-emerald-950 text-white p-6 rounded-3xl border-2 border-teal-500/50 shadow-xl space-y-5">
                <div className="flex items-center justify-between border-b border-teal-700/50 pb-4">
                  <div>
                    <span className="text-xs font-extrabold uppercase tracking-wider text-teal-300 flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-teal-300" /> AI Kinematic Recovery Index
                    </span>
                    <h3 className="text-xl font-black text-white mt-0.5">
                      {movementAnalysis.clinicalInsights.headline}
                    </h3>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-4xl sm:text-5xl font-black text-teal-300 leading-none">
                      {movementAnalysis.recoveryScore}
                      <span className="text-lg font-bold text-teal-400/80">/100</span>
                    </div>
                    <span className="inline-block mt-1 px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                      {movementAnalysis.qualityGrade}
                    </span>
                  </div>
                </div>

                {/* Sub-Metric Cards */}
                <div className="grid grid-cols-3 gap-3">
                  <div className="bg-white/10 backdrop-blur-md p-3 rounded-2xl border border-white/15 text-center">
                    <span className="text-[11px] font-bold text-teal-200 block">ROM Consistency</span>
                    <span className="text-2xl font-black text-white mt-0.5">
                      {movementAnalysis.romMetrics.romConsistencyPercentage}%
                    </span>
                  </div>

                  <div className="bg-white/10 backdrop-blur-md p-3 rounded-2xl border border-white/15 text-center">
                    <span className="text-[11px] font-bold text-teal-200 block">Trajectory Smoothness</span>
                    <span className="text-2xl font-black text-white mt-0.5">
                      {movementAnalysis.kinematics.smoothnessScore}%
                    </span>
                  </div>

                  <div className="bg-white/10 backdrop-blur-md p-3 rounded-2xl border border-white/15 text-center">
                    <span className="text-[11px] font-bold text-teal-200 block">Posture / Symmetry</span>
                    <span className="text-2xl font-black text-white mt-0.5">
                      {movementAnalysis.kinematics.compensationIndex}%
                    </span>
                  </div>
                </div>

                {/* Clinical Assessment */}
                <div className="bg-teal-950/70 p-4 rounded-2xl border border-teal-700/60 space-y-2 text-xs">
                  <p className="text-teal-100 leading-relaxed font-medium">
                    {movementAnalysis.clinicalInsights.summary}
                  </p>
                  {movementAnalysis.clinicalInsights.actionableFeedback.length > 0 && (
                    <div className="pt-2 border-t border-teal-800/60 space-y-1">
                      <span className="font-bold text-teal-300 uppercase tracking-wide block">
                        Actionable Tele-Rehab Feedback:
                      </span>
                      <ul className="list-disc list-inside space-y-1 text-slate-200">
                        {movementAnalysis.clinicalInsights.actionableFeedback.map((tip, idx) => (
                          <li key={idx}>{tip}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Standard Summary Stat Tiles */}
            <div className="grid grid-cols-3 gap-3">
              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 text-center">
                <span className="text-xs text-slate-500 font-bold block">Total Reps</span>
                <span className="text-3xl font-black text-slate-900">{totalReps}</span>
              </div>

              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 text-center">
                <span className="text-xs text-slate-500 font-bold block">Avg Peak Angle</span>
                <span className="text-3xl font-black text-teal-700">{avgPeak}°</span>
              </div>

              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 text-center">
                <span className="text-xs text-slate-500 font-bold block">Target Met</span>
                <span className="text-3xl font-black text-emerald-600">
                  {targetMetCount} <span className="text-sm font-bold text-slate-400">/ {totalReps}</span>
                </span>
              </div>
            </div>

            {/* Rep Breakdown */}
            {totalReps > 0 && (
              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-2">
                <h3 className="text-xs font-bold text-slate-600 uppercase tracking-wide">Repetition Breakdown:</h3>
                <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
                  {repLogs.map((r) => (
                    <div key={r.repNumber} className="bg-white p-2 rounded-xl border border-slate-200 flex items-center justify-between text-xs font-semibold">
                      <span>Rep #{r.repNumber}</span>
                      <span>Peak: <strong>{r.peakAngle}°</strong> (ROM: {r.romRange}°)</span>
                      <span className={r.targetMet ? 'text-emerald-700 font-bold' : 'text-amber-700 font-bold'}>
                        {r.targetMet ? '✓ Met Goal' : 'Below Target'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setIsSummaryOpen(false);
                  setRepCount(0);
                  repLogsRef.current = [];
                  setRepLogs([]);
                  setMovementAnalysis(null);
                  setVerifiedTxnId(null);
                  setIsPaused(false);
                  startCamera();
                }}
                className="w-1/2 min-h-[52px] rounded-2xl border-2 border-slate-300 text-slate-700 font-bold hover:bg-slate-100 transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" /> Start Again
              </button>

              <button
                type="button"
                onClick={() => navigate('/patient/dashboard?session_recorded=true')}
                className="w-1/2 min-h-[52px] rounded-2xl bg-teal-600 hover:bg-teal-700 text-white font-black transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Done & Return</span>
                <ChevronRight className="w-4 h-4 stroke-[3]" />
              </button>
            </div>

          </div>
        </div>
      )}
      <PaymentMethodSelector
        isOpen={isMethodSelectorOpen}
        onClose={() => setIsMethodSelectorOpen(false)}
        onSelect={processPaymentAndAnalysis}
        onPayLater={handlePayLater}
      />

      <WalletConnectPrompt
        isOpen={isWalletPromptOpen}
        onClose={() => setIsWalletPromptOpen(false)}
        onConnected={() => executeAnalysisCall('web3')}
      />

      {/* Subtle toast for background payment */}
      {showPaymentToast && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white px-4 py-3 rounded-2xl shadow-xl border border-slate-700 flex items-center gap-3 animate-in slide-in-from-bottom-5 fade-in duration-300">
          <div className="w-8 h-8 rounded-full bg-emerald-500/20 flex items-center justify-center border border-emerald-500/30">
            <CheckCircle2 className="w-5 h-5 text-emerald-400" />
          </div>
          <div>
            <p className="text-sm font-bold">Payment Sent</p>
            <p className="text-xs text-slate-400">{SESSION_FEE_DISPLAY} sent securely to doctor</p>
          </div>
        </div>
      )}

    </main>
  );
};

export default ExerciseSessionPage;
