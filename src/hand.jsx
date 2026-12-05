import { useEffect, useRef, useState } from 'react'
import { Camera, ChevronDown, ChevronUp } from 'lucide-react'
import { createHandTracker, idleHand } from './hand-gesture'

const handLinks=[
  [0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],
  [9,13],[13,14],[14,15],[15,16],[13,17],[0,17],[17,18],[18,19],[19,20],
]
const cdnSource = 'https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1675469240/'
const backupSource = import.meta.env.BASE_URL + 'mediapipe/hands/'
const scriptTimeout = 8000
const modelTimeout = 18000
const videoTimeout = 8000
let handConstructor

function withDeadline(work, signal, milliseconds) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(signal.reason); return }
    const finish = (complete, value) => {
      clearTimeout(timer)
      signal.removeEventListener('abort', cancel)
      complete(value)
    }
    const cancel = () => finish(reject, signal.reason)
    const timer = setTimeout(() => finish(reject, new DOMException('手势加载超时', 'TimeoutError')), milliseconds)
    signal.addEventListener('abort', cancel, { once: true })
    Promise.resolve(work).then(value => finish(resolve, value), error => finish(reject, error))
  })
}

async function loadHands(source, signal) {
  if (handConstructor) return handConstructor
  const script = document.createElement('script')
  script.crossOrigin = 'anonymous'
  script.src = source + 'hands.js'
  const result = new Promise((resolve, reject) => {
    script.onload = () => typeof window.Hands === 'function'
      ? resolve(window.Hands)
      : reject(new Error('手势组件无法启动'))
    script.onerror = () => reject(new Error('手势组件下载失败'))
    document.head.append(script)
  })
  try {
    handConstructor = await withDeadline(result, signal, scriptTimeout)
    return handConstructor
  } finally {
    script.onload = script.onerror = null
    script.remove()
  }
}

function releaseModel(model) {
  if (model) Promise.resolve().then(() => model.close()).catch(() => {})
}

