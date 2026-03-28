import * as THREE from 'three'
// import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import GUI from 'lil-gui'
import Stats from 'stats.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import vertexShader from './shaders/vertexShader.glsl'
import fragmentShader from './shaders/fragmentShader.glsl'
import { FontLoader } from 'three/examples/jsm/loaders/FontLoader.js'
import { TextGeometry } from 'three/examples/jsm/geometries/TextGeometry.js'

/**
 * Font
*/ 
const textureLoader = new THREE.TextureLoader()
const matcapTexture = textureLoader.load(
    'matcaps/fontMatcap.png'
)
matcapTexture.colorSpace = THREE.SRGBColorSpace

let textMesh = null

const fontLoader = new FontLoader()
fontLoader.load(    
    'font/optimer_regular.typeface.json',
    (font) =>
        {
            const textGeometry = new TextGeometry(
                'Have a nice day!',
                {
                    font: font,
                    size: 0.75,
                    depth: 0.2,
                    curveSegments: 24,
                    bevelEnabled: true,
                    bevelThickness: 0.03,
                    bevelSize: 0.02,
                    bevelOffset: 0,
                    bevelSegments: 8
                }
            )
            const textMaterial = new THREE.MeshMatcapMaterial({
                matcap: matcapTexture
            })
            textMesh = new THREE.Mesh(textGeometry, textMaterial)
            textGeometry.computeBoundingBox()
            textGeometry.center()
            textMesh.position.z = -2
            scene.add(textMesh)
        }
)

/**
 * Base
 */
// Debug
const gui = new GUI()

// Canvas
const canvas = document.querySelector('canvas.webgl')

// Scene
const scene = new THREE.Scene()

/**
 * Sizes
 */
const sizes = {
    width: window.innerWidth,
    height: window.innerHeight
}

function handleResize()
{
    // Update sizes
    sizes.width = window.innerWidth
    sizes.height = window.innerHeight

    const aspect = sizes.width / sizes.height
    camera.aspect = aspect

    if(aspect < 1) {
        const HORIZONTAL_FOV_TARGET = THREE.MathUtils.degToRad(fov)
        const verticalFOV = 2 * Math.atan(Math.tan(HORIZONTAL_FOV_TARGET / 2) / camera.aspect)
        camera.fov = THREE.MathUtils.radToDeg(verticalFOV)    
    }

    // Update camera
    camera.updateProjectionMatrix()

    // Update renderer
    renderer.setSize(sizes.width, sizes.height)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
}

window.addEventListener('resize', handleResize)

/**
 * Camera
 */
// Base camera
const fov = 75
const camera = new THREE.PerspectiveCamera(fov, sizes.width / sizes.height, 0.1, 100)
camera.position.x = 0
camera.position.y = 0
camera.position.z = 6
camera.lookAt(0, 0, 0)
scene.add(camera)

// Controls
// const controls = new OrbitControls(camera, canvas)
// controls.enableDamping = true

/** 
 * Material
 */
const material = new THREE.ShaderMaterial({
    vertexShader: vertexShader,
    fragmentShader: fragmentShader,
    uniforms: {
        uTint: { value: new THREE.Vector3(1, 1, 1) },
        uLightDirection: { value: new THREE.Vector3(3, 3, 1) },
        uAmbient: { value: 0.3 },
        uLightningStrength: { value: 3.3 }
    },
    side: THREE.DoubleSide
})

/**
 * Raycaster
 */
const mouse = new THREE.Vector2()
let hasPointerMoved = false
let isPointerDown = false

window.addEventListener('pointermove', (event) => {
    mouse.x = (event.clientX / sizes.width) * 2 - 1
    mouse.y = -(event.clientY / sizes.height) * 2 + 1
    hasPointerMoved = true
    isPointerDown = true
})

window.addEventListener('pointerup', () => {
    isPointerDown = false
})

window.addEventListener('pointercancel', () => {
    isPointerDown = false
})

