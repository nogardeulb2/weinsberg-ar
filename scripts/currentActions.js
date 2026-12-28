// Verbindet den Pin-Button mit dem MindAR-Ziel und der A-Frame-Szene.
const arContent = document.querySelector("#ar-content");
const pinButton = document.querySelector("#pin-button");
const infoButton = document.querySelector("#info-button");
const scene = document.querySelector("a-scene");

// Merkt sich, ob das Bildziel aktuell erkannt und der Inhalt festgepinnt ist.
let targetVisible = false;
let pinned = false;
let buttonsActivated = false;
let detachedContent = null;
let dragging = false;
let dragOffset = null;
const dragPlane = new THREE.Plane();
const dragIntersection = new THREE.Vector3();
const dragStart = new THREE.Vector3();
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();

// Zeigt die AR-Aktionen erst an, wenn der Inhalt erkannt oder losgelöst wurde.
function setButtonsVisible(visible) {
  pinButton.hidden = !visible;
  infoButton.hidden = !visible;
}

// Das Ziel wurde erkannt: Der AR-Inhalt wird sichtbar, sofern er nicht festgepinnt ist.
arContent.addEventListener("targetFound", () => {
  targetVisible = true;
  if (!buttonsActivated) {
    buttonsActivated = true;
    setButtonsVisible(true);
  }
  if (!pinned) {
    arContent.setAttribute("visible", true);
  }
});

// Das Ziel wurde verloren: Ohne Pin wird der Inhaltscontainer ausgeblendet.
arContent.addEventListener("targetLost", () => {
  targetVisible = false;
  if (!pinned) {
    arContent.setAttribute("visible", false);
  }
});

// Beim ersten Klick wird der aktuelle Weltzustand kopiert und beim zweiten geloest.
pinButton.addEventListener("click", () => {
  if (pinned) {
    // Entfernt die losgeloste Kopie und aktiviert wieder das ursprüngliche Zieltracking.
    stopDragging();
    if (detachedContent) {
      detachedContent.remove();
      detachedContent = null;
    }
    pinned = false;
    pinButton.textContent = "AR loslösen";
    arContent.setAttribute("visible", targetVisible);
    setButtonsVisible(targetVisible);
    return;
  }

  // Ein Pin ist nur moeglich, waehrend das Bildziel gerade erkannt wird.
  if (!targetVisible) {
    pinButton.textContent = "Zuerst Anker finden";
    setTimeout(() => {
      pinButton.textContent = "AR loslösen";
    }, 1500);
    return;
  }

  // Aktualisiert die globale Transformationsmatrix, bevor Position und Drehung kopiert werden.
  arContent.object3D.updateMatrixWorld(true);

  // Erstellt einen neuen Szenenknoten, der nicht mehr vom MindAR-Anker abhängt.
  detachedContent = document.createElement("a-entity");
  scene.appendChild(detachedContent);

  // Kopiert die sichtbaren AR-Elemente in den geloesten Szenenknoten.
  for (const child of Array.from(arContent.children)) {
    detachedContent.appendChild(child.cloneNode(true));
  }

  // Zerlegt die Weltmatrix in Position, Rotation und Skalierung fuer den neuen Knoten.
  const worldMatrix = arContent.object3D.matrixWorld.clone();
  const position = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  worldMatrix.decompose(position, quaternion, scale);

  detachedContent.object3D.position.copy(position);
  detachedContent.object3D.quaternion.copy(quaternion);
  detachedContent.object3D.scale.copy(scale);
  detachedContent.object3D.updateMatrixWorld(true);

  // Das Original bleibt unsichtbar; die Kopie wird unabhängig vom Bildanker angezeigt.
  arContent.setAttribute("visible", false);
  pinned = true;
  pinButton.textContent = "AR wieder anheften";
});

// Konvertiert eine Bildschirmposition in einen Strahl aus der aktuellen AR-Kamera.
function setPointerPosition(event) {
  const canvas = scene.canvas;
  if (!canvas) {
    return false;
  }

  const bounds = canvas.getBoundingClientRect();
  pointer.x = ((event.clientX - bounds.left) / bounds.width) * 2 - 1;
  pointer.y = -((event.clientY - bounds.top) / bounds.height) * 2 + 1;

  const camera = scene.camera;
  if (!camera) {
    return false;
  }

  raycaster.setFromCamera(pointer, camera);
  return true;
}

// Beginnt die Verschiebung nur, wenn die losgeloste Kopie aktiv und nicht der Button getroffen ist.
window.addEventListener("pointerdown", (event) => {
  if (!pinned || (event.target instanceof Element && event.target.closest("#pin-button"))) {
    return;
  }

  if (!setPointerPosition(event)) {
    return;
  }

  const cameraPosition = new THREE.Vector3();
  const objectPosition = new THREE.Vector3();
  scene.camera.getWorldPosition(cameraPosition);
  detachedContent.object3D.getWorldPosition(objectPosition);

  const planeNormal = objectPosition.clone().sub(cameraPosition).normalize();
  dragPlane.setFromNormalAndCoplanarPoint(planeNormal, objectPosition);

  if (!raycaster.ray.intersectPlane(dragPlane, dragStart)) {
    return;
  }

  dragging = true;
  dragOffset = objectPosition.clone().sub(dragStart);
  event.preventDefault();
});

// Verschiebt die losgeloste Kopie parallel zur Kamera, sodass Maus und Finger spaeter gleich reagieren.
window.addEventListener("pointermove", (event) => {
  if (!dragging || !detachedContent || !setPointerPosition(event)) {
    return;
  }

  if (!raycaster.ray.intersectPlane(dragPlane, dragIntersection)) {
    return;
  }

  detachedContent.object3D.position.copy(dragIntersection).add(dragOffset);
  detachedContent.object3D.updateMatrixWorld(true);
  event.preventDefault();
});

// Beendet das Verschieben, wenn der Kontakt endet oder abgebrochen wird.
function stopDragging() {
  dragging = false;
  dragOffset = null;
}

window.addEventListener("pointerup", stopDragging);
window.addEventListener("pointercancel", stopDragging);
