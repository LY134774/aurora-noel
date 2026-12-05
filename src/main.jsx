import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Aperture, CircleHelp, Gift, Hand, ImagePlus, Images, Mouse, Music2, Pause, Snowflake, Sparkles, Trash2, X,
} from 'lucide-react'
import { dateCountdown, defaultPhotos, localRead, localWrite, photoStorage } from './data'
import { useSound } from './sound'
import { HandController } from './hand'
import { albumLink, openAlbum } from './private-album'
import { idleHand } from './hand-gesture'
import { loadGift, loadGiftAudio } from './share'
import './styles.css'

const lite=new URLSearchParams(location.search).has('lite')
const initialSettings={
  particles:lite?1500:6000,boxes:lite?80:220,bells:lite?80:220,
  primary:'#ffd98a',accent:'#ff5964',box1:'#a02a41',box2:'#2d7561',bellColor:'#f2c14e',
}
const defaultMessage='愿今夜的星光，落在你身旁。'
const storageKeys={removed:'ct_removed_defaults'}
const cameraMessage={
  downloading:'正在下载手势组件',
  initializing:'正在初始化手势模型',
  retrying:'正在切换备用下载线路',
  starting:'正在开启手势识别',
  timeout:'手势加载超时，可重试或拖动转树',
  video:'摄像头画面无法打开，可拖动转树',
  requesting:'请允许使用摄像头',
  ready:'手势已就绪',
  missing:'未检测到摄像头，可拖动转树',
  denied:'摄像头未授权，可拖动转树',
  local:'请用支持摄像头的网页打开',
  error:'手势暂不可用，可拖动转树',
  off:'手势已关闭',
}
const cover=document.querySelector('.intro')
let sceneModule
function loadScene() {
  return sceneModule??=import('./scene').catch(error=>{
    sceneModule=null
    throw error
  })
}

function Countdown() {
  const [now,setNow]=useState(()=>new Date())
  useEffect(()=>{
    const timer=setInterval(()=>setNow(new Date()),1000)
    return ()=>clearInterval(timer)
  },[])
  const {festive,values}=dateCountdown(now)
  return <div className="countdown" aria-label="圣诞倒计时">
    <div className="countdown-label"><span/>{festive?'今天是圣诞节':'距离圣诞节'}<span/></div>
    <div className="countdown-digits">
      {values.map((value,index)=><div className="countdown-unit" key={index}>
        <strong>{String(value).padStart(2,'0')}</strong><span>{['天','时','分','秒'][index]}</span>
      </div>)}
    </div>
  </div>
}

function FileButton({ accept, multiple, onFiles, children, className='' }) {
  const input=useRef(null)
  return <>
    <button type="button" className={'secondary '+className} onClick={()=>input.current?.click()}>{children}</button>
    <input tabIndex={-1} hidden type="file" ref={input} accept={accept} multiple={multiple} onChange={event=>{
      onFiles(Array.from(event.target.files??[]))
      event.target.value=''
    }}/>
  </>
}

const titles={gallery:'回忆相册',help:'操作指南'}
function Panel({kind,close,children}) {
  const ref=useRef(null)
  useEffect(()=>{
    const dialog=ref.current
    if(!dialog.open)dialog.showModal()
    return ()=>{if(dialog.open)dialog.close()}
  },[])
  return <dialog className="panel" ref={ref} aria-labelledby="panel-title"
    onCancel={event=>{event.preventDefault();close()}}
    onClick={event=>{if(event.target===event.currentTarget)close()}}>
    <div className="panel-inner">
      <header className="panel-heading">
        <h2 id="panel-title">{titles[kind]}</h2>
        <button type="button" className="icon-button" aria-label="关闭面板" onClick={close}><X size={19}/></button>
      </header>
      <div className="panel-content">{children}</div>
    </div>
  </dialog>
}