const raycaster = new THREE.Raycaster()
const cursorWorld = new THREE.Vector3()
const petalPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0)

function updateCursorWorld() {
    raycaster.setFromCamera(mouse, camera)
    raycaster.ray.intersectPlane(petalPlane, cursorWorld)
}

const influenceRadius = 0.625   // how far from the cursor the effect reaches (world units)
const maxSpinAngle    = Math.PI * 2  // max extra rotation (60°) when very close

// "Physics" params
const pushStrength   = 3.0    // how strong the blow is
const linearDamping  = 0.935   // how quickly linear velocity fades
const angularDamping = 0.935   // how quickly spin fades

/**
 * Petals
 */
let instancedMesh
let count
const matrix = new THREE.Matrix4()
const position = new THREE.Vector3()
const quaternion = new THREE.Quaternion()
const scale = new THREE.Vector3()

const basePositions = []
const baseQuaternions = []
const baseScales = []
const spinAxes = []

const extraQuat = new THREE.Quaternion()
const tempDir   = new THREE.Vector3()

// Per-petal dynamic state
const petalPositions  = []  // current position per petal
const petalVelocities = []  // current linear velocity per petal
const petalRotations  = []  // current rotation (quaternion) per petal
const petalAngVel     = []  // current angular velocity (scalar) per petal

const loader = new GLTFLoader()
loader.load('/model/petal.glb', (gltf) => {
    let petalGeometry = null
    gltf.scene.traverse((child) => {
        if (child.isMesh && child.geometry && !petalGeometry) {
            petalGeometry = child.geometry.clone()
        }
    })
    if (!petalGeometry) return
    
    //Instanced Mesh of petals
    count = 3500
    instancedMesh = new THREE.InstancedMesh(petalGeometry, material, count)

    const instanceColors = new Float32Array(count * 3)
    instancedMesh.geometry.setAttribute('instanceColor', new THREE.InstancedBufferAttribute(instanceColors, 3))

    const white = [1, 1, 1]
    const rose  = [1, 0.2, 0.4]
    const red   = [1, 0, 0]
    
    for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2
        const maxRadius = 3
        const radius = Math.sqrt(Math.random()) * maxRadius
        const x = radius * Math.sin(angle)
        const y = radius * Math.cos(angle)
        
        position.set(x, y, 0)

        const euler = new THREE.Euler()
        euler.set(
            Math.random() * Math.PI * 2,
            Math.random() * Math.PI * 2,
            Math.random() * Math.PI * 2
        )
        quaternion.setFromEuler(euler)        

        scale.set(Math.random() * 0.075 + 0.075 , Math.random() * 0.075 + 0.075, Math.random() * 0.075 + 0.075)
        matrix.compose(position, quaternion, scale)
        instancedMesh.setMatrixAt(i, matrix)

        basePositions[i] = position.clone()
        baseQuaternions[i] = quaternion.clone()
        baseScales[i] = scale.clone()   
        
        // dynamic state starts equal to base state
        petalPositions[i]  = position.clone()
        petalVelocities[i] = new THREE.Vector3(0, 0, 0)
        petalRotations[i]  = quaternion.clone()
        petalAngVel[i]     = 0

        const axis = new THREE.Vector3(
            Math.random() * 2 - 1,
            Math.random() * 2 - 1,
            Math.random() * 2 - 1
        ).normalize()
        spinAxes[i] = axis

        const palette = [
            [0.45, 0.02, 0.02],   // dark red
            [0.9, 0.12, 0.12],    // lighter red
            [1, 0.25, 0.45],      // rose
            [1, 0.95, 0.98]       // white
        ]

        const t = Math.random()
        const segment = Math.min(2, Math.floor(t * 3))
        const blend = (t * 3) - segment
        const color = [
            palette[segment][0] + (palette[segment + 1][0] - palette[segment][0]) * blend,
            palette[segment][1] + (palette[segment + 1][1] - palette[segment][1]) * blend,
            palette[segment][2] + (palette[segment + 1][2] - palette[segment][2]) * blend
        ]
        instanceColors[i * 3]     = color[0]
        instanceColors[i * 3 + 1] = color[1]
        instanceColors[i * 3 + 2] = color[2]
    }
    
    instancedMesh.instanceMatrix.needsUpdate = true
    instancedMesh.geometry.attributes.instanceColor.needsUpdate = true

    material.uniforms.uLightDirection.value.normalize()
    
    scene.add(instancedMesh)
})

