import * as THREE from 'three';

// Minimal post-processing stack with no addon dependency:
//   scene → HDR colour target → bright-pass → 2×(downsample + separable blur)
//   → composite (ACES tone map, bloom add, soft vignette, subtle grain).
// Bloom is what lets orange/azure effects actually glow on an alabaster field.

const QUAD=new THREE.PlaneGeometry(2,2);
const VERT=`varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;
function pass(fragment,uniforms){const m=new THREE.ShaderMaterial({uniforms,vertexShader:VERT,fragmentShader:fragment,depthTest:false,depthWrite:false,toneMapped:false});const s=new THREE.Scene();s.add(new THREE.Mesh(QUAD,m));return {scene:s,material:m};}
const CAM=new THREE.OrthographicCamera(-1,1,1,-1,0,1);

export class Pipeline{
  constructor(renderer,{strength=.55,threshold=.78,radius=1.25,vignette=.28}={}){
    this.renderer=renderer;this.enabled=true;this.strength=strength;
    const opts={type:THREE.HalfFloatType,colorSpace:THREE.LinearSRGBColorSpace,depthBuffer:true,samples:renderer.capabilities.isWebGL2?4:0};
    this.hdr=new THREE.WebGLRenderTarget(1,1,opts);
    this.bright=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,depthBuffer:false});
    this.blurA=[new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,depthBuffer:false}),new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,depthBuffer:false})];
    this.blurB=[new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,depthBuffer:false}),new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,depthBuffer:false})];
    // The scene pass is rendered *with* three's ACES tone mapping, so the buffer is already
    // display-referred linear (0..1). Only the brightest few percent — emissive cores,
    // additive glows, highlights — pass the threshold; pale stone stays crisp.
    this.brightPass=pass(`varying vec2 vUv;uniform sampler2D tex;uniform float threshold;
      void main(){vec3 c=texture2D(tex,vUv).rgb;float l=max(c.r,max(c.g,c.b));float k=smoothstep(threshold,min(1.,threshold+.18),l);gl_FragColor=vec4(c*k,1.);}`,
      {tex:{value:null},threshold:{value:threshold}});
    this.blurPass=pass(`varying vec2 vUv;uniform sampler2D tex;uniform vec2 dir;uniform float radius;
      void main(){vec2 px=dir*radius;vec3 c=texture2D(tex,vUv).rgb*.227;
        c+=(texture2D(tex,vUv+px*1.384).rgb+texture2D(tex,vUv-px*1.384).rgb)*.316;
        c+=(texture2D(tex,vUv+px*3.230).rgb+texture2D(tex,vUv-px*3.230).rgb)*.070;
        gl_FragColor=vec4(c,1.);}`,{tex:{value:null},dir:{value:new THREE.Vector2()},radius:{value:radius}});
    // Composite = scene + bloom (screen blend so highlights don't clip to white) + vignette + grain.
    // Output stays linear; three encodes to sRGB once when drawing to the canvas.
    this.composite=pass(`varying vec2 vUv;uniform sampler2D tex,bloomA,bloomB;uniform float strength,vignette,time;
      float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      void main(){vec3 c=texture2D(tex,vUv).rgb;vec3 b=(texture2D(bloomA,vUv).rgb*.55+texture2D(bloomB,vUv).rgb*.8)*strength;
        c=1.-(1.-c)*(1.-clamp(b,0.,1.));
        vec2 d=vUv-.5;float v=1.-dot(d,d)*vignette*1.6;c*=mix(.9,1.,clamp(v,0.,1.));
        c+=(hash(vUv*vec2(1920.,1080.)+time)-.5)*.006;
        gl_FragColor=vec4(c,1.);}`,
      {tex:{value:null},bloomA:{value:null},bloomB:{value:null},strength:{value:strength},vignette:{value:vignette},time:{value:0}});
  }
  setSize(w,h){const pr=this.renderer.getPixelRatio();const W=Math.max(1,Math.floor(w*pr)),H=Math.max(1,Math.floor(h*pr));this.hdr.setSize(W,H);this.bright.setSize(W>>1,H>>1);this.blurA.forEach(t=>t.setSize(W>>1,H>>1));this.blurB.forEach(t=>t.setSize(W>>2,H>>2));this.size={W,H};}
  render(scene,camera,time=0){
    const r=this.renderer;
    if(!this.enabled){r.setRenderTarget(null);r.render(scene,camera);return;}
    // Scene → tone-mapped linear target (three applies ACES per-material in the scene pass).
    r.setRenderTarget(this.hdr);r.clear();r.render(scene,camera);
    this.brightPass.material.uniforms.tex.value=this.hdr.texture;r.setRenderTarget(this.bright);r.render(this.brightPass.scene,CAM);
    this.blur(this.bright.texture,this.blurA,1/(this.size.W>>1),1/(this.size.H>>1));
    this.blur(this.blurA[1].texture,this.blurB,1/(this.size.W>>2),1/(this.size.H>>2));
    const u=this.composite.material.uniforms;u.tex.value=this.hdr.texture;u.bloomA.value=this.blurA[1].texture;u.bloomB.value=this.blurB[1].texture;u.strength.value=this.strength;u.time.value=time%100;
    // Full-screen quads must not be tone-mapped again; their materials opt out via toneMapped=false.
    r.setRenderTarget(null);r.render(this.composite.scene,CAM);
  }
  blur(input,targets,dx,dy){const u=this.blurPass.material.uniforms;const r=this.renderer;u.tex.value=input;u.dir.value.set(dx,0);r.setRenderTarget(targets[0]);r.render(this.blurPass.scene,CAM);u.tex.value=targets[0].texture;u.dir.value.set(0,dy);r.setRenderTarget(targets[1]);r.render(this.blurPass.scene,CAM);}
  dispose(){for(const t of [this.hdr,this.bright,...this.blurA,...this.blurB])t.dispose();}
}
