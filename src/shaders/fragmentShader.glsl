uniform vec3 uTint;
uniform vec3 uLightDirection;
uniform float uAmbient;
uniform float uLightningStrength;

varying vec3 vInstanceColor;
varying vec3 vNormal;


void main() {
    // Normalized normal and light direction
    vec3 N = normalize(vNormal);
    vec3 baseColor = vInstanceColor * uTint;

    vec3 L = normalize(uLightDirection);
    float diffuse = max(0.0, dot(N, L));
    float lighting = uAmbient + (1.0 - uAmbient) * diffuse;
    lighting = min(5.0, lighting * uLightningStrength);

    // Shadow remap: dark areas stay dark red instead of brown/gray
    vec3 darkRed = vec3(0.25, 0.02, 0.05);
    vec3 color = mix(darkRed, baseColor, lighting);

    gl_FragColor = vec4(color, 1.0);
}