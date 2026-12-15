// ── Exciting animated onboarding — 5 slides, single component ────────────

// Inject keyframes once
(function injectOnboardAnims() {
  if (document.getElementById('ob-anims')) return;
  const s = document.createElement('style');
  s.id = 'ob-anims';
  s.textContent = `
    @keyframes obFadeUp   { from { opacity:0; transform:translateY(22px); } to { opacity:1; transform:translateY(0); } }
    @keyframes obFadeIn   { from { opacity:0; } to { opacity:1; } }
    @keyframes obScale    { from { opacity:0; transform:scale(.7); } to { opacity:1; transform:scale(1); } }
    @keyframes obRingFill { from { stroke-dasharray:0 277; } to { stroke-dasharray:222 277; } }
    @keyframes obBarRise  { from { transform:scaleY(0); } to { transform:scaleY(1); } }
    @keyframes obFloat    { 0%,100% { transform:translateY(0); } 50% { transform:translateY(-8px); } }
    @keyframes obPulse    { 0%,100% { opacity:.3; } 50% { opacity:1; } }
    @keyframes obMoonRise { from { opacity:0; transform:translateY(40px) scale(.8); } to { opacity:1; transform:translateY(0) scale(1); } }
    @keyframes obStar     { from { opacity:0; transform:scale(0); } to { opacity:1; transform:scale(1); } }
    @keyframes obCheckDraw{ from { stroke-dasharray:0 60; } to { stroke-dasharray:60 60; } }
    @keyframes obPlantGrow{ from { transform:scaleY(0); transform-origin:bottom center; } to { transform:scaleY(1); transform-origin:bottom center; } }
    @keyframes obChipPop  { from { opacity:0; transform:scale(.6) translateY(10px); } to { opacity:1; transform:scale(1) translateY(0); } }
    @keyframes obSlideLeft  { from { transform:translateX(0); opacity:1; } to { transform:translateX(-60px); opacity:0; } }
    @keyframes obSlideRight { from { transform:translateX(60px); opacity:0; } to { transform:translateX(0); opacity:1; } }
    @keyframes obSlideOutRight { from { transform:translateX(0); opacity:1; } to { transform:translateX(60px); opacity:0; } }
    @keyframes obSlideInLeft   { from { transform:translateX(-60px); opacity:0; } to { transform:translateX(0); opacity:1; } }
  `;
  document.head.appendChild(s);
})();

// ── Slide illustrations ────────────────────────────────────────────────────

