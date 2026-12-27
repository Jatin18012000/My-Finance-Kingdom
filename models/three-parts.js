/*
 * The parts of three.js the kingdom needs, bundled into public/vendor/three.js so the app loads nothing from outside:
 *   npm install three@0.188.0 esbuild
 *   npx esbuild three-parts.js --bundle --format=esm --minify --target=safari16.4 --legal-comments=none --outfile=../public/vendor/three.js
 * (keep the first line of the old file, it names the licence)
 */
export { WebGLRenderer, WebGLRenderTarget, Scene, PerspectiveCamera, OrthographicCamera, Mesh, InstancedMesh, Group, BufferGeometry, BufferAttribute, InstancedBufferGeometry, InstancedBufferAttribute,
  PlaneGeometry, ShaderMaterial, DirectionalLight, Color, Vector2, Vector3, Vector4, Matrix3, Matrix4, Quaternion, Euler, Plane, Ray, Raycaster, Sphere, Box3, Frustum,
  PMREMGenerator, DataArrayTexture, DataTexture, Texture, WebGLArrayRenderTarget, WebGLCubeRenderTarget, DepthTexture, CylinderGeometry, SphereGeometry, OctahedronGeometry, GLSL3, LessEqualDepth, StaticDrawUsage, DynamicDrawUsage,
  HalfFloatType, FloatType, UnsignedByteType, UnsignedInt101111Type, RGBAFormat, RGBFormat, RedFormat, LinearFilter, NearestFilter, LinearMipmapLinearFilter, RepeatWrapping, ClampToEdgeWrapping, SRGBColorSpace, LinearSRGBColorSpace, NoColorSpace,
  PCFShadowMap, VSMShadowMap, BasicShadowMap, NoToneMapping, FrontSide, BackSide, DoubleSide, NoBlending, NormalBlending, AdditiveBlending, CustomBlending, OneFactor, OneMinusSrcAlphaFactor, RGBADepthPacking, REVISION, UniformsUtils, UniformsLib, ShaderChunk, ShaderLib, MathUtils } from 'three';
