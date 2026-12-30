import { useRef, useState, useMemo, useCallback } from 'react';
import './App.css';
import * as THREE from 'three';

import VoiceControl from './VoiceControl';
import EyeTracker from './EyeTracker';

import {
  Canvas,
  useFrame,
  useThree,
} from '@react-three/fiber';

import HandTracker from './HandTracker.jsx';
import CosmicBackground from './CosmicBackground.jsx';
import PlanetInteraction from './PlanetInteraction.jsx';
import PlanetEnvironment from './PlanetEnvironment.jsx';

/* =================================
   SHARED SHADERS
================================= */

const vertexShader = `
  varying vec3 vNormal;
  varying vec3 vPosition;
  varying vec3 vViewPosition;

  void main() {
    vec4 mvPosition =
      modelViewMatrix * vec4(position, 1.0);

    vNormal = normalize(normalMatrix * normal);
    vPosition = position;
    vViewPosition = -mvPosition.xyz;

    gl_Position = projectionMatrix * mvPosition;
  }
`;

const noiseFunctions = `
  float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;

    return fract(
      p.x * p.y * p.z *
      (p.x + p.y + p.z)
    );
  }

  float noise(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);

    f = f * f * (3.0 - 2.0 * f);

    return mix(
      mix(
        mix(hash(i), hash(i + vec3(1.0,0.0,0.0)), f.x),
        mix(hash(i + vec3(0.0,1.0,0.0)), hash(i + vec3(1.0,1.0,0.0)), f.x),
        f.y
      ),
      mix(
        mix(hash(i + vec3(0.0,0.0,1.0)), hash(i + vec3(1.0,0.0,1.0)), f.x),
        mix(hash(i + vec3(0.0,1.0,1.0)), hash(i + vec3(1.0,1.0,1.0)), f.x),
        f.y
      ),
      f.z
    );
  }

  float fbm(vec3 p) {
    float value = 0.0;
    float amplitude = 0.5;

    for (int i = 0; i < 5; i++) {
      value += amplitude * noise(p);
      p *= 2.0;
      amplitude *= 0.5;
    }

    return value;
  }
`;

/* =================================
   ALIEN PLANET
================================= */

