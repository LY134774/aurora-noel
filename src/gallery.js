import * as T from 'three'

const turn = Math.PI * 2

function roundedOutline(path, width, height, radius) {
  const x = width / 2, y = height / 2
  path.moveTo(-x + radius, -y)
  path.lineTo(x - radius, -y)
  path.quadraticCurveTo(x, -y, x, -y + radius)
  path.lineTo(x, y - radius)
  path.quadraticCurveTo(x, y, x - radius, y)
  path.lineTo(-x + radius, y)
  path.quadraticCurveTo(-x, y, -x, y - radius)
  path.lineTo(-x, -y + radius)
  path.quadraticCurveTo(-x, -y, -x + radius, -y)
  return path
}

function metalRing(width, height, opening, depth, bevel, z) {
  const shape = roundedOutline(new T.Shape(), width, height, .044)
  shape.holes.push(roundedOutline(new T.Path(), opening, opening, .024))
  const ring = new T.ExtrudeGeometry(shape, {
    depth, bevelEnabled: true, bevelSegments: 2,
    bevelSize: bevel, bevelThickness: bevel, curveSegments: 4,
  })
  ring.translate(0, 0, z)
  return ring
}

// 专供相框使用的反射环境：暖主光 + 冷补光 + 细长灯条，金属边缘才会有锐利高光
function frameEnvironment(renderer) {
  const pmrem = new T.PMREMGenerator(renderer)
  const studio = new T.Scene()
  studio.background = new T.Color('#0a111c')
  const panel = (width, height, position, color, power) => {
    const mesh = new T.Mesh(
      new T.PlaneGeometry(width, height),
      new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(power), side: T.DoubleSide })
    )
    mesh.position.set(...position)
    mesh.lookAt(0, 0, 0)
    studio.add(mesh)
  }
  panel(7.2, 3.4, [-4.6, 2.7, 5.4], '#fff2d8', 5.4)
  panel(4.4, 5.6, [5.1, .9, 4.4], '#cfe2ff', 2.1)
  panel(.62, 7.4, [-1.1, 3.4, -4.9], '#ffffff', 9)
  panel(.34, 6.2, [3.6, -1.4, -3.8], '#ffe4b4', 6.5)
  panel(6.4, 1.1, [0, -3.9, 2.7], '#ffd6a1', 2.8)
  const texture = pmrem.fromScene(studio, .015).texture
  studio.traverse(object => {
    object.geometry?.dispose()
    object.material?.dispose()
  })
  pmrem.dispose()
  return texture
}

// 细密横向拉丝，让平面反射带一点真实金属的粗糙感
function brushedMetal() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const context = canvas.getContext('2d')
  context.fillStyle = '#8f8f8f'
  context.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 12000; i++) {
    const value = 95 + Math.floor(Math.random() * 110)
    context.fillStyle = `rgba(${value},${value},${value},.22)`
    context.fillRect(0, Math.random() * 512, 512, 1)
  }
  const texture = new T.CanvasTexture(canvas)
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.repeat.set(2, 2)
  return texture
}

function metalFrame(envMap, brushed) {
  const rail = metalRing(1.34, 1.34, 1.182, .102, .025, -.052)
  const lip = metalRing(1.208, 1.208, 1.154, .020, .008, .054)
  const plate = new T.BoxGeometry(1.196, 1.196, .087)
  const artPlane = new T.PlaneGeometry(1.159, 1.159)
  const gold = new T.MeshPhysicalMaterial({
    color: '#e7bd82', metalness: 1, roughness: .33, roughnessMap: brushed,
    envMap, envMapIntensity: 3.1, clearcoat: .65, clearcoatRoughness: .07,
  })
  const polished = new T.MeshPhysicalMaterial({
    color: '#fff0c8', metalness: 1, roughness: .055, envMap, envMapIntensity: 4,
  })
  const softGold = gold.clone()
  softGold.setValues({ metalness: .80, roughness: .46, envMapIntensity: .70, clearcoat: .10, clearcoatRoughness: .40 })
  const softLip = polished.clone()
  softLip.setValues({ color: '#e2bb84', metalness: .76, roughness: .44, envMapIntensity: .58 })
  const backing = new T.MeshStandardMaterial({
    color: '#292e34', metalness: .92, roughness: .3, envMap, envMapIntensity: 1.7,
  })
  const sealPoints = []
  for(let arm = 0; arm < 6; arm++) {
    const angle = arm * turn / 6 + Math.PI / 2
    const x = Math.cos(angle), y = Math.sin(angle)
    sealPoints.push(0, 0, -.046, x * .135, y * .135, -.046)
    sealPoints.push(x * .086, y * .086, -.046, x * .114 - y * .036, y * .114 + x * .036, -.046)
    sealPoints.push(x * .086, y * .086, -.046, x * .114 + y * .036, y * .114 - x * .036, -.046)
  }
  const seal = new T.BufferGeometry()
  seal.setAttribute('position', new T.Float32BufferAttribute(sealPoints, 3))
  const engraving = new T.LineBasicMaterial({ color: '#ad9471', transparent: true, opacity: .75 })

  return {
    make() {
      const pivot = new T.Group()
      const outer = new T.Mesh(rail, gold)
      const inner = new T.Mesh(lip, polished)
      const box = new T.Mesh(plate, backing)
      const art = new T.Mesh(artPlane, new T.MeshBasicMaterial({ color: '#b5ac95', toneMapped: false, fog: false }))
      art.position.z = .053
      pivot.add(outer, inner, box, new T.LineSegments(seal, engraving), art)
      const hitbox = new T.Mesh(plate, backing)
      const previewHitbox = new T.Mesh(plate, backing)
      hitbox.visible = previewHitbox.visible = false
      return { pivot, outer, inner, art, hitbox, previewHitbox }
    },
    setCloseup(card, closeup) {
      card.outer.material = closeup ? softGold : gold
      card.inner.material = closeup ? softLip : polished
    },
    dispose() {
      for (const resource of [rail, lip, plate, artPlane, seal, gold, polished, softGold, softLip, backing, engraving, brushed, envMap])resource.dispose()
    },
  }
}

