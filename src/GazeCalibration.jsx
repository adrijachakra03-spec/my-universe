
import { useEffect, useRef, useState } from 'react';
import './GazeCalibration.css';

const targets = [
  { x: 50, y: 50, name: 'CENTRE' },
  { x: 12, y: 50, name: 'LEFT' },
  { x: 88, y: 50, name: 'RIGHT' },
  { x: 50, y: 12, name: 'TOP' },
  { x: 50, y: 88, name: 'BOTTOM' },
];

const REQUIRED_READINGS = 30;
const STABILITY_LIMIT = 0.035;

function GazeCalibration({ gaze, onComplete }) {
  const [active, setActive] = useState(false);
  const [current, setCurrent] = useState(0);
  const [samples, setSamples] = useState([]);
  const [readingCount, setReadingCount] = useState(0);
  const [status, setStatus] = useState('Look at the glowing target.');

  const gazeRef = useRef(gaze);
  const readingsRef = useRef([]);
  const previousGazeRef = useRef(null);
  const stableCountRef = useRef(0);
  const completedRef = useRef(false);
  const currentRef = useRef(0);
  const samplesRef = useRef([]);

  gazeRef.current = gaze;

  function startCalibration() {
    readingsRef.current = [];
    samplesRef.current = [];
    previousGazeRef.current = null;
    stableCountRef.current = 0;
    completedRef.current = false;
    currentRef.current = 0;

    setSamples([]);
    setCurrent(0);
    setReadingCount(0);
    setStatus('Look at the glowing target.');
    setActive(true);
  }

  useEffect(() => {
    if (!active) return;

    const interval = setInterval(() => {
      const point = gazeRef.current;

      if (!point || completedRef.current) {
        setStatus('Face the camera so your eyes can be detected.');
        return;
      }

      const previous = previousGazeRef.current;

      const stable = previous &&
        Math.abs(point.x - previous.x) < STABILITY_LIMIT &&
        Math.abs(point.y - previous.y) < STABILITY_LIMIT;

      previousGazeRef.current = { x: point.x, y: point.y };

      if (!stable) {
        readingsRef.current = [];
        stableCountRef.current = 0;
        setReadingCount(0);
        setStatus('Keep looking steadily at the target.');
        return;
      }

      stableCountRef.current += 1;
      readingsRef.current.push({ x: point.x, y: point.y });

      setReadingCount(readingsRef.current.length);
      setStatus('Great! Hold your gaze steady.');

      if (readingsRef.current.length < REQUIRED_READINGS) return;

      const readings = readingsRef.current;

      const averageX =
        readings.reduce((sum, item) => sum + item.x, 0) /
        readings.length;

      const averageY =
        readings.reduce((sum, item) => sum + item.y, 0) /
        readings.length;

      const target = targets[currentRef.current];

      const newPoint = {
        screenX: target.x / 100,
        screenY: target.y / 100,
        gazeX: averageX,
        gazeY: averageY,
        readings: readings.length,
      };

      const updated = [...samplesRef.current, newPoint];

      samplesRef.current = updated;
      readingsRef.current = [];
      previousGazeRef.current = null;
      stableCountRef.current = 0;

      setSamples(updated);
      setReadingCount(0);

      if (currentRef.current === targets.length - 1) {
        completedRef.current = true;
        setActive(false);
        setStatus('Calibration complete!');
        onComplete?.(updated);
      } else {
        currentRef.current += 1;
        setCurrent(currentRef.current);
        setStatus('Look at the next glowing target.');
      }
    }, 100);

    return () => clearInterval(interval);
  }, [active, onComplete]);

  const target = targets[current];

  return (
    <>
      {!active && (
        <button
          className="gaze-calibration-start"
          onClick={startCalibration}
        >
          {samples.length === 5 ? 'Recalibrate Gaze' : 'Calibrate Gaze'}
        </button>
      )}

      {active && (
        <div className="gaze-calibration-overlay">
          <div className="gaze-calibration-heading">
            <p>GAZE CALIBRATION</p>
            <span>POINT {current + 1} / {targets.length}</span>
          </div>

          <div
            className="gaze-target"
            style={{
              left: `${target.x}%`,
              top: `${target.y}%`,
            }}
          >
            <div className="gaze-target-ring" />
            <div className="gaze-target-core" />
          </div>

          <div className="gaze-calibration-instructions">
            <p>{target.name}</p>

            <span>{status}</span>

            <div className="gaze-calibration-progress">
              <div
                style={{
                  width: `${(readingCount / REQUIRED_READINGS) * 100}%`,
                }}
              />
            </div>

            <span className="gaze-space-hint">
              Keep your head still and look directly at the target.
            </span>
          </div>
        </div>
      )}

      {!active && samples.length === 5 && (
        <div className="gaze-calibration-success">
          GAZE CALIBRATION COMPLETE
        </div>
      )}
    </>
  );
}

export default GazeCalibration;