function AlienPlanet() {
  const planetRef = useRef();
  const materialRef = useRef();
  const cloudMaterialRef = useRef();
  const moonOrbitRef = useRef();

  useFrame((state, delta) => {
    if (planetRef.current) {
      planetRef.current.rotation.y += delta * 0.045;
    }

    if (materialRef.current) {
      materialRef.current.uniforms.uTime.value =
        state.clock.elapsedTime;
    }

    if (cloudMaterialRef.current) {
      cloudMaterialRef.current.uniforms.uTime.value =
        state.clock.elapsedTime;
    }

    if (moonOrbitRef.current) {
      moonOrbitRef.current.rotation.y += delta * 0.18;
    }
  });

  return (
    <group
      name="alien-planet"
      ref={planetRef}
      position={[2.1, 0.9, 0]}
    >
      <mesh>
        <sphereGeometry args={[0.95, 128, 128]} />

        <shaderMaterial
          ref={materialRef}
          uniforms={{
            uTime: { value: 0 },
          }}
          vertexShader={vertexShader}
          fragmentShader={`
            uniform float uTime;

            varying vec3 vNormal;
            varying vec3 vPosition;
            varying vec3 vViewPosition;

            ${noiseFunctions}

            void main() {
              vec3 p = vPosition * 3.2;

              float warp = fbm(
                p + vec3(0.0, uTime * 0.025, 0.0)
              );

              float pattern = fbm(p + warp * 2.0);

              vec3 deepBlue = vec3(0.035, 0.055, 0.20);
              vec3 violet = vec3(0.25, 0.10, 0.55);
              vec3 magenta = vec3(0.72, 0.20, 0.55);
              vec3 cyan = vec3(0.12, 0.55, 0.68);

              vec3 color = mix(
                deepBlue,
                violet,
                smoothstep(0.25, 0.65, pattern)
              );

              color = mix(
                color,
                magenta,
                smoothstep(0.48, 0.72, pattern + warp * 0.15)
              );

              color = mix(
                color,
                cyan,
                smoothstep(0.65, 0.82, warp) * 0.65
              );

              vec3 normal = normalize(vNormal);
              vec3 lightDir = normalize(vec3(-0.5, 0.6, 1.0));

              float diffuse = max(dot(normal, lightDir), 0.0);
              float lighting = 0.22 + diffuse * 0.85;

              color *= lighting;

              gl_FragColor = vec4(color, 1.0);
            }
          `}
        />
      </mesh>

      {/* FLOATING CLOUD LAYER */}

      <mesh scale={1.012}>
        <sphereGeometry args={[0.95, 128, 128]} />

        <shaderMaterial
          ref={cloudMaterialRef}
          transparent
          depthWrite={false}
          side={THREE.FrontSide}
          uniforms={{
            uTime: { value: 0 },
          }}
          vertexShader={vertexShader}
          fragmentShader={`
            uniform float uTime;

            varying vec3 vPosition;
            varying vec3 vNormal;
            varying vec3 vViewPosition;

            ${noiseFunctions}

            void main() {
              vec3 p = vPosition * 5.0;

              float movement = fbm(
                p + vec3(
                  uTime * 0.035,
                  uTime * 0.012,
                  -uTime * 0.02
                )
              );

              float detail = fbm(p * 2.0);

              float clouds = smoothstep(
                0.43,
                0.68,
                movement + detail * 0.18
              );

              vec3 pink = vec3(0.95, 0.30, 0.72);
              vec3 blue = vec3(0.25, 0.55, 1.0);

              vec3 cloudColor = mix(
                blue,
                pink,
                smoothstep(0.35, 0.75, movement)
              );

              vec3 normal = normalize(vNormal);
              vec3 viewDir = normalize(vViewPosition);

              float facing = max(dot(normal, viewDir), 0.0);
              float visibility = smoothstep(0.0, 0.35, facing);

              float alpha = clouds * 0.25 * visibility;

              gl_FragColor = vec4(cloudColor, alpha);
            }
          `}
        />
      </mesh>

      {/* ATMOSPHERIC GLOW */}

      <mesh scale={1.025}>
        <sphereGeometry args={[0.95, 128, 128]} />

        <shaderMaterial
          transparent
          side={THREE.BackSide}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          vertexShader={`
            varying vec3 vNormal;
            varying vec3 vViewPosition;

            void main() {
              vec4 mvPosition =
                modelViewMatrix * vec4(position, 1.0);

              vNormal = normalize(normalMatrix * normal);
              vViewPosition = -mvPosition.xyz;

              gl_Position = projectionMatrix * mvPosition;
            }
          `}
          fragmentShader={`
            varying vec3 vNormal;
            varying vec3 vViewPosition;

            void main() {
              vec3 normal = normalize(vNormal);
              vec3 viewDir = normalize(vViewPosition);

              float fresnel = 1.0 - abs(dot(normal, viewDir));
              float glow = pow(fresnel, 3.0);

              vec3 violet = vec3(0.45, 0.20, 1.0);
              vec3 pink = vec3(1.0, 0.25, 0.75);

              vec3 atmosphere = mix(
                violet,
                pink,
                smoothstep(0.2, 0.85, fresnel)
              );

              float alpha = glow * 0.12;

              gl_FragColor = vec4(atmosphere, alpha);
            }
          `}
        />
      </mesh>

      {/* ORBITING MOON */}

      <group ref={moonOrbitRef}>
        <mesh position={[1.50, 0, 0]}>
          <sphereGeometry args={[0.20, 96, 93]} />

          <meshStandardMaterial
            color="#b9b5d9"
            roughness={0.88}
            metalness={0.04}
            emissive="#29234f"
            emissiveIntensity={0.18}
          />
        </mesh>

        <pointLight
          position={[1.50, 0.15, 0.3]}
          color="#a99aff"
          intensity={0.5}
          distance={2}
        />
      </group>
    </group>
  );
}

/* =================================
   DISTANT PLANET + PINCH ARC
================================= */