function SlideIllustration1() {
  // Animated prayer ring + prayer chips
  const circ = 2 * Math.PI * 44;
  return (
    <div style={{ display:'flex', flexDirection:'column', alignItems:'center', gap:20 }}>
      {/* Ring */}
      <div style={{ position:'relative', width:160, height:160 }}>
        <svg width="160" height="160" viewBox="0 0 160 160">
          <circle cx="80" cy="80" r="44" stroke="rgba(255,255,255,0.15)" strokeWidth="10" fill="none"/>
          <circle cx="80" cy="80" r="44" stroke="rgba(255,255,255,0.9)" strokeWidth="10" fill="none"
            strokeLinecap="round" transform="rotate(-90 80 80)"
            style={{ animation:'obRingFill 1.6s cubic-bezier(.4,0,.2,1) .4s both' }}/>
          {/* Outer decorative ring */}
          <circle cx="80" cy="80" r="68" stroke="rgba(255,255,255,0.08)" strokeWidth="1" fill="none"
            strokeDasharray="4 6"/>
        </svg>
        <div style={{
          position:'absolute', inset:0, display:'flex', flexDirection:'column',
          alignItems:'center', justifyContent:'center',
          animation:'obFadeIn .6s .8s both',
        }}>
          <div style={{ fontSize:40, fontWeight:800, color:'#fff', lineHeight:1 }}>4</div>
          <div style={{ fontSize:13, color:'rgba(255,255,255,0.6)', fontWeight:600, marginTop:2 }}>of 5 prayers</div>
        </div>
      </div>
      {/* Prayer chips */}
      <div style={{ display:'flex', gap:8 }}>
        {[
          { n:'Fajr', done:true, delay:'.9s' },
          { n:'Zuhr', done:true, delay:'1.1s' },
          { n:'Asr',  done:true, delay:'1.3s' },
          { n:'Mag',  done:true, delay:'1.5s' },
          { n:'Isha', done:false, delay:'1.7s' },
        ].map(p => (
          <div key={p.n} style={{
            padding:'6px 10px', borderRadius:10,
            background: p.done ? 'rgba(255,255,255,0.25)' : 'rgba(255,255,255,0.08)',
            border:`1px solid ${p.done ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.15)'}`,
            textAlign:'center',
            animation:`obChipPop .4s cubic-bezier(.34,1.56,.64,1) ${p.delay} both`,
          }}>
            <div style={{ fontSize:11, fontWeight:700, color: p.done ? '#fff' : 'rgba(255,255,255,0.4)' }}>{p.n}</div>
            <div style={{ fontSize:11, color: p.done ? 'rgba(255,255,255,0.8)' : 'rgba(255,255,255,0.2)', marginTop:2 }}>{p.done ? '✓' : '·'}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function SlideIllustration2() {
  // Growing garden plants
  const plants = [
    { x:30,  h:70,  delay:'0.2s', done:true },
    { x:70,  h:100, delay:'0.4s', done:true },
    { x:110, h:55,  delay:'0.6s', done:true },
    { x:150, h:88,  delay:'0.8s', done:true },
    { x:190, h:40,  delay:'1.0s', done:true },
    { x:230, h:65,  delay:'1.2s', done:false },
    { x:270, h:30,  delay:'1.4s', done:false },
  ];
  return (
    <div style={{ width:300, height:160, position:'relative' }}>
      <svg width="300" height="160" viewBox="0 0 300 160">
        {/* Ground line */}
        <line x1="0" y1="145" x2="300" y2="145" stroke="rgba(255,255,255,0.15)" strokeWidth="1.5" strokeDasharray="4 6"/>
        {plants.map((p, i) => (
          <g key={i} style={{ transformOrigin:`${p.x}px 145px`, animation:`obPlantGrow .7s cubic-bezier(.34,1.2,.64,1) ${p.delay} both` }}>
            {/* Stem */}
            <path d={`M ${p.x} 145 Q ${p.x-4} ${145-p.h*0.6} ${p.x} ${145-p.h}`}
              stroke={p.done ? 'rgba(255,255,255,0.8)' : 'rgba(255,255,255,0.2)'}
              strokeWidth="2" fill="none" strokeLinecap="round"/>
            {/* Leaf left */}
            <path d={`M ${p.x} ${145-p.h*0.55} Q ${p.x-14} ${145-p.h*0.7} ${p.x-10} ${145-p.h*0.85}`}
              stroke={p.done ? 'rgba(255,255,255,0.7)' : 'rgba(255,255,255,0.15)'}
              strokeWidth="1.5" fill={p.done ? 'rgba(255,255,255,0.15)' : 'none'} strokeLinecap="round"/>
            {/* Leaf right */}
            <path d={`M ${p.x} ${145-p.h*0.4} Q ${p.x+14} ${145-p.h*0.55} ${p.x+10} ${145-p.h*0.7}`}
              stroke={p.done ? 'rgba(255,255,255,0.7)' : 'rgba(255,255,255,0.15)'}
              strokeWidth="1.5" fill={p.done ? 'rgba(255,255,255,0.15)' : 'none'} strokeLinecap="round"/>
            {/* Flower top */}
            <circle cx={p.x} cy={145-p.h} r={p.done ? 5 : 3}
              fill={p.done ? '#fff' : 'rgba(255,255,255,0.15)'}/>
          </g>
        ))}
      </svg>
      {/* Streak badge */}
      <div style={{
        position:'absolute', top:4, right:0,
        display:'flex', alignItems:'center', gap:6,
        padding:'6px 12px', borderRadius:999,
        background:'rgba(255,255,255,0.15)', border:'1px solid rgba(255,255,255,0.3)',
        animation:'obScale .5s cubic-bezier(.34,1.56,.64,1) 1.6s both',
      }}>
        <span style={{ fontSize:16 }}>🔥</span>
        <span style={{ fontSize:13, fontWeight:700, color:'#fff' }}>12-day streak</span>
      </div>
    </div>
  );
}

function SlideIllustration3() {
  // Muhasabah — moon rising + stars
  const stars = [
    { cx:40,  cy:40,  r:2,   delay:'1.2s' },
    { cx:260, cy:30,  r:1.5, delay:'1.4s' },
    { cx:80,  cy:70,  r:1,   delay:'1.6s' },
    { cx:220, cy:60,  r:2.5, delay:'1.3s' },
    { cx:160, cy:20,  r:1.5, delay:'1.5s' },
    { cx:300, cy:70,  r:1,   delay:'1.7s' },
    { cx:20,  cy:100, r:1.5, delay:'1.8s' },
    { cx:280, cy:100, r:2,   delay:'1.9s' },
  ];
  return (
    <div style={{ position:'relative', width:320, height:160 }}>
      <svg width="320" height="160" viewBox="0 0 320 160">
        {/* Stars */}
        {stars.map((s, i) => (
          <circle key={i} cx={s.cx} cy={s.cy} r={s.r} fill="#fff"
            style={{ animation:`obStar .4s ease ${s.delay} both` }}/>
        ))}
        {/* Moon glow */}
        <circle cx="160" cy="110" r="50" fill="rgba(255,255,255,0.05)"
          style={{ animation:'obMoonRise .8s cubic-bezier(.34,1.2,.64,1) .4s both' }}/>
        <circle cx="160" cy="110" r="36" fill="rgba(255,255,255,0.1)"
          style={{ animation:'obMoonRise .8s cubic-bezier(.34,1.2,.64,1) .4s both' }}/>
        {/* Moon */}
        <path d="M 148 80 Q 185 88 185 112 Q 185 138 150 145 Q 120 148 108 132 Q 96 118 100 100 Q 104 82 148 80 Z"
          fill="#fff"
          style={{ animation:'obMoonRise .8s cubic-bezier(.34,1.2,.64,1) .4s both' }}/>
        {/* Crescent cutout */}
        <path d="M 148 80 Q 185 88 185 112 Q 185 138 150 145 Q 120 148 108 132 Q 96 118 100 100 Q 104 82 148 80 Z"
          fill="rgba(0,0,0,0)" style={{ animation:'obMoonRise .8s cubic-bezier(.34,1.2,.64,1) .4s both' }}/>
      </svg>
      {/* Three questions preview */}
      <div style={{
        position:'absolute', right:0, top:0,
        display:'flex', flexDirection:'column', gap:6,
        animation:'obFadeUp .5s ease 1.2s both',
      }}>
        {[
          { dot:'🤲', label:'Gratitude', delay:'1.3s' },
          { dot:'🔄', label:'Repair',    delay:'1.5s' },
          { dot:'🌅', label:'Tomorrow',  delay:'1.7s' },
        ].map(q => (
          <div key={q.label} style={{
            display:'flex', alignItems:'center', gap:8,
            padding:'6px 12px', borderRadius:99,
            background:'rgba(255,255,255,0.12)',
            border:'1px solid rgba(255,255,255,0.2)',
            animation:`obChipPop .4s cubic-bezier(.34,1.56,.64,1) ${q.delay} both`,
          }}>
            <span style={{ fontSize:14 }}>{q.dot}</span>
            <span style={{ fontSize:12, fontWeight:600, color:'#fff' }}>{q.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function SlideIllustration4() {
  // Rising bar chart
  const bars = [
    { h:55,  label:'M', pct:'80%', delay:'.3s'  },
    { h:80,  label:'T', pct:'94%', delay:'.45s' },
    { h:62,  label:'W', pct:'75%', delay:'.6s'  },
    { h:90,  label:'T', pct:'100%',delay:'.75s' },
    { h:72,  label:'F', pct:'88%', delay:'.9s'  },
    { h:40,  label:'S', pct:'60%', delay:'1.05s'},
    { h:78,  label:'S', pct:'92%', delay:'1.2s' },
  ];
  return (
    <div style={{ display:'flex', flexDirection:'column', alignItems:'center', gap:12 }}>
      {/* Big number */}
      <div style={{
        fontSize:52, fontWeight:800, color:'#fff', lineHeight:1,
        animation:'obScale .6s cubic-bezier(.34,1.56,.64,1) .2s both',
      }}>
        94<span style={{ fontSize:28 }}>%</span>
      </div>
      <div style={{ fontSize:13, color:'rgba(255,255,255,0.6)', fontWeight:600, marginBottom:4 }}>
        weekly consistency
      </div>
      {/* Bars */}
      <div style={{ display:'flex', gap:10, alignItems:'flex-end', height:80 }}>
        {bars.map((b, i) => (
          <div key={i} style={{ display:'flex', flexDirection:'column', alignItems:'center', gap:4 }}>
            <div style={{
              width:28, height:b.h,
              borderRadius:'6px 6px 0 0',
              background: i === 3 ? '#fff' : 'rgba(255,255,255,0.35)',
              transformOrigin:'bottom center',
              animation:`obBarRise .6s cubic-bezier(.34,1.2,.64,1) ${b.delay} both`,
            }}/>
            <span style={{ fontSize:10, fontWeight:600, color:'rgba(255,255,255,0.5)' }}>{b.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function SlideIllustration5() {
  // Shield with animated check
  return (
    <div style={{ position:'relative', width:200, height:180, display:'flex', alignItems:'center', justifyContent:'center' }}>
      {/* Glow rings */}
      {[90, 70, 54].map((r, i) => (
        <div key={i} style={{
          position:'absolute', width:r*2, height:r*2, borderRadius:'50%',
          border:`1px solid rgba(255,255,255,${0.05+i*0.03})`,
          animation:`obPulse ${2+i*.5}s ease-in-out ${i*.3}s infinite`,
        }}/>
      ))}
      <svg width="140" height="160" viewBox="0 0 140 160"
        style={{ animation:'obScale .7s cubic-bezier(.34,1.56,.64,1) .3s both' }}>
        {/* Shield body */}
        <path d="M 70 8 L 130 30 L 130 84 C 130 120 70 150 70 150 C 70 150 10 120 10 84 L 10 30 Z"
          fill="rgba(255,255,255,0.12)" stroke="rgba(255,255,255,0.5)" strokeWidth="2"/>
        {/* Inner shield */}
        <path d="M 70 20 L 118 38 L 118 82 C 118 112 70 138 70 138 C 70 138 22 112 22 82 L 22 38 Z"
          fill="rgba(255,255,255,0.08)" stroke="rgba(255,255,255,0.2)" strokeWidth="1"/>
        {/* Checkmark */}
        <path d="M 44 80 L 62 98 L 96 58"
          stroke="#fff" strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round"
          strokeDasharray="60 60"
          style={{ animation:'obCheckDraw .6s ease .9s both' }}/>
      </svg>
    </div>
  );
}

// ── Main Onboarding Component ──────────────────────────────────────────────
function ScrExcitingOnboarding() {
  const { navigate } = useApp();
  const [slide, setSlide]   = React.useState(0);
  const [animDir, setAnimDir] = React.useState('right'); // 'right' = next, 'left' = back
  const [animKey, setAnimKey] = React.useState(0);

  const slides = [
    {
      bg: [`${tok.emD}`, `${tok.em}`],
      title: 'Every prayer,\ncounted with love',
      arabic: 'الصلاة على وقتها',
      body: 'Track all 5 daily prayers — time, focus, and location. Build a rhythm that the angels witness.',
      Illustration: SlideIllustration1,
    },
    {
      bg: ['#065f46', '#059669'],
      title: 'Consistency\ngrows a garden',
      arabic: 'الاستمرارية',
      body: 'Every act of worship, knowledge, or health you log tends your garden. Watch it flourish day by day.',
      Illustration: SlideIllustration2,
    },
    {
      bg: ['#1e1b4b', '#3730a3'],
      title: 'Reflect every\nsingle night',
      arabic: 'محاسبة الليلة',
      body: 'Muhasabah — three quiet questions before sleep. Gratitude, repair, intention. A ritual for the soul.',
      Illustration: SlideIllustration3,
    },
    {
      bg: ['#0c4a6e', '#0369a1'],
      title: 'See how far\nyou\'ve come',
      arabic: 'تأمّل تقدّمك',
      body: 'Beautiful weekly and monthly insights — patterns, streaks, and gentle encouragement. Never shame.',
      Illustration: SlideIllustration4,
    },
    {
      bg: ['#1a1a2e', '#16213e'],
      title: 'Private.\nSacred. Yours.',
      arabic: 'بياناتك ملكك',
      body: 'Your data is encrypted, never sold, and deletable at any time. Your muhasabah is between you and Allah.',
      Illustration: SlideIllustration5,
    },
  ];

  const s = slides[slide];

  const go = (dir) => {
    if (dir === 'next' && slide < slides.length - 1) {
      setAnimDir('right');
      setAnimKey(k => k + 1);
      setSlide(i => i + 1);
    } else if (dir === 'back' && slide > 0) {
      setAnimDir('left');
      setAnimKey(k => k + 1);
      setSlide(i => i - 1);
    } else if (dir === 'next') {
      navigate('profile_setup');
    }
  };

  const inAnim  = animDir === 'right' ? 'obSlideRight' : 'obSlideInLeft';
  const outAnim = animDir === 'right' ? 'obSlideLeft'  : 'obSlideOutRight';

  return (
    <Screen statusLight
      bg={`linear-gradient(160deg, ${s.bg[0]} 0%, ${s.bg[1]} 100%)`}>
      {/* Skip */}
      <div style={{ position:'absolute', top:60, right:20, zIndex:10 }}>
        <button onClick={() => navigate('profile_setup')} style={{
          padding:'6px 14px', borderRadius:999,
          background:'rgba(255,255,255,0.12)', border:'1px solid rgba(255,255,255,0.2)',
          color:'rgba(255,255,255,0.7)', fontFamily:tok.f, fontSize:13, fontWeight:600,
        }}>Skip</button>
      </div>

      {/* Slide content — animated on change */}
      <div key={animKey} style={{
        flex:1, display:'flex', flexDirection:'column', alignItems:'center',
        justifyContent:'center', padding:'0 28px',
        animation:`${inAnim} .35s cubic-bezier(.4,0,.2,1) both`,
      }}>
        {/* Illustration */}
        <div style={{ marginBottom:36 }}>
          <s.Illustration/>
        </div>

        {/* Text */}
        <div style={{ textAlign:'center', animation:'obFadeUp .5s ease .15s both' }}>
          <div style={{
            fontSize:32, fontWeight:800, color:'#fff',
            letterSpacing:-1, lineHeight:1.15, marginBottom:8,
            whiteSpace:'pre-line',
          }}>{s.title}</div>
          <div style={{
            fontFamily:tok.fa, fontSize:18,
            color:'rgba(255,255,255,0.35)', marginBottom:14,
          }}>{s.arabic}</div>
          <div style={{
            fontSize:15, color:'rgba(255,255,255,0.65)',
            lineHeight:1.65, maxWidth:280, margin:'0 auto',
          }}>{s.body}</div>
        </div>
      </div>

      {/* Bottom controls */}
      <div style={{ padding:'0 28px 44px', flexShrink:0 }}>
        {/* Dots */}
        <div style={{ display:'flex', justifyContent:'center', gap:6, marginBottom:24 }}>
          {slides.map((_, i) => (
            <button key={i} onClick={() => { setAnimDir(i > slide ? 'right' : 'left'); setAnimKey(k=>k+1); setSlide(i); }}
              style={{
                width: i === slide ? 28 : 8, height:8, borderRadius:4,
                background: i === slide ? '#fff' : 'rgba(255,255,255,0.25)',
                border:'none', transition:'all .3s cubic-bezier(.4,0,.2,1)',
                padding:0,
              }}/>
          ))}
        </div>
        {/* Next / Begin */}
        <button onClick={() => go('next')} className="tap-scale" style={{
          width:'100%', height:54, borderRadius:16,
          background:'rgba(255,255,255,0.95)', color:s.bg[1],
          fontFamily:tok.f, fontSize:17, fontWeight:800,
          border:'none', letterSpacing:-.3,
          boxShadow:'0 8px 32px rgba(0,0,0,0.25)',
        }}>
          {slide === slides.length - 1 ? "Let's begin →" : 'Next →'}
        </button>
        {slide > 0 && (
          <button onClick={() => go('back')} style={{
            width:'100%', textAlign:'center', marginTop:14,
            background:'none', border:'none', fontFamily:tok.f,
            fontSize:14, color:'rgba(255,255,255,0.4)',
          }}>← Back</button>
        )}
      </div>
    </Screen>
  );
}

Object.assign(window, { ScrExcitingOnboarding });