function PhotoPreview({photo,close}) {
  const ref=useRef(null)
  const [loaded,setLoaded]=useState(null)
  useEffect(()=>{
    const dialog=ref.current
    dialog.showModal()
    return ()=>{if(dialog.open)dialog.close()}
  },[])
  useEffect(()=>{
    if(!photo.loadPhoto)return
    const controller=new AbortController()
    let url
    photo.loadPhoto(controller.signal).then(blob=>{
      if(controller.signal.aborted)return
      url=URL.createObjectURL(blob)
      setLoaded({url})
    }).catch(()=>{
      if(!controller.signal.aborted)setLoaded({error:true})
    })
    return ()=>{
      controller.abort()
      if(url)URL.revokeObjectURL(url)
    }
  },[photo])
  return <dialog className="photo-preview" ref={ref} aria-label="查看完整照片"
    onCancel={event=>{event.preventDefault();close()}}
    onClick={event=>{if(event.target===event.currentTarget)close()}}>
    <button type="button" className="icon-button photo-close" aria-label="关闭照片" onClick={close}><X size={20}/></button>
    <img src={loaded?.url??photo.url} alt={photo.name}/>
    {photo.loadPhoto&&!loaded?.url&&
      <p className="photo-status" role="status">{loaded?.error?'大图暂时无法打开':'正在加载大图…'}</p>}
  </dialog>
}

function Gallery({items,upload,remove,notice,readOnly,openPhoto}) {
  return <div className="gallery-panel">
    <p>{readOnly?'这是好友分享的相册，照片不会保存到你的浏览器。':'添加照片后，相框会出现在树旁。照片仅保存在当前浏览器。'}</p>
    {!readOnly&&<FileButton accept="image/jpeg,image/png,image/webp" multiple onFiles={upload}><ImagePlus size={16}/> 上传照片</FileButton>}
    {notice&&<p className="notice" role="status">{notice}</p>}
    <div className="gallery-grid">
      {items.map(item=><figure className="gallery-tile" key={item.id}>
        <button type="button" className="gallery-photo" aria-label={'查看 '+item.name} onClick={()=>openPhoto(item.id)}>
          <img src={item.thumbnail??item.url} alt={item.name} loading="lazy"/>
        </button>
        {!readOnly&&!item.thumbnail&&<button type="button" className="remove-photo" aria-label={'删除 '+item.name} onClick={()=>remove(item)}><Trash2 size={15}/></button>}
      </figure>)}
    </div>
    {!items.length&&<p className="gallery-empty">相册里还没有照片。</p>}
  </div>
}

function Help() {
  return <div className="help-list">
    <p><Mouse size={19}/><span><strong>旋转和缩放</strong>拖动画面旋转，滚轮或双指缩放。</span></p>
    <p><Sparkles size={19}/><span><strong>星光绽放</strong>按住画面让星光散开，松手后回到树上。</span></p>
    <p><Images size={19}/><span><strong>查看照片</strong><span className="mouse-text">点击相框，或用食指对准相框后捏合，查看完整照片。松手后再捏合一次即可关闭。</span><span className="touch-text">点一下相框让照片翻到前面，滑动屏幕即可收回。</span></span></p>
    <p><Hand size={19}/><span><strong>手势控制</strong><span className="mouse-text">用食指移动光标，手掌向左或向右拨动可转动圣诞树。</span><span className="touch-text">张开手掌让圣诞树散开，张掌左右挥动让树跟着转，握拳收回。</span></span></p>
  </div>
}

