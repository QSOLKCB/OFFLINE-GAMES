// SPDX-License-Identifier: Apache-2.0
// Optional Three.js r180 adapter for VANILLAJS camera-relative XYZ/RGB streams.
// Positions, colours and projection are authoritative in the host scene.
import * as T from './vendor/three/three.module.min.js';

const vertex = `
  uniform mat4 vp;
  uniform float fogRate;
  varying vec3 rgb;
  varying vec3 relative;
  void main(){
    relative=position;
    gl_Position=vp*vec4(position,1.);
    rgb=color*exp(-fogRate*max(0.,gl_Position.w));
  }`;
const fragment = `
  varying vec3 rgb;
  varying vec3 relative;
  void main(){
    #ifdef HULL
      // Camera-relative normals keep edge light stable as the camera orbits.
      vec3 n=normalize(cross(dFdx(relative),dFdy(relative)));
      vec3 eye=normalize(-relative);
      float edge=pow(1.-abs(dot(n,eye)),3.);
      float spec=pow(abs(dot(n,normalize(eye+vec3(-.4,.8,.28)))),24.);
      vec3 steel=vec3(.42,.72,1.)*edge*.24+vec3(.95,.87,.72)*spec*.32;
      gl_FragColor=vec4(rgb*1.13+steel,1.);
    #else
      gl_FragColor=vec4(rgb,0.);
    #endif
  }`;

// Adapted from FPSJS modules/fx/composite.js. Blur bright fragments only.
// Preserve the opaque hull mask so additive light falls across the sky below.
const composite = `
  uniform sampler2D image;
  uniform vec2 spread;
  varying vec2 coord;
  vec3 bright(vec2 offset){
    vec3 c=texture2D(image,coord+offset*spread).rgb;
    return c*smoothstep(.46,.8,max(c.r,max(c.g,c.b)));
  }
  void main(){
    vec4 base=texture2D(image,coord);
    vec3 halo=4.*bright(vec2(0.));
    halo+=2.*(bright(vec2(1.,0.))+bright(vec2(-1.,0.))+bright(vec2(0.,1.))+bright(vec2(0.,-1.)));
    halo+=bright(vec2(1.,1.))+bright(vec2(-1.,1.))+bright(vec2(1.,-1.))+bright(vec2(-1.,-1.));
    gl_FragColor=vec4(base.rgb+halo*(.64/16.),base.a);
  }`;

export class ThreeScene {
  constructor(background, lost) {
    const canvas=this.canvas=document.createElement('canvas');
    const context=canvas.getContext('webgl2',{alpha:true,premultipliedAlpha:true});
    if (!context) throw Error('WebGL 2 unavailable');
    canvas.className='gpu-scene';
    canvas.setAttribute('aria-hidden','true');
    this.renderer=new T.WebGLRenderer({canvas,context,alpha:true});
    this.renderer.autoClear=false;
    this.renderer.setClearColor(0,0);
    this.renderer.debug.onShaderError=()=>{throw Error('Shader compilation failed');};
    this.target=new T.WebGLRenderTarget(1,1,{samples:Math.min(4,context.getParameter(context.MAX_SAMPLES))});
    this.camera=new T.Camera();
    this.vp=new T.Matrix4();
    this.objects=new Map();
    this.screen=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
      uniforms:{image:{value:this.target.texture},spread:{value:new T.Vector2()}},
      vertexShader:'varying vec2 coord; void main(){ coord=uv; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader:composite,depthTest:false,depthWrite:false,blending:T.NoBlending
    }));
    this.screen.frustumCulled=false;
    this.lost=lost;
    canvas.addEventListener('webglcontextlost',lost);
    background.after(canvas);
  }
  begin(w,h,vp) {
    this.vp.fromArray(vp);
    if (w!==this.canvas.width || h!==this.canvas.height) {
      this.renderer.setSize(w,h,false);
      this.target.setSize(w,h);
      this.screen.material.uniforms.spread.value.set(1.6/w,1.6/h);
    }
    this.renderer.setRenderTarget(this.target);
    this.renderer.clear();
  }
  clearDepth() { this.renderer.state.buffers.depth.setMask(true); this.renderer.clearDepth(); }
  draw(mesh,additive,depthWrite,fog) {
    let obj=this.objects.get(mesh);
    const data=mesh.data;
    if (!obj || obj.stream.array.length<data.length) {
      this.release(mesh);
      // FOUNDRY-style owned, reusable dynamic attributes. Grow geometrically,
      // capped by the host stream instead of rebuilding buffers every frame.
      const capacity=Math.min(data.buffer.byteLength/24,2**Math.ceil(Math.log2(data.length/6)));
      const stream=new T.InterleavedBuffer(new Float32Array(capacity*6),6).setUsage(T.DynamicDrawUsage);
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.InterleavedBufferAttribute(stream,3,0));
      geo.setAttribute('color',new T.InterleavedBufferAttribute(stream,3,3));
      const material=new T.ShaderMaterial({
        uniforms:{vp:{value:this.vp},fogRate:{value:fog}},defines:additive ? {} : {HULL:1},
        vertexShader:vertex,fragmentShader:fragment,vertexColors:true,side:T.DoubleSide,
        depthWrite,transparent:additive,forceSinglePass:true,
        blending:additive ? T.CustomBlending : T.NoBlending,
        blendSrc:T.OneFactor,blendDst:T.OneFactor
      });
      obj=mesh.mode==='lines' ? new T.LineSegments(geo,material) : new T.Mesh(geo,material);
      obj.stream=stream;
      obj.frustumCulled=false;
      this.objects.set(mesh,obj);
    }
    obj.stream.array.set(data);
    obj.stream.addUpdateRange(0,data.length);
    obj.stream.needsUpdate=true;
    obj.material.uniforms.fogRate.value=fog;
    obj.geometry.setDrawRange(0,data.length/6);
    this.renderer.render(obj,this.camera);
  }
  end() {
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.screen,this.camera);
  }
  release(mesh) {
    const obj=this.objects.get(mesh);
    if (!obj) return;
    obj.geometry.dispose(); obj.material.dispose();
    this.objects.delete(mesh);
  }
  dispose() {
    this.canvas.removeEventListener('webglcontextlost',this.lost);
    for (const mesh of this.objects.keys()) this.release(mesh);
    this.screen.geometry.dispose(); this.screen.material.dispose();
    this.target.dispose(); this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.canvas.remove();
  }
}
