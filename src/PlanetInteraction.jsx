
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';

function PlanetInteraction({ handData, onSelect, selectedPlanet }) {
  const { camera, scene } = useThree();

  const previousOpenPalm = useRef(false);
  const previousSelected = useRef(null);

  const planetPosition = useRef(new THREE.Vector3());

  const universeCameraTarget = useRef(
    new THREE.Vector3(0, 0, 6)
  );

  const cameraTarget = useRef(
    new THREE.Vector3(0, 0, 6)
  );

  const lookTarget = useRef(
    new THREE.Vector3(0, 0, 0)
  );

  const handReference = useRef(null);

  const smoothedMovement = useRef(
    new THREE.Vector2(0, 0)
  );

  const zoomReference = useRef(null);

  // ESC returns to universe
  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === 'Escape' && selectedPlanet) {
        onSelect?.(null);
      }
    }

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [selectedPlanet, onSelect]);

  useFrame((state, delta) => {
    const data = handData;
    const gestures = data?.gestures || [];
    const positions = data?.positions || [];

    const openPalmIndices = gestures
      .map((gesture, index) =>
        gesture === 'OPEN PALM' ? index : -1
      )
      .filter(index => index !== -1);

    const isOpenPalm = openPalmIndices.length > 0;

    const twoOpenPalms =
      data?.handCount === 2 &&
      openPalmIndices.length === 2;

    /* =================================
       1. OPEN PALM TO RETURN
    ================================= */

    if (
      isOpenPalm &&
      !previousOpenPalm.current &&
      selectedPlanet
    ) {
      onSelect?.(null);
    }

    previousOpenPalm.current = isOpenPalm;

    /* =================================
       2. SAVE / RESTORE CAMERA
    ================================= */

    if (
      selectedPlanet &&
      previousSelected.current === null
    ) {
      universeCameraTarget.current.copy(
        cameraTarget.current
      );
    }

    if (
      !selectedPlanet &&
      previousSelected.current !== null
    ) {
      cameraTarget.current.copy(
        universeCameraTarget.current
      );

      handReference.current = null;
      zoomReference.current = null;

      lookTarget.current.set(0, 0, 0);
    }

    previousSelected.current = selectedPlanet;

    /* =================================
       3. RELATIVE SPATIAL NAVIGATION
    ================================= */

    const canNavigate =
      !selectedPlanet &&
      data?.handCount === 1 &&
      openPalmIndices.length === 1 &&
      positions[openPalmIndices[0]];

    if (canNavigate) {
      const hand = positions[openPalmIndices[0]];

      if (!handReference.current) {
        handReference.current = {
          x: hand.x,
          y: hand.y,
        };
      }

      const movementX =
        hand.x - handReference.current.x;

      const movementY =
        hand.y - handReference.current.y;

      const deadZone = 0.035;

      const adjustedX =
        Math.abs(movementX) < deadZone
          ? 0
          : movementX -
            Math.sign(movementX) * deadZone;

      const adjustedY =
        Math.abs(movementY) < deadZone
          ? 0
          : movementY -
            Math.sign(movementY) * deadZone;

      const targetX = THREE.MathUtils.clamp(
        -adjustedX * 7,
        -3.5,
        3.5
      );

      const targetY = THREE.MathUtils.clamp(
        adjustedY * 5,
        -2.5,
        2.5
      );

      smoothedMovement.current.x =
        THREE.MathUtils.damp(
          smoothedMovement.current.x,
          targetX,
          3,
          delta
        );

      smoothedMovement.current.y =
        THREE.MathUtils.damp(
          smoothedMovement.current.y,
          targetY,
          3,
          delta
        );

      universeCameraTarget.current.x =
        smoothedMovement.current.x;

      universeCameraTarget.current.y =
        smoothedMovement.current.y;

      cameraTarget.current.x =
        smoothedMovement.current.x;

      cameraTarget.current.y =
        smoothedMovement.current.y;

    } else {
      handReference.current = null;
    }

    
/* =================================
   4. TWO-HAND ZOOM
   Hands apart = zoom in.
   Hands together = zoom out.
================================= */

if (
  !selectedPlanet &&
  data?.handCount === 2 &&
  openPalmIndices.length === 2 &&
  Number.isFinite(data.distance)
) {
  // Map the distance between hands to camera depth.
  const minDistance = 0.12;
  const maxDistance = 0.70;

  const handDistance = THREE.MathUtils.clamp(
    data.distance,
    minDistance,
    maxDistance
  );

  // Wider hand separation moves the camera closer.
  const targetZoom = THREE.MathUtils.mapLinear(
    handDistance,
    minDistance,
    maxDistance,
    14,
    2.5
  );

  universeCameraTarget.current.z = targetZoom;

  cameraTarget.current.z = THREE.MathUtils.damp(
    cameraTarget.current.z,
    targetZoom,
    3,
    delta
  );

} else {
  zoomReference.current = null;
}


    /* =================================
       5. SELECTED PLANET CAMERA
    ================================= */

    if (selectedPlanet) {
      const planet = scene.getObjectByName(selectedPlanet);

      if (planet) {
        planet.getWorldPosition(planetPosition.current);

        cameraTarget.current.copy(
          planetPosition.current
        );

        cameraTarget.current.z += 3.3;

        lookTarget.current.copy(
          planetPosition.current
        );
      }

    } else {
      lookTarget.current.set(0, 0, 0);
    }

    /* =================================
       6. SMOOTH CAMERA MOVEMENT
    ================================= */

    const smoothing = 1 - Math.exp(-delta * 3);

    camera.position.lerp(
      cameraTarget.current,
      smoothing
    );

    const currentLook = camera.getWorldDirection(
      new THREE.Vector3()
    );

    const desiredLook = lookTarget.current
      .clone()
      .sub(camera.position)
      .normalize();

    const nextLook = currentLook
      .lerp(desiredLook, smoothing)
      .normalize();

    camera.lookAt(
      camera.position.clone().add(nextLook)
    );
  });

  return (
    <>
      {selectedPlanet && (
        <SelectionRing
          planetName={selectedPlanet}
          selected
        />
      )}
    </>
  );
}

/* =================================
   PLANET HIGHLIGHT RING
================================= */

function SelectionRing({ planetName, selected }) {
  const ringRef = useRef();
  const { scene } = useThree();

  const position = useRef(new THREE.Vector3());

  useFrame((state, delta) => {
    const planet = scene.getObjectByName(planetName);

    if (!planet || !ringRef.current) return;

    planet.getWorldPosition(position.current);

    ringRef.current.position.copy(position.current);
    ringRef.current.rotation.y += delta * 0.4;
    ringRef.current.rotation.x = 0.65;
  });

  const radius =
    planetName === 'alien-planet' ? 1.18 : 0.72;

  return (
    <mesh ref={ringRef}>
      <torusGeometry
        args={[
          radius,
          selected ? 0.025 : 0.018,
          12,
          128,
        ]}
      />

      <meshBasicMaterial
        color={selected ? '#e6a8ff' : '#67e8f9'}
        transparent
        opacity={selected ? 0.95 : 0.85}
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  );
}

export default PlanetInteraction;