function DistantPlanet({ pinchActive }) {
  const planetRef = useRef();
  const ringRef = useRef();
  const opacityRef = useRef(0);

  useFrame((state, delta) => {
    if (planetRef.current) {
      planetRef.current.rotation.y += delta * 0.045;
    }

    const cycle = state.clock.elapsedTime % 22;
    const active = cycle >= 13 && cycle <= 18;

    const fadeIn = Math.min(
      1,
      Math.max(0, (cycle - 13) / 1.1)
    );

    const fadeOut = Math.min(
      1,
      Math.max(0, (18 - cycle) / 1.2)
    );

    const automaticOpacity = active
      ? Math.min(fadeIn, fadeOut)
      : 0;

    const targetOpacity = pinchActive
      ? 1
      : automaticOpacity;

    opacityRef.current = THREE.MathUtils.damp(
      opacityRef.current,
      targetOpacity,
      3,
      delta
    );

    if (ringRef.current) {
      const opacity = opacityRef.current;

      ringRef.current.visible = opacity > 0.01;

      ringRef.current.scale.setScalar(0.96 + opacity * 0.06);

      ringRef.current.children.forEach((child) => {
        if (child.material) {
          child.material.opacity =
            opacity * (child.userData.sparkle ? 0.95 : 0.52);
        }
      });
    }
  });

  return (
    <group
      name="distant-planet"
      ref={planetRef}
      position={[-2.5, -1.15, -2.5]}
      rotation={[0.35, 0.2, -0.35]}
    >
      <group
        ref={ringRef}
        rotation={[0.95, 0.18, -0.28]}
        visible={false}
      >
        <mesh>
          <torusGeometry
            args={[0.76, 0.006, 8, 160, Math.PI * 1.72]}
          />

          <meshBasicMaterial
            color="#d9a4e8"
            transparent
            opacity={0}
            depthWrite={false}
          />
        </mesh>

        {[-2.65, -1.95, -1.15, -0.35, 0.55, 1.35, 2.15].map(
          (angle, index) => (
            <mesh
              key={index}
              position={[
                Math.cos(angle) * 0.76,
                Math.sin(angle) * 0.76,
                0,
              ]}
              userData={{ sparkle: true }}
            >
              <sphereGeometry
                args={[index % 3 === 0 ? 0.018 : 0.010, 10, 10]}
              />

              <meshBasicMaterial
                color="#f5d5ff"
                transparent
                opacity={0}
                depthWrite={false}
              />
            </mesh>
          )
        )}
      </group>

      <mesh>
        <sphereGeometry args={[0.52, 128, 128]} />

        <shaderMaterial
          vertexShader={`
            varying vec3 vNormal;
            varying vec3 vViewPosition;
            varying vec3 vPosition;

            void main() {
              vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);

              vNormal = normalize(normalMatrix * normal);
              vViewPosition = -mvPosition.xyz;
              vPosition = position;

              gl_Position = projectionMatrix * mvPosition;
            }
          `}
          fragmentShader={`
            varying vec3 vNormal;
            varying vec3 vViewPosition;
            varying vec3 vPosition;

            float hash(vec3 p) {
              return fract(
                sin(dot(p, vec3(127.1, 311.7, 74.7)))
                * 43758.5453
              );
            }

            float noise(vec3 p) {
              vec3 i = floor(p);
              vec3 f = fract(p);

              f = f * f * (3.0 - 2.0 * f);

              float a = hash(i);
              float b = hash(i + vec3(1.0, 0.0, 0.0));
              float c = hash(i + vec3(0.0, 1.0, 0.0));
              float d = hash(i + vec3(0.0, 0.0, 1.0));

              return mix(
                mix(a, b, f.x),
                mix(c, d, f.x),
                f.y
              );
            }

            void main() {
              vec3 p = vPosition * 5.0;

              float n = noise(p);
              float detail = noise(p * 2.8);

              vec3 charcoal = vec3(0.020, 0.009, 0.025);
              vec3 plum = vec3(0.145, 0.045, 0.105);
              vec3 burgundy = vec3(0.285, 0.055, 0.115);
              vec3 violet = vec3(0.135, 0.070, 0.225);

              vec3 color = mix(
                charcoal,
                plum,
                smoothstep(0.18, 0.76, n)
              );

              color = mix(
                color,
                burgundy,
                smoothstep(0.38, 0.78, detail) * 0.48
              );

              color = mix(
                color,
                violet,
                smoothstep(0.48, 0.86, n) * 0.30
              );

              vec3 normal = normalize(vNormal);
              vec3 lightDir = normalize(vec3(-0.8, 0.45, 1.0));

              float diffuse = max(dot(normal, lightDir), 0.0);
              float lighting = 0.46 + diffuse * 0.62;

              color *= lighting;

              color += vec3(0.012, 0.003, 0.018) *
                (1.0 - smoothstep(0.05, 0.9, diffuse));

              gl_FragColor = vec4(color, 1.0);
            }
          `}
        />
      </mesh>
    </group>
  );
}