export function HandController({ entered, currentHand, ring, onStatus }) {
  const videoRef=useRef(null), canvasRef=useRef(null)
  const beginCapture=useRef(null)
  const [expanded,setExpanded]=useState(true)
  const [previewReady,setPreviewReady]=useState(false)
  useEffect(()=>{
    let stream, engine, interval, cancelled=false, failed=false, sending=false, lastTime=-1
    let cameraPending=false, modelStatus='downloading'
    const controller=new AbortController()
    const entry=new Promise(resolve=>{beginCapture.current=resolve})
    const trackHand=createHandTracker()
    const video=videoRef.current, canvas=canvasRef.current, context=canvas.getContext('2d')
    const updateStatus=value=>{if(!cancelled)onStatus(value)}
    function publish(value) {
      currentHand.current=value
      if(ring.current){
        ring.current.style.display=value.present && value.gesture!=='fist'?'block':'none'
        if(ring.current.dataset.target!=='true'){
          ring.current.style.left=value.x*100+'%'
          ring.current.style.top=value.y*100+'%'
        }
        ring.current.dataset.pinch=value.gesture==='pinch'?'true':'false'
      }
    }
    function stopStream() {
      stream?.getTracks().forEach(track=>track.stop())
      video.srcObject=null
      if(!cancelled)setPreviewReady(false)
    }
    function closeEngine() {
      if(engine && !sending) {
        const active=engine
        engine=null
        releaseModel(active)
      }
    }
    function handleError(state='error') {
      if(cancelled||failed)return
      failed=true
      controller.abort()
      clearInterval(interval)
      stopStream()
      publish(idleHand)
      updateStatus(state)
      closeEngine()
    }
    function onResults(results) {
      if(cancelled)return
      const marks=results.multiHandLandmarks?.[0]
      const w=video.videoWidth,h=video.videoHeight
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
      const worldMarks=results.multiHandWorldLandmarks?.[0]
      publish(trackHand(marks,w/Math.max(1,h),performance.now(),worldMarks))
      if(!context)return
      context.clearRect(0,0,w,h)
      if(!marks)return
      context.strokeStyle='#71f0ba'
      context.lineWidth=2
      context.beginPath()
      for(const [a,b] of handLinks){
        context.moveTo(marks[a].x*w,marks[a].y*h)
        context.lineTo(marks[b].x*w,marks[b].y*h)
      }
      context.stroke()
      context.fillStyle='#ffe3a8'
      for(const p of marks){
        context.beginPath()
        context.arc(p.x*w,p.y*h,2.7,0,Math.PI*2)
        context.fill()
      }
    }
    function updateModelStatus(value) {
      modelStatus=value
      if(!cameraPending)updateStatus(value)
    }
    async function prepareModel() {
      const sources=location.protocol==='file:'?[cdnSource]:[cdnSource,backupSource]
      let lastError
      for(const source of sources) {
        let model
        try {
          updateModelStatus(source===cdnSource?'downloading':'retrying')
          const Hands=await loadHands(source,controller.signal)
          if(cancelled||failed)return
          model=new Hands({locateFile:file=>source+file})
          model.setOptions({maxNumHands:1,modelComplexity:0,minDetectionConfidence:.54,minTrackingConfidence:.5})
          model.onResults(onResults)
          updateModelStatus('initializing')
          await withDeadline(model.initialize(),controller.signal,modelTimeout)
          if(cancelled||failed){releaseModel(model);return}
          engine=model
          updateModelStatus('starting')
          return
        } catch (error) {
          releaseModel(model)
          if(cancelled||failed)return
          lastError=error
        }
      }
      handleError(lastError?.name==='TimeoutError'?'timeout':'error')
    }
    async function start() {
      if(!navigator.mediaDevices?.getUserMedia) {
        updateStatus('local')
        return
      }
      const model=prepareModel()
      const shouldStart=await entry
      if(!shouldStart||cancelled||failed)return
      cameraPending=true
      try {
        updateStatus('requesting')
        stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:640},height:{ideal:480}},audio:false})
      } catch (error) {
        handleError(error.name==='NotFoundError'?'missing':error.name==='NotAllowedError'?'denied':'video')
        return
      }
      if(cancelled||failed){stopStream();return}
      try {
        cameraPending=false
        updateStatus(modelStatus)
        video.srcObject=stream
        setPreviewReady(true)
        await Promise.all([model,withDeadline(video.play(),controller.signal,videoTimeout)])
        if(cancelled||failed)return
        updateStatus('ready')
        interval=setInterval(async()=>{
          if(cancelled||sending||video.readyState<2||lastTime===video.currentTime)return
          lastTime=video.currentTime
          sending=true
          try{await engine.send({image:video})}
          catch{handleError()}
          finally{sending=false;if(cancelled||!video.srcObject)closeEngine()}
        },75)
      } catch { handleError('video') }
    }
    start()
    return ()=>{
      cancelled=true
      controller.abort()
      beginCapture.current?.(false)
      beginCapture.current=null
      clearInterval(interval)
      stopStream()
      closeEngine()
      currentHand.current=idleHand
    }
  },[currentHand,ring,onStatus])
  useEffect(()=>{
    if(entered)beginCapture.current?.(true)
  },[entered])
  return <>
    <span className="hand-cursor" ref={ring} aria-hidden="true" />
    <aside className="hand-preview" aria-label="手势摄像头" data-preview={previewReady}>
      <div className="camera-feed" data-expanded={expanded} aria-hidden={!previewReady||!expanded}>
        <video ref={videoRef} muted autoPlay playsInline />
        <canvas ref={canvasRef} />
      </div>
      {previewReady&&<button type="button" className="camera-toggle" onClick={()=>setExpanded(v=>!v)} aria-expanded={expanded}>
        <Camera size={14}/>{expanded?'收起画面':'显示摄像头'}{expanded?<ChevronDown size={13}/>:<ChevronUp size={13}/>}
      </button>}
    </aside>
  </>
}
