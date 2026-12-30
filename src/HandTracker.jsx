
import { useEffect, useRef, useState } from 'react';

import {
  FilesetResolver,
  HandLandmarker,
  FaceLandmarker,
} from '@mediapipe/tasks-vision';

/* =================================
   HAND DISTANCE HELPERS
================================= */

function distance3D(a, b) {
  return Math.hypot(
    a.x - b.x,
    a.y - b.y,
    a.z - b.z
  );
}

function getNormalizedPinchDistance(landmarks) {
  const pinch = distance3D(landmarks[4], landmarks[8]);
  const palm = distance3D(landmarks[0], landmarks[9]);

  return pinch / Math.max(palm, 0.001);
}

/* =================================
   FINGER EXTENSION DETECTION
================================= */

function getFingerRatio(landmarks, tipIndex, pipIndex) {
  const wrist = landmarks[0];
  const tip = landmarks[tipIndex];
  const pip = landmarks[pipIndex];

  const tipDistance = distance3D(wrist, tip);
  const pipDistance = distance3D(wrist, pip);

  return tipDistance / Math.max(pipDistance, 0.001);
}

function isFingerExtended(landmarks, tipIndex, pipIndex) {
  return getFingerRatio(landmarks, tipIndex, pipIndex) > 1.18;
}

function isThumbExtended(landmarks) {
  const wrist = landmarks[0];
  const thumbTip = landmarks[4];
  const thumbJoint = landmarks[3];

  const tipDistance = distance3D(wrist, thumbTip);
  const jointDistance = distance3D(wrist, thumbJoint);

  return tipDistance / Math.max(jointDistance, 0.001) > 1.12;
}

/* =================================
   GESTURE DETECTION
================================= */

function detectGesture(landmarks) {
  const pinchDistance = getNormalizedPinchDistance(landmarks);

  if (pinchDistance < 0.36) return 'PINCH';

  const index = isFingerExtended(landmarks, 8, 6);
  const middle = isFingerExtended(landmarks, 12, 10);
  const ring = isFingerExtended(landmarks, 16, 14);
  const pinky = isFingerExtended(landmarks, 20, 18);
  const thumb = isThumbExtended(landmarks);

  if (index && !middle && !ring && !pinky) return 'POINT';

  if (index && middle && ring && pinky && thumb) {
    return 'OPEN PALM';
  }

  return 'OTHER';
}

/* =================================
   EXPERIMENTAL GAZE ESTIMATION
================================= */

function getGazeEstimate(face) {
  if (!face || face.length < 478) return null;

  const leftIris = face[468];
  const rightIris = face[473];

  const leftMinX = Math.min(face[33].x, face[133].x);
  const leftMaxX = Math.max(face[33].x, face[133].x);

  const rightMinX = Math.min(face[362].x, face[263].x);
  const rightMaxX = Math.max(face[362].x, face[263].x);

  const leftWidth = leftMaxX - leftMinX;
  const rightWidth = rightMaxX - rightMinX;

  if (leftWidth < 0.001 || rightWidth < 0.001) return null;

  const leftX = (leftIris.x - leftMinX) / leftWidth;
  const rightX = (rightIris.x - rightMinX) / rightWidth;

  const leftHeight = face[145].y - face[159].y;
  const rightHeight = face[374].y - face[386].y;

  if (
    Math.abs(leftHeight) < 0.001 ||
    Math.abs(rightHeight) < 0.001
  ) return null;

  const leftY = (leftIris.y - face[159].y) / leftHeight;
  const rightY = (rightIris.y - face[386].y) / rightHeight;

  return {
    x: (leftX + rightX) / 2,
    y: (leftY + rightY) / 2,
  };
}

/* =================================
   HAND TRACKER
================================= */

