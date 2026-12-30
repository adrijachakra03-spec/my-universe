
import { useEffect, useRef, useState } from 'react';
import * as WebGazerModule from 'webgazer';

import './EyeTracker.css';

const webgazer = WebGazerModule.default ?? WebGazerModule;

function EyeTracker({ onGaze }) {
  const [status, setStatus] = useState('INITIALIZING');
  const [gaze, setGaze] = useState(null);
  const [predictionCount, setPredictionCount] = useState(0);
  const [callbackCount, setCallbackCount] = useState(0);

  const [panelPosition, setPanelPosition] = useState({
    x: 18,
    y: 14,
  });

  const callbackRef = useRef(onGaze);
  const smoothRef = useRef(null);
  const lastUpdateRef = useRef(0);
  const dragRef = useRef(null);

  useEffect(() => {
    callbackRef.current = onGaze;
  }, [onGaze]);

  /* =================================
     PANEL DRAGGING
  ================================= */

  const handlePointerDown = (e) => {
    if (e.button !== 0) return;

    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);

    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      initialX: panelPosition.x,
      initialY: panelPosition.y,
    };
  };

  const handlePointerMove = (e) => {
    if (!dragRef.current) return;

    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;

    const panel = document.querySelector('.eye-status');

    const width = panel?.offsetWidth || 300;
    const height = panel?.offsetHeight || 150;

    setPanelPosition({
      x: Math.max(
        0,
        Math.min(
          window.innerWidth - width,
          dragRef.current.initialX + dx
        )
      ),
      y: Math.max(
        0,
        Math.min(
          window.innerHeight - height,
          dragRef.current.initialY + dy
        )
      ),
    });
  };

  const handlePointerUp = (e) => {
    dragRef.current = null;

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  /* =================================
     WEBGAZER INITIALIZATION
  ================================= */

  useEffect(() => {
    let active = true;
    let beginCompleted = false;

    const startTracking = async () => {
      try {
        if (!webgazer || typeof webgazer.begin !== 'function') {
          throw new Error(
            'WebGazer initialization failed. Check the package import.'
          );
        }

        setStatus('CONFIGURING EYE TRACKER');

        smoothRef.current = null;
        lastUpdateRef.current = 0;

        webgazer.showVideo(false);
        webgazer.showFaceOverlay(false);
        webgazer.showFaceFeedbackBox(false);
        webgazer.showPredictionPoints(false);

        webgazer.setGazeListener((data) => {
          if (!active || !data) return;

          setCallbackCount((count) => count + 1);

          if (
            !Number.isFinite(data.x) ||
            !Number.isFinite(data.y)
          ) {
            return;
          }

          const x = Math.max(
            0,
            Math.min(window.innerWidth, data.x)
          );

          const y = Math.max(
            0,
            Math.min(window.innerHeight, data.y)
          );

          const previous = smoothRef.current;

          const point = previous
            ? {
                x: previous.x + (x - previous.x) * 0.16,
                y: previous.y + (y - previous.y) * 0.16,
              }
            : { x, y };

          smoothRef.current = point;

          const now = performance.now();

          if (now - lastUpdateRef.current >= 16) {
            lastUpdateRef.current = now;

            setGaze({ ...point });
            setPredictionCount((count) => count + 1);
          }

          callbackRef.current?.(point);
          setStatus('TRACKING');
        });

        setStatus('STARTING CAMERA');

        await webgazer.begin();

        beginCompleted = true;

        if (!active) {
          webgazer.end();
          return;
        }

        setStatus('WAITING FOR EYE DETECTION');

        console.log('WEBGAZER STARTED SUCCESSFULLY');

      } catch (error) {
        console.error('WEBGAZER ERROR:', error);

        if (active) {
          setStatus(`ERROR: ${error.message}`);
        }
      }
    };

    startTracking();

    return () => {
      active = false;

      try {
        webgazer.clearGazeListener();

        // Also clean up if begin() finishes after this effect is removed.
        if (beginCompleted) {
          webgazer.end();
        }
      } catch (error) {
        console.error('WebGazer cleanup error:', error);
      }
    };
  }, []);

  return (
    <>
      {/* DRAGGABLE NEURAL GAZE PANEL */}

      <div
        className="eye-status"
        style={{
          position: 'fixed',
          left: `${panelPosition.x}px`,
          top: `${panelPosition.y}px`,
          right: 'auto',
          bottom: 'auto',
          zIndex: 2147483646,
          pointerEvents: 'auto',
        }}
      >
        <div
          className="eye-status-header"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          style={{
            cursor: 'move',
            userSelect: 'none',
            pointerEvents: 'auto',
            touchAction: 'none',
          }}
        >
          <span
            className={`eye-status-indicator ${
              status === 'TRACKING' ? 'active' : ''
            }`}
          />

          <span>NEURAL GAZE SYSTEM · DRAG</span>
        </div>

        <div className="eye-status-main">
          {status}
        </div>

        <div className="eye-coordinates">
          {gaze
            ? `X: ${Math.round(gaze.x)} | Y: ${Math.round(gaze.y)}`
            : 'AWAITING GAZE DATA'}
        </div>

        <div className="eye-coordinates">
          PREDICTIONS: {predictionCount}
        </div>

        <div className="eye-coordinates">
          CALLBACKS: {callbackCount}
        </div>
      </div>

      {/* MOVING GAZE DOT */}

      {gaze && (
        <div
          style={{
            position: 'fixed',
            left: `${gaze.x}px`,
            top: `${gaze.y}px`,
            width: '25px',
            height: '25px',
            backgroundColor: '#ff0000',
            border: '3px solid white',
            borderRadius: '50%',
            boxShadow: '0 0 20px red',
            zIndex: 2147483647,
            transform: 'translate(-50%, -50%)',
            pointerEvents: 'none',
            willChange: 'left, top',
          }}
        />
      )}

      {/* HOLOGRAPHIC RETICLE */}

      {gaze && (
        <div
          className="gaze-reticle"
          style={{
            position: 'fixed',
            left: `${gaze.x}px`,
            top: `${gaze.y}px`,
            pointerEvents: 'none',
            zIndex: 2147483645,
            transform: 'translate(-50%, -50%)',
          }}
        >
          <div className="gaze-outer-ring" />
          <div className="gaze-inner-ring" />
          <div className="gaze-core" />
          <div className="gaze-crosshair horizontal" />
          <div className="gaze-crosshair vertical" />
        </div>
      )}
    </>
  );
}

export default EyeTracker;