export function makeGallery(reduce, renderer) {
  const root = new T.Group()
  const cards = new Map()
  const ray = new T.Raycaster()
  const pointer = new T.Vector2(), hoverPoint = new T.Vector2()
  const desired = new T.Vector3()
  const preview = new T.Vector3(), previewOffset = new T.Vector3()
  const facing = new T.Quaternion(), desiredRotation = new T.Quaternion(), pitch = new T.Quaternion()
  const up = new T.Vector3(0, 1, 0)
  const maxAnisotropy = renderer.capabilities.getMaxAnisotropy()
  const loader = new T.TextureLoader()
  const results = []
  let frameModel = null, pending = []
  let hitTargets = [], hovered = null, foreground = null, animated = null
  let previewLoad = null, previewWait = 0
  let nextPosition = 0
  let horizontalSpread = 1.1
  let portrait = false

  function positionCard(card) {
    const radius = 8 + Math.floor(card.index / 8) % 3 * .47
    const height = portrait
      ? -3.65 + ((card.index * 8 + 8) % 23) * .49
      : -3.56 + (card.index * 7 % 13) * .72
    card.home.set(Math.sin(card.angle) * radius * horizontalSpread, height, Math.cos(card.angle) * radius)
  }

  function resize(aspect) {
    portrait = aspect < .65
    horizontalSpread = T.MathUtils.clamp(aspect / .81, .3, 1.1)
    for (const card of cards.values()) positionCard(card)
  }

  function setPhotoTexture(card, texture) {
    card.art.material.map = texture
    if (texture) {
      const ratio = texture.image.width / texture.image.height
      card.art.scale.set(Math.min(1, ratio), Math.min(1, 1 / ratio), 1)
    }
    card.art.material.color.set(texture ? '#ffffff' : '#b5ac95')
    card.art.material.needsUpdate = true
  }

  function stopPreview() {
    if (!previewLoad) return
    const { card, controller, texture } = previewLoad
    previewLoad = null
    controller.abort()
    if (texture) {
      setPhotoTexture(card, card.thumbnailTexture)
      texture.dispose()
    }
  }

  async function loadPreview(card) {
    const controller = new AbortController()
    const load = { card, controller, texture: null }
    previewLoad = load
    let url
    try {
      const blob = await card.loadPhoto(controller.signal)
      if (controller.signal.aborted) return
      url = URL.createObjectURL(blob)
      const texture = await loader.loadAsync(url)
      if (controller.signal.aborted) {
        texture.dispose()
        return
      }
      texture.colorSpace = T.SRGBColorSpace
      texture.anisotropy = maxAnisotropy
      load.texture = texture
      setPhotoTexture(card, texture)
    } catch {
      // Keep the thumbnail visible if the larger photo is unavailable.
    } finally {
      if (url) URL.revokeObjectURL(url)
    }
  }

  function update(items) {
    const current = new Set(items.map(item => item.id))
    for (const [id, card] of cards) {
      if (current.has(id)) continue
      if (previewLoad?.card === card) stopPreview()
      root.remove(card.group)
      card.thumbnailTexture?.dispose()
      card.art.material.dispose()
      cards.delete(id)
    }
    pending = items.filter(item => !cards.has(item.id))
    hitTargets = [...cards.values()].map(card => card.hitbox)
    if (!cards.has(hovered)) hovered = null
    if (!cards.has(animated)) animated = null
    if (!cards.has(foreground)) foreground = null
  }

  function revealNext() {
    const item = pending.shift()
    if (!item || cards.has(item.id)) return
    frameModel ??= metalFrame(frameEnvironment(renderer), brushedMetal())
    const index = nextPosition++
    const angle = index * 2.399963 + .53
    const home = new T.Vector3()
    const group = new T.Group()
    group.scale.setScalar(.87)
    const frame = frameModel.make()
    const display = new T.Group()
    frame.hitbox.userData.id = frame.previewHitbox.userData.id = item.id
    display.add(frame.pivot, frame.previewHitbox)
    group.add(display, frame.hitbox)
    root.add(group)
    const card = {...frame, group, display, home, index, angle, id: item.id, flipTime: 1,
      loadPhoto: item.loadPhoto, thumbnailTexture: null}
    positionCard(card)
    group.position.copy(home)
    cards.set(item.id, card)
    hitTargets.push(frame.hitbox)
    loader.load(item.thumbnail??item.url, texture => {
      if (cards.get(item.id) !== card) {
        texture.dispose()
        return
      }
      texture.colorSpace = T.SRGBColorSpace
      texture.anisotropy = maxAnisotropy
      card.thumbnailTexture = texture
      if (previewLoad?.card !== card || !previewLoad.texture) setPhotoTexture(card, texture)
    }, undefined, () => {})
  }

  function hitTest(camera, x, y, preferTreeFrames = false) {
    root.updateWorldMatrix(true, true)
    ray.setFromCamera(pointer.set(x, y), camera)
    results.length = 0
    ray.intersectObjects(hitTargets, false, results)
    const approaching = cards.get(foreground)
    if (approaching && (!preferTreeFrames || results.length === 0)) {
      ray.intersectObject(approaching.previewHitbox, false, results)
    }
    return results[0]?.object.userData.id ?? null
  }

  function nextPhoto(previous) {
    const ids = [...cards.keys()]
    if (!ids.length) return null
    return ids[(ids.indexOf(previous) + 1) % ids.length]
  }

  function frame(camera, input, time, dt, orbitAngle, selectedPhoto) {
    if (!input.active || selectedPhoto) {
      hovered = null
    } else {
      // Floating frames must not change selection while the viewer's pointer stays put.
      const moved = Math.hypot((input.x - hoverPoint.x) * camera.aspect, input.y - hoverPoint.y) >= .008
      if (!hovered || moved) {
        hoverPoint.set(input.x, input.y)
        hovered = hitTest(camera, input.x, input.y, true)
      }
    }
    const displayed = cards.has(selectedPhoto) ? selectedPhoto : hovered
    if (displayed !== animated) {
      stopPreview()
      previewWait = 0
      if (displayed && !reduce) cards.get(displayed).flipTime = 0
      animated = displayed
    }
    const viewedCard = cards.get(displayed)
    if (viewedCard?.loadPhoto && !previewLoad) {
      previewWait += dt
      if (previewWait >= .22) loadPreview(viewedCard)
    }
    root.getWorldQuaternion(facing).invert().multiply(camera.quaternion)
    if (displayed) {
      foreground = displayed
      const depth = Math.max(5.4, 3.0 / camera.aspect)
      preview.set(.10, -.14, -depth).applyQuaternion(camera.quaternion).add(camera.position)
    }

    const movement = 1 - Math.exp(-dt * 5.6)
    const alignment = 1 - Math.exp(-dt * 9)
    for (const card of cards.values()) {
      const active = card.id === displayed
      desired.copy(card.home)
      if (!reduce) desired.y += Math.sin(time * .92 + card.index * 1.3) * .16
      const tilt = active ? 0 : Math.sin(orbitAngle + card.angle) * .36
      desiredRotation.copy(facing).multiply(pitch.setFromAxisAngle(up, tilt))
      card.group.position.lerp(desired, movement)
      card.group.quaternion.slerp(desiredRotation, alignment)
      previewOffset.set(0, 0, 0)
      if (active) card.group.worldToLocal(previewOffset.copy(preview))
      card.display.position.lerp(previewOffset, movement)
      const zoom = active ? 1.3 / card.group.scale.x : 1
      card.display.scale.setScalar(T.MathUtils.damp(card.display.scale.x, zoom, 7.4, dt))
      frameModel.setCloseup(card, active || card.display.scale.x > 1.10)
      if (!active && card.id === foreground && card.display.position.lengthSq() < .01) foreground = null
      if (card.flipTime < 1) {
        card.flipTime = Math.min(1, card.flipTime + dt / .65)
        const rotation = T.MathUtils.smoothstep(card.flipTime, 0, 1)
        card.pivot.rotation.y = rotation < 1 ? rotation * turn : 0
      }

    }
    return hovered
  }

  return {
    root, update, resize, frame, hitTest, nextPhoto, revealNext,
    dispose() {
      update([])
      frameModel?.dispose()
    },
  }
}
