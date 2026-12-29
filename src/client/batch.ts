// Many copies of one model, drawn in a single call.

import * as THREE from 'three'

export class Batch {
  readonly mesh: THREE.InstancedMesh
  fx: THREE.InstancedBufferAttribute
  n = 0
  private cap: number
  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, shadow: boolean, cap = 260) {
    this.cap = cap
    this.fx = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3)
    this.fx.setUsage(THREE.DynamicDrawUsage)
    geo.setAttribute('aFx', this.fx)
    this.mesh = new THREE.InstancedMesh(geo, mat, cap)
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.mesh.castShadow = shadow
    this.mesh.receiveShadow = true
    this.mesh.frustumCulled = false
    this.mesh.setColorAt(0, new THREE.Color(1, 1, 1))
  }
  add(m: THREE.Matrix4, tint: THREE.Color, hit: number, glow: number, fade: number) {
    if (this.n >= this.cap) return
    this.mesh.setMatrixAt(this.n, m)
    this.mesh.setColorAt(this.n, tint)
    this.fx.setXYZ(this.n, hit, glow, fade)
    this.n++
  }
  end() {
    this.mesh.count = this.n
    this.mesh.visible = this.n > 0
    if (!this.n) return
    for (const a of [this.mesh.instanceMatrix, this.mesh.instanceColor!, this.fx]) {
      a.clearUpdateRanges()
      a.addUpdateRange(0, this.n * a.itemSize)
      a.needsUpdate = true
    }
  }
}
