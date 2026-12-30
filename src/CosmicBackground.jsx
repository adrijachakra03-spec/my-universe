
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

/* =================================
   3D STAR FIELD + COSMIC TOUCH
================================= */

function StarField({
  count = 1600,
  spread = 30,
  speed = 1,
  handData,
}) {
  const pointsRef = useRef();
  const materialRef = useRef();

  const handTargets = useRef([
    new THREE.Vector3(0, 0, 100),
    new THREE.Vector3(0, 0, 100),
  ]);

  const positions = useMemo(() => {
    const data = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      const index = i * 3;

      data[index] = (Math.random() - 0.5) * spread;
      data[index + 1] = (Math.random() - 0.5) * spread;
      data[index + 2] = -Math.random() * 28;
    }

    return data;
  }, [count, spread]);

  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();

    geo.setAttribute(
      'position',
      new THREE.BufferAttribute(positions, 3)
    );

    return geo;
  }, [positions]);

  useFrame((state, delta) => {
    if (!pointsRef.current || !materialRef.current) return;

    const time = state.clock.elapsedTime;
    const uniforms = materialRef.current.uniforms;

    uniforms.uTime.value = time;

    // Read up to two tracked hands.
    const hands = handData?.positions || [];

    for (let i = 0; i < 2; i++) {
      const hand = hands[i];

      if (
        hand &&
        Number.isFinite(hand.x) &&
        Number.isFinite(hand.y)
      ) {
        const target = new THREE.Vector3(
          (0.5 - hand.x) * 12,
          (0.5 - hand.y) * 8,
          -8
        );

        handTargets.current[i].lerp(
          target,
          1 - Math.exp(-delta * 9)
        );

        uniforms[`uHand${i}`].value.copy(
          handTargets.current[i]
        );

        uniforms[`uHandActive${i}`].value = 1;
      } else {
        uniforms[`uHandActive${i}`].value = 0;
        handTargets.current[i].set(0, 0, 100);
      }
    }

    // Slow 3D rotation.
    pointsRef.current.rotation.y += delta * 0.008 * speed;
    pointsRef.current.rotation.x += delta * 0.003 * speed;

    // Gentle movement through space.
    pointsRef.current.position.z =
      Math.sin(time * 0.08) * 0.35;
  });

  return (
    <points ref={pointsRef} geometry={geometry}>
      <shaderMaterial
        ref={materialRef}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        uniforms={{
          uTime: { value: 0 },

          uHand0: {
            value: new THREE.Vector3(0, 0, 100),
          },

          uHand1: {
            value: new THREE.Vector3(0, 0, 100),
          },

          uHandActive0: { value: 0 },
          uHandActive1: { value: 0 },
        }}
        vertexShader={`
          uniform float uTime;

          uniform vec3 uHand0;
          uniform vec3 uHand1;

          uniform float uHandActive0;
          uniform float uHandActive1;

          varying float vAlpha;

          void main() {
            vec3 pos = position;

            // Independent cosmic movement.
            pos.x += sin(uTime * 0.12 + position.z) * 0.12;
            pos.y += cos(uTime * 0.10 + position.x) * 0.10;
            pos.z += sin(uTime * 0.08 + position.y) * 0.18;

            // First hand interaction.
            vec3 difference0 = pos - uHand0;

            float distance0 = length(difference0);

            float influence0 = exp(
              -distance0 * distance0 / 9.0
            );

            vec3 direction0 = normalize(
              difference0 + vec3(0.0001)
            );

            pos += direction0 *
              influence0 *
              uHandActive0 *
              2.2;

            // Second hand interaction.
            vec3 difference1 = pos - uHand1;

            float distance1 = length(difference1);

            float influence1 = exp(
              -distance1 * distance1 / 9.0
            );

            vec3 direction1 = normalize(
              difference1 + vec3(0.0001)
            );

            pos += direction1 *
              influence1 *
              uHandActive1 *
              2.2;

            vec4 mvPosition =
              modelViewMatrix * vec4(pos, 1.0);

            float twinkle =
              0.65 + 0.35 *
              sin(uTime * 1.8 + position.x * 5.0);

            gl_PointSize =
              (1.1 + twinkle * 1.5) *
              (75.0 / max(1.0, -mvPosition.z));

            vAlpha = twinkle;

            gl_Position =
              projectionMatrix * mvPosition;
          }
        `}
        fragmentShader={`
          varying float vAlpha;

          void main() {
            vec2 uv = gl_PointCoord - 0.5;
            float d = length(uv);

            float glow = 1.0 - smoothstep(0.05, 0.5, d);

            vec3 color = vec3(0.75, 0.78, 1.0);

            gl_FragColor = vec4(
              color,
              glow * vAlpha
            );
          }
        `}
      />
    </points>
  );
}

/* =================================
   3D COSMIC DUST
================================= */

function CosmicDust() {
  const dustRef = useRef();

  const geometry = useMemo(() => {
    const count = 450;
    const positions = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      const index = i * 3;

      positions[index] = (Math.random() - 0.5) * 18;
      positions[index + 1] = (Math.random() - 0.5) * 12;
      positions[index + 2] = -2 - Math.random() * 15;
    }

    const geo = new THREE.BufferGeometry();

    geo.setAttribute(
      'position',
      new THREE.BufferAttribute(positions, 3)
    );

    return geo;
  }, []);

  useFrame((state, delta) => {
    if (!dustRef.current) return;

    dustRef.current.rotation.y += delta * 0.012;
    dustRef.current.rotation.x += delta * 0.006;

    dustRef.current.position.x =
      Math.sin(state.clock.elapsedTime * 0.12) * 0.3;
  });

  return (
    <points ref={dustRef} geometry={geometry}>
      <pointsMaterial
        color="#bca8ff"
        size={0.025}
        transparent
        opacity={0.55}
        sizeAttenuation
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}

