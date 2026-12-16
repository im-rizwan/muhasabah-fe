// ── Auth + Onboarding screens ──────────────────────────────────────────────

// Splash
function ScrSplash() {
  const { navigate } = useApp();
  React.useEffect(() => { setTimeout(() => navigate('auth_entry',{direction:'fade'}), 2000); }, []);
  const [ring, setRing] = React.useState(0);
  React.useEffect(() => { setTimeout(() => setRing(1), 400); }, []);
  return (
    <Screen bg={tok.emD} statusLight>
      <div style={{flex:1,display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',gap:0}}>
        {/* Animated Islamic star */}
        <div style={{position:'relative',width:140,height:140,marginBottom:24}}>
          <svg width="140" height="140" viewBox="0 0 140 140">
            <defs>
              <linearGradient id="sg" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor={tok.emL}/>
                <stop offset="100%" stopColor={tok.em}/>
              </linearGradient>
            </defs>
            {/* Outer ring */}
            <circle cx="70" cy="70" r="62" stroke="rgba(255,255,255,0.1)" strokeWidth="1.5" fill="none"/>
            <circle cx="70" cy="70" r="62" stroke="rgba(255,255,255,0.25)" strokeWidth="1.5" fill="none"
              strokeDasharray={`${ring*390} 390`} strokeLinecap="round" transform="rotate(-90 70 70)"
              style={{transition:'stroke-dasharray 1.8s cubic-bezier(.4,0,.2,1)'}}/>
            {/* 8-point star */}
            <polygon points="70,22 80,54 112,54 86,74 96,106 70,88 44,106 54,74 28,54 60,54"
              fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="1.2"/>
            <polygon points="70,32 78,56 104,56 84,70 92,96 70,82 48,96 56,70 36,56 62,56"
              fill="rgba(255,255,255,0.08)" stroke="rgba(255,255,255,0.35)" strokeWidth="1"/>
            {/* Center */}
            <circle cx="70" cy="70" r="26" fill="rgba(255,255,255,0.12)"/>
            <text x="70" y="75" textAnchor="middle" fontFamily="'Plus Jakarta Sans'" fontSize="11" fontWeight="700" fill="rgba(255,255,255,0.8)" letterSpacing="2">م</text>
          </svg>
        </div>
        <div style={{fontWeight:800,fontSize:36,color:'#fff',letterSpacing:-1,lineHeight:1}}>Muhasabah</div>
        <div style={{fontFamily:tok.fa,fontSize:22,color:'rgba(255,255,255,0.5)',marginTop:6}}>محاسبة</div>
        <div style={{fontSize:14,color:'rgba(255,255,255,0.5)',marginTop:14,letterSpacing:.3}}>self-accountability, with mercy</div>
        <div style={{marginTop:60,display:'flex',gap:6}}>
          {[0,1,2].map(i=><div key={i} style={{width:i===0?20:6,height:6,borderRadius:3,background:i===0?'rgba(255,255,255,0.8)':'rgba(255,255,255,0.2)',transition:'all .3s'}}/>)}
        </div>
      </div>
    </Screen>
  );
}

// Auth entry
function ScrAuthEntry() {
  const { navigate } = useApp();
  return (
    <Screen bg={tok.emD} statusLight>
      <div style={{flex:1,display:'flex',flexDirection:'column',padding:'20px 28px 40px'}}>
        {/* Hero illustration */}
        <div style={{flex:1,display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center'}}>
          <svg width="160" height="160" viewBox="0 0 160 160" style={{marginBottom:28}}>
            <defs>
              <radialGradient id="rg" cx="50%" cy="50%"><stop offset="0%" stopColor="rgba(255,255,255,0.15)"/><stop offset="100%" stopColor="rgba(255,255,255,0)"/></radialGradient>
            </defs>
            <circle cx="80" cy="80" r="72" fill="url(#rg)"/>
            {/* Mosque silhouette */}
            <g stroke="rgba(255,255,255,0.6)" strokeWidth="1.5" fill="rgba(255,255,255,0.08)">
              <path d="M80 24 C80 24 68 36 68 50 h24 C92 36 80 24 80 24z"/>
              <path d="M80 50 L80 58"/>
              <rect x="44" y="90" width="72" height="44" rx="3"/>
              <path d="M50 90 C50 76 62 68 80 68 C98 68 110 76 110 90"/>
              <rect x="68" y="102" width="24" height="32" rx="2"/>
              <rect x="52" y="98" width="16" height="20" rx="2" fill="rgba(255,255,255,0.15)"/>
              <rect x="92" y="98" width="16" height="20" rx="2" fill="rgba(255,255,255,0.15)"/>
            </g>
            <circle cx="80" cy="24" r="4" fill="rgba(255,255,255,0.7)"/>
          </svg>
          <div style={{fontWeight:800,fontSize:30,color:'#fff',textAlign:'center',letterSpacing:-.5,lineHeight:1.15}}>Assalamu Alaikum</div>
          <div style={{fontFamily:tok.fa,fontSize:20,color:'rgba(255,255,255,0.5)',marginTop:6}}>السَّلَامُ عَلَيْكُم</div>
          <div style={{fontSize:15,color:'rgba(255,255,255,0.55)',marginTop:14,textAlign:'center',lineHeight:1.6,maxWidth:280}}>
            Track your Ibadah, knowledge, health, and time — with mercy and without judgment.
          </div>
        </div>
        {/* CTAs */}
        <div style={{display:'flex',flexDirection:'column',gap:12}}>
          <button onClick={()=>navigate('onboard_ex')} className="tap-scale" style={{
            height:54,borderRadius:14,background:'#fff',color:tok.em,
            fontWeight:700,fontSize:16,fontFamily:tok.f,border:'none',
            boxShadow:'0 8px 24px rgba(0,0,0,0.2)',
          }}>Create account</button>
          <button onClick={()=>navigate('login')} className="tap-scale" style={{
            height:54,borderRadius:14,background:'rgba(255,255,255,0.12)',color:'#fff',
            fontWeight:700,fontSize:16,fontFamily:tok.f,border:'2px solid rgba(255,255,255,0.25)',
          }}>Sign in</button>
          <p style={{textAlign:'center',fontSize:11,color:'rgba(255,255,255,0.35)',marginTop:4}}>
            By continuing you agree to our Terms & Privacy Policy
          </p>
        </div>
      </div>
    </Screen>
  );
}

// Sign up
function ScrSignup() {
  const { navigate } = useApp();
  const [email, setEmail] = React.useState('');
  const [pass, setPass] = React.useState('');
  const [confirm, setConfirm] = React.useState('');
  const [agreed, setAgreed] = React.useState(false);
  const [showPass, setShowPass] = React.useState(false);
  const valid = email.includes('@') && pass.length >= 8 && pass===confirm && agreed;
  return (
    <Screen>
      <TopBar title="Create account" left={<IconBtn name="back" onPress={()=>navigate('auth_entry',{direction:'back'})}/>}/>
      <Scrollable>
        <div style={{marginBottom:8}}>
          <div style={{fontSize:22,fontWeight:800,color:tok.ink7,letterSpacing:-.5}}>Welcome.</div>
          <div style={{fontSize:15,color:tok.ink3,marginTop:4}}>Start your journey of accountability.</div>
        </div>
        <div style={{height:24}}/>
        <Inp label="Email address" required placeholder="you@example.com" value={email} onChange={setEmail} type="email" icon="mail"/>
        <Inp label="Password" required placeholder="at least 8 characters" value={pass} onChange={setPass}
          type={showPass?'text':'password'} icon="lock"
          right={<IconBtn name="eye" size={18} onPress={()=>setShowPass(v=>!v)} color={showPass?tok.em:tok.ink3}/>}
          note="Must be 8+ characters"/>
        <Inp label="Confirm password" required placeholder="repeat password" value={confirm} onChange={setConfirm}
          type="password" icon="lock"/>
        <div style={{marginBottom:20}}>
          <Checkbox label="I agree to the Terms & Privacy Policy" checked={agreed} onToggle={()=>setAgreed(v=>!v)}/>
        </div>
        <Btn onPress={()=>navigate('otp')} disabled={!valid}>Create account</Btn>
        <div style={{textAlign:'center',marginTop:20}}>
          <span style={{fontSize:14,color:tok.ink3}}>Already have an account? </span>
          <button onClick={()=>navigate('login',{direction:'back'})} style={{fontSize:14,fontWeight:700,color:tok.em,background:'none',border:'none'}}>Sign in</button>
        </div>
      </Scrollable>
    </Screen>
  );
}

// Login
function ScrLogin() {
  const { navigate, setUser, showToast } = useApp();
  const [email, setEmail] = React.useState('amina@example.com');
  const [pass, setPass] = React.useState('password123');
  const [showPass, setShowPass] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const handleLogin = () => {
    setLoading(true);
    setTimeout(() => {
      setUser({ name:'Amina', city:'Istanbul', country:'Türkiye', age:27 });
      navigate('home', {direction:'forward'});
    }, 900);
  };
  return (
    <Screen>
      <TopBar title="Sign in" left={<IconBtn name="back" onPress={()=>navigate('auth_entry',{direction:'back'})}/>}/>
      <Scrollable>
        <div style={{marginBottom:24}}>
          <div style={{fontSize:22,fontWeight:800,color:tok.ink7,letterSpacing:-.5}}>Welcome back.</div>
          <div style={{fontSize:15,color:tok.ink3,marginTop:4}}>Continue your journey.</div>
        </div>
        <Inp label="Email" required placeholder="you@example.com" value={email} onChange={setEmail} icon="mail"/>
        <Inp label="Password" required placeholder="••••••••" value={pass} onChange={setPass}
          type={showPass?'text':'password'} icon="lock"
          right={<IconBtn name="eye" size={18} onPress={()=>setShowPass(v=>!v)} color={showPass?tok.em:tok.ink3}/>}/>
        <div style={{textAlign:'right',marginBottom:20,marginTop:-8}}>
          <button onClick={()=>navigate('forgot')} style={{fontSize:13,fontWeight:600,color:tok.em,background:'none',border:'none'}}>Forgot password?</button>
        </div>
        <Btn onPress={handleLogin} disabled={loading}>{loading?'Signing in…':'Sign in'}</Btn>
        <div style={{textAlign:'center',marginTop:20}}>
          <span style={{fontSize:14,color:tok.ink3}}>No account? </span>
          <button onClick={()=>navigate('signup')} style={{fontSize:14,fontWeight:700,color:tok.em,background:'none',border:'none'}}>Create one</button>
        </div>
      </Scrollable>
    </Screen>
  );
}

// OTP
function ScrOTP() {
  const { navigate } = useApp();
  const [digits, setDigits] = React.useState(['4','7','3','','','']);
  const [verified, setVerified] = React.useState(false);
  const refs = digits.map(() => React.useRef());
  const complete = digits.every(d=>d!=='');
  React.useEffect(() => {
    if (complete && !verified) {
      setVerified(true);
      setTimeout(() => navigate('onboard_1'), 600);
    }
  }, [digits]);
  const setDigit = (i, val) => {
    if (val.length>1) val=val.slice(-1);
    const nd=[...digits]; nd[i]=val;
    setDigits(nd);
    if (val && i<5) refs[i+1].current?.focus();
  };
  return (
    <Screen>
      <TopBar title="Verify email" left={<IconBtn name="back" onPress={()=>navigate('signup',{direction:'back'})}/>}/>
      <Scrollable>
        <div style={{marginBottom:24}}>
          <div style={{fontSize:22,fontWeight:800,color:tok.ink7,letterSpacing:-.5}}>Check your inbox</div>
          <div style={{fontSize:15,color:tok.ink3,marginTop:6,lineHeight:1.5}}>We sent a 6-digit code to <b style={{color:tok.ink7}}>you@example.com</b></div>
        </div>
        <div style={{display:'flex',gap:8,marginBottom:24}}>
          {digits.map((d,i)=>(
            <input key={i} ref={refs[i]} maxLength={1} value={d}
              onChange={e=>setDigit(i,e.target.value)}
              onKeyDown={e=>{if(e.key==='Backspace'&&!d&&i>0)refs[i-1].current?.focus();}}
              style={{
                flex:1,height:56,borderRadius:12,textAlign:'center',
                fontFamily:tok.f,fontSize:24,fontWeight:700,color:tok.ink7,
                border:`2px solid ${d?tok.em:tok.crB}`,outline:'none',
                background:d?tok.em50:'#fff',transition:'all .15s',
              }}/>
          ))}
        </div>
        {verified && (
          <div style={{display:'flex',alignItems:'center',gap:10,padding:'14px 16px',background:tok.em50,borderRadius:12,marginBottom:16}}>
            <Icon name="check_c" size={22} color={tok.em}/>
            <span style={{fontSize:14,fontWeight:600,color:tok.em}}>Verified! Redirecting…</span>
          </div>
        )}
        <Btn onPress={()=>navigate('onboard_1')} disabled={!complete}>Verify</Btn>
        <div style={{textAlign:'center',marginTop:16}}>
          <span style={{fontSize:13,color:tok.ink3}}>Expires in 1:47 · </span>
          <button style={{fontSize:13,fontWeight:600,color:tok.em,background:'none',border:'none'}}>Resend code</button>
        </div>
      </Scrollable>
    </Screen>
  );
}

// Forgot password
function ScrForgot() {
  const { navigate } = useApp();
  const [email, setEmail] = React.useState('');
  const [sent, setSent] = React.useState(false);
  return (
    <Screen>
      <TopBar title="Reset password" left={<IconBtn name="back" onPress={()=>navigate('login',{direction:'back'})}/>}/>
      <Scrollable>
        {!sent ? <>
          <div style={{fontSize:22,fontWeight:800,color:tok.ink7,marginBottom:8}}>Forgot your password?</div>
          <div style={{fontSize:15,color:tok.ink3,marginBottom:24,lineHeight:1.5}}>Enter the email linked to your account and we'll send a reset code.</div>
          <Inp label="Email" placeholder="you@example.com" value={email} onChange={setEmail} icon="mail"/>
          <Btn onPress={()=>setSent(true)} disabled={!email.includes('@')}>Send reset code</Btn>
        </> : <>
          <div style={{padding:'20px 0'}}>
            <div style={{width:64,height:64,borderRadius:20,background:tok.em50,display:'flex',alignItems:'center',justifyContent:'center',marginBottom:16}}>
              <Icon name="mail" size={30} color={tok.em}/>
            </div>
            <div style={{fontSize:22,fontWeight:800,color:tok.ink7,marginBottom:8}}>Code sent!</div>
            <div style={{fontSize:15,color:tok.ink3,lineHeight:1.5}}>Check <b style={{color:tok.ink7}}>{email}</b> for a 6-digit code. It expires in 2 minutes.</div>
          </div>
          <Btn onPress={()=>navigate('otp')}>Enter reset code</Btn>
        </>}
      </Scrollable>
    </Screen>
  );
}

// Onboarding screens
function ScrOnboard({ n }) {
  const { navigate } = useApp();
  const slides = [
    {
      title:'Track what truly matters', arabic:'تتبّع ما يهمّ حقًا',
      body:'Your Ibadah, knowledge, health, and time — all in one place. Grow consistently in Deen and Dunya.',
      bg:tok.emD, light:true,
      visual: <svg width="200" height="180" viewBox="0 0 200 180">
        <circle cx="100" cy="90" r="72" fill="rgba(255,255,255,0.06)"/>
        <circle cx="100" cy="90" r="56" stroke="rgba(255,255,255,0.2)" strokeWidth="1.5" fill="none" strokeDasharray="3 5"/>
        {/* ring */}
        <circle cx="100" cy="90" r="44" stroke="rgba(255,255,255,0.1)" strokeWidth="8" fill="none"/>
        <circle cx="100" cy="90" r="44" stroke="rgba(255,255,255,0.7)" strokeWidth="8" fill="none"
          strokeDasharray="166 277" strokeLinecap="round" transform="rotate(-90 100 90)"/>
        <text x="100" y="87" textAnchor="middle" fill="#fff" fontFamily="Plus Jakarta Sans" fontSize="22" fontWeight="800">4/5</text>
        <text x="100" y="104" textAnchor="middle" fill="rgba(255,255,255,0.5)" fontFamily="Plus Jakarta Sans" fontSize="11">prayers today</text>
        {[['Fajr',42,38],['Zuhr',0,90],['Asr',318,142],['Maghrib',270,90]].map(([nm,ang,dum])=>(
          <g key={nm} transform={`rotate(${ang} 100 90)`}>
            <circle cx="100" cy="44" r="5" fill={nm==='Asr'?'rgba(255,255,255,0.2)':'rgba(255,255,255,0.8)'}/>
          </g>
        ))}
      </svg>,
    },
    {
      title:'Your data is private', arabic:'بياناتك خاصّة',
      body:'Encrypted, secure, and never sold to third parties. Export or delete everything, anytime.',
      bg:'#fff', light:false,
      visual: <svg width="180" height="180" viewBox="0 0 180 180">
        <path d="M90 18 L150 42 L150 96 C150 134 90 162 90 162 C90 162 30 134 30 96 L30 42 Z"
          fill={tok.em50} stroke={tok.em} strokeWidth="2"/>
        <path d="M68 90 l16 16 28-32" stroke={tok.em} strokeWidth="3.5" fill="none" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>,
    },
    {
      title:"Let's get started", arabic:'لنبدأ',
      body:"Set up your profile in a few steps. You'll be ready to begin your journey of accountability.",
      bg:tok.cr, light:false,
      visual: <svg width="180" height="180" viewBox="0 0 180 180">
        <path d="M20 140 Q 60 100 90 120 Q 120 140 160 80" stroke={tok.em} strokeWidth="2.5" fill="none" strokeDasharray="5 5"/>
        <circle cx="20" cy="140" r="8" fill={tok.em} opacity=".4"/>
        <circle cx="90" cy="120" r="8" fill={tok.em} opacity=".7"/>
        <circle cx="160" cy="80" r="10" fill={tok.em}/>
        <path d="M154 80 L160 80 L160 86" stroke="#fff" strokeWidth="2.5" fill="none" strokeLinecap="round"/>
        {/* person */}
        <circle cx="22" cy="104" r="9" fill={tok.ink7}/>
        <path d="M14 125 C14 115 22 112 22 112 C22 112 30 115 30 125" fill={tok.ink7}/>
        <path d="M18 120 L14 135 M26 120 L30 135" stroke={tok.ink7} strokeWidth="2" strokeLinecap="round"/>
      </svg>,
    },
  ];
  const s = slides[n-1];
  const nextScreen = n===3 ? 'profile_setup' : `onboard_${n+1}`;
  return (
    <Screen bg={s.bg} statusLight={s.light}>
      <div style={{position:'absolute',top:12,right:20,paddingTop:50}}>
        {n<3 && <button onClick={()=>navigate('profile_setup')} style={{fontSize:14,fontWeight:600,color:s.light?'rgba(255,255,255,0.5)':tok.ink3,background:'none',border:'none'}}>Skip</button>}
      </div>
      <div style={{flex:1,display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',padding:'40px 32px 20px'}}>
        <div style={{flex:1,display:'flex',alignItems:'center',justifyContent:'center'}}>
          {s.visual}
        </div>
        <div style={{textAlign:'center',marginBottom:32}}>
          <div style={{fontSize:28,fontWeight:800,color:s.light?'#fff':tok.ink7,letterSpacing:-.5,lineHeight:1.15}}>{s.title}</div>
          <div style={{fontFamily:tok.fa,fontSize:18,color:s.light?'rgba(255,255,255,0.4)':tok.ink3,marginTop:6}}>{s.arabic}</div>
          <div style={{fontSize:15,color:s.light?'rgba(255,255,255,0.6)':tok.ink3,marginTop:12,lineHeight:1.6}}>{s.body}</div>
        </div>
        {/* Dots */}
        <div style={{display:'flex',gap:6,marginBottom:28}}>
          {[1,2,3].map(i=>(
            <div key={i} style={{width:i===n?24:8,height:8,borderRadius:4,background:i===n?(s.light?'#fff':tok.em):s.light?'rgba(255,255,255,0.2)':tok.ink1,transition:'all .3s'}}/>
          ))}
        </div>
        <button onClick={()=>navigate(nextScreen)} className="tap-scale" style={{
          width:'100%',height:54,borderRadius:14,fontFamily:tok.f,fontSize:16,fontWeight:700,
          background:s.light?'#fff':tok.em,color:s.light?tok.em:'#fff',border:'none',
          boxShadow:s.light?'0 8px 24px rgba(0,0,0,0.2)':'0 6px 20px rgba(29,107,79,.28)',
        }}>{n<3?'Next':'Continue to setup →'}</button>
        {n>1 && <button onClick={()=>navigate(`onboard_${n-1}`,{direction:'back'})} style={{marginTop:14,fontSize:14,fontWeight:500,color:s.light?'rgba(255,255,255,0.4)':tok.ink3,background:'none',border:'none'}}>← Back</button>}
      </div>
    </Screen>
  );
}

// Profile setup
function ScrProfileSetup() {
  const { navigate, setUser } = useApp();
  const [name, setName] = React.useState('');
  const [age, setAge] = React.useState('');
  const [city, setCity] = React.useState('');
  const [country, setCountry] = React.useState('Türkiye');
  const valid = name.length>=2 && age && city;
  const done = () => { setUser({ name, age:Number(age), city, country }); navigate('prayer_onboarding'); };
  return (
    <Screen>
      <TopBar title="About you" subtitle="Step 1 of 2" left={<IconBtn name="back" onPress={()=>navigate('onboard_3',{direction:'back'})}/>}/>
      <Scrollable>
        <div style={{marginBottom:20}}>
          <div style={{fontSize:22,fontWeight:800,color:tok.ink7,letterSpacing:-.5}}>Tell us about yourself</div>
          <div style={{fontSize:14,color:tok.ink3,marginTop:4}}>This personalises your prayer times and experience.</div>
        </div>
        <Inp label="What should we call you?" required placeholder="Your name" value={name} onChange={setName} note="2–50 characters"/>
        <Inp label="Age" required placeholder="e.g. 27" value={age} onChange={setAge} type="number"/>
        <Inp label="City" required placeholder="Start typing…" value={city} onChange={setCity} icon="globe"/>
        <PickerField label="Country" value={country} placeholder="Select country" icon="globe"/>
        <div style={{height:16}}/>
        <Btn onPress={done} disabled={!valid}>Continue</Btn>
      </Scrollable>
    </Screen>
  );
}

// Category opt-in
function ScrCategoryOptIn() {
  const { navigate } = useApp();
  const [cats, setCats] = React.useState({ ibadah:true, knowledge:true, health:true, time:false });
  const toggle = k => setCats(c=>({...c,[k]:!c[k]}));
  const items = [
    { k:'ibadah',    icon:'mosque',   name:'Ibadah',    ar:'عبادة',  sub:'Prayers · Quran · Dhikr · Fasting · Charity', color:tok.em },
    { k:'knowledge', icon:'book',     name:'Knowledge', ar:'علم',    sub:'Islamic study · Dunya skills', color:tok.pl },
    { k:'health',    icon:'heart',    name:'Health',    ar:'صحّة',   sub:'Fitness · Nutrition · Sleep · Fitrah', color:tok.am },
    { k:'time',      icon:'task',     name:'Time',      ar:'وقت',    sub:'Daily tasks · Intentions', color:tok.ink5 },
  ];
  return (
    <Screen>
      <TopBar title="What to track" subtitle="Step 2 of 2" left={<IconBtn name="back" onPress={()=>navigate('profile_setup',{direction:'back'})}/>}/>
      <Scrollable>
        <div style={{marginBottom:20}}>
          <div style={{fontSize:22,fontWeight:800,color:tok.ink7,letterSpacing:-.5}}>Choose your focus</div>
          <div style={{fontSize:14,color:tok.ink3,marginTop:4,lineHeight:1.5}}>You can change this anytime in Settings.</div>
        </div>
        {items.map(it=>{
          const on = cats[it.k];
          return (
            <button key={it.k} onClick={()=>toggle(it.k)} className="tap-scale" style={{
              display:'flex',alignItems:'center',gap:14,padding:'14px 16px',
              border:`2px solid ${on?it.color:tok.crB}`,borderRadius:16,
              background:on?`${it.color}08`:'#fff',width:'100%',marginBottom:10,textAlign:'left',
              transition:'all .15s',
            }}>
              <div style={{width:48,height:48,borderRadius:14,background:on?`${it.color}18`:tok.cr100,display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0}}>
                <Icon name={it.icon} size={24} color={on?it.color:tok.ink3}/>
              </div>
              <div style={{flex:1}}>
                <div style={{display:'flex',alignItems:'center',gap:8}}>
                  <span style={{fontSize:17,fontWeight:700,color:on?tok.ink7:tok.ink5}}>{it.name}</span>
                  <span style={{fontFamily:tok.fa,fontSize:14,color:tok.ink3}}>{it.ar}</span>
                </div>
                <div style={{fontSize:12,color:tok.ink3,marginTop:2}}>{it.sub}</div>
              </div>
              <Toggle on={on} onToggle={()=>toggle(it.k)}/>
            </button>
          );
        })}
        <div style={{height:20}}/>
        <Btn onPress={()=>navigate('prayer_time_setup',{direction:'forward'})}>Continue to prayer times →</Btn>
        <button onClick={()=>navigate('home',{direction:'fade'})} style={{width:'100%',textAlign:'center',marginTop:14,fontSize:14,color:tok.ink3,background:'none',border:'none',fontFamily:tok.f}}>Skip for now</button>
      </Scrollable>
    </Screen>
  );
}

Object.assign(window, { ScrSplash, ScrAuthEntry, ScrSignup, ScrLogin, ScrOTP, ScrForgot, ScrOnboard, ScrProfileSetup, ScrCategoryOptIn });