function HandTracker({ onHandData, onCameraStream }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  const landmarkerRef = useRef(null);
  const faceLandmarkerRef = useRef(null);

  const animationRef = useRef(null);
  const callbackRef = useRef(onHandData);
  const streamCallbackRef = useRef(onCameraStream);

  const [status, setStatus] = useState('Loading hand tracking...');

  const [handData, setHandData] = useState({
    handCount: 0,
    gestures: [],
    positions: [],
    indexTips: [],
    distance: 0,
    pinchDistances: [],
    fingerRatios: [],
    faceDetected: false,
    gaze: null,
  });

  useEffect(() => {
    callbackRef.current = onHandData;
    streamCallbackRef.current = onCameraStream;
  }, [onHandData, onCameraStream]);

  /* =================================
     START CAMERA AND MEDIAPIPE
  ================================= */

  useEffect(() => {
    let active = true;

    async function startTracking() {
      try {
        setStatus('Requesting camera access...');

        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: 640,
            height: 480,
            facingMode: 'user',
          },
          audio: false,
        });

        if (!active) {
          stream.getTracks().forEach(track => track.stop());
          return;
        }

        streamRef.current = stream;
        streamCallbackRef.current?.(stream);

        const video = videoRef.current;

        if (!video) {
          throw new Error('Camera video element unavailable');
        }

        video.srcObject = stream;
        await video.play();

        setStatus('Loading AI vision models...');

        const vision = await FilesetResolver.forVisionTasks(
          'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm'
        );

        const landmarker = await HandLandmarker.createFromOptions(
          vision,
          {
            baseOptions: {
              modelAssetPath:
                'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
              delegate: 'GPU',
            },
            runningMode: 'VIDEO',
            numHands: 2,
          }
        );

        if (!active) {
          landmarker.close();
          return;
        }

        landmarkerRef.current = landmarker;

        setStatus('Loading eye tracking...');

        const faceLandmarker = await FaceLandmarker.createFromOptions(
          vision,
          {
            baseOptions: {
              modelAssetPath:
                'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
              delegate: 'GPU',
            },
            runningMode: 'VIDEO',
            numFaces: 1,
            outputFaceBlendshapes: false,
          }
        );

        if (!active) {
          faceLandmarker.close();
          landmarker.close();
          return;
        }

        faceLandmarkerRef.current = faceLandmarker;

        setStatus('Hand and eye tracking active');

        /* DETECTION LOOP */

        function detectHands() {
          if (!active || !videoRef.current) return;

          const currentVideo = videoRef.current;

          if (currentVideo.readyState >= 2) {
            const timestamp = performance.now();

            const result = landmarker.detectForVideo(
              currentVideo,
              timestamp
            );

            const hands = result.landmarks || [];

            const gestures = hands.map(detectGesture);

            const positions = hands.map(landmarks => ({
              x: landmarks[9].x,
              y: landmarks[9].y,
            }));

            const indexTips = hands.map(landmarks => ({
              x: landmarks[8].x,
              y: landmarks[8].y,
            }));

            const pinchDistances = hands.map(
              getNormalizedPinchDistance
            );

            const fingerRatios = hands.map(landmarks => ({
              index: getFingerRatio(landmarks, 8, 6),
              middle: getFingerRatio(landmarks, 12, 10),
              ring: getFingerRatio(landmarks, 16, 14),
              pinky: getFingerRatio(landmarks, 20, 18),
            }));

            let distance = 0;

            if (positions.length === 2) {
              distance = Math.hypot(
                positions[0].x - positions[1].x,
                positions[0].y - positions[1].y
              );
            }

            const faceResult = faceLandmarker.detectForVideo(
              currentVideo,
              timestamp
            );

            const faces = faceResult.faceLandmarks || [];
            const faceDetected = faces.length > 0;

            const gaze = faceDetected
              ? getGazeEstimate(faces[0])
              : null;

            const newData = {
              handCount: hands.length,
              gestures,
              positions,
              indexTips,
              distance,
              pinchDistances,
              fingerRatios,
              faceDetected,
              gaze,
            };

            setHandData(newData);
            callbackRef.current?.(newData);
          }

          animationRef.current = requestAnimationFrame(detectHands);
        }

        detectHands();

      } catch (error) {
        console.error('Tracking error:', error);

        if (active) {
          setStatus(`Tracking failed: ${error.message}`);
        }
      }
    }

    startTracking();

    return () => {
      active = false;

      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }

      landmarkerRef.current?.close();
      faceLandmarkerRef.current?.close();

      landmarkerRef.current = null;
      faceLandmarkerRef.current = null;

      streamRef.current?.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    };
  }, []);

  return (
    <div
      style={{
        position: 'fixed',
        bottom: '20px',
        left: '20px',
        width: '260px',
        maxHeight: '75vh',
        overflowY: 'auto',
        padding: '12px',
        background: 'rgba(12, 7, 24, 0.94)',
        border: '1px solid rgba(190, 140, 255, 0.35)',
        borderRadius: '14px',
        color: '#eee',
        zIndex: 100,
        fontFamily: 'sans-serif',
        fontSize: '13px',
      }}
    >
      <video
        id="hand-tracker-video"
        ref={videoRef}
        autoPlay
        muted
        playsInline
        style={{
          width: '100%',
          borderRadius: '9px',
          transform: 'scaleX(-1)',
        }}
      />

      <p style={{ marginTop: '10px' }}>Status: {status}</p>

      <p style={{ color: '#cba5ff' }}>
        Hands detected: {handData.handCount}
      </p>

      <div style={{
        marginTop: '10px',
        padding: '8px',
        background: 'rgba(190, 140, 255, 0.10)',
        borderRadius: '8px',
      }}>
        <p style={{ color: '#cba5ff' }}>HAND GESTURES</p>

        {handData.gestures.length === 0
          ? <p>Show your hand to the camera.</p>
          : handData.gestures.map((gesture, index) => (
              <p
                key={index}
                style={{
                  color:
                    gesture === 'OPEN PALM' ? '#86efac'
                    : gesture === 'PINCH' ? '#f9a8d4'
                    : gesture === 'POINT' ? '#67e8f9'
                    : '#d8b4fe',
                  fontWeight: 'bold',
                }}
              >
                Hand {index + 1}: {gesture}
              </p>
            ))}
      </div>

      <div style={{
        marginTop: '10px',
        padding: '8px',
        background: 'rgba(103, 232, 249, 0.08)',
        borderRadius: '8px',
      }}>
        <p style={{ color: '#67e8f9' }}>POINT DETECTOR</p>

        {handData.fingerRatios.map((ratios, index) => (
          <div key={index}>
            {Object.entries(ratios).map(([finger, ratio]) => (
              <p key={finger}>
                {finger}: {ratio.toFixed(2)}
                {ratio > 1.18 ? ' — EXTENDED' : ' — FOLDED'}
              </p>
            ))}
          </div>
        ))}
      </div>

      <div style={{
        marginTop: '10px',
        padding: '8px',
        background: 'rgba(249, 168, 212, 0.10)',
        borderRadius: '8px',
      }}>
        <p style={{ color: '#f9a8d4' }}>PINCH DETECTOR</p>

        {handData.pinchDistances.length === 0
          ? <p>Waiting for hand...</p>
          : handData.pinchDistances.map((distance, index) => (
              <div key={index}>
                <p>Hand {index + 1} normalized distance:</p>

                <p style={{
                  fontSize: '16px',
                  fontWeight: 'bold',
                }}>
                  {distance.toFixed(4)}
                </p>

                <p style={{
                  color: distance < 0.36 ? '#86efac' : '#fbbf24',
                }}>
                  {distance < 0.36
                    ? 'PINCH DETECTED'
                    : 'FINGERS RELEASED'}
                </p>
              </div>
            ))}
      </div>

      <div style={{ marginTop: '10px' }}>
        <p style={{ color: '#cba5ff' }}>HAND POSITION</p>

        {handData.positions.map((hand, index) => (
          <p key={index}>
            Hand {index + 1}: X {hand.x.toFixed(3)} | Y {hand.y.toFixed(3)}
          </p>
        ))}
      </div>

      <p style={{ marginTop: '10px' }}>
        Two-hand distance: {handData.distance.toFixed(3)}
      </p>

      <div style={{
        marginTop: '10px',
        padding: '8px',
        background: 'rgba(103, 232, 249, 0.10)',
        borderRadius: '8px',
      }}>
        <p style={{ color: '#67e8f9' }}>EYE TRACKING</p>

        <p>
          Face: {handData.faceDetected ? 'DETECTED' : 'NOT DETECTED'}
        </p>

        {handData.gaze ? (
          <>
            <p>Gaze X: {handData.gaze.x.toFixed(3)}</p>
            <p>Gaze Y: {handData.gaze.y.toFixed(3)}</p>
          </>
        ) : (
          <p>Waiting for eye landmarks...</p>
        )}
      </div>

      <div style={{
        marginTop: '10px',
        borderTop: '1px solid rgba(255,255,255,0.15)',
        paddingTop: '8px',
      }}>
        <p>
          Camera control:{' '}
          {handData.gestures.includes('OPEN PALM') ? 'ACTIVE' : 'WAITING'}
        </p>

        <p>
          Planet targeting:{' '}
          {handData.gestures.includes('POINT') ? 'ACTIVE' : 'WAITING'}
        </p>

        <p>
          Cosmic energy:{' '}
          {handData.gestures.includes('PINCH') ? 'ACTIVATED' : 'INACTIVE'}
        </p>
      </div>
    </div>
  );
}

export default HandTracker;