/* =================================
   PROCEDURAL 3D NEBULA CLOUD
================================= */

function NebulaCloud({
  position,
  scale,
  colorA,
  colorB,
  speed = 1,
  opacity = 0.5,
  rotation = 0,
}) {
  const groupRef = useRef();
  const materialRef = useRef();

  useFrame((state, delta) => {
    if (!groupRef.current) return;

    const time = state.clock.elapsedTime;

    groupRef.current.rotation.z += delta * 0.002 * speed;
    groupRef.current.rotation.y += delta * 0.0015 * speed;

    groupRef.current.position.x =
      position[0] + Math.sin(time * 0.12 * speed) * 0.35;

    groupRef.current.position.y =
      position[1] + Math.cos(time * 0.09 * speed) * 0.25;

    if (materialRef.current) {
      materialRef.current.uniforms.uTime.value = time;
    }
  });

  return (
    <group
      ref={groupRef}
      position={position}
      rotation={[0, rotation, rotation * 0.3]}
    >
      <mesh scale={scale}>
        <planeGeometry args={[1, 1, 1, 1]} />

        <shaderMaterial
          ref={materialRef}
          transparent
          depthWrite={false}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
          uniforms={{
            uTime: { value: 0 },
            uColorA: {
              value: new THREE.Color(colorA),
            },
            uColorB: {
              value: new THREE.Color(colorB),
            },
            uOpacity: { value: opacity },
          }}
          vertexShader={`
            varying vec2 vUv;

            void main() {
              vUv = uv;

              gl_Position =
                projectionMatrix *
                modelViewMatrix *
                vec4(position, 1.0);
            }
          `}
          fragmentShader={`
            varying vec2 vUv;

            uniform float uTime;
            uniform vec3 uColorA;
            uniform vec3 uColorB;
            uniform float uOpacity;

            float hash(vec2 p) {
              return fract(
                sin(dot(p, vec2(127.1, 311.7))) *
                43758.5453
              );
            }

            float noise(vec2 p) {
              vec2 i = floor(p);
              vec2 f = fract(p);

              f = f * f * (3.0 - 2.0 * f);

              float a = hash(i);
              float b = hash(i + vec2(1.0, 0.0));
              float c = hash(i + vec2(0.0, 1.0));
              float d = hash(i + vec2(1.0, 1.0));

              return mix(
                mix(a, b, f.x),
                mix(c, d, f.x),
                f.y
              );
            }

            float fbm(vec2 p) {
              float value = 0.0;
              float amplitude = 0.5;

              for (int i = 0; i < 5; i++) {
                value += noise(p) * amplitude;
                p *= 2.0;
                amplitude *= 0.5;
              }

              return value;
            }

            void main() {
              vec2 uv = vUv - 0.5;

              vec2 movement = vec2(
                uTime * 0.018,
                -uTime * 0.012
              );

              float cloud = fbm(
                uv * 4.0 + movement
              );

              float detail = fbm(
                uv * 9.0 - movement * 1.5
              );

              float density = smoothstep(
                0.30,
                0.75,
                cloud + detail * 0.22
              );

              float edge = 1.0 - smoothstep(
                0.12,
                0.72,
                length(uv)
              );

              float blend = smoothstep(
                0.30,
                0.75,
                detail
              );

              vec3 color = mix(
                uColorA,
                uColorB,
                blend
              );

              float alpha =
                density * edge * uOpacity;

              gl_FragColor = vec4(
                color,
                alpha
              );
            }
          `}
        />
      </mesh>
    </group>
  );
}

/* =================================
   COMPLETE COSMIC ENVIRONMENT
================================= */

export default function CosmicBackground({ handData }) {
  return (
    <group>

      {/* FAR PURPLE NEBULA */}

      <NebulaCloud
        position={[-3, 2, -17]}
        scale={[17, 11, 1]}
        colorA="#48206e"
        colorB="#b83b9d"
        opacity={0.65}
        speed={0.7}
        rotation={0.2}
      />

      {/* BLUE NEBULA */}

      <NebulaCloud
        position={[4, -2, -14]}
        scale={[17, 12, 1]}
        colorA="#202b79"
        colorB="#3976c5"
        opacity={0.58}
        speed={-0.8}
        rotation={-0.3}
      />

      {/* PINK CLOUD */}

      <NebulaCloud
        position={[-1, 3, -11]}
        scale={[13, 9, 1]}
        colorA="#8d286e"
        colorB="#e35baf"
        opacity={0.35}
        speed={0.5}
        rotation={0.5}
      />

      {/* DEEPER NEBULA LAYER */}

      <NebulaCloud
        position={[2, -3, -21]}
        scale={[20, 13, 1]}
        colorA="#24265f"
        colorB="#7543a3"
        opacity={0.35}
        speed={-0.4}
        rotation={-0.5}
      />

      {/* INTERACTIVE STAR LAYERS */}

      <StarField
        count={1600}
        spread={34}
        speed={1}
        handData={handData}
      />

      <StarField
        count={650}
        spread={22}
        speed={1.8}
        handData={handData}
      />

      {/* FLOATING DUST */}

      <CosmicDust />

    </group>
  );
}