/* =================================
   GAZE PLANET DETECTOR
================================= */

function GazePlanetDetector({ gaze, active, onTarget }) {
  const { camera } = useThree();

  const previousTarget = useRef(null);

  const alienPosition = useMemo(
    () => new THREE.Vector3(2.1, 0.9, 0),
    []
  );

  const distantPosition = useMemo(
    () => new THREE.Vector3(-2.5, -1.15, -2.5),
    []
  );

  const center = useRef(new THREE.Vector3());
  const edge = useRef(new THREE.Vector3());

  useFrame(() => {
    if (!active || !gaze) {
      if (previousTarget.current !== null) {
        previousTarget.current = null;
        onTarget(null);
      }
      return;
    }

    camera.updateMatrixWorld();

    const planets = [
      {
        name: 'alien-planet',
        position: alienPosition,
        radius: 0.95,
      },
      {
        name: 'distant-planet',
        position: distantPosition,
        radius: 0.52,
      },
    ];

    let closestTarget = null;
    let closestDistance = Infinity;

    planets.forEach((planet) => {
      center.current.copy(planet.position);
      edge.current.copy(planet.position);
      edge.current.x += planet.radius;

      center.current.project(camera);
      edge.current.project(camera);

      if (
        center.current.z < -1 ||
        center.current.z > 1
      ) return;

      const screenX = (center.current.x + 1) / 2;
      const screenY = (1 - center.current.y) / 2;

      const radius = Math.abs(
        edge.current.x - center.current.x
      ) / 2;

      const distance = Math.hypot(
        gaze.x - screenX,
        gaze.y - screenY
      );

      const hitRadius = Math.max(radius * 1.5, 0.035);

      if (
        distance < hitRadius &&
        distance < closestDistance
      ) {
        closestDistance = distance;
        closestTarget = planet.name;
      }
    });

    if (previousTarget.current !== closestTarget) {
      previousTarget.current = closestTarget;
      onTarget(closestTarget);
    }
  });

  return null;
}

/* =================================
   MAIN UNIVERSE
================================= */

