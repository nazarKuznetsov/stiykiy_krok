// The poster and question number remain functional without a GPU.
;(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const stage = document.querySelector('.stage')
  const light = document.querySelector('.light')
  const scene = light.parentElement
  const wake = scene.querySelector('.wake')
  // Project the expanding waves onto the water plane at the point of contact.
  function ripple() {
    if (reduced.matches || !wake.animate || wake.getAnimations().length) return
    for (const delay of [0,320,640]) {
      wake.animate([
        {transform:'scale(.12)',opacity:0},
        {transform:'scale(.32)',opacity:.95,offset:.21},
        {transform:'scale(.73)',opacity:.48,offset:.62},
        {transform:'scale(1)',opacity:0}
      ],{duration:2250,delay})
    }
  }
  stage.addEventListener('pointerdown',event=>{
    if(!event.target.closest('button,a')) ripple()
  })
  let overShoe = false
  const dial = document.querySelector('.dial')
  const canvas = dial.querySelector('canvas')
  const step = document.getElementById('step')
  let x = 0, y = 0
  let refresh = () => {}
  window.addEventListener('pointermove', event => {
    if (reduced.matches || event.pointerType !== 'mouse') return
    x = event.clientX / innerWidth * 2 - 1
    y = event.clientY / innerHeight * 2 - 1
    if (stage.offsetHeight) {
      const area = scene.getBoundingClientRect()
      if (event.clientY > area.bottom) return
      const position = (event.clientX - area.left) / area.width
      const onShoe = position > .52 && position < .98 && event.clientY > area.top
      if(onShoe && !overShoe) ripple()
      overShoe = onShoe
      light.style.setProperty('--x', (event.clientX - area.left) + 'px')
      light.style.setProperty('--y', (event.clientY - area.top) + 'px')
    }
    refresh()
  }, {passive:true})

  // Orthographic ray marching through a tilted, fluted glass torus.
  const gl = canvas.getContext('webgl', {alpha:true, antialias:false, premultipliedAlpha:false})
  if (!gl) return
  const program = gl.createProgram()
  function shader(type, source) {
    const s = gl.createShader(type)
    gl.shaderSource(s, source)
    gl.compileShader(s)
    if (!gl.getShaderParameter(s,gl.COMPILE_STATUS)) return false
    gl.attachShader(program,s)
    gl.deleteShader(s)
    return true
  }
  if (!shader(gl.VERTEX_SHADER,`
    attribute vec2 position;
    varying vec2 uv;
    void main(){ uv=position; gl_Position=vec4(position,0.,1.); }
  `) || !shader(gl.FRAGMENT_SHADER,`
    precision highp float;
    varying vec2 uv;
    uniform vec2 mouse;
    uniform float phase, amount;
    mat2 rot(float a) { return mat2(cos(a),-sin(a),sin(a),cos(a)); }
    vec3 local(vec3 p) {
      p.xz *= rot(.20+mouse.x*.22);
      p.yz *= rot(-.26+mouse.y*.22);
      return p;
    }
    float surface(vec3 p) {
      float a=atan(p.y,p.x);
      float wave=sin(a*3.+phase);
      vec2 tube=vec2(length(p.xy)-.681-.03*wave,p.z-.083*cos(a*3.+phase));
      return length(tube)-.187-.035*wave-.011*cos(a*8.-phase+3.*atan(tube.y,tube.x));
    }
    vec3 studio(vec3 d) {
      vec3 sky=mix(vec3(.12,.22,.85),vec3(.89,.99,1.),smoothstep(-.8,.7,d.y));
      sky=mix(sky,vec3(.73,.45,1.),smoothstep(.15,.95,d.x));
      sky+=vec3(.8)*smoothstep(.92,.99,cos(8.*d.x+3.*d.z));
      sky+=vec3(.86,.95,1.)*smoothstep(.7,.99,cos(9.*d.y+1.));
      return sky;
    }
    void main(){
      if(length(uv)>1. || length(uv)<.31)discard;
      vec3 ray=local(vec3(0.,0.,-1.));
      vec3 p=local(vec3(uv,1.15));
      for(int i=0;i<38;i++) {
        float gap=surface(p);
        if(gap<.001)break;
        if(gap>3.)discard;
        p+=gap*ray*.78;
      }
      if(surface(p)>.003) discard;
      vec2 e=vec2(.0015,0.);
      vec3 n=normalize(vec3(surface(p+e.xyy)-surface(p-e.xyy),
                            surface(p+e.yxy)-surface(p-e.yxy),
                            surface(p+e.yyx)-surface(p-e.yyx)));
      vec3 r=reflect(ray,n);
      vec3 t=refract(ray,n,.69);
      float rim=pow(1.-clamp(dot(n,-ray),0.,1.),2.);
      float fraction=fract(.25-atan(p.y,p.x)/6.2831853);
      float filled=1.-smoothstep(amount-.003,amount+.003,fraction);
      vec3 blue=mix(vec3(.61,.8,1.),vec3(.065,.19,.98),filled);
      vec3 color=blue*(.3+.68*studio(t))+.10*studio(r);
      color+=pow(max(vec3(0.),studio(r)-.90),vec3(3.))*.65;
      color+=vec3(.42,.14,.56)*pow(.5+.5*sin(18.*t.y+phase),6.);
      color=mix(color,studio(r),rim);
      color+=.35*smoothstep(.86,1.,rim);
      gl_FragColor=vec4(color,1.);
    }
  `)) return
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) return
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW)
  const position=gl.getAttribLocation(program,'position')
  gl.enableVertexAttribArray(position)
  gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0)
  const mouse=gl.getUniformLocation(program,'mouse')
  const phase=gl.getUniformLocation(program,'phase')
  const amount=gl.getUniformLocation(program,'amount')
  let frame=0, angle=0, mx=0, my=0
  function render(){
    frame=0
    if (!dial.offsetWidth || document.hidden || gl.isContextLost()) return
    const size = Math.min(820,Math.round(dial.offsetWidth*Math.max(1.6,devicePixelRatio)))
    if (size!==canvas.width) {
      canvas.width=canvas.height=size
      gl.viewport(0,0,size,size)
    }
    const target=Number(step.textContent)
    const ease=reduced.matches?1:.14
    mx+=(x-mx)*ease
    my+=(y-my)*ease
    angle+=(target-angle)*ease
    gl.uniform2f(mouse,mx,my)
    gl.uniform1f(phase,angle*.64)
    gl.uniform1f(amount,target/8)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.drawArrays(gl.TRIANGLES,0,3)
    canvas.dataset.renderer='webgl'
    if (Math.abs(mx-x)+Math.abs(my-y)+Math.abs(target-angle)>.005) refresh()
  }
  refresh=()=>{ if(!frame && !document.getElementById('quiz').hidden) frame=requestAnimationFrame(render) }
  new ResizeObserver(refresh).observe(dial)
  new MutationObserver(refresh).observe(step,{childList:true})
  document.addEventListener('visibilitychange',refresh)
  canvas.addEventListener('webglcontextlost',()=>{delete canvas.dataset.renderer})
})()