function updatePetalsFromCursor(deltaTime) { 
    if(!instancedMesh || !count || !hasPointerMoved) return

    for (let i = 0; i < count; i++) {
        const pos       = petalPositions[i]
        const velocity  = petalVelocities[i]
        const rotation  = petalRotations[i]
        const baseScale = baseScales[i]
        const axis      = spinAxes[i]
        let   angleVelocity = petalAngVel[i]

        // Direction from cursor to petal
        tempDir.subVectors(pos, cursorWorld)
        const dist = tempDir.length()

        // apply impulse if pointer is down on mobile
        if(isPointerDown && dist < influenceRadius) {
            const t = 1.0 - dist / influenceRadius
            const influence = t * t // smooth falloff

            // push away from cursor
            tempDir.normalize()

            // linear impulse: vel += dir * strength * influence
            velocity.addScaledVector(tempDir, pushStrength * influence)

            // Angular impulse: increase spin speed
            angleVelocity += maxSpinAngle * influence
        }

        pos.addScaledVector(velocity, deltaTime)    
        velocity.multiplyScalar(linearDamping)

        if (angleVelocity !== 0) {
            const angleStep = angleVelocity * deltaTime
            extraQuat.setFromAxisAngle(axis, angleStep)
            rotation.multiply(extraQuat).normalize()
            angleVelocity *= angularDamping
        }


        petalAngVel[i] = angleVelocity

        scale.copy(baseScale)
        matrix.compose(pos, rotation, scale)
        instancedMesh.setMatrixAt(i, matrix)
    }
    
    instancedMesh.instanceMatrix.needsUpdate = true
}

/**
 * Renderer
 */
const renderer = new THREE.WebGLRenderer({
    canvas: canvas,
    antialias: true
})
renderer.setSize(sizes.width, sizes.height)
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))

/**
 * Tweaks
 */

gui.add(material.uniforms.uAmbient, 'value').min(0).max(1).step(0.001).name('Ambient')
gui.add(material.uniforms.uLightningStrength, 'value').min(0).max(10.0).step(0.001).name('Lightning Strength')

/**
 * Animate
 */
const clock = new THREE.Clock()
let elapsedTime = 0

var stats = new Stats();
stats.showPanel( 1 ); // 0: fps, 1: ms, 2: mb, 3+: custom
// document.body.appendChild( stats.dom );

const tick = () =>
{

    stats.begin();
    // const elapsedTime = clock.getElapsedTime()
    // // Update material
    // material.uniforms.uTime.value = elapsedTime

    // Update controls
    // controls.update()

    const deltaTime = clock.getDelta()
    elapsedTime += deltaTime
    
    if(hasPointerMoved && instancedMesh) {
        updateCursorWorld()
        updatePetalsFromCursor(deltaTime)        
    }

    // tilting the text mesh
    if(textMesh) {
        const cursorX = mouse.x
        const cursorY = mouse.y

        // Target rotations based on cursor
        const targetX = - cursorY * 0.75
        const targetY = cursorX * 0.25

        const lerpFactor = 0.1

        // Smooth rotation using lerp
        textMesh.rotation.x = THREE.MathUtils.lerp(textMesh.rotation.x, targetX, lerpFactor)
        textMesh.rotation.y = THREE.MathUtils.lerp(textMesh.rotation.y, targetY, lerpFactor)
    }

    // Render
    renderer.render(scene, camera)

    stats.end();
    // Call tick again on the next frame
    window.requestAnimationFrame(tick)
}

handleResize()
tick()