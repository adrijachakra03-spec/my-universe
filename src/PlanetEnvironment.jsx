
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';

function PlanetEnvironment({ planetName }) {
  const environmentRef = useRef();
  const asteroidRef = useRef();
  const orbitRef = useRef();
  const { scene } = useThree();

  const starPositions = useMemo(() => {
    const positions = [];

    for (let i = 0; i < 1800; i++) {
      const radius = 12 + Math.random() * 24;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);

      positions.push(
        radius * Math.sin(phi) * Math.cos(theta),
        radius * Math.sin(phi) * Math.sin(theta),
        radius * Math.cos(phi)
      );
    }

    return new Float32Array(positions);
  }, []);

  const asteroids = useMemo(() => {
    return Array.from({ length: 130 }, (_, i) => {
      const angle = (i / 130) * Math.PI * 2;
      const radius = 3.1 + Math.random() * 1.1;

      return {
        x: Math.cos(angle) * radius,
        y: (Math.random() - 0.5) * 0.65,
        z: Math.sin(angle) * radius,
        scale: 0.025 + Math.random() * 0.065,
        rotation: Math.random() * Math.PI,
      };
    });
  }, []);

  useFrame((state, delta) => {
    const planet = scene.getObjectByName(planetName);

    if (!planet || !environmentRef.current) return;

    const position = new THREE.Vector3();
    planet.getWorldPosition(position);

    environmentRef.current.position.copy(position);

    // Smoothly reveal the new environment.
    const targetScale = 1;

    environmentRef.current.scale.lerp(
      new THREE.Vector3(targetScale, targetScale, targetScale),
      1 - Math.exp(-delta * 1.8)
    );

    if (asteroidRef.current) {
      asteroidRef.current.rotation.y += delta * 0.018;
    }

    if (orbitRef.current) {
      orbitRef.current.rotation.y += delta * 0.07;
    }
  });

  return (
    <group ref={environmentRef} scale={0.01}>

      {/* DEEP SPACE STAR FIELD */}

      <points frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            count={starPositions.length / 3}
            array={starPositions}
            itemSize={3}
          />
        </bufferGeometry>

        <pointsMaterial
          color="#d9d7ff"
          size={0.045}
          transparent
          opacity={0.85}
          sizeAttenuation
          depthWrite={false}
        />
      </points>

      {/* DISTANT BLUE SPACE GLOW */}

      <mesh scale={18}>
        <sphereGeometry args={[1, 32, 32]} />
        <meshBasicMaterial
          color="#17143d"
          side={THREE.BackSide}
          transparent
          opacity={0.13}
          depthWrite={false}
        />
      </mesh>

      {/* ORBITAL ASTEROID BELT */}

      <group ref={asteroidRef}>
        {asteroids.map((asteroid, index) => (
          <mesh
            key={index}
            position={[
              asteroid.x,
              asteroid.y,
              asteroid.z,
            ]}
            rotation={[
              asteroid.rotation,
              asteroid.rotation * 0.7,
              asteroid.rotation * 0.4,
            ]}
            scale={asteroid.scale}
          >
            <dodecahedronGeometry args={[1, 0]} />
            <meshStandardMaterial
              color="#817b9b"
              roughness={1}
              metalness={0.05}
            />
          </mesh>
        ))}
      </group>

      {/* DISTANT ORBITING CELESTIAL OBJECTS */}

      <group ref={orbitRef}>
        <mesh position={[4.8, 1.2, 0]}>
          <sphereGeometry args={[0.16, 24, 24]} />
          <meshStandardMaterial
            color="#9e91dc"
            emissive="#5142a5"
            emissiveIntensity={0.6}
          />
        </mesh>

        <mesh position={[-4.2, -1.4, -1]}>
          <sphereGeometry args={[0.11, 20, 20]} />
          <meshStandardMaterial
            color="#d5a8d8"
            emissive="#773b9c"
            emissiveIntensity={0.5}
          />
        </mesh>
      </group>

      {/* ORBITAL LIGHT */}

      <pointLight
        position={[0, 3, 4]}
        color="#8175ff"
        intensity={1.2}
        distance={12}
      />

      <pointLight
        position={[-4, -2, -3]}
        color="#e879d9"
        intensity={0.8}
        distance={10}
      />

    </group>
  );
}

export default PlanetEnvironment;
