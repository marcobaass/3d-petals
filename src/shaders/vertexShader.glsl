attribute vec3 instanceColor;

varying vec3 vInstanceColor;
varying vec3 vNormal;

void main() {
    vec4 instancePosition = instanceMatrix * vec4(position, 1.0);
    vec4 mvPosition = modelViewMatrix * instancePosition;
    gl_Position = projectionMatrix * mvPosition;

    vInstanceColor = instanceColor;
    vNormal = normalize(normalMatrix * mat3(instanceMatrix) * normal);
}