function App() {
  const [handData, setHandData] = useState(null);
  const [selectedPlanet, setSelectedPlanet] = useState(null);
  const [voicePulseKey, setVoicePulseKey] = useState(0);

  const [mappedGaze, setMappedGaze] = useState(null);
  const [gazeTarget, setGazeTarget] = useState(null);

  const pinchActive =
    handData?.gestures?.includes('PINCH') ?? false;

  /* HAND TRACKING */

  const handleTrackingData = useCallback((data) => {
    setHandData(data);
  }, []);

  /* WEBGAZER SCREEN COORDINATES */

  const handleGaze = useCallback((point) => {
    if (
      !point ||
      typeof point.x !== 'number' ||
      typeof point.y !== 'number' ||
      !window.innerWidth ||
      !window.innerHeight
    ) {
      return;
    }

    const x = THREE.MathUtils.clamp(
      point.x / window.innerWidth,
      0.02,
      0.98
    );

    const y = THREE.MathUtils.clamp(
      point.y / window.innerHeight,
      0.02,
      0.98
    );

    setMappedGaze(previous => {
      if (!previous) {
        return { x, y };
      }

      const smoothing = 0.22;

      return {
        x: previous.x + (x - previous.x) * smoothing,
        y: previous.y + (y - previous.y) * smoothing,
      };
    });
  }, []);

  return (
    <main className="universe">

      {/* 3D ENVIRONMENT */}

      <Canvas
        camera={{
          position: [0, 0, 6],
          fov: 45,
        }}
        dpr={[1, 1.5]}
        gl={{
          alpha: true,
          antialias: true,
        }}
        style={{
          position: 'absolute',
          inset: 0,
          zIndex: 1,
          pointerEvents: 'none',
        }}
      >
        {selectedPlanet ? (
          <PlanetEnvironment planetName={selectedPlanet} />
        ) : (
          <CosmicBackground handData={handData} />
        )}

        <ambientLight intensity={0.5} />

        <directionalLight
          position={[-3, 2, 4]}
          intensity={2.3}
          color="#ffd6fa"
        />

        <pointLight
          position={[2, 1, -2]}
          intensity={1.4}
          color="#477cff"
        />

        <PlanetInteraction
          handData={handData}
          selectedPlanet={selectedPlanet}
          onSelect={setSelectedPlanet}
        />

        <AlienPlanet />

        <DistantPlanet pinchActive={pinchActive} />

        <GazePlanetDetector
          gaze={mappedGaze}
          active={!!mappedGaze && !selectedPlanet}
          onTarget={setGazeTarget}
        />
      </Canvas>

      {/* HAND TRACKER */}

      <HandTracker
        onHandData={handleTrackingData}
      />

      {/* WEBGAZER EYE TRACKER */}

      <EyeTracker
        onGaze={handleGaze}
      />

      {/* LIVE GAZE CURSOR */}

      {mappedGaze && (
        <div
          style={{
            position: 'fixed',
            left: `${mappedGaze.x * 100}%`,
            top: `${mappedGaze.y * 100}%`,
            width: '15px',
            height: '15px',
            borderRadius: '50%',
            background: '#d9c2ff',
            border: '2px solid #ffffff',
            boxShadow: `
              0 0 10px #c084fc,
              0 0 25px #a855f7,
              0 0 45px rgba(168, 85, 247, 0.6)
            `,
            transform: 'translate(-50%, -50%)',
            zIndex: 200,
            pointerEvents: 'none',
          }}
        />
      )}

      {/* VOICE CONTROL */}

      <VoiceControl
        onSelect={setSelectedPlanet}
        onVoiceCommand={() => {
          setVoicePulseKey(prev => prev + 1);
        }}
      />

      {voicePulseKey > 0 && (
        <div
          key={voicePulseKey}
          className="voice-energy-pulse"
        />
      )}

      {/* GAZE DEBUG */}

      {mappedGaze && (
        <div
          style={{
            position: 'fixed',
            top: '20px',
            right: '20px',
            zIndex: 20,
            padding: '10px 14px',
            borderRadius: '10px',
            background: 'rgba(12, 7, 24, 0.85)',
            border: '1px solid rgba(103, 232, 249, 0.35)',
            color: '#67e8f9',
            fontSize: '12px',
            fontFamily: 'sans-serif',
            pointerEvents: 'none',
          }}
        >
          GAZE INPUT

          <div>X: {mappedGaze.x.toFixed(3)}</div>
          <div>Y: {mappedGaze.y.toFixed(3)}</div>

          <div style={{ marginTop: '5px', color: '#86efac' }}>
            WEBGAZER ACTIVE
          </div>
        </div>
      )}

      {/* GAZE TARGET DEBUG */}

      <div
        style={{
          position: 'fixed',
          bottom: '25px',
          right: '25px',
          zIndex: 30,
          padding: '12px 16px',
          background: 'rgba(12, 7, 24, 0.85)',
          border: '1px solid rgba(190, 150, 255, 0.4)',
          borderRadius: '10px',
          color: '#e8d9ff',
          fontSize: '12px',
          fontFamily: 'sans-serif',
          pointerEvents: 'none',
        }}
      >
        GAZE TARGET: {gazeTarget || 'NONE'}
      </div>

    </main>
  );
}

export default App;