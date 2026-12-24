import * as THREE from './vendor/three.module.js?v=20261224e';

/* A real planar mirror.
 *
 * The mirror is a flat surface that renders the room again from the camera's
 * mirrored position, then samples that render through a projective matrix. It is
 * what the room's whole mechanic stands on: the reflection has to be the room,
 * not a painted image, or a player can tell it is fake the moment he moves.
 *
 * One render target per mirror, at a size the phone can afford, and nothing is
 * rendered when the mirror is off screen or behind the player.
 */
export class Mirror {
  constructor(width, height, { textureSize = 512, tint = 0xbcc9d6, blur = 0 } = {}) {
    this.target = new THREE.WebGLRenderTarget(textureSize, textureSize);
    this.target.texture.colorSpace = THREE.SRGBColorSpace;
    this.camera = new THREE.PerspectiveCamera();
    this.textureMatrix = new THREE.Matrix4();
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: this.target.texture },
        textureMatrix: { value: this.textureMatrix },
        tint: { value: new THREE.Color(tint) }
      },
      vertexShader: `
        uniform mat4 textureMatrix;
        varying vec4 vUv;
        void main() {
          vUv = textureMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform vec3 tint;
        varying vec4 vUv;
        void main() {
          vec2 uv = vUv.xy / vUv.w;
          vec3 c = texture2D(tDiffuse, uv).rgb;
          // a mirror in a dark room is not a window: it loses a little light and
          // takes the room's cold cast
          c *= tint * 0.82;
          gl_FragColor = vec4(c, 1.0);
        }`
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), this.material);
    this.mesh.onBeforeRender = (renderer, scene, camera) => this.update(renderer, scene, camera);
  }

  update(renderer, scene, camera) {
    const mesh = this.mesh;
    if (!mesh.visible) return;
    mesh.updateMatrixWorld();
    const normal = new THREE.Vector3(0, 0, 1).applyMatrix4(new THREE.Matrix4().extractRotation(mesh.matrixWorld));
    const mirrorPos = new THREE.Vector3().setFromMatrixPosition(mesh.matrixWorld);
    const camPos = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld);
    const toCam = new THREE.Vector3().subVectors(camPos, mirrorPos);
    if (toCam.dot(normal) <= 0) return;         // looking at the back: nothing to show

    // mirror the camera through the plane
    const reflect = (v) => v.sub(normal.clone().multiplyScalar(2 * v.dot(normal)));
    const mirroredPos = mirrorPos.clone().add(reflect(toCam.clone()));

    const lookDir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    const targetPoint = camPos.clone().add(lookDir);
    const mirroredTarget = mirrorPos.clone().add(reflect(targetPoint.clone().sub(mirrorPos)));
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    const mirroredUp = reflect(up.clone());

    const mc = this.camera;
    mc.position.copy(mirroredPos);
    mc.up.copy(mirroredUp);
    mc.lookAt(mirroredTarget);
    mc.near = camera.near;
    mc.far = camera.far;
    mc.fov = camera.fov;
    mc.aspect = camera.aspect;
    mc.updateProjectionMatrix();
    mc.updateMatrixWorld();

    // projective texture coords: what the mirrored camera sees, mapped onto the plane
    this.textureMatrix.set(
      0.5, 0.0, 0.0, 0.5,
      0.0, 0.5, 0.0, 0.5,
      0.0, 0.0, 0.5, 0.5,
      0.0, 0.0, 0.0, 1.0
    );
    this.textureMatrix.multiply(mc.projectionMatrix);
    this.textureMatrix.multiply(mc.matrixWorldInverse);
    this.textureMatrix.multiply(mesh.matrixWorld);

    const prevTarget = renderer.getRenderTarget();
    const prevXr = renderer.xr.enabled;
    const prevShadow = renderer.shadowMap.autoUpdate;
    renderer.xr.enabled = false;
    renderer.shadowMap.autoUpdate = false;
    mesh.visible = false;
    renderer.setRenderTarget(this.target);
    renderer.state.buffers.depth.setMask(true);
    renderer.clear();
    renderer.render(scene, mc);
    mesh.visible = true;
    renderer.setRenderTarget(prevTarget);
    renderer.xr.enabled = prevXr;
    renderer.shadowMap.autoUpdate = prevShadow;
  }
}