function App() {
  const [entered,setEntered]=useState(()=>cover.dataset.entered==='true')
  const [prepared,setPrepared]=useState(false)
  const [privateLink]=useState(()=>albumLink(location.hash))
  const [privatePhotos,setPrivatePhotos]=useState([])
  const [privateStatus,setPrivateStatus]=useState(privateLink?'loading':'idle')
  const [panel,setPanel]=useState(null)
  const [photoId,setPhotoId]=useState(null)
  const [tracking,setTracking]=useState(true)
  const [cameraAttempt,setCameraAttempt]=useState(0)
  const [cameraStatus,setCameraStatus]=useState('downloading')
  const [status,setStatus]=useState('idle')
  const [error,setError]=useState(false)
  const [defaults]=useState(()=>privateLink?[]:__LOCAL_ALBUM__.length?__LOCAL_ALBUM__:defaultPhotos())
  const [removed,setRemoved]=useState(()=>localRead(storageKeys.removed,[]))
  const [uploads,setUploads]=useState([])
  const [notice,setNotice]=useState('')
  const [gift,setGift]=useState(null)
  const [giftState,setGiftState]=useState('idle')
  const view=useRef(null), world=useRef(null), hand=useRef(idleHand), audio=useRef(0), photoUrls=useRef(new Set())
  const interaction=useRef(null), handCursor=useRef(null)
  const sound=useSound(audio)
  const giftActive=Boolean(gift)
  const displayName=gift?.name||''
  const displayMessage=gift?.message||defaultMessage
  const activeRemoved=giftActive?gift.removed:removed
  const photos=privateLink?privatePhotos:[...defaults.filter(item=>!activeRemoved.includes(item.id)),...(giftActive?gift.photos:uploads)]
  const photo=photos.find(item=>item.id===photoId)
  const latestPhotos=useRef(photos)
  latestPhotos.current=photos
  interaction.current=photo?'photo':panel?'panel':null
  const sceneReady=entered&&prepared
  const coverDismissed=sceneReady||(entered&&error)

  useEffect(()=>{
    const enter=()=>setEntered(true)
    cover.addEventListener('aurora:enter',enter)
    if(cover.dataset.entered==='true')enter()
    let afterPaint,cancelled=false
    const frame=requestAnimationFrame(()=>{
      afterPaint=requestAnimationFrame(async()=>{
        try{
          const {createWorld}=await loadScene()
          if(cancelled)return
          world.current=createWorld(view.current,{
            lite,config:initialSettings,hand,audio,interaction,onStatus:setStatus,onPhoto:setPhotoId,
          })
          world.current.photos(latestPhotos.current)
          await world.current.prepare()
          if(!cancelled)setPrepared(true)
        }catch(error){
          if(cancelled)return
          console.error(error)
          setError(true)
        }
      })
    })
    return ()=>{
      cancelled=true
      cover.removeEventListener('aurora:enter',enter)
      cancelAnimationFrame(frame)
      cancelAnimationFrame(afterPaint)
      world.current?.dispose()
      world.current=null
    }
  },[])

  useEffect(()=>{
    cover.querySelector('[data-album-error]').hidden=privateStatus!=='error'
  },[privateStatus])

  useEffect(()=>{
    if(sceneReady)world.current?.ensureFrame()
    if(coverDismissed&&!cover.hidden)cover.dispatchEvent(new Event('aurora:leave'))
    cover.hidden=coverDismissed
    if(sceneReady){
      const frame=requestAnimationFrame(()=>world.current?.start())
      return ()=>cancelAnimationFrame(frame)
    }
  },[coverDismissed,sceneReady])

  useEffect(()=>{
    function switchAlbum(event) {
      if(albumLink(new URL(event.oldURL).hash)||albumLink(location.hash))location.reload()
    }
    window.addEventListener('hashchange',switchAlbum)
    return ()=>window.removeEventListener('hashchange',switchAlbum)
  },[])

  useEffect(()=>{
    if(!privateLink)return
    const controller=new AbortController()
    openAlbum(privateLink,controller.signal).then(items=>{
      if(controller.signal.aborted)return
      setPrivatePhotos(items)
      setPrivateStatus('ready')
    }).catch(()=>{
      if(!controller.signal.aborted)setPrivateStatus('error')
    })
    return ()=>controller.abort()
  },[privateLink])

  useEffect(()=>{
    if(privateLink)return
    let cancelled=false
    photoStorage('getAll').then(items=>{
      if(cancelled)return
      setUploads(items.map(item=>{
        const url=URL.createObjectURL(item.blob)
        photoUrls.current.add(url)
        return {...item,url}
      }))
    }).catch(()=>{})
    return ()=>{
      cancelled=true
      for(const url of photoUrls.current)URL.revokeObjectURL(url)
      photoUrls.current.clear()
    }
  },[])

  useEffect(()=>{
    if(privateLink)return
    const id=new URLSearchParams(location.search).get('gift')
    if(!id)return
    let cancelled=false
    setGiftState('loading')
    loadGift(id).then(data=>{
      if(cancelled)return
      setGift({
        name:data.name||'',
        message:data.message||'愿今夜的星光，落在你身旁。',
        removed:Array.isArray(data.removed)?data.removed:[],
        photos:(data.photos||[]).map((photo,index)=>({
          id:'gift-'+index,name:photo.name||'照片',url:photo.data,gift:true,
        })),
      })
      setGiftState('ready')
      if(data.hasAudio) {
        loadGiftAudio(id).then(blob=>{
          if(cancelled)return
          const url=URL.createObjectURL(blob)
          sound.setSource(url,data.audioName||'好友分享的音乐')
        }).catch(()=>{})
      }
    }).catch(error=>{
      if(cancelled)return
      setGiftState(error.message==='expired'?'expired':'error')
    })
    return ()=>{cancelled=true}
  },[])
  useEffect(()=>{world.current?.photos(photos)},[defaults,removed,uploads,gift,privatePhotos])

  async function uploadPhotos(files) {
    const valid=files.filter(file=>['image/jpeg','image/png','image/webp'].includes(file.type)
      ||(!file.type&&/\.(jpe?g|png|webp)$/i.test(file.name)))
    if(!valid.length){if(files.length)setNotice('请选择 JPG、PNG 或 WEBP 格式的照片。');return}
    const results=await Promise.all(valid.map(async file=>{
      const preview=URL.createObjectURL(file)
      try{
        const image=new Image()
        image.src=preview
        await image.decode()
      }catch{
        URL.revokeObjectURL(preview)
        return null
      }
      const record={id:crypto.randomUUID?.()??Date.now()+'-'+Math.random().toString(36).slice(2),name:file.name,blob:file}
      let persisted=true
      try{await photoStorage('put',record)}catch{persisted=false}
      photoUrls.current.add(preview)
      return {...record,url:preview,persisted}
    }))
    const pictures=results.filter(Boolean)
    setUploads(current=>[...current,...pictures])
    setNotice(pictures.length!==files.length?'部分文件无法作为照片读取。':pictures.some(item=>!item.persisted)?'浏览器未能保存部分照片，刷新后可能丢失。':'')
  }
  async function deletePhoto(item) {
    if(item.default) {
      setRemoved(current=>{
        const next=[...current,item.id]
        localWrite(storageKeys.removed,next)
        return next
      })
      return
    }
    if(item.persisted!==false) {
      try{await photoStorage('delete',item.id)}
      catch{setNotice('照片未能删除，请重试。');return}
    }
    setUploads(current=>current.filter(photo=>photo.id!==item.id))
    photoUrls.current.delete(item.url)
    URL.revokeObjectURL(item.url)
  }
  const cameraUnavailable=['missing','denied','local','error','timeout','video'].includes(cameraStatus)
  function toggleHand() {
    if(cameraUnavailable){
      setCameraStatus('downloading')
      setCameraAttempt(attempt=>attempt+1)
      return
    }
    setCameraStatus(tracking?'off':'downloading')
    setTracking(!tracking)
  }
  const gestureLabel={idle:'静待星光',burst:'绽放',hover:'悬停',auto:'自动展示',photo:'滑动收起照片'}[status]
  return <div className="app" data-lite={lite} onClickCapture={event=>{
    if(!event.target.closest('[data-sound-toggle]'))sound.unlock()
  }}>
    <div className="world" ref={view}/>
    {entered&&<>
    <div className="scene-shade" aria-hidden="true"/>
    <header className="topbar">
      <div className="brand"><div className="brand-icon"><Snowflake size={23} strokeWidth={1.35}/></div><span>Aurora <em>Noël</em></span></div>
      <div className="header-actions">
        <div className="status" data-active={status!=='idle'} aria-live="polite">
          <span className="status-dot"/><span>圣诞树</span><i/><span>{gestureLabel}</span>{lite&&<small>LITE</small>}
        </div>
        <button type="button" className="icon-button music-toggle" data-sound-toggle aria-label={sound.playing?'暂停音乐':'播放音乐'}
          title={sound.playing?'暂停音乐':'播放音乐'} onClick={sound.toggle} aria-pressed={sound.playing}>
          {sound.playing?<Pause size={17}/>:<Music2 size={19}/>}
          <span>{sound.playing?'暂停音乐':'播放音乐'}</span>
        </button>
      </div>
    </header>
    <main className="hero">
      <div className="hero-copy">
        {privateStatus==='loading'&&<p className="gift-badge" role="status">正在解锁相册…</p>}
        {privateStatus==='error'&&<p className="gift-badge is-error" role="status">相册链接无效或无法解锁。</p>}
        {giftState==='loading'&&<p className="gift-badge">正在加载好友的祝福…</p>}
        {giftState==='error'&&<p className="gift-badge is-error">分享链接已失效或不存在</p>}
        {giftState==='expired'&&<p className="gift-badge is-error">这份分享已过期</p>}
        {giftActive&&<p className="gift-badge"><Gift size={13}/>来自 {gift.name||'朋友'} 的圣诞分享</p>}
        <h1 lang="en">Merry <em>Christmas</em></h1>
        <p className={'hero-wish'+(displayName?' is-personal':'')}>
          {displayName?<><strong>{displayName}</strong>，{displayMessage}</>:displayMessage}
        </p>
        <div className="hero-actions">
          <Countdown/>
        </div>
      </div>
    </main>
    <nav className="dock" aria-label="场景工具">
      <button onClick={()=>setPanel('gallery')}><Images size={20}/><span>查看照片</span></button>
      <button onClick={toggleHand} aria-pressed={tracking&&!cameraUnavailable} data-camera={cameraStatus}
        aria-label={cameraUnavailable?'重试手势':tracking?'关闭手势':'开启手势'}>
        <Hand size={20}/><span>{cameraUnavailable?'重试手势':tracking?'关闭手势':'开启手势'}</span>
      </button>
      <p className="camera-status" role="status" data-camera={cameraStatus}>{cameraMessage[cameraStatus]}</p>
    </nav>
    <footer className="footer">
      <div className="quick-hints">
        <span><Mouse size={15}/><span className="mouse-text">拖动旋转 · 滚轮缩放</span><span className="touch-text">拖动旋转 · 双指缩放</span></span>
        <i/>
        <span><Sparkles size={15}/>按住绽放</span>
      </div>
      <button className="help-button" onClick={()=>setPanel('help')}><CircleHelp size={17}/><span>操作指南</span></button>
    </footer>
    {error&&<div className="world-error" role="alert"><Aperture size={21}/> 当前设备无法打开 3D 场景。请检查浏览器的 WebGL 支持。<a href="?lite">试用轻量模式</a></div>}
    {panel&&<Panel key={panel} kind={panel} close={()=>setPanel(null)}>
      {panel==='gallery'&&<Gallery items={photos} upload={uploadPhotos} remove={deletePhoto} notice={notice} readOnly={giftActive||Boolean(privateLink)} openPhoto={setPhotoId}/>}
      {panel==='help'&&<Help/>}
    </Panel>}
    {photo&&<PhotoPreview key={photo.id} photo={photo} close={()=>setPhotoId(null)}/>}
    </>}
    {tracking&&<HandController key={cameraAttempt} entered={entered} currentHand={hand} ring={handCursor} onStatus={setCameraStatus}/>}
  </div>
}
createRoot(document.getElementById('root')).render(<App/>)
