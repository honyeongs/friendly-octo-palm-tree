let pondMirror, skyLamp;
function setupLight() {
  const { terrain, pond } = scene.userData;
  const cloudTime = { value: 0 },
    coverage = { value: 0 };
  terrain.material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { cloudTime, coverage });
    shader.vertexShader =
      'varying vec2 groundUV;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\ngroundUV=position.xz;',
      );
    shader.fragmentShader =
      'uniform float cloudTime,coverage; varying vec2 groundUV;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        '#include <color_fragment>\nvec2 uvC=groundUV*.081+vec2(cloudTime*.06,cloudTime*.018);float shade=sin(uvC.x+sin(uvC.y*1.3))+cos(uvC.y+sin(uvC.x*.62))+.32*sin(2.2*uvC.x+uvC.y);diffuseColor.rgb*=1.-coverage*smoothstep(.4,1.6,shade);',
      );
  };
  scene.userData.clouds = { cloudTime, coverage };
  pondMirror = new Reflector(new THREE.CircleGeometry(6.46, 48), {
    textureWidth: 384,
    textureHeight: 384,
    color: 0x80c6c7,
    clipBias: 0.003,
    multisample: 0,
  });
  pondMirror.rotation.x = -Math.PI / 2;
  pondMirror.position.copy(pond.position);
  pondMirror.position.y += 0.013;
  const m = pondMirror.material;
  m.uniforms.clockPhase = { value: 0 };
  m.uniforms.dusk = { value: 0 };
  m.fragmentShader =
    'uniform float clockPhase,dusk;\n' +
    m.fragmentShader
      .replace(
        /vec4 base = texture2DProj[^;]*;/,
        'vec4 uvR=vUv;uvR.x+=uvR.w*.006*sin(uvR.y/uvR.w*192.+clockPhase*2.);vec4 base=texture2DProj(tDiffuse,uvR);',
      )
      .replace(
        'blendOverlay( base.rgb, color )',
        'mix(vec3(.16,.50,.52)*(1.-dusk*.75),base.rgb,.39)',
      );
  scene.add(pondMirror);
  skyLamp = new THREE.PointLight(0xffc37e, 0, 15, 1.55);
  scene.add(skyLamp);
}
function updateLight() {
  const d = scene.userData,
    angle = (gameTime - 0.25) * Math.PI * 2;
  d.sun.position.set(-85 * Math.cos(angle), 46 + 62 * Math.max(0, Math.sin(angle)), 44);
  d.clouds.cloudTime.value = simTime;
  d.clouds.coverage.value = save.quality === 'low' ? 0 : (1 - nightValue) * (0.12 + 0.1 * rain);
  const p = car.position;
  pondMirror.visible =
    running && save.quality === 'high' && planarDistance(p, d.pond.position) < 36;
  pondMirror.material.uniforms.clockPhase.value = simTime;
  pondMirror.material.uniforms.dusk.value = nightValue;
  const closest = spots
    .filter((s) => s.group)
    .reduce((a, s) => (planarDistance(p, a.zone) < planarDistance(p, s.zone) ? a : s));
  skyLamp.position.set(
    (closest.zone.x + closest.x) * 0.5,
    terrainHeight(closest.x, closest.z) + 3.8,
    (closest.zone.z + closest.z) * 0.5,
  );
  if (festival.length && planarDistance(p, d.pond.position) < 21) skyLamp.position.set(49, 4.8, 14);
  skyLamp.intensity =
    save.quality === 'low'
      ? 0
      : nightValue * 17 * Math.max(0, 1 - planarDistance(p, closest.zone) / 16);
}